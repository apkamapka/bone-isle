/**
 * What Task Points buy. The stock and the ranks are content (content/tasks.ts).
 *
 * A rank is read off every point a character has EVER been paid and opens a
 * part of the shelf; the price comes out of the points in hand. So buying never
 * costs a rank. Nothing sold here has a price anywhere else.
 */
import { ITEMS, addItem } from "../items.ts";
import { RANKS, SHELF, type Rank, type ShelfEntry } from "../content/tasks.ts";
import { canCarry, type Player } from "../entities/player.ts";
import { pointsEarned, extraSlots, grantExtraSlot } from "./tasks.ts";
import { OUTFITS, ownsOutfit, grantOutfit } from "./outfit.ts";

export { RANKS, SHELF };
export type { Rank, ShelfEntry };

/** Index into RANKS of the rank this many lifetime points reach; -1 below the first. */
export function rankIndex(earned: number = pointsEarned()): number {
  let r = -1;
  RANKS.forEach((k, i) => { if (earned >= k.at) r = i; });
  return r;
}

/** The rank after the one held, or null at the top. */
export function nextRank(earned: number = pointsEarned()): Rank | null {
  return RANKS[rankIndex(earned) + 1] ?? null;
}

export function shelfEntry(id: string): ShelfEntry | undefined {
  return SHELF.find((e) => e.id === id);
}

/** What the row is called. */
export function shelfLabel(e: ShelfEntry): string {
  const g = e.good;
  if (g.type === "item") return ITEMS[g.item].name;
  if (g.type === "outfit") return `${OUTFITS[g.outfit]?.name ?? g.outfit} outfit`;
  return "Fourth task slot";
}

/** One short line under the name: what it does. */
export function shelfNote(e: ShelfEntry): string {
  const g = e.good;
  if (g.type === "outfit") return "a look for the Wardrobe, dyed like any other";
  if (g.type === "slot") return "hold four errands at once, for good";
  const d = ITEMS[g.item];
  if (d.blessing) return "your next death costs half the experience";
  const s = d.gear ?? {};
  const parts: string[] = [];
  if (s.atk) parts.push(`+${s.atk} attack`);
  if (s.defBonus) parts.push(`+${s.defBonus} guard`);
  if (s.maxhp) parts.push(`+${s.maxhp} HP`);
  if (s.speed) parts.push(`+${s.speed} speed`);
  if (s.dist) parts.push(`+${s.dist} Distance`);
  return `${d.slot === "ring" ? "ring" : "amulet"} · ${parts.join(" · ")}`;
}

export type ShelfRefusal = "rank" | "points" | "owned" | "heavy";

/** Whether this character could buy it right now, and if not, the first reason why. */
export function shelfState(p: Player, e: ShelfEntry): "ok" | ShelfRefusal {
  const g = e.good;
  if (g.type === "outfit" && ownsOutfit(g.outfit)) return "owned";
  if (g.type === "slot" && extraSlots() > 0) return "owned";
  if (rankIndex() < e.rank) return "rank";
  if (p.taskPoints < e.price) return "points";
  if (g.type === "item" && !canCarry(p, g.item, 1)) return "heavy";
  return "ok";
}

export type ShelfResult =
  | { ok: true; entry: ShelfEntry }
  | { ok: false; why: ShelfRefusal | "full" | "unknown" };

/** Buy one. The points go only once the good has landed: an item that finds no cell in the pack is
 *  refused and nothing is charged, the order the shops keep. */
export function buyShelf(p: Player, id: string): ShelfResult {
  const e = shelfEntry(id);
  if (!e) return { ok: false, why: "unknown" };
  const st = shelfState(p, e);
  if (st !== "ok") return { ok: false, why: st };
  const g = e.good;
  if (g.type === "item") {
    if (addItem(p.bag, g.item, 1) > 0) return { ok: false, why: "full" };
  } else if (g.type === "outfit") {
    grantOutfit(g.outfit);
  } else {
    grantExtraSlot();
  }
  p.taskPoints -= e.price;
  return { ok: true, entry: e };
}
