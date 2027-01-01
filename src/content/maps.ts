/**
 * The maps: where the ground is, what stands on it and where the ways lead.
 *
 * This file is what the RULES know about a map. How it looks is a separate
 * thing: `picture` names a drawing made from tilesets, two files in
 * public/maps/ (see gfx/ground.ts). A map without one is drawn from the letters
 * below with plain stand-in tiles, so a new map can be walked before it is
 * pretty.
 *
 * The first island, all that lies under it and the deck of the ship are built by
 * scripts (tools/isle/), which write their letters and everything on them to
 * maps/*.json. The small maps written out here are STAND-INS, just big enough to
 * try every rule on.
 *
 *   ~ water    . grass    , sand     : road     = cave floor   _ planks
 *   # wall (stops walkers and arrows)           v a chasm (stops walkers only)
 *   something low in the way (stops walkers only): x on grass, ; on sand,
 *   % on a road, * on cave floor, + on planks
 *
 * Any other letter has to be in the map's `legend`; the ground under it is
 * taken from the squares beside it.
 */
import type { Dir } from "../systems/anims.ts";
import type { Element } from "../systems/elements.ts";
import type { BarrierKind } from "./barriers.ts";
import type { DiamondKey } from "./companions.ts";
import type { ItemKind } from "./items.ts";
import type { MonsterKind } from "./monsters.ts";
import type { NpcKey } from "./npcs.ts";
import type { PieceKey } from "./sea.ts";
import cabinFile from "./maps/cabin.json";
import depthsFile from "./maps/depths.json";
import kingdomFile from "./maps/kingdom.json";
import mineFile from "./maps/mine.json";
import sewersFile from "./maps/sewers.json";
import shipFile from "./maps/ship.json";
import throneFile from "./maps/throne.json";
import townFile from "./maps/town.json";

/** Every map there is. A new one starts with a line here. An island a ship can
 *  come to has a line in sea.ts too. */
export type WorldKey = "ship" | "cabin" | "town" | "sewers" | "depths" | "kingdom" | "throne" | "mine" | "isle" | "cave" | "dark" | "hidden";
/** The player's own map: the deck of their ship. */
export const HOME: WorldKey = "ship";
/** The cabin on that deck, with the depot in it. Its owner's alone: whoever they
 *  have let aboard stays on deck (systems/sea.ts). */
export const CABIN: WorldKey = "cabin";
/** The island with the town: where the dead wake up. */
export const TOWN: WorldKey = "town";
/** Where the ship's gangway leads: whatever island it lies at. */
export type WayTo = WorldKey | "shore";

/** How far a townsperson strays from their post, in tiles each way. */
export interface Beat {
  up?: number;
  right?: number;
  down?: number;
  left?: number;
}

/** What a one-time chest holds: things for the backpack, and things that belong
 *  to the character at once. */
export type Prize =
  | ItemKind
  | readonly [ItemKind, number]
  /** A piece of the map to Xebeka. */
  | { chart: PieceKey }
  /** A companion, for whoever has none yet. */
  | { companion: true }
  | { diamond: DiamondKey }
  /** One more socket for diamonds. */
  | { socket: true };

/**
 * Something that stands on a map.
 *
 * `look` names a sprite on the map's own drawing: `oak`, with `oak-off` for when
 * it is felled, spent, opened or awake. "none" says the drawing already shows
 * it. A portal may also be a "pad", "ladderDown", "ladderUp" or "caveMouth".
 */
export type Thing =
  | { is: "tree"; look?: string }
  /** Gives stone, or this instead. */
  | { is: "rock"; gives?: ItemKind; look?: string }
  | { is: "monster"; kind: MonsterKind }
  | { is: "npc"; who: NpcKey; beat?: Beat; faces?: Dir }
  | { is: "portal"; to: WayTo; label: string; look?: string;
    /** Side of the block it covers. */
    span?: number;
    /** Two ways with the same link lead to one another, when two maps have more
     *  than one between them. */
    link?: string;
    /** Shut: the sentence it answers with. */
    closed?: string }
  /** The end of a pier, where the player's ship lies and takes them aboard.
   *  `ship` is the square its near end floats on, counted from here: to the
   *  right of the pier with a positive first number, to the left with a negative. */
  | { is: "pier"; ship: readonly [number, number]; look?: string }
  | { is: "burn"; el: Element; look?: string }
  | { is: "altar"; el: Element; look?: string }
  /** An obstacle one element clears (barriers.ts). A pillar opens the gates that
   *  share its `id`, and a gust carries to the other gust with its `id`. */
  | { is: "barrier"; kind: BarrierKind; id?: string; look?: string }
  /** Opens once per character; `locked` with a key, which stays in the lock, or
   *  `guarded`: not while one of these creatures is alive on the map. `loose` is no
   *  chest but the thing itself, a heap of gold or a purse: it stops nobody, and
   *  whoever has taken it does not see it any more. */
  | { is: "treasure"; prize: readonly Prize[]; locked?: ItemKind; guarded?: MonsterKind; loose?: boolean; look?: string }
  /** A workshop of the town, the depot in the cabin, or something from the build
   *  menu that is there from the start. */
  | { is: "structure"; key: "forge" | "tower" | "depot" | "dummy" | "range" | "chest"; tier?: 1 | 2 | 3; look?: string }
  /** Where a new character starts. */
  | { is: "spawn" }
  /** Where the dead wake up. */
  | { is: "wake" };

/** What the sky can do besides being clear. */
export type Weather = "rain" | "storm" | "fog" | "snow" | "leaves";

/** The sky over a map. Without one the day simply flows, always clear. */
export interface MapSky {
  /** The hour stands still: it is always night here, or always day, as in a room
   *  with its lamps lit. */
  time?: "day" | "night";
  /** What share of the time each weather takes, 0 to 1. The rest is clear. */
  weather?: Readonly<Partial<Record<Weather, number>>>;
}

export interface MapDef {
  name: string;
  /** Nothing hostile happens anywhere on it. */
  safe?: true;
  /** A room in the rock: darkness beyond its edge instead of the sea, and no sky. */
  underground?: true;
  /** Players may fight each other here. */
  pvp?: true;
  /** Every party gets a copy of its own, so nobody queues for a boss. */
  own?: true;
  sky?: MapSky;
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
  /** Parts of it with a name of their own, shown to whoever walks in: the same
   *  kind of rectangles. Where two overlap, the first one counts. */
  places?: readonly (readonly [name: string, x0: number, y0: number, x1: number, y1: number])[];
}

/** What a script wrote down about a map it built. */
const built = (file: unknown): Pick<MapDef, "picture" | "rows" | "legend" | "things" | "havens" | "places"> => file as MapDef;

export const MAPS: Readonly<Record<WorldKey, MapDef>> = {
  ship: {
    name: "Your Ship",
    safe: true,
    ...built(shipFile),
  },
  cabin: { name: "Your Cabin", safe: true, sky: { time: "day" }, sound: "sea", ...built(cabinFile) },
  town: {
    name: "Lantern Isle",
    ...built(townFile),
    sound: "town",
    sky: { weather: { rain: 0.12, fog: 0.06, storm: 0.04 } },
  },
  sewers: { name: "Old Town Sewers", underground: true, ...built(sewersFile) },
  depths: { name: "Flooded Depths", underground: true, ...built(depthsFile) },
  kingdom: { name: "Rat Kingdom", underground: true, ...built(kingdomFile) },
  throne: { name: "Hall of the Rat King", underground: true, own: true, ...built(throneFile) },
  mine: { name: "Old Mine", underground: true, ...built(mineFile) },
  isle: {
    name: "Test Isle",
    sky: { weather: { rain: 0.2, leaves: 0.15, storm: 0.05 } },
    rows: [
      "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~,....L,G,L..vvvv..$.,~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~,.....,#,..YvvvvY..,~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~B~~~~~~~~~~~~~~~~~~~~,,~~~~~~~,,,,,,,~~~~~~~~~~~~~~~~~~~",
      "~~~,..,~~~~~~~~~~~~~~~,,...,,,,,,,......,~~~~~~~~~~~~~~~~~~~",
      "~~,....H....,~~~~~~~,,,.................,,~~~~~~~~~~~~~~~~~~",
      "~~~,..,~,..,~~~~~~,,,....................,,~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~O~~~~~~,,.......................,,~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~O~,,~,,...........T..............,~~~~~~~~~~~~~~~~",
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
      "~~~~~P___:::::::::::::::::.......w......................,~~~",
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
      P: { is: "pier", ship: [-1, 2] },
      V: { is: "portal", to: "cave", label: "into the cave", look: "caveMouth", span: 2 },
      1: { is: "altar", el: "fire" },
      2: { is: "altar", el: "ice" },
      3: { is: "altar", el: "earth" },
      4: { is: "altar", el: "storm" },
      5: { is: "altar", el: "shadow" },
      O: { is: "barrier", kind: "ford" },
      H: { is: "barrier", kind: "thorns" },
      B: { is: "barrier", kind: "boulder" },
      L: { is: "barrier", kind: "pillar", id: "gate" },
      G: { is: "barrier", kind: "gate", id: "gate" },
      Y: { is: "barrier", kind: "gust", id: "chasm" },
      "$": { is: "treasure", locked: "oldKey", prize: [{ chart: "dark" }, { companion: true }, { diamond: "white" }] },
      F: { is: "burn", el: "fire" },
      T: { is: "tree" },
      R: { is: "rock" },
      r: { is: "monster", kind: "rat" },
      w: { is: "monster", kind: "wolf" },
      p: { is: "monster", kind: "spider" },
      h: { is: "monster", kind: "boar" },
      i: { is: "monster", kind: "darkSpider" },
    },
  },
  cave: {
    name: "Test Cave",
    underground: true,
    own: true,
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
      h: { is: "monster", kind: "darkRat" },
      i: { is: "monster", kind: "darkSpider" },
    },
  },
  dark: {
    name: "Dark Test Isle",
    sky: { time: "night", weather: { fog: 0.35, rain: 0.2, storm: 0.15 } },
    rows: [
      "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~,,,,,,,~~~~~~~~~~~~~~~",
      "~~~~~~~~~~,,,,.......,,,,,,~~~~~~~~~",
      "~~~~~~~~,,......T.........,,,~~~~~~~",
      "~~~~~~~,....T......p......T..,,~~~~~",
      "~~~~~~,........T.......T.......,~~~~",
      "~~~~~~,..T.........T.......w....,~~~",
      "~~~~~,.......########............,~~",
      "~~~~~,....T..#......#...T....T...,~~",
      "~~~~~,.......#..$...#............,~~",
      "~~~~~,..T....#......#......p.....,~~",
      "~~~~~,.......###..###...........,~~~",
      "~~~~~~,.........::.......T......,~~~",
      "~~~~~~,....T....::...h..........,~~~",
      "~~~~~~~,........::.........T..,,~~~~",
      "~~~~~~~,,.......::......w.....,~~~~~",
      "~~~~~~~~,.......::...T.......,~~~~~~",
      "~~~~~~~~~,......::...........,~~~~~~",
      "~~~~~~~~~~,,....F:.....,,,,,,~~~~~~~",
      "~~~~~~~~~~~~,...::....,~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~,,,::,,,,~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~__~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~__~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~_P~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
    ],
    havens: [[13, 20, 21, 24]],
    legend: {
      P: { is: "pier", ship: [1, 0] },
      "$": { is: "treasure", prize: [["hiddenScrap", 1], { diamond: "blue" }, { socket: true }] },
      F: { is: "burn", el: "fire" },
      T: { is: "tree" },
      w: { is: "monster", kind: "wolf" },
      p: { is: "monster", kind: "spider" },
      h: { is: "monster", kind: "darkBat" },
    },
  },
  hidden: {
    name: "Hidden Test Isle",
    pvp: true,
    sky: { weather: { rain: 0.1, storm: 0.05 } },
    rows: [
      "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~,,,,,,,,~~~~~~~~~~~~",
      "~~~~~~~,,,........,,,~~~~~~~~~",
      "~~~~~~,...T....T.....,,,~~~~~~",
      "~~~~~,,.......i.........,~~~~~",
      "~~~~~,...T........T......,~~~~",
      "~~~~~,........$........T.,~~~~",
      "~~~~~,....h........h.....,~~~~",
      "~~~~~,,..................,~~~~",
      "~~~~~~,...T.....i....T..,~~~~~",
      "~~~~~~,,...............,,~~~~~",
      "~~~~~~~~,,..T.......,,,~~~~~~~",
      "~~~~~~~~~~,,......,,~~~~~~~~~~",
      "~~~~~~~~~~~~,,::,,~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~__~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~_P~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
    ],
    havens: [[12, 13, 17, 16]],
    legend: {
      P: { is: "pier", ship: [1, 0] },
      "$": { is: "treasure", prize: [{ diamond: "red" }, { socket: true }, ["platinumCoin", 20]] },
      T: { is: "tree" },
      h: { is: "monster", kind: "darkRat" },
      i: { is: "monster", kind: "darkSpider" },
    },
  },
};
