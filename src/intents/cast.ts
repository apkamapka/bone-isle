/** Casting a crystal, and the Recall Crystal's ride home. */
import { onHome, travelTo, type Game } from "../game.ts";
import { HOME } from "../content/maps.ts";
import type { ItemKind } from "../items.ts";
import { bagCount, removeItem } from "../items.ts";
import { useCrystal, CRYSTAL_SPECS } from "../systems/crystals.ts";
import { flare } from "../systems/fxEvents.ts";
import { tell, refuseFromProtection } from "./actor.ts";
import { townTier } from "../systems/sea.ts";
import { islandsFirst } from "./tower.ts";

/** Cast `kind`: at the player's target, at the player, or — for a Burst — at the spot `at` the
 *  player clicked. */
export function castCrystal(g: Game, kind: ItemKind, at?: { x: number; y: number }): void {
  const P = g.player;
  if (P.dead) return;
  if (kind === "recallCrystal") { recall(g); return; }
  /* Only what HURTS is refused in a protection zone: a refuge you cannot
   * bind your wounds in is not a refuge (see isOffensiveCrystal). Every Burst
   * hurts, so a Burst aimed from a safe tile is always refused here. */
  if (isOffensiveCrystal(kind) && refuseFromProtection(g)) return;
  if (refuseUntowered(g, kind)) return;
  useCrystal(g.current, P, kind, at);
}

/** Does this crystal HIT something? */
export function isOffensiveCrystal(kind: ItemKind): boolean {
  return CRYSTAL_SPECS[kind] !== undefined;
}

/** Spend a Recall Crystal and go home. */
export function recall(g: Game): void {
  const P = g.player;
  if (P.dead) return;
  if (onHome(g)) { tell(g, "already on your ship", "#8ab6ff"); return; }
  if (bagCount(P.bag, "recallCrystal") <= 0) { tell(g, "no recall crystal", "#8ab6ff"); return; }
  removeItem(P.bag, "recallCrystal", 1);
  travelTo(g, HOME);
  /* After the journey, at home: effects are drawn per map, so one played at the departure end would
   * be drawn where nobody is looking. */
  flare(g.current, P.x, P.y - 24, "recall", 1.2);
  tell(g, "back on your ship", "#c9a6ff");
}

/** Refuse a crystal stronger than the tower would sell this player. */
export function refuseUntowered(g: Game, kind: ItemKind): boolean {
  const spec = CRYSTAL_SPECS[kind];
  if (!spec || spec.tier < townTier()) return false;
  tell(g, islandsFirst(spec.tier + 1), "#d96a5a");
  return true;
}
