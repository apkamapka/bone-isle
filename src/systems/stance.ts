/** Attack stance — Tibia's three fight modes, as one piece of module state. */
import { STANCE_ATK, STANCE_DEF } from "../config.ts";
import { active } from "./playerState.ts";

export type Stance = "offensive" | "balanced" | "defensive";

/** In cycle order, so the hotkey walks offensive → balanced → defensive. */
export const STANCES: readonly Stance[] = ["offensive", "balanced", "defensive"];

export const STANCE_LABEL: Readonly<Record<Stance, string>> = {
  offensive: "Offensive",
  balanced: "Balanced",
  defensive: "Defensive",
};

/** Colour used by the HUD chip and the Skills panel row. */
export const STANCE_COLOR: Readonly<Record<Stance, string>> = {
  offensive: "#e1483b",
  balanced: "#caa15a",
  defensive: "#5aa1e8",
};

export function stance(): Stance {
  return active().modes.stance;
}

export function setStance(s: Stance): void {
  active().modes.stance = s;
}

/** Advance one step through STANCES and return the new stance. */
export function cycleStance(): Stance {
  const m = active().modes;
  m.stance = STANCES[(STANCES.indexOf(m.stance) + 1) % STANCES.length];
  return m.stance;
}

/** Back to the starting stance (new game / test isolation). */
export function resetStance(): void {
  active().modes.stance = "balanced";
}

/** Damage multiplier of the current stance. */
export function stanceAtk(): number {
  return STANCE_ATK[stance()];
}

/** Shield-ceiling multiplier of the current stance. */
export function stanceDef(): number {
  return STANCE_DEF[stance()];
}
