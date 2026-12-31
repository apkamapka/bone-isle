/**
 * The task board and what its points buy: an errand for every hunting ground of
 * the first island, by the level it is meant for. The shelf below it is still a
 * STAND-IN, but for the outfits: one reward of every sort it can hold.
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
  { id: "t_rats", title: "Rats in the Corn", desc: "Rat",
    goal: { kinds: ["rat"], need: 20 }, reward: { points: 1, gold: 80, exp: 150 }, reqLevel: 1 },
  { id: "t_slimes", title: "Something in the Drain", desc: "Slime",
    goal: { kinds: ["slime"], need: 20 }, reward: { points: 1, gold: 100, exp: 250 }, reqLevel: 2 },
  { id: "t_crabs", title: "Claws off the Beach", desc: "Crab",
    goal: { kinds: ["crab"], need: 25 }, reward: { points: 1, gold: 140, exp: 400 }, reqLevel: 3 },
  { id: "t_hornets", title: "Free the Orchard", desc: "Hornet",
    goal: { kinds: ["hornet"], need: 25 }, reward: { points: 1, gold: 180, exp: 550 }, reqLevel: 4 },
  { id: "t_marsh", title: "The Marsh Is Loud Again", desc: "Toad, Snake",
    goal: { kinds: ["toad", "snake"], need: 30 }, reward: { points: 2, gold: 260, exp: 1000 }, reqLevel: 5 },
  { id: "t_bats", title: "Out Go the Lamps", desc: "Bat",
    goal: { kinds: ["bat"], need: 30 }, reward: { points: 2, gold: 300, exp: 1000 }, reqLevel: 6 },
  { id: "t_boars", title: "Under the Oaks", desc: "Boar",
    goal: { kinds: ["boar"], need: 30 }, reward: { points: 2, gold: 380, exp: 1500 }, reqLevel: 7 },
  { id: "t_depths", title: "Under Water, Under Town", desc: "Drain Slime, Cesspit Toad, Drain Viper",
    goal: { kinds: ["darkSlime", "darkToad", "darkSnake"], need: 40 }, reward: { points: 3, gold: 500, exp: 2000 }, reqLevel: 7 },
  { id: "t_wolves", title: "The Pack in the North", desc: "Wolf",
    goal: { kinds: ["wolf"], need: 30 }, reward: { points: 2, gold: 450, exp: 1800 }, reqLevel: 8 },
  { id: "t_spiders", title: "Eight Legs Too Many", desc: "Spider",
    goal: { kinds: ["spider"], need: 35 }, reward: { points: 3, gold: 600, exp: 2800 }, reqLevel: 10 },
  { id: "t_court", title: "Thin Out the Court", desc: "Court Rat, Crypt Bat",
    goal: { kinds: ["darkRat", "darkBat"], need: 50 }, reward: { points: 4, gold: 900, exp: 4000 }, reqLevel: 11 },
  { id: "t_widows", title: "Black Widows", desc: "Black Widow",
    goal: { kinds: ["darkSpider"], need: 30 }, reward: { points: 4, gold: 1000, exp: 4000 }, reqLevel: 13 },
  { id: "t_king", title: "The King Is Dead", desc: "Rat King",
    goal: { kinds: ["ratKing"], need: 1 }, reward: { points: 5, gold: 800, exp: 3000 }, reqLevel: 14 },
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
  { id: "outfitArcher", good: { type: "outfit", outfit: "archer" }, rank: 0, price: 10 },
  { id: "outfitKnight", good: { type: "outfit", outfit: "knight" }, rank: 1, price: 12 },
  { id: "outfitMage", good: { type: "outfit", outfit: "mage" }, rank: 1, price: 12 },
  { id: "taskSlot", good: { type: "slot" }, rank: 2, price: 30 },
];
