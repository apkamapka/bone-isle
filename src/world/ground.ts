/** A square's pile: the loose stacks on one tile, in the order they were put there. The top one is
 *  what you see, take and look at. */
import { GROUND_DESPAWN_S } from "../config.ts";
import { ITEMS, isContainer } from "../items.ts";
import type { Bag, ItemKind } from "../items.ts";
import { toTile, tileCenter } from "./grid.ts";
import { nextEntityId } from "./entities.ts";
import type { GroundItem, World } from "./types.ts";

/** The one spot every loose stack on a square occupies: that tile's centre. */
export function pileSpot(x: number, y: number): { x: number; y: number } {
  return { x: tileCenter(toTile(x)), y: tileCenter(toTile(y)) };
}

/** True when two world points name the same square. */
export function sameTile(ax: number, ay: number, bx: number, by: number): boolean {
  return toTile(ax) === toTile(bx) && toTile(ay) === toTile(by);
}

/** Everything lying on the square that holds (x,y), bottom of the pile first. */
export function pileAt(w: World, x: number, y: number): GroundItem[] {
  return w.ground.filter((gi) => sameTile(gi.x, gi.y, x, y));
}

/** What lies on TOP of that square's pile, or null when the square is bare. */
export function topOfPile(w: World, x: number, y: number): GroundItem | null {
  for (let i = w.ground.length - 1; i >= 0; i--) {
    const gi = w.ground[i];
    if (sameTile(gi.x, gi.y, x, y)) return gi;
  }
  return null;
}

/** Lift an existing stack to the top of its own pile. Already-top is a no-op. */
export function raiseToTop(w: World, gi: GroundItem): void {
  const i = w.ground.indexOf(gi);
  if (i < 0 || i === w.ground.length - 1) return;
  w.ground.splice(i, 1);
  w.ground.push(gi);
}

/** May an incoming stack join the one already on top? */
function joinsTop(top: GroundItem, kind: ItemKind, contents?: Bag): boolean {
  if (contents || top.items) return false;
  if (isContainer(kind) || isContainer(top.kind)) return false;
  if (top.kind !== kind) return false;
  return ITEMS[kind].stack > 1;
}

/** Put `n` of `kind` on the square holding (x,y) and answer with the entry it landed in — the top
 *  one it merged into, or the new one now crowning the pile. The only way anything is added to
 *  `world.ground`. */
export function placeOnGround(
  w: World, kind: ItemKind, n: number, x: number, y: number,
  opts: { items?: Bag; t?: number } = {},
): GroundItem {
  const at = pileSpot(x, y);
  const top = topOfPile(w, at.x, at.y);
  if (top && joinsTop(top, kind, opts.items)) {
    top.n += n;
    return top;
  }
  const gi: GroundItem = {
    id: nextEntityId(), kind, n, x: at.x, y: at.y,
    t: opts.t ?? GROUND_DESPAWN_S,
    ...(opts.items ? { items: opts.items } : {}),
  };
  w.ground.push(gi);
  return gi;
}

/** Move a stack that is ALREADY on the floor onto the square holding (x,y). */
export function moveToPile(w: World, gi: GroundItem, x: number, y: number): GroundItem {
  const at = pileSpot(x, y);
  const top = topOfPile(w, at.x, at.y);
  if (top && top !== gi && joinsTop(top, gi.kind, gi.items)) {
    top.n += gi.n;
    const i = w.ground.indexOf(gi);
    if (i >= 0) w.ground.splice(i, 1);
    return top;
  }
  gi.x = at.x;
  gi.y = at.y;
  raiseToTop(w, gi);
  return gi;
}
