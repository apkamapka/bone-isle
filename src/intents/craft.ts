/** The smith in town, and what a player builds on their ship. */
import { homeChests, homeWorld, onHome, type Game } from "../game.ts";
import type { ItemKind, Recipe } from "../items.ts";
import { ITEMS, addItem, amount, craftAcross, walletAcross, takeGoldAcross } from "../items.ts";
import type { Structure } from "../world/types.ts";
import { placeOnGround } from "../world/ground.ts";
import { applySmelt, smeltBlocker, applyGem, GEM_TROPHY_KINDS, type ForgeTier } from "../systems/smelt.ts";
import {
  tryMove, tryPlace, tryUpgrade, canAfford, buildCost, upgradeCost, tierOf, countOwned, STRUCT_KEYS,
  type StructKey,
} from "../systems/building.ts";
import { townTier } from "../systems/sea.ts";
import { setActiveBonus } from "../systems/derived.ts";
import { refreshDerived } from "../entities/player.ts";
import { sound, tone } from "../systems/fxEvents.ts";
import { tell, atWorkshop } from "./actor.ts";

/** Make one `r` at the Forge. */
export function craft(g: Game, r: Recipe): boolean {
  const P = g.player;
  if (!atWorkshop(g, "forge")) { tell(g, "too far away", "#d96a5a"); return false; }
  const goldCost = r.gold ?? 0;
  // the Forge already spends materials out of your chests; its fee follows the
  // same purse, or you would be told you cannot afford what is ten feet away
  const purse = [P.bag, ...homeChests(g)];
  if (walletAcross(purse) < goldCost) { tell(g, "not enough gold", "#d96a5a"); return false; }
  if (craftAcross([P.bag, ...homeChests(g)], r)) {
    takeGoldAcross(purse, goldCost);
    tell(g, `crafted ${ITEMS[r.out].name}`, "#b9e07f");
    tone(360, 0.14, "square", 0.05);
    return true;
  }
  return false;
}

/** Put one piece of gear in the furnace. */
export function smelt(g: Game, kind: ItemKind): void {
  const P = g.player;
  if (!atWorkshop(g, "forge")) { tell(g, "too far away", "#d96a5a"); return; }
  const bags = [P.bag, ...homeChests(g)];
  const tier: ForgeTier = townTier();
  const why = smeltBlocker(bags, kind, tier);
  if (why === "no-coal") { tell(g, "no coal for the furnace", "#d96a5a"); return; }
  if (why !== null) return;
  const y = applySmelt(bags, kind, tier)!;
  giveMaterial(g, "iron", y.iron);
  giveMaterial(g, "steel", y.steel);
  const parts = [y.iron > 0 ? `${y.iron} iron` : "", y.steel > 0 ? `${y.steel} steel` : ""].filter(Boolean);
  tell(g, `smelted → ${parts.join(" + ")}`, "#b9e07f");
  sound("forge");
}

/** Backpack first, then the chests, then the floor — never nowhere. */
export function giveMaterial(g: Game, kind: ItemKind, n: number): void {
  const P = g.player;
  if (n <= 0) return;
  let left = addItem(P.bag, kind, n);
  for (const ch of homeChests(g)) { if (left <= 0) break; left = addItem(ch, kind, left); }
  if (left <= 0) return;
  placeOnGround(g.current, kind, left, P.x, P.y);
  tell(g, `${amount(kind, left)} dropped at your feet`, "#e0a06a");
}

/** Cut one Essential Gem from three DIFFERENT trophies plus coal. */
export function makeGem(g: Game): void {
  const P = g.player;
  if (!atWorkshop(g, "forge")) { tell(g, "too far away", "#d96a5a"); return; }
  if (townTier() < 3) { tell(g, "discover 3 islands first", "#d96a5a"); return; }
  const bags = [P.bag, ...homeChests(g)];
  const spent = applyGem(bags);
  if (!spent) { tell(g, `needs ${GEM_TROPHY_KINDS} different trophies + coal`, "#d96a5a"); return; }
  giveMaterial(g, "essentialGem", 1);
  tell(g, "cut an Essential Gem", "#c9a6ff");
  tone(660, 0.2, "sine", 0.06, 140);
}

/** Raise the structure the player is standing at by one tier. */
export function upgrade(g: Game, s: Structure): void {
  const P = g.player;
  // only what stands at home — a request names it, it does not bring it
  if (!homeWorld(g).structures.includes(s)) return;
  const cost = upgradeCost(s.key, tierOf(s));
  if (!cost) { tell(g, "already at the top tier", "#e0a06a"); return; }
  if (!canAfford(P.bag, cost, homeChests(g))) { tell(g, "not enough materials", "#d96a5a"); return; }
  tryUpgrade(homeWorld(g), P, s, homeChests(g));
}

/** What became of a request to build. */
export type BuildOutcome = "built" | "away" | "poor" | "blocked";

/** Build `key` on the square under world point (x, y). The touch ghost — park it with one tap,
 *  build with the second — is the client's; this is the second tap. */
export function build(g: Game, key: StructKey, x: number, y: number): BuildOutcome {
  const P = g.player;
  const home = homeWorld(g);
  if (!STRUCT_KEYS.includes(key)) return "blocked";
  if (!onHome(g)) { tell(g, "you can only build on your ship", "#e0a06a"); return "away"; }
  if (tryPlace(home, P, key, x, y, homeChests(g))) {
    // keep the max HP in step with what is owned (it was `recomputeBonuses`)
    setActiveBonus({ maxhp: 0 });
    refreshDerived(P);
    return "built";
  }
  if (!canAfford(P.bag, buildCost(key, countOwned(home, key)), homeChests(g))) {
    tell(g, "not enough materials", "#d96a5a");
    return "poor";
  }
  tell(g, "can't build here", "#e0a06a");
  return "blocked";
}

/** Carry something on deck to another place, the square under world point (x, y). */
export function rebuild(g: Game, s: Structure, x: number, y: number): BuildOutcome {
  if (!onHome(g)) { tell(g, "you can only build on your ship", "#e0a06a"); return "away"; }
  if (tryMove(homeWorld(g), g.player, s, x, y)) return "built";
  tell(g, "it can't stand here", "#e0a06a");
  return "blocked";
}
