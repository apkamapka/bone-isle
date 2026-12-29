/** Using an element on what stands in the way (content/barriers.ts). */
import type { Game } from "../game.ts";
import { BARRIERS } from "../content/barriers.ts";
import { ELEMENT_COLOR } from "../systems/elements.ts";
import { isAttuned } from "../systems/tower.ts";
import { act, blast, floatSelf, sound } from "../systems/fxEvents.ts";
import { dirToward } from "../systems/anims.ts";
import { groupOf, openBarrier } from "../world/barriers.ts";
import { STEPS8, chebTiles, placeWalker, tileCenter, walkable } from "../world/grid.ts";
import type { Barrier, World } from "../world/types.ts";
import { tell } from "./actor.ts";

/** The square itself, or a free one beside it. */
function landing(w: World, tx: number, ty: number): [number, number] {
  const free = (x: number, y: number): boolean =>
    walkable(w, x, y) && !w.monsters.some((m) => m.tx === x && m.ty === y) && !w.npcs.some((n) => n.tx === x && n.ty === y);
  const [ox, oy] = [[0, 0], ...STEPS8].find(([sx, sy]) => free(tx + sx, ty + sy)) ?? [0, 0];
  return [tx + ox, ty + oy];
}

/** The wind takes the player to its other end. */
function carry(g: Game, b: Barrier): void {
  const other = groupOf(g.current, b).find((o) => o !== b);
  if (!other) return;
  const [tx, ty] = landing(g.current, other.tx, other.ty);
  const P = g.player;
  placeWalker(P, tileCenter(tx), tileCenter(ty));
  P.dest = null;
  P.target = null;
  P.gather = null;
}

/** Use it. It takes the right element awake in the player, and nothing else. */
export function useBarrier(g: Game, b: Barrier): void {
  const P = g.player;
  const w = g.current;
  if (P.dead || !w.barriers.includes(b)) return;
  if (chebTiles(P.tx, P.ty, b.tx, b.ty) > 1) { tell(g, "too far away", "#d96a5a"); return; }
  const def = BARRIERS[b.kind];
  if (b.openS > 0 && b.kind !== "pillar") return;
  const color = def.el ? ELEMENT_COLOR[def.el] : "#e0a06a";
  if (!def.el || !isAttuned(def.el)) { tell(g, def.hint, color); return; }
  P.dir = dirToward(b.tx - P.tx, b.ty - P.ty, P.dir);
  act(w, P.id, "cast");
  sound(def.sound, { world: w, x: tileCenter(b.tx), y: tileCenter(b.ty) });
  if (b.kind === "gust") carry(g, b);
  else {
    for (const o of groupOf(w, b)) if (o.kind === b.kind) blast(w, o.tx, o.ty, def.el, 0, "hit");
    openBarrier(w, b);
  }
  floatSelf(w, P.x, P.y - 60, def.done, color);
}
