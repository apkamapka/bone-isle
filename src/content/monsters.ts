/**
 * Every creature in the game. One entry is the whole creature: its numbers,
 * its loot, how it fights, what it says and which pictures it wears. Adding a
 * monster is adding an entry here and, for its pictures, a line in looks.ts.
 *
 * The five below are STAND-INS. They exist so that every rule of the fight has
 * something to happen to (a coward, a fast one, an archer, a healer, a caster),
 * and pack 3 replaces them. For the numbers of a new one, start from the
 * budgets in entities/monsters.ts: hp, damage, experience and armor by level.
 */
import { TILE } from "../config.ts";
import type { MonsterDef } from "../entities/monsters.ts";

const TABLE = {
  rat: {
    name: "Rat", look: "rat",
    hp: 15, dmg: [3, 7], speed: 49, atkRate: 2.0, exp: 10, gold: [1, 2],
    coward: true,
    loot: [
      { kind: "ratTail", chance: 0.12, n: [1, 1] },
      { kind: "coal", chance: 0.4, n: [1, 3] },
      { kind: "testBoots1", chance: 0.02, n: [1, 1] },
    ],
    voice: { calm: ["Squeak."], hostile: ["SQUEAK!", "Sss-squeak!"], flee: ["Eeek! Eeek!"] },
  },
  wolf: {
    name: "Wolf", look: "wolf",
    hp: 65, dmg: [7, 17], speed: 66, atkRate: 2.0, exp: 45, gold: [0, 0], armor: 3,
    loot: [
      { kind: "wolfSkin", chance: 0.08, n: [1, 1] },
      { kind: "meat", chance: 0.5, n: [1, 2] },
      { kind: "bones", chance: 0.6, n: [1, 3] },
    ],
    voice: { calm: ["Awooo..."], hostile: ["Grrrr!", "GRRR-RAFF!"] },
  },
  spider: {
    name: "Spider", look: "spider",
    hp: 85, dmg: [5, 13], speed: 56, atkRate: 2.0, exp: 80, gold: [3, 9], armor: 3,
    resist: { earth: 0.6, ice: 1.5 },
    ranged: { range: 160, dmg: [9, 24], color: "#d8e0d0" },
    loot: [
      { kind: "spiderVenom", chance: 0.08, n: [1, 1] },
      { kind: "arrow", chance: 0.3, n: [1, 3] },
      { kind: "testBow1", chance: 0.02, n: [1, 1] },
    ],
    voice: { calm: ["Tk-tk-tk..."], hostile: ["Tssssk!", "Tk-TSSK!"] },
  },
  shaman: {
    name: "Shaman", look: "shaman",
    hp: 240, dmg: [10, 26], speed: 47, atkRate: 2.0, exp: 260, gold: [9, 26], armor: 9,
    resist: { fire: 0.6, ice: 1.4 },
    healer: true,
    ranged: { range: 230, dmg: [20, 54], fx: { el: "shadow", tier: 0 } },
    loot: [
      { kind: "healCrystal", chance: 0.2, n: [1, 2] },
      { kind: "magicEssence", chance: 0.05, n: [1, 1] },
      { kind: "testSword2", chance: 0.02, n: [1, 1] },
      { kind: "testHelm2", chance: 0.02, n: [1, 1] },
    ],
    voice: { calm: ["Mmmm... hrum..."], hostile: ["The wind takes you!", "Hrum-DAH!"] },
  },
  imp: {
    name: "Fire Imp", look: "imp",
    hp: 565, dmg: [30, 80], speed: 51, atkRate: 2.0, exp: 480, gold: [21, 61], armor: 15,
    element: "fire",
    ranged: { range: 9 * TILE, dmg: [30, 78], brute: true, fx: { el: "fire", tier: 0 } },
    spells: [
      { name: "Searing Roar", element: "fire", tier: 0, shape: "nova", dmg: [22, 58], range: 1.9 * TILE, cooldownS: 7 },
      { name: "Fire Breath", element: "fire", tier: 0, shape: "cone", dmg: [26, 68], range: 5 * TILE, cooldownS: 4.5, depth: 4 },
      { name: "Fire Field", element: "fire", tier: 0, shape: "field", dmg: [0, 0], range: 8 * TILE, cooldownS: 7, fieldS: 8 },
    ],
    loot: [
      { kind: "magicEssence", chance: 0.2, n: [1, 1] },
      { kind: "testSword3", chance: 0.005, n: [1, 1] },
      { kind: "testBody3", chance: 0.005, n: [1, 1] },
    ],
    respawnS: 300,
    voice: { calm: ["Heh. Heh-heh."], hostile: ["BURN!", "Ash and cinders!"] },
  },
} satisfies Record<string, MonsterDef>;

export type MonsterKind = keyof typeof TABLE;
export const MONSTER_DEFS: Readonly<Record<MonsterKind, MonsterDef>> = TABLE;
