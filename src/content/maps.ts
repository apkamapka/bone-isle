/**
 * The maps: where the ground is, what stands on it and where the ways lead.
 *
 * This file is what the RULES know about a map. How it looks is a separate
 * thing: `picture` names a drawing made from tilesets, two files in
 * public/maps/ (see gfx/ground.ts). A map without one is drawn from the letters
 * below with plain stand-in tiles, so a new map can be walked before it is
 * pretty.
 *
 * The four maps here are STAND-INS, just big enough to try every rule on.
 *
 *   ~ water    . grass    , sand     : road     = cave floor   _ planks
 *   # wall (stops walkers and arrows)           x something low in the way
 *                                                 (stops walkers only)
 *
 * Any other letter has to be in the map's `legend`; the ground under it is
 * taken from the squares beside it.
 */
import type { Dir } from "../systems/anims.ts";
import type { Element } from "../systems/elements.ts";
import type { ItemKind } from "./items.ts";
import type { MonsterKind } from "./monsters.ts";
import type { NpcKey } from "./npcs.ts";

/** Every map there is. A new one starts with a line here. */
export type WorldKey = "ship" | "port" | "isle" | "cave";
/** The player's own map: their chests stand on it and nobody else sees it. */
export const HOME: WorldKey = "ship";
/** The town: where the dead wake up. */
export const TOWN: WorldKey = "port";

/** How far a townsperson strays from their post, in tiles each way. */
export interface Beat {
  up?: number;
  right?: number;
  down?: number;
  left?: number;
}

export type Prize = ItemKind | readonly [ItemKind, number];

/**
 * Something that stands on a map.
 *
 * `look` names a sprite on the map's own drawing: `oak`, with `oak-off` for when
 * it is felled, spent, opened or awake. "none" says the drawing already shows
 * it. A portal may also be a "pad", "ladderDown", "ladderUp" or "caveMouth".
 */
export type Thing =
  | { is: "tree"; look?: string }
  | { is: "rock"; look?: string }
  | { is: "monster"; kind: MonsterKind }
  | { is: "npc"; who: NpcKey; beat?: Beat; faces?: Dir }
  | { is: "portal"; to: WorldKey; label: string; look?: string;
    /** Side of the block it covers. */
    span?: number;
    /** Shut: the sentence it answers with. */
    closed?: string }
  | { is: "burn"; el: Element; look?: string }
  | { is: "altar"; el: Element; look?: string }
  /** Opens once per character. */
  | { is: "treasure"; prize: readonly Prize[]; look?: string }
  /** Something from the build menu that is there from the start. */
  | { is: "structure"; key: "forge" | "tower" | "dummy" | "range" | "chest"; tier?: 1 | 2 | 3 }
  /** Where a new character starts. */
  | { is: "spawn" }
  /** Where the dead wake up. */
  | { is: "wake" };

export interface MapDef {
  name: string;
  /** Nothing hostile happens anywhere on it. */
  safe?: true;
  /** A room in the rock: darkness beyond its edge instead of the sea. */
  underground?: true;
  /** What is heard there; the sea, or a cave underground, without it. */
  sound?: "town" | "cave" | "sea";
  /** The drawing: public/maps/<picture>.json and .png. */
  picture?: string;
  rows: readonly string[];
  legend?: Readonly<Record<string, Thing>>;
  /** The same things by square instead of by letter, for maps made by a script. */
  things?: readonly (Thing & { x: number; y: number })[];
  /** Safe rectangles on a dangerous map: x0, y0, x1, y1, inclusive. */
  havens?: readonly (readonly [number, number, number, number])[];
}

export const MAPS: Readonly<Record<WorldKey, MapDef>> = {
  ship: {
    name: "Your Ship",
    safe: true,
    rows: [
      "~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~____________~~~~~~~",
      "~~~~~___D__G________~~~~~~",
      "~~~~_C_______________~~~~~",
      "~~~~__________________~~~~",
      "~~~__________S________~~~~",
      "~~~__________________P_~~~",
      "~~~~__________________~~~~",
      "~~~~_________________~~~~~",
      "~~~~~_______________~~~~~~",
      "~~~~~~~____________~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~",
    ],
    legend: {
      S: { is: "spawn" },
      P: { is: "portal", to: "port", label: "to the harbour" },
      C: { is: "structure", key: "chest", tier: 2 },
      D: { is: "structure", key: "dummy" },
      G: { is: "structure", key: "range" },
    },
  },
  port: {
    name: "Test Harbour",
    safe: true,
    sound: "town",
    rows: [
      "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~,,,,~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~,,,,......,,,,~~~~~~~~~~~~~",
      "~~~~~~~~~~~,...............,,~~~~~~~~~~~",
      "~~~~~~~~#####...............#####~~~~~~~",
      "~~~~~~,,#####T............T.#####,~~~~~~",
      "~~~~~,..#####...............#####,~~~~~~",
      "~~~~,.............................,~~~~~",
      "~~~~,.....a...::::::::::::....h....,~~~~",
      "~~~~,.........::c::::::t::..........~~~~",
      "~~~~,.........::::::::::::..........,~~~",
      "~~~,..:::::::::::::W:::::::::::::____I~~",
      "~~~,..:::::::::::::::::::::::::::_____~~",
      "~~~,..........::::::::::::.........,~~~~",
      "~~~~,..T......:::::::::b::..........,~~~",
      "~~~~,.........::::::::::::....T.....~~~~",
      "~~~~,..............::............T.,~~~~",
      "~~~~,....T.........::......T......,~~~~~",
      "~~~~~,......T......::...T........,~~~~~~",
      "~~~~~~~,,,......T..::.........,,,~~~~~~~",
      "~~~~~~~~~~,........::........,~~~~~~~~~~",
      "~~~~~~~~~~,........::.s.....,~~~~~~~~~~~",
      "~~~~~~~~~~~,,,,,,,.::,,,,,,,~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~____~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~____~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~____~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~_P__~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
    ],
    legend: {
      W: { is: "wake" },
      P: { is: "portal", to: "ship", label: "to your ship" },
      I: { is: "portal", to: "isle", label: "to the Test Isle" },
      s: { is: "npc", who: "sailor", beat: { up: 2, right: 2, down: 1, left: 1 } },
      a: { is: "npc", who: "armourer" },
      h: { is: "npc", who: "herbalist" },
      c: { is: "npc", who: "clerk", beat: { left: 1, right: 1 } },
      t: { is: "npc", who: "tailor", beat: { left: 1, right: 1 } },
      b: { is: "npc", who: "banker", beat: { left: 1, right: 1 } },
      T: { is: "tree" },
    },
  },
  isle: {
    name: "Test Isle",
    rows: [
      "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~,,~~~~~~~,,,,,,,~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~,,...,,,,,,,......,~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~,,,.................,,~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~,,,....................,,~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~,,.......................,,~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~,,~,,...........T..............,~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~,,,,,......T....R.......T..........,,~~~,~~~~~~~~~",
      "~~~~~~~~~,.....T..T...........T.........~~~...,,,,,,~~~~~~~~",
      "~~~~~~~~,...............T............~~~~~~~~~....,,,,~~~~~~",
      "~~~~~~~,.....T......................~~~~~~~~~~~...,,,,~~~~~~",
      "~~~~~~,..........R..............T...~~~~...~~~~.....,~~~~~~~",
      "~~~~~~,.............................~~~~.p.~~~~.....,~~~~~~~",
      "~~~~~,..............................~~~~...~~~~.....,~~~~~~~",
      "~~~~~.......1.2.3.4.5............R..~~~~~~~~~~~....,,,,~~~~~",
      "~~~~,...................r............~~~~~~~~~.p...,..,~~~~~",
      "~~~~,.................r.......w.........~~~...........,,~~~~",
      "~~~~,,.........S.......................................,,~~~",
      "~~~~,P___:::::::::::::::::.......w......................,~~~",
      "~~~~~____:::::::::::::::::::................p....T......,~~~",
      "~~~~~,....................::..........p.................~~~~",
      "~~~~~,..............#.##.#::##.##......................,~~~~",
      "~~~~~,,.............######::######.w............R......,~~~~",
      "~~~~~,,.....T.............::......................T...,~~~~~",
      "~~~~~,............r.......::.................T.......,~~~~~~",
      "~~~~~,....................::...w....................,~~~~~~~",
      "~~~~~,......R........r....::............T..........,,~~~~~~~",
      "~~~~~,..........r.........::...................i,,,~~~~~~~~~",
      "~~~~~,,,..................::.w................,,,,~~~~~~~~~~",
      "~~~~~~~,......T...........::.................,,,,~~~~~~~~~~~",
      "~~~~~~~~,,,,...,....R.....::.......w.......T,,,,~~~~~~~~~~~~",
      "~~~~~~~~~~~,,,,,..T.......::.....h...w.R...,,,,~~~~~~~~~~~~~",
      "~~~~~~~~~~~,,,,,........V.....R....F.......,,,~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~,,,,................w.h.....,,,~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~,,,,....T.....T..,,........,,,,~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~,..........,,~,,,,,...,,,,~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~,,...,,,,~~~~,~,,..,,,,~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~,,~~,~~~~~~~~~,,,,,,~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
    ],
    havens: [[4, 15, 21, 22]],
    legend: {
      S: { is: "spawn" },
      P: { is: "portal", to: "port", label: "to the harbour" },
      V: { is: "portal", to: "cave", label: "into the cave", look: "caveMouth", span: 2 },
      1: { is: "altar", el: "fire" },
      2: { is: "altar", el: "ice" },
      3: { is: "altar", el: "earth" },
      4: { is: "altar", el: "storm" },
      5: { is: "altar", el: "shadow" },
      F: { is: "burn", el: "fire" },
      T: { is: "tree" },
      R: { is: "rock" },
      r: { is: "monster", kind: "rat" },
      w: { is: "monster", kind: "wolf" },
      p: { is: "monster", kind: "spider" },
      h: { is: "monster", kind: "shaman" },
      i: { is: "monster", kind: "imp" },
    },
  },
  cave: {
    name: "Test Cave",
    underground: true,
    rows: [
      "################################",
      "################################",
      "################################",
      "###========######============###",
      "###=U======######============###",
      "###=================p========###",
      "###======================p===###",
      "###========######============###",
      "###========######======p=====###",
      "#####==##########==p=========###",
      "#####==##########=========p==###",
      "#####==##########============###",
      "#####==##############==#########",
      "#####==##############==#########",
      "#####==##############==#########",
      "#####==##############==#########",
      "####=========================###",
      "####===============F=========###",
      "####===i========w=====h=w====###",
      "####=========================###",
      "####===============w======$==###",
      "############=================###",
      "################################",
      "################################",
    ],
    legend: {
      U: { is: "portal", to: "isle", label: "back up", look: "ladderUp" },
      F: { is: "burn", el: "fire" },
      "$": { is: "treasure", prize: ["oldKey", "healthRing", ["platinumCoin", 5]] },
      w: { is: "monster", kind: "wolf" },
      p: { is: "monster", kind: "spider" },
      h: { is: "monster", kind: "shaman" },
      i: { is: "monster", kind: "imp" },
    },
  },
};
