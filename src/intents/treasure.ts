/** Opening a one-time chest. It pays every character once, and stays empty. */
import type { Game } from "../game.ts";
import { ITEMS, amount, bagCount, removeItem } from "../items.ts";
import { DIAMONDS } from "../content/companions.ts";
import type { Prize } from "../content/maps.ts";
import type { ItemKind } from "../content/items.ts";
import { mobName } from "../entities/monsters.ts";
import type { Structure } from "../world/types.ts";
import { gainDiamond, gainSocket, offerCompanion } from "../systems/companion.ts";
import { gainPiece } from "../systems/sea.ts";
import { saveNow } from "../systems/persist.ts";
import { showWindow, sound } from "../systems/fxEvents.ts";
import { tell, structInReach } from "./actor.ts";
import { handOver } from "./ground.ts";

/** What this chest is remembered as in the save. */
export function treasureId(g: Game, s: Structure): string {
  return `treasure:${g.current.key}:${s.tx},${s.ty}`;
}

export function treasureOpened(g: Game, s: Structure): boolean {
  return g.opened.includes(treasureId(g, s));
}

/** The things of a prize list that go into the backpack. */
function goods(prize: readonly Prize[]): (readonly [ItemKind, number])[] {
  return prize.flatMap((p): (readonly [ItemKind, number])[] =>
    (typeof p === "string" ? [[p, 1]] : "length" in p ? [p] : []));
}

/** Hand over one prize. Its name, or null when it was worth nothing any more. */
function give(g: Game, p: Prize): string | null {
  if (typeof p === "string" || "length" in p) {
    const [kind, n] = goods([p])[0];
    handOver(g, kind, n);
    return amount(kind, n);
  }
  if ("chart" in p) {
    if (!gainPiece(p.chart)) return null;
    sound("paper");
    showWindow("map");
    return "a piece of the sea map";
  }
  if ("companion" in p) {
    if (!offerCompanion()) return null;
    showWindow("companion");
    return "a friend for life";
  }
  if ("diamond" in p) return gainDiamond(p.diamond) ? `a ${DIAMONDS[p.diamond].name}` : null;
  return gainSocket() ? "a socket for one more diamond" : null;
}

export function openTreasure(g: Game, s: Structure): void {
  const P = g.player;
  if (s.key !== "treasure" || !g.current.structures.includes(s) || !structInReach(g, s)) return;
  if (treasureOpened(g, s)) {
    // What lay there loose is gone: there is nothing to say about it.
    if (!s.loose) tell(g, "the chest is empty", "#bdb59c");
    return;
  }
  if (s.locked && bagCount(P.bag, s.locked) <= 0) {
    tell(g, `locked: it takes the ${ITEMS[s.locked].name}`, "#e0a06a");
    return;
  }
  if (s.guarded && g.current.monsters.some((m) => m.kind === s.guarded && m.hp > 0)) {
    tell(g, `not while the ${mobName(s.guarded)} is watching`, "#e0a06a");
    return;
  }
  const prize = s.prize ?? [];
  // Something that must never be lost does not get left on the ground.
  if (goods(prize).some(([k]) => ITEMS[k].bound) && !P.bag.includes(null)) {
    tell(g, "make room in your backpack first", "#e0a06a");
    return;
  }
  if (s.locked) removeItem(P.bag, s.locked, 1);
  g.opened.push(treasureId(g, s));
  const parts = prize.map((p) => give(g, p)).filter((x): x is string => x !== null);
  tell(g, parts.length ? `You have found ${parts.join(", ").replace(/, ([^,]*)$/, " and $1")}.` : "the chest is empty", "#ffe9a8");
  sound(s.loose ? "coins" : "reward");
  saveNow(g);
}
