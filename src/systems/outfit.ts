/**
 * The player's look: an outfit (which pictures they wear) and four dyes. The
 * outfits are content (content/outfits.ts); the pictures are painted by the
 * client when it sees the look change (gfx/actors.ts).
 */
import { active as activeState } from "./playerState.ts";
import { playerSex } from "./sex.ts";
import { DEFAULT_DYES, DEFAULT_OUTFIT, OUTFITS, type OutfitZone } from "../content/outfits.ts";
import type { LookKey } from "../content/looks.ts";

export { OUTFITS, DEFAULT_OUTFIT };
export type { OutfitZone };
export const OUTFIT_ZONES: readonly OutfitZone[] = ["hair", "primary", "secondary", "shoes"];

/** What the Wardrobe calls each dye row of the outfit being worn. */
export function zoneLabels(): Readonly<Record<OutfitZone, string>> {
  return (OUTFITS[state.current] ?? OUTFITS[DEFAULT_OUTFIT]).labels;
}

/** The pictures the player wears now. */
export function playerLook(): LookKey {
  return (OUTFITS[state.current] ?? OUTFITS[DEFAULT_OUTFIT]).look[playerSex()];
}

/** The player's dyes as colours. */
export function playerDyes(): Readonly<Record<OutfitZone, string>> {
  const c = (i: number): string => OUTFIT_COLORS[i] ?? OUTFIT_COLORS[0];
  return { hair: c(state.hair), primary: c(state.primary), secondary: c(state.secondary), shoes: c(state.shoes) };
}

/**
 * The dye rack: Tibia's 133-colour outfit palette, from the formula in
 * OTClient. 19 hues across and 7 rows of saturation and value, with the first
 * column a grayscale ramp from white to near-black.
 */
export const HUE_STEPS = 19;
export const SAT_ROWS = 7;

/** [saturation, value] for each of the seven rows. */
const SI_ROWS: ReadonlyArray<readonly [number, number]> = [
  [0.25, 1.0], [0.25, 0.75], [0.5, 0.75], [0.667, 0.75],
  [1.0, 1.0], [1.0, 0.75], [1.0, 0.5],
];

function dyeAt(i: number): string {
  const idx = i >= HUE_STEPS * SAT_ROWS ? 0 : i;
  let hue = 0, sat = 0, val = 0;
  if (idx % HUE_STEPS !== 0) {
    hue = (idx % HUE_STEPS) / 18;
    [sat, val] = SI_ROWS[Math.floor(idx / HUE_STEPS)];
  } else {
    val = 1 - idx / HUE_STEPS / SAT_ROWS; // the grayscale column
  }
  let r = 0, g = 0, b = 0;
  if (val === 0) { r = g = b = 0; }
  else if (sat === 0) { r = g = b = val; }
  else {
    const lo = val * (1 - sat);
    const f = hue * 6;
    if (f < 1) { r = val; b = lo; g = lo + (val - lo) * f; }
    else if (f < 2) { g = val; b = lo; r = g - (val - lo) * (f - 1); }
    else if (f < 3) { g = val; r = lo; b = r + (val - r) * (f - 2); }
    else if (f < 4) { b = val; r = lo; g = b - (val - r) * (f - 3); }
    else if (f < 5) { b = val; g = lo; r = g + (val - g) * (f - 4); }
    else { r = val; g = lo; b = r - (r - g) * (f - 5); }
  }
  const c = (v: number) => Math.floor(v * 255);
  return `#${((c(r) << 16) | (c(g) << 8) | c(b)).toString(16).padStart(6, "0")}`;
}

export const OUTFIT_COLORS: readonly string[] =
  Array.from({ length: HUE_STEPS * SAT_ROWS }, (_, i) => dyeAt(i));

/** What is saved. */
export interface OutfitSave {
  hair: number;
  primary: number;
  secondary: number;
  shoes: number;
  current: string;
  owned: string[];
}

/** This character's wardrobe, on PlayerState. */
const state: OutfitSave = Object.freeze({
  get hair() { return activeState().outfit.hair; },
  set hair(v: number) { activeState().outfit.hair = v; },
  get primary() { return activeState().outfit.primary; },
  set primary(v: number) { activeState().outfit.primary = v; },
  get secondary() { return activeState().outfit.secondary; },
  set secondary(v: number) { activeState().outfit.secondary = v; },
  get shoes() { return activeState().outfit.shoes; },
  set shoes(v: number) { activeState().outfit.shoes = v; },
  get current() { return activeState().outfit.current; },
  set current(v: string) { activeState().outfit.current = v; },
  get owned() { return activeState().outfit.owned; },
  set owned(v: string[]) { activeState().outfit.owned = v; },
}) as OutfitSave;

function defaults(): OutfitSave {
  return { ...DEFAULT_DYES, current: DEFAULT_OUTFIT, owned: [DEFAULT_OUTFIT] };
}

/** Read-only view for the Wardrobe panel. */
export function outfitState(): Readonly<OutfitSave> {
  return state;
}

/** Pick a dye for one zone (Wardrobe swatch click). */
export function setOutfitColor(zone: OutfitZone, idx: number): void {
  if (idx < 0 || idx >= OUTFIT_COLORS.length) return;
  state[zone] = idx;
}

/** Back to the first look: the colours only, owned outfits are never lost. */
export function resetOutfitColors(): void {
  Object.assign(state, DEFAULT_DYES);
}

/** New game: module state must not leak a previous character's wardrobe. */
export function resetOutfit(): void {
  Object.assign(state, defaults());
}

export function ownsOutfit(id: string): boolean {
  return state.owned.includes(id);
}

/** Add an outfit to the wardrobe. Owning is for good. */
export function grantOutfit(id: string): boolean {
  if (!(id in OUTFITS) || state.owned.includes(id)) return false;
  state.owned = [...state.owned, id];
  return true;
}

/** The outfits the Wardrobe lets this character switch between. */
export function wardrobeOutfits(): string[] {
  return Object.keys(OUTFITS).filter((o) => state.owned.includes(o));
}

/** Put on another owned outfit. The dyes stay: they are the character's, not
 *  the outfit's, as in Tibia. */
export function wearOutfit(id: string): boolean {
  if (!(id in OUTFITS) || !state.owned.includes(id) || state.current === id) return false;
  state.current = id;
  return true;
}

/** Snapshot for the save file. */
export function outfitSave(): OutfitSave {
  return { ...state, owned: [...state.owned] };
}

/** Restore from a save; anything missing or broken falls back to the default. */
export function loadOutfitSave(data: unknown): void {
  Object.assign(state, defaults());
  if (!data || typeof data !== "object") return;
  const d = data as Partial<OutfitSave>;
  for (const z of OUTFIT_ZONES) {
    const v = d[z];
    state[z] = typeof v === "number" && Number.isInteger(v) && v >= 0 && v < OUTFIT_COLORS.length
      ? v : DEFAULT_DYES[z];
  }
  if (Array.isArray(d.owned)) {
    const owned = d.owned.filter((o): o is string => typeof o === "string" && o in OUTFITS);
    if (!owned.includes(DEFAULT_OUTFIT)) owned.unshift(DEFAULT_OUTFIT);
    state.owned = owned;
  }
  state.current = typeof d.current === "string" && d.current in OUTFITS && state.owned.includes(d.current)
    ? d.current
    : DEFAULT_OUTFIT;
}
