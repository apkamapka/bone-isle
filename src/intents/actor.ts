/** Who a request is made by, and the questions every request asks about them. A request (attack
 *  that, put this there, buy that) checks everything itself and answers through `tell`, so it means
 *  the same from a click, a key or, one day, a message from a client. */
import { homeWorld, onHome, type Game } from "../game.ts";
import type { Npc, Structure } from "../world/types.ts";
import { PANEL_REACH_TILES, USE_RANGE_PX } from "../config.ts";
import { dist } from "../util.ts";
import { chebToPoint } from "../world/grid.ts";
import { isSafeTile } from "../world/collision.ts";
import { structGap } from "../systems/building.ts";
import { floatSelf, logLine } from "../systems/fxEvents.ts";

/** The colour a plain remark to the player is written in. */
export const TELL_COLOR = "#ffe9a8";

/** Say something to the player who asked. */
export function tell(g: Game, text: string, color = TELL_COLOR): void {
  const p = g.player;
  floatSelf(g.current, p.x, p.y - 60, text, color);
  logLine(text, color);
}

/** Within arm's reach of a loose thing in the world — a body, a container on the floor. One square,
 *  counted on the grid, so a diagonal neighbour counts and a tile two along never does. */
export function withinReach(g: Game, x: number, y: number): boolean {
  return chebToPoint(g.player.tx, g.player.ty, x, y) <= PANEL_REACH_TILES;
}

/** The same reach, against a placed structure's footprint. */
export function structInReach(g: Game, s: Structure): boolean {
  return structGap(s, g.player.tx, g.player.ty) <= PANEL_REACH_TILES;
}

/** Is the player near any owned Home-Isle structure of the given kinds? The
 *  Forge and the Tower answer only to someone standing at them. */
export function nearStructure(g: Game, ...keys: string[]): boolean {
  if (!onHome(g)) return false;
  for (const s of homeWorld(g).structures) {
    if (!keys.includes(s.key)) continue;
    if (structInReach(g, s)) return true;
  }
  return false;
}

/** Is the player near an NPC accepted by `match` on the current island? A
 *  counter serves only whoever is standing at it. */
export function nearNpc(g: Game, match: (n: Npc) => boolean): boolean {
  const P = g.player;
  return g.current.npcs.some((n) => match(n) && dist(P.x, P.y, n.x, n.y) < USE_RANGE_PX);
}

/** Is the player standing somewhere they may not fight from? */
export function inProtection(g: Game): boolean {
  const P = g.player;
  return isSafeTile(g.current, P.tx, P.ty);
}

/** Refuse an attack made from a protection zone, and say so once. */
export function refuseFromProtection(g: Game): boolean {
  const P = g.player;
  if (!inProtection(g)) return false;
  if (P.target) {
    P.target = null;
    tell(g, "no fighting from a protected zone", "#8ab6ff");
  }
  return true;
}
