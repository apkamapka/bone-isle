/** Tile-grid movement core (Tibia-style). Every creature logically stands on exactly ONE tile
 *  (tx,ty) and its render position (x,y) glides smoothly toward that tile's centre. */
import { TILE } from "../config.ts";
import type { World } from "./types.ts";

/** Anything that walks the grid: logical tile + gliding render position. */
export interface GridWalker {
  x: number;
  y: number;
  tx: number;
  ty: number;
}

/** Pixel coordinate → tile index. */
export function toTile(p: number): number {
  return Math.floor(p / TILE);
}

/** Tile index → pixel centre of that tile. */
export function tileCenter(t: number): number {
  return t * TILE + TILE / 2;
}

/** Set both the logical tile AND the render position from a pixel point. */
export function placeWalker(e: GridWalker, px: number, py: number): void {
  e.tx = toTile(px);
  e.ty = toTile(py);
  e.x = tileCenter(e.tx);
  e.y = tileCenter(e.ty);
}

/** True when the render position sits exactly on the logical tile centre. */
export function atCenter(e: GridWalker): boolean {
  return e.x === tileCenter(e.tx) && e.y === tileCenter(e.ty);
}

/** In-bounds and not solid. The single terrain test for grid movement. */
export function walkable(w: World, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= w.w || ty >= w.h) return false;
  return !w.solid[ty][tx];
}

/** Occupancy probe: is the tile claimed by some OTHER body? */
export type Occupied = (tx: number, ty: number) => boolean;

/** Glide the render position toward the logical tile centre, spending up to `budget` pixels. */
export function glideWalker(e: GridWalker, budget: number): number {
  const cx = tileCenter(e.tx);
  const cy = tileCenter(e.ty);
  const dx = cx - e.x;
  const dy = cy - e.y;
  const d = Math.hypot(dx, dy);
  if (d <= budget) {
    e.x = cx;
    e.y = cy;
    return budget - d;
  }
  if (d > 0) {
    e.x += (dx / d) * budget;
    e.y += (dy / d) * budget;
  }
  return 0;
}

/** Claim a step onto the neighbouring tile (sx,sy ∈ {-1,0,1}). Succeeds only from the tile centre,
 *  onto walkable, unoccupied ground. */
export function tryStep(w: World, e: GridWalker, sx: number, sy: number, occ?: Occupied): boolean {
  if (!sx && !sy) return false;
  const nx = e.tx + sx;
  const ny = e.ty + sy;
  if (!walkable(w, nx, ny)) return false;
  if (occ && occ(nx, ny)) return false;
  e.tx = nx;
  e.ty = ny;
  return true;
}

/** Chebyshev distance in tiles — 1 means "adjacent, diagonals included". */
export function chebTiles(ax: number, ay: number, bx: number, by: number): number {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

/** The same distance, but to a loose world POINT — a corpse, a dropped stack. Squares are the unit
 *  interaction reach is written in: pixels lie about the diagonal (45.3 against 32) and lie worse
 *  about anything wider than a tile. */
export function chebToPoint(tx: number, ty: number, px: number, py: number): number {
  return chebTiles(tx, ty, toTile(px), toTile(py));
}

/** Quantise an analog direction (joystick / WASD sum) to one of 8 steps. */
export function stepDir(dx: number, dy: number): { sx: number; sy: number } {
  if (!dx && !dy) return { sx: 0, sy: 0 };
  const a = Math.atan2(dy, dx);
  const oct = Math.round(a / (Math.PI / 4));
  const DIRS: ReadonlyArray<readonly [number, number]> = [
    [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1],
  ];
  const [sx, sy] = DIRS[((oct % 8) + 8) % 8];
  return { sx, sy };
}

/** All 8 neighbour steps, orthogonals first. */
export const STEPS8: ReadonlyArray<readonly [number, number]> = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1],
];

/** Octile distance ×10 (diag=14) — the walking-time metric for 8-dir grids. */
export function octile(ax: number, ay: number, bx: number, by: number): number {
  const dx = Math.abs(ax - bx);
  const dy = Math.abs(ay - by);
  return 10 * Math.max(dx, dy) + 4 * Math.min(dx, dy);
}

/* ---------------- finding a way ---------------- */

interface PathOpts {
  /** The goal itself may be someone's tile (walking up to a creature). Default true. */
  goalMayBeOccupied?: boolean;
  /** How many squares it may look at before it settles for the best so far. */
  maxNodes?: number;
}

/* Scratch memory, kept between searches: a search over a whole map touches
 * thousands of squares, and making it anew each time is most of the cost. A
 * square's entries count only when its `seen` is this search's number. */
let seen = new Uint32Array(0);
let cost = new Int32Array(0);
let from = new Int32Array(0);
let search = 0;
let heapF = new Int32Array(1024);
let heapG = new Int32Array(1024);
let heapK = new Int32Array(1024);
let heapN = 0;

function heapPush(f: number, g: number, k: number): void {
  if (heapN === heapF.length) {
    const grow = (a: Int32Array<ArrayBuffer>): Int32Array<ArrayBuffer> => {
      const b = new Int32Array(a.length * 2);
      b.set(a);
      return b;
    };
    heapF = grow(heapF);
    heapG = grow(heapG);
    heapK = grow(heapK);
  }
  let i = heapN++;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heapF[p] <= f) break;
    heapF[i] = heapF[p]; heapG[i] = heapG[p]; heapK[i] = heapK[p];
    i = p;
  }
  heapF[i] = f; heapG[i] = g; heapK[i] = k;
}

/** Drop the smallest entry; read it from slot 0 before calling. */
function heapDrop(): void {
  const n = --heapN;
  if (n === 0) return;
  const f = heapF[n];
  const g = heapG[n];
  const k = heapK[n];
  let i = 0;
  for (;;) {
    let c = 2 * i + 1;
    if (c >= n) break;
    if (c + 1 < n && heapF[c + 1] < heapF[c]) c++;
    if (heapF[c] >= f) break;
    heapF[i] = heapF[c]; heapG[i] = heapG[c]; heapK[i] = heapK[c];
    i = c;
  }
  heapF[i] = f; heapG[i] = g; heapK[i] = k;
}

/**
 * The quickest way over free squares, 8 directions, as the list of tiles from
 * the first step to the goal. When the goal cannot be reached it leads to the
 * reachable square closest to it, the way a Tibia map click does.
 */
export function findPath(
  w: World,
  sx: number,
  sy: number,
  gx: number,
  gy: number,
  occ?: Occupied,
  opts?: PathOpts,
): { x: number; y: number }[] {
  const maxNodes = opts?.maxNodes ?? 6000;
  const goalOcc = opts?.goalMayBeOccupied ?? true;
  if (sx === gx && sy === gy) return [];
  const W = w.w;
  const size = W * w.h;
  if (seen.length < size) {
    seen = new Uint32Array(size);
    cost = new Int32Array(size);
    from = new Int32Array(size);
    search = 0;
  }
  search++;
  heapN = 0;
  const startKey = sy * W + sx;
  const goalKey = gy * W + gx;
  seen[startKey] = search;
  cost[startKey] = 0;
  from[startKey] = -1;
  let bestKey = startKey;
  let bestH = octile(sx, sy, gx, gy);
  heapPush(bestH, 0, startKey);
  for (let looked = 0; heapN > 0 && looked < maxNodes;) {
    const g = heapG[0];
    const key = heapK[0];
    heapDrop();
    if (g > cost[key]) continue; // an older, longer way to the same square
    looked++;
    if (key === goalKey) { bestKey = key; break; }
    const x = key % W;
    const y = (key - x) / W;
    const h = octile(x, y, gx, gy);
    if (h < bestH) { bestH = h; bestKey = key; }
    for (const [ox, oy] of STEPS8) {
      const nx = x + ox;
      const ny = y + oy;
      if (!walkable(w, nx, ny)) continue;
      const nk = ny * W + nx;
      const ng = g + (ox && oy ? 14 : 10);
      if (seen[nk] === search && ng >= cost[nk]) continue;
      if (occ && !(nk === goalKey && goalOcc) && occ(nx, ny)) continue;
      seen[nk] = search;
      cost[nk] = ng;
      from[nk] = key;
      heapPush(ng + octile(nx, ny, gx, gy), ng, nk);
    }
  }
  const out: { x: number; y: number }[] = [];
  for (let k = bestKey; k !== startKey; k = from[k]) out.push({ x: k % W, y: Math.floor(k / W) });
  return out.reverse();
}
