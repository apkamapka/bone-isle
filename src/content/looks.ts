/**
 * Which pictures each character wears.
 *
 * A look is one sheet in public/actors/, made from a sprite pack by
 * tools/pack_actors.py: every animation the character has, one under another in
 * the order idle, walk, attack, shoot, cast, super (four rows each: up, right,
 * down, left) and death (one row). `anims` lists the ones it has.
 *
 * Without `file` a look is a STAND-IN drawn by code in that very same layout
 * (gfx/standIns/actors.ts), so putting the real picture in is one line:
 *
 *   rat: { file: "rat", tall: 22, anims: ["idle", "walk", "attack", "death"] },
 */
import type { AnimName } from "../systems/anims.ts";
import type { OutfitZone } from "./outfits.ts";
import type { StandIn } from "../gfx/standIns/actors.ts";

export interface LookDef {
  /** The sheet: public/actors/<file>.png. */
  file?: string;
  /** Side of one frame, in px. 64 unless the pack says otherwise. */
  frame?: number;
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
const FOLK = ["idle", "walk"] as const;
/** A companion's `cast` is it using its power. */
const PET = ["idle", "walk", "cast", "death"] as const;
/** The stand-in hero is drawn in these shades and dyed like the real one. */
const HERO_DYE = {
  hair: ["#c8c8c9", "#a0a0a1"],
  primary: ["#c0c0c2", "#98989a"],
  secondary: ["#b8b8bb", "#909093"],
  shoes: ["#b0b0b4", "#88888c"],
} as const;

const TABLE = {
  heroMale: { anims: HERO, dye: HERO_DYE, stand: { body: "human", weapon: "sword" } },
  heroFemale: { anims: HERO, dye: HERO_DYE, stand: { body: "human", weapon: "sword", longHair: true } },
  knightMale: { anims: HERO, dye: HERO_DYE, stand: { body: "human", weapon: "sword", helmet: true } },
  knightFemale: { anims: HERO, dye: HERO_DYE, stand: { body: "human", weapon: "sword", helmet: true, longHair: true } },

  sailor: { anims: FOLK, stand: { body: "human", main: "#3c5a78", trim: "#2b2b3a", hair: "#d8d8d8" } },
  armourer: { anims: FOLK, stand: { body: "human", main: "#6a4a34", trim: "#33302c", hair: "#4a3320" } },
  herbalist: { anims: FOLK, stand: { body: "human", main: "#4f7a4a", trim: "#35402c", hair: "#8a4a2a", longHair: true, robe: true } },
  clerk: { anims: FOLK, stand: { body: "human", main: "#7a3f4c", trim: "#2f2a34", hair: "#2b2017" } },
  tailor: { anims: FOLK, stand: { body: "human", main: "#7d5aa0", trim: "#3a2f4a", hair: "#c9a14a" } },
  banker: { anims: FOLK, stand: { body: "human", main: "#3a3f46", trim: "#1f2226", hair: "#6e6a62" } },

  rat: { tall: 20, anims: ["idle", "walk", "attack", "death"], stand: { body: "beast", main: "#8a7a6a", trim: "#5d5046", size: 0.6 } },
  wolf: { tall: 28, anims: ["idle", "walk", "attack", "death"], stand: { body: "beast", main: "#7f8791", trim: "#4c535c" } },
  spider: { tall: 22, anims: ["idle", "walk", "attack", "shoot", "death"], stand: { body: "spider", main: "#4a3f55", trim: "#c03a3a" } },
  shaman: { anims: ["idle", "walk", "attack", "shoot", "death"], stand: { body: "human", main: "#5a4a7a", trim: "#33284a", hair: "#3a2f4a", skin: "#7f9a6a", robe: true, weapon: "staff" } },
  imp: { anims: ["idle", "walk", "attack", "shoot", "death"], stand: { body: "human", main: "#a8432f", trim: "#6d2418", hair: "#2b1410", skin: "#c8553a", horns: true, weapon: "none" } },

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
