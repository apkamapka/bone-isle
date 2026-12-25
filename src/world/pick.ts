/** Which of several nearby things did the player point at? Everything that finds something under
 *  the pointer goes through here, so a click, a look and a menu never disagree. */
import { toTile } from "./grid.ts";

export interface Point {
  x: number;
  y: number;
}

/** The nearest thing in `list` to `at`, or null if nothing is close enough. A thing on the very
 *  tile that was pointed at always beats a neighbour. */
export function nearestHit<T extends Point>(
  list: readonly T[], at: Point, keep?: (t: T) => boolean,
): T | null {
  const tx = toTile(at.x);
  const ty = toTile(at.y);
  let best: T | null = null;
  let bestScore = Infinity;
  for (const e of list) {
    if (keep && !keep(e)) continue;
    const ex = toTile(e.x);
    const ey = toTile(e.y);
    if (Math.abs(ex - tx) > 1 || Math.abs(ey - ty) > 1) continue;
    /* 1e6 is simply "further than any pixel distance inside a 3x3 tile box", which makes the
     * on-tile test a hard sort key rather than a heavy thumb on the scale. */
    const onTile = ex === tx && ey === ty ? 0 : 1e6;
    const score = onTile + Math.hypot(e.x - at.x, e.y - at.y);
    // `<=`, not `<`: on a tie the LATER entry wins, and later is higher in
    // the pile. See rule 3 above — this single character is the difference
    // between picking up what you can see and picking up what is under it.
    if (score <= bestScore) { bestScore = score; best = e; }
  }
  return best;
}

export interface Footprinted {
  tx: number;
  ty: number;
}

/** The tile-addressed thing whose footprint covers (tx,ty), or null. */
export function footprintHit<T extends Footprinted>(
  list: readonly T[], tx: number, ty: number, size: (t: T) => { w: number; h: number },
): T | null {
  for (const e of list) {
    const { w, h } = size(e);
    if (tx >= e.tx && tx < e.tx + w && ty >= e.ty && ty < e.ty + h) return e;
  }
  return null;
}
