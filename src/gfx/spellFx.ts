/**
 * The spells on screen: bolts in flight, blooms on tiles, ground on fire.
 *
 * The pictures go by these names (tier 1 to 3, or without a tier when all three
 * share one):
 *
 *   fx-fire-1-bolt    in flight, 32x32, a row per direction
 *   fx-fire-1-burst   on one tile; a ring and a wave are made of these
 *   fx-fire-1-rune    the heavy blow
 *   fx-fire-1-field   ground that keeps burning, a loop
 *
 * While they load, plain rings and dots in the element's colour. What a field
 * does to whoever stands in it is the rules' business (systems/fields.ts).
 */
import { TILE } from "../config.ts";
import { DIRS, dirToward } from "../systems/anims.ts";
import { ELEMENT_COLOR, type Element, type Tier } from "../systems/elements.ts";
import { boltFlight, type FxSlot } from "../systems/fxEvents.ts";
import { allFields, fieldCount, clearFields, type Field } from "../systems/fields.ts";
import type { World } from "../world/types.ts";
import { piece, pieceInfo } from "./sheets.ts";

const FPS = 15;
/** The light each one throws, by tier: a hotter fire is a blue one. */
const GLOW: Readonly<Record<Element, readonly [string, string, string]>> = {
  fire: ["#ff9a4a", "#5aa4ff", "#ff5a3a"],
  ice: ["#c4e8ff", "#5abcff", "#7478ff"],
  earth: ["#d8c078", "#c8e89a", "#a8f040"],
  storm: ["#ffd860", "#b06cff", "#a8a8dc"],
  shadow: ["#b49cf0", "#9088a8", "#dce8ff"],
};
/** How long a bloom without a picture lasts. */
const BARE_BLAST_S = 0.42;
/** The last part of a field's life, over which it fades. */
const FIELD_FADE = 0.2;

/** Whose picture is borrowed when a shape has none of its own. */
const BORROWS: Readonly<Partial<Record<FxSlot, FxSlot>>> = { hit: "burst", wave: "burst", nova: "burst", rune: "burst" };

/** The name of the picture for this effect, or null when there is none. */
function artName(el: Element, tier: Tier, slot: FxSlot): string | null {
  for (let s: FxSlot | undefined = slot; s; s = BORROWS[s]) {
    for (const name of [`fx-${el}-${tier + 1}-${s}`, `fx-${el}-${s}`]) if (pieceInfo(name)) return name;
  }
  return null;
}

interface Blast {
  world: World;
  x: number;
  y: number;
  el: Element;
  tier: Tier;
  slot: FxSlot;
  /** Below zero while it waits its turn. */
  t: number;
}

interface Bolt {
  world: World;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  el: Element;
  tier: Tier;
  t: number;
  dur: number;
}

const blasts: Blast[] = [];
const bolts: Bolt[] = [];

/** Light one tile, `delay` seconds from now. */
export function addBlast(
  world: World, tx: number, ty: number, el: Element, tier: Tier, slot: FxSlot, delay = 0,
): void {
  blasts.push({ world, x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2, el, tier, slot, t: -delay });
}

/** Send a bolt; seconds until it gets there. */
export function addBolt(
  world: World, fromX: number, fromY: number, toX: number, toY: number, el: Element, tier: Tier,
): number {
  const dur = boltFlight(fromX, fromY, toX, toY);
  bolts.push({ world, fromX, fromY, toX, toY, el, tier, t: 0, dur });
  return dur;
}

function blastLife(b: Blast): number {
  const name = artName(b.el, b.tier, b.slot);
  return name ? (pieceInfo(name)!.frames ?? 1) / FPS : BARE_BLAST_S;
}

export function updateSpellFx(dt: number): void {
  for (let i = blasts.length - 1; i >= 0; i--) {
    blasts[i].t += dt;
    if (blasts[i].t >= blastLife(blasts[i])) blasts.splice(i, 1);
  }
  for (let i = bolts.length - 1; i >= 0; i--) {
    bolts[i].t += dt;
    if (bolts[i].t >= bolts[i].dur) bolts.splice(i, 1);
  }
}

/** An expanding ring and a fading core: a bloom with no picture. */
function bareBlast(ctx: CanvasRenderingContext2D, sx: number, sy: number, p: number, col: string, a = 1): void {
  ctx.globalAlpha = Math.max(0, 1 - p) * 0.9 * a;
  ctx.strokeStyle = col;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(sx, sy, 4 + p * TILE * 0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = Math.max(0, 1 - p * 1.8) * 0.8 * a;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.arc(sx, sy, Math.max(1, 6 - p * 6), 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** A frame centred on a point, at its own size. */
function centred(ctx: CanvasRenderingContext2D, f: HTMLCanvasElement, sx: number, sy: number): void {
  ctx.drawImage(f, Math.round(sx - f.width / 2), Math.round(sy - f.height / 2));
}

/** Something to draw among the characters, sorted by `y`. */
export interface SpellDrawable {
  x: number;
  y: number;
  fn: (ctx: CanvasRenderingContext2D, camX: number, camY: number) => void;
}

export function spellBlastDrawables(world: World): SpellDrawable[] {
  const out: SpellDrawable[] = [];
  for (const f of allFields()) {
    // Whoever stands in it stands in front of it.
    if (f.world === world) out.push({ x: f.x, y: f.y - TILE / 2, fn: (c, cx, cy) => drawField(c, f, cx, cy) });
  }
  for (const b of blasts) {
    if (b.world === world && b.t >= 0) out.push({ x: b.x, y: b.y, fn: (c, cx, cy) => drawBlast(c, b, cx, cy) });
  }
  return out;
}

/** What the spells of this map light up in the dark. */
export function spellGlows(world: World): { x: number; y: number; r: number; tint: string }[] {
  const out: { x: number; y: number; r: number; tint: string }[] = [];
  const add = (x: number, y: number, r: number, el: Element, tier: Tier): void => { out.push({ x, y, r, tint: GLOW[el][tier] }); };
  for (const f of allFields()) if (f.world === world) add(f.x, f.y, 2 * TILE, f.el, f.tier);
  for (const b of blasts) if (b.world === world && b.t >= 0) add(b.x, b.y, 2 * TILE, b.el, b.tier);
  for (const s of bolts) {
    const p = Math.min(1, s.t / s.dur);
    if (s.world === world) add(s.fromX + (s.toX - s.fromX) * p, s.fromY + (s.toY - s.fromY) * p, 2 * TILE, s.el, s.tier);
  }
  return out;
}

function drawField(ctx: CanvasRenderingContext2D, f: Field, camX: number, camY: number): void {
  const left = f.life - f.t;
  const fade = Math.min(1, Math.max(0, left / (f.life * FIELD_FADE)));
  flame(ctx, f.el, f.tier, f.x - camX, f.y - camY, f.t, fade);
}

/** Ground that burns with an element, at time `t`. */
export function flame(
  ctx: CanvasRenderingContext2D, el: Element, tier: Tier, sx: number, sy: number, t: number, alpha = 1,
): void {
  const name = artName(el, tier, "field");
  if (name) {
    const n = pieceInfo(name)!.frames ?? 1;
    ctx.globalAlpha = alpha;
    centred(ctx, piece(name, Math.floor(t * FPS) % n)!, sx, sy);
    ctx.globalAlpha = 1;
    return;
  }
  ctx.fillStyle = ELEMENT_COLOR[el];
  for (let i = 0; i < 5; i++) {
    const p = (t * 1.3 + i / 5) % 1;
    const h = 10 * (1 - p) + 3;
    ctx.globalAlpha = alpha * 0.75 * (1 - p);
    ctx.fillRect(Math.round(sx - 10 + i * 4.5), Math.round(sy + 11 - p * 16 - h / 2), 4, Math.round(h));
  }
  ctx.globalAlpha = alpha * 0.18;
  ctx.fillRect(Math.round(sx - TILE / 2 + 2), Math.round(sy - TILE / 2 + 2), TILE - 4, TILE - 4);
  ctx.globalAlpha = 1;
}

function drawBlast(ctx: CanvasRenderingContext2D, b: Blast, camX: number, camY: number): void {
  const name = artName(b.el, b.tier, b.slot);
  if (name) centred(ctx, piece(name, Math.floor(b.t * FPS))!, b.x - camX, b.y - camY);
  else bareBlast(ctx, b.x - camX, b.y - camY, b.t / BARE_BLAST_S, ELEMENT_COLOR[b.el]);
}

/** Bolts fly above everyone. */
export function drawSpellBolts(ctx: CanvasRenderingContext2D, world: World, camX: number, camY: number): void {
  for (const s of bolts) {
    if (s.world !== world) continue;
    const p = Math.min(1, s.t / s.dur);
    const sx = s.fromX + (s.toX - s.fromX) * p - camX;
    const sy = s.fromY + (s.toY - s.fromY) * p - camY;
    const name = artName(s.el, s.tier, "bolt");
    if (name) {
      const row = DIRS.indexOf(dirToward(s.toX - s.fromX, s.toY - s.fromY, "down"));
      centred(ctx, piece(name, Math.floor(s.t * FPS) % (pieceInfo(name)!.frames ?? 1), row)!, sx, sy);
    } else {
      ctx.fillStyle = ELEMENT_COLOR[s.el];
      ctx.beginPath();
      ctx.arc(Math.round(sx), Math.round(sy), 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function spellFxCounts(): { blasts: number; bolts: number; fields: number } {
  return { blasts: blasts.length, bolts: bolts.length, fields: fieldCount() };
}

export function clearSpellFx(): void {
  blasts.length = 0;
  bolts.length = 0;
  clearFields();
}
