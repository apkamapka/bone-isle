/**
 * The friends list, like Tibia's VIP list: one-sided and by your own hand. Who
 * is on yours may come aboard your ship when you let friends in (systems/sea.ts),
 * and nobody gets onto it by asking.
 *
 * A friend is a character of the database: the id is what counts, because a name
 * can be given up and taken by somebody else.
 */
import { active } from "./playerState.ts";

export interface Friend {
  id: string;
  name: string;
}

export const FRIENDS_MAX = 100;

export function friends(): readonly Friend[] {
  return active().friends;
}

export function isFriend(id: string): boolean {
  return friends().some((f) => f.id === id);
}

/** False when they are on it already, or the list is full. */
export function addFriend(f: Friend): boolean {
  if (isFriend(f.id) || friends().length >= FRIENDS_MAX) return false;
  active().friends.push({ id: f.id, name: f.name });
  return true;
}

export function removeFriend(id: string): void {
  active().friends = friends().filter((f) => f.id !== id);
}

/** Read back, forgiving: a line nobody can read is left out. */
export function loadFriends(v: unknown): void {
  active().friends = [];
  for (const f of Array.isArray(v) ? (v as Partial<Friend>[]) : []) {
    if (typeof f?.id === "string" && typeof f.name === "string") addFriend({ id: f.id, name: f.name });
  }
}
