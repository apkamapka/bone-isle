/**
 * Every item in the game: one line each, and nothing about it lives anywhere
 * else. Its icon is found by its key (gfx/icons.ts).
 *
 * What is here for good: the crystals (the runes), the trophies, the arrows, the
 * coins, the potion and the materials. What stands in until the packs land: the
 * "Test" gear, which the equipment packs replace, and what the rings, the amulets
 * and the food do. The rings and amulets keep their icons.
 */
import { BAG_SIZE, TILE } from "../config.ts";
import type { ItemDef } from "../items.ts";

/** Wearing all four pieces of a set (helmet, armor, legs, boots) adds this much
 *  armor; `speed` makes the wearer faster as well. */
export const SETS = {
  test1: { name: "Test I", armor: 2 },
  test2: { name: "Test II", armor: 2 },
  test3: { name: "Test III", armor: 3, speed: 40 },
} as const satisfies Record<string, { name: string; armor: number; speed?: number }>;
export type SetKey = keyof typeof SETS;

const TABLE = {
  /* ---------------- materials ---------------- */
  wood: { name: "Wood", stack: 9999, value: 1, weight: 10 },
  stone: { name: "Stone", stack: 9999, value: 1, weight: 14 },
  bones: { name: "Bones", stack: 9999, value: 2, weight: 8 },
  coal: { name: "Coal", stack: 9999, value: 4, weight: 4 },
  iron: { name: "Iron", stack: 9999, value: 0, weight: 5 },
  steel: { name: "Steel", stack: 9999, value: 0, weight: 6 },
  essentialGem: { name: "Essential Gem", stack: 999, value: 0, weight: 3 },
  magicEssence: { name: "Essence of Magic", stack: 99, value: 0, weight: 2 },
  /** Broken off the crystals in a cave. */
  quartz: { name: "Quartz", stack: 9999, value: 8, weight: 2 },

  /* ---------------- trophies: three different kinds cut an Essential Gem ---------------- */
  ratTail: { name: "Rat Tail", stack: 9999, value: 30, weight: 1, trophy: true },
  slimeJelly: { name: "Slime Jelly", stack: 9999, value: 40, weight: 2, trophy: true },
  crabClaw: { name: "Crab Claw", stack: 9999, value: 50, weight: 2, trophy: true },
  hornetSting: { name: "Hornet Sting", stack: 9999, value: 60, weight: 1, trophy: true },
  toadstone: { name: "Toadstone", stack: 9999, value: 80, weight: 1, trophy: true },
  batWing: { name: "Bat Wing", stack: 9999, value: 90, weight: 1, trophy: true },
  snakeSkin: { name: "Snake Skin", stack: 9999, value: 110, weight: 2, trophy: true },
  boarTusk: { name: "Boar Tusk", stack: 9999, value: 140, weight: 3, trophy: true },
  wolfSkin: { name: "Wolf Skin", stack: 9999, value: 160, weight: 3, trophy: true },
  spiderVenom: { name: "Spider Venom", stack: 9999, value: 200, weight: 2, trophy: true },

  /* ---------------- food and drink ---------------- */
  mushroom: { name: "Mushroom", stack: 999, value: 2, weight: 4, food: 60 },
  meat: { name: "Raw Meat", stack: 999, value: 3, weight: 8, food: 180 },
  hpPotion: { name: "Health Potion", stack: 999, value: 6, weight: 5, heal: 45 },
  blessingScroll: { name: "Blessing Scroll", stack: 99, value: 0, weight: 1, blessing: true },

  /* ---------------- quest things and scraps of the sea map ---------------- */
  oldKey: { name: "Old Key", stack: 1, value: 0, weight: 1, bound: true },
  hiddenScrap: { name: "Scrap of a Sea Map", stack: 99, value: 0, weight: 0.1, scrap: true },

  /* ---------------- coins and containers ---------------- */
  goldCoin: { name: "Gold Coin", stack: 100, value: 1, weight: 0.1, coin: 1 },
  platinumCoin: { name: "Platinum Coin", stack: 100, value: 100, weight: 0.1, coin: 100 },
  backpack: { name: "Backpack", stack: 1, value: 20, weight: 18, pack: { slots: BAG_SIZE } },

  /* ---------------- crystals that do something other than hurt ---------------- */
  healCrystal: { name: "Life Crystal", stack: 999, value: 8, weight: 2, crystal: true },
  healRune: { name: "Grand Life Crystal", stack: 999, value: 45, weight: 3, crystal: true },
  recallCrystal: { name: "Recall Crystal", stack: 999, value: 6, weight: 2, crystal: true },
  hasteRune: { name: "Acceleration Crystal", stack: 999, value: 60, weight: 3, crystal: true },
  mireRune: { name: "Slowdown Crystal", stack: 999, value: 85, weight: 3, crystal: true },
  aegisRune: { name: "Protective Crystal", stack: 999, value: 110, weight: 3, crystal: true },
  furyRune: { name: "Fury Crystal", stack: 999, value: 400, weight: 4, crystal: true },

  /* ---------------- attack crystals: 5 elements x 3 tiers x 5 forms ---------------- *
   * The keys are frozen: element, tier code (TIER_CODE in systems/elements.ts),
   * form. The names a player reads are free to change. */
  fireEmberShard: { name: "Ember Shard", stack: 999, value: 9, weight: 2, crystal: true },
  fireEmberBurst: { name: "Ember Burst", stack: 999, value: 14, weight: 2, crystal: true },
  fireEmberNova: { name: "Ember Nova", stack: 999, value: 12, weight: 2, crystal: true },
  fireEmberWave: { name: "Ember Wave", stack: 999, value: 16, weight: 2, crystal: true },
  fireEmberRune: { name: "Ember Knell", stack: 999, value: 40, weight: 3, crystal: true },
  fireFlameShard: { name: "Flame Shard", stack: 999, value: 23, weight: 2, crystal: true },
  fireFlameBurst: { name: "Flame Burst", stack: 999, value: 36, weight: 2, crystal: true },
  fireFlameNova: { name: "Flame Nova", stack: 999, value: 30, weight: 2, crystal: true },
  fireFlameWave: { name: "Flame Wave", stack: 999, value: 40, weight: 2, crystal: true },
  fireFlameRune: { name: "Flame Knell", stack: 999, value: 150, weight: 3, crystal: true },
  firePyreShard: { name: "Pyre Shard", stack: 999, value: 58, weight: 2, crystal: true },
  firePyreBurst: { name: "Pyre Burst", stack: 999, value: 90, weight: 2, crystal: true },
  firePyreNova: { name: "Pyre Nova", stack: 999, value: 76, weight: 2, crystal: true },
  firePyreWave: { name: "Pyre Wave", stack: 999, value: 100, weight: 2, crystal: true },
  firePyreRune: { name: "Pyre Knell", stack: 999, value: 450, weight: 3, crystal: true },
  iceFrostShard: { name: "Frost Shard", stack: 999, value: 9, weight: 2, crystal: true },
  iceFrostBurst: { name: "Frost Burst", stack: 999, value: 14, weight: 2, crystal: true },
  iceFrostNova: { name: "Frost Nova", stack: 999, value: 12, weight: 2, crystal: true },
  iceFrostWave: { name: "Frost Wave", stack: 999, value: 16, weight: 2, crystal: true },
  iceFrostRune: { name: "Frost Knell", stack: 999, value: 40, weight: 3, crystal: true },
  iceRimeShard: { name: "Rime Shard", stack: 999, value: 23, weight: 2, crystal: true },
  iceRimeBurst: { name: "Rime Burst", stack: 999, value: 36, weight: 2, crystal: true },
  iceRimeNova: { name: "Rime Nova", stack: 999, value: 30, weight: 2, crystal: true },
  iceRimeWave: { name: "Rime Wave", stack: 999, value: 40, weight: 2, crystal: true },
  iceRimeRune: { name: "Rime Knell", stack: 999, value: 150, weight: 3, crystal: true },
  iceGlacierShard: { name: "Glacier Shard", stack: 999, value: 58, weight: 2, crystal: true },
  iceGlacierBurst: { name: "Glacier Burst", stack: 999, value: 90, weight: 2, crystal: true },
  iceGlacierNova: { name: "Glacier Nova", stack: 999, value: 76, weight: 2, crystal: true },
  iceGlacierWave: { name: "Glacier Wave", stack: 999, value: 100, weight: 2, crystal: true },
  iceGlacierRune: { name: "Glacier Knell", stack: 999, value: 450, weight: 3, crystal: true },
  earthLoamShard: { name: "Loam Shard", stack: 999, value: 9, weight: 2, crystal: true },
  earthLoamBurst: { name: "Loam Burst", stack: 999, value: 14, weight: 2, crystal: true },
  earthLoamNova: { name: "Loam Nova", stack: 999, value: 12, weight: 2, crystal: true },
  earthLoamWave: { name: "Loam Wave", stack: 999, value: 16, weight: 2, crystal: true },
  earthLoamRune: { name: "Loam Knell", stack: 999, value: 40, weight: 3, crystal: true },
  earthStoneShard: { name: "Stone Shard", stack: 999, value: 23, weight: 2, crystal: true },
  earthStoneBurst: { name: "Stone Burst", stack: 999, value: 36, weight: 2, crystal: true },
  earthStoneNova: { name: "Stone Nova", stack: 999, value: 30, weight: 2, crystal: true },
  earthStoneWave: { name: "Stone Wave", stack: 999, value: 40, weight: 2, crystal: true },
  earthStoneRune: { name: "Stone Knell", stack: 999, value: 150, weight: 3, crystal: true },
  earthBedrockShard: { name: "Bedrock Shard", stack: 999, value: 58, weight: 2, crystal: true },
  earthBedrockBurst: { name: "Bedrock Burst", stack: 999, value: 90, weight: 2, crystal: true },
  earthBedrockNova: { name: "Bedrock Nova", stack: 999, value: 76, weight: 2, crystal: true },
  earthBedrockWave: { name: "Bedrock Wave", stack: 999, value: 100, weight: 2, crystal: true },
  earthBedrockRune: { name: "Bedrock Knell", stack: 999, value: 450, weight: 3, crystal: true },
  stormSparkShard: { name: "Spark Shard", stack: 999, value: 9, weight: 2, crystal: true },
  stormSparkBurst: { name: "Spark Burst", stack: 999, value: 14, weight: 2, crystal: true },
  stormSparkNova: { name: "Spark Nova", stack: 999, value: 12, weight: 2, crystal: true },
  stormSparkWave: { name: "Spark Wave", stack: 999, value: 16, weight: 2, crystal: true },
  stormSparkRune: { name: "Spark Knell", stack: 999, value: 40, weight: 3, crystal: true },
  stormBoltShard: { name: "Bolt Shard", stack: 999, value: 23, weight: 2, crystal: true },
  stormBoltBurst: { name: "Bolt Burst", stack: 999, value: 36, weight: 2, crystal: true },
  stormBoltNova: { name: "Bolt Nova", stack: 999, value: 30, weight: 2, crystal: true },
  stormBoltWave: { name: "Bolt Wave", stack: 999, value: 40, weight: 2, crystal: true },
  stormBoltRune: { name: "Bolt Knell", stack: 999, value: 150, weight: 3, crystal: true },
  stormTempestShard: { name: "Tempest Shard", stack: 999, value: 58, weight: 2, crystal: true },
  stormTempestBurst: { name: "Tempest Burst", stack: 999, value: 90, weight: 2, crystal: true },
  stormTempestNova: { name: "Tempest Nova", stack: 999, value: 76, weight: 2, crystal: true },
  stormTempestWave: { name: "Tempest Wave", stack: 999, value: 100, weight: 2, crystal: true },
  stormTempestRune: { name: "Tempest Knell", stack: 999, value: 450, weight: 3, crystal: true },
  shadowGloomShard: { name: "Zephyr Shard", stack: 999, value: 9, weight: 2, crystal: true },
  shadowGloomBurst: { name: "Zephyr Burst", stack: 999, value: 14, weight: 2, crystal: true },
  shadowGloomNova: { name: "Zephyr Nova", stack: 999, value: 12, weight: 2, crystal: true },
  shadowGloomWave: { name: "Zephyr Wave", stack: 999, value: 16, weight: 2, crystal: true },
  shadowGloomRune: { name: "Zephyr Knell", stack: 999, value: 40, weight: 3, crystal: true },
  shadowUmbraShard: { name: "Squall Shard", stack: 999, value: 23, weight: 2, crystal: true },
  shadowUmbraBurst: { name: "Squall Burst", stack: 999, value: 36, weight: 2, crystal: true },
  shadowUmbraNova: { name: "Squall Nova", stack: 999, value: 30, weight: 2, crystal: true },
  shadowUmbraWave: { name: "Squall Wave", stack: 999, value: 40, weight: 2, crystal: true },
  shadowUmbraRune: { name: "Squall Knell", stack: 999, value: 150, weight: 3, crystal: true },
  shadowEclipseShard: { name: "Cyclone Shard", stack: 999, value: 58, weight: 2, crystal: true },
  shadowEclipseBurst: { name: "Cyclone Burst", stack: 999, value: 90, weight: 2, crystal: true },
  shadowEclipseNova: { name: "Cyclone Nova", stack: 999, value: 76, weight: 2, crystal: true },
  shadowEclipseWave: { name: "Cyclone Wave", stack: 999, value: 100, weight: 2, crystal: true },
  shadowEclipseRune: { name: "Cyclone Knell", stack: 999, value: 450, weight: 3, crystal: true },

  /* ---------------- arrows ---------------- */
  arrow: { name: "Arrow", stack: 999, value: 1, weight: 1, ammo: { dmg: 8 } },
  steelArrow: { name: "Steel Arrow", stack: 999, value: 2, weight: 1, ammo: { dmg: 14 } },
  trainingArrow: { name: "Training Arrow", stack: 9999, value: 0, weight: 1, ammo: { dmg: 0 }, practice: true },
  fireEmberArrow: { name: "Ember Arrow", stack: 999, value: 4, weight: 1, ammo: { dmg: 10 }, element: "fire" },
  fireFlameArrow: { name: "Flame Arrow", stack: 999, value: 10, weight: 1, ammo: { dmg: 20 }, element: "fire" },
  firePyreArrow: { name: "Pyre Arrow", stack: 999, value: 25, weight: 1, ammo: { dmg: 42 }, element: "fire" },
  iceFrostArrow: { name: "Frost Arrow", stack: 999, value: 4, weight: 1, ammo: { dmg: 10 }, element: "ice" },
  iceRimeArrow: { name: "Rime Arrow", stack: 999, value: 10, weight: 1, ammo: { dmg: 20 }, element: "ice" },
  iceGlacierArrow: { name: "Glacier Arrow", stack: 999, value: 25, weight: 1, ammo: { dmg: 42 }, element: "ice" },
  earthLoamArrow: { name: "Loam Arrow", stack: 999, value: 4, weight: 1, ammo: { dmg: 10 }, element: "earth" },
  earthStoneArrow: { name: "Stone Arrow", stack: 999, value: 10, weight: 1, ammo: { dmg: 20 }, element: "earth" },
  earthBedrockArrow: { name: "Bedrock Arrow", stack: 999, value: 25, weight: 1, ammo: { dmg: 42 }, element: "earth" },
  stormSparkArrow: { name: "Spark Arrow", stack: 999, value: 4, weight: 1, ammo: { dmg: 10 }, element: "storm" },
  stormBoltArrow: { name: "Bolt Arrow", stack: 999, value: 10, weight: 1, ammo: { dmg: 20 }, element: "storm" },
  stormTempestArrow: { name: "Tempest Arrow", stack: 999, value: 25, weight: 1, ammo: { dmg: 42 }, element: "storm" },
  shadowGloomArrow: { name: "Zephyr Arrow", stack: 999, value: 4, weight: 1, ammo: { dmg: 10 }, element: "shadow" },
  shadowUmbraArrow: { name: "Squall Arrow", stack: 999, value: 10, weight: 1, ammo: { dmg: 20 }, element: "shadow" },
  shadowEclipseArrow: { name: "Cyclone Arrow", stack: 999, value: 25, weight: 1, ammo: { dmg: 42 }, element: "shadow" },

  /* ---------------- test gear, three tiers ---------------- *
   * `smelt` is what the furnace makes of it: the tier, and "beast" for metal
   * that gives less steel (systems/smelt.ts). */
  testSword1: { name: "Test Sword I", stack: 1, value: 15, weight: 35, slot: "weapon", gear: { atk: 6, def: 6, defBonus: 1 }, smelt: [2, "human"] },
  testHelm1: { name: "Test Helmet I", stack: 1, value: 6, weight: 17, slot: "head", gear: { def: 1 }, smelt: [2, "human"], set: "test1" },
  testBody1: { name: "Test Armor I", stack: 1, value: 12, weight: 60, slot: "body", gear: { def: 1 }, smelt: [2, "human"], set: "test1" },
  testLegs1: { name: "Test Legs I", stack: 1, value: 8, weight: 34, slot: "legs", gear: { def: 1 }, smelt: [2, "human"], set: "test1" },
  testBoots1: { name: "Test Boots I", stack: 1, value: 5, weight: 15, slot: "boots", gear: { def: 0, speed: 2 }, smelt: [2, "human"], set: "test1" },
  testShield1: { name: "Test Shield I", stack: 1, value: 10, weight: 51, slot: "shield", gear: { def: 4 }, smelt: [2, "human"] },
  testSword2: { name: "Test Sword II", stack: 1, value: 270, weight: 46, slot: "weapon", gear: { atk: 13, def: 13, defBonus: 2 }, smelt: [3, "human"] },
  testHelm2: { name: "Test Helmet II", stack: 1, value: 90, weight: 38, slot: "head", gear: { def: 2 }, smelt: [3, "human"], set: "test2" },
  testBody2: { name: "Test Armor II", stack: 1, value: 180, weight: 81, slot: "body", gear: { def: 4 }, smelt: [3, "human"], set: "test2" },
  testLegs2: { name: "Test Legs II", stack: 1, value: 125, weight: 64, slot: "legs", gear: { def: 2 }, smelt: [3, "human"], set: "test2" },
  testBoots2: { name: "Test Boots II", stack: 1, value: 73, weight: 20, slot: "boots", gear: { def: 1, speed: 6 }, smelt: [3, "human"], set: "test2" },
  testShield2: { name: "Test Shield II", stack: 1, value: 145, weight: 55, slot: "shield", gear: { def: 8 }, smelt: [3, "human"] },
  testSword3: { name: "Test Sword III", stack: 1, value: 8400, weight: 52, slot: "weapon", gear: { atk: 24, def: 22, defBonus: 3 }, smelt: [5, "human"] },
  testHelm3: { name: "Test Helmet III", stack: 1, value: 3400, weight: 44, slot: "head", gear: { def: 5 }, smelt: [5, "human"], set: "test3" },
  testBody3: { name: "Test Armor III", stack: 1, value: 6800, weight: 94, slot: "body", gear: { def: 9 }, smelt: [5, "human"], set: "test3" },
  testLegs3: { name: "Test Legs III", stack: 1, value: 4760, weight: 71, slot: "legs", gear: { def: 5 }, smelt: [5, "human"], set: "test3" },
  testBoots3: { name: "Test Boots III", stack: 1, value: 2720, weight: 22, slot: "boots", gear: { def: 2, speed: 12 }, smelt: [5, "human"], set: "test3" },
  testShield3: { name: "Test Shield III", stack: 1, value: 5440, weight: 60, slot: "shield", gear: { def: 17 }, smelt: [5, "human"] },
  testAxe: { name: "Test Axe", stack: 1, value: 1120, weight: 62, slot: "weapon", gear: { atk: 21, def: 9, defBonus: 1 }, smelt: [4, "beast"] },
  testBow1: { name: "Test Bow I", stack: 1, value: 35, weight: 30, slot: "weapon", gear: { atk: 1 }, bow: { range: 5 * TILE, power: 4 } },
  testBow2: { name: "Test Bow II", stack: 1, value: 275, weight: 38, slot: "weapon", gear: { atk: 2 }, bow: { range: 5 * TILE, power: 9 } },

  /* ---------------- rings and amulets ---------------- */
  ring: { name: "Power Ring", stack: 1, value: 2000, weight: 2, slot: "ring", gear: { atk: 2 } },
  guardRing: { name: "Guard Ring", stack: 1, value: 1800, weight: 2, slot: "ring", gear: { defBonus: 2 } },
  healthRing: { name: "Health Ring", stack: 1, value: 1600, weight: 2, slot: "ring", gear: { maxhp: 35 } },
  amulet: { name: "Test Amulet", stack: 1, value: 160, weight: 5, slot: "amulet", gear: { maxhp: 35 } },
  aolAmulet: { name: "Amulet of Loss", stack: 1, value: 2500, weight: 4, slot: "amulet", deathProtect: true },
  archerRing: { name: "Distance Ring", stack: 1, value: 0, weight: 2, slot: "ring", gear: { dist: 4 } },

  /* ---------------- the TEST window's shortcuts ---------------- */
  levelStone: { name: "Level Stone", stack: 100, value: 0, weight: 1, testLevel: 1 },
  skillStone: { name: "Skill Stone", stack: 100, value: 0, weight: 1, testSkill: 3 },
} satisfies Record<string, ItemDef>;

export type ItemKind = keyof typeof TABLE;
export const ITEMS: Readonly<Record<ItemKind, ItemDef>> = TABLE;

export interface Recipe {
  out: ItemKind;
  outN?: number;
  cost: Partial<Record<ItemKind, number>>;
  gold?: number;
}
