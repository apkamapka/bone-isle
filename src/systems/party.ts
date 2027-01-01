/**
 * A party: up to four who hunt together. They share the right to a body, a copy
 * of every dungeon and the diamonds of their companions, and never hurt each
 * other.
 *
 * Every member's state points at the same party and nobody is in two. Alone in
 * the browser there is nobody to ask, so nothing here is called yet: it waits
 * for the server.
 */
import { CABIN, HOME, MAPS, type WorldKey } from "../content/maps.ts";

export const PARTY_MAX = 4;

export interface Party {
  /** Players by id, in the order they joined. The first one leads. */
  members: number[];
  /** Asked, and yet to answer. */
  asked: number[];
}

export function newParty(leader: number): Party {
  return { members: [leader], asked: [] };
}

/** Are these two the same player, or two of one party? */
export function together(p: Party | null, a: number, b: number): boolean {
  return a === b || (p !== null && p.members.includes(a) && p.members.includes(b));
}

/** The leader asks somebody in. False when it is not theirs to ask, or there is no room. */
export function invite(p: Party, by: number, who: number): boolean {
  if (p.members[0] !== by || p.members.length >= PARTY_MAX) return false;
  if (p.members.includes(who) || p.asked.includes(who)) return false;
  p.asked.push(who);
  return true;
}

/** Say yes. False for somebody nobody asked, or when the last place has gone. */
export function join(p: Party, who: number): boolean {
  if (!p.asked.includes(who) || p.members.length >= PARTY_MAX) return false;
  p.asked = p.asked.filter((id) => id !== who);
  p.members.push(who);
  return true;
}

/** Go, or be sent away by the leader. Whoever has been there longest leads next. */
export function leave(p: Party, who: number, by: number = who): boolean {
  if (!p.members.includes(who) || (by !== who && p.members[0] !== by)) return false;
  p.members = p.members.filter((id) => id !== who);
  return true;
}

/**
 * Which copy of a map this player walks into. An island is one place for
 * everybody. A dungeon marked `own` (content/maps.ts) is one per party, named
 * after its leader, so a friend asked in halfway joins the same one. A deck is
 * its owner's: ask for the owner to come aboard their ship. So is the cabin on it,
 * but nobody else ever walks in there (systems/sea.ts).
 */
export function copyOf(map: WorldKey, who: number, party: Party | null = null): string {
  if (map === HOME || map === CABIN) return `${map}:${who}`;
  return MAPS[map].own ? `${map}:${party?.members[0] ?? who}` : map;
}
