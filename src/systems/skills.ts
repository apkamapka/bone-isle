/** Tibia-style skills: levels that climb as you use them, plus gear bonuses. */
import { sound } from "./fxEvents.ts";
import { gearStat, gearStatOf, equippedBow, setArmorBonus } from "../items.ts";
import {
  MELEE_FIST_ATK, MIN_HIT_RATIO,
  SKILL_TERM_PER, SKILL_TERM_PER_DIST, SKILL_TERM_FLAT,
  LEVEL_DIVISOR, MASTERY_DIVISOR,
  ARMOR_MIN_RATIO, SHIELD_SKILL_FACTOR, SHIELD_FLAT_FACTOR,
  DIST_HITCHANCE_BASE, DIST_HITCHANCE_PER, DIST_HITCHANCE_MAX,
  BLOOD_HIT_WINDOW_S,
} from "../config.ts";
import { stanceAtk, stanceDef } from "./stance.ts";
import { active as activeState } from "./playerState.ts";
import type { Equipment } from "../items.ts";

export type SkillKey = "sword" | "shield" | "dist" | "sail";

export interface Skill {
  name: string;
  lv: number;
  pts: number;
  color: string;
  active: boolean;
  /** Starting skill level (points needed grows from here). 10 for weapons. */
  offset: number;
  /** Geometric growth ratio — higher = slower to advance. */
  factor: number;
  /** Base tries needed for the very first level-up (at lv == offset). */
  base: number;
}

/** The active character's trainable skills: Tibia 8.6's three on its own constants, and Sailing. */
export const skills: Record<SkillKey, Skill> = Object.freeze({
  get sword() { return activeState().skills.sword; },
  get shield() { return activeState().skills.shield; },
  get dist() { return activeState().skills.dist; },
  get sail() { return activeState().skills.sail; },
}) as Record<SkillKey, Skill>;

// There is no "speed" skill: walking speed grows with the character's level.

/** Tries/points needed to advance from the skill's current level to the next. Geometric like Tibia
 *  8.6: base · factor^(lv − offset). */
export function skillNeed(s: Skill): number {
  return Math.round(s.base * Math.pow(s.factor, Math.max(0, s.lv - s.offset)));
}

/** Reset every skill to its starting level (used when starting a new game —
 *  skills live in module state, so without this a fresh game after an old one
 *  would inherit the previous character's training). */
export function resetSkills(): void {
  for (const key of Object.keys(skills) as SkillKey[]) {
    const s = skills[key];
    s.lv = s.offset;
    s.pts = 0;
  }
}

/** Death penalty for skills (Tibia-style): every skill loses `frac` of the tries needed for its
 *  current level. If that dips below zero the skill level itself drops. Called from combat when the
 *  player dies at high level. */
export function applySkillDeathLoss(frac: number): void {
  for (const key of Object.keys(skills) as SkillKey[]) {
    const s = skills[key];
    if (!s.active) continue;
    s.pts -= Math.round(skillNeed(s) * frac);
    while (s.pts < 0 && s.lv > s.offset) {
      s.lv--;
      s.pts += skillNeed(s);
    }
    if (s.pts < 0) s.pts = 0;
  }
}

export type SkillUpFx = (text: string) => void;

/** The player just dealt damage; every attack path calls this. Tibia's rule: Shielding
 *  only trains while you are genuinely fighting, and this clock is how it knows. */
export function markBloodHit(): void {
  activeState().lastBloodHitAt = performance.now() / 1000;
}

/** True while the blood-hit clock is still warm. */
export function inCombat(): boolean {
  return performance.now() / 1000 - activeState().lastBloodHitAt < BLOOD_HIT_WINDOW_S;
}

/** Clear the clock (new game / test isolation). */
export function resetBloodHit(): void {
  activeState().lastBloodHitAt = -Infinity;
}

/** Award training points. `n` may be fractional — the dummy pays half rate, and points below one
 *  accumulate in `s.pts` rather than rounding away to nothing. */
export function addSkillXp(key: SkillKey, n: number, onLevel?: SkillUpFx): void {
  const s = skills[key];
  if (!s.active || n <= 0) return;
  s.pts += n;
  while (s.pts >= skillNeed(s)) {
    s.pts -= skillNeed(s);
    s.lv++;
    onLevel?.(`${s.name} → ${s.lv}`);
    sound("skillup");
  }
}

/** Shielding is the only skill you can earn without acting, so it is the only one that has to ask
 *  whether you are actually in a fight. */
export function addShieldXp(n: number, onLevel?: SkillUpFx): void {
  if (!inCombat()) return;
  addSkillXp("shield", n, onLevel);
}

/* ---------------- ATTACK ---------------- */

/** The linear skill ramp. `per` differs between melee and distance. */
function skillTerm(skillLv: number, per: number): number {
  return per * skillLv + SKILL_TERM_FLAT;
}

/** Character level as a straight multiplier: 1 level ≈ +1% damage. */
export function levelFactor(level: number): number {
  return 1 + level / LEVEL_DIVISOR;
}

/** Specialisation bonus. `used` is the skill you are swinging with; the penalty is measured against
 *  your best OTHER *weapon* skill, so a 60/10 specialist is rewarded and a 50/50 hybrid is not. */
export function mastery(used: SkillKey): number {
  const other = used === "sword" ? skills.dist.lv : skills.sword.lv;
  return 1 + Math.max(0, skills[used].lv - other) / MASTERY_DIVISOR;
}

/** Maximum melee hit. Unarmed you swing bare fists (MELEE_FIST_ATK); a weapon's gear Attack adds to
 *  that attack value before every multiplier, so a better blade pulls further ahead the more Sword
 *  Fighting you have. */
export function attackPower(level: number, eq: Equipment): number {
  const attackValue = MELEE_FIST_ATK + gearStat(eq, "atk");
  const raw = attackValue
    * skillTerm(skills.sword.lv, SKILL_TERM_PER)
    * levelFactor(level)
    * mastery("sword")
    * stanceAtk();
  return Math.max(1, Math.round(raw));
}

/** Maximum damage of a single arrow. Same pipeline as melee, driven by Distance Fighting and a
 *  marginally hotter per-point term — the bow pays for that with its accuracy roll, its ammunition
 *  and the shield it cannot hold. */
export function distancePower(level: number, eq: Equipment, arrowAtk: number): number {
  const attackValue = (equippedBow(eq)?.power ?? 0) + arrowAtk;
  const raw = attackValue
    * skillTerm(distanceSkill(eq), SKILL_TERM_PER_DIST)
    * levelFactor(level)
    * mastery("dist")
    * stanceAtk();
  return Math.max(1, Math.round(raw));
}

/** The damage roll. Both channels land uniformly between MIN_HIT_RATIO · max and max, so the
 *  average blow is 0.70 · max. */
function rollHit(max: number): number {
  const min = Math.floor(max * MIN_HIT_RATIO);
  return min + Math.floor(Math.random() * (max - min + 1));
}
export function rollMeleeDamage(max: number): number {
  return rollHit(max);
}
export function rollDistanceDamage(max: number, _level?: number): number {
  return rollHit(max);
}

/** Distance Fighting as the bow reads it: the trained level plus what worn gear adds (`dist`). */
export function distanceSkill(eq?: Equipment): number {
  return skills.dist.lv + (eq ? gearStat(eq, "dist") : 0);
}

/** Accuracy of one bow shot at the current Distance Fighting skill, worn
 *  bonuses included when the equipment is passed. */
export function distanceHitChance(eq?: Equipment): number {
  return Math.min(DIST_HITCHANCE_MAX, DIST_HITCHANCE_BASE + (distanceSkill(eq) - 10) * DIST_HITCHANCE_PER);
}

/* ---------------- DEFENSE ---------------- */

/** Shield-side rating: what is in your hands (a shield, or a weapon's own def). */
export function defenseShield(eq: Equipment): number {
  const shield = gearStatOf(eq, "def", ["shield"]);
  const weapon = gearStatOf(eq, "def", ["weapon"]);
  // Shield and weapon do not add up: the better of the two blocks, and every small bonus counts on
  // top.
  return Math.max(shield, weapon) + gearStatOf(eq, "defBonus", ["weapon", "ring"]);
}

/** Armor-side rating: worn pieces (helmet, armor, legs, boots, jewellery).
 *  Always applies, to every hit, no matter how many creatures are on you. */
export function defenseArmor(eq: Equipment): number {
  return gearStatOf(eq, "def", ["head", "body", "legs", "boots", "ring", "amulet"]) + setBonus(eq);
}

/** The matched-set reward: wear head, body, legs and boots from one set and they pay extra armor
 *  together. Returns 0 for any mixed outfit — a single mismatched piece drops the whole bonus,
 *  which is the point. */
export function setBonus(eq: Equipment): number {
  return setArmorBonus(eq);
}

/** Flat armor reduction, rolled from half the rating to all of it. */
export function rollArmorReduction(armor: number): number {
  if (armor <= 0) return 0;
  // Tibia's own curiosity, kept on purpose: below four points of armor the
  // reduction is a flat single point, so 1, 2 and 3 armor all protect alike.
  if (armor <= 3) return 1;
  const half = Math.floor(armor * ARMOR_MIN_RATIO);
  const top = armor - (armor % 2) - 1; // an odd total protects as the even below it
  return half + Math.floor(Math.random() * (top - half + 1));
}

/** Ceiling of a shield block at the current Shielding skill and stance. */
export function shieldBlockMax(eq: Equipment): number {
  const src = defenseShield(eq);
  return (SHIELD_SKILL_FACTOR * skills.shield.lv * src + SHIELD_FLAT_FACTOR * src) * stanceDef();
}

/** One shield block, rolled triangular over 0..ceiling. The triangular shape ((a+b)/2 of two
 *  uniforms) averages half the ceiling with far less spread than a flat roll, so defense reads as
 *  dependable instead of a coin flip. */
export function rollShieldBlock(eq: Equipment): number {
  const max = shieldBlockMax(eq);
  // Rolled over HALF the ceiling to the ceiling, as Tibia rolls its defense.
  return max / 2 + Math.random() * (max / 2);
}

