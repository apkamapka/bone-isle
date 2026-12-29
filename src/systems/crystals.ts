/**
 * Crystals (the runes of the packs): consumables that cast something, one
 * charge at a time. Heals and the utility ones work at once; the attack ones
 * are thrown, and land when the animation lets go of them. Recall is a journey
 * and lives with the other journeys (intents/cast.ts).
 */
import { markBloodHit } from "./skills.ts";
import { markBattle } from "./battle.ts";
import { monsterById } from "../world/entities.ts";
import { ELEMENTS, ELEMENT_COLOR, TIER_CODE, crystalDamage, type Element, type Tier } from "./elements.ts";
import { MONSTER_DEFS, monsterResist } from "../entities/monsters.ts";
import { dist } from "../util.ts";
import { TILE } from "../config.ts";
import { bagCount, removeItem } from "../items.ts";
import {
  HEAL_CRYSTAL_BASE, HEAL_CRYSTAL_PER_LEVEL, MONSTER_AGGRO_HIT_S,
  HEAL_RUNE_BASE, HEAL_RUNE_PER_LEVEL, HASTE_RUNE_S, AEGIS_RUNE_S,
  MIRE_RUNE_S, MIRE_RUNE_TILES, FURY_RUNE_S, FURY_DEBT_S, FURY_DEBT_FRAC,
  FURY_DEBT_TICK_S,
} from "../config.ts";
import { aegisReady, furyReady, startAegis, startFury, startHaste } from "./buffs.ts";
import { cooldownLeft, blockedBy, startCooldown, tickCooldowns } from "./cooldowns.ts";
import { bleed } from "./spoils.ts";
import { killMonster } from "./combat.ts";
import { companionHelp } from "./companion.ts";
import { lineOfSight, groundBlocked } from "../world/collision.ts";
import { dirToward, hitDelay, type Dir } from "./anims.ts";
import { landIn } from "./blows.ts";
import { act, sound, floatAt, floatSelf, flare, blast, bolt } from "./fxEvents.ts";
import type { Player } from "../entities/player.ts";
import type { Monster, Vec, World } from "../world/types.ts";
import type { ItemKind } from "../items.ts";

/** The ones that do something other than hurt. */
export const CRYSTAL_KINDS: readonly ItemKind[] = [
  "healCrystal", "recallCrystal",
  "healRune", "hasteRune", "mireRune", "aegisRune", "furyRune",
];

export function isCrystal(kind: ItemKind): boolean {
  return CRYSTAL_KINDS.includes(kind);
}

/** The names the rest of the game calls. The clocks are in systems/cooldowns.ts. */
export function tickCrystalCooldown(dt: number): void {
  tickCooldowns(dt);
}

/** Seconds left before THIS crystal can be cast again. */
export function crystalCooldownLeft(kind: ItemKind): number {
  return cooldownLeft(kind);
}

/** The elemental crystal table, generated from the naming scheme so a new tier or element cannot
 *  drift out of step with its neighbours. */
export interface CrystalSpec {
  element: Element;
  tier: Tier;
  role: "shard" | "burst" | "nova" | "wave" | "rune";
  base: readonly [number, number];
  /** Cast range in px. 0 for the shapes anchored on the caster. */
  range: number;
}

/** Exori: the eight tiles touching the caster, and nothing further. No target to pick and no line
 *  of sight to check — you are standing in it. */
const NOVA_TILES: readonly (readonly [number, number])[] = [
  [-1, -1], [0, -1], [1, -1],
  [-1, 0], [1, 0],
  [-1, 1], [0, 1], [1, 1],
];

/** Exevo flam hur: three tiles wide at distance 1 and 2, five wide at 3 and 4. Sixteen tiles, fired
 *  along the way the character is facing. */
const WAVE_TILES: readonly (readonly [number, number])[] = [
  [-1, -1], [0, -1], [1, -1],
  [-1, -2], [0, -2], [1, -2],
  [-2, -3], [-1, -3], [0, -3], [1, -3], [2, -3],
  [-2, -4], [-1, -4], [0, -4], [1, -4], [2, -4],
];

/** A Burst is a diamond: every square within this many steps of the middle, 25 of them. */
export const BURST_REACH = 3;

const BURST_TILES: readonly (readonly [number, number])[] = (() => {
  const out: [number, number][] = [];
  for (let dy = -BURST_REACH; dy <= BURST_REACH; dy++) {
    for (let dx = -BURST_REACH; dx <= BURST_REACH; dx++) {
      if (Math.abs(dx) + Math.abs(dy) <= BURST_REACH) out.push([dx, dy]);
    }
  }
  return out;
})();

/** The Burst footprint, for the tower blurb and the tests. */
export { BURST_TILES, NOVA_TILES, WAVE_TILES };

/** Turn an UP-facing offset to face where the player is looking. */
function rotate(dx: number, dy: number, dir: Dir): [number, number] {
  if (dir === "up") return [dx, dy];
  if (dir === "down") return [-dx, -dy];
  return dir === "right" ? [-dy, dx] : [dy, -dx];
}

/** Damage budgets per form. Every creature caught takes a FULL roll — the same rule Tibia runs on,
 *  where a wave that clips four creatures hurts all four. */
const FORM_BASE: Readonly<Record<CrystalSpec["role"], readonly [number, number]>> = {
  shard: [14, 22],  // one target, longest reach, safest
  burst: [9, 15],   // thrown, lands on a pack at range
  nova: [11, 17],   // everything touching you, no aiming, worst position
  wave: [8, 14],    // eleven tiles, but only where you are looking
  /* About two and a half Shards: the strongest single hit, paid for in gems. */
  rune: [34, 53],
};

/** The picture a shape leaves where it lands. */
const FX_SLOT: Readonly<Record<CrystalSpec["role"], "burst" | "wave" | "nova" | "hit" | "rune">> = {
  shard: "hit", burst: "burst", nova: "nova", wave: "wave", rune: "rune",
};

export const CRYSTAL_SPECS: Readonly<Record<string, CrystalSpec>> = (() => {
  const out: Record<string, CrystalSpec> = {};
  for (const el of ELEMENTS) {
    for (let t = 0 as Tier; t < 3; t = (t + 1) as Tier) {
      const n = TIER_CODE[el][t];
      out[`${el}${n}Shard`] = { element: el, tier: t, role: "shard", base: FORM_BASE.shard, range: 260 + t * 30 };
      out[`${el}${n}Burst`] = { element: el, tier: t, role: "burst", base: FORM_BASE.burst, range: 220 + t * 30 };
      out[`${el}${n}Nova`] = { element: el, tier: t, role: "nova", base: FORM_BASE.nova, range: 0 };
      out[`${el}${n}Wave`] = { element: el, tier: t, role: "wave", base: FORM_BASE.wave, range: 0 };
      // One tile shorter than the Shard it doubles. A Knell that reached
      // just as far would be strictly better at the only thing a Shard does,
      // and the Shard would become the crystal you carry to save Knells.
      out[`${el}${n}Rune`] = { element: el, tier: t, role: "rune", base: FORM_BASE.rune, range: 260 + t * 30 - TILE };
    }
  }
  return out;
})();

/** Choose what a crystal goes at: the marked target first, else the nearest one in reach. */
function pickTarget(world: World, p: Player, range: number): Monster | null {
  const t = p.target;
  // The marked creature, resolved in THIS world. A mark left behind on another
  // island resolves to nothing here and falls through to the nearest-target
  // search below, which is exactly right — it is not on screen to aim at.
  const marked = t && t.kind === "mob" ? monsterById(world, t.id) : undefined;
  if (marked && marked.hp > 0) {
    if (dist(p.x, p.y, marked.x, marked.y) > range) {
      floatSelf(world, p.x, p.y - 44, "too far", "#ff9e6a");
      return null;
    }
    if (!lineOfSight(world, p.x, p.y, marked.x, marked.y)) {
      floatSelf(world, p.x, p.y - 44, "no line of sight", "#ff9e6a");
      return null;
    }
    return marked;
  }
  // no marked target: nearest creature with a CLEAR line — crystals never
  // blast through cave walls, same rule as every other ranged attack
  let best: Monster | null = null;
  let bd = range;
  for (const m of world.monsters) {
    const d = dist(p.x, p.y, m.x, m.y);
    if (d < bd && lineOfSight(world, p.x, p.y, m.x, m.y)) { bd = d; best = m; }
  }
  if (!best) floatSelf(world, p.x, p.y - 44, "no target", "#ff9e6a");
  return best;
}

/** One tile of a spell's footprint: where it lands and when it goes off. */
interface Struck {
  tx: number;
  ty: number;
  /** Seconds to wait before this tile lights up. Turns thirteen simultaneous
   *  explosions into something that reads as a blast travelling outwards. */
  delay: number;
}

/** Light up a footprint: Only the GROUND can refuse a flame — water, a cave wall, a palisade. */
function paint(
  world: World, tiles: readonly Struck[], el: Element, tier: Tier,
  slot: "burst" | "wave" | "nova" | "hit" | "rune",
): void {
  for (const s of tiles) {
    if (groundBlocked(world, s.tx, s.ty)) continue;
    blast(world, s.tx, s.ty, el, tier, slot, s.delay);
  }
}

/** Every living creature standing on one of these tiles. */
function caughtOn(world: World, tiles: readonly Struck[]): World["monsters"] {
  return world.monsters.filter((m) => {
    if (m.hp <= 0) return false;
    const mx = Math.floor(m.x / TILE);
    const my = Math.floor(m.y / TILE);
    return tiles.some((s) => s.tx === mx && s.ty === my);
  });
}

/** One creature takes one full elemental roll, straight past its armor. */
function damageWithElement(
  world: World, p: Player, m: Monster, spec: CrystalSpec,
): void {
  const resist = monsterResist(MONSTER_DEFS[m.kind]);
  const dmg = Math.round(crystalDamage(spec.base, spec.tier, p.level, resist, spec.element) * companionHelp().hit);
  bleed(m, p.id, dmg);
  m.hurtT = 0.2;
  m.aggroT = MONSTER_AGGRO_HIT_S;
  const resisted = (resist?.[spec.element] ?? 1) < 1;
  floatAt(world, m.x, m.y - 32, resisted ? `${dmg}!` : String(dmg), ELEMENT_COLOR[spec.element]);
  if (m.hp <= 0) killMonster(world, p, m);
}

/** Crystals the player AIMS rather than points at a creature. */
export function isAimedCrystal(kind: ItemKind): boolean {
  return CRYSTAL_SPECS[kind]?.role === "burst";
}

const UTILITY_RUNE_KINDS: ReadonlySet<ItemKind> =
  new Set<ItemKind>(["healRune", "hasteRune", "mireRune", "aegisRune", "furyRune"]);

/** Two clocks, and the refusal says which one it was: the crystal's own ("still
 *  cooling", press another) or the shared one ("too soon", wait a beat). */
function refuseCooling(world: World, p: Player, kind: ItemKind): boolean {
  const why = blockedBy(kind);
  if (!why) return false;
  floatSelf(world, p.x, p.y - 44, why === "own" ? "still cooling" : "too soon", "#8ab6ff");
  return true;
}

function spend(p: Player, kind: ItemKind): void {
  removeItem(p.bag, kind, 1);
  startCooldown(kind);
}

/** The five utility runes: Each one refuses BEFORE it spends the charge, and each refusal says
 *  which thing was wrong. */
function useUtilityRune(world: World, p: Player, kind: ItemKind): boolean {
  const b = p.buffs;

  // Mending is a heal and answers to the heal clock, so its refusals are the
  // Life Crystal's refusals, word for word.
  if (kind === "healRune") {
    if (p.hp >= p.maxhp) {
      floatSelf(world, p.x, p.y - 44, "full hp", "#7dff9e");
      return false;
    }
    if (refuseCooling(world, p, kind)) return false;
    spend(p, kind);
    const amount = HEAL_RUNE_BASE + p.level * HEAL_RUNE_PER_LEVEL;
    p.hp = Math.min(p.maxhp, p.hp + amount);
    flare(world, p.x, p.y - 24, "mend");
    floatAt(world, p.x, p.y - 40, `+${amount}`, "#3ee07a");
    sound("heal", { world, x: p.x, y: p.y });
    return true;
  }

  // Fury's own lock before the cooldown: "still cooling" would name the wrong reason.
  if (kind === "furyRune" && !furyReady(b)) {
    const left = b.debt > 0 ? b.debt : b.furyLock;
    const msg = b.debt > 0 ? "still burning" : `fury in ${Math.ceil(left / 60)} min`;
    floatSelf(world, p.x, p.y - 44, msg, "#e01e5a");
    return false;
  }
  // Same shape for Aegis, and for the same reason: its five-minute lock is the
  // interesting refusal, and "still cooling" from the four-second group clock
  // would teach the player the wrong number.
  if (kind === "aegisRune" && !aegisReady(b)) {
    const msg = b.aegis > 0 ? "already guarded" : `guard in ${Math.ceil(b.aegisLock / 60)} min`;
    floatSelf(world, p.x, p.y - 44, msg, "#dfe6f2");
    return false;
  }

  if (refuseCooling(world, p, kind)) return false;
  spend(p, kind);

  if (kind === "hasteRune") {
    startHaste(b, HASTE_RUNE_S);
    flare(world, p.x, p.y - 24, "speed");
    floatAt(world, p.x, p.y - 40, "swift", "#ffd23a");
    sound("buff", { world, x: p.x, y: p.y });
    return true;
  }
  if (kind === "aegisRune") {
    startAegis(b, AEGIS_RUNE_S);
    // A flare on top of the aura, and not a duplicate of it.
    flare(world, p.x, p.y - 24, "guard", 1.15);
    floatAt(world, p.x, p.y - 40, "guarded", "#dfe6f2");
    sound("buff", { world, x: p.x, y: p.y });
    return true;
  }
  if (kind === "mireRune") {
    // Everything inside the ring, whether it has noticed you or not. A Mire
    // that only caught creatures already chasing you would be useless for the
    // one thing it is for: walking into a room and then out of it.
    const reach = MIRE_RUNE_TILES * TILE;
    let caught = 0;
    for (const m of world.monsters) {
      if (Math.hypot(m.x - p.x, m.y - p.y) > reach) continue;
      m.slowS = MIRE_RUNE_S;
      caught++;
      floatAt(world, m.x, m.y - 30, "slowed", "#3a8fe0");
    }
    flare(world, p.x, p.y - 24, "slow");
    floatAt(world, p.x, p.y - 40, caught ? `slowed x${caught}` : "slowdown", "#3a8fe0");
    sound("mire", { world, x: p.x, y: p.y });
    return true;
  }
  // furyRune
  startFury(b, FURY_RUNE_S, FURY_DEBT_S);
  flare(world, p.x, p.y - 24, "fury", 1.4);
  floatAt(world, p.x, p.y - 40, "FURY", "#e01e5a");
  // What it will cost is for the one who cast it; everyone else sees the fury.
  floatSelf(world, p.x, p.y - 56, `${Math.round(FURY_DEBT_FRAC * 100)}% every ${FURY_DEBT_TICK_S}s after`, "#ff9ad0");
  sound("fury", { world, x: p.x, y: p.y });
  return true;
}

/**
 * Use one crystal. True if a charge was spent.
 *
 * `aim` is the point an aimed crystal was thrown at. Without one it refuses and
 * keeps the charge: the signal for the caller to arm its targeting cursor.
 */
export function useCrystal(
  world: World, p: Player, kind: ItemKind, aim?: { x: number; y: number },
): boolean {
  if (p.dead) return false;
  if (bagCount(p.bag, kind) <= 0) {
    floatSelf(world, p.x, p.y - 44, "no crystal", "#8ab6ff");
    return false;
  }
  if (kind === "healCrystal") {
    if (p.hp >= p.maxhp) {
      floatSelf(world, p.x, p.y - 44, "full hp", "#7dff9e");
      return false;
    }
    if (refuseCooling(world, p, kind)) return false;
    spend(p, kind);
    const amount = HEAL_CRYSTAL_BASE + p.level * HEAL_CRYSTAL_PER_LEVEL;
    p.hp = Math.min(p.maxhp, p.hp + amount);
    // The Grand Life Crystal's flare at two thirds the size: one picture to
    // learn, and its size is the difference.
    flare(world, p.x, p.y - 24, "mend", 0.65);
    floatAt(world, p.x, p.y - 40, `+${amount}`, "#7dff9e");
    sound("heal", { world, x: p.x, y: p.y });
    return true;
  }
  if (UTILITY_RUNE_KINDS.has(kind)) return useUtilityRune(world, p, kind);
  const spec = CRYSTAL_SPECS[kind];
  return spec ? castAttack(world, p, kind, spec, aim) : false;
}

/** The elemental line. Everything is checked now, before the charge is spent;
 *  the spell itself leaves the hand a few frames later. */
function castAttack(
  world: World, p: Player, kind: ItemKind, spec: CrystalSpec, aim: Vec | undefined,
): boolean {
  if (refuseCooling(world, p, kind)) return false;
  const refuse = (why: string): boolean => {
    floatSelf(world, p.x, p.y - 44, why, "#ff9e6a");
    return false;
  };
  let target: Monster | null = null;
  if (spec.role === "burst") {
    if (!aim) return false;
    if (dist(p.x, p.y, aim.x, aim.y) > spec.range) return refuse("too far");
    if (!lineOfSight(world, p.x, p.y, aim.x, aim.y)) return refuse("no line of sight");
    if (groundBlocked(world, Math.floor(aim.x / TILE), Math.floor(aim.y / TILE))) return refuse("you cannot throw there");
  } else if (spec.role === "shard" || spec.role === "rune") {
    target = pickTarget(world, p, spec.range);
    if (!target) return false;
  }
  // Spent whether or not it catches anyone: aiming is the skill.
  spend(p, kind);
  const at = target ?? aim;
  if (at && spec.role !== "nova" && spec.role !== "wave") {
    p.dir = dirToward(at.x - p.x, at.y - p.y, p.dir);
    markBloodHit();
    markBattle();
  }
  act(world, p.id, "cast");
  landIn(world, hitDelay("cast"), () => {
    if (p.dead) return;
    if (target) strikeOne(world, p, spec, target);
    else if (spec.role === "burst") strikeGround(world, p, spec, aim!);
    else strikeAround(world, p, spec);
    sound(spec.role === "rune" ? "rune" : "cast", { world, x: p.x, y: p.y });
  });
  return true;
}

/** Nova and Wave: around the caster, or in front of them. A Nova goes off all
 *  at once, a Wave travels, so its rows light up in order. */
function strikeAround(world: World, p: Player, spec: CrystalSpec): void {
  const px = Math.floor(p.x / TILE);
  const py = Math.floor(p.y / TILE);
  const shape: Struck[] = spec.role === "nova"
    ? NOVA_TILES.map(([dx, dy]) => ({ tx: px + dx, ty: py + dy, delay: 0 }))
    : WAVE_TILES.map(([dx, dy]) => {
      const [rx, ry] = rotate(dx, dy, p.dir);
      return { tx: px + rx, ty: py + ry, delay: (Math.abs(dy) - 1) * 0.05 };
    });
  paint(world, shape, spec.element, spec.tier, FX_SLOT[spec.role]);
  const hit = caughtOn(world, shape);
  if (hit.length) {
    markBloodHit();
    markBattle();
  }
  for (const m of hit) damageWithElement(world, p, m, spec);
}

/** Burst: flies to the square it was aimed at and catches everything there. */
function strikeGround(world: World, p: Player, spec: CrystalSpec, aim: Vec): void {
  const flight = bolt(world, p.x, p.y - 16, aim.x, aim.y - 12, spec.element, spec.tier);
  const ox = Math.floor(aim.x / TILE);
  const oy = Math.floor(aim.y / TILE);
  const shape: Struck[] = BURST_TILES.map(([dx, dy]) => ({
    tx: ox + dx, ty: oy + dy, delay: flight + (Math.abs(dx) + Math.abs(dy)) * 0.045,
  }));
  paint(world, shape, spec.element, spec.tier, "burst");
  landIn(world, flight, () => {
    for (const m of caughtOn(world, shape)) damageWithElement(world, p, m, spec);
  });
}

/** Shard and Knell: all of it into one creature. A Knell throws nothing, it
 *  opens on the creature itself. */
function strikeOne(world: World, p: Player, spec: CrystalSpec, m: Monster): void {
  if (m.hp <= 0) return;
  const flight = spec.role === "rune"
    ? 0
    : bolt(world, p.x, p.y - 16, m.x, m.y - 12, spec.element, spec.tier);
  paint(world, [{ tx: m.tx, ty: m.ty, delay: flight }], spec.element, spec.tier, FX_SLOT[spec.role]);
  landIn(world, flight, () => {
    if (m.hp > 0) damageWithElement(world, p, m, spec);
  });
}
