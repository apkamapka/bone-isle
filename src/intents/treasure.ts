/** Opening a one-time chest. It pays every character once, and stays empty. */
import type { Game } from "../game.ts";
import { ITEMS, addItem, itemWeight } from "../items.ts";
import type { Prize } from "../content/maps.ts";
import type { ItemKind } from "../content/items.ts";
import type { Structure } from "../world/types.ts";
import { freeCap } from "../entities/player.ts";
import { saveNow } from "../systems/persist.ts";
import { sound } from "../systems/fxEvents.ts";
import { tell, structInReach } from "./actor.ts";
import { dropToGround } from "./ground.ts";

/** What this chest is remembered as in the save. */
export function treasureId(g: Game, s: Structure): string {
  return `treasure:${g.current.key}:${s.tx},${s.ty}`;
}

export function treasureOpened(g: Game, s: Structure): boolean {
  return g.opened.includes(treasureId(g, s));
}

const split = (p: Prize): readonly [ItemKind, number] => (typeof p === "string" ? [p, 1] : p);

export function openTreasure(g: Game, s: Structure): void {
  const P = g.player;
  if (s.key !== "treasure" || !g.current.structures.includes(s) || !structInReach(g, s)) return;
  if (treasureOpened(g, s)) { tell(g, "the chest is empty", "#bdb59c"); return; }
  const prizes = (s.prize ?? []).map(split);
  // Something that must never be lost does not get left on the ground.
  if (prizes.some(([k]) => ITEMS[k].bound) && !P.bag.includes(null)) {
    tell(g, "make room in your backpack first", "#e0a06a");
    return;
  }
  g.opened.push(treasureId(g, s));
  const parts: string[] = [];
  for (const [kind, n] of prizes) {
    const left = freeCap(P) >= itemWeight(kind, n) || ITEMS[kind].bound ? addItem(P.bag, kind, n) : n;
    if (left > 0) dropToGround(g, kind, left);
    parts.push(n > 1 ? `${n} ${ITEMS[kind].name}` : ITEMS[kind].name);
  }
  tell(g, `You have found ${parts.join(" and ")}.`, "#ffe9a8");
  sound("reward");
  saveNow(g);
}
