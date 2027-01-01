/** The life bar over a head — players and creatures alike, the way Tibia does it. */

/** Width of the coloured fill, in world pixels. The frame adds one each side. */
export const LIFE_BAR_W = 28;
/** Height of the coloured fill. The frame adds one above and one below. */
export const LIFE_BAR_H = 4;

/** How long a freshly lost chunk stays at full length before it drains. */
export const TRAIL_HOLD_S = 0.5;
/** How fast it drains afterwards, in percent of the whole bar per second. */
export const TRAIL_DRAIN_PER_S = 60;
/** The trail's colour: pale, so it reads as "gone" against any of the bands. */
export const TRAIL_COLOR = "#efe3c8";

/** Tibia's health percent: rounded UP, so a single hit point left is 1% and a sliver of life never
 *  paints as an empty bar. Anything dead, broken or missing is 0; an overheal cannot push the bar
 *  past its frame. */
export function lifePercent(hp: number, maxhp: number): number {
  if (!(maxhp > 0) || !(hp > 0)) return 0;
  return Math.min(100, Math.ceil((hp / maxhp) * 100));
}

/** The fill colour for a percent: Tibia's six bands. The name is painted in the same colour. */
export function lifeColor(pct: number): string {
  if (pct > 92) return "#00bc00";
  if (pct > 60) return "#50a150";
  if (pct > 30) return "#a1a100";
  if (pct > 8) return "#bf0a0a";
  if (pct > 3) return "#910f0f";
  return "#850c0c";
}

interface Trail {
  /** The percent at the last look. */
  cur: number;
  /** Where the trail starts from — the top of the chunk being shown as lost. */
  from: number;
  /** When the current hold began, in seconds. */
  t0: number;
  /** When this bar was last drawn, for forgetting ones that left the screen. */
  seen: number;
}

const trails = new Map<number, Trail>();

function trailAt(tr: Trail, now: number): number {
  const age = now - tr.t0;
  return age <= TRAIL_HOLD_S ? tr.from : tr.from - (age - TRAIL_HOLD_S) * TRAIL_DRAIN_PER_S;
}

/** Where the trail ends for `key` right now, given its percent right now. Never below `pct` — with
 *  nothing recently lost the answer is simply `pct`. Call it once per drawn frame per bar; `now` is
 *  in seconds. */
export function lifeTrail(key: number, pct: number, now: number): number {
  const tr = trails.get(key);
  if (!tr) {
    trails.set(key, { cur: pct, from: pct, t0: now, seen: now });
    return pct;
  }
  if (pct < tr.cur) {
    // a hit: the trail keeps whatever top it is showing and the hold starts
    // over, so the second blow of a combo lengthens the trail instead of
    // replacing it with a shorter one
    tr.from = Math.max(trailAt(tr, now), tr.cur);
    tr.t0 = now;
  }
  tr.cur = pct;
  tr.seen = now;
  return Math.max(pct, trailAt(tr, now));
}

/** Forget every bar not drawn for `idleS` seconds — the dead and the departed. */
export function sweepLifeTrails(now: number, idleS = 2): void {
  for (const [k, tr] of trails) if (now - tr.seen > idleS) trails.delete(k);
}

/** How many bars are being remembered. Read by the tests. */
export function lifeTrailCount(): number {
  return trails.size;
}

/** Forget everything. Tests only. */
export function resetLifeTrails(): void {
  trails.clear();
}

/** The drawing surface this needs — a canvas context, or a test's recorder. */
export interface BarCtx {
  fillStyle: string | CanvasGradient | CanvasPattern;
  fillRect(x: number, y: number, w: number, h: number): void;
}

/** Paint one bar. `cx` is its centre and `top` the top edge of the black frame, both in SCREEN
 *  pixels; `pct` is life now and `trail` where the trail ends (from `lifeTrail`), both in percent. */
export function drawLifeBar(ctx: BarCtx, cx: number, top: number, pct: number, trail: number): void {
  const left = Math.round(cx - LIFE_BAR_W / 2);
  const y = Math.round(top);
  ctx.fillStyle = "#000";
  ctx.fillRect(left - 1, y, LIFE_BAR_W + 2, LIFE_BAR_H + 2);
  // at least one pixel for anything alive: 1% of a 28px bar rounds to nothing
  const fill = pct > 0 ? Math.max(1, Math.round((LIFE_BAR_W * pct) / 100)) : 0;
  const ghost = Math.round((LIFE_BAR_W * Math.min(100, Math.max(0, trail))) / 100);
  if (ghost > fill) {
    ctx.fillStyle = TRAIL_COLOR;
    ctx.fillRect(left + fill, y + 1, ghost - fill, LIFE_BAR_H);
  }
  if (fill > 0) {
    ctx.fillStyle = lifeColor(pct);
    ctx.fillRect(left, y + 1, fill, LIFE_BAR_H);
  }
}

/** The name's typeface: a bold Verdana-like sans at ten world pixels, which is Tibia's proportion
 *  to a 32px tile. The fallbacks matter — a phone has no Verdana, and a monospace name would be
 *  half as wide again. */
export const NAME_FONT = "bold 10px Verdana, Tahoma, 'DejaVu Sans', sans-serif";
/** From the name's baseline down to the top of the bar's frame. Descenders
 *  (the g of Goblin, the y of Player) hang into it and stop a pixel short. */
export const NAME_GAP = 3;

/** The drawing surface a name needs — a canvas context, or a test's recorder. */
export interface NameCtx {
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  lineJoin: CanvasLineJoin;
  lineWidth: number;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeText(text: string, x: number, y: number): void;
  fillText(text: string, x: number, y: number): void;
}

/** Paint a name centred on `cx` with its baseline at `baseline` (SCREEN pixels), in the colour of
 *  `pct`. An empty name paints nothing. */
export function drawNameTag(ctx: NameCtx, cx: number, baseline: number, name: string, pct: number): void {
  outlined(ctx, cx, baseline, name, lifeColor(pct));
}

/** One line of overhead lettering: black outline, then the letters in `color`. */
function outlined(ctx: NameCtx, cx: number, baseline: number, text: string, color: string): void {
  if (!text) return;
  const x = Math.round(cx);
  const y = Math.round(baseline);
  ctx.font = NAME_FONT;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round";
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#000";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/* An NPC has no life to show, so the line under the name says what they are instead: NPC. */

/** The line under an NPC's name. */
export const NPC_LABEL = "NPC";
/** His name — the old marker's gold. */
export const NPC_NAME_COLOR = "#ffe9a8";
/** The label under it: the same gold, dimmed, so the name leads. */
export const NPC_LABEL_COLOR = "#c9b98a";
/** From the top of his sprite up to the label's baseline… */
export const NPC_LABEL_LIFT = 3;
/** …and up to the name's, far enough that the name's descenders clear the
 *  label's capitals. */
export const NPC_NAME_LIFT = 14;

/** Paint an NPC's name with NPC under it. `cx` is his centre and `spriteTop` the top edge of his
 *  sprite, in SCREEN pixels. */
export function drawNpcTag(ctx: NameCtx, cx: number, spriteTop: number, name: string): void {
  outlined(ctx, cx, spriteTop - NPC_LABEL_LIFT, NPC_LABEL, NPC_LABEL_COLOR);
  outlined(ctx, cx, spriteTop - NPC_NAME_LIFT, name, NPC_NAME_COLOR);
}

/** A way in or out, and its dot on the minimap. */
export const WAY_COLOR = "#8fd8ff";

/** Where a way leads, over its square, and a small arrow under it: down into the rock
 *  or up out of it. `y` is the top edge of the square, in SCREEN pixels; `lift` lets the
 *  arrow bob. */
export function drawWayTag(ctx: NameCtx & ArrowCtx, cx: number, y: number, name: string, way: "down" | "up" | "in", lift: number): void {
  const tall = way === "in" ? 0 : 9;
  outlined(ctx, cx, y - 4 - tall, name, WAY_COLOR);
  if (way === "in") return;
  const x = Math.round(cx);
  const [tip, base] = way === "down" ? [y - 1, y - 8] : [y - 8, y - 1];
  const at = Math.round(lift);
  for (const [grow, color] of [[2, "#000"], [0, WAY_COLOR]] as const) {
    const out = way === "down" ? grow : -grow;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - 6 - grow, base - out / 2 + at);
    ctx.lineTo(x + 6 + grow, base - out / 2 + at);
    ctx.lineTo(x, tip + out + at);
    ctx.closePath();
    ctx.fill();
  }
}

/** What an arrow needs besides lettering. */
export interface ArrowCtx {
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  closePath(): void;
  fill(): void;
}
