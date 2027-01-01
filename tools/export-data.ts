/**
 * The game's tables, as JSON for the library on xebeka.com.
 *
 * The site copies no number by hand: this reads the very modules the game runs
 * on, `npm run build:site` runs it before the site is built, and the pages are
 * written from what it leaves in web/src/data/generated/.
 *
 * Exact drop chances ARE in the file. The site shows rarity words instead and
 * reads the file at build time only, so the numbers never reach a visitor.
 *
 * A creature is listed when it lives on a map, an item when something hands it
 * out. TEST items are never listed.
 */
import "../tests/dom.ts";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { LOOKS, type LookDef, type LookKey } from "../src/content/looks.ts";
import { MONSTER_DEFS, type MonsterKind } from "../src/content/monsters.ts";
import { NPC_DEFS, NPC_KEYS } from "../src/content/npcs.ts";
import { VOYAGE } from "../src/content/sea.ts";
import { SHEETS } from "../src/content/sheets.ts";
import { ITEMS, RECIPES, SETS, type ItemDef, type ItemKind, type SetKey } from "../src/items.ts";
import { OUTFITS } from "../src/content/outfits.ts";
import { OUTFIT_COLORS, zoneLabels } from "../src/systems/outfit.ts";
import { mobName, monsterResist } from "../src/entities/monsters.ts";
import { SHOPS } from "../src/entities/npcs.ts";
import { buildWorlds } from "../src/game.ts";
import { dashed } from "../src/gfx/icons.ts";
import { framesOf, sheetLayout } from "../src/gfx/sheetLayout.ts";
import { DIRS, WALK_CYCLE_PX } from "../src/systems/anims.ts";
import { TASKS, TP_LEVEL_GAP } from "../src/systems/tasks.ts";
import { SHELF, RANKS, shelfLabel, shelfNote } from "../src/systems/shelf.ts";
import { RESEARCH, OFFERS, towerTierFor } from "../src/systems/tower.ts";
import { COAL_PER_SMELT, GEM_COAL, GEM_TROPHIES, GEM_TROPHY_KINDS } from "../src/systems/smelt.ts";
import {
  CRYSTAL_LEVEL_SCALE, ELEMENTS, ELEMENT_LABEL, TIER_MULT, type Element, type Resistances,
} from "../src/systems/elements.ts";
import { FIELD_TICK_DMG } from "../src/systems/monsterSpells.ts";
import { CRYSTAL_SPECS, BURST_TILES, NOVA_TILES, WAVE_TILES } from "../src/systems/crystals.ts";
import { ownCooldown, groupCooldown } from "../src/systems/cooldowns.ts";
import {
  TILE, HEAL_CRYSTAL_BASE, HEAL_CRYSTAL_PER_LEVEL, HEAL_RUNE_BASE, HEAL_RUNE_PER_LEVEL,
  HASTE_RUNE_S, MIRE_RUNE_S, MIRE_RUNE_TILES, AEGIS_RUNE_S, AEGIS_LOCK_S, FURY_RUNE_S, FURY_DEBT_S, FURY_LOCK_S,
} from "../src/config.ts";

export type ItemCategory =
  | "weapon" | "distance weapon" | "shield" | "armor" | "jewellery"
  | "ammunition" | "crystal" | "potion" | "scroll" | "food" | "container" | "coin" | "material";

/** Materials by item, as the game spends them. */
export type Cost = Partial<Record<ItemKind, number>>;

/** One way to get an item. */
export type ItemSource =
  /** `chance` is exact (0..1). The site turns it into a label. */
  | { type: "drop"; creature: string; chance: number; n: readonly [number, number] }
  /** Stocked by a shop, at this price in gold. */
  | { type: "shop"; npc: string; price: number }
  /** The one-time chest of a place, `n` at a time. */
  | { type: "chest"; place: string; n: number }
  /** Lying about in these places, once for every character. */
  | { type: "found"; places: string[] }
  /** Bought at the Alchemy Tower: `batch` charges for `gold` plus `cost`. */
  | {
      type: "tower";
      towerTier: 1 | 2 | 3;
      gold: number;
      cost: Cost;
      batch: number;
      minLevel: number;
      /** The element the player has to be attuned to, for the elemental shelf. */
      element: Element | null;
      /** A one-time research that opens the shelf; null when it is open from the start. */
      research: { gold: number; cost: Cost } | null;
    }
  /** Smelted out of metal gear at the Forge, one batch of coal a piece. */
  | { type: "forge"; method: "smelt"; forgeTier: 1 | 2; coal: number }
  /** Made at the Forge's craft bench from materials, `batch` at a time. */
  | { type: "forge"; method: "craft"; forgeTier: 1; batch: number; cost: Cost }
  /** Cut at a tier-III Forge from coal and `kinds` different trophies. */
  | { type: "forge"; method: "gem"; forgeTier: 3; coal: number; kinds: number; trophies: readonly ItemKind[] }
  /** Chopped from trees, mined from rocks or broken off crystals. */
  | { type: "gather"; from: "tree" | "rock" | "crystal" }
  /** Hauled out of the water on a voyage. */
  | { type: "flotsam" }
  /** Changed for other coins by a townsperson. */
  | { type: "exchange"; npc: string }
  /** On the taskmaster's shelf: `points` Task Points, from the rank `rank`. */
  | { type: "shelf"; npc: string; points: number; rank: string };

/** What a crystal does. Damage and healing grow with the caster, so both are given
 *  at a few levels; damage is per creature caught, before its resistance. */
export interface ExportCrystalSpec {
  form: "shard" | "burst" | "nova" | "wave" | "knell" | "life" | "recall" | "haste" | "slowdown" | "protection" | "fury";
  element: Element | null;
  tier: 1 | 2 | 3 | null;
  damage: { level: number; dmg: readonly [number, number] }[];
  heal: { level: number; hp: number }[];
  /** How far it reaches, in tiles; null for the shapes anchored on the caster. */
  reachTiles: number | null;
  /** Tiles the shape covers. */
  footprint: number | null;
  /** Thrown at a square rather than at a creature. */
  aimed: boolean;
  /** Seconds before this crystal can be used again; null where nothing waits. */
  cooldownS: number | null;
  /** Seconds every other attack crystal waits after this one. */
  sharedS: number;
  /** How long the effect lasts, in seconds. */
  durationS: number | null;
  /** Seconds before the same effect can be had again, where that is longer than the cooldown. */
  lockS: number | null;
  /** Fury's price: seconds of burn after it ends. */
  afterS: number | null;
}

/** One picture on a sheet under /play/. */
export interface ExportIcon {
  file: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** The whole sheet, in px. */
  sheetW: number;
  sheetH: number;
}

export interface ExportItem extends Omit<ItemDef, "testLevel" | "testSkill"> {
  key: ItemKind;
  category: ItemCategory;
  /** Null until a pack brings one: the stand-ins are drawn by code. */
  icon: ExportIcon | null;
  /** What a crystal does, in the tower's own words. */
  desc: string | null;
  sources: ItemSource[];
  /** Shops that buy it, and what they pay. */
  sellTo: { npc: string; price: number }[];
  /** For a crystal: what it does. Null for everything else. */
  crystalSpec: ExportCrystalSpec | null;
}

/** Somebody's sheet under /play/, and where on it they face you. */
export interface ExportSheet {
  file: string;
  /** The whole sheet, in px. */
  w: number;
  h: number;
  /** Side of one frame. */
  frame: number;
  /** Top of the row where they stand, and of the one where they walk. */
  idleY: number;
  walkY: number;
  walkFrames: number;
  /** Seconds for one full stride, as the game walks it. */
  cycleS: number;
}

export interface ExportMonster {
  kind: string;
  name: string;
  hp: number;
  exp: number;
  /** Melee damage roll. */
  dmg: readonly [number, number];
  armor: number;
  speed: number;
  gold: readonly [number, number];
  /** `chance` is exact (0..1). The site turns it into a label. */
  loot: { item: ItemKind; chance: number; n: readonly [number, number] }[];
  /** The one element a creature IS, when it is one. */
  element: Element | null;
  /** Multipliers on incoming elemental damage; 1 = ordinary, absent = 1. */
  resist: Resistances;
  /** Distance attack, reach in tiles. */
  ranged: { tiles: number; dmg: readonly [number, number] } | null;
  /**
   * A field spell has no impact of its own: it sets the ground burning, and
   * `dmg` is what each tick of standing in it costs (`field` true).
   */
  spells: { name: string; element: Element; dmg: readonly [number, number]; field: boolean }[];
  respawnS: number | null;
  /** Null until a pack brings one. */
  sprite: ExportSheet | null;
}

export type NpcRole = "shop" | "talk" | "tasks" | "wardrobe" | "exchange";

export interface ExportNpc {
  key: string;
  name: string;
  title: string;
  role: NpcRole;
  places: { place: string; tx: number; ty: number }[];
  sprite: ExportSheet | null;
  shop: { greeting: string; entries: { item: ItemKind; buy: number; sell: number }[] } | null;
  /** The tailor's work: the outfit's dye zones and how many colours each takes. */
  wardrobe: { zones: string[]; colours: number; outfits: { name: string; shelf: boolean }[] } | null;
  /** The money changer's rate: gold coins for one platinum, and back. */
  exchange: { rate: number } | null;
}

export interface ExportTask {
  id: string;
  title: string;
  /** A kill of any of them counts. */
  creatures: string[];
  /**
   * Kills per hand-in. An errand repeats forever, and a hand-in takes only
   * `need` off the tally, so overkill carries into the next round (tasks.ts).
   */
  need: number;
  reqLevel: number;
  reward: { points: number; gold: number; exp: number };
}

export interface ExportWorld {
  key: string;
  name: string;
  safe: boolean;
  /** Size in tiles. */
  w: number;
  h: number;
  /** How many of each creature live there. */
  monsters: Record<string, number>;
}

/** A matched set: head, body, legs and boots worn together pay the bonus. */
export interface ExportSet {
  key: string;
  name: string;
  /** Armor for wearing it whole. */
  bonus: number;
  /** Speed for wearing it whole, where the set pays one. */
  speedBonus: number;
  /** Head to boots. */
  pieces: ItemKind[];
}

/** What Task Points buy. */
export interface ExportShelf {
  npc: string;
  /** Lifetime Task Points that reach each rank, lowest first. */
  ranks: { name: string; at: number }[];
  /** What the points buy, in shelf order. `item` is null for the outfit and the task slot. */
  entries: { id: string; name: string; note: string; item: ItemKind | null; rank: number; price: number }[];
  /** An errand more than this many levels below the character pays no points. */
  pointGap: number;
}

export interface GameData {
  elements: { id: Element; label: string }[];
  items: ExportItem[];
  monsters: ExportMonster[];
  npcs: ExportNpc[];
  worlds: ExportWorld[];
  tasks: ExportTask[];
  sets: ExportSet[];
  shelf: ExportShelf;
}

function categoryOf(d: ItemDef): ItemCategory {
  if (d.coin !== undefined) return "coin";
  if (d.pack) return "container";
  if (d.slot === "weapon") return d.bow ? "distance weapon" : "weapon";
  if (d.slot === "shield") return "shield";
  if (d.slot === "ring" || d.slot === "amulet") return "jewellery";
  if (d.slot) return "armor";
  if (d.ammo) return "ammunition";
  if (d.crystal) return "crystal";
  if (d.heal !== undefined) return "potion";
  if (d.blessing) return "scroll";
  if (d.food !== undefined) return "food";
  return "material";
}

const HERE = dirname(fileURLToPath(import.meta.url));
const PUBLIC = resolve(HERE, "../public");

/** Width and height from a PNG's header, or null when the file is not there. */
function pngSize(file: string): { w: number; h: number } | null {
  const path = resolve(PUBLIC, file);
  if (!existsSync(path)) return null;
  const b = readFileSync(path);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

function sheetOf(look: LookKey, speed: number): ExportSheet | null {
  const def: LookDef = LOOKS[look];
  const file = `actors/${def.file}.png`;
  const size = def.file ? pngSize(file) : null;
  if (!size) return null;
  const { size: frame, top } = sheetLayout(def);
  const down = DIRS.indexOf("down") * frame;
  const walks = top.walk !== undefined;
  return {
    file, ...size, frame,
    idleY: (top.idle ?? 0) + down,
    walkY: (top.walk ?? top.idle ?? 0) + down,
    walkFrames: framesOf(def, walks ? "walk" : "idle"),
    cycleS: Math.round(((def.stride ?? WALK_CYCLE_PX) / speed) * 100) / 100,
  };
}

function iconOf(kind: ItemKind): ExportIcon | null {
  const name = `item-${dashed(kind)}`;
  for (const s of SHEETS) {
    const p = s.pieces[name];
    const file = `sheets/${s.file}.png`;
    const size = p ? pngSize(file) : null;
    if (size) return { file, x: p.x, y: p.y, w: p.w, h: p.h, sheetW: size.w, sheetH: size.h };
  }
  return null;
}

/** Who does this job in town. */
const npcWith = (role: NpcRole): string => NPC_KEYS.find((k) => NPC_DEFS[k].role === role) ?? "";

/** Every way to get every item. */
function itemSources(): Map<ItemKind, ItemSource[]> {
  const out = new Map<ItemKind, ItemSource[]>();
  const add = (k: ItemKind, s: ItemSource): void => {
    const list = out.get(k);
    if (list) list.push(s);
    else out.set(k, [s]);
  };
  const worlds = Object.values(buildWorlds());

  for (const kind of new Set(worlds.flatMap((w) => w.mobPosts.map((p) => p.kind)))) {
    const d = MONSTER_DEFS[kind];
    for (const l of d.loot) add(l.kind, { type: "drop", creature: kind, chance: l.chance, n: l.n });
    if (d.gold[1] > 0) add("goldCoin", { type: "drop", creature: kind, chance: 1, n: d.gold });
  }
  for (const npc of NPC_KEYS) {
    for (const e of SHOPS[npc]?.entries ?? []) if (e.buy > 0) add(e.kind, { type: "shop", npc, price: e.buy });
  }
  for (const e of SHELF) {
    if (e.good.type === "item") {
      add(e.good.item, { type: "shelf", npc: npcWith("tasks"), points: e.price, rank: RANKS[e.rank].name });
    }
  }
  const lying = new Map<ItemKind, Set<string>>();
  for (const w of worlds) {
    for (const s of w.structures) {
      for (const p of s.prize ?? []) {
        // A piece of the sea map or a diamond is not a thing for the backpack.
        if (typeof p !== "string" && !("length" in p)) continue;
        const [item, n] = typeof p === "string" ? [p, 1] : p;
        if (s.loose) lying.set(item, (lying.get(item) ?? new Set()).add(w.key));
        else add(item, { type: "chest", place: w.key, n });
      }
    }
  }
  for (const [item, places] of lying) add(item, { type: "found", places: [...places] });
  for (const r of RESEARCH) {
    add(r.crystal, {
      type: "tower", towerTier: towerTierFor(r), gold: r.buyGold ?? 0, cost: { ...r.buyCost }, batch: r.buyN,
      minLevel: r.minLevel ?? 1, element: r.element ?? null,
      research: r.openFromStart ? null : { gold: r.researchGold ?? 0, cost: { ...r.researchCost } },
    });
  }
  for (const o of OFFERS) {
    add(o.crystal, {
      type: "tower", towerTier: (o.tier + 1) as 1 | 2 | 3, gold: o.gold, cost: { ...o.cost }, batch: o.buyN,
      minLevel: 1, element: o.element, research: null,
    });
  }
  add("iron", { type: "forge", method: "smelt", forgeTier: 1, coal: COAL_PER_SMELT });
  add("steel", { type: "forge", method: "smelt", forgeTier: 2, coal: COAL_PER_SMELT });
  add("essentialGem", { type: "forge", method: "gem", forgeTier: 3, coal: GEM_COAL, kinds: GEM_TROPHY_KINDS, trophies: [...GEM_TROPHIES] });
  for (const r of RECIPES) add(r.out, { type: "forge", method: "craft", forgeTier: 1, batch: r.outN ?? 1, cost: { ...r.cost } });
  for (const k of new Set(VOYAGE.flotsam.flatMap((f) => f.items.map(([kind]) => kind)))) add(k, { type: "flotsam" });
  add("wood", { type: "gather", from: "tree" });
  add("stone", { type: "gather", from: "rock" });
  add("quartz", { type: "gather", from: "crystal" });
  for (const coin of ["goldCoin", "platinumCoin"] as const) add(coin, { type: "exchange", npc: npcWith("exchange") });
  return out;
}

/** The levels a crystal's damage and healing are quoted at. */
export const CRYSTAL_LEVELS: readonly number[] = [1, 25, 50, 100];

const FORM_OF: Readonly<Record<string, ExportCrystalSpec["form"]>> = {
  shard: "shard", burst: "burst", nova: "nova", wave: "wave", rune: "knell",
};
const FOOTPRINT: Readonly<Record<string, number>> = {
  shard: 1, rune: 1, burst: BURST_TILES.length, nova: NOVA_TILES.length, wave: WAVE_TILES.length,
};

/** One crystal's spec, or null for an item that is not a crystal. */
export function crystalSpecOf(key: ItemKind): ExportCrystalSpec | null {
  if (!ITEMS[key].crystal) return null;
  const base = {
    damage: [], heal: [], reachTiles: null, footprint: null, aimed: false,
    cooldownS: ownCooldown(key), sharedS: groupCooldown(key), durationS: null, lockS: null, afterS: null,
  } satisfies Partial<ExportCrystalSpec>;
  const spec = CRYSTAL_SPECS[key];
  if (spec) {
    const mult = TIER_MULT[spec.tier];
    return {
      ...base,
      form: FORM_OF[spec.role],
      element: spec.element,
      tier: (spec.tier + 1) as 1 | 2 | 3,
      damage: CRYSTAL_LEVELS.map((level) => {
        const k = mult * (1 + level / CRYSTAL_LEVEL_SCALE);
        return { level, dmg: [Math.max(1, Math.round(spec.base[0] * k)), Math.max(1, Math.round(spec.base[1] * k))] as const };
      }),
      reachTiles: spec.range > 0 ? Math.round(spec.range / TILE) : null,
      footprint: FOOTPRINT[spec.role] ?? null,
      aimed: spec.role === "burst",
    };
  }
  const util = { ...base, element: null, tier: null };
  switch (key) {
    case "healCrystal":
      return { ...util, form: "life", heal: CRYSTAL_LEVELS.map((level) => ({ level, hp: HEAL_CRYSTAL_BASE + level * HEAL_CRYSTAL_PER_LEVEL })) };
    case "healRune":
      return { ...util, form: "life", heal: CRYSTAL_LEVELS.map((level) => ({ level, hp: HEAL_RUNE_BASE + level * HEAL_RUNE_PER_LEVEL })) };
    // Recall is a journey, not a cast: nothing waits after it.
    case "recallCrystal": return { ...util, form: "recall", cooldownS: null, sharedS: 0 };
    case "hasteRune": return { ...util, form: "haste", durationS: HASTE_RUNE_S };
    case "mireRune": return { ...util, form: "slowdown", durationS: MIRE_RUNE_S, reachTiles: MIRE_RUNE_TILES };
    case "aegisRune": return { ...util, form: "protection", durationS: AEGIS_RUNE_S, lockS: AEGIS_LOCK_S };
    case "furyRune": return { ...util, form: "fury", durationS: FURY_RUNE_S, lockS: FURY_LOCK_S, afterS: FURY_DEBT_S };
    default: return null;
  }
}

/** Descriptions the tower gives its crystals, by item. */
function towerDescs(): Map<ItemKind, string> {
  const out = new Map<ItemKind, string>();
  for (const r of RESEARCH) out.set(r.crystal, r.desc);
  for (const o of OFFERS) out.set(o.crystal, o.desc);
  return out;
}

export function collectGameData(): GameData {
  const built = Object.values(buildWorlds());
  const sources = itemSources();
  const descs = towerDescs();
  const items: ExportItem[] = (Object.keys(ITEMS) as ItemKind[]).flatMap((key) => {
    const { testLevel, testSkill, ...def } = ITEMS[key];
    const from = sources.get(key);
    if (!from || testLevel !== undefined || testSkill !== undefined) return [];
    return [{
      key, category: categoryOf(ITEMS[key]), ...def,
      icon: iconOf(key),
      desc: descs.get(key) ?? null,
      sources: from,
      sellTo: NPC_KEYS.flatMap((npc) => {
        const price = SHOPS[npc]?.entries.find((e) => e.kind === key)?.sell ?? 0;
        return price > 0 ? [{ npc, price }] : [];
      }),
      crystalSpec: crystalSpecOf(key),
    }];
  });
  const listed = new Set<ItemKind>(items.map((i) => i.key));

  const kinds = new Set(built.flatMap((w) => w.mobPosts.map((p) => p.kind)));
  const monsters: ExportMonster[] = [...kinds].map((kind) => {
    const d = MONSTER_DEFS[kind];
    return {
      kind, name: mobName(kind), hp: d.hp, exp: d.exp, dmg: d.dmg, armor: d.armor ?? 0, speed: d.speed, gold: d.gold,
      loot: d.loot.map((l) => ({ item: l.kind, chance: l.chance, n: l.n })),
      element: d.element ?? null,
      resist: { ...monsterResist(d) },
      ranged: d.ranged ? { tiles: Math.round(d.ranged.range / TILE), dmg: d.ranged.dmg } : null,
      spells: (d.spells ?? []).map((s) => ({
        name: s.name, element: s.element, field: s.shape === "field", dmg: s.shape === "field" ? FIELD_TICK_DMG : s.dmg,
      })),
      respawnS: d.respawnS ?? null,
      sprite: sheetOf(d.look, d.speed),
    };
  });

  const npcs: ExportNpc[] = NPC_KEYS.map((key) => {
    const d = NPC_DEFS[key];
    const shop = SHOPS[key];
    return {
      key, name: d.name, title: d.title, role: d.role,
      places: built.flatMap((w) => w.npcs.filter((n) => n.key === key).map((n) => ({ place: w.key, tx: n.tx, ty: n.ty }))),
      sprite: sheetOf(d.look, 48),
      shop: shop ? {
        greeting: shop.greeting,
        entries: shop.entries.filter((e) => listed.has(e.kind)).map((e) => ({ item: e.kind, buy: e.buy, sell: e.sell })),
      } : null,
      wardrobe: d.role === "wardrobe" ? {
        zones: Object.values(zoneLabels()),
        colours: OUTFIT_COLORS.length,
        outfits: Object.entries(OUTFITS).map(([id, o]) => ({
          name: o.name, shelf: SHELF.some((e) => e.good.type === "outfit" && e.good.outfit === id),
        })),
      } : null,
      exchange: d.role === "exchange" ? { rate: (ITEMS.platinumCoin.coin ?? 100) / (ITEMS.goldCoin.coin ?? 1) } : null,
    };
  });

  const worlds: ExportWorld[] = built.map((w) => {
    const counts: Partial<Record<MonsterKind, number>> = {};
    for (const p of w.mobPosts) counts[p.kind] = (counts[p.kind] ?? 0) + 1;
    return { key: w.key, name: w.name, safe: w.safe, w: w.w, h: w.h, monsters: counts as Record<string, number> };
  });

  const slotOrder = ["head", "body", "legs", "boots"];
  const sets: ExportSet[] = (Object.keys(SETS) as SetKey[]).map((key) => ({
    key,
    name: SETS[key].name,
    bonus: SETS[key].armor,
    speedBonus: (SETS[key] as { speed?: number }).speed ?? 0,
    pieces: items
      .filter((i) => i.set === key)
      .sort((a, b) => slotOrder.indexOf(a.slot ?? "") - slotOrder.indexOf(b.slot ?? ""))
      .map((i) => i.key),
  })).filter((s) => s.pieces.length > 0);

  return {
    elements: ELEMENTS.map((id) => ({ id, label: ELEMENT_LABEL[id] })),
    items, monsters, npcs, worlds, sets,
    tasks: TASKS.map((t) => ({
      id: t.id, title: t.title, creatures: [...t.goal.kinds], need: t.goal.need, reqLevel: t.reqLevel, reward: { ...t.reward },
    })),
    shelf: {
      npc: npcWith("tasks"),
      ranks: RANKS.map((r) => ({ name: r.name, at: r.at })),
      entries: SHELF.map((e) => ({
        id: e.id, name: shelfLabel(e), note: shelfNote(e),
        item: e.good.type === "item" ? e.good.item : null, rank: e.rank, price: e.price,
      })),
      pointGap: TP_LEVEL_GAP,
    },
  };
}

/** Where the site's build picks the tables up. Generated on every build, never committed. */
export const OUT_FILE = resolve(HERE, "../web/src/data/generated/game-data.json");

const runDirectly = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (runDirectly) {
  const data = collectGameData();
  mkdirSync(dirname(OUT_FILE), { recursive: true });
  writeFileSync(OUT_FILE, JSON.stringify(data, null, 2) + "\n");
  console.log(
    `game data: ${data.items.length} items, ${data.monsters.length} creatures, ` +
      `${data.npcs.length} NPCs, ${data.worlds.length} places, ${data.tasks.length} tasks -> ${OUT_FILE}`,
  );
}
