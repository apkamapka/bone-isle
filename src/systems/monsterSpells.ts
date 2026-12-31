/**
 * Spells cast BY creatures: the big attacks, aimed at ground rather than at a
 * body. A cast commits to its footprint, roots the caster for the wind-up and
 * only then lands, so a creature that stops dead is the warning.
 *
 *   bolt   one tile, under the target
 *   cone   a breath: rows fanning out, each a beat after the one before
 *   line   one tile wide, further than a cone, and stopped by the first wall
 *   field  a plus of tiles that keeps burning whoever stands in it
 *   nova   the eight tiles touching the caster, the answer to being hugged; with a
 *          `radius` everything that far around it
 *
 * Footprints are filtered with `groundBlocked()`, never `walkable()`: walls and
 * water stop a blast, trees and rocks do not.
 */
import { TILE } from "../config.ts";
import { hitDelay } from "./anims.ts";
import { act, blast, bolt } from "./fxEvents.ts";
import { addField, burningTiles } from "./fields.ts";
import { ELEMENT_COLOR, type Element, type Tier } from "../systems/elements.ts";
import { LOOKS } from "../content/looks.ts";
import { MONSTER_DEFS } from "../content/monsters.ts";
import { groundBlocked } from "../world/collision.ts";
import { rndi } from "../util.ts";
import { mobDamageMult } from "./elite.ts";
import type { Monster, World } from "../world/types.ts";

/** The four footprints a monster can throw. */
export type SpellShape = "bolt" | "cone" | "line" | "field" | "nova";

export interface MonsterSpell {
  /** Shown in the float text when it lands, so a player can name what hit. */
  name: string;
  element: Element;
  /** FX tier ONLY. Damage comes from `dmg`; the two are deliberately
   *  unlinked so a level-20 caster can throw tier-III-looking fire and a
   *  level-50 one can throw the humble tier-I sheet. */
  tier: Tier;
  shape: SpellShape;
  /** Damage roll, applied in full to anything caught. Elemental, so it
   *  ignores armor exactly as the player's crystals do. */
  dmg: readonly [number, number];
  /** Cast range in px. 0 for the shapes anchored on the caster. */
  range: number;
  cooldownS: number;
  /** Seconds into its first fight before it tries this one. */
  firstS?: number;
  /** A boss's own attack: plays the extra animation from its pack. */
  super?: true;
  /** Its own animation shows all there is to see: nothing is painted on the tiles. */
  own?: true;
  /** Seconds from the first frame to the spell landing. Without one it is the
   *  release frame of the animation (content/looks.ts). */
  windupS?: number;
  /** It lands again and again: so many seconds after the first time. */
  again?: readonly number[];
  /** How long the caster stands there afterwards, seconds. */
  restS?: number;
  /** nova: how many tiles out it reaches; one without it. */
  radius?: number;
  /** cone/line: how many tiles deep. Ignored by the other shapes. */
  depth?: number;
  /** field: how long each tile burns, seconds. */
  fieldS?: number;
  /** field: seconds between damage ticks while standing in it. */
  tickS?: number;
}

const actOf = (s: MonsterSpell): "super" | "cast" => (s.super ? "super" : "cast");

/** How long this creature stands rooted before the spell lands. */
export function windupOf(m: Monster, s: MonsterSpell): number {
  return s.windupS ?? hitDelay(actOf(s), LOOKS[MONSTER_DEFS[m.kind].look]);
}

/** And how long until it can move again. */
export function castTime(m: Monster, s: MonsterSpell): number {
  return windupOf(m, s) + (s.again?.at(-1) ?? 0) + (s.restS ?? 0);
}

/** A cast that has been committed to and is not over yet. */
interface Pending {
  world: World;
  caster: Monster;
  spell: MonsterSpell;
  /** The footprint, resolved AT CAST TIME and never re-aimed. */
  tiles: readonly { tx: number; ty: number; delay: number }[];
  t: number;
  /** When it lands, soonest first; what is left of them. */
  beats: number[];
  over: number;
}

const pending: Pending[] = [];

/** Seconds since the module woke up. */
let clock = 0;

/**
 * When each burning tile may next charge the player, keyed `world|tx|ty`. Kept
 * here and not on the field, so lighting a tile again makes it burn longer but
 * never bite more often.
 */
const fieldClock = new Map<string, number>();

/** True while this creature is mid-cast and must hold still. */
export function isCasting(m: Monster): boolean {
  return pending.some((p) => p.caster === m);
}

/** The four tiles orthogonally touching a centre, plus the centre itself. */
const PLUS: readonly (readonly [number, number])[] = [
  [0, 0], [0, -1], [0, 1], [-1, 0], [1, 0],
];

/** The step direction from one tile toward another, snapped to the eight compass points. */
function step8(fx: number, fy: number, tx: number, ty: number): readonly [number, number] {
  const dx = tx - fx;
  const dy = ty - fy;
  if (dx === 0 && dy === 0) return [1, 0];
  const s = Math.sign;
  // A bearing within ~22.5 degrees of an axis snaps to that axis; everything
  // else is a diagonal. Comparing against half the dominant component is the
  // same test without the trigonometry.
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ay * 2 < ax) return [s(dx), 0];
  if (ax * 2 < ay) return [0, s(dy)];
  return [s(dx), s(dy)];
}

/** The tiles a spell covers and the beat each one lands on. */
export function spellFootprint(
  w: World, spell: MonsterSpell,
  fromTx: number, fromTy: number, toTx: number, toTy: number,
): { tx: number; ty: number; delay: number }[] {
  const out: { tx: number; ty: number; delay: number }[] = [];
  const push = (tx: number, ty: number, delay: number): void => {
    if (groundBlocked(w, tx, ty)) return;
    if (out.some((o) => o.tx === tx && o.ty === ty)) return;
    out.push({ tx, ty, delay });
  };
  switch (spell.shape) {
    case "bolt":
      push(toTx, toTy, 0);
      break;
    case "nova": {
      const far = spell.radius ?? 1;
      for (let oy = -far; oy <= far; oy++) {
        for (let ox = -far; ox <= far; ox++) if (ox || oy) push(fromTx + ox, fromTy + oy, 0);
      }
      break;
    }
    case "field":
      for (const [ox, oy] of PLUS) push(toTx + ox, toTy + oy, 0);
      break;
    case "line": {
      const [dx, dy] = step8(fromTx, fromTy, toTx, toTy);
      const reach = Math.max(1, spell.depth ?? 5);
      for (let r = 1; r <= reach; r++) {
        const tx = fromTx + dx * r;
        const ty = fromTy + dy * r;
        // The one shape that stops rather than skipping. `push` would quietly
        // drop the blocked tile and keep painting past it, which would let a
        // bolt reach through a wall and hit someone in the next room.
        if (groundBlocked(w, tx, ty)) break;
        // Tighter than a cone's 0.07: lightning crosses the room, it does not
        // roll across it.
        push(tx, ty, (r - 1) * 0.03);
      }
      break;
    }
    case "cone": {
      const [dx, dy] = step8(fromTx, fromTy, toTx, toTy);
      // Perpendicular in the same eight-way space. For a diagonal breath this
      // is also diagonal, so the fan stays square to the direction it travels.
      const px = -dy;
      const py = dx;
      const depth = Math.max(1, spell.depth ?? 3);
      for (let r = 1; r <= depth; r++) {
        // Widens to three and stops: a cone that keeps opening is a screen
        // wipe by row four, and there is nowhere left to stand.
        const halfW = r === 1 ? 0 : 1;
        for (let o = -halfW; o <= halfW; o++) {
          push(fromTx + dx * r + px * o, fromTy + dy * r + py * o, (r - 1) * 0.07);
        }
      }
      break;
    }
  }
  return out;
}

/** Commit `m` to casting `spell` at a tile. Returns false when the footprint came out empty — a
 *  breath aimed into a wall should not lock the creature in place for two thirds of a second and
 *  put its spell on cooldown. */
export function beginCast(
  w: World, m: Monster, spell: MonsterSpell, toTx: number, toTy: number,
): boolean {
  const foot = spellFootprint(w, spell, m.tx, m.ty, toTx, toTy);
  if (!foot.length) return false;
  const first = windupOf(m, spell);
  pending.push({
    world: w, caster: m, spell, tiles: foot, t: 0,
    beats: [first, ...(spell.again ?? []).map((s) => first + s)], over: castTime(m, spell),
  });
  act(w, m.id, actOf(spell));
  return true;
}

/** Somebody at the player's side whom a spell may catch as well. */
export interface Bystander {
  tx: number;
  ty: number;
  hurt: (dmg: number) => void;
}

/** Advance every pending cast and every burning tile. */
export function updateMonsterSpells(
  w: World, dt: number,
  target: { tx: number; ty: number; dead: boolean },
  hurt: (dmg: number, el: Element, name: string | null) => void,
  beside?: Bystander,
): void {
  clock += dt;
  for (let i = pending.length - 1; i >= 0; i--) {
    const p = pending[i];
    if (p.world !== w) continue;
    // A caster killed mid-windup takes its spell with it. Anything else means
    // a corpse finishing a fireball, which nobody will read as intended.
    if (p.caster.hp <= 0 || !w.monsters.includes(p.caster)) {
      pending.splice(i, 1);
      continue;
    }
    p.t += dt;
    if (p.t >= p.over) pending.splice(i, 1);
    while (p.beats.length && p.t >= p.beats[0]) {
      p.beats.shift();
      land(w, p, target, hurt, beside);
    }
  }

  // burning ground: one bite per tile per `tickS`, and only while you stand
  // on it. The clock is per TILE, so walking across three fields in a row
  // costs three ticks and standing in one costs one.
  const hot = burningTiles(w);
  const bite = (f: (typeof hot)[number], who: string, at: { tx: number; ty: number }, fn: (dmg: number) => void): void => {
    if (f.tx !== at.tx || f.ty !== at.ty) return;
    const key = `${w.key}|${f.tx}|${f.ty}${who}`;
    if (clock < (fieldClock.get(key) ?? 0)) return;
    fieldClock.set(key, clock + FIELD_TICK_S);
    fn(rndi(FIELD_TICK_DMG[0], FIELD_TICK_DMG[1]));
  };
  for (const f of hot) {
    // No label: the fire under your feet is the label.
    if (!target.dead) bite(f, "", target, (dmg) => hurt(dmg, f.el, null));
    if (beside) bite(f, "|beside", beside, beside.hurt);
  }
  // Tiles that have gone out stop taking up space in the clock.
  if (fieldClock.size > 64) {
    const live = new Set(hot.map((f) => `${w.key}|${f.tx}|${f.ty}`));
    for (const k of fieldClock.keys()) if (!live.has(k.replace("|beside", ""))) fieldClock.delete(k);
  }
}

/** What standing in fire costs, and how often. */
export const FIELD_TICK_S = 1.0;
export const FIELD_TICK_DMG: readonly [number, number] = [14, 30];

/** Paint the footprint, roll the damage, and light anything that lingers. */
function land(
  w: World, p: Pending,
  target: { tx: number; ty: number; dead: boolean },
  hurt: (dmg: number, el: Element, name: string | null) => void,
  beside?: Bystander,
): void {
  const { spell, caster } = p;
  for (const { tx, ty, delay } of p.tiles) {
    if (spell.shape === "field") {
      addField(w, tx, ty, spell.element, spell.tier, spell.fieldS ?? 6);
    } else if (!spell.own) {
      blast(w, tx, ty, spell.element, spell.tier, "burst", delay);
    }
  }
  // The bolt is thrown for the shapes that travel to a point. A cone comes out
  // of the mouth and a nova is already on top of you; neither has anything to
  // throw, and drawing one would put a fireball inside the creature's chest.
  if (spell.shape === "bolt" || spell.shape === "field") {
    const { tx, ty } = p.tiles[0];
    bolt(
      w, caster.x, caster.y - 12,
      tx * TILE + TILE / 2, ty * TILE + TILE / 2,
      spell.element, spell.tier,
    );
  }
  // A field has no impact damage of its own: the fire IS the attack.
  if (spell.shape === "field") return;
  const caught = (at: { tx: number; ty: number }): boolean => p.tiles.some((t) => t.tx === at.tx && t.ty === at.ty);
  const roll = (): number => Math.round(rndi(spell.dmg[0], spell.dmg[1]) * mobDamageMult(caster));
  if (!target.dead && caught(target)) hurt(roll(), spell.element, spell.name);
  if (beside && caught(beside)) beside.hurt(roll());
}

/** The tiles every committed cast is currently aimed at. */
export function telegraphTiles(w: World): { tx: number; ty: number; heat: number; color: string }[] {
  const out: { tx: number; ty: number; heat: number; color: string }[] = [];
  for (const p of pending) {
    if (p.world !== w || !p.beats.length) continue;
    const heat = Math.min(1, p.t / Math.max(0.01, windupOf(p.caster, p.spell)));
    const color = ELEMENT_COLOR[p.spell.element];
    for (const { tx, ty } of p.tiles) out.push({ tx, ty, heat, color });
  }
  return out;
}

/** Live count. Tests and nothing else. */
export function pendingCastCount(): number {
  return pending.length;
}

/** Drop every pending cast — travelling between islands, and the tests. */
export function clearMonsterSpells(): void {
  pending.length = 0;
  fieldClock.clear();
}

/** Reset the tick clock as well. Tests only — the game never rewinds. */
export function resetMonsterSpellClock(): void {
  clock = 0;
}
