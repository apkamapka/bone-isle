/**
 * The dark and the weather, laid over a world that has been drawn.
 *
 * The dark is a veil with holes where there is light: lamps of the map's own
 * drawing, fires, awake altars, spells, whoever carries a light. It is made at a
 * quarter of the size, which is also what makes the light soft.
 *
 * Weather is a picture that repeats without a seam, laid side by side over the
 * whole view: `sky-rain`, `sky-snow`, `sky-leaves` and `sky-fog`, 256x256 a
 * frame, on any glued sheet. Until a pack is on one they are drawn here.
 */
import type { Weather } from "../content/maps.ts";
import type { Sky } from "../systems/sky.ts";
import type { Vec } from "../world/types.ts";
import { painted } from "./pixels.ts";
import { piece, pieceInfo } from "./sheets.ts";

/** A light in the world: where, how far, and what colour it leaves. */
export interface Glow {
  x: number;
  y: number;
  r: number;
  tint?: string;
}

/** The veil is this many times smaller than the view. */
const COARSE = 4;
/** How much the dark hides: outdoors, underground, and over a map that was
 *  itself drawn for the dark. */
const NIGHT = 0.64;
const ROCK = 0.58;
const NIGHT_ART = 0.24;
/** How much of its own colour a light adds; less where the drawing for the dark
 *  has it already. */
const GLOW = 0.3;
const GLOW_ART = 0.16;
const NIGHT_COLOR = "7,11,34";
const ROCK_COLOR = "5,4,8";
/** Dusk and dawn warm the light a little, most when they are half done. */
const DUSK_COLOR = "226,112,48";
const DUSK = 0.13;

/** Is it dark enough over this map for a lamp to show? */
export function isDark(sky: Sky): boolean {
  return sky.cave || sky.light < 0.98;
}

const discs = new Map<string, HTMLCanvasElement>();

/** A soft round light in one colour. */
function disc(color: string): HTMLCanvasElement {
  let c = discs.get(color);
  if (!c) {
    c = painted(64, 64, (x) => {
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      for (const [at, a] of [[0, "ff"], [0.35, "d0"], [0.65, "66"], [0.85, "1c"], [1, "00"]] as const) {
        g.addColorStop(at, `${color}${a}`);
      }
      x.fillStyle = g;
      x.fillRect(0, 0, 64, 64);
    });
    discs.set(color, c);
  }
  return c;
}

let sheer: HTMLCanvasElement | null = null;

/** The small canvas both the veil and the fog are cut on, wiped clean. */
function smallLayer(w: number, h: number): { c: HTMLCanvasElement; x: CanvasRenderingContext2D } {
  const cw = Math.ceil(w / COARSE);
  const ch = Math.ceil(h / COARSE);
  if (!sheer || sheer.width !== cw || sheer.height !== ch) sheer = painted(cw, ch, () => {});
  const x = sheer.getContext("2d")!;
  x.globalCompositeOperation = "source-over";
  x.globalAlpha = 1;
  x.clearRect(0, 0, cw, ch);
  return { c: sheer, x };
}

function overView(ctx: CanvasRenderingContext2D, c: HTMLCanvasElement, w: number, h: number): void {
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(c, 0, 0, Math.ceil(w / COARSE), Math.ceil(h / COARSE), 0, 0, w, h);
  ctx.imageSmoothingEnabled = false;
}

/** Lay the dark over the view. `nightArt`: the map was drawn for the dark. */
export function drawDark(
  ctx: CanvasRenderingContext2D, sky: Sky, cam: Vec, w: number, h: number, glows: readonly Glow[], nightArt: boolean,
): void {
  if (!isDark(sky)) return;
  const deep = (nightArt ? NIGHT_ART : sky.cave ? ROCK : NIGHT) * (sky.cave ? 1 : 1 - sky.light);
  const seen = glows.filter((g) => g.x + g.r > cam.x && g.x - g.r < cam.x + w && g.y + g.r > cam.y && g.y - g.r < cam.y + h);
  const { c, x } = smallLayer(w, h);
  x.fillStyle = `rgba(${sky.cave ? ROCK_COLOR : NIGHT_COLOR},${deep})`;
  x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = "destination-out";
  const hole = disc("#ffffff");
  for (const g of seen) {
    x.drawImage(hole, (g.x - g.r - cam.x) / COARSE, (g.y - g.r - cam.y) / COARSE, (2 * g.r) / COARSE, (2 * g.r) / COARSE);
  }
  overView(ctx, c, w, h);
  const warm = sky.cave ? 0 : 4 * sky.light * (1 - sky.light) * DUSK;
  if (warm > 0.01) {
    ctx.fillStyle = `rgba(${DUSK_COLOR},${warm})`;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = (nightArt ? GLOW_ART : GLOW) * (sky.cave ? 1 : 1 - sky.light);
  for (const g of seen) {
    if (!g.tint) continue;
    ctx.drawImage(disc(g.tint), Math.round(g.x - g.r - cam.x), Math.round(g.y - g.r - cam.y), 2 * g.r, 2 * g.r);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}

/* ---------------------------------------------------------------- *
 *  Weather
 * ---------------------------------------------------------------- */

const SPAN = 256;

interface WeatherLook {
  fps: number;
  frames: number;
  /** How strongly the picture shows. */
  alpha: number;
  draw: (x: CanvasRenderingContext2D, frame: number) => void;
}

/** The same scatter of numbers every time. */
function scatter(seed: number): () => number {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

/** Draw something that hangs over an edge of the picture on the other side too. */
function wrapped(px: number, py: number, size: number, at: (x: number, y: number) => void): void {
  for (const ox of [0, -SPAN, SPAN]) {
    for (const oy of [0, -SPAN, SPAN]) {
      if (px + ox > -size && px + ox < SPAN + size && py + oy > -size && py + oy < SPAN + size) at(px + ox, py + oy);
    }
  }
}

const LOOK: Readonly<Record<Exclude<Weather, "storm">, WeatherLook>> = {
  rain: {
    fps: 15, frames: 8, alpha: 0.55,
    draw: (x, f) => {
      const r = scatter(11);
      x.fillStyle = "#a9c9e4";
      for (let i = 0; i < 70; i++) {
        const px = Math.floor(r() * SPAN);
        const py = Math.floor(r() * SPAN + (f * SPAN) / 8) % SPAN;
        const len = 7 + Math.floor(r() * 8);
        wrapped(px, py, len, (sx, sy) => { for (let j = 0; j < len; j++) x.fillRect(sx - (j >> 2), sy + j, 1, 1); });
      }
    },
  },
  snow: {
    fps: 9, frames: 16, alpha: 0.85,
    draw: (x, f) => {
      const r = scatter(23);
      x.fillStyle = "#f2f7ff";
      for (let i = 0; i < 80; i++) {
        const sway = Math.sin((f / 16 + r()) * Math.PI * 2) * 5;
        const px = Math.round(r() * SPAN + sway);
        const py = Math.floor(r() * SPAN + (f * SPAN) / 16) % SPAN;
        const s = r() < 0.3 ? 3 : 2;
        wrapped(px, py, s, (sx, sy) => { x.fillRect(sx, sy, s, s); });
      }
    },
  },
  leaves: {
    fps: 9, frames: 24, alpha: 0.95,
    draw: (x, f) => {
      const r = scatter(37);
      for (let i = 0; i < 11; i++) {
        x.fillStyle = ["#c9762c", "#b4502a", "#d8a13a"][i % 3];
        const go = (f * SPAN) / 24;
        const px = Math.round(r() * SPAN - go + SPAN + Math.sin((f / 24 + r()) * Math.PI * 4) * 6) % SPAN;
        const py = Math.floor(r() * SPAN + go) % SPAN;
        const flat = (f + i) % 6 < 3;
        wrapped(px, py, 5, (sx, sy) => { x.fillRect(sx, sy, flat ? 5 : 3, flat ? 2 : 4); });
      }
    },
  },
  fog: {
    fps: 0, frames: 1, alpha: 0.8,
    draw: (x) => {
      const r = scatter(41);
      x.fillStyle = "rgba(206,216,222,.34)";
      x.fillRect(0, 0, SPAN, SPAN);
      const puff = disc("#e4ebef");
      for (let i = 0; i < 16; i++) {
        const size = 70 + r() * 90;
        x.globalAlpha = 0.25 + r() * 0.2;
        wrapped(r() * SPAN, r() * SPAN, size, (sx, sy) => { x.drawImage(puff, sx - size / 2, sy - size / 2, size, size); });
      }
      x.globalAlpha = 1;
    },
  },
};

const drawn = new Map<string, HTMLCanvasElement>();

/** One frame of a weather's picture. */
function weatherFrame(kind: keyof typeof LOOK, now: number): HTMLCanvasElement {
  const look = LOOK[kind];
  const art = `sky-${kind}`;
  const frames = pieceInfo(art)?.frames ?? look.frames;
  const f = Math.floor(now * look.fps) % frames;
  const p = piece(art, f);
  if (p) return p;
  const key = `${kind}:${f}`;
  let c = drawn.get(key);
  if (!c) drawn.set(key, c = painted(SPAN, SPAN, (x) => look.draw(x, f)));
  return c;
}

/** Lay one picture side by side over a layer, fixed to the ground below. */
function lay(ctx: CanvasRenderingContext2D, pic: HTMLCanvasElement, ox: number, oy: number, w: number, h: number, k = 1): void {
  const s = SPAN / k;
  const from = (v: number): number => -((((v / k) % s) + s) % s);
  for (let y = from(oy); y < h; y += s) {
    for (let x = from(ox); x < w; x += s) ctx.drawImage(pic, Math.round(x), Math.round(y), Math.ceil(s), Math.ceil(s));
  }
}

/** How dark a storm makes the day. */
const STORM_DARK = 0.28;
/** How long a bolt lights everything up. */
const FLASH_S = 0.45;

/** Draw the weather over the view. `eye` is the player and `sight` how far they
 *  see in the fog; `bolt` is the seconds since lightning last struck. */
export function drawWeather(
  ctx: CanvasRenderingContext2D, sky: Sky, cam: Vec, w: number, h: number, now: number,
  eye: Vec, sight: number, bolt: number,
): void {
  if (!sky.weather || sky.much <= 0) return;
  const kind = sky.weather === "storm" ? "rain" : sky.weather;
  const look = LOOK[kind];
  if (kind === "fog") {
    const { c, x } = smallLayer(w, h);
    x.globalAlpha = sky.much * look.alpha;
    // Two sheets of it, drifting apart: it never looks like one picture.
    lay(x, weatherFrame("fog", now), cam.x + now * 9, cam.y, c.width, c.height, COARSE);
    x.globalAlpha *= 0.6;
    lay(x, weatherFrame("fog", now), cam.x - now * 6 + 90, cam.y + 130, c.width, c.height, COARSE);
    x.globalAlpha = 1;
    x.globalCompositeOperation = "destination-out";
    x.drawImage(disc("#ffffff"), (eye.x - sight - cam.x) / COARSE, (eye.y - sight - cam.y) / COARSE, (2 * sight) / COARSE, (2 * sight) / COARSE);
    overView(ctx, c, w, h);
    return;
  }
  if (sky.weather === "storm") {
    ctx.fillStyle = `rgba(10,16,34,${STORM_DARK * sky.much})`;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.globalAlpha = look.alpha * sky.much;
  lay(ctx, weatherFrame(kind, now), cam.x, cam.y, w, h);
  if (sky.weather === "storm") lay(ctx, weatherFrame(kind, now + 0.4), cam.x + 97, cam.y + 143, w, h);
  ctx.globalAlpha = 1;
  if (sky.weather === "storm" && bolt < FLASH_S) {
    // Twice, the second time weaker, the way lightning flickers.
    const p = bolt / FLASH_S;
    const a = p < 0.3 ? 1 - p / 0.3 : p < 0.45 ? 0 : 0.5 * (1 - (p - 0.45) / 0.55);
    ctx.fillStyle = `rgba(222,232,255,${0.55 * a * sky.much})`;
    ctx.fillRect(0, 0, w, h);
  }
}
