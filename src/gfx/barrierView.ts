/**
 * The obstacles on screen. A map's own drawing may show one (`look`, with
 * `<look>-off` once it has given way); otherwise the pictures of pack 10:
 *
 *   barrier-thorns   standing; with 16 frames, the shape by its neighbours
 *                    (1 up, 2 right, 4 down, 8 left)
 *   barrier-thorns-turn   giving way, and backwards for coming back
 *   barrier-thorns-off    what is left
 *
 * and the same for ford, boulder, gate and pillar. barrier-gust is one loop.
 * Until then they are drawn by code.
 */
import { TILE } from "../config.ts";
import { ELEMENT_COLOR } from "../systems/elements.ts";
import { barrierAt, turned } from "../world/barriers.ts";
import type { Barrier, World } from "../world/types.ts";
import { piece, pieceInfo } from "./sheets.ts";
import { standInBarrier, standInCleared } from "./standIns/barriers.ts";
import type { View } from "./worldView.ts";

type Stand = (x: number, y: number, fn: () => void) => void;
/** Draws the map's own picture of a thing, if it has one. */
type Own = (look: string | undefined, off: boolean, x: number, y: number) => boolean;

const LOOP_FPS = 8;

/** Which neighbours are of the same kind and still standing. */
function shape(w: World, b: Barrier): number {
  const same = (ox: number, oy: number): boolean => {
    const o = barrierAt(w, b.tx + ox, b.ty + oy);
    return o?.kind === b.kind && o.openS <= 0;
  };
  return (same(0, -1) ? 1 : 0) + (same(1, 0) ? 2 : 0) + (same(0, 1) ? 4 : 0) + (same(-1, 0) ? 8 : 0);
}

/** The pack's picture of it right now; null when there is none, or nothing left. */
function pictured(v: View, w: World, b: Barrier): HTMLCanvasElement | null | "nothing" {
  const name = `barrier-${b.kind}`;
  const at = pieceInfo(name);
  const turn = pieceInfo(`${name}-turn`);
  if (!at && !turn) return null;
  const open = b.openS > 0;
  const p = turned(b);
  if (turn && p < 1) {
    const f = Math.floor((open ? p : 1 - p) * (turn.frames ?? 1));
    return piece(`${name}-turn`, f);
  }
  if (open) return piece(`${name}-off`, Math.floor(v.now * LOOP_FPS) % (pieceInfo(`${name}-off`)?.frames ?? 1)) ?? "nothing";
  const frames = at?.frames ?? 1;
  return piece(name, frames === 16 ? shape(w, b) : Math.floor(v.now * LOOP_FPS) % frames) ?? "nothing";
}

/** Ice over a ford lies on the water, under everything. */
export function drawFlatBarriers(v: View, w: World): void {
  const { ctx, now } = v;
  for (const b of w.barriers) {
    if (b.kind !== "ford" || b.look) continue;
    const x = Math.round(b.tx * TILE - v.cam.x);
    const y = Math.round(b.ty * TILE - v.cam.y);
    const art = pictured(v, w, b);
    if (art === "nothing") continue;
    if (art) { ctx.drawImage(art, x, y); continue; }
    const p = turned(b);
    const ice = b.openS > 0 ? p : 1 - p;
    if (ice > 0) {
      ctx.globalAlpha = ice * 0.95;
      ctx.drawImage(standInCleared("ford")!, x, y);
      ctx.globalAlpha = 1;
    }
    if (ice >= 1) continue;
    // Shallow enough to see that something could be done about it.
    ctx.fillStyle = `rgba(190,232,240,${0.35 * (1 - ice)})`;
    for (let i = 0; i < 3; i++) ctx.fillRect(x + 4 + Math.round(Math.sin(now * 1.4 + i * 2 + b.tx) * 4), y + 6 + i * 9, 20 - i * 3, 2);
  }
}

/** Everything that stands up. */
export function drawBarriers(v: View, w: World, stand: Stand, own: Own): void {
  for (const b of w.barriers) {
    const x = b.tx * TILE + TILE / 2;
    const y = (b.ty + 1) * TILE;
    const open = b.openS > 0;
    if (b.kind === "ford") {
      if (b.look) stand(x, y, () => { own(b.look, open, x, y); });
      continue;
    }
    // What is left on the ground is walked over; the wind blows behind whoever stands in it.
    stand(x, open && b.kind !== "pillar" ? y - TILE : b.kind === "gust" ? y - 2 : y, () => {
      if (own(b.look, open, x, y)) return;
      const art = pictured(v, w, b);
      if (art === "nothing") return;
      if (art) {
        v.ctx.drawImage(art, Math.round(x - v.cam.x - art.width / 2), Math.round(y - v.cam.y - art.height));
        return;
      }
      standIn(v, b, x, y);
    });
  }
}

function standIn(v: View, b: Barrier, x: number, y: number): void {
  const { ctx, now } = v;
  const sx = Math.round(x - v.cam.x);
  const sy = Math.round(y - v.cam.y);
  if (b.kind === "gust") {
    ctx.strokeStyle = ELEMENT_COLOR.shadow;
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = now * 5 + i * 1.6;
      ctx.globalAlpha = 0.35 + 0.15 * i;
      ctx.beginPath();
      ctx.ellipse(sx, sy - 5 - i * 9, 6 + i * 3, 2.5 + i, 0, a, a + 4);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    return;
  }
  if (b.kind === "ford") return;
  const p = turned(b);
  const gone = b.openS > 0 ? p : 1 - p;
  const pic = standInBarrier(b.kind);
  if (b.kind === "pillar") {
    ctx.drawImage(pic, sx - 16, sy - pic.height - 8);
    ctx.fillStyle = "#4a5053";
    ctx.fillRect(sx - 14, sy - 8, 28, 8);
    ctx.fillStyle = b.openS > 0 ? ELEMENT_COLOR.storm : "#3a4a5a";
    ctx.globalAlpha = b.openS > 0 ? 0.75 + 0.25 * Math.sin(now * 14) : 1;
    ctx.fillRect(sx - 3, sy - 30, 6, 12);
    ctx.globalAlpha = 1;
    return;
  }
  const rest = standInCleared(b.kind);
  if (rest && gone > 0) {
    ctx.globalAlpha = gone;
    ctx.drawImage(rest, sx - 16, sy - 32);
    ctx.globalAlpha = 1;
  }
  if (gone >= 1) return;
  if (b.kind === "gate") {
    // It sinks into the ground.
    const h = Math.round(32 * (1 - gone));
    ctx.drawImage(pic, 0, 0, 32, h, sx - 16, sy - h - 8, 32, h + 8);
    return;
  }
  ctx.globalAlpha = 1 - gone;
  ctx.drawImage(pic, sx - 16, sy - 32);
  ctx.globalAlpha = 1;
}
