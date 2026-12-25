/** Which crystal is ready, and when. */
import { CRYSTAL_CD_TIER, CRYSTAL_GCD_S, HEAL_CRYSTAL_CD_S, UTILITY_RUNE_CD_S } from "../config.ts";
import { ITEMS } from "../items.ts";
import type { ItemKind } from "../items.ts";
import { CRYSTAL_SPECS } from "./crystals.ts";
import { active as activeState } from "./playerState.ts";

/** Cooldowns are grouped, and the groups do not talk to each other. */
export type CdGroup = "shard" | "burst" | "nova" | "wave" | "heal" | "utility";

/** The wider bracket the wheel runs in. Healing does not share the attack's. */
export type CdFamily = "attack" | "heal" | "utility";

/** Everything that restores health runs on one clock: the two healing crystals and any item with a
 *  `heal`. */
export function isHeal(kind: ItemKind): boolean {
  return kind === "healCrystal" || kind === "healRune" || (ITEMS[kind]?.heal ?? 0) > 0;
}

export function familyOf(kind: ItemKind): CdFamily {
  if (isHeal(kind)) return "heal";
  return UTILITY_RUNES.has(kind) ? "utility" : "attack";
}

/** The four runes that are neither an attack nor a heal. */
const UTILITY_RUNES: ReadonlySet<ItemKind> =
  new Set<ItemKind>(["hasteRune", "mireRune", "aegisRune", "furyRune"]);

/** Two clocks. `role` is per shape of crystal (every shard shares one) and keeps one shape from
 *  being repeated; `wheel` is per family and is the short beat between two different shapes. */
interface CdState {
  role: Map<CdGroup, number>;
  wheel: Map<CdFamily, number>;
}

/** This character's two clocks, on PlayerState. */
function st(): CdState {
  return activeState().cooldowns;
}

/** Which group a crystal belongs to: its ROLE, not its element. */
export function groupOf(kind: ItemKind): CdGroup {
  if (isHeal(kind)) return "heal";
  if (UTILITY_RUNES.has(kind)) return "utility";
  const spec = CRYSTAL_SPECS[kind];
  if (!spec) return "shard";
  /* A Knell cools on the Shard's clock: it is a stronger Shard, not one more turn. */
  if (spec.role === "rune") return "shard";
  return spec.role as CdGroup;
}

/** How long this crystal locks ITSELF out for. */
export function ownCooldown(kind: ItemKind): number {
  if (groupOf(kind) === "heal") return HEAL_CRYSTAL_CD_S;
  if (groupOf(kind) === "utility") return UTILITY_RUNE_CD_S;
  const spec = CRYSTAL_SPECS[kind];
  return CRYSTAL_CD_TIER[spec ? spec.tier : 0];
}

/** How long a cast locks out the REST of its group. */
export function groupCooldown(kind: ItemKind): number {
  // Healing has no wheel: its own clock is longer than any.
  return familyOf(kind) === "attack" ? CRYSTAL_GCD_S : 0;
}

/** Seconds until `kind` can be cast: the longer of its role's clock and the wheel that runs between
 *  roles. */
export function cooldownLeft(kind: ItemKind): number {
  return Math.max(st().role.get(groupOf(kind)) ?? 0, st().wheel.get(familyOf(kind)) ?? 0);
}

export function isReady(kind: ItemKind): boolean {
  return cooldownLeft(kind) <= 0;
}

/** Why a crystal is not ready — its own clock, or the one it shares. */
export function blockedBy(kind: ItemKind): "own" | "group" | null {
  const own = st().role.get(groupOf(kind)) ?? 0;
  const grp = st().wheel.get(familyOf(kind)) ?? 0;
  if (own <= 0 && grp <= 0) return null;
  return own >= grp ? "own" : "group";
}

/** Start both clocks for a cast that has just happened. */
export function startCooldown(kind: ItemKind): void {
  // keyed by ROLE, so every crystal of that shape cools together
  st().role.set(groupOf(kind), ownCooldown(kind));
  const g = groupCooldown(kind);
  if (g > 0) st().wheel.set(familyOf(kind), Math.max(st().wheel.get(familyOf(kind)) ?? 0, g));
}

export function tickCooldowns(dt: number): void {
  for (const m of [st().role, st().wheel] as Map<string, number>[]) {
    for (const [k, v] of m) {
      const n = v - dt;
      if (n <= 0) m.delete(k); else m.set(k, n);
    }
  }
}

/** Clear everything (new game, character switch, test isolation). */
export function resetCooldowns(): void {
  st().role.clear();
  st().wheel.clear();
}

/** 0..1, for drawing a sweep on a hotbar slot. 0 means ready. */
export function cooldownFrac(kind: ItemKind): number {
  const left = cooldownLeft(kind);
  if (left <= 0) return 0;
  const own = st().role.get(groupOf(kind)) ?? 0;
  const full = own >= (st().wheel.get(familyOf(kind)) ?? 0) ? ownCooldown(kind) : groupCooldown(kind);
  return full > 0 ? Math.min(1, left / full) : 0;
}
