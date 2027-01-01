/** The player walking: the way to a goal, and which way they face. */
import type { Game } from "../game.ts";
import type { Player } from "../entities/player.ts";
import type { World } from "../world/types.ts";
import { PATH_RETRY_S } from "../config.ts";
import { Crowd } from "../world/crowd.ts";
import { glideWalker, tryStep, findPath, type Occupied } from "../world/grid.ts";
import { onPortal } from "../world/collision.ts";
import { dirToward } from "../systems/anims.ts";

/** How many squares a search may look at for somebody who has clicked far off on
 *  the map: enough to find the bridge on the other side of the island. */
const FAR_NODES = 24000;

/** The route a player is following and the goal it was planned for. */
interface Route {
  steps: { x: number; y: number }[];
  key: string;
  /** Seconds before looking again, after a search that found no way there. */
  wait: number;
}

const routes = new WeakMap<Player, Route>();

function routeOf(p: Player): Route {
  let r = routes.get(p);
  if (!r) routes.set(p, r = { steps: [], key: "", wait: 0 });
  return r;
}

/** Steps taken by hand make any planned route stale. */
export function forgetRoute(p: Player): void {
  const r = routeOf(p);
  r.key = "";
  r.wait = 0;
}

export function coolRoute(p: Player, dt: number): void {
  const r = routeOf(p);
  if (r.wait > 0) r.wait -= dt;
}

const crowd = new Crowd();

/** The squares other bodies stand on: nobody walks through anybody. */
export function playerOcc(world: World): Occupied {
  crowd.read(world);
  return (tx, ty) => crowd.has(tx, ty);
}

/**
 * Walk the player towards a tile, spending up to `budget` px. The route is kept
 * and planned again only when the goal moves or someone steps into the way.
 *
 * A `chase` after something that moves plans again only every PATH_RETRY_S once
 * a search has come back without a way: a creature across the water will not be
 * any closer next frame.
 *
 * True while getting somewhere; false is "stuck or arrived", and the caller
 * lets go of the goal.
 */
export function walkGrid(
  g: Game, world: World, gx: number, gy: number, budget: number, chase = false,
): boolean {
  const P = g.player;
  const r = routeOf(P);
  const bodies = playerOcc(world);
  // Nobody falls down a manhole on their way past it: only who asks for that square
  // is walked onto it.
  const occ: Occupied = (tx, ty) => bodies(tx, ty) || (onPortal(world, tx, ty) && !(tx === gx && ty === gy));
  const key = `${world.key}:${gx},${gy}`;
  if (key !== r.key) {
    r.key = key;
    r.steps = [];
  }
  const step = (): boolean => {
    const next = r.steps[0];
    if (!next) return false;
    const sx = next.x - P.tx;
    const sy = next.y - P.ty;
    if (Math.abs(sx) > 1 || Math.abs(sy) > 1 || !tryStep(world, P, sx, sy, occ)) return false;
    r.steps.shift();
    P.dir = dirToward(sx, sy, P.dir);
    return true;
  };
  let moved = false;
  let searched = false;
  for (;;) {
    const left = glideWalker(P, budget);
    if (left < budget) moved = true;
    budget = left;
    if (budget <= 0 || (P.tx === gx && P.ty === gy)) return moved;
    if (!step()) {
      if (searched || (chase && r.wait > 0)) return moved;
      searched = true;
      r.steps = findPath(world, P.tx, P.ty, gx, gy, occ, chase ? undefined : { maxNodes: FAR_NODES });
      const end = r.steps[r.steps.length - 1];
      r.wait = end && end.x === gx && end.y === gy ? 0 : PATH_RETRY_S;
      if (!step()) return moved;
    }
    moved = true;
  }
}
