/** Buildings: what stands on the ship and in the town, what it costs, and putting it down. */
import { TILE } from "../config.ts";
import { sound, floatSelf } from "./fxEvents.ts";
import { dist } from "../util.ts";
import { nextEntityId } from "../world/entities.ts";
import { ITEMS, countAcross, removeAcross, emptyStash } from "../items.ts";
import { unstick } from "../world/collision.ts";
import { Tile } from "../world/types.ts";
import type { ItemKind, Bag } from "../items.ts";
import type { Player } from "../entities/player.ts";
import type { World, Structure } from "../world/types.ts";

/** Which bag items a structure costs. */
export type Cost = Partial<Record<ItemKind, number>>;

/** Structure tier. Everything starts at I and is upgraded in place. */
export type Tier = 1 | 2 | 3;

export interface TierDef {
  /** Full cost of reaching this tier — NOT the difference from the one below.
   *  Upgrading is meant to be a second building project, not a discount.
   *  Absent on a workshop: nobody builds those. */
  cost?: Cost;
  /** What this tier adds. */
  desc: string;
}

export interface StructDef {
  /** The building's name. Its picture is found by its key (`build-<key>`). */
  name: string;
  /** Solid structures block movement. */
  solid: boolean;
  /** Occupies a single tile instead of the full 2×2 pad. */
  single?: boolean;
  /** How many rows of the pad, counted from the FRONT (the bottom edge, where the artwork rests),
   *  actually block movement. Omitted means all of them. */
  solidRows?: number;
  /** How high it stands, in px, when that is more than its square: a click on its upper half counts. */
  tall?: number;
  /** May the player own more than one of these? */
  multi?: boolean;
  /** Tier I first. A one-entry list means the structure has no upgrades. */
  tiers: readonly TierDef[];
}

/** A workshop of the town. Everybody shares it, and how good it is depends on
 *  who asks: on how many islands they have discovered (systems/sea.ts). */
export type Workshop = "forge" | "tower";
export type StructKey = Workshop | "depot" | "dummy" | "range" | "chest";

/** Everything that can stand somewhere. */
export const STRUCTS: Record<StructKey, StructDef> = {
  forge: {
    name: "Forge", solid: true,
    tiers: [
      { desc: "Smelts looted gear into iron and makes arrows" },
      { desc: "The same gear now yields steel" },
      { desc: "Cuts Essential Gems from trophies" },
    ],
  },
  tower: {
    name: "Alchemy Tower", solid: true,
    tiers: [
      { desc: "Sells tier I crystals" },
      { desc: "Sells tier II crystals" },
      { desc: "Sells tier III crystals" },
    ],
  },
  depot: {
    name: "Depot", solid: true, single: true,
    tiers: [{ desc: "Holds all you own, however much it is" }],
  },
  // A ship comes with one dummy and one target. Where they stand is up to the player.
  dummy: {
    name: "Training Dummy", solid: true, single: true, tall: 56,
    tiers: [
      { cost: {}, desc: "Trains Sword Fighting at half rate" },
      { cost: { wood: 50, stone: 30, bones: 20 }, desc: "Also trains Shielding" },
      { cost: { wood: 100, stone: 80, bones: 50, steel: 5 }, desc: "Faster on both" },
    ],
  },
  range: {
    name: "Archery Range", solid: true, single: true, tall: 52,
    tiers: [{ cost: {}, desc: "Shoot it to train Distance Fighting" }],
  },
  chest: {
    // Waist-high furniture, not a building: only the row it rests on blocks,
    // so the player can stand behind it the way they stand behind a tree.
    name: "Storage Chest", solid: true, solidRows: 1, multi: true,
    tiers: [
      { cost: { wood: 10, stone: 5 }, desc: "10 slots" },
      { cost: { wood: 60, stone: 60, bones: 40 }, desc: "50 slots" },
      { cost: { wood: 80, stone: 80, bones: 80 }, desc: "100 slots" },
    ],
  },
};

/** The build menu: what a player may put on their ship. */
export const STRUCT_KEYS: readonly StructKey[] = ["dummy", "range", "chest"];

/** Slots a Storage Chest holds at each tier. */
export const CHEST_SLOTS: readonly number[] = [10, 50, 100];

/** How many stand in a row of the depot's window. */
export const DEPOT_COLS = 10;
/** Rows an empty depot shows. */
const DEPOT_ROWS = 5;
/** Where even the depot ends. Nobody gets there by playing, but a character's save
 *  has to stay under a megabyte (supabase/001-characters.sql), and one that grew past
 *  it would no longer be kept. */
export const DEPOT_MAX = 10000;

/** Make the depot as long as it has to be: the rows in use and at least one empty
 *  one. Whoever reaches into it goes through here, so it never gets full. */
export function depotRoom(inv: Bag): Bag {
  let used = inv.length;
  while (used > 0 && inv[used - 1] === null) used--;
  const want = Math.min(DEPOT_MAX, Math.max(DEPOT_ROWS, Math.ceil(used / DEPOT_COLS) + 1) * DEPOT_COLS);
  if (inv.length > want) inv.length = Math.max(want, used);
  while (inv.length < want) inv.push(null);
  return inv;
}

/** Training rates by dummy tier, as a fraction of real combat. */
export const DUMMY_TIER_RATE: readonly number[] = [0.5, 0.5, 0.6];
export const DUMMY_TIER_SHIELD: readonly number[] = [0, 0.25, 0.5];

/** A structure's tier, defaulting old saves (and world-placed props) to I. */
export function tierOf(s: Structure): Tier {
  const t = s.tier ?? 1;
  return (t < 1 ? 1 : t > 3 ? 3 : t) as Tier;
}

export function maxTier(key: string): number {
  return STRUCTS[key as StructKey]?.tiers.length ?? 1;
}

/** Cost of the NEXT tier above `tier`, or null when already at the top. */
export function upgradeCost(key: string, tier: number): Cost | null {
  const def = STRUCTS[key as StructKey];
  return def?.tiers[tier]?.cost ?? null;
}

/** How many of `key` already stand on the ship. */
export function countOwned(home: World, key: string): number {
  let n = 0;
  for (const s of home.structures) if (s.key === key) n++;
  return n;
}

/** What each extra copy multiplies the tier-I price by. */
const EXTRA_COST_STEP = 2;

/** Cost of building this structure fresh, always at tier I. */
export function buildCost(key: string, owned = 0): Cost {
  const base = STRUCTS[key as StructKey]?.tiers[0].cost ?? {};
  if (!STRUCTS[key as StructKey]?.multi || owned <= 0) return base;
  const mult = EXTRA_COST_STEP ** owned;
  const out: Cost = {};
  for (const [k, v] of Object.entries(base) as [keyof Cost, number][]) out[k] = v * mult;
  return out;
}

/** Costs draw from the backpack plus EVERY Storage Chest. */
export function canAfford(bag: Bag, cost: Cost, stash?: readonly Bag[]): boolean {
  const bags = stash ? [bag, ...stash] : [bag];
  return (Object.entries(cost) as [ItemKind, number][]).every(([k, v]) => countAcross(bags, k) >= v);
}
export function payCost(bag: Bag, cost: Cost, stash?: readonly Bag[]): void {
  const bags = stash ? [bag, ...stash] : [bag];
  for (const [k, v] of Object.entries(cost) as [ItemKind, number][]) removeAcross(bags, k, v);
}
export function costText(cost: Cost): string {
  return (Object.entries(cost) as [ItemKind, number][]).map(([k, v]) => `${v} ${ITEMS[k].name.toLowerCase()}`).join(" + ");
}

/** How many rows of a structure's pad block movement, counted from the front. */
export function solidRows(key: string): number {
  const n = footprint(key);
  const def = STRUCTS[key as StructKey];
  if (!def?.solid) return 0;
  return Math.min(Math.max(1, def.solidRows ?? n), n);
}

/** Footprint side length in tiles: 1 for `single` structures, else 2. */
export function footprint(key: string): number {
  if (key === "treasure") return 1; // world-placed chest, not a buildable
  return STRUCTS[key as StructKey]?.single ? 1 : 2;
}

/** Visual anchor of a placed structure: centre + sprite-base Y (world px). */
export function structCenter(s: Structure): { x: number; y: number; baseY: number } {
  const n = footprint(s.key);
  return {
    x: s.tx * TILE + (n * TILE) / 2,
    y: s.ty * TILE + (n * TILE) / 2,
    baseY: s.ty * TILE + n * TILE,
  };
}

/** How many squares tile (tx,ty) is from the NEAREST tile this structure occupies. Standing on the
 *  structure itself reads 0, an adjacent tile 1. */
export function structGap(s: Structure, tx: number, ty: number): number {
  const n = footprint(s.key);
  const dx = Math.max(s.tx - tx, 0, tx - (s.tx + n - 1));
  const dy = Math.max(s.ty - ty, 0, ty - (s.ty + n - 1));
  return Math.max(dx, dy);
}

/** Ground that takes a building. */
const BUILD_ON: ReadonlySet<Tile> = new Set<Tile>([Tile.Grass, Tile.Deck]);

/**
 * Can `key` stand with its top-left tile here? Every square of it must be clear
 * ground that takes a building, away from portals and from other structures.
 */
export function canPlaceAt(home: World, key: StructKey, tx: number, ty: number): boolean {
  const n = footprint(key);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = tx + i;
      const y = ty + j;
      if (x < 1 || y < 1 || x >= home.w - 1 || y >= home.h - 1) return false;
      if (!BUILD_ON.has(home.tile[y][x]) || home.solid[y][x]) return false;
    }
  }
  const cx = (tx + n / 2) * TILE;
  const cy = (ty + n / 2) * TILE;
  for (const pt of home.portals) {
    if (dist(pt.x, pt.y, cx, cy) < 44 + n * 16) return false;
  }
  for (const s of home.structures) {
    const m = footprint(s.key);
    if (tx < s.tx + m && s.tx < tx + n && ty < s.ty + m && s.ty < ty + n) return false;
  }
  return true;
}

/** Apply a structure's footprint to the solidity grid. */
function markSolid(home: World, key: string, tx: number, ty: number, on = true): void {
  const def = STRUCTS[key as StructKey];
  if (!def?.solid) return;
  const n = footprint(key);
  const rows = solidRows(key);
  for (let j = n - rows; j < n; j++) for (let i = 0; i < n; i++) home.solid[ty + j][tx + i] = on;
}

/** Has the player put this down on their ship, so that they may move it? */
export function isMovable(home: World, s: Structure): boolean {
  return STRUCT_KEYS.includes(s.key as StructKey) && home.structures.includes(s);
}

/** Could `s` stand with its top-left tile here? Its own squares do not count
 *  against it. */
export function canMoveTo(home: World, s: Structure, tx: number, ty: number): boolean {
  if (!isMovable(home, s)) return false;
  const i = home.structures.indexOf(s);
  markSolid(home, s.key, s.tx, s.ty, false);
  home.structures.splice(i, 1);
  const ok = canPlaceAt(home, s.key as StructKey, tx, ty);
  home.structures.splice(i, 0, s);
  markSolid(home, s.key, s.tx, s.ty);
  return ok;
}

/** Carry a structure to another place, footprint centred on world pixel (wx,wy),
 *  with everything in it. It costs nothing. */
export function tryMove(home: World, p: Player, s: Structure, wx: number, wy: number): boolean {
  const n = footprint(s.key);
  const tx = Math.round(wx / TILE - n / 2);
  const ty = Math.round(wy / TILE - n / 2);
  if (!canMoveTo(home, s, tx, ty)) return false;
  markSolid(home, s.key, s.tx, s.ty, false);
  s.tx = tx;
  s.ty = ty;
  markSolid(home, s.key, tx, ty);
  unstick(home, p);
  sound("build", { world: home, x: (tx + n / 2) * TILE, y: (ty + n / 2) * TILE });
  return true;
}

/**
 * Try to place `key` with its footprint centred on world pixel (wx,wy),
 * anywhere at home the ground allows. Always builds at tier I.
 */
export function tryPlace(home: World, p: Player, key: StructKey, wx: number, wy: number, stash?: readonly Bag[]): boolean {
  const def = STRUCTS[key];
  const n = def.single ? 1 : 2;
  const tx = Math.round(wx / TILE - n / 2);
  const ty = Math.round(wy / TILE - n / 2);
  const cost = buildCost(key, countOwned(home, key));
  if (!canPlaceAt(home, key, tx, ty)) return false;
  if (!canAfford(p.bag, cost, stash)) return false;

  payCost(p.bag, cost, stash);
  // a fresh Storage Chest is born with its own tier-I inventory
  home.structures.push({ id: nextEntityId(), key, tx, ty, tier: 1, anim: Math.random() * 6, hurtT: 0, ...(key === "chest" ? { inv: emptyStash(CHEST_SLOTS[0]) } : {}) });
  markSolid(home, key, tx, ty);
  unstick(home, p); // if you built on the tile you were standing on, step out of it
  floatSelf(home, tx * TILE + TILE, ty * TILE, `${def.name} built!`, "#ffe27a");
  sound("build", { world: home, x: tx * TILE + TILE, y: ty * TILE + TILE });
  return true;
}

/** Raise one structure by a tier, paying the full cost of the new tier. */
export function tryUpgrade(home: World, p: Player, s: Structure, stash?: readonly Bag[]): boolean {
  const tier = tierOf(s);
  const cost = upgradeCost(s.key, tier);
  if (!cost) return false;
  if (!canAfford(p.bag, cost, stash)) return false;
  payCost(p.bag, cost, stash);
  s.tier = tier + 1;
  if (s.key === "chest" && s.inv) {
    const want = CHEST_SLOTS[s.tier - 1];
    while (s.inv.length < want) s.inv.push(null);
  }
  const def = STRUCTS[s.key as StructKey];
  floatSelf(home, s.tx * TILE + TILE, s.ty * TILE, `${def.name} ${"I".repeat(s.tier)}!`, "#ffe27a");
  sound("build", { world: home, x: s.tx * TILE + TILE, y: s.ty * TILE + TILE });
  return true;
}

/** Make every building on this map solid. */
export function applyStructureSolidity(home: World): void {
  for (const s of home.structures) {
    if (!STRUCTS[s.key as StructKey]) continue;
    markSolid(home, s.key, s.tx, s.ty);
  }
}

/** Take down what the map put up and stand these there instead (used on load). */
export function replaceStructures(home: World, list: readonly Structure[]): void {
  const isBuilding = (s: Structure): boolean => s.key in STRUCTS;
  for (const s of home.structures) if (isBuilding(s)) markSolid(home, s.key, s.tx, s.ty, false);
  home.structures = [...home.structures.filter((s) => !isBuilding(s)), ...list];
  applyStructureSolidity(home);
}
