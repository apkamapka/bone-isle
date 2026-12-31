/**
 * The ground: maps drawn from tiles.
 *
 * A map's drawing is a sheet of tiles and layers of numbers saying which tile
 * goes where, bottom layer first, plus the bigger things that stand on it. It is
 * two files, public/maps/<name>.png and .json, loaded when somebody first
 * walks onto that map. A map without a drawing is drawn the same way from
 * stand-in tiles (gfx/standIns/tiles.ts).
 *
 * The screen is filled from blocks of 16x16 tiles painted once and kept. What
 * moves, like water, is painted anew only when it has moved.
 *
 * A drawing can have a second sheet with the same things drawn for the dark:
 * public/maps/<name>-night.png. It fades in at dusk.
 */
import { TILE } from "../config.ts";
import { MAPS } from "../content/maps.ts";
import type { World } from "../world/types.ts";
import { painted } from "./pixels.ts";
import { standInTiles } from "./standIns/tiles.ts";

/** Where a thing's frames are on a sheet. */
export interface Frames {
  /** Its first frame; the others stand to the right of it. */
  x: number;
  y: number;
  w: number;
  h: number;
  frames?: number;
  fps?: number;
  /** The point of the frame that stands on the ground. */
  ax: number;
  ay: number;
  /** When only a few places of it move, the thing itself is one still frame with
   *  holes in it and these fill them: where in the frame, how big, and where on
   *  the sheet the first of their `frames` is. */
  parts?: readonly (readonly [dx: number, dy: number, w: number, h: number, x: number, y: number])[];
}

/** Something bigger than a tile: a tree, a house, a lamp. */
export interface MapSprite extends Frames {
  /** The same on the sheet for the dark. */
  night?: Frames;
  /** Where its light comes from in the dark: x and y from the ground point, how
   *  far it reaches, and its colour when it is no flame. */
  lamps?: readonly (readonly [x: number, y: number, r: number, tint?: string])[];
  /** Which squares of 8x8 px of the frame one cannot see through: a bit each, row
   *  by row, in base64. */
  cover?: string;
}

/** One of those, with its ground point on the map, in px. On a deck some are there
 *  only under way (sails that are set) and some only at a pier. */
export type Placed = readonly [sprite: string, x: number, y: number, when?: "sail" | "moor"];

/** The same once it is loaded, with the box it fills. */
export interface Stood {
  sprite: MapSprite;
  x: number;
  y: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  when?: Placed[3];
}

export interface Light {
  x: number;
  y: number;
  r: number;
  tint?: string;
}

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
  /** Things that lie flat, things that stand among the characters, and what is
   *  above them all: smoke, a beam of light. */
  flat: readonly Stood[];
  standing: readonly Stood[];
  over: readonly Stood[];
  /** The lamps of all those. */
  lights: readonly Light[];
  /** By tile: 1 when it has no see-through pixel. Worked out when it is not
   *  written down. */
  opaque?: Uint8Array;
  /** The tiles that go on for ever past the map's edge: a square of them, row by row. */
  beyond?: readonly number[];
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
  over?: Placed[];
  /** A bit for every tile, in base64. */
  opaque?: string;
  beyond?: number[];
  /** There is a <name>-night.png. */
  night?: true;
  dark?: true;
}

const bytesOf = (b64: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/** Put the things of a drawing where they stand. Those it has no picture of are
 *  left out. */
export function stood(sprites: Readonly<Record<string, MapSprite>>, list: readonly Placed[] = []): Stood[] {
  return list.flatMap(([name, x, y, when]) => {
    const sprite = sprites[name];
    if (!sprite) return [];
    const x0 = x - sprite.ax;
    const y0 = y - sprite.ay;
    return [{ sprite, x, y, x0, y0, x1: x0 + sprite.w, y1: y0 + sprite.h, when }];
  });
}

/** All the lamps of these. */
export function lightsOf(things: readonly Stood[]): Light[] {
  return things.flatMap((t) => (t.sprite.lamps ?? []).map(([x, y, r, tint]) => ({ x: t.x + x, y: t.y + y, r, tint })));
}

function unpack(file: PictureFile, sheet: HTMLCanvasElement): MapPicture {
  const sprites = file.sprites ?? {};
  const flat = stood(sprites, file.flat);
  const standing = stood(sprites, file.standing);
  const over = stood(sprites, file.over);
  let opaque: Uint8Array | undefined;
  if (file.opaque) {
    const bits = bytesOf(file.opaque);
    opaque = Uint8Array.from({ length: bits.length * 8 }, (_, i) => (bits[i >> 3] >> (7 - (i & 7))) & 1);
  }
  return {
    sheet,
    night: file.night ? "wanted" : "none",
    dark: file.dark === true,
    cols: file.cols,
    layers: file.layers.map((b64) => new Uint16Array(bytesOf(b64).buffer)),
    anims: new Map(Object.entries(file.anims ?? {}).map(([k, v]) => [Number(k), v])),
    sprites, flat, standing, over,
    lights: lightsOf([...flat, ...standing, ...over]),
    opaque,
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
const BLOCKS_KEPT = 24;

/** Tiles of a block that move, and what they were last painted on. */
interface Moving {
  tiles: { x: number; y: number; tile: number }[];
  /** How fast they go, each speed once. */
  fps: number[];
  canvas: HTMLCanvasElement | null;
  /** Which frames are on it. */
  shows: string;
}

/** What to draw for a block, in order: painted ground, or tiles that move. */
type Step = HTMLCanvasElement | Moving;
/** By day, and from the sheet for the dark. */
const blocks: readonly [Map<string, Step[]>, Map<string, Step[]>] = [new Map(), new Map()];
/** Those with a canvas now, the ones drawn longest ago first. */
const wetCanvases = new Set<Moving>();
const WET_KEPT = 24;
/** Blocks whose water moves on in one frame. The rest wait for the next ones: all
 *  at once would be a jolt on a phone. */
const WET_A_FRAME = 2;
let wetLeft = 0;

const isMoving = (s: Step): s is Moving => "tiles" in s;

/** Tiles with no see-through pixel: whatever is under one is never seen. Both
 *  sheets have the same shapes, so the day's answers for both. */
function hides(p: MapPicture, tile: number): boolean {
  p.opaque ??= opaqueTiles(p);
  return p.opaque[tile] === 1;
}

/** Only for a drawing that does not say so itself: stand-in tiles. */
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
      const last = steps.at(-1);
      const fps = moving.map((m) => p.anims.get(m.tile)!.fps);
      // One moving layer right over another goes on the same canvas.
      if (last && isMoving(last)) {
        last.tiles.push(...moving);
        last.fps = [...new Set([...last.fps, ...fps])];
      } else steps.push({ tiles: moving, fps: [...new Set(fps)], canvas: null, shows: "" });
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
export const nightfall = (): number => dusk;
/** Is the ship one stands on under way? */
let sailing = false;

/** The sheets to draw from, one over the other, and how strongly each shows. */
function coats(p: MapPicture): readonly (readonly [sheet: HTMLCanvasElement, alpha: number])[] {
  if (dusk <= 0 || typeof p.night === "string") return [[p.sheet, 1]];
  return dusk >= 1 ? [[p.night, 1]] : [[p.sheet, 1], [p.night, dusk]];
}

/** Is it there now, and any of it inside this view? */
export function inSight(t: Stood, camX: number, camY: number, vw: number, vh: number): boolean {
  return (!t.when || (t.when === "sail") === sailing) && t.x1 > camX && t.x0 < camX + vw && t.y1 > camY && t.y0 < camY + vh;
}

/** Draw the ground under a view whose top left corner is (camX, camY). `night`
 *  is how dark it is, and holds for the things drawn after it too, like `underWay`.
 *  `onTiles` draws what lies on the tiles, under everything else. */
export function drawGround(
  ctx: CanvasRenderingContext2D, w: World, camX: number, camY: number, vw: number, vh: number, now: number,
  night = 0, underWay = false, onTiles?: (p: MapPicture) => void,
): void {
  ctx.fillStyle = w.underground ? DARK : SEA;
  ctx.fillRect(0, 0, vw, vh);
  dusk = night;
  sailing = underWay;
  const p = pictureOf(w);
  if (!p) return;
  if (dusk > 0) nightSheet(w, p);
  wetLeft = WET_A_FRAME * coats(p).length;
  for (const [sheet, alpha] of coats(p)) {
    ctx.globalAlpha = alpha;
    drawTiles(ctx, w, p, sheet, camX, camY, vw, vh, now);
  }
  ctx.globalAlpha = 1;
  onTiles?.(p);
  for (const t of p.flat) if (inSight(t, camX, camY, vw, vh)) drawStood(ctx, p, t, camX, camY, now);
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
  const tileTo = (on: CanvasRenderingContext2D, tile: number, dx: number, dy: number): void => {
    on.drawImage(sheet, (tile % p.cols) * TILE, Math.floor(tile / p.cols) * TILE, TILE, TILE, dx, dy, TILE, TILE);
  };
  if (p.beyond) {
    const side = Math.sqrt(p.beyond.length);
    const tiles = p.beyond.map(frame);
    const at = (n: number): number => ((n % side) + side) % side;
    for (let ty = Math.floor(cy / TILE); ty * TILE < cy + vh; ty++) {
      const inRow = ty >= 0 && ty < w.h;
      for (let tx = Math.floor(cx / TILE); tx * TILE < cx + vw; tx++) {
        if (inRow && tx >= 0 && tx < w.w) { tx = w.w - 1; continue; }
        tileTo(ctx, tiles[at(ty) * side + at(tx)], tx * TILE - cx, ty * TILE - cy);
      }
    }
  }
  /** The moving tiles of a block, painted anew when one of them has moved. */
  const wet = (m: Moving): HTMLCanvasElement => {
    const shows = m.fps.map((f) => Math.floor(now * f)).join();
    wetCanvases.delete(m);
    wetCanvases.add(m);
    if (m.canvas && (m.shows === shows || wetLeft <= 0)) return m.canvas;
    if (m.canvas) wetLeft--;
    else {
      const [old] = wetCanvases;
      if (wetCanvases.size > WET_KEPT) {
        // The one drawn longest ago gives its canvas away.
        wetCanvases.delete(old);
        m.canvas = old.canvas;
        old.canvas = null;
      }
      m.canvas ??= painted(BLOCK, BLOCK, () => {});
    }
    m.shows = shows;
    const x = m.canvas.getContext("2d")!;
    x.clearRect(0, 0, BLOCK, BLOCK);
    for (const c of m.tiles) tileTo(x, frame(c.tile), c.x, c.y);
    return m.canvas;
  };
  const bx0 = Math.max(0, Math.floor(cx / BLOCK));
  const by0 = Math.max(0, Math.floor(cy / BLOCK));
  const bx1 = Math.min(Math.ceil(w.w / SIDE) - 1, Math.floor((cx + vw) / BLOCK));
  const by1 = Math.min(Math.ceil(w.h / SIDE) - 1, Math.floor((cy + vh) / BLOCK));
  for (let by = by0; by <= by1; by++) {
    for (let bx = bx0; bx <= bx1; bx++) {
      for (const step of blockAt(w, p, sheet, bx, by)) {
        ctx.drawImage(isMoving(step) ? wet(step) : step, bx * BLOCK - cx, by * BLOCK - cy);
      }
    }
  }
}

/** Two things of a kind do not move as one: each starts a little later. */
const lag = (x: number, y: number): number => ((x * 7 + y * 13) % 64) / 32;

/** Draw a thing with its ground point at (sx, sy) of the screen. */
export function drawSprite(
  ctx: CanvasRenderingContext2D, p: MapPicture, s: MapSprite, sx: number, sy: number, now: number,
): void {
  const was = ctx.globalAlpha;
  for (const [sheet, alpha] of coats(p)) {
    const at: Frames = (sheet === p.night && s.night) || s;
    const { frames = 1, fps = 8 } = at;
    const f = frames > 1 ? Math.floor(now * fps) % frames : 0;
    const dx = Math.round(sx - at.ax);
    const dy = Math.round(sy - at.ay);
    ctx.globalAlpha = was * alpha;
    ctx.drawImage(sheet, at.x + (at.parts ? 0 : f * at.w), at.y, at.w, at.h, dx, dy, at.w, at.h);
    for (const [px, py, pw, ph, x, y] of at.parts ?? []) {
      ctx.drawImage(sheet, x + f * pw, y, pw, ph, dx + px, dy + py, pw, ph);
    }
  }
  ctx.globalAlpha = was;
}

/** Draw one of the things the drawing itself has put somewhere. */
export function drawStood(ctx: CanvasRenderingContext2D, p: MapPicture, t: Stood, camX: number, camY: number, now: number): void {
  drawSprite(ctx, p, t.sprite, t.x - Math.round(camX), t.y - Math.round(camY), now + lag(t.x, t.y));
}

/** Draw a named thing from the map's sheet, its ground point at (x, y) of the map.
 *  False when this map's drawing has no such thing. */
export function drawMapSprite(
  ctx: CanvasRenderingContext2D, p: MapPicture, name: string, x: number, y: number, camX: number, camY: number, now: number,
): boolean {
  const s = p.sprites[name];
  if (s) drawSprite(ctx, p, s, x - Math.round(camX), y - Math.round(camY), now + lag(x, y));
  return !!s;
}

/** Side of the squares `cover` is given in, in px. */
const COVER = 8;
const covers = new WeakMap<MapSprite, Uint8Array>();

/** Would whoever stands behind this thing, with their middle at (px, py), be hard
 *  to see? More than a third of them has to be hidden. */
export function hidesSomeone(s: MapSprite, x: number, y: number, px: number, py: number): boolean {
  if (!s.cover) return false;
  const left = px - 10 - (x - s.ax);
  const top = py - 26 - (y - s.ay);
  if (left + 20 <= 0 || top + 38 <= 0 || left >= s.w || top >= s.h) return false;
  let bits = covers.get(s);
  if (!bits) covers.set(s, bits = bytesOf(s.cover));
  const cols = Math.ceil(s.w / COVER);
  const rows = Math.ceil(s.h / COVER);
  let hidden = 0;
  let of = 0;
  for (let cy = top + 3; cy < top + 38; cy += COVER) {
    for (let cx = left + 2; cx < left + 20; cx += COVER) {
      of++;
      const i = Math.floor(cx / COVER);
      const j = Math.floor(cy / COVER);
      if (i < 0 || j < 0 || i >= cols || j >= rows) continue;
      const n = j * cols + i;
      if ((bits[n >> 3] >> (7 - (n & 7))) & 1) hidden++;
    }
  }
  return hidden * 3 > of;
}
