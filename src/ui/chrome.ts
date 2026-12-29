/**
 * Window chrome: what every window, button and slot is made of.
 *
 * Each part has a name, and a picture by that name on any glued sheet replaces
 * the drawing below: `ui-window`, `ui-popup`, `ui-title`, `ui-tab`, `ui-button`,
 * `ui-slot`, `ui-scroll`, `ui-thumb`, `ui-bar` and their states (`ui-button-over`,
 * the whole list is in the README). Such a picture is nine equal squares, 48x48
 * for a window: the corners stay as they are, the sides and the middle repeat,
 * so it fits a window of any size.
 */
import { piece } from "../gfx/sheets.ts";
import { painted } from "../gfx/pixels.ts";

/** Bevel thickness in device px: one "UI pixel", never thinner than one real one. */
export function bevelPx(S: number): number {
  return Math.max(1, Math.round(S));
}

function px(v: number): number {
  return Math.round(v);
}

/** The one palette. Panels, popups, slots and HUD buttons all read from it. */
export const CHROME = {
  /** Panel body. Kept semi-transparent so the map still breathes behind it. */
  panelFace: "rgba(44,34,21,.95)",
  panelLight: "#7a6330",
  panelDark: "#0d0906",
  /** Hard outer ring, so a window separates from bright grass. */
  panelEdge: "#050403",
  /** Title bar sits a shade warmer than the body it caps. */
  barFace: "#40311a",
  barLight: "#6b5526",
  barDark: "#140f07",
  /** Inventory cell: darker than the panel, because it is a hole in it. The
   *  gap between these two values IS the depth — too close and the bevel is
   *  doing all the work on its own, which at 2 px it cannot. */
  slotFace: "rgba(16,12,8,.94)",
  slotHover: "rgba(202,162,58,.22)",
  slotDark: "#0a0704",
  slotLight: "#5a4718",
  /** Corner rivets. */
  stud: "#caa23a",
  gold: "#caa23a",
  /** "There is something in this cell." Deliberately dim: in the equipment
   *  window nearly every slot is filled, so a bright mark on each is a wall
   *  of light that marks nothing. Bright is reserved for what is rare. */
  slotFilled: "#8a6f28",
  goldText: "#ffe9a8",
  dimText: "#cfa86a",
  /** Buttons, which are small raised plates rather than outlined rectangles. */
  btnFace: "rgba(52,41,24,.95)",
  btnLight: "#6b5526",
  btnDark: "#140f07",
} as const;

/** A `t`-thick rectangular ring. The building block for edges and keylines. */
export function ring(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, t: number, colour: string,
): void {
  const X = px(x), Y = px(y), W = px(w), H = px(h);
  if (W <= 0 || H <= 0) return;
  ctx.fillStyle = colour;
  ctx.fillRect(X, Y, W, t);
  ctx.fillRect(X, Y + H - t, W, t);
  ctx.fillRect(X, Y + t, t, H - 2 * t);
  ctx.fillRect(X + W - t, Y + t, t, H - 2 * t);
}

/** A raised plate: light top-left, dark bottom-right. Reads as a surface. */
export function raisedBox(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  face: string, light: string, dark: string, S: number,
): void {
  const b = bevelPx(S);
  const X = px(x), Y = px(y), W = px(w), H = px(h);
  if (W <= 0 || H <= 0) return;
  ctx.fillStyle = face;
  ctx.fillRect(X, Y, W, H);
  ctx.fillStyle = light;
  ctx.fillRect(X, Y, W, b);
  ctx.fillRect(X, Y, b, H);
  ctx.fillStyle = dark;
  ctx.fillRect(X, Y + H - b, W, b);
  ctx.fillRect(X + W - b, Y, b, H);
}

/** A sunken well: dark top-left, light bottom-right. Reads as a hole. */
export function sunkenBox(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  face: string, dark: string, light: string, S: number,
): void {
  const b = bevelPx(S);
  const X = px(x), Y = px(y), W = px(w), H = px(h);
  if (W <= 0 || H <= 0) return;
  ctx.fillStyle = face;
  ctx.fillRect(X, Y, W, H);
  ctx.fillStyle = dark;
  ctx.fillRect(X, Y, W, b);
  ctx.fillRect(X, Y, b, H);
  ctx.fillStyle = light;
  ctx.fillRect(X, Y + H - b, W, b);
  ctx.fillRect(X + W - b, Y, b, H);
}

/** A coloured outline drawn just INSIDE a bevel — the "this slot is live" mark. */
export function keyline(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, colour: string, S: number,
): void {
  const b = bevelPx(S);
  ring(ctx, px(x) + b, px(y) + b, px(w) - 2 * b, px(h) - 2 * b, b, colour);
}

/** Four corner rivets. Only the outermost frame of a window gets these. */
export function studs(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, colour: string, S: number,
): void {
  const b = bevelPx(S);
  const X = px(x), Y = px(y), W = px(w), H = px(h);
  ctx.fillStyle = colour;
  ctx.fillRect(X, Y, b, b);
  ctx.fillRect(X + W - b, Y, b, b);
  ctx.fillRect(X, Y + H - b, b, b);
  ctx.fillRect(X + W - b, Y + H - b, b, b);
}

/* ---------------------------------------------------------------- *
 *  Parts with a picture
 * ---------------------------------------------------------------- */

/** Frames already put together, by name and size. */
const built = new Map<string, HTMLCanvasElement>();
const BUILT_KEPT = 160;

/** Put nine squares together into a frame this big. `edge` is one square's side
 *  on screen. */
function assemble(art: HTMLCanvasElement, w: number, h: number, edge: number): HTMLCanvasElement {
  const q = art.width / 3;
  return painted(w, h, (x) => {
    /** One square of the art over a stretch of the frame, repeated from its start. */
    const fill = (col: number, row: number, dx: number, dy: number, dw: number, dh: number): void => {
      for (let oy = 0; oy < dh; oy += edge) {
        for (let ox = 0; ox < dw; ox += edge) {
          const pw = Math.min(edge, dw - ox);
          const ph = Math.min(edge, dh - oy);
          x.drawImage(art, col * q, row * q, (q * pw) / edge, (q * ph) / edge, dx + ox, dy + oy, pw, ph);
        }
      }
    };
    const midW = w - 2 * edge;
    const midH = h - 2 * edge;
    fill(1, 1, edge, edge, midW, midH);
    fill(1, 0, edge, 0, midW, edge);
    fill(1, 2, edge, h - edge, midW, edge);
    fill(0, 1, 0, edge, edge, midH);
    fill(2, 1, w - edge, edge, edge, midH);
    fill(0, 0, 0, 0, edge, edge);
    fill(2, 0, w - edge, 0, edge, edge);
    fill(0, 2, 0, h - edge, edge, edge);
    fill(2, 2, w - edge, h - edge, edge, edge);
  });
}

/** Draw the part called `name` this big; false when no pack has brought it.
 *  `zoom` is how many screen pixels one of its own takes. */
export function part(
  ctx: CanvasRenderingContext2D, name: string, x: number, y: number, w: number, h: number, zoom: number,
): boolean {
  const art = piece(name);
  if (!art) return false;
  const X = px(x), Y = px(y), W = px(w), H = px(h);
  if (W <= 0 || H <= 0) return true;
  const edge = Math.max(1, Math.min(Math.round((art.width / 3) * zoom), Math.floor(Math.min(W, H) / 2)));
  const key = `${name}:${W}x${H}:${edge}`;
  let c = built.get(key);
  if (c) built.delete(key);
  else {
    c = assemble(art, W, H, edge);
    for (const old of built.keys()) {
      if (built.size < BUILT_KEPT) break;
      built.delete(old);
    }
  }
  built.set(key, c);
  ctx.drawImage(c, X, Y);
  return true;
}

/** Window frames are shown at half the interface's unit, so their corners stay
 *  finer than the text; always a whole number, so their pixels stay square. */
const frameZoom = (S: number): number => Math.max(1, Math.round(S / 2));

/** A slot or a small button: as big as the box asks for. */
function boxed(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, w: number, h: number): boolean {
  const art = piece(name);
  return !!art && part(ctx, name, x, y, w, h, Math.max(1, Math.round(Math.min(w, h) / art.width)));
}

/** The first of these names that has a picture. */
function firstPart(...names: (string | false | undefined)[]): string {
  return (names.find((n) => n && piece(n)) as string | undefined) ?? "";
}

/** A picture that is a whole small button, like `ui-close`. */
export function smallPicture(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, size: number): boolean {
  const art = piece(name);
  if (!art) return false;
  const was = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(art, px(x), px(y), px(size), px(size));
  ctx.imageSmoothingEnabled = was;
  return true;
}

/** Total thickness of a window frame: the hard edge plus the bevel inside it. */
export function frameInset(S: number): number {
  return 2 * bevelPx(S);
}

/** A window's outer frame: hard edge ring, raised bevel, corner rivets. Everything is drawn INSIDE
 *  `x,y,w,h`, so the footprint a caller reserved is exactly the footprint used and no layout
 *  offsets shift. */
export function panelFrame(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, S: number,
): void {
  if (part(ctx, "ui-window", x, y, w, h, frameZoom(S))) return;
  const b = bevelPx(S);
  ring(ctx, x, y, w, h, b, CHROME.panelEdge);
  raisedBox(ctx, px(x) + b, px(y) + b, px(w) - 2 * b, px(h) - 2 * b,
    CHROME.panelFace, CHROME.panelLight, CHROME.panelDark, S);
  studs(ctx, x, y, w, h, CHROME.stud, S);
}

/** The bar a window is dragged by, inside its frame, and the bar over a block of
 *  the side column. */
export function titleBar(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, S: number,
): void {
  if (part(ctx, "ui-title", x, y, w, h, frameZoom(S))) return;
  raisedBox(ctx, x, y, w, h, CHROME.barFace, CHROME.barLight, CHROME.barDark, S);
}

/** One tab of a window. `locked`: it is there to be seen, not to be opened. */
export function tabBox(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, S: number,
  opts: { on?: boolean; locked?: boolean } = {},
): void {
  if (part(ctx, firstPart(opts.locked && "ui-tab-locked", opts.on && "ui-tab-on", "ui-tab"), x, y, w, h, frameZoom(S))) return;
  ctx.fillStyle = opts.on ? "rgba(202,162,58,.28)" : opts.locked ? "rgba(0,0,0,.4)" : "rgba(0,0,0,.22)";
  ctx.fillRect(x, y, w, h);
}

/** The groove of a scrollbar, and the piece that slides in it. */
export function scrollTrack(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, S: number): void {
  if (boxed(ctx, "ui-scroll", x, y, w, h)) return;
  sunkenBox(ctx, x, y, w, h, CHROME.slotFace, CHROME.slotDark, CHROME.slotLight, S);
}
export function scrollThumb(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, S: number): void {
  if (boxed(ctx, "ui-thumb", x, y, w, h)) return;
  raisedBox(ctx, x, y, w, h, "rgba(202,162,58,.55)", CHROME.gold, "#3a2c0e", S);
}

/** What a bar measures; each has a full bar of its own, `ui-bar-life` and so on,
 *  laid over the empty `ui-bar`. */
export type BarKind = "life" | "exp" | "load" | "skill";

/** A bar filled up to `frac`. `draw` is how it looks without pictures. */
export function barBox(
  ctx: CanvasRenderingContext2D, kind: BarKind, x: number, y: number, w: number, h: number, frac: number, draw: () => void,
): void {
  if (!boxed(ctx, "ui-bar", x, y, w, h)) { draw(); return; }
  const full = px(w * Math.max(0, Math.min(1, frac)));
  if (full <= 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(px(x), px(y), full, px(h));
  ctx.clip();
  boxed(ctx, `ui-bar-${kind}`, x, y, w, h);
  ctx.restore();
}

/** A popup (tooltip, inspect card, quantity chooser) — a frame with no rivets. */
export function popupFrame(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, S: number, face?: string,
): void {
  if (part(ctx, firstPart("ui-popup", "ui-window"), x, y, w, h, frameZoom(S))) return;
  const b = bevelPx(S);
  ring(ctx, x, y, w, h, b, CHROME.panelEdge);
  raisedBox(ctx, px(x) + b, px(y) + b, px(w) - 2 * b, px(h) - 2 * b,
    face ?? CHROME.panelFace, CHROME.panelLight, CHROME.panelDark, S);
}

export interface SlotOpts {
  /** Cursor is over the cell: the well lights up. */
  hover?: boolean;
  /** Draw a coloured keyline — occupied, equipped, or a container. */
  accent?: string;
  /** Override the well colour (used by the mobile action bar). */
  face?: string;
  /** Chosen, and shut: a diamond socket nobody has opened yet. */
  on?: boolean;
  locked?: boolean;
}

/** An inventory cell. The single source of truth for what a slot looks like. */
export function slotCell(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, S: number, opts: SlotOpts = {},
): void {
  const art = firstPart(opts.locked && "ui-slot-locked", opts.on && "ui-slot-on", opts.hover && "ui-slot-over", "ui-slot");
  if (!boxed(ctx, art, x, y, w, h)) {
    const face = opts.face ?? (opts.hover ? CHROME.slotHover : opts.locked ? "rgba(6,5,4,.94)" : CHROME.slotFace);
    sunkenBox(ctx, x, y, w, h, face, CHROME.slotDark, CHROME.slotLight, S);
  }
  if (opts.accent) keyline(ctx, x, y, w, h, opts.accent, S);
}

/** A clickable plate. Raised when idle, and genuinely SUNKEN when it is on or held — the same box,
 *  bevels flipped, which is how a physical button reads. */
export function buttonBox(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, S: number,
  opts: { on?: boolean; face?: string; accent?: string; hover?: boolean; off?: boolean } = {},
): void {
  const art = firstPart(opts.off && "ui-button-off", opts.on && "ui-button-down", opts.hover && "ui-button-over", "ui-button");
  if (!part(ctx, art, x, y, w, h, frameZoom(S))) {
    const face = opts.face ?? (opts.off ? "rgba(48,48,48,.7)" : opts.hover && !opts.on ? "rgba(78,62,34,.95)" : CHROME.btnFace);
    if (opts.on) sunkenBox(ctx, x, y, w, h, face, CHROME.btnDark, CHROME.btnLight, S);
    else raisedBox(ctx, x, y, w, h, face, CHROME.btnLight, CHROME.btnDark, S);
  }
  if (opts.accent) keyline(ctx, x, y, w, h, opts.accent, S);
}
