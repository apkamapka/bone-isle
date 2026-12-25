/**
 * The furnace: spare gear goes in, metal comes out.
 *
 *   1. HOW MUCH a piece yields is fixed by its tier and its slot.
 *   2. WHAT it yields depends on the forge: a tier-I one only gets iron, a
 *      better one gets steel out of the same piece.
 *   3. Only what has a `smelt` line in content/items.ts goes in the fire.
 *      Leather, bone and scale are not metal.
 */
import { countAcross, removeAcross, ITEMS } from "../items.ts";
import type { ItemKind, Bag } from "../items.ts";

/** Which line a piece comes from. The human line is the metal line: its gear
 *  is forged, so it gives up steel readily. Beast gear is crude work and
 *  yields mostly iron even in a good furnace. */
export type SmeltLine = "human" | "beast";

/** Forge tier. 1 = iron only, 2 = iron + steel, 3 = also makes gems. */
export type ForgeTier = 1 | 2 | 3;

export interface SmeltYield {
  iron: number;
  steel: number;
}

/** Units of metal a tier yields on a body piece, shield or weapon. Tier 7
 *  stays at 3, because three units is the ceiling on any one piece. */
const TIER_UNITS: readonly number[] = [0, 0, 1, 2, 3, 3, 3, 3];

/** Slots that give less than the full tier value. A helmet is not a
 *  breastplate and boots are barely a handful of rivets. */
function slotUnits(tierUnits: number, slot: string | undefined): number {
  if (slot === "boots") return 1;
  if (slot === "head" || slot === "legs") return Math.max(1, tierUnits - 1);
  return tierUnits;
}

/** How much steel of the total comes out, at forge tier 2+. */
function steelShare(tier: number, line: SmeltLine, units: number): number {
  if (line === "human") {
    if (tier <= 2) return 0;
    if (tier === 3) return Math.ceil(units / 2);
    if (tier === 4) return Math.ceil((units * 2) / 3);
    return units;
  }
  if (tier <= 3) return 0;
  if (tier === 4) return Math.floor(units / 3);
  return Math.floor(units / 2);
}

/** Coal burned per item put in the furnace, whatever comes out of it. */
export const COAL_PER_SMELT = 1;

/** What one `kind` yields in a forge of `forgeTier`. Returns zeroes for anything that does not
 *  smelt, which is also how callers should test smeltability — see `canSmelt`. */
export function smeltYield(kind: ItemKind, forgeTier: ForgeTier, slot?: string): SmeltYield {
  const entry = ITEMS[kind].smelt;
  if (!entry) return { iron: 0, steel: 0 };
  const [tier, line] = entry;
  const units = slotUnits(TIER_UNITS[tier], slot);
  if (units <= 0) return { iron: 0, steel: 0 };
  // A tier-I furnace cannot separate steel at all: everything comes out iron.
  if (forgeTier < 2) return { iron: units, steel: 0 };
  const steel = steelShare(tier, line, units);
  return { iron: units - steel, steel };
}

export function canSmelt(kind: ItemKind): boolean {
  return ITEMS[kind].smelt !== undefined;
}

/* ------------------------------------------------------------------ *
 *  Essential Gems                                                     *
 * ------------------------------------------------------------------ */

/** The parts of creatures the forge cuts gems from. */
export const GEM_TROPHIES: readonly ItemKind[] =
  (Object.keys(ITEMS) as ItemKind[]).filter((k) => ITEMS[k].trophy);

/** Distinct trophy KINDS needed for one gem, and the coal to fire it. */
export const GEM_TROPHY_KINDS = 3;
export const GEM_COAL = 3;

/* ------------------------------------------------------------------ *
 *  Transactions                                                       *
 * ------------------------------------------------------------------ */


/** Why a smelt cannot happen, or null when it can. */
export function smeltBlocker(
  bags: readonly Bag[], kind: ItemKind, forgeTier: ForgeTier,
): "not-smeltable" | "none-held" | "no-coal" | null {
  if (!canSmelt(kind)) return "not-smeltable";
  if (countAcross(bags, kind) < 1) return "none-held";
  if (countAcross(bags, "coal") < COAL_PER_SMELT) return "no-coal";
  const y = smeltYield(kind, forgeTier, ITEMS[kind].slot);
  return y.iron + y.steel > 0 ? null : "not-smeltable";
}

/** Spend one piece and the coal, and report what came out. Consumes across every bag given —
 *  backpack and chests alike — and leaves the caller to put the metal somewhere. */
export function applySmelt(
  bags: readonly Bag[], kind: ItemKind, forgeTier: ForgeTier,
): SmeltYield | null {
  if (smeltBlocker(bags, kind, forgeTier) !== null) return null;
  const y = smeltYield(kind, forgeTier, ITEMS[kind].slot);
  removeAcross(bags, kind, 1);
  removeAcross(bags, "coal", COAL_PER_SMELT);
  return y;
}

/** Trophy kinds that would be spent on the next gem, or null if none can be. */
export function gemPick(bags: readonly Bag[]): ItemKind[] | null {
  if (countAcross(bags, "coal") < GEM_COAL) return null;
  const held = GEM_TROPHIES
    .map((t) => ({ t, n: countAcross(bags, t) }))
    .filter((h) => h.n > 0)
    .sort((a, b) => ITEMS[a.t].value - ITEMS[b.t].value || b.n - a.n);
  if (held.length < GEM_TROPHY_KINDS) return null;
  return held.slice(0, GEM_TROPHY_KINDS).map((h) => h.t);
}

/** Spend the trophies and coal for one gem. Returns what was consumed. */
export function applyGem(bags: readonly Bag[]): ItemKind[] | null {
  const picked = gemPick(bags);
  if (!picked) return null;
  for (const t of picked) removeAcross(bags, t, 1);
  removeAcross(bags, "coal", GEM_COAL);
  return picked;
}
