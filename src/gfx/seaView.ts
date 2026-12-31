/**
 * The sea on screen: ships lying at a pier, and around a ship under way the
 * water rushing past, what drifts by and the shadow in the fog.
 *
 * The pictures: `ship-1` to `ship-3` and `ferry` (6 frames of rocking),
 * `gangway`, `drift-crate`, `drift-barrel`, `xebeka-shadow`, and the water that
 * runs past, `sea-run` and `sea-storm` (256x256, without a seam). With `-night`
 * the same for the dark. What has no picture is drawn by code.
 */
import { TILE } from "../config.ts";
import { TOWN } from "../content/maps.ts";
import type { ShipLevel } from "../content/sea.ts";
import { atSea, pieceOf, sea, shipAboard, shore } from "../systems/sea.ts";
import { RUSH, SHADOW_S, deckRows } from "../tick/voyage.ts";
import { clamp } from "../util.ts";
import { toTile } from "../world/grid.ts";
import { Tile, type Portal, type World } from "../world/types.ts";
import { nightfall } from "./ground.ts";
import { piece, pieceInfo } from "./sheets.ts";
import type { Glow } from "./skyView.ts";
import { SHIP_DRAUGHT, standInDrift, standInFerry, standInGangway, standInShadow, standInShip } from "./standIns/sea.ts";
import type { View } from "./worldView.ts";

type Stand = (x: number, y: number, fn: () => void) => void;

const ROCK_FPS = 6;
const DRIFT_FPS = 4;

/** Draw a picture, and as much of the one for the dark over it as it is night. */
function dayAndNight(ctx: CanvasRenderingContext2D, name: string, frame: number, x: number, y: number): void {
  const was = ctx.globalAlpha;
  const dark = nightfall() > 0 ? piece(`${name}-night`, frame) : null;
  if (!dark || nightfall() < 1) ctx.drawImage(piece(name, frame)!, x, y);
  if (!dark) return;
  ctx.globalAlpha = was * nightfall();
  ctx.drawImage(dark, x, y);
  ctx.globalAlpha = was;
}

/** Where a ship lies at this pier: its near side, and the water line. */
function berth(pt: Portal): { near: number; right: boolean; bottom: number } {
  const [dx, dy] = pt.ship!;
  const right = dx > 0;
  return { near: (toTile(pt.x) + dx + (right ? 0 : 1)) * TILE, right, bottom: (toTile(pt.y) + dy + 1) * TILE };
}

/** A picture that rides the water: a pack's own rocking, or the same one going
 *  up and down, with whatever is under water left out. */
function afloat(v: View, name: string, standIn: () => HTMLCanvasElement, draught: number, near: number, right: boolean, bottom: number): void {
  const { ctx, now } = v;
  const art = pieceInfo(name);
  if (art) {
    const left = right ? near : near - art.w;
    dayAndNight(ctx, name, Math.floor(now * ROCK_FPS) % (art.frames ?? 1), Math.round(left - v.cam.x), Math.round(bottom - art.h - v.cam.y));
    return;
  }
  const pic = standIn();
  const x = Math.round((right ? near : near - pic.width) - v.cam.x);
  const y = Math.round(bottom - pic.height - v.cam.y);
  const bob = Math.round(Math.sin(now * 1.6 + near) * 1.6);
  const h = pic.height - draught - bob;
  ctx.drawImage(pic, 0, 0, pic.width, h, x, y + bob + draught, pic.width, h);
  ctx.fillStyle = "rgba(214,240,240,.5)";
  for (let i = 0; i < pic.width - 24; i += 14) ctx.fillRect(x + 10 + i + Math.round(Math.sin(now * 2 + i) * 3), y + pic.height - 2, 9, 2);
}

/** The ship at its pier, or the ferry that waits where there is none. */
export function drawMoored(v: View, w: World, stand: Stand): void {
  for (const pt of w.portals) {
    if (!pt.ship) continue;
    const { near, right, bottom } = berth(pt);
    const yours = !atSea() && shore() === w.key;
    if (!yours && (w.key === TOWN || !pieceOf(w.key))) continue;
    const level: ShipLevel = sea().ship.hull;
    stand(near, bottom, () => {
      if (yours) afloat(v, `ship-${level}`, () => standInShip(level), SHIP_DRAUGHT, near, right, bottom);
      else afloat(v, "ferry", standInFerry, 0, near, right, bottom);
    });
  }
}

/** The end of a pier: planks to walk aboard on, and a mark to see them by. */
export function drawGangway(v: View, pt: Portal): void {
  const { ctx, now } = v;
  const art = piece("gangway");
  const pic = art ?? standInGangway();
  const x = Math.round(pt.x - v.cam.x);
  const y = Math.round(pt.y - v.cam.y);
  // The pack's planks lie between the pier and the hull.
  const out = art && pt.ship ? Math.sign(pt.ship[0]) * 26 : 0;
  ctx.drawImage(pic, x + out - (pic.width >> 1), y - (pic.height >> 1));
  ctx.strokeStyle = `rgba(255,233,168,${0.3 + 0.25 * Math.sin(now * 3)})`;
  ctx.lineWidth = 2;
  ctx.strokeRect(x - TILE / 2 + 1, y - TILE / 2 + 1, TILE - 2, TILE - 2);
}

/** The lanterns of a ship lying at the pier. */
export function shipGlows(w: World): Glow[] {
  if (atSea() || shore() !== w.key) return [];
  return w.portals.filter((pt) => pt.ship).map((pt) => {
    const { near, right, bottom } = berth(pt);
    return { x: near + (right ? 40 : -120), y: bottom - 44, r: 3.4 * TILE, tint: "#ffb45a" };
  });
}

/* ---------------------------------------------------------------- *
 *  Under way
 * ---------------------------------------------------------------- */

/** Keep what is drawn next off the deck. */
function clipToWater(v: View, w: World): void {
  const { ctx } = v;
  const x0 = toTile(v.cam.x);
  const x1 = toTile(v.cam.x + v.w);
  ctx.beginPath();
  for (let ty = toTile(v.cam.y); ty <= toTile(v.cam.y + v.h); ty++) {
    let from: number | null = null;
    for (let tx = x0; tx <= x1 + 1; tx++) {
      const wet = tx <= x1 && (w.tile[ty]?.[tx] ?? Tile.Water) === Tile.Water;
      if (wet && from === null) from = tx;
      if (!wet && from !== null) {
        ctx.rect(from * TILE - v.cam.x, ty * TILE - v.cam.y, (tx - from) * TILE, TILE);
        from = null;
      }
    }
  }
  ctx.clip();
}

/** The same numbers every time, 0 to 1. */
const dice = (n: number): number => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

/** The water itself, running past at the speed of the ship. */
function drawRunning(v: View, name: string, much: number): boolean {
  const at = pieceInfo(name);
  if (!at) return false;
  const { ctx, now, cam } = v;
  const f = Math.floor(now * 4) % (at.frames ?? 1);
  // It moves past the deck and stays where it is up and down.
  const from = -((((cam.x + now * RUSH) % at.w) + at.w) % at.w);
  const top = -(((cam.y % at.h) + at.h) % at.h);
  ctx.globalAlpha = much;
  for (let y = Math.round(top); y < v.h; y += at.h) {
    for (let x = Math.round(from); x < v.w; x += at.w) dayAndNight(ctx, name, f, x, y);
  }
  ctx.globalAlpha = 1;
  return true;
}

/** White water running past from the bow, on the right, and a wake behind. */
function drawRush(v: View, w: World, much: number): void {
  const { ctx, now } = v;
  const span = v.w + 160;
  ctx.fillStyle = "#cfeef0";
  for (let i = 0; i < 46; i++) {
    const y = Math.floor(v.cam.y / 26) * 26 + i * 26;
    if (y > v.cam.y + v.h) break;
    for (let k = 0; k < 3; k++) {
      const seed = Math.round(y / 26) * 3 + k;
      const at = dice(seed) * span - now * RUSH * (0.8 + 0.4 * dice(seed + 0.5)) - v.cam.x;
      const x = (((at % span) + span) % span) - 80;
      const len = 14 + dice(seed + 0.3) * 34;
      ctx.globalAlpha = much * (0.14 + 0.26 * dice(seed + 0.7));
      ctx.fillRect(Math.round(x), Math.round(y - v.cam.y + dice(seed + 0.1) * 20), Math.round(len), 2);
    }
  }
  const deck = w.tile.flatMap((row, y) => row.flatMap((t, x) => (t === Tile.Water ? [] : [[x, y] as const])));
  const left = Math.min(...deck.map(([x]) => x)) * TILE;
  const right = (Math.max(...deck.map(([x]) => x)) + 1) * TILE;
  const ys = deck.map(([, y]) => y);
  const mid = ((Math.min(...ys) + Math.max(...ys) + 1) / 2) * TILE;
  ctx.fillStyle = "#e6f7f6";
  for (let i = 0; i < 26; i++) {
    const back = (i * 15 + now * RUSH) % 390;
    ctx.globalAlpha = much * 0.5 * (1 - back / 390);
    const spread = 34 + back * 0.32;
    const size = 5 + dice(i) * 7;
    for (const side of [-1, 1]) {
      ctx.fillRect(Math.round(left - back + 30 - v.cam.x), Math.round(mid + side * spread * (0.7 + 0.3 * dice(i + 9)) - v.cam.y), Math.round(size * 1.8), Math.round(size * 0.5));
    }
  }
  for (let i = 0; i < 12; i++) {
    const p = (i / 12 + now * 0.7) % 1;
    ctx.globalAlpha = much * 0.6 * (1 - p);
    const a = (dice(i) - 0.5) * 2.4;
    ctx.fillRect(Math.round(right - 20 + Math.cos(a) * p * 60 - v.cam.x), Math.round(mid + Math.sin(a) * (40 + p * 80) - v.cam.y), 8, 3);
  }
  ctx.globalAlpha = 1;
}

/** Xebeka, passing on the far side: whoever wants to see her goes to the rail.
 *  The more of the map you hold, the nearer. */
function drawShadow(v: View, world: World, p: number, near: number): void {
  const { ctx } = v;
  const pic = piece("xebeka-shadow") ?? standInShadow();
  const k = 0.3 + 0.7 * near;
  const w = pic.width * k;
  const h = pic.height * k;
  const rail = deckRows(world)[0] * TILE;
  const x = world.w * TILE * (0.9 - 0.8 * p) - w / 2 - v.cam.x;
  const y = rail - (1.6 - near) * TILE - h + Math.sin(v.now * 0.8) * 3 - v.cam.y;
  const a = Math.min(1, 4 * p, 4 * (1 - p));
  const g = ctx.createRadialGradient(x + w / 2, y + h * 0.6, 0, x + w / 2, y + h * 0.6, w * 0.8);
  g.addColorStop(0, `rgba(196,210,218,${0.5 * a})`);
  g.addColorStop(0.6, `rgba(196,210,218,${0.28 * a})`);
  g.addColorStop(1, "rgba(196,210,218,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, v.w, v.h);
  ctx.globalAlpha = a * (0.4 + 0.25 * near);
  ctx.drawImage(pic, Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  ctx.globalAlpha = 1;
}

/** Seconds the ship takes to gather way, and to lose it. */
const EASE_S = 4;

/** The sea around a ship under way, under everything that stands on it. */
export function drawPassage(v: View, w: World, storm: boolean, clip: boolean): void {
  const { voyage } = shipAboard();
  if (!voyage || !w.passage) return;
  const { ctx } = v;
  ctx.save();
  if (clip) clipToWater(v, w);
  const much = clamp(Math.min(voyage.of - voyage.left, voyage.left) / EASE_S, 0, 1);
  if (!drawRunning(v, storm ? "sea-storm" : "sea-run", much)) drawRush(v, w, much);
  const { shadowAt, shadowNear } = w.passage;
  const seen = shadowAt === null ? -1 : (shadowAt - voyage.left) / SHADOW_S;
  if (seen > 0 && seen < 1) drawShadow(v, w, seen, shadowNear);
  ctx.restore();
}

/** What drifts by, bobbing. */
export function drawDrift(v: View, w: World, stand: Stand): void {
  for (const d of w.passage?.drift ?? []) {
    stand(d.x, d.y, () => {
      const name = `drift-${d.look}`;
      const art = pieceInfo(name);
      if (art) {
        dayAndNight(v.ctx, name, Math.floor(v.now * DRIFT_FPS) % (art.frames ?? 1), Math.round(d.x - v.cam.x - art.w / 2), Math.round(d.y - v.cam.y - art.h / 2));
        return;
      }
      const pic = standInDrift(d.look);
      const x = Math.round(d.x - v.cam.x - pic.width / 2);
      const y = Math.round(d.y - v.cam.y - pic.height / 2 + Math.sin(v.now * 2.2 + d.id) * 2);
      v.ctx.drawImage(pic, x, y);
      v.ctx.fillStyle = "rgba(214,240,240,.6)";
      v.ctx.fillRect(x - 3, y + pic.height - 3, pic.width + 6, 2);
    });
  }
}
