/**
 * Small pictures by name, cut from the glued sheets (content/sheets.ts).
 *
 * `piece("item-wood")` is that picture, or null while its sheet is loading and
 * for good when no pack has brought it, and then whoever asked draws a
 * stand-in. So a pack is in the game as soon as its sheet is listed.
 */
import { SHEETS, type Piece } from "../content/sheets.ts";
import { painted, sized, ICON_UNITS } from "./pixels.ts";

const index = new Map<string, { file: string; at: Piece }>();
for (const s of SHEETS) {
  for (const [name, at] of Object.entries(s.pieces)) index.set(name, { file: s.file, at });
}

const images = new Map<string, HTMLImageElement>();
const cuts = new Map<string, HTMLCanvasElement>();

export function loadSheets(): void {
  for (const s of SHEETS) {
    const img = new Image();
    img.onload = () => { images.set(s.file, img); };
    img.onerror = () => { console.warn(`sheet ${s.file} did not load`); };
    img.src = `./sheets/${s.file}.png`;
  }
}

/** Is this picture here and loaded? */
export function pieceInfo(name: string): Piece | null {
  const hit = index.get(name);
  return hit && images.has(hit.file) ? hit.at : null;
}

/** One frame of a picture. Rows are directions: up, right, down, left. */
export function piece(name: string, frame = 0, row = 0): HTMLCanvasElement | null {
  const at = pieceInfo(name);
  if (!at) return null;
  const f = Math.min(Math.max(0, frame), (at.frames ?? 1) - 1);
  const r = Math.min(Math.max(0, row), (at.rows ?? 1) - 1);
  const key = `${name}:${f}:${r}`;
  let c = cuts.get(key);
  if (!c) {
    const img = images.get(index.get(name)!.file)!;
    c = painted(at.w, at.h, (x) => {
      x.drawImage(img, at.x + f * at.w, at.y + r * at.h, at.w, at.h, 0, 0, at.w, at.h);
    });
    cuts.set(key, sized(c, at.w / ICON_UNITS));
  }
  return c;
}

/** Every frame of a row. */
export function strip(name: string, row = 0): HTMLCanvasElement[] | null {
  const at = pieceInfo(name);
  return at && Array.from({ length: at.frames ?? 1 }, (_, i) => piece(name, i, row)!);
}
