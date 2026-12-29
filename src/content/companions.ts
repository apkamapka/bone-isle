/**
 * The companion: a dog, a cat or a bird. They differ in looks and in nothing
 * else. What they can do comes from the player's orders and from the diamonds
 * set in them, which are rewards of the islands.
 */
import type { LookKey } from "./looks.ts";

export type CompanionKind = "dog" | "cat" | "bird";

/** Every kind comes in three colours. */
export const COMPANIONS: Readonly<Record<CompanionKind, { name: string; looks: readonly [LookKey, LookKey, LookKey] }>> = {
  dog: { name: "Dog", looks: ["dog1", "dog2", "dog3"] },
  cat: { name: "Cat", looks: ["cat1", "cat2", "cat3"] },
  bird: { name: "Bird", looks: ["bird1", "bird2", "bird3"] },
};

/** What the owner tells it to do. It helps its owner alone. */
export type Order = "attack" | "guard" | "heal";
export const ORDERS: Readonly<Record<Order, { name: string; does: string }>> = {
  attack: { name: "Attack", does: "you hit 10% harder" },
  guard: { name: "Guard", does: "you are hurt 10% less" },
  heal: { name: "Heal", does: "licks your wounds" },
};

export type DiamondKey = "red" | "blue" | "green" | "yellow" | "violet" | "white" | "black";

/** Red, blue and green reach everybody in the party who is near; the same
 *  colour from two companions counts once. */
export const DIAMONDS: Readonly<Record<DiamondKey, { name: string; color: string; does: string }>> = {
  red: { name: "Red Diamond", color: "#e1483b", does: "Your party hits 6% harder" },
  blue: { name: "Blue Diamond", color: "#4f8fe8", does: "Your party is hurt 6% less" },
  green: { name: "Green Diamond", color: "#5fc05a", does: "Heals the wounded nearby" },
  yellow: { name: "Yellow Diamond", color: "#f0c83a", does: "You walk 8% faster" },
  violet: { name: "Violet Diamond", color: "#a86be0", does: "Draws one monster to itself" },
  white: { name: "White Diamond", color: "#eef4f8", does: "Lights the dark and finds secrets" },
  black: { name: "Black Diamond", color: "#4a4654", does: "Comes back twice as fast" },
};
export const DIAMOND_KEYS = Object.keys(DIAMONDS) as DiamondKey[];

/** Sockets a companion starts with, and the most it can have. */
export const SOCKETS_FIRST = 1;
export const SOCKETS_MAX = 3;
/** How long it is gone after it falls, in seconds of the real clock. */
export const BACK_AFTER_S = 2 * 3600;
