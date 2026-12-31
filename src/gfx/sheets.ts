/**
 * Small pictures by name, cut from the glued sheets (content/sheets.ts).
 *
 * `piece("item-wood")` is that picture, or null while its sheet is loading and
 * for good when no pack has brought it, and then whoever asked draws a
 * stand-in. So a pack is in the game as soon as its sheet is listed.
 */
import { SHEETS, type Piece, type SheetDef } from "../content/sheets.ts";
import { painted, sized, ICON_UNITS } from "./pixels.ts";

const index = new Map<string, { file: string; at: Piece }>();
const images = new Map<string, CanvasImageSource>();
const cuts = new Map<string, HTMLCanvasElement>();

function know(s: SheetDef): void {
  for (const [name, at] of Object.entries(s.pieces)) index.set(name, { file: s.file, at });
}
SHEETS.forEach(know);

/** Fetch them all. Done when each is here or has failed. */
export async function loadSheets(): Promise<void> {
  await Promise.all(SHEETS.map((s) => new Promise<void>((done) => {
    const img = new Image();
    img.onload = () => { images.set(s.file, img); done(); };
    img.onerror = () => { console.warn(`sheet ${s.file} did not load`); done(); };
    img.src = `./sheets/${s.file}.png`;
  })));
}

/** A sheet that is already in memory; tests bring theirs this way. */
export function addSheet(s: SheetDef, img: CanvasImageSource): () => void {
  know(s);
  images.set(s.file, img);
  return () => {
    images.delete(s.file);
    for (const name of Object.keys(s.pieces)) {
      index.delete(name);
      for (const key of cuts.keys()) if (key.startsWith(`${name}:`)) cuts.delete(key);
    }
  };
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
