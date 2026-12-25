/** Where everything is on a character's sheet. tools/pack_actors.py glues them
 *  in this very order. */
import { ANIMS, DIRS, SHEET_ORDER, type AnimName } from "../systems/anims.ts";
import type { LookDef } from "../content/looks.ts";

export interface SheetLayout {
  /** Side of one frame. */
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

export function sheetLayout(def: LookDef): SheetLayout {
  const size = def.frame ?? 64;
  const top: SheetLayout["top"] = {};
  let h = 0;
  let cols = 0;
  for (const anim of SHEET_ORDER) {
    if (!def.anims.includes(anim)) continue;
    top[anim] = h;
    h += size * (anim === "death" ? 1 : DIRS.length);
    cols = Math.max(cols, framesOf(def, anim));
  }
  return { size, top, w: cols * size, h };
}
