/**
 * Every creature in the game. One entry is the whole creature: its numbers,
 * its loot, how it fights, what it says and which pictures it wears. Adding a
 * monster is adding an entry here and, for its pictures, a line in looks.ts.
 *
 * For the numbers of a new one, start from the budgets in entities/monsters.ts:
 * hp, damage, experience and armor by level.
 */
import { TILE } from "../config.ts";
import type { MonsterDef } from "../entities/monsters.ts";

const TABLE = {
  /* ---------------- the first island, in daylight ---------------- */
  rat: {
    name: "Rat", look: "rat", // level 1
    hp: 18, dmg: [3, 7], speed: 49, atkRate: 2.0, exp: 11, gold: [1, 3],
    coward: true,
    loot: [
      { kind: "ratTail", chance: 0.12, n: [1, 1] },
      { kind: "coal", chance: 0.35, n: [1, 3] },
      { kind: "testBoots1", chance: 0.02, n: [1, 1] },
    ],
    voice: { calm: ["Squeak."], hostile: ["SQUEAK!", "Sss-squeak!"], flee: ["Eeek! Eeek!"] },
  },
  slime: {
    name: "Slime", look: "slime", // 2
    hp: 32, dmg: [3, 9], speed: 32, atkRate: 2.0, exp: 18, gold: [0, 4],
    resist: { earth: 0.6, storm: 1.3 },
    loot: [
      { kind: "slimeJelly", chance: 0.12, n: [1, 1] },
      { kind: "mushroom", chance: 0.25, n: [1, 2] },
      { kind: "testShield1", chance: 0.015, n: [1, 1] },
    ],
    voice: { calm: ["Blub.", "Blorp..."], hostile: ["BLOOORP!"] },
  },
  crab: {
    name: "Crab", look: "crab", // 3
    hp: 36, dmg: [4, 11], speed: 42, atkRate: 2.0, exp: 25, gold: [1, 5], armor: 4,
    resist: { ice: 0.7, storm: 1.4 },
    loot: [
      { kind: "crabClaw", chance: 0.12, n: [1, 1] },
      { kind: "meat", chance: 0.35, n: [1, 1] },
      { kind: "testShield1", chance: 0.02, n: [1, 1] },
    ],
    voice: { calm: ["Clack. Clack."], hostile: ["CLACK-CLACK!"] },
  },
  hornet: {
    name: "Hornet", look: "hornet", // 4, quick and frail
    hp: 38, dmg: [5, 12], speed: 74, atkRate: 1.8, exp: 30, gold: [0, 0],
    resist: { fire: 1.4, shadow: 1.3 },
    loot: [
      { kind: "hornetSting", chance: 0.12, n: [1, 1] },
      { kind: "arrow", chance: 0.3, n: [1, 4] },
    ],
    voice: { calm: ["Bzzz..."], hostile: ["BZZZZT!"] },
  },
  toad: {
    name: "Toad", look: "toad", // 5
    hp: 56, dmg: [6, 15], speed: 44, atkRate: 2.0, exp: 38, gold: [1, 6],
    resist: { ice: 0.7, fire: 1.3 },
    loot: [
      { kind: "toadstone", chance: 0.1, n: [1, 1] },
      { kind: "mushroom", chance: 0.35, n: [1, 3] },
      { kind: "healCrystal", chance: 0.06, n: [1, 1] },
    ],
    voice: { calm: ["Ribbit.", "Croak..."], hostile: ["CROAAAK!"] },
  },
  bat: {
    name: "Bat", look: "bat", // 6
    hp: 58, dmg: [6, 16], speed: 78, atkRate: 1.8, exp: 45, gold: [0, 0],
    resist: { shadow: 1.4 },
    loot: [
      { kind: "batWing", chance: 0.12, n: [1, 1] },
      { kind: "coal", chance: 0.3, n: [1, 3] },
    ],
    voice: { calm: ["Eek-eek..."], hostile: ["SKREEE!"] },
  },
  snake: {
    name: "Snake", look: "snake", // 7
    hp: 74, dmg: [8, 19], speed: 50, atkRate: 2.0, exp: 54, gold: [0, 0], armor: 1,
    resist: { earth: 0.6, ice: 1.4 },
    loot: [
      { kind: "snakeSkin", chance: 0.11, n: [1, 1] },
      { kind: "testBoots2", chance: 0.008, n: [1, 1] },
    ],
    voice: { calm: ["Ssss..."], hostile: ["HISSSS!", "Tssss-ssa!"] },
  },
  boar: {
    name: "Boar", look: "boar", // 8
    hp: 92, dmg: [9, 21], speed: 62, atkRate: 2.0, exp: 66, gold: [0, 0], armor: 4,
    resist: { earth: 0.8, fire: 1.2 },
    loot: [
      { kind: "boarTusk", chance: 0.1, n: [1, 1] },
      { kind: "meat", chance: 0.7, n: [1, 3] },
      { kind: "bones", chance: 0.4, n: [1, 2] },
    ],
    voice: { calm: ["Hrumpf.", "Oink."], hostile: ["SQUEEEAL!", "Grunt-GRUNT!"] },
  },
  wolf: {
    name: "Wolf", look: "wolf", // 9
    hp: 96, dmg: [9, 23], speed: 68, atkRate: 2.0, exp: 73, gold: [0, 0], armor: 3,
    loot: [
      { kind: "wolfSkin", chance: 0.1, n: [1, 1] },
      { kind: "meat", chance: 0.5, n: [1, 2] },
      { kind: "bones", chance: 0.6, n: [1, 3] },
    ],
    voice: { calm: ["Awooo..."], hostile: ["Grrrr!", "GRRR-RAFF!"] },
  },
  spider: {
    name: "Spider", look: "spider", // 11, keeps its distance
    hp: 112, dmg: [8, 18], speed: 56, atkRate: 2.0, exp: 98, gold: [3, 10], armor: 3,
    resist: { earth: 0.6, ice: 1.5 },
    ranged: { range: 160, dmg: [11, 26], shot: "web" },
    loot: [
      { kind: "spiderVenom", chance: 0.1, n: [1, 1] },
      { kind: "arrow", chance: 0.35, n: [2, 6] },
      { kind: "testBow1", chance: 0.03, n: [1, 1] },
    ],
    voice: { calm: ["Tk-tk-tk..."], hostile: ["Tssssk!", "Tk-TSSK!"] },
  },

  /* ---------------- under it, where it is dark ---------------- */
  darkSlime: {
    name: "Drain Slime", look: "darkSlime", // 6
    hp: 72, dmg: [7, 17], speed: 36, atkRate: 2.0, exp: 48, gold: [1, 8],
    resist: { earth: 0.6, storm: 1.3 },
    loot: [
      { kind: "slimeJelly", chance: 0.2, n: [1, 2] },
      { kind: "hpPotion", chance: 0.1, n: [1, 2] },
      { kind: "testHelm2", chance: 0.008, n: [1, 1] },
    ],
    voice: { calm: ["Glooop..."], hostile: ["GLOOORP!"] },
  },
  darkToad: {
    name: "Cesspit Toad", look: "darkToad", // 8
    hp: 88, dmg: [8, 21], speed: 48, atkRate: 2.0, exp: 63, gold: [2, 9], armor: 2,
    resist: { ice: 0.7, fire: 1.3 },
    loot: [
      { kind: "toadstone", chance: 0.18, n: [1, 1] },
      { kind: "healCrystal", chance: 0.14, n: [1, 2] },
      { kind: "testLegs2", chance: 0.008, n: [1, 1] },
    ],
    voice: { calm: ["Croooak..."], hostile: ["BROOOAK!"] },
  },
  darkSnake: {
    name: "Drain Viper", look: "darkSnake", // 9
    hp: 98, dmg: [10, 23], speed: 54, atkRate: 2.0, exp: 74, gold: [0, 0], armor: 3,
    resist: { earth: 0.5, ice: 1.4 },
    loot: [
      { kind: "snakeSkin", chance: 0.2, n: [1, 1] },
      { kind: "testBoots2", chance: 0.012, n: [1, 1] },
    ],
    voice: { calm: ["Sssss..."], hostile: ["SSSSKAH!"] },
  },
  darkRat: {
    name: "Court Rat", look: "darkRat", // 11
    hp: 114, dmg: [11, 27], speed: 58, atkRate: 2.0, exp: 93, gold: [4, 14], armor: 4,
    loot: [
      { kind: "ratTail", chance: 0.3, n: [1, 2] },
      { kind: "coal", chance: 0.5, n: [2, 5] },
      { kind: "hpPotion", chance: 0.12, n: [1, 2] },
      { kind: "testHelm2", chance: 0.012, n: [1, 1] },
      { kind: "testSword2", chance: 0.01, n: [1, 1] },
    ],
    voice: { calm: ["Mine. Mine. Mine.", "Long live the King..."], hostile: ["For the King!", "Shiny! Give!"] },
  },
  darkBat: {
    name: "Crypt Bat", look: "darkBat", // 12
    hp: 120, dmg: [11, 27], speed: 84, atkRate: 1.8, exp: 101, gold: [0, 0],
    resist: { shadow: 1.4 },
    loot: [
      { kind: "batWing", chance: 0.22, n: [1, 2] },
      { kind: "healCrystal", chance: 0.14, n: [1, 2] },
    ],
    voice: { calm: ["Skreee..."], hostile: ["SKREEEE!"] },
  },
  darkSpider: {
    name: "Black Widow", look: "darkSpider", // 14
    hp: 152, dmg: [12, 26], speed: 58, atkRate: 2.0, exp: 134, gold: [6, 18], armor: 6,
    resist: { earth: 0.5, ice: 1.4 },
    ranged: { range: 176, dmg: [16, 36], shot: "web" },
    loot: [
      { kind: "spiderVenom", chance: 0.2, n: [1, 1] },
      { kind: "steelArrow", chance: 0.35, n: [2, 6] },
      { kind: "magicEssence", chance: 0.05, n: [1, 1] },
      { kind: "testBow2", chance: 0.012, n: [1, 1] },
    ],
    voice: { calm: ["Tk... tk... tk..."], hostile: ["TSSSSK!"] },
  },
  ratKing: {
    name: "Rat King", look: "ratKing", // for a party around 12 to 15
    hp: 1200, dmg: [18, 44], speed: 47, atkRate: 2.0, exp: 1400, gold: [120, 260], armor: 8,
    boss: true,
    ranged: { range: 6 * TILE, dmg: [16, 38], brute: true, shot: "rat", lands: "chomp" },
    spells: [
      // He falls apart into rats that bite whoever stays within two squares of him.
      { name: "Rat Tide", element: "earth", tier: 0, shape: "nova", radius: 2, dmg: [14, 28], range: 2.5 * TILE, cooldownS: 24, firstS: 12,
        super: true, own: true, again: [0.2, 0.4, 0.6], restS: 1.1 },
      // The scepter strikes the ground, and they burst out from under his hem.
      { name: "Royal Decree", element: "earth", tier: 0, shape: "nova", dmg: [26, 54], range: 1.5 * TILE, cooldownS: 9, firstS: 3,
        own: true, restS: 0.3 },
    ],
    loot: [
      { kind: "ratTail", chance: 1, n: [3, 8] },
      { kind: "platinumCoin", chance: 1, n: [2, 5] },
      { kind: "healCrystal", chance: 0.8, n: [3, 8] },
      { kind: "magicEssence", chance: 0.6, n: [1, 2] },
      { kind: "essentialGem", chance: 0.3, n: [1, 1] },
      { kind: "testBody2", chance: 0.15, n: [1, 1] },
      { kind: "testShield2", chance: 0.15, n: [1, 1] },
      { kind: "testSword2", chance: 0.15, n: [1, 1] },
    ],
    respawnS: 600,
    voice: {
      calm: ["Who nibbles at my cheese?", "Bow, crumbs!"],
      hostile: ["Kneel, two-legs!", "My rats! FEAST!", "This town is MINE!"],
    },
  },
} satisfies Record<string, MonsterDef>;

export type MonsterKind = keyof typeof TABLE;
export const MONSTER_DEFS: Readonly<Record<MonsterKind, MonsterDef>> = TABLE;
