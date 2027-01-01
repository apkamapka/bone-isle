/** Container addressing: Every place an item can sit — the worn backpack, a Storage Chest, a
 *  corpse, a pack lying on the floor, and any pack nested inside any of those — gets ONE kind of
 *  address. */
import { contentsOf, isContainer } from "../items.ts";
import type { Bag, ItemStack } from "../items.ts";
import type { GroundItem, World } from "../world/types.ts";
import { corpseById, groundById, structureById } from "../world/entities.ts";
import { depotRoom } from "./building.ts";

export type ContainerRef =
  /** The slots inside the backpack the player is wearing. */
  | { c: "bag" }
  /** What is in one Storage Chest or in the depot, by entity id. */
  | { c: "stash"; id: number }
  /** A lootable body, by entity id. */
  | { c: "corpse"; id: number }
  /** A container lying loose on the ground — the loot bag — by entity id. */
  | { c: "ground"; id: number }
  /** A bag held OUTSIDE the world for the length of one operation. */
  | { c: "loose"; slots: Bag }
  /** A container occupying slot `i` of another container. */
  | { c: "nested"; via: ContainerRef; i: number };

/** The address a nested chain ultimately hangs from. */
export type BaseRef = Exclude<ContainerRef, { c: "nested" }>;

export function baseOf(ref: ContainerRef): BaseRef {
  let r = ref;
  while (r.c === "nested") r = r.via;
  return r;
}

/** Is this container on the player, or out in the world? */
export function rootOf(ref: ContainerRef): "player" | "world" {
  return baseOf(ref).c === "bag" ? "player" : "world";
}

/** Structural equality — refs are rebuilt every frame, never held. */
export function sameRef(a: ContainerRef, b: ContainerRef): boolean {
  if (a.c !== b.c) return false;
  switch (a.c) {
    case "bag": return true;
    case "stash":
    case "corpse":
    case "ground": return a.id === (b as { id: number }).id;
    // A loose bag is only ever equal to itself, and only within the one
    // statement that made it — hence identity, which is all it can be.
    case "loose": return a.slots === (b as { slots: Bag }).slots;
    case "nested": {
      const o = b as { via: ContainerRef; i: number };
      return a.i === o.i && sameRef(a.via, o.via);
    }
  }
}

/** Is `inner` the same container as `outer`, or somewhere inside it? */
export function isInside(inner: ContainerRef, outer: ContainerRef): boolean {
  let r: ContainerRef = inner;
  for (;;) {
    if (sameRef(r, outer)) return true;
    if (r.c !== "nested") return false;
    r = r.via;
  }
}

/** Depth of nesting: 0 for a window's own container, 1 for a pack inside it. */
export function depthOf(ref: ContainerRef): number {
  let n = 0;
  let r = ref;
  while (r.c === "nested") { n++; r = r.via; }
  return n;
}

/** How deep packs may be nested. Not a rule the player will ever meet by accident — it exists so a
 *  corrupt save or a stray bug cannot hand the resolver an infinite chain to walk. */
export const MAX_NEST_DEPTH = 6;

/** What `slotsOf` needs from the outside world to resolve a base address. */
export interface RefWorld {
  /** The worn backpack's slots (an empty frozen array when bagless). */
  bag: Bag;
  /** The world the character is standing in: bodies and loose stacks. */
  world: World;
  /** Home, where the Storage Chests stand — consulted from anywhere. */
  home: World;
}

/** The slots a ref points at, or null when the address has gone stale — the corpse rotted, the pack
 *  was picked up, the chest was demolished. Callers must treat null as "that window is gone", never
 *  as "empty". */
export function slotsOf(ref: ContainerRef, w: RefWorld): Bag | null {
  switch (ref.c) {
    case "bag": return w.bag;
    case "stash": {
      const s = structureById(w.world, ref.id, w.home);
      return s?.inv ? (s.key === "depot" ? depotRoom(s.inv) : s.inv) : null;
    }
    case "corpse": return corpseById(w.world, ref.id)?.items ?? null;
    case "loose": return ref.slots;
    case "ground": {
      const gi = groundById(w.world, ref.id);
      if (!gi || !isContainer(gi.kind)) return null;
      // the GroundItem is not an ItemStack, so borrow one to size the slots
      const shim: ItemStack = { kind: gi.kind, n: 1, items: gi.items };
      const slots = contentsOf(shim);
      if (slots) gi.items = slots;
      return slots;
    }
    case "nested": {
      if (depthOf(ref) > MAX_NEST_DEPTH) return null;
      const parent = slotsOf(ref.via, w);
      if (!parent) return null;
      const st = parent[ref.i];
      if (!st || !isContainer(st.kind)) return null;
      return contentsOf(st);
    }
  }
}

/** The stack a nested ref names, or null. Used to title a window. */
export function stackAt(ref: ContainerRef, w: RefWorld): ItemStack | null {
  if (ref.c !== "nested") return null;
  const parent = slotsOf(ref.via, w);
  return parent ? parent[ref.i] ?? null : null;
}

/** Does this loose stack tidy itself away after its hour on the floor? */
export function groundDecays(gi: GroundItem): boolean {
  return !isContainer(gi.kind);
}
