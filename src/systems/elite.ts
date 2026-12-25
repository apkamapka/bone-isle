/**
 * Elites: the rare, stronger roll of an ordinary spawn. Twice the life, hits a
 * third harder, triple the experience, loot rolled twice, a golden ring at its
 * feet. A boss never rolls: there is only one of it.
 */
import { MONSTER_DEFS, type MonsterKind } from "../content/monsters.ts";
import type { Monster } from "../world/types.ts";

export const ELITE_CHANCE = 1 / 400;
export const ELITE_HP_MULT = 2;
export const ELITE_DMG_MULT = 1.3;
export const ELITE_EXP_MULT = 3;
export const ELITE_PREFIX = "Elite";

/** Does this spawn come back as an elite? */
export function rollElite(kind: MonsterKind, rand: () => number = Math.random): boolean {
  return !MONSTER_DEFS[kind].boss && rand() < ELITE_CHANCE;
}

export function makeElite(m: Monster): void {
  if (m.elite) return;
  m.elite = true;
  m.maxhp = Math.round(m.maxhp * ELITE_HP_MULT);
  m.hp = m.maxhp;
}

/** Every hit this creature lands — melee, shot or spell — is multiplied by this. */
export function mobDamageMult(m: Monster): number {
  return m.elite ? ELITE_DMG_MULT : 1;
}

export function mobExpMult(m: Monster): number {
  return m.elite ? ELITE_EXP_MULT : 1;
}

/** Two loot rolls on one body. Stacks stay separate: a corpse can hold two. */
export function mergeLoot<K>(
  a: { items: { kind: K; n: number }[]; gold: number },
  b: { items: { kind: K; n: number }[]; gold: number },
): { items: { kind: K; n: number }[]; gold: number } {
  return { items: [...a.items, ...b.items], gold: a.gold + b.gold };
}
