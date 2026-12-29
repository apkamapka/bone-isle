/**
 * The ground: maps drawn from tiles.
 *
 * A map's drawing is a sheet of tiles and layers of numbers saying which tile
 * goes where, bottom layer first, plus the bigger things that stand on it. It is
 * two files, public/maps/<name>.png and .json, loaded when somebody first
 * walks onto that map. A map without a drawing is drawn the same way from
 * stand-in tiles (gfx/standIns/tiles.ts).
 *
 * The screen is filled from blocks of 16x16 tiles painted once and kept. Only
 * animated tiles, like water, are drawn anew every frame.
 *
 * A drawing can have a second sheet, the same things in the same places drawn
 * for the dark: public/maps/<name>-night.png. It fades in at dusk.
 */
import { TILE } from "../config.ts";
import { MAPS } from "../content/maps.ts";
import type { World } from "../world/types.ts";
import { painted } from "./pixels.ts";
import { standInTiles } from "./standIns/tiles.ts";

/** Something bigger than a tile: a tree, a house, a lamp. */
export interface MapSprite {
  /** Its first frame on the sheet; the others stand to the right of it. */
  x: number;
  y: number;
  w: number;
  h: number;
  frames?: number;
  fps?: number;
  /** At night, when it moves differently then: a house with its lamps lit. */
  night?: { frames: number; fps: number };
  /** The point of the frame that stands on the ground. */
  ax: number;
  ay: number;
  /** Where its light comes from in the dark: x and y from the ground point, and
   *  how far it reaches. */
  lamps?: readonly (readonly [x: number, y: number, r: number])[];
}

/** One of those, with its ground point on the map, in px. */
export type Placed = readonly [sprite: string, x: number, y: number];

export interface MapPicture {
  sheet: HTMLCanvasElement;
  /** The sheet for the dark: "none", or not here yet. */
  night: HTMLCanvasElement | "none" | "wanted" | "loading";
  /** The sheet itself was drawn for the dark: the night adds little to it. */
  dark: boolean;
  /** Tiles in a row of the sheet. */
  cols: number;
  /** Bottom first. 0 is nothing, n is tile n - 1 of the sheet. */
  layers: readonly Uint16Array[];
  /** By tile: which tiles it cycles through, and how fast. */
  anims: ReadonlyMap<number, { fps: number; tiles: readonly number[] }>;
  sprites: Readonly<Record<string, MapSprite>>;
  /** Things that lie flat, and things that stand among the characters. */
  flat: readonly Placed[];
  standing: readonly Placed[];
  /** The tile that goes on for ever past the map's edge. */
  beyond?: number;
}

/** The .json file: the same, with the layers packed as base64. */
interface PictureFile {
  w: number;
  h: number;
  cols: number;
  layers: string[];
  anims?: Record<string, { fps: number; tiles: number[] }>;
  sprites?: Record<string, MapSprite>;
  flat?: Placed[];
  standing?: Placed[];
  beyond?: number;
  /** There is a <name>-night.png. */
  night?: true;
  dark?: true;
}

function unpack(file: PictureFile, sheet: HTMLCanvasElement): MapPicture {
  return {
    sheet,
    night: file.night ? "wanted" : "none",
    dark: file.dark === true,
    cols: file.cols,
    layers: file.layers.map((b64) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      return new Uint16Array(bytes.buffer);
    }),
    anims: new Map(Object.entries(file.anims ?? {}).map(([k, v]) => [Number(k), v])),
    sprites: file.sprites ?? {},
    flat: file.flat ?? [],
    standing: file.standing ?? [],
    beyond: file.beyond,
  };
}

/** The drawings in memory: this map's and the last one's, so stepping in and
 *  out of a cave loads nothing. */
const KEEP = 2;
const pictures = new Map<World, MapPicture | "loading">();

/** This map's drawing; null while it is on its way. */
export function pictureOf(w: World): MapPicture | null {
  const have = pictures.get(w);
  if (have) return have === "loading" ? null : have;
  for (const old of pictures.keys()) {
    if (pictures.size < KEEP) break;
    pictures.delete(old);
  }
  for (const b of blocks) b.clear();
  const name = MAPS[w.key].picture;
  if (!name) {
    const p = standInTiles(w);
    pictures.set(w, p);
    return p;
  }
  pictures.set(w, "loading");
  void load(name, w)
    .catch((err: unknown) => {
      console.warn(`map ${name} did not load, drawn from stand-in tiles`, err);
      return standInTiles(w);
    })
    .then((p) => { if (pictures.has(w)) pictures.set(w, p); });
  return null;
}

function loadSheet(name: string): Promise<HTMLCanvasElement> {
  return new Promise((ok, bad) => {
    const i = new Image();
    i.onload = () => ok(painted(i.naturalWidth, i.naturalHeight, (x) => x.drawImage(i, 0, 0)));
    i.onerror = () => bad(new Error("no picture"));
    i.src = `./maps/${name}.png`;
  });
}

async function load(name: string, w: World): Promise<MapPicture> {
  const [file, sheet] = await Promise.all([
    fetch(`./maps/${name}.json`).then((r) => {
      if (!r.ok) throw new Error(`${r.status}`);
      return r.json() as Promise<PictureFile>;
    }),
    loadSheet(name),
  ]);
  if (file.w !== w.w || file.h !== w.h) throw new Error(`${file.w}x${file.h}, the map is ${w.w}x${w.h}`);
  return unpack(file, sheet);
}

/** The sheet for the dark, asked for when it first gets dark. */
function nightSheet(w: World, p: MapPicture): HTMLCanvasElement | null {
  if (p.night === "wanted") {
    p.night = "loading";
    loadSheet(`${MAPS[w.key].picture}-night`).then((c) => { p.night = c; }, (err: unknown) => {
      p.night = "none";
      console.warn(`map ${w.key} has no night sheet after all`, err);
    });
  }
  return typeof p.night === "string" ? null : p.night;
}

/* ---------------------------------------------------------------- *
 *  Blocks
 * ---------------------------------------------------------------- */

/** Tiles along one side of a block. */
const SIDE = 16;
const BLOCK = SIDE * TILE;
const BLOCKS_KEPT = 36;

/** What to draw for a block, in order: painted ground, or tiles that move. */
type Step = HTMLCanvasElement | readonly { x: number; y: number; tile: number }[];
/** By day, and from the sheet for the dark. */
const blocks: readonly [Map<string, Step[]>, Map<string, Step[]>] = [new Map(), new Map()];

/** Tiles with no see-through pixel: whatever is under one is never seen. Both
 *  sheets have the same shapes, so the day's answers for both. */
const opaque = new WeakMap<MapPicture, Uint8Array>();

function hides(p: MapPicture, tile: number): boolean {
  let known = opaque.get(p);
  if (!known) opaque.set(p, known = opaqueTiles(p));
  return known[tile] === 1;
}

function opaqueTiles(p: MapPicture): Uint8Array {
  const { width, height } = p.sheet;
  const out = new Uint8Array(p.cols * Math.floor(height / TILE)).fill(1);
  const d = p.sheet.getContext("2d")!.getImageData(0, 0, width, height).data;
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / TILE) * p.cols;
    for (let x = 0; x < width; x++) if (d[(y * width + x) * 4 + 3] < 255) out[row + Math.floor(x / TILE)] = 0;
  }
  return out;
}

function buildBlock(w: World, p: MapPicture, sheet: HTMLCanvasElement, bx: number, by: number): Step[] {
  const steps: Step[] = [];
  let canvas: HTMLCanvasElement | null = null;
  let ctx: CanvasRenderingContext2D | null = null;
  const x0 = bx * SIDE;
  const y0 = by * SIDE;
  const x1 = Math.min(w.w, x0 + SIDE);
  const y1 = Math.min(w.h, y0 + SIDE);
  // The lowest layer worth drawing on each square.
  const from = new Uint8Array(SIDE * SIDE);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      for (let l = p.layers.length - 1; l > 0; l--) {
        const n = p.layers[l][y * w.w + x];
        if (n && !p.anims.has(n - 1) && hides(p, n - 1)) { from[(y - y0) * SIDE + x - x0] = l; break; }
      }
    }
  }
  p.layers.forEach((layer, l) => {
    const moving: { x: number; y: number; tile: number }[] = [];
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const n = layer[y * w.w + x];
        if (!n || l < from[(y - y0) * SIDE + x - x0]) continue;
        const tile = n - 1;
        if (p.anims.has(tile)) { moving.push({ x: (x - x0) * TILE, y: (y - y0) * TILE, tile }); continue; }
        if (!ctx) {
          canvas = painted(BLOCK, BLOCK, () => {});
          ctx = canvas.getContext("2d")!;
          steps.push(canvas);
        }
        ctx.drawImage(sheet, (tile % p.cols) * TILE, Math.floor(tile / p.cols) * TILE, TILE, TILE,
          (x - x0) * TILE, (y - y0) * TILE, TILE, TILE);
      }
    }
    if (moving.length) {
      steps.push(moving);
      // What lies on top of them needs a canvas of its own.
      canvas = null;
      ctx = null;
    }
  });
  return steps;
}

function blockAt(w: World, p: MapPicture, sheet: HTMLCanvasElement, bx: number, by: number): Step[] {
  const kept = blocks[sheet === p.sheet ? 0 : 1];
  const key = `${w.key}:${bx},${by}`;
  let b = kept.get(key);
  if (b) {
    // Most recently used goes last; the first one is the first to go.
    kept.delete(key);
  } else {
    b = buildBlock(w, p, sheet, bx, by);
    for (const old of kept.keys()) {
      if (kept.size < BLOCKS_KEPT) break;
      kept.delete(old);
    }
  }
  kept.set(key, b);
  return b;
}

/** Colours to stand on until a drawing arrives. */
const SEA = "#0f3f52";
const DARK = "#000";

/** How far the night has fallen in the frame being drawn, 0 to 1. */
let dusk = 0;

/** The sheets to draw from, one over the other, and how strongly each shows. */
function coats(p: MapPicture): readonly (readonly [sheet: HTMLCanvasElement, alpha: number])[] {
  if (dusk <= 0 || typeof p.night === "string") return [[p.sheet, 1]];
  return dusk >= 1 ? [[p.night, 1]] : [[p.sheet, 1], [p.night, dusk]];
}

/** Draw the ground under a view whose top left corner is (camX, camY). `night`
 *  is how dark it is, and holds for the things drawn after it too. */
export function drawGround(
  ctx: CanvasRenderingContext2D, w: World, camX: number, camY: number, vw: number, vh: number, now: number, night = 0,
): void {
  ctx.fillStyle = w.underground ? DARK : SEA;
  ctx.fillRect(0, 0, vw, vh);
  dusk = night;
  const p = pictureOf(w);
  if (!p) return;
  if (dusk > 0) nightSheet(w, p);
  for (const [sheet, alpha] of coats(p)) {
    ctx.globalAlpha = alpha;
    drawTiles(ctx, w, p, sheet, camX, camY, vw, vh, now);
  }
  ctx.globalAlpha = 1;
  for (const [name, x, y] of p.flat) {
    drawMapSprite(ctx, p, name, x - Math.round(camX), y - Math.round(camY), now);
  }
}

function drawTiles(
  ctx: CanvasRenderingContext2D, w: World, p: MapPicture, sheet: HTMLCanvasElement,
  camX: number, camY: number, vw: number, vh: number, now: number,
): void {
  const cx = Math.round(camX);
  const cy = Math.round(camY);
  const frame = (tile: number): number => {
    const a = p.anims.get(tile);
    return a ? a.tiles[Math.floor(now * a.fps) % a.tiles.length] : tile;
  };
  const tileTo = (tile: number, dx: number, dy: number): void => {
    ctx.drawImage(sheet, (tile % p.cols) * TILE, Math.floor(tile / p.cols) * TILE, TILE, TILE, dx, dy, TILE, TILE);
  };
  if (p.beyond !== undefined) {
    const t = frame(p.beyond);
    for (let ty = Math.floor(cy / TILE); ty * TILE < cy + vh; ty++) {
      const inRow = ty >= 0 && ty < w.h;
      for (let tx = Math.floor(cx / TILE); tx * TILE < cx + vw; tx++) {
        if (inRow && tx >= 0 && tx < w.w) { tx = w.w - 1; continue; }
        tileTo(t, tx * TILE - cx, ty * TILE - cy);
      }
    }
  }
  const bx0 = Math.max(0, Math.floor(cx / BLOCK));
  const by0 = Math.max(0, Math.floor(cy / BLOCK));
  const bx1 = Math.min(Math.ceil(w.w / SIDE) - 1, Math.floor((cx + vw) / BLOCK));
  const by1 = Math.min(Math.ceil(w.h / SIDE) - 1, Math.floor((cy + vh) / BLOCK));
  for (let by = by0; by <= by1; by++) {
    for (let bx = bx0; bx <= bx1; bx++) {
      const ox = bx * BLOCK - cx;
      const oy = by * BLOCK - cy;
      for (const step of blockAt(w, p, sheet, bx, by)) {
        if (!Array.isArray(step)) { ctx.drawImage(step as HTMLCanvasElement, ox, oy); continue; }
        for (const c of step as Exclude<Step, HTMLCanvasElement>) {
          const dx = ox + c.x;
          const dy = oy + c.y;
          if (dx > -TILE && dy > -TILE && dx < vw && dy < vh) tileTo(frame(c.tile), dx, dy);
        }
      }
    }
  }
}

/** Draw a named thing from the map's sheet with its ground point at (sx, sy).
 *  False when this map's drawing has no such thing. */
export function drawMapSprite(
  ctx: CanvasRenderingContext2D, p: MapPicture, name: string, sx: number, sy: number, now: number,
): boolean {
  const s = p.sprites[name];
  if (!s) return false;
  const was = ctx.globalAlpha;
  for (const [sheet, alpha] of coats(p)) {
    const { frames = 1, fps = 8 } = (sheet === p.night && s.night) || s;
    const f = frames > 1 ? Math.floor(now * fps) % frames : 0;
    ctx.globalAlpha = was * alpha;
    ctx.drawImage(sheet, s.x + f * s.w, s.y, s.w, s.h, Math.round(sx - s.ax), Math.round(sy - s.ay), s.w, s.h);
  }
  ctx.globalAlpha = was;
  return true;
}
