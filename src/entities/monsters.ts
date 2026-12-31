/**
 * What a creature is, how it gets onto the map and how it hunts.
 * The creatures themselves are content (content/monsters.ts).
 */
import { rnd, rndi, dist } from "../util.ts";
import {
  SPAWN_AVOID_PLAYER_PX, MONSTER_AGGRO_RANGE, MONSTER_AGGRO_HOLD_RANGE, MONSTER_SLEEP_TILES,
  POST_LEASH_PX, SHOT_SPEED, TILE, MIRE_RUNE_MULT, MONSTER_AGGRO_HIT_S,
} from "../config.ts";
import { inHaven, lineOfSight, onPortal } from "../world/collision.ts";
import { Crowd } from "../world/crowd.ts";
import { nextEntityId } from "../world/entities.ts";
import {
  toTile, tileCenter, glideWalker, tryStep, chebTiles, octile, STEPS8, walkable, type Occupied,
} from "../world/grid.ts";
import { dirToward, hitDelay } from "../systems/anims.ts";
import { landIn } from "../systems/blows.ts";
import { act, blast, bolt, projectile, spark } from "../systems/fxEvents.ts";
import { beginCast, castTime, isCasting, type MonsterSpell } from "../systems/monsterSpells.ts";
import { elementDefenseProfile, type Resistances, type Element, type Tier } from "../systems/elements.ts";
import { ELITE_PREFIX, makeElite, rollElite } from "../systems/elite.ts";
import { isFleeing, tickHealer } from "../systems/mobTactics.ts";
import { MONSTER_DEFS, type MonsterKind } from "../content/monsters.ts";
import type { ItemKind } from "../content/items.ts";
import { LOOKS, type LookKey } from "../content/looks.ts";
import type { World, Monster } from "../world/types.ts";

export { MONSTER_DEFS };

/** A weighted loot entry: item, drop chance, and min/max quantity. */
export interface LootEntry {
  kind: ItemKind;
  chance: number;
  n: readonly [number, number];
}

/** An attack from a distance: an arrow, a spit, a spell bolt. */
export interface RangedDef {
  /** Reach in px. Keep it under MONSTER_AGGRO_RANGE, or a shooter plinks from
   *  beyond the point where it notices anyone. */
  range: number;
  dmg: readonly [number, number];
  /** What flies: the picture `shot-<name>`, in flight, a row per direction. */
  shot?: string;
  /** Without a picture it is a line in this colour; steel-gray without one. */
  color?: string;
  /** A thicker line. */
  wide?: boolean;
  /** A picture shown once where it lands: `fx-<name>`. */
  lands?: string;
  /** Fly as a real spell bolt instead. Only the picture: the hit is the same. */
  fx?: { el: Element; tier: Tier };
  /** Does not keep its distance: closes in while it shoots, then bites. */
  brute?: boolean;
}

/** What a creature calls out over its head. */
export interface Voice {
  calm: readonly string[];
  hostile: readonly string[];
  /** Once, as a coward breaks and runs. */
  flee?: readonly string[];
}

export interface MonsterDef {
  /** What the player reads. */
  name: string;
  /** The pictures it wears (content/looks.ts). */
  look: LookKey;
  hp: number;
  /** The melee roll. */
  dmg: readonly [number, number];
  speed: number;
  /** Seconds between blows. */
  atkRate: number;
  exp: number;
  gold: readonly [number, number];
  loot: readonly LootEntry[];
  /** Every plain hit is cut by a roll from half of this to all of it. Elements
   *  go straight through. */
  armor?: number;
  /** Multipliers on elemental damage; absent means 1. */
  resist?: Resistances;
  /** Its own place on the elemental ring, which then sets the resistances. */
  element?: Element;
  ranged?: RangedDef;
  spells?: readonly MonsterSpell[];
  /** Seconds until it comes back; MONSTER_RESPAWN_S without one. */
  respawnS?: number;
  /** Runs for its life when badly hurt. */
  coward?: true;
  /** Heals its own kind while it fights. */
  healer?: true;
  /** One of a kind: never comes as an elite. */
  boss?: true;
  voice?: Voice;
}

/** The name to print. Bodies keep a creature's kind as their name; anything
 *  else ("your body") is already what the player should read. */
export function mobName(kind: string): string {
  return (MONSTER_DEFS as Record<string, MonsterDef | undefined>)[kind]?.name ?? kind;
}

/** The name over a live creature's head, with an elite's title in front. */
export function mobLabel(m: Monster): string {
  return m.elite ? `${ELITE_PREFIX} ${mobName(m.kind)}` : mobName(m.kind);
}

/** A creature's resistances: its place on the ring if it has one, else its own table. */
export function monsterResist(def: MonsterDef): Resistances | undefined {
  return def.element !== undefined ? elementDefenseProfile(def.element) : def.resist;
}

/* ---------------------------------------------------------------- *
 *  What a creature made for a given level should carry. Name the level it is
 *  for and read its numbers off here; a pointedly glassy or spongy one may
 *  stray, the tests allow a wide band.
 * ---------------------------------------------------------------- */

/** Six to eight swings from a properly geared character of that level. */
export function monsterHpBudget(level: number): number {
  return Math.round(14 + 7.5 * level + 0.16 * level * level);
}

/** Damage per second, before the player's armor. */
export function monsterDpsBudget(level: number): number {
  return 1.6 + 0.72 * level;
}

/** Experience. Threat is hp times damage, and the exponent under 1 makes deeper
 *  creatures pay less per point of danger, so levelling slows down with depth. */
export function monsterExpBudget(level: number): number {
  const threat = monsterHpBudget(level) * monsterDpsBudget(level);
  return Math.round(0.879 * Math.pow(threat, 0.663));
}

/** Armor. Zero is always fine: vermin and ghosts are meant to be soft. */
export function monsterArmorBudget(level: number): number {
  return Math.round(0.42 * level);
}

/** The level a creature with this much hp is made for. */
export function monsterTierOf(hp: number): number {
  for (let l = 1; l <= 100; l++) if (monsterHpBudget(l) >= hp) return l;
  return 100;
}

/* ---------------------------------------------------------------- *
 *  Getting onto the map
 * ---------------------------------------------------------------- */

/** Put a creature on this exact tile, if it may stand there at all. */
function spawnOn(w: World, kind: MonsterKind, tx: number, ty: number, avoid?: { x: number; y: number }): Monster | null {
  if (!walkable(w, tx, ty) || onPortal(w, tx, ty) || inHaven(w, tx, ty)) return null;
  if (w.monsters.some((o) => o.tx === tx && o.ty === ty)) return null;
  const x = tileCenter(tx);
  const y = tileCenter(ty);
  if (avoid && dist(x, y, avoid.x, avoid.y) < SPAWN_AVOID_PLAYER_PX) return null;
  const d = MONSTER_DEFS[kind];
  const m: Monster = {
    id: nextEntityId(),
    kind,
    x, y, tx, ty,
    hp: d.hp,
    maxhp: d.hp,
    speed: d.speed,
    atkRate: d.atkRate,
    atkCd: rnd(0, 1),
    wanderT: rnd(0, 2),
    dir: "down",
    hurtT: 0,
    aggroT: 0,
    orbit: rnd(0, 1) < 0.5 ? 1 : -1,
  };
  if (rollElite(kind)) makeElite(m);
  w.monsters.push(m);
  return m;
}

/** Put a creature here for once: it has no post, so it never comes back. */
export function spawnOnce(w: World, kind: MonsterKind, tx: number, ty: number): Monster | null {
  const m = spawnOn(w, kind, tx, ty);
  if (m) m.aggroT = MONSTER_AGGRO_HIT_S;
  return m;
}

/**
 * Put a creature on the tile the map's author marked, or on the nearest free
 * one around it. It keeps to that post and comes back to life on it. Never
 * right on top of `avoid` (the player).
 */
export function spawnAtPost(
  w: World, kind: MonsterKind, tx: number, ty: number, avoid?: { x: number; y: number },
): boolean {
  for (let r = 0; r <= 6; r++) {
    for (let oy = -r; oy <= r; oy++) {
      for (let ox = -r; ox <= r; ox++) {
        if (Math.max(Math.abs(ox), Math.abs(oy)) !== r) continue;
        const m = spawnOn(w, kind, tx + ox, ty + oy, avoid);
        if (!m) continue;
        m.guard = { tx, ty };
        m.hx = tileCenter(tx);
        m.hy = tileCenter(ty);
        m.hr = POST_LEASH_PX;
        return true;
      }
    }
  }
  return false;
}

/** Roll a creature's loot into stacks and gold. */
export function rollLoot(kind: MonsterKind): { items: { kind: ItemKind; n: number }[]; gold: number } {
  const d = MONSTER_DEFS[kind];
  const items: { kind: ItemKind; n: number }[] = [];
  for (const e of d.loot) {
    if (Math.random() < e.chance) {
      const n = rndi(e.n[0], e.n[1]);
      if (n > 0) items.push({ kind: e.kind, n });
    }
  }
  return { items, gold: rndi(d.gold[0], d.gold[1]) };
}

/* ---------------------------------------------------------------- *
 *  Hunting
 * ---------------------------------------------------------------- */

/** Who the creatures are after. Read live: a shot aims at where they are when
 *  it leaves the bow. */
export interface Prey {
  x: number;
  y: number;
  /** The tile they claim, which may be ahead of x, y in the middle of a step. */
  tx: number;
  ty: number;
  dead: boolean;
}

/** How fast this creature moves right now. */
export function monsterSpeed(m: Monster): number {
  return (m.slowS ?? 0) > 0 ? m.speed * MIRE_RUNE_MULT : m.speed;
}

export function tickMonsterSlows(w: World, dt: number): void {
  for (const m of w.monsters) if (m.slowS) m.slowS = Math.max(0, m.slowS - dt);
}

const crowd = new Crowd();

/**
 * Advance every creature on the map. `onHit(monster, ranged)` is called when
 * its blow or its shot LANDS, and the caller does the damage.
 *
 * Movement is Tibia's: a creature holds one tile, glides to its centre, and
 * from there may claim one of the eight around it. Bodies block, so at most
 * eight can ring the player.
 */
export function updateMonsters(
  w: World,
  dt: number,
  prey: Prey,
  onHit: (m: Monster, ranged: boolean) => void,
): void {
  const ptx = prey.tx;
  const pty = prey.ty;
  crowd.read(w);
  // Portals count as taken: a creature on the ladder would block the way out.
  const occ: Occupied = (tx, ty) =>
    (tx === ptx && ty === pty) || crowd.has(tx, ty) || onPortal(w, tx, ty) || inHaven(w, tx, ty);

  const step = (m: Monster, sx: number, sy: number): boolean => {
    const { tx, ty } = m;
    if (!tryStep(w, m, sx, sy, occ)) return false;
    crowd.move(tx, ty, m.tx, m.ty);
    m.dir = dirToward(sx, sy, m.dir);
    return true;
  };

  /**
   * One step towards (gx, gy): any free square that is closer. When all of
   * those are taken it walks round, at the same distance, each creature its own
   * way (`orbit`), so a pack flows around its prey instead of queueing.
   */
  const chaseStep = (m: Monster, gx: number, gy: number): boolean => {
    const curC = chebTiles(m.tx, m.ty, gx, gy);
    let best: readonly [number, number] | null = null;
    let bestO = Infinity;
    let arc: readonly [number, number] | null = null;
    for (const s of STEPS8) {
      const nx = m.tx + s[0];
      const ny = m.ty + s[1];
      if (!walkable(w, nx, ny) || occ(nx, ny)) continue;
      const c = chebTiles(nx, ny, gx, gy);
      if (c < curC) {
        const o = octile(nx, ny, gx, gy);
        if (o < bestO) { bestO = o; best = s; }
      } else if (c === curC && !arc) {
        const cross = s[0] * (gy - m.ty) - s[1] * (gx - m.tx);
        if (Math.sign(cross) === m.orbit) arc = s;
      }
    }
    const pick = best ?? arc;
    return pick !== null && step(m, pick[0], pick[1]);
  };

  /** One step away from the prey; with nowhere to go it holds its ground. */
  const retreatStep = (m: Monster): boolean => {
    let best: readonly [number, number] | null = null;
    let bestO = octile(m.tx, m.ty, ptx, pty);
    for (const s of STEPS8) {
      const nx = m.tx + s[0];
      const ny = m.ty + s[1];
      if (!walkable(w, nx, ny) || occ(nx, ny)) continue;
      const o = octile(nx, ny, ptx, pty);
      if (o > bestO) { bestO = o; best = s; }
    }
    return best !== null && step(m, best[0], best[1]);
  };

  for (const m of w.monsters) {
    m.hurtT = Math.max(0, m.hurtT - dt);
    m.aggroT = Math.max(0, m.aggroT - dt);
    m.atkCd -= dt;
    if (m.spellCd) for (let i = 0; i < m.spellCd.length; i++) m.spellCd[i] -= dt;
    const cheb = chebTiles(m.tx, m.ty, ptx, pty);
    // Too far to be seen or to see anyone: it does not move at all.
    if (cheb > MONSTER_SLEEP_TILES && m.aggroT <= 0) {
      m.engaged = false;
      m.seen = undefined;
      continue;
    }
    // Winding up a spell roots it. That is the warning.
    if (isCasting(m)) continue;
    // Pushed onto a portal somehow: step off it.
    if (onPortal(w, m.tx, m.ty)) STEPS8.some(([sx, sy]) => step(m, sx, sy));

    const def = MONSTER_DEFS[m.kind];
    const d = dist(m.x, m.y, prey.x, prey.y);
    // It sees a little further once it is after someone, so walking the edge of
    // its sight does not make it flicker in and out of the chase.
    const provoked = m.aggroT > 0 || d < (m.engaged ? MONSTER_AGGRO_HOLD_RANGE : MONSTER_AGGRO_RANGE);
    m.engaged = provoked;
    const hunting = provoked && !prey.dead;
    const sees = hunting && lineOfSight(w, m.x, m.y, prey.x, prey.y);

    tickHealer(w, m, dt, provoked);

    if (provoked && isFleeing(m)) {
      let budget = monsterSpeed(m) * dt;
      for (let i = 0; i < 4 && budget > 0; i++) {
        budget = glideWalker(m, budget);
        if (budget <= 0 || !retreatStep(m)) break;
      }
      continue;
    }

    // The big attacks come before the ordinary ones, or a creature standing
    // next to its prey would never get to them.
    if (def.spells && sees) {
      m.spellCd ??= def.spells.map((sp) => sp.firstS ?? 0);
      for (let i = 0; i < def.spells.length; i++) {
        const sp = def.spells[i];
        if (m.spellCd[i] > 0 || (sp.range > 0 && d > sp.range)) continue;
        m.dir = dirToward(ptx - m.tx, pty - m.ty, m.dir);
        if (!beginCast(w, m, sp, ptx, pty)) continue;
        m.spellCd[i] = sp.cooldownS;
        m.atkCd = Math.max(m.atkCd, castTime(m, sp) + 0.3);
        break;
      }
      if (isCasting(m)) continue;
    }

    if (hunting && cheb <= 1) {
      m.dir = dirToward(ptx - m.tx, pty - m.ty, m.dir);
      if (m.atkCd <= 0) {
        m.atkCd = m.atkRate;
        act(w, m.id, "attack");
        landIn(w, hitDelay("attack", LOOKS[def.look]), () => { if (m.hp > 0) onHit(m, false); });
      }
      glideWalker(m, monsterSpeed(m) * dt);
      continue;
    }

    const rd = def.ranged;
    if (rd && sees && d <= rd.range) {
      if (m.atkCd <= 0) {
        m.atkCd = m.atkRate;
        m.dir = dirToward(ptx - m.tx, pty - m.ty, m.dir);
        act(w, m.id, rd.fx ? "cast" : "shoot");
        landIn(w, hitDelay("shoot", LOOKS[def.look]), () => { if (m.hp > 0) loose(w, m, rd, prey, onHit); });
      }
      if (!rd.brute) {
        // Keeps its distance: backs away tile by tile when the prey closes in.
        const keep = Math.max(2, Math.round(Math.min(rd.range * 0.5, 128) / TILE));
        let budget = monsterSpeed(m) * dt;
        for (;;) {
          budget = glideWalker(m, budget);
          if (budget <= 0 || chebTiles(m.tx, m.ty, ptx, pty) >= keep || !retreatStep(m)) break;
        }
        continue;
      }
    }

    // Seeing the prey decides WHERE it walks, not whether: with the view
    // broken it goes to the last square it saw them on, and gives up there.
    if (sees) m.seen = { tx: ptx, ty: pty };
    else if (!provoked) m.seen = undefined;
    const goal = sees ? { tx: ptx, ty: pty } : m.seen;
    if (goal && cheb > 1) {
      let budget = monsterSpeed(m) * dt;
      for (;;) {
        budget = glideWalker(m, budget);
        if (!sees && m.tx === goal.tx && m.ty === goal.ty) { m.seen = undefined; break; }
        if (budget <= 0) break;
        if (sees && chebTiles(m.tx, m.ty, goal.tx, goal.ty) <= 1) break;
        if (!chaseStep(m, goal.tx, goal.ty)) break;
      }
      continue;
    }

    // Nothing to do: stroll, and turn back when it has strayed from its post.
    const budget = glideWalker(m, monsterSpeed(m) * 0.5 * dt);
    if (budget <= 0) continue;
    if (m.hr && m.hx !== undefined && m.hy !== undefined && dist(m.x, m.y, m.hx, m.hy) > m.hr) {
      chaseStep(m, toTile(m.hx), toTile(m.hy));
      continue;
    }
    m.wanderT -= dt;
    if (m.wanderT > 0) continue;
    m.wanderT = rnd(1, 3);
    if (Math.random() < 0.4) continue;
    const [sx, sy] = STEPS8[rndi(0, 7)];
    step(m, sx, sy);
  }
}

/** The shot leaves; the hit is felt when it arrives. */
function loose(
  w: World, m: Monster, rd: RangedDef, prey: Prey, onHit: (m: Monster, ranged: boolean) => void,
): void {
  const fromY = m.y - 16;
  const toY = prey.y - 12;
  let flight: number;
  if (rd.fx) {
    flight = bolt(w, m.x, fromY, prey.x, toY, rd.fx.el, rd.fx.tier);
    blast(w, prey.tx, prey.ty, rd.fx.el, rd.fx.tier, "hit", flight);
  } else {
    flight = Math.max(0.06, dist(m.x, m.y, prey.x, prey.y) / SHOT_SPEED);
    projectile(w, {
      fromX: m.x, fromY, toX: prey.x, toY,
      p: 0, dur: flight, look: rd.shot, color: rd.color, wide: rd.wide,
    });
  }
  landIn(w, flight, () => {
    if (rd.lands) spark(w, prey.x, prey.y, rd.lands);
    onHit(m, true);
  });
}
