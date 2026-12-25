/**
 * Stand-in icons, until pack 5 (and pack 2 for the crystals). An item that has
 * no picture of its own gets one by what it is: what it is worn on, which
 * element it carries.
 */
import { ITEMS, type EqSlot, type ItemKind } from "../../items.ts";
import { TIER_CODE, type Element } from "../../systems/elements.ts";
import { bake } from "../pixels.ts";

/** One maker per picture, so nothing is painted before it is needed. */
const MAKE = {
  wood: () => bake([
    "..tttttt",
    ".tbbbbbt",
    "tWtbbbbt",
    ".tbbbbbt",
    "..tttttt",
  ]),
  stone: () => bake([".MMMm.", "Mmmmmm", "Mmmmmm", ".MMMM."]),
  bones: () => bake([
    "w......w",
    ".w.ww.w.",
    "..wWWw..",
    ".w.ww.w.",
    "w......w",
  ]),
  coal: () => bake([
    ".kk..",
    "kKKk.",
    "kKKKk",
    ".kkk.",
  ], { k: "#2b2b30", K: "#4a4a52" }),
  iron: () => bake([
    ".....",
    ".mmm.",
    "mMMMm",
    "mMMMm",
    ".ddd.",
  ], { m: "#9aa0a8", M: "#7b828b", d: "#4a5058" }),
  steel: () => bake([
    ".....",
    ".sss.",
    "sSHSs",
    "sSSSs",
    ".ddd.",
  ], { s: "#cfe3f2", S: "#9fc0d8", H: "#eaf6ff", d: "#5a6f80" }),
  essentialGem: () => bake([
    "..g..",
    ".gGg.",
    "gGHGg",
    ".gGg.",
    "..g..",
  ], { g: "#7a4fc0", G: "#b58aff", H: "#f0e4ff" }),
  magicEssence: () => bake([
    "..W..",
    ".WfW.",
    "WiWeW",
    ".WsW.",
    "..h..",
  ], { W: "#efe6ff", f: "#ff8a3a", i: "#7cd4ff", e: "#8ab661", s: "#ffce4a", h: "#b58aff" }),
  mushroom: () => bake([
    ".rrrrr.",
    "rrwrrwr",
    "rRrrrrR",
    "..www..",
    "..wWw..",
  ]),
  meat: () => bake([
    ".rrrr..",
    "rrrRrr.",
    "rRrrrrw",
    ".rrrr.w",
  ]),
  hpPotion: () => bake([
    "..ww..",
    "..ww..",
    ".rrrr.",
    "rrRrrr",
    "rrrrrr",
    ".rrrr.",
  ]),
  goldCoin: () => bake([
    ".ccccc.",
    "ccccCcc",
    "ccCcccc",
    "cccccCc",
    ".cCccc.",
  ]),
  platinumCoin: () => bake([
    ".mmmmm.",
    "mmmmMmm",
    "mmMmmmm",
    "mmmmmMm",
    ".mMmmm.",
  ]),
  backpack: () => bake([
    ".hhhh.",
    "hccchh",
    "hhhhhh",
    "hhcchh",
    "hhhhhh",
    "hhhhhh",
    ".hhhh.",
  ]),
  healCrystal: () => bake([
    "..ww..",
    ".wggw.",
    "wggggw",
    "gggggg",
    ".gGGg.",
    "..GG..",
  ]),
  recallCrystal: () => bake([
    "..ww..",
    ".wmmw.",
    "wmmmmw",
    "mmmmmm",
    ".mMMm.",
    "..MM..",
  ]),
  levelStone: () => bake([
    "..ccc..",
    ".cwCwc.",
    "cwCCCwc",
    "cCCCCCc",
    "cwwCwwc",
    ".cwCwc.",
    "..ccc..",
  ], { c: "#8a5a12", w: "#e3b341", C: "#fff4d0" }),
  skillStone: () => bake([
    "..bbb..",
    ".bMMMb.",
    "bmmmmmb",
    "bMMMMMb",
    "bmmmmmb",
    ".bMMMb.",
    "..bbb..",
  ], { b: "#1d4f6b", m: "#4fb6e0", M: "#eafaff" }),
  arrow: () => bake([
    ".M.",
    "MMM",
    ".b.",
    ".b.",
    "cbc",
  ]),
  steelArrow: () => bake([
    ".w.",
    "www",
    ".W.",
    ".W.",
    "cWc",
  ]),
  trainingArrow: () => bake([
    ".t.",
    ".b.",
    ".b.",
    ".b.",
    "yby",
  ]),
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
  ratTail: () => bake([
    ".ff..",
    ".fFf.",
    "..ff.",
    "..f..",
  ], { f: "#d8d2c0", F: "#f4f0e2" }),
  wolfSkin: () => bake([
    "..e..",
    ".eEe.",
    "eEEe.",
    ".eEe.",
    "..e..",
  ], { e: "#4e7a3c", E: "#7aa85c" }),
  spiderVenom: () => bake([
    "..rr.",
    ".rRr.",
    ".rR..",
    "rRr..",
    "rr...",
  ], { r: "#a8a290", R: "#ded8c4" }),
  oldKey: () => bake([".cc..", "c..c.", ".cc..", ".c...", ".cc..", ".c...", ".cc.."]),
  blessingScroll: () => bake([".wwww.", "wWWWWw", ".wCCw.", ".wwww.", ".wCCw.", "wWWWWw", ".wwww."]),
  aolAmulet: () => bake([".c....c.", "c......c", "c......c", ".c....c.", "..uuuu..", "..uUUu..", "...uu..."]),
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

/** Light, middle and dark of each element. */
const RAMP: Readonly<Record<Element, readonly [string, string, string]>> = {
  fire: ["#ffd48a", "#ff8a3a", "#a3401a"],
  ice: ["#d8f4ff", "#7cd4ff", "#2f6f96"],
  earth: ["#cfe0a8", "#8ab661", "#42602c"],
  storm: ["#fff0b0", "#ffce4a", "#8a6410"],
  shadow: ["#ded0ff", "#b58aff", "#4c2f7a"],
};

/** A crystal by form and tier: bigger is stronger. */
const FORM: Readonly<Record<string, readonly (readonly string[])[]>> = {
  Shard: [
    ["..a...", ".aba..", ".abb..", "..bc..", "...c.."],
    [".aa...", "abba..", "abbb..", ".bbc..", "..cc.."],
    [".aaa..", "abbba.", "abbbb.", "abbbc.", ".bccc."],
  ],
  Burst: [
    ["..aa..", ".abba.", ".abbc.", "..cc.."],
    [".aaaa.", "abbbba", "abbbbc", ".accc."],
    ["a.aa.a", ".abba.", "abbbbc", "abbbbc", ".accc.", "c....c"],
  ],
  Nova: [
    [".aaa.", "a...b", "a.a.b", "b...c", ".bcc."],
    [".aaaa.", "a....b", "a.ab.b", "b.bc.c", "b....c", ".bccc."],
    ["..aaaa..", ".a....b.", "a..aa..b", "a.abba.b", "b.bccb.c", "b..cc..c", ".b....c.", "..bccc.."],
  ],
  Wave: [
    ["a..a..", "ba.ba.", ".b..b."],
    ["a..a..", "ba.ba.", ".b..b.", "a..a..", "cb.cb."],
    ["a..a..a.", "ba.ba.ba", ".b..b..b", "a..a..a.", "ba.ba.ba", ".c..c..c"],
  ],
  Rune: [
    [".ccc.", "cbbbc", "cbabc", "cbbbc", ".ccc."],
    [".cccc.", "cbbbbc", "cbaabc", "cbaabc", "cbbbbc", ".cccc."],
    ["..cccc..", ".cbbbbc.", "cbbaabbc", "cbaaaabc", "cbaaaabc", "cbbaabbc", ".cbbbbc.", "..cccc.."],
  ],
  Arrow: [["....ab", "...abW", "..aWW.", ".WW...", "WW...."]],
};

/** The utility runes borrow an element's colours. */
const RUNES: Readonly<Record<string, readonly [Element, number]>> = {
  healRune: ["earth", 1], hasteRune: ["storm", 1], mireRune: ["ice", 2], aegisRune: ["ice", 0], furyRune: ["fire", 1],
};

function elemental(form: string, tier: number, el: Element): HTMLCanvasElement {
  const maps = FORM[form];
  const [a, b, c] = RAMP[el];
  return bake(maps[Math.min(tier, maps.length - 1)], { a, b, c, W: "#bdb59c" });
}

function make(kind: ItemKind): HTMLCanvasElement {
  const own = (MAKE as Partial<Record<ItemKind, () => HTMLCanvasElement>>)[kind];
  if (own) return own();
  const rune = RUNES[kind];
  if (rune) return elemental("Rune", rune[1], rune[0]);
  for (const el of Object.keys(TIER_CODE) as Element[]) {
    const tier = TIER_CODE[el].findIndex((code) => kind.startsWith(`${el}${code}`));
    if (tier >= 0) return elemental(kind.slice(el.length + TIER_CODE[el][tier].length), tier, el);
  }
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
