/** What the quick weapon swap should do — decided without touching anything. */
import { ITEMS } from "../items.ts";
import type { Bag, ItemKind } from "../items.ts";

/** The best item in the tree matching `want`, by value. */
export function bestInTree(bag: Bag, want: (k: ItemKind) => boolean): ItemKind | null {
  let best: ItemKind | null = null;
  const walk = (b: Bag): void => {
    for (const s of b) {
      if (!s) continue;
      if (want(s.kind) && (!best || ITEMS[s.kind].value > ITEMS[best].value)) best = s.kind;
      if (s.items) walk(s.items);
    }
  };
  walk(bag);
  return best;
}

/** How many free slots the tree has, counting inside every pack. */
export function freeSlots(bag: Bag): number {
  let n = 0;
  const walk = (b: Bag): void => {
    for (const s of b) {
      if (!s) { n++; continue; }
      if (s.items) walk(s.items);
    }
  };
  walk(bag);
  return n;
}

export interface SwapPlan {
  /** The weapon to put on. */
  weapon: ItemKind;
  /** A shield to restore alongside it, when swapping back to melee. */
  shield: ItemKind | null;
  /** True when the new weapon is a bow, i.e. both hands are about to be used. */
  toBow: boolean;
}

export type SwapRefusal =
  /** Nothing of the wanted sort anywhere in the tree. */
  | { no: "weapon"; toBow: boolean }
  /** A bow needs both hands and the shield it displaces has nowhere to go. */
  | { no: "room" };

/** Decide the swap for a player holding `worn` and carrying `bag`. */
export function planSwap(
  bag: Bag, worn: ItemKind | null, wornShield: ItemKind | null,
): SwapPlan | SwapRefusal {
  const toBow = !(worn ? !!ITEMS[worn].bow : false);
  const weapon = bestInTree(bag, (k) => ITEMS[k].slot === "weapon" && !!ITEMS[k].bow === toBow);
  if (!weapon) return { no: "weapon", toBow };

  /* Going to a bow: the shield comes off and must land in the bag. */
  if (toBow && wornShield && freeSlots(bag) < 1) return { no: "room" };

  const shield = toBow || wornShield
    ? null
    : bestInTree(bag, (k) => ITEMS[k].slot === "shield");
  return { weapon, shield, toBow };
}

/** True when the plan is a refusal rather than a swap. */
export function refused(p: SwapPlan | SwapRefusal): p is SwapRefusal {
  return "no" in p;
}
