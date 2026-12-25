/** Action slots: the abstraction behind hotkeys 1–6 (desktop) and the on-screen action buttons
 *  (mobile). Each slot points at something the player can trigger — for now a crystal, later a
 *  weapon swap or a plain attack. */
import type { ItemKind } from "../items.ts";
import { ITEMS } from "../items.ts";
import { active as activeState, STATE_SLOTS_MIN, STATE_SLOTS_MAX } from "./playerState.ts";

export type SlotAction =
  | { type: "crystal"; item: ItemKind }
  | { type: "attack" }
  | { type: "swap" };

/** The hotbar grows and shrinks a ROW at a time. */
export const ACTION_SLOT_STEP = 6;
export const ACTION_SLOTS_MIN = STATE_SLOTS_MIN;
/** Four rows. Past this the deck is eating half the phone, and a hotbar you have to read rather
 *  than know by position has stopped being a hotbar. */
export const ACTION_SLOTS_MAX = STATE_SLOTS_MAX;

/** The array is always MAX long; `count` is how much of it is in play. */
export const ACTION_SLOTS = ACTION_SLOTS_MAX;

/* Both the bindings and the length live on PlayerState. */

/** How many slots the player currently has. */
export function actionSlotCount(): number {
  return activeState().actionSlotCount;
}

/** Set it directly (loading a save). Clamped and rounded to a whole row. */
export function setActionSlotCount(n: number): void {
  const rows = Math.round(n / ACTION_SLOT_STEP);
  activeState().actionSlotCount = Math.max(ACTION_SLOTS_MIN,
    Math.min(ACTION_SLOTS_MAX, rows * ACTION_SLOT_STEP));
}

/** Add a row. False when already at the ceiling, so the caller can say so. */
export function addActionSlots(): boolean {
  if (activeState().actionSlotCount >= ACTION_SLOTS_MAX) return false;
  activeState().actionSlotCount += ACTION_SLOT_STEP;
  return true;
}

/** Drop a row. False at the floor — there is always at least one. */
export function removeActionSlots(): boolean {
  if (activeState().actionSlotCount <= ACTION_SLOTS_MIN) return false;
  activeState().actionSlotCount -= ACTION_SLOT_STEP;
  return true;
}

/** The active character's bindings, as a live view. A new one starts with the two
 *  utility crystals in the first slots and the rest empty. */
export const actionSlots: (SlotAction | null)[] = new Proxy(
  [] as (SlotAction | null)[],
  {
    get: (_t, k, r) => Reflect.get(activeState().actionSlots, k, r),
    set: (_t, k, v) => Reflect.set(activeState().actionSlots, k, v),
    has: (_t, k) => Reflect.has(activeState().actionSlots, k),
    ownKeys: () => Reflect.ownKeys(activeState().actionSlots),
    getOwnPropertyDescriptor: (_t, k) =>
      Reflect.getOwnPropertyDescriptor(activeState().actionSlots, k),
  },
);

/** What slot `i` triggers — null past the end of the visible bar. */
export function slotAt(i: number): SlotAction | null {
  return i >= 0 && i < actionSlotCount() ? actionSlots[i] : null;
}

export function setSlot(i: number, a: SlotAction | null): void {
  if (i >= 0 && i < actionSlotCount()) actionSlots[i] = a;
}

/** Snapshot the current bindings for saving — the whole array, tail included. */
export function serializeSlots(): (SlotAction | null)[] {
  return actionSlots.map((s) => (s ? { ...s } : null));
}

/** Restore bindings from a save (validates crystal kinds against the registry). */
export function loadSlots(data: unknown): void {
  if (!Array.isArray(data)) return;
  for (let i = 0; i < ACTION_SLOTS; i++) {
    const s = data[i] as { type?: string; item?: string } | null | undefined;
    if (s && typeof s === "object" && typeof s.type === "string") {
      if (s.type === "crystal" && typeof s.item === "string" && s.item in ITEMS && ITEMS[s.item as ItemKind].crystal) {
        actionSlots[i] = { type: "crystal", item: s.item as ItemKind };
      } else if (s.type === "swap") {
        actionSlots[i] = { type: "swap" };
      } else if (s.type === "attack") {
        actionSlots[i] = { type: "attack" };
      } else {
        actionSlots[i] = null;
      }
    } else {
      actionSlots[i] = null;
    }
  }
}

/** Crystal kinds that can be bound to a slot (used by the mobile rebind picker). */
export const BINDABLE_CRYSTALS: readonly ItemKind[] =
  (Object.keys(ITEMS) as ItemKind[]).filter((k) => ITEMS[k].crystal);
