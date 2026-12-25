/**
 * Every glued sheet the game has: icons, effects, parts of windows.
 *
 * A sheet is made from a folder of a pack's small files by tools/glue.py, which
 * writes the picture to public/sheets/ and its index to content/sheets/. Then
 * it gets a line here:
 *
 *   import icons from "./sheets/icons.json";
 *   export const SHEETS: readonly SheetDef[] = [icons];
 *
 * What the names have to be is in the README. Anything without a picture is
 * drawn by code (gfx/standIns/).
 */

/** One picture on a sheet: its corner and the size of ONE frame. An animation
 *  has its frames side by side, and one row per direction or variant. */
export interface Piece {
  x: number;
  y: number;
  w: number;
  h: number;
  frames?: number;
  rows?: number;
}

export interface SheetDef {
  /** public/sheets/<file>.png */
  file: string;
  pieces: Readonly<Record<string, Piece>>;
}

export const SHEETS: readonly SheetDef[] = [];
