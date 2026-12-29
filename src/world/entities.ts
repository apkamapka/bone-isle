/** A number for every creature, body, stack, person and building, so that anything can be pointed
 *  at without holding on to it: a mark, a request, one day a message from a server. Handed out
 *  fresh on every load, so it is never saved. Lookups scan the list: the longest one is a map's
 *  creatures, and a second index would only drift out of step. */
import type { Barrier, Corpse, GroundItem, Monster, Npc, Structure, World } from "./types.ts";

let counter = 0;

/** A fresh id. Never zero, so `id ?? 0` and falsy checks cannot pass for one. */
export function nextEntityId(): number {
  return ++counter;
}

/** Find the entity with this id, or undefined if it is gone. */
export function byId<T extends { id: number }>(list: readonly T[], id: number): T | undefined {
  for (const e of list) if (e.id === id) return e;
  return undefined;
}

/** Typed shorthands, so a call site cannot search the wrong list. */
export const monsterById = (w: World, id: number): Monster | undefined => byId(w.monsters, id);
export const corpseById = (w: World, id: number): Corpse | undefined => byId(w.corpses, id);
export const groundById = (w: World, id: number): GroundItem | undefined => byId(w.ground, id);
export const barrierById = (w: World, id: number): Barrier | undefined => byId(w.barriers, id);
export const npcById = (w: World, id: number): Npc | undefined => byId(w.npcs, id);

/** A structure, looked up in `w` and then in `home`. */
export function structureById(w: World, id: number, home?: World): Structure | undefined {
  return byId(w.structures, id) ?? (home && home !== w ? byId(home.structures, id) : undefined);
}
