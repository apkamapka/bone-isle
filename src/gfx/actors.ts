/**
 * Characters on screen: the player, creatures, townsfolk and their bodies.
 *
 * Each wears a look (content/looks.ts): one sheet with every animation it has,
 * in the packs' own layout. This file decides which frame to show. The feet
 * stand on the bottom edge of the tile, and the shadow is in the picture.
 */
import { LOOKS, type LookDef, type LookKey } from "../content/looks.ts";
import type { OutfitZone } from "../content/outfits.ts";
import { DIRS, WALK_CYCLE_PX, fpsOf, type ActName, type AnimName, type Dir } from "../systems/anims.ts";
import { TILE } from "../config.ts";
import { cellOf, frameOf, framesOf, sheetLayout, type SheetLayout } from "./sheetLayout.ts";
import { painted } from "./pixels.ts";
import { drawStandIn } from "./standIns/actors.ts";

export type Dyes = Readonly<Record<OutfitZone, string>>;

/** Height of a figure when its look does not say. */
const TALL = 40;

interface Sheet extends SheetLayout {
  img: HTMLCanvasElement;
}

/* ---------------------------------------------------------------- *
 *  Sheets
 * ---------------------------------------------------------------- */

/** The undyed picture of each look, once it is here. */
const plain = new Map<LookKey, HTMLCanvasElement>();
const asked = new Set<LookKey>();
const sheets = new Map<string, Sheet>();

/** Start loading these looks: called for everyone on a map as it is entered. */
export function wantLooks(looks: Iterable<LookKey>): void {
  for (const look of looks) {
    if (asked.has(look)) continue;
    asked.add(look);
    const def = LOOKS[look];
    if (!def.file) {
      plain.set(look, drawStandIn(def));
      continue;
    }
    const img = new Image();
    img.onload = () => {
      plain.set(look, painted(img.naturalWidth, img.naturalHeight, (x) => x.drawImage(img, 0, 0)));
    };
    img.onerror = () => {
      console.warn(`actors/${def.file}.png did not load`);
      plain.set(look, drawStandIn(def));
    };
    img.src = `./actors/${def.file}.png`;
  }
}

function sheetOf(look: LookKey, dyes?: Dyes): Sheet | null {
  const def = LOOKS[look];
  const dye = dyes && def.dye ? dyes : undefined;
  const key = dye ? `${look}|${Object.values(dye).join()}` : look;
  let s = sheets.get(key);
  if (s) return s;
  const img = plain.get(look);
  if (!img) {
    wantLooks([look]);
    if (!plain.has(look)) return null;
    return sheetOf(look, dyes);
  }
  s = { img: dye ? dyed(img, def.dye!, dye) : img, ...sheetLayout(def) };
  // Only the last few dye jobs are worth keeping: the Wardrobe makes many.
  if (dye && sheets.size > 40) for (const k of sheets.keys()) if (k.includes("|")) sheets.delete(k);
  sheets.set(key, s);
  return s;
}

const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
const light = ([r, g, b]: readonly [number, number, number]): number => 0.299 * r + 0.587 * g + 0.114 * b;

/** The same picture with each zone's shades replaced by its dye, a darker shade
 *  by a darker dye. */
function dyed(img: HTMLCanvasElement, zones: NonNullable<LookDef["dye"]>, dyes: Dyes): HTMLCanvasElement {
  const swap = new Map<number, [number, number, number]>();
  for (const zone of Object.keys(zones) as OutfitZone[]) {
    const to = rgb(dyes[zone]);
    const main = light(rgb(zones[zone][0])) || 1;
    for (const shade of zones[zone]) {
      const [r, g, b] = rgb(shade);
      const k = light([r, g, b]) / main;
      swap.set((r << 16) | (g << 8) | b, to.map((v) => Math.min(255, Math.round(v * k))) as [number, number, number]);
    }
  }
  return painted(img.width, img.height, (x) => {
    x.drawImage(img, 0, 0);
    const data = x.getImageData(0, 0, img.width, img.height);
    const d = data.data;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const to = swap.get((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
      if (to) [d[i], d[i + 1], d[i + 2]] = to;
    }
    x.putImageData(data, 0, 0);
  });
}

/* ---------------------------------------------------------------- *
 *  What each one is doing
 * ---------------------------------------------------------------- */

/** What an animation falls back to when a look does not have it. */
const INSTEAD: Readonly<Record<ActName, readonly ActName[]>> = {
  attack: ["attack"],
  shoot: ["shoot", "cast", "attack"],
  cast: ["cast", "shoot", "attack"],
  super: ["super", "cast", "shoot", "attack"],
};

const acts = new Map<number, { act: ActName; t0: number }>();

/** Someone starts an act; it plays once, over whatever else they are doing. */
export function playAct(who: number, act: ActName, now: number): void {
  acts.set(who, { act, t0: now });
}

interface Gait {
  x: number;
  y: number;
  /** Ground covered since they started walking, in px. */
  walked: number;
  /** When they last moved, and when they were last drawn. */
  movedAt: number;
  seenAt: number;
}

const gaits = new Map<number, Gait>();
/** A pause this short between two steps is still walking. */
const STEP_GAP_S = 0.09;

export interface Pose {
  anim: AnimName;
  frame: number;
}

/** The frame to show for someone standing at (x, y) now. */
export function poseOf(who: number, look: LookKey, x: number, y: number, now: number): Pose {
  const def = LOOKS[look];
  let g = gaits.get(who);
  if (!g) gaits.set(who, g = { x, y, walked: 0, movedAt: -1, seenAt: now });
  const step = Math.hypot(x - g.x, y - g.y);
  if (step > 0) {
    // Further than a tile in one frame is not a step: they were carried.
    if (step < TILE) {
      g.walked += step;
      g.movedAt = now;
    }
    g.x = x;
    g.y = y;
  }
  g.seenAt = now;

  const doing = acts.get(who);
  if (doing) {
    const anim = INSTEAD[doing.act].find((a) => def.anims.includes(a));
    const frame = anim ? Math.floor((now - doing.t0) * fpsOf(anim, def)) : 0;
    if (anim && frame < framesOf(def, anim)) return { anim, frame: Math.max(0, frame) };
    acts.delete(who);
  }
  if (now - g.movedAt < STEP_GAP_S && def.anims.includes("walk")) {
    const n = framesOf(def, "walk");
    return { anim: "walk", frame: Math.floor((g.walked / (def.stride ?? WALK_CYCLE_PX)) * n) % n };
  }
  g.walked = 0;
  // Nobody breathes in step with their neighbour.
  return { anim: "idle", frame: Math.floor(now * fpsOf("idle", def) + who * 2.6) % framesOf(def, "idle") };
}

/** Forget whoever has not been drawn for a while. */
export function sweepPoses(now: number): void {
  for (const [who, g] of gaits) if (now - g.seenAt > 5) { gaits.delete(who); acts.delete(who); }
}

export function resetPoses(): void {
  gaits.clear();
  acts.clear();
}

/* ---------------------------------------------------------------- *
 *  Drawing
 * ---------------------------------------------------------------- */

function blit(
  ctx: CanvasRenderingContext2D, look: LookKey, pose: Pose, dir: Dir, sx: number, sy: number, dyes?: Dyes,
): void {
  const s = sheetOf(look, dyes);
  const top = s?.top[pose.anim];
  if (!s || top === undefined) {
    // Still loading: at least something stands there.
    ctx.fillStyle = "rgba(0,0,0,.22)";
    ctx.beginPath();
    ctx.ellipse(sx, sy + 13, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const row = pose.anim === "death" ? 0 : DIRS.indexOf(dir);
  const size = frameOf(LOOKS[look], pose.anim);
  const at = cellOf(LOOKS[look], pose.anim, row, pose.frame);
  ctx.drawImage(s.img, at.x, top + at.y, size, size,
    Math.round(sx - size / 2), Math.round(sy - TILE / 2 - size / 2), size, size);
}

/** Draw a living character. (sx, sy) is the middle of their tile on screen. */
export function drawActor(
  ctx: CanvasRenderingContext2D, look: LookKey, pose: Pose, dir: Dir, sx: number, sy: number, dyes?: Dyes,
): void {
  blit(ctx, look, pose, dir, sx, sy, dyes);
}

/** Draw someone who died `age` seconds ago: they fall, and then they lie there. */
export function drawBody(
  ctx: CanvasRenderingContext2D, look: LookKey, age: number, sx: number, sy: number, dyes?: Dyes,
): void {
  const last = framesOf(LOOKS[look], "death") - 1;
  blit(ctx, look, { anim: "death", frame: Math.min(last, Math.floor(age * fpsOf("death", LOOKS[look]))) }, "down", sx, sy, dyes);
}

/** How far above the middle of their tile the top of their head is. */
export function headRoom(look: LookKey): number {
  return (LOOKS[look].tall ?? TALL) - TILE / 2;
}

/** The part of a character a click has to land in, around the middle of their
 *  tile. */
export function hitBox(look: LookKey): { half: number; up: number; down: number } {
  const def = LOOKS[look];
  return { half: Math.max(TILE / 2, (def.frame ?? 64) / 4), up: Math.max(headRoom(look), TILE / 2), down: TILE / 2 };
}

const portraits = new Map<string, HTMLCanvasElement>();

/** The character facing you, as a picture of its own, for windows. */
export function portrait(look: LookKey, dyes?: Dyes): HTMLCanvasElement | null {
  const key = `${look}|${dyes ? Object.values(dyes).join() : ""}`;
  const have = portraits.get(key);
  if (have) return have;
  const s = sheetOf(look, dyes);
  const top = s?.top.idle;
  if (!s || top === undefined) return null;
  if (portraits.size > 12) portraits.clear();
  const size = frameOf(LOOKS[look], "idle");
  const c = painted(size, size, (x) => {
    x.drawImage(s.img, 0, top + DIRS.indexOf("down") * size, size, size, 0, 0, size, size);
  });
  portraits.set(key, c);
  return c;
}
