/**
 * The sea: every piece of the map that leads to Xebeka, and what a voyage is
 * made of.
 *
 * The piece with the town lies in the middle of the chart. Every other one is
 * glued on beside it at `at`, counted in pieces from the town: [1, 0] is the one
 * to its right, [0, -1] the one above. How many there are is said nowhere in the
 * game, so a new island is one line here and one map.
 *
 * All the islands but the town are STAND-INS until their packs land. Their keys
 * are in the saves: after the game opens, names may change and keys may not.
 */
import type { ItemKind } from "./items.ts";
import type { MapSky, WorldKey } from "./maps.ts";
import type { MonsterKind } from "./monsters.ts";

/** The picture of an island on the chart: `isle-forest` on a glued sheet. */
export type IsleLook = "town" | "forest" | "dark" | "tropics" | "volcano" | "snow" | "graves" | "ruins" | "xebeka";

export interface PieceDef {
  /** The island on it. */
  name: string;
  at: readonly [number, number];
  look: IsleLook;
  /** The map a ship comes to. A piece without one shows only fog: the island it
   *  leads to is not in the game yet, and will be there one day by itself. */
  map?: WorldKey;
  /** A hidden island: its piece is torn into this many scraps, and a scrap is an
   *  item players may trade. A main island's piece is whole, found once by
   *  everybody for themselves, and is never an item. */
  scraps?: { item: ItemKind; of: number };
  /** Rough seas around it: the least hull that gets a ship there. */
  hull?: ShipLevel;
  /** Character levels it is meant for. */
  levels?: readonly [number, number];
  /** Experience for setting foot on it the first time. */
  exp?: number;
}

const TABLE = {
  town: { name: "Lantern Isle", at: [0, 0], look: "town", map: "town" },
  isle: { name: "Test Isle", at: [1, 0], look: "forest", map: "isle", levels: [1, 15], exp: 150 },
  dark: { name: "Dark Test Isle", at: [0, 1], look: "dark", map: "dark", levels: [15, 30], exp: 4000 },
  hidden: {
    name: "Hidden Test Isle", at: [-1, 0], look: "tropics", map: "hidden",
    scraps: { item: "hiddenScrap", of: 3 }, hull: 2, levels: [30, 50], exp: 25000,
  },
  mist: { name: "", at: [1, 1], look: "ruins" },
} satisfies Record<string, PieceDef>;

export type PieceKey = keyof typeof TABLE;
export const SEA: Readonly<Record<PieceKey, PieceDef>> = TABLE;
export const PIECE_KEYS = Object.keys(TABLE) as PieceKey[];
/** The piece everybody starts with, and where ships come home to. */
export const HOME_PIECE: PieceKey = "town";

/* ---------------------------------------------------------------- *
 *  The voyage
 * ---------------------------------------------------------------- */

/** Something afloat that can be hauled aboard with a boathook. */
export interface Flotsam {
  /** Its picture: `drift-crate` on a glued sheet. */
  look: "crate" | "barrel";
  /** How often it comes by, against the others. */
  odds: number;
  /** What is in it: from so many to so many. */
  items: readonly (readonly [ItemKind, number, number])[];
}

export const VOYAGE: {
  /** How long it takes with the first sails and a green sailor. */
  seconds: number;
  /** The sky out there. */
  sky: MapSky;
  flotsam: readonly Flotsam[];
  /** Things drift past this far apart, in seconds. */
  flotsamEvery: readonly [number, number];
  /** The chance that something climbs aboard on the way. */
  raid: number;
  /** The chance that Xebeka's shadow shows in the fog, once you hold a piece of
   *  the map besides the town's. */
  shadow: number;
} = {
  seconds: 60,
  sky: { weather: { rain: 0.2, storm: 0.15, fog: 0.25 } },
  flotsam: [
    { look: "crate", odds: 6, items: [["wood", 4, 12], ["iron", 0, 2]] },
    { look: "crate", odds: 5, items: [["meat", 1, 3], ["arrow", 5, 20]] },
    { look: "barrel", odds: 4, items: [["goldCoin", 5, 30], ["hpPotion", 0, 2]] },
    { look: "barrel", odds: 1, items: [["hiddenScrap", 1, 1]] },
  ],
  flotsamEvery: [9, 18],
  raid: 0.4,
  shadow: 0.4,
};

/** What climbs aboard on the way to an island, by the levels it is meant for,
 *  easiest first. Borrowed from the shore: the sea has no creatures of its own
 *  until pack 20. */
export const RAIDERS: readonly { from: number; kind: MonsterKind; n: readonly [number, number] }[] = [
  { from: 1, kind: "crab", n: [1, 2] },
  { from: 15, kind: "darkSnake", n: [2, 3] },
  { from: 30, kind: "darkBat", n: [3, 4] },
];

/* ---------------------------------------------------------------- *
 *  The ship
 * ---------------------------------------------------------------- */

export type ShipLevel = 1 | 2 | 3;
export type ShipPart = "sails" | "hold" | "hull";
export const SHIP_PARTS: readonly ShipPart[] = ["sails", "hold", "hull"];

export interface ShipPartDef {
  name: string;
  /** What each level does, in words; the first is what everybody starts with. */
  does: readonly [string, string, string];
  /** What it takes to get from the first level to the second, and to the third. */
  cost: readonly [Partial<Record<ItemKind, number>>, Partial<Record<ItemKind, number>>];
}

/** Metal comes from the smith, who melts down what you no longer wear. */
export const SHIP: Readonly<Record<ShipPart, ShipPartDef>> = {
  sails: {
    name: "Sails",
    does: ["Patched canvas", "Voyages 15% shorter", "Voyages 30% shorter"],
    cost: [{ wood: 40, iron: 10 }, { wood: 100, steel: 12 }],
  },
  hold: {
    name: "Hold",
    does: ["Room for a sack", "Carry 150 oz more", "Carry 300 oz more"],
    cost: [{ wood: 60, iron: 10 }, { wood: 120, steel: 12 }],
  },
  hull: {
    name: "Hull",
    does: ["Calm seas only", "Rides out rough seas", "Breaks through ice"],
    cost: [{ wood: 80, iron: 25 }, { wood: 160, iron: 60, steel: 25 }],
  },
};

/** Share of the time a voyage takes, by the sails' level. */
export const SAIL_TIME: readonly [number, number, number] = [1, 0.85, 0.7];
/** Extra ounces the character may carry, by the hold's level. */
export const HOLD_OZ: readonly [number, number, number] = [0, 150, 300];
