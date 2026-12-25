/** Globally-active passive bonuses (from owned structures) that feed into `refreshDerived`. Kept in
 *  its own tiny module so `player.ts` can read it as a default without importing the building
 *  system (which would be a cycle). */
import type { DerivedBonus } from "../entities/player.ts";
import { active as activeState } from "./playerState.ts";

/** A live view onto the active character's passive bonuses. */
export const activeBonus: Required<DerivedBonus> = Object.freeze({
  get maxhp(): number { return activeState().bonus.maxhp; },
}) as Required<DerivedBonus>;

export function setActiveBonus(b: DerivedBonus): void {
  activeState().bonus.maxhp = b.maxhp ?? 0;
}
