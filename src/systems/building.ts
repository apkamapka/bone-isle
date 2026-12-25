/** Building system: structure catalog, tiers, affordability, free-form placement. */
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
   *  Upgrading is meant to be a second building project, not a discount. */
  cost: Cost;
  /** What this tier adds, shown in the build panel. */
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
  /** May the player own more than one of these? */
  multi?: boolean;
  /** Tier I first. A one-entry list means the structure has no upgrades. */
  tiers: readonly TierDef[];
}

export type StructKey = "forge" | "tower" | "dummy" | "range" | "chest";

/** The catalog of what can be built. */
export const STRUCTS: Record<StructKey, StructDef> = {
  forge: {
    name: "Forge", solid: true,
    tiers: [
      { cost: { wood: 50, stone: 20 }, desc: "Smelt looted gear into iron · craft arrows" },
      { cost: { stone: 100, wood: 50, iron: 8 }, desc: "The same gear now yields steel" },
      { cost: { wood: 100, iron: 64, stone: 100, steel: 5 }, desc: "Cut Essential Gems from trophies" },
    ],
  },
  tower: {
    name: "Alchemy Tower", solid: true,
    tiers: [
      { cost: { wood: 50, stone: 30 }, desc: "Research tier I crystals" },
      { cost: { wood: 100, stone: 100, iron: 40, steel: 12 }, desc: "Unlocks tier II crystals" },
      { cost: { wood: 1000, stone: 1000, iron: 200, essentialGem: 50, steel: 125 }, desc: "Unlocks tier III crystals" },
    ],
  },
  dummy: {
    name: "Training Dummy", solid: true, single: true,
    tiers: [
      { cost: { wood: 20, stone: 15 }, desc: "Trains Sword Fighting at half rate" },
      { cost: { wood: 50, stone: 30, bones: 20 }, desc: "Also trains Shielding" },
      { cost: { wood: 100, stone: 80, bones: 50, steel: 5 }, desc: "Faster on both" },
    ],
  },
  range: {
    name: "Archery Range", solid: true, single: true,
    tiers: [{ cost: { wood: 20, stone: 10 }, desc: "Shoot it to train Distance Fighting" }],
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

export const STRUCT_KEYS: StructKey[] = ["forge", "tower", "dummy", "range", "chest"];

/** Slots a Storage Chest holds at each tier. */
export const CHEST_SLOTS: readonly number[] = [10, 50, 100];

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
  if (!def || tier >= def.tiers.length) return null;
  return def.tiers[tier].cost;
}

/** How many of `key` already stand at home. */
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

/** Highest tier of `key` standing at home, or 0 if there is none. */
export function bestTier(home: World, key: string): number {
  let best = 0;
  for (const s of home.structures) if (s.key === key) best = Math.max(best, tierOf(s));
  return best;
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
