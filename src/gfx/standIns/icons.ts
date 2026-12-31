/**
 * Stand-in icons of the gear, until the equipment packs: one for every place it is
 * worn on. Whatever else has no picture is a plain box.
 */
import { ITEMS, type EqSlot, type ItemKind } from "../../items.ts";
import { bake } from "../pixels.ts";

/** Bows: the one thing in a hand that is not a sword. */
const MAKE = {
  testBow1: () => bake([
    ".hh.",
    "h..M",
    "h..M",
    "h..M",
    "h..M",
    ".hh.",
  ]),
  testBow2: () => bake([
    ".hh..",
    "h..M.",
    "h..M.",
    "h.cM.",
    "h..M.",
    "h..M.",
    ".hh..",
  ]),
} satisfies Partial<Record<ItemKind, () => HTMLCanvasElement>>;

/** Gear, and the empty slots it goes in. */
const WORN: Readonly<Record<EqSlot, () => HTMLCanvasElement>> = {
  head: () => bake(["..mmmm..", ".mmmmmm.", ".mMmmMm.", ".mmmmmm.", "..m..m.."]),
  amulet: () => bake([".c....c.", "c......c", "c......c", ".c....c.", "..cCCc..", "...cc..."]),
  ring: () => bake(["..cccc..", ".c....c.", ".c....c.", "..cccc.."]),
  body: () => bake(["m.mmmm.m", "mmmmmmmm", ".mMmmMm.", ".mmmmmm.", ".mmmmmm."]),
  shield: () => bake([".mmmmmm.", ".mMmmMm.", ".mmmmmm.", "..mmmm..", "...mm..."]),
  legs: () => bake([".pppppp.", ".pp..pp.", ".pp..pp.", ".pp..pp."]),
  boots: () => bake(["..b.....", "..b.....", "..bbb...", "..bbbb.."]),
  weapon: () => bake(["..m", ".mm", ".m.", "mm.", "kk.", ".b."]),
};

function make(kind: ItemKind): HTMLCanvasElement {
  const own = (MAKE as Partial<Record<ItemKind, () => HTMLCanvasElement>>)[kind];
  if (own) return own();
  const slot = ITEMS[kind].slot;
  return slot ? WORN[slot]() : bake(["mmmm", "mMMm", "mMMm", "mmmm"]);
}

const made = new Map<string, HTMLCanvasElement>();
const once = (key: string, fn: () => HTMLCanvasElement): HTMLCanvasElement => {
  let c = made.get(key);
  if (!c) made.set(key, c = fn());
  return c;
};

export function standInIcon(kind: ItemKind): HTMLCanvasElement {
  return once(kind, () => make(kind));
}

/** The faint outline in an empty equipment slot. */
export function standInSlot(slot: EqSlot): HTMLCanvasElement {
  return once(`slot-${slot}`, WORN[slot]);
}
