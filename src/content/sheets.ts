/**
 * Every glued sheet the game has: icons, effects, parts of windows.
 *
 * tools/sheets.py says which picture of which pack goes on them, and glues them:
 * the pictures to public/sheets/ and an index of each to content/sheets/. A new
 * one gets a line here.
 *
 * What the names have to be is in the README. Anything without a picture is
 * drawn by code (gfx/standIns/).
 */

import fx from "./sheets/fx.json";
import harbour from "./sheets/harbour.json";
import items from "./sheets/items.json";
import portraits from "./sheets/portraits.json";
import ui from "./sheets/ui.json";
import voyage from "./sheets/voyage.json";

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

export const SHEETS: readonly SheetDef[] = [harbour, voyage, ui, items, fx, portraits];
