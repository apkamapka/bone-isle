/**
 * The task board and what its points buy. STAND-INS: one errand per kind of
 * creature on the test isle, and one reward of every sort the shelf can hold.
 */
import type { MonsterKind } from "./monsters.ts";
import type { ItemKind } from "./items.ts";

export interface TaskReward {
  /** Task Points: spent on the shelf, and counted for life towards a rank. */
  points: number;
  gold: number;
  exp: number;
}

export interface TaskDef {
  id: string;
  title: string;
  /** Whose kills count, as the board spells it out. */
  desc: string;
  goal: { kinds: readonly MonsterKind[]; need: number };
  reward: TaskReward;
  reqLevel: number;
}

export const TASKS: readonly TaskDef[] = [
  { id: "t_rats", title: "Rats on the Pier", desc: "Rat",
    goal: { kinds: ["rat"], need: 20 }, reward: { points: 1, gold: 150, exp: 600 }, reqLevel: 1 },
  { id: "t_beasts", title: "Fang and Web", desc: "Wolf, Spider",
    goal: { kinds: ["wolf", "spider"], need: 30 }, reward: { points: 2, gold: 400, exp: 2500 }, reqLevel: 8 },
  { id: "t_shamans", title: "Silence the Drums", desc: "Shaman",
    goal: { kinds: ["shaman"], need: 30 }, reward: { points: 3, gold: 800, exp: 5000 }, reqLevel: 20 },
  { id: "t_imps", title: "Put Out the Fire", desc: "Fire Imp",
    goal: { kinds: ["imp"], need: 50 }, reward: { points: 4, gold: 3000, exp: 20000 }, reqLevel: 35 },
];

export interface Rank {
  name: string;
  /** Lifetime Task Points it takes. */
  at: number;
}

export const RANKS: readonly Rank[] = [
  { name: "Huntsman", at: 10 },
  { name: "Ranger", at: 20 },
  { name: "Big Game Hunter", at: 40 },
  { name: "Trophy Hunter", at: 70 },
  { name: "Elite Hunter", at: 100 },
];

export type ShelfGood =
  | { type: "item"; item: ItemKind }
  | { type: "outfit"; outfit: string }
  | { type: "slot" };

export interface ShelfEntry {
  id: string;
  good: ShelfGood;
  /** Index into RANKS. */
  rank: number;
  price: number;
}

export const SHELF: readonly ShelfEntry[] = [
  { id: "blessingScroll", good: { type: "item", item: "blessingScroll" }, rank: 0, price: 6 },
  { id: "archerRing", good: { type: "item", item: "archerRing" }, rank: 1, price: 15 },
  { id: "outfitKnight", good: { type: "outfit", outfit: "knight" }, rank: 1, price: 12 },
  { id: "taskSlot", good: { type: "slot" }, rank: 2, price: 30 },
];
