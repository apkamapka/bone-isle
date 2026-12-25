/**
 * Two things some creatures do besides walk at you and swing. Which ones is a
 * flag in content/monsters.ts.
 *
 * COWARDS RUN once they are badly hurt, until they die or get out of range. A
 * running creature neither swings nor shoots, and one with its back to a wall
 * simply stands there.
 *
 * HEALERS mend the worst-hurt creature near them, themselves included, every
 * few seconds while the fight is on. Which one to kill first is a question.
 */
import { MONSTER_DEFS } from "../content/monsters.ts";
import type { Monster, World } from "../world/types.ts";
import { sound, floatAt } from "./fxEvents.ts";

export const FLEE_HP_FRAC = 0.15;

export function isFleeing(m: Monster): boolean {
  return MONSTER_DEFS[m.kind].coward === true && m.hp > 0 && m.hp < m.maxhp * FLEE_HP_FRAC;
}

export const HEAL_RADIUS_TILES = 4;
export const HEAL_FRAC = 0.2;
export const HEAL_CD_S = 10;
/** Nobody above this share of their life gets healed. */
export const HEAL_TRIGGER_FRAC = 0.9;
/** A healer's first heal comes this soon after the fight starts. */
export const HEAL_FIRST_S = 2;
export const HEAL_COLOR = "#3ee07a";

/** The worst-hurt creature in reach, by share of life, or null. */
export function pickPatient(w: { monsters: readonly Monster[] }, healer: Monster): Monster | null {
  let best: Monster | null = null;
  let bestFrac = HEAL_TRIGGER_FRAC;
  for (const o of w.monsters) {
    if (o.hp <= 0 || o.hp >= o.maxhp) continue;
    if (Math.max(Math.abs(o.tx - healer.tx), Math.abs(o.ty - healer.ty)) > HEAL_RADIUS_TILES) continue;
    const f = o.hp / o.maxhp;
    if (f < bestFrac) { bestFrac = f; best = o; }
  }
  return best;
}

export function healAmount(p: Monster): number {
  return Math.max(0, Math.min(p.maxhp - p.hp, Math.max(1, Math.round(p.maxhp * HEAL_FRAC))));
}

/** Run one healer's clock, and heal if it is due. `active` is whether the fight is on. Returns the
 *  life restored, 0 if nothing happened. */
export function tickHealer(w: World, m: Monster, dt: number, active: boolean): number {
  if (!MONSTER_DEFS[m.kind].healer) return 0;
  m.healCd = Math.max(0, (m.healCd ?? HEAL_FIRST_S) - dt);
  if (!active || m.healCd > 0) return 0;
  const patient = pickPatient(w, m);
  if (!patient) return 0;
  const amt = healAmount(patient);
  if (amt <= 0) return 0;
  patient.hp += amt;
  m.healCd = HEAL_CD_S;
  floatAt(w, patient.x, patient.y - 32, `+${amt}`, HEAL_COLOR);
  sound("mobheal", { world: w, x: patient.x, y: patient.y });
  return amt;
}
