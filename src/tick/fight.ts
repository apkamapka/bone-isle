/** Fighting: the shots and swings at the mark, and what a fire does to whoever
 *  stands in it. */
import type { Game } from "../game.ts";
import type { Player, Target } from "../entities/player.ts";
import type { BurnTile, World } from "../world/types.ts";
import { ARROW_MISS_WARN_S, MELEE_REACH_PX, MIN_ELEMENTAL_DAMAGE } from "../config.ts";
import { dist, rndi } from "../util.ts";
import { equippedBow } from "../items.ts";
import { lineOfSight } from "../world/collision.ts";
import { dirToward } from "../systems/anims.ts";
import { playerAttack, playerShoot, hitDummy, shootDummy, hurtPlayer, burnMonster } from "../systems/combat.ts";
import { BURN_TICK_S, BURN_DMG, elementEdgeMultiplier } from "../systems/elements.ts";
import { playerElement } from "../systems/tower.ts";
import { tell, refuseFromProtection } from "../intents/actor.ts";
import { targetMob, targetStruct, targetPoint, attackMode, type AttackMode } from "./targets.ts";

/** Seconds until "no arrows" may be said again, per player. */
const arrowWarn = new WeakMap<Player, number>();

/** Say "no arrows", once per ARROW_MISS_WARN_S and not once per swing. */
export function warnNoArrows(g: Game): void {
  const P = g.player;
  if ((arrowWarn.get(P) ?? 0) > 0) return;
  arrowWarn.set(P, ARROW_MISS_WARN_S);
  tell(g, "no arrows", "#ff9e6a");
}

export function coolArrowWarning(P: Player, dt: number): void {
  const left = arrowWarn.get(P) ?? 0;
  if (left > 0) arrowWarn.set(P, Math.max(0, left - dt));
}

function face(P: Player, x: number, y: number): void {
  P.dir = dirToward(x - P.x, y - P.y, P.dir);
}

/**
 * Keep shooting the mark while it is in range, in sight and the bow is ready.
 * Runs every frame whatever the feet are doing, so you can walk away and still
 * loose arrows.
 */
export function tickRangedFire(g: Game, mode: AttackMode): void {
  const P = g.player;
  if (refuseFromProtection(g)) return;
  const t = P.target;
  if (!t || !mode.arrow) return;
  if (t.kind === "mob") {
    const m = targetMob(g, t);
    if (!m || m.hp <= 0) { P.target = null; return; }
    face(P, m.x, m.y);
    if (P.atkCd <= 0 && dist(P.x, P.y, m.x, m.y) <= mode.reach
      && lineOfSight(g.current, P.x, P.y, m.x, m.y)) {
      P.atkCd = P.atkRate;
      playerShoot(g.current, P, m, mode.arrow);
    }
  } else if (t.kind === "dummy") {
    const tp = targetPoint(g);
    const st = targetStruct(g, t);
    if (!tp || !st) return;
    face(P, tp.x, tp.y);
    if (P.atkCd <= 0 && dist(P.x, P.y, tp.x, tp.y) <= mode.reach) {
      P.atkCd = P.atkRate;
      shootDummy(g.current, P, st, mode.arrow);
    }
  }
}

/** The sword-arm mirror of the above: the mark takes a swing whenever it is
 *  within reach, also while the player walks or has a window open. */
export function tickMeleeFire(g: Game): void {
  const P = g.player;
  if (refuseFromProtection(g)) return;
  const t = P.target;
  if (!t || t.kind !== "mob") return;
  const m = targetMob(g, t);
  if (!m || m.hp <= 0) { P.target = null; return; }
  if (P.atkCd > 0 || dist(P.x, P.y, m.x, m.y) > MELEE_REACH_PX) return;
  P.atkCd = P.atkRate;
  face(P, m.x, m.y);
  // a bow with an empty quiver still pokes, but it says so
  if (equippedBow(P.eq)) warnNoArrows(g);
  playerAttack(g.current, P, m);
}

/** A blow or a shot at a creature or a training dummy the player walked up to. */
export function strike(g: Game, t: Target): void {
  const P = g.player;
  const mode = attackMode(g);
  if (t.kind === "mob") {
    if (mode.ranged) tickRangedFire(g, mode);
    else tickMeleeFire(g);
    return;
  }
  if (t.kind !== "dummy") return;
  const st = targetStruct(g, t);
  if (!st) { P.target = null; return; }
  if (P.atkCd > 0) return;
  P.atkCd = P.atkRate;
  const tp = targetPoint(g);
  if (tp) face(P, tp.x, tp.y);
  if (mode.ranged && mode.arrow) {
    shootDummy(g.current, P, st, mode.arrow);
  } else if (st.key === "range") {
    tell(g, "you need a bow and arrows", "#e0a06a");
    P.target = null;
  } else {
    if (equippedBow(P.eq)) warnNoArrows(g);
    hitDummy(g.current, P, st);
  }
}

/* ---------------- burning squares ---------------- */

/** The map's burning squares by tile. They never move, so they are read once. */
const burnsOf = new WeakMap<World, Map<number, BurnTile>>();

function burnAt(w: World, tx: number, ty: number): BurnTile | undefined {
  let map = burnsOf.get(w);
  if (!map) {
    map = new Map(w.burns.map((b) => [b.ty * w.w + b.tx, b]));
    burnsOf.set(w, map);
  }
  return map.get(ty * w.w + tx);
}

/** Seconds of game time, for telling when a square may bite again. */
let clock = 0;
/** When each burning square may bite this player again. */
const bites = new WeakMap<Player, Map<BurnTile, number>>();

/**
 * Standing in a fire burns: elemental, so past shield and armor, one bite per
 * square per BURN_TICK_S. Crossing three of them costs three bites, standing in
 * one costs one a second.
 */
export function tickPlayerBurn(g: Game, world: World, dt: number): void {
  const P = g.player;
  clock += dt;
  if (P.dead) return;
  const b = burnAt(world, P.tx, P.ty);
  if (!b) return;
  let next = bites.get(P);
  if (!next) bites.set(P, next = new Map());
  if (clock < (next.get(b) ?? 0)) return;
  next.set(b, clock + BURN_TICK_S);
  const raw = rndi(BURN_DMG[0], BURN_DMG[1]) * elementEdgeMultiplier(b.el, playerElement());
  hurtPlayer(world, P, Math.max(MIN_ELEMENTAL_DAMAGE, Math.round(raw)), true);
}

/** The same squares burn creatures. */
export function tickMonsterBurn(g: Game, world: World): void {
  if (!world.burns.length) return;
  for (const m of [...world.monsters]) {
    if (m.hp <= 0 || (m.burnAt ?? 0) > clock) continue;
    const b = burnAt(world, m.tx, m.ty);
    if (!b) continue;
    m.burnAt = clock + BURN_TICK_S;
    burnMonster(world, g.player, m, b.el, rndi(BURN_DMG[0], BURN_DMG[1]));
  }
}
