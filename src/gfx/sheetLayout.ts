/** Where everything is on a character's sheet. tools/pack_actors.py glues them
 *  in this very order. */
import { ANIMS, DIRS, SHEET_ORDER, type AnimName } from "../systems/anims.ts";
import type { LookDef } from "../content/looks.ts";

export interface SheetLayout {
  /** Side of the usual frame; an animation may have a bigger one (frameOf). */
  size: number;
  /** Top of each animation's block of rows. */
  top: Partial<Record<AnimName, number>>;
  w: number;
  h: number;
}

/** How many frames this look's animation has. */
export function framesOf(def: LookDef, anim: AnimName): number {
  return def.frames?.[anim] ?? ANIMS[anim].frames;
}

/** Side of one frame of this animation. The figure stands in the same place in all
 *  of them: its feet are 32 px under the middle. */
export function frameOf(def: LookDef, anim: AnimName): number {
  return def.sizes?.[anim] ?? def.frame ?? 64;
}

/** No sheet is wider: some phones cannot take one. A longer strip goes on in the
 *  next line. */
const WIDEST = 2048;
const inLine = (def: LookDef, anim: AnimName): number =>
  Math.min(framesOf(def, anim), Math.floor(WIDEST / frameOf(def, anim)));
const linesOf = (def: LookDef, anim: AnimName): number => Math.ceil(framesOf(def, anim) / inLine(def, anim));

/** The corner of a frame, counted from the top of its animation's block. `row` is
 *  the direction. */
export function cellOf(def: LookDef, anim: AnimName, row: number, frame: number): { x: number; y: number } {
  const n = inLine(def, anim);
  const size = frameOf(def, anim);
  return { x: (frame % n) * size, y: (row * linesOf(def, anim) + Math.floor(frame / n)) * size };
}

export function sheetLayout(def: LookDef): SheetLayout {
  const top: SheetLayout["top"] = {};
  let h = 0;
  let w = 0;
  for (const anim of SHEET_ORDER) {
    if (!def.anims.includes(anim)) continue;
    const size = frameOf(def, anim);
    top[anim] = h;
    h += size * linesOf(def, anim) * (anim === "death" ? 1 : DIRS.length);
    w = Math.max(w, inLine(def, anim) * size);
  }
  return { size: def.frame ?? 64, top, w, h };
}
