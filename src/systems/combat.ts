/**
 * The fight: what a blow does, what a death costs, what a kill pays.
 *
 * A blow has two halves. `playerAttack` and `playerShoot` START one: the arm
 * goes up, the arrow leaves the quiver. `landMelee` and `landArrow` are what
 * happens when it gets there, a few frames later (systems/anims.ts).
 *
 * Damage follows Tibia: the attacker rolls between a share of their maximum and
 * all of it, armor takes a flat roll off the top, a shield rolls first and only
 * against the first two attackers, and elements go past both and meet the
 * target's resistance instead.
 */
import {
  TILE, expNeeded, totalExpFor, MONSTER_RESPAWN_S, CORPSE_DECAY_S, SHOT_SPEED, MONSTER_AGGRO_HIT_S,
  DEATH_PENALTY_LEVEL, DEATH_EXP_LOSS, DEATH_SKILL_LOSS, PVP_EQ_DROP_CHANCE, PLAYER_CORPSE_DECAY_S,
  SHIELD_BLOCK_MAX, SHIELD_BLOCK_WINDOW_S, MIN_ELEMENTAL_DAMAGE, MIN_DAMAGE_TO_MONSTER,
} from "../config.ts";
import { hitDelay } from "./anims.ts";
import { landIn } from "./blows.ts";
import { aegisCut, clearBuffsOnDeath, furyMult } from "./buffs.ts";
import { companionHelp } from "./companion.ts";
import { ELEMENT_COLOR, resistanceOf, type Element } from "./elements.ts";
import { nextEntityId } from "../world/entities.ts";
import { MONSTER_DEFS, rollLoot, monsterResist, mobLabel } from "../entities/monsters.ts";
import { act, sound, buzz, floatAt, floatSelf, logLine, projectile, spark } from "./fxEvents.ts";
import { mobExpMult, mergeLoot } from "./elite.ts";
import {
  ITEMS, removeItem, addStack, corpseBag, emptyCorpseBag, newContainer, contentsOf, extractBound,
} from "../items.ts";
import { refreshDerived } from "../entities/player.ts";
import { structCenter, tierOf, DUMMY_TIER_RATE, DUMMY_TIER_SHIELD } from "./building.ts";
import {
  addSkillXp, addShieldXp, markBloodHit, applySkillDeathLoss, attackPower, defenseArmor, distancePower,
  rollMeleeDamage, rollDistanceDamage, distanceHitChance, rollArmorReduction, rollShieldBlock,
} from "./skills.ts";
import { recordKill } from "./kills.ts";
import { bleed, sharesOf, RIGHT_S } from "./spoils.ts";
import { onTaskKill } from "./tasks.ts";
import { active as activeState } from "./playerState.ts";
import { markBattle } from "./battle.ts";
import type { ItemKind } from "../content/items.ts";
import type { Player } from "../entities/player.ts";
import { PLAYER_BODY, type World, type Monster, type Structure } from "../world/types.ts";

const SKILL_COLOR = "#7dff9e";
/** Skill advances, over the player's head. */
const advance = (world: World, p: Player, up = 52) => (t: string): void =>
  floatSelf(world, p.x, p.y - up, t, SKILL_COLOR);

/* ---------------------------------------------------------------- *
 *  Hurting a creature
 * ---------------------------------------------------------------- */

/** What multiplies every blow of this player: Fury, and a companion at their side. */
export function hitMult(p: Player): number {
  return furyMult(p.buffs) * companionHelp().hit;
}

/** What a plain hit is worth after the creature's armor. Never nothing at all. */
export function applyMonsterArmor(m: Monster, raw: number): number {
  const armor = MONSTER_DEFS[m.kind].armor ?? 0;
  if (armor <= 0) return raw;
  return Math.max(MIN_DAMAGE_TO_MONSTER, raw - rollArmorReduction(armor));
}

/** What an elemental hit is worth against the creature's resistance. */
function resisted(m: Monster, el: Element, raw: number): number {
  return Math.max(MIN_ELEMENTAL_DAMAGE, Math.round(raw * resistanceOf(monsterResist(MONSTER_DEFS[m.kind]), el)));
}

/** Take the life off, show the number, and settle a death. True if it died. */
function wound(world: World, p: Player, m: Monster, dmg: number, color: string): boolean {
  bleed(m, p.id, dmg);
  m.hurtT = 0.15;
  floatAt(world, m.x, m.y - 32, String(dmg), color);
  if (m.hp > 0) return false;
  killMonster(world, p, m);
  return true;
}

/** Something burning under a creature: a campfire, a field. True if it died. */
export function burnMonster(world: World, p: Player, m: Monster, el: Element, raw: number): boolean {
  return wound(world, p, m, resisted(m, el, raw), ELEMENT_COLOR[el]);
}

/** Swing at a creature. The blade arrives a few frames later. */
export function playerAttack(world: World, p: Player, m: Monster): void {
  act(world, p.id, "attack");
  landIn(world, hitDelay("attack"), () => {
    if (!p.dead && m.hp > 0) landMelee(world, p, m);
  });
}

/** The blade arrives. True if the creature died. */
export function landMelee(world: World, p: Player, m: Monster): boolean {
  // Fury multiplies the roll, before armor: three times the weapon, not three
  // times the weapon with the armor given back.
  const dmg = applyMonsterArmor(m,
    Math.round(rollMeleeDamage(attackPower(p.level, p.eq)) * hitMult(p)));
  addSkillXp("sword", 1, advance(world, p));
  if (dmg <= 0) {
    floatAt(world, m.x, m.y - 32, "poof", "#9aa0a8");
    sound("whiff", { world, x: m.x, y: m.y });
    return false;
  }
  markBloodHit();
  markBattle();
  m.aggroT = MONSTER_AGGRO_HIT_S;
  sound("hit", { world, x: m.x, y: m.y });
  spark(world, m.x, m.y);
  return wound(world, p, m, dmg, "#ffe27a");
}

/** An elemental arrow flies in its element's colour. */
function arrowTint(kind: ItemKind): string | undefined {
  const el = ITEMS[kind].element;
  return el ? ELEMENT_COLOR[el] : undefined;
}

/** Let the arrow go from the player's bow; seconds until it gets there. */
function loose(world: World, p: Player, kind: ItemKind, toX: number, toY: number): number {
  const dur = Math.max(0.06, Math.hypot(toX - p.x, toY - p.y) / SHOT_SPEED);
  projectile(world, { fromX: p.x, fromY: p.y - 16, toX, toY: toY - 12, p: 0, dur, look: "arrow", color: arrowTint(kind) });
  sound("bow", { world, x: p.x, y: p.y });
  return dur;
}

/** Draw the bow at a creature. The arrow is spent now, leaves the bow when the
 *  animation lets it go and is felt when it arrives. False without an arrow. */
export function playerShoot(world: World, p: Player, m: Monster, arrowKind: ItemKind): boolean {
  if (!removeItem(p.bag, arrowKind, 1)) return false;
  act(world, p.id, "shoot");
  landIn(world, hitDelay("shoot"), () => {
    if (p.dead) return;
    landIn(world, loose(world, p, arrowKind, m.x, m.y), () => {
      if (m.hp > 0) landArrow(world, p, m, arrowKind);
    });
  });
  return true;
}

/** The arrow arrives. True if the creature died. */
export function landArrow(world: World, p: Player, m: Monster, arrowKind: ItemKind): boolean {
  // Even a miss provokes, and it trains the skill once where a hit does twice.
  m.aggroT = MONSTER_AGGRO_HIT_S;
  if (Math.random() > distanceHitChance(p.eq)) {
    floatAt(world, m.x, m.y - 32, "miss", "#9aa0a8");
    addSkillXp("dist", 1, advance(world, p));
    return false;
  }
  const el = ITEMS[arrowKind].element;
  const power = distancePower(p.level, p.eq, ITEMS[arrowKind].ammo?.dmg ?? 0);
  const raw = Math.round(rollDistanceDamage(power) * hitMult(p));
  const dmg = el ? resisted(m, el, raw) : applyMonsterArmor(m, raw);
  markBloodHit();
  markBattle();
  spark(world, m.x, m.y);
  addSkillXp("dist", 2, advance(world, p));
  return wound(world, p, m, dmg, el ? ELEMENT_COLOR[el] : "#bfe08a");
}

/* ---------------------------------------------------------------- *
 *  Training
 * ---------------------------------------------------------------- */

/** A shot at the archery range. False without an arrow. */
export function shootDummy(world: World, p: Player, s: Structure, arrowKind: ItemKind): boolean {
  if (!removeItem(p.bag, arrowKind, 1)) return false;
  act(world, p.id, "shoot");
  const c = structCenter(s);
  landIn(world, hitDelay("shoot"), () => {
    landIn(world, loose(world, p, arrowKind, c.x, c.baseY - 32), () => {
      s.hurtT = 0.2;
      s.anim = 0;
      const over = s.ty * TILE - 8;
      if (Math.random() > distanceHitChance(p.eq)) {
        floatAt(world, c.x, over, "miss", "#9aa0a8");
        addSkillXp("dist", DUMMY_TIER_RATE[0], advance(world, p));
        return;
      }
      const power = distancePower(p.level, p.eq, ITEMS[arrowKind].ammo?.dmg ?? 0);
      floatAt(world, c.x, over, String(rollDistanceDamage(power)), "#bfe08a");
      markBloodHit();
      addSkillXp("dist", 2 * DUMMY_TIER_RATE[0], advance(world, p));
    });
  });
  return true;
}

/** A swing at the training dummy. */
export function hitDummy(world: World, p: Player, s: Structure): void {
  act(world, p.id, "attack");
  landIn(world, hitDelay("attack"), () => {
    const dmg = rollMeleeDamage(attackPower(p.level, p.eq));
    s.hurtT = 0.2;
    s.anim = 0;
    const x = structCenter(s).x;
    floatAt(world, x, s.ty * TILE - 8, dmg > 0 ? String(dmg) : "poof", dmg > 0 ? "#d8d2c0" : "#9aa0a8");
    markBloodHit();
    const tier = tierOf(s) - 1;
    addSkillXp("sword", DUMMY_TIER_RATE[tier], advance(world, p));
    if (DUMMY_TIER_SHIELD[tier] > 0) addShieldXp(DUMMY_TIER_SHIELD[tier], advance(world, p, 76));
    sound("knock", { world, x, y: s.ty * TILE });
  });
}

/* ---------------------------------------------------------------- *
 *  A kill
 * ---------------------------------------------------------------- */

/** Grant experience and settle every level it buys. */
export function grantExp(world: World, p: Player, exp: number): void {
  p.exp += exp;
  floatSelf(world, p.x, p.y - 36, `+${exp} xp`, "#caa6ff");
  while (p.exp >= p.expNext) {
    p.exp -= p.expNext;
    p.level++;
    p.expNext = expNeeded(p.level);
    refreshDerived(p);
    p.hp = p.maxhp;
    floatAt(world, p.x, p.y - 48, "LEVEL UP!", SKILL_COLOR);
    sound("levelup");
    buzz([30, 40, 30]);
  }
}

/** Take what this player is owed for the creatures they helped to kill:
 *  experience, and a line in both ledgers. */
export function takeDues(world: World, p: Player): void {
  const mine = world.dues.filter((d) => d.who === p.id);
  if (!mine.length) return;
  world.dues = world.dues.filter((d) => d.who !== p.id);
  for (const d of mine) {
    grantExp(world, p, d.exp);
    recordKill(d.kind);
    onTaskKill(d.kind);
  }
}

/** A creature died: everybody's share, a body with its loot, its return. */
export function killMonster(world: World, p: Player, m: Monster): void {
  const d = MONSTER_DEFS[m.kind];
  sound("kill", { world, x: m.x, y: m.y });
  const exp = d.exp * mobExpMult(m);
  const shares = sharesOf(m, p.id);
  for (const { who, share } of shares) world.dues.push({ who, exp: Math.round(exp * share), kind: m.kind });
  takeDues(world, p);
  const roll = rollLoot(m.kind);
  // An elite's body is searched twice.
  const { items, gold } = m.elite ? mergeLoot(roll, rollLoot(m.kind)) : roll;
  world.corpses.push({
    id: nextEntityId(), name: m.kind, x: m.x, y: m.y, items: corpseBag(items, gold),
    t: CORPSE_DECAY_S, life: CORPSE_DECAY_S, owner: shares[0].who, ownS: RIGHT_S,
  });
  if (m.elite) {
    logLine(`You slew an ${mobLabel(m)}.`, "#ffd23a");
    floatAt(world, m.x, m.y - 44, "ELITE", "#ffd23a");
  }
  const i = world.monsters.indexOf(m);
  if (i >= 0) world.monsters.splice(i, 1);
  // Whatever climbed aboard a ship has no post to come back to.
  if (m.guard) world.respawns.push({ kind: m.kind, t: d.respawnS ?? MONSTER_RESPAWN_S, guard: m.guard });
}

/* ---------------------------------------------------------------- *
 *  The player's own death
 * ---------------------------------------------------------------- */

/**
 * What a death costs. The numbers are in config.ts, next to what they mean.
 *
 *   - Under DEATH_PENALTY_LEVEL: a sliver of the current level, nothing else.
 *   - The backpack stays with the body, whole, everything in it included. The
 *     body is theirs and their party's to open, unless another player did this.
 *   - Worn gear stays on, unless another PLAYER did this: then each piece may
 *     drop, and an Amulet of Loss breaks to save them all.
 *   - Bound things never leave their owner.
 *   - A share of all experience and of every skill. A blessing halves the
 *     experience lost, once.
 */
export function applyDeathPenalty(world: World, p: Player, byPlayer = false): void {
  const expLoss = p.blessed ? DEATH_EXP_LOSS / 2 : DEATH_EXP_LOSS;
  if (p.blessed) floatSelf(world, p.x, p.y - 80, "the blessing held", "#c9a6ff");
  p.blessed = false;
  if (p.level < DEATH_PENALTY_LEVEL) {
    p.exp = Math.floor(p.exp * (1 - expLoss));
    return;
  }

  const body = emptyCorpseBag();
  if (p.pack) {
    const kept = extractBound(p.pack);
    addStack(body, p.pack);
    p.pack = null;
    // What is bound needs something to lie in, and the pack it was in is gone.
    if (kept.length) {
      p.pack = newContainer("backpack")!;
      const slots = contentsOf(p.pack)!;
      for (const st of kept) addStack(slots, st);
    }
    floatSelf(world, p.x, p.y - 60, "you dropped your backpack!", "#ff9e6a");
  }
  if (byPlayer) dropWornGear(world, p, body);
  if (body.some((st) => st !== null)) {
    world.corpses.push({
      id: nextEntityId(), name: PLAYER_BODY, x: p.x, y: p.y, items: body,
      t: PLAYER_CORPSE_DECAY_S, life: PLAYER_CORPSE_DECAY_S,
      ...(byPlayer ? {} : { owner: p.id, ownS: PLAYER_CORPSE_DECAY_S }),
    });
  }

  const total = Math.max(0, Math.floor((totalExpFor(p.level) + p.exp) * (1 - expLoss)));
  let lv = p.level;
  while (lv > 1 && total < totalExpFor(lv)) lv--;
  p.level = lv;
  p.exp = total - totalExpFor(lv);
  p.expNext = expNeeded(lv);
  applySkillDeathLoss(DEATH_SKILL_LOSS);
  refreshDerived(p);
}

/** Each worn piece may be left on the body, unless the amulet pays for them. */
function dropWornGear(world: World, p: Player, body: ReturnType<typeof emptyCorpseBag>): void {
  if (p.eq.amulet && ITEMS[p.eq.amulet].deathProtect) {
    p.eq.amulet = null;
    floatSelf(world, p.x, p.y - 100, "Amulet of Loss shattered!", "#c9a6ff");
    return;
  }
  for (const slot of Object.keys(p.eq) as (keyof typeof p.eq)[]) {
    const kind = p.eq[slot];
    if (!kind || ITEMS[kind].bound || Math.random() >= PVP_EQ_DROP_CHANCE) continue;
    if (addStack(body, { kind, n: 1 })) p.eq[slot] = null;
  }
}

/** Forget which blows the shield has taken lately (tests, respawn). */
export function resetShieldWindow(): void {
  activeState().shieldBlockTimes = [];
}

/**
 * Hurt the player: shield, then armor, then the protective crystal, then hp.
 *
 * The shield answers only the first SHIELD_BLOCK_MAX attackers of a round and a
 * hit it stops never reaches the armor. Neither has a cap or a floor, so good
 * gear really does make weak creatures harmless. Elements go past both; only
 * the crystal and a companion on guard take their share of everything. True if
 * this killed them.
 */
export function hurtPlayer(
  world: World, p: Player, raw: number, elemental = false, byPlayer = false,
): boolean {
  if (p.dead) return false;
  const now = performance.now() / 1000;
  const st = activeState();
  st.shieldBlockTimes = st.shieldBlockTimes.filter((t) => now - t < SHIELD_BLOCK_WINDOW_S);
  const blocked = !elemental && st.shieldBlockTimes.length < SHIELD_BLOCK_MAX;
  if (blocked) st.shieldBlockTimes.push(now);

  const fromShield = blocked ? rollShieldBlock(p.eq) : 0;
  const fromArmor = !elemental && raw > fromShield ? rollArmorReduction(defenseArmor(p.eq)) : 0;
  const reduced = fromShield + fromArmor;
  const dmg = Math.max(0, Math.round(Math.max(0, raw - reduced) * (1 - aegisCut(p.buffs)) * companionHelp().hurt));
  p.hp -= dmg;

  if (blocked) addShieldXp(1, advance(world, p));
  // A hit fully absorbed shows no number, only which layer took it.
  if (dmg > 0) floatAt(world, p.x, p.y - 36, `-${dmg}`, blocked ? "#ff6a5e" : "#ff9e3a");
  if (reduced >= 1) {
    const shieldWon = fromShield > fromArmor;
    floatAt(world, p.x + 16, p.y - 20, shieldWon ? "puff" : "spark", shieldWon ? "#9ec8ff" : "#d8d2c0");
  }
  sound(dmg > 0 ? "hurt" : "block", { world, x: p.x, y: p.y });
  if (dmg > 0 && !elemental) spark(world, p.x, p.y);
  if (dmg > 0 && dmg >= p.maxhp * 0.15) buzz(35);
  if (p.hp > 0) return false;

  p.hp = 0;
  p.dead = true;
  p.deadT = 3;
  p.target = null;
  p.dest = null;
  p.gather = null;
  resetShieldWindow();
  // Fury's burn dies with you; its lock does not, or dying would be the cheap
  // way out of a Fury gone wrong.
  clearBuffsOnDeath(p.buffs);
  applyDeathPenalty(world, p, byPlayer);
  sound("death", { world, x: p.x, y: p.y });
  buzz([90, 60, 180]);
  return true;
}
