/**
 * Whom a kill belongs to. Everybody who hurt a creature gets that share of its
 * experience. Its body can be opened for the first ten seconds only by whoever
 * hurt it most and by their party, and after that by anybody: Tibia's rule.
 * With one player in the game it never stops them.
 */
import type { Corpse, Monster } from "../world/types.ts";
import { together, type Party } from "./party.ts";

/** How long a body belongs to whoever won it. */
export const RIGHT_S = 10;

/** Take this much life off a creature, and remember who did. */
export function bleed(m: Monster, who: number, dmg: number): void {
  const by = (m.hurtBy ??= {});
  by[who] = (by[who] ?? 0) + Math.max(0, Math.min(dmg, m.hp));
  m.hp -= dmg;
}

/** Who had what part in this kill, the biggest first. Whoever struck last has it
 *  all when nobody is written down. */
export function sharesOf(m: Monster, killer: number): { who: number; share: number }[] {
  const by = Object.entries(m.hurtBy ?? {}).filter(([, dmg]) => dmg > 0);
  const all = by.reduce((sum, [, dmg]) => sum + dmg, 0);
  if (all <= 0) return [{ who: killer, share: 1 }];
  return by.map(([who, dmg]) => ({ who: Number(who), share: dmg / all })).sort((a, b) => b.share - a.share);
}

/** Seconds until anybody may open this body; 0 when they may. */
export function rightLeft(c: Corpse): number {
  return Math.max(0, (c.ownS ?? 0) - (c.life - c.t));
}

/** May this player open it right now? */
export function mayOpen(c: Corpse, who: number, party: Party | null): boolean {
  return c.owner === undefined || rightLeft(c) <= 0 || together(party, c.owner, who);
}
