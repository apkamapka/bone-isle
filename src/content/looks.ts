/**
 * Which pictures each character wears.
 *
 * A look is one sheet in public/actors/, made from a sprite pack by
 * tools/pack_actors.py: every animation the character has, one under another in
 * the order idle, walk, attack, shoot, cast, super (four rows each: up, right,
 * down, left) and death (one row). `anims` lists the ones it has.
 *
 * Without `file` a look is a STAND-IN drawn by code in that very same layout
 * (gfx/standIns/actors.ts), so putting the real picture in is one line. The
 * companions still are, until pack 9.
 */
import type { AnimName, OwnTime } from "../systems/anims.ts";
import type { OutfitZone } from "./outfits.ts";
import type { StandIn } from "../gfx/standIns/actors.ts";

export interface LookDef extends OwnTime {
  /** The sheet: public/actors/<file>.png. */
  file?: string;
  /** Side of one frame, in px. 64 unless the pack says otherwise. */
  frame?: number;
  /** Side of the frames of an animation that needs more room than the others. */
  sizes?: Partial<Record<AnimName, number>>;
  /** Ground covered by one stride, in px, when it is not a grown man's. */
  stride?: number;
  /** Height of the figure itself, in px: where the name and the life bar go. */
  tall?: number;
  anims: readonly AnimName[];
  /** Frame counts that differ from the usual ones (systems/anims.ts). */
  frames?: Partial<Record<AnimName, number>>;
  /** The shades in the picture that each dye replaces, the main one first.
   *  They must appear nowhere else on the figure. */
  dye?: Readonly<Record<OutfitZone, readonly string[]>>;
  /** What the code draws while there is no file. */
  stand?: StandIn;
}

const HERO = ["idle", "walk", "attack", "shoot", "cast", "death"] as const;
const BEAST = ["idle", "walk", "attack", "death"] as const;
const FOLK = ["idle", "walk"] as const;
/** A companion's `cast` is it using its power. */
const PET = ["idle", "walk", "cast", "death"] as const;

type Shades = readonly [main: string, light: string, dark: string, darkest: string];
/** One of the four outfits: the shades of the hair and of the three parts of the clothes. */
const hero = (file: string, tall: number, hair: Shades, primary: Shades, secondary: Shades, shoes: Shades): LookDef =>
  ({ file, tall, anims: HERO, dye: { hair, primary, secondary, shoes } });
/** Townsfolk stroll, so their feet can keep to the ground they cover. */
const folk = (file: string, tall: number, stride: number): LookDef => ({ file, tall, stride, anims: FOLK });
const beast = (file: string, tall: number, stride: number): LookDef => ({ file, tall, stride, anims: BEAST });

const TABLE = {
  sailorMan: hero("sailor-man", 48,
    ["#a05230", "#cc8050", "#703222", "#421c18"], ["#365494", "#5e84be", "#223466", "#141c3e"],
    ["#d2b88e", "#f0deb8", "#a48662", "#70543c"], ["#c83632", "#ec6a56", "#941e28", "#5a101c"]),
  sailorWoman: hero("sailor-woman", 45,
    ["#3e3e56", "#626682", "#262436", "#14121e"], ["#365494", "#5e84be", "#223466", "#141c3e"],
    ["#d2b88e", "#f0deb8", "#a48662", "#70543c"], ["#c83632", "#ec6a56", "#941e28", "#5a101c"]),
  knightMan: hero("knight-man", 48,
    ["#d6682c", "#f69e56", "#a4401c", "#682214"], ["#a6283a", "#ce5258", "#76162e", "#460c20"],
    ["#464e68", "#68728c", "#2e3248", "#1c1e2e"], ["#e8b446", "#fee48c", "#b67a24", "#764616"]),
  knightWoman: hero("knight-woman", 46,
    ["#804e32", "#ae764c", "#543024", "#2e1a18"], ["#a6283a", "#ce5258", "#76162e", "#460c20"],
    ["#464e68", "#68728c", "#2e3248", "#1c1e2e"], ["#e8b446", "#fee48c", "#b67a24", "#764616"]),
  archerMan: hero("archer-man", 53,
    ["#804e32", "#ae764c", "#543024", "#2e1a18"], ["#446c86", "#749eb0", "#2a4660", "#18283c"],
    ["#c8baaa", "#f0e6ce", "#92868a", "#5c5262"], ["#e87e2c", "#fcb460", "#b8501a", "#782c12"]),
  archerWoman: hero("archer-woman", 51,
    ["#e2b454", "#fce292", "#b47e34", "#7a4c22"], ["#446c86", "#749eb0", "#2a4660", "#18283c"],
    ["#c8baaa", "#f0e6ce", "#92868a", "#5c5262"], ["#e87e2c", "#fcb460", "#b8501a", "#782c12"]),
  mageMan: hero("mage-man", 55,
    ["#c2cad6", "#eef2f4", "#8e96ac", "#5c627a"], ["#6040a4", "#8e6ece", "#3e2674", "#241448"],
    ["#e2d2c8", "#faf4e6", "#b8a0a2", "#7a6270"], ["#e8b446", "#fee48c", "#b67a24", "#764616"]),
  mageWoman: hero("mage-woman", 54,
    ["#389496", "#78ccc0", "#1e626e", "#123a48"], ["#6040a4", "#8e6ece", "#3e2674", "#241448"],
    ["#e2d2c8", "#faf4e6", "#b8a0a2", "#7a6270"], ["#e8b446", "#fee48c", "#b67a24", "#764616"]),

  oldSailor: folk("old-sailor", 45, 12),
  shipwright: folk("shipwright", 48, 18),
  harbourMaster: folk("harbour-master", 47, 16),
  fisherman: folk("fisherman", 55, 16),
  deckhand: folk("deckhand", 46, 19),
  cartographer: folk("cartographer", 48, 19),
  mayor: folk("mayor", 49, 14),
  priest: folk("priest", 46, 14),
  blacksmith: folk("blacksmith", 46, 17),
  armourer: folk("armourer", 47, 18),
  runeSeller: folk("rune-seller", 50, 15),
  herbalist: folk("herbalist", 43, 11),
  tailor: folk("tailor", 47, 18),
  banker: folk("banker", 44, 14),
  innkeeper: folk("innkeeper", 47, 15),
  bard: folk("bard", 51, 17),
  baker: folk("baker", 49, 15),
  merchant: folk("merchant", 47, 16),
  guard: folk("guard", 57, 18),
  sewerKeeper: folk("sewer-keeper", 48, 16),
  farmer: folk("farmer", 53, 17),
  hunter: folk("hunter", 47, 19),
  lumberjack: folk("lumberjack", 49, 19),
  miner: folk("miner", 48, 17),

  rat: beast("rat", 26, 24),
  slime: beast("slime", 30, 22),
  crab: beast("crab", 32, 22),
  hornet: beast("hornet", 42, 36),
  toad: beast("toad", 27, 30),
  bat: beast("bat", 44, 36),
  snake: beast("snake", 30, 30),
  boar: beast("boar", 36, 34),
  wolf: beast("wolf", 38, 38),
  spider: { file: "spider", tall: 33, stride: 26, anims: ["idle", "walk", "attack", "shoot", "death"] },
  /** The dark ones live where no light gets. */
  darkRat: beast("dark-rat", 26, 24),
  darkSlime: beast("dark-slime", 30, 22),
  darkToad: beast("dark-toad", 27, 30),
  darkBat: beast("dark-bat", 44, 36),
  darkSnake: beast("dark-snake", 30, 30),
  darkSpider: { file: "dark-spider", tall: 33, stride: 26, anims: ["idle", "walk", "attack", "shoot", "death"] },
  /** Bites on the fourth frame, lets a rat fly on the fifth, strikes the ground on the
   *  fifth, and falls apart into rats that bite from the eighth on. */
  ratKing: {
    file: "ratking", tall: 53, stride: 40, anims: ["idle", "walk", "attack", "shoot", "cast", "super", "death"],
    frames: { attack: 7, shoot: 7, cast: 8, super: 25, death: 12 },
    sizes: { attack: 100, shoot: 112, cast: 118, super: 162, death: 122 },
    fps: { shoot: 12, cast: 10, super: 10, death: 10 },
    hits: { attack: 4, super: 8 },
  },

  dog1: { tall: 26, anims: PET, stand: { body: "beast", main: "#b98a52", trim: "#7d5a33", size: 0.8 } },
  dog2: { tall: 26, anims: PET, stand: { body: "beast", main: "#4a4038", trim: "#2b2521", size: 0.8 } },
  dog3: { tall: 26, anims: PET, stand: { body: "beast", main: "#e6dcc8", trim: "#a89a82", size: 0.8 } },
  cat1: { tall: 22, anims: PET, stand: { body: "beast", main: "#d8843a", trim: "#8f5222", size: 0.62 } },
  cat2: { tall: 22, anims: PET, stand: { body: "beast", main: "#33303a", trim: "#1c1a22", size: 0.62 } },
  cat3: { tall: 22, anims: PET, stand: { body: "beast", main: "#a9adb4", trim: "#6c7078", size: 0.62 } },
  bird1: { tall: 30, anims: PET, stand: { body: "bird", main: "#d0453a", trim: "#f0c83a", size: 0.8 } },
  bird2: { tall: 30, anims: PET, stand: { body: "bird", main: "#3f7fd0", trim: "#f0c83a", size: 0.8 } },
  bird3: { tall: 30, anims: PET, stand: { body: "bird", main: "#4fa04a", trim: "#e8e2d0", size: 0.8 } },
} satisfies Record<string, LookDef>;

export type LookKey = keyof typeof TABLE;
export const LOOKS: Readonly<Record<LookKey, LookDef>> = TABLE;
