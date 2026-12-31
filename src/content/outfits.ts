/**
 * What a player can wear on the Wardrobe's shelf. Each outfit is one look, for
 * a man and for a woman, with four parts the player dyes: the hair and three
 * colours of the clothes. Everybody starts as a sailor; the rest is bought with
 * Task Points (tasks.ts).
 */
import type { LookKey } from "./looks.ts";

export type OutfitZone = "hair" | "primary" | "secondary" | "shoes";

export interface OutfitDef {
  name: string;
  look: { male: LookKey; female: LookKey };
  /** What the Wardrobe calls each part. */
  labels: Readonly<Record<OutfitZone, string>>;
}

export const OUTFITS: Readonly<Record<string, OutfitDef>> = {
  sailor: {
    name: "Sailor",
    look: { male: "sailorMan", female: "sailorWoman" },
    labels: { hair: "Hair", primary: "Waistcoat", secondary: "Trousers", shoes: "Sash" },
  },
  knight: {
    name: "Knight",
    look: { male: "knightMan", female: "knightWoman" },
    labels: { hair: "Hair", primary: "Surcoat", secondary: "Sleeves", shoes: "Trim" },
  },
  archer: {
    name: "Archer",
    look: { male: "archerMan", female: "archerWoman" },
    labels: { hair: "Hair", primary: "Shark hide", secondary: "Tunic", shoes: "Hem" },
  },
  mage: {
    name: "Mage",
    look: { male: "mageMan", female: "mageWoman" },
    labels: { hair: "Hair", primary: "Robe", secondary: "Cape", shoes: "Trim" },
  },
};

/** What every character starts in. */
export const DEFAULT_OUTFIT = "sailor";
/** And dyed in: brown hair, a blue waistcoat, sand trousers, a red sash. Places on the
 *  dye rack (systems/outfit.ts). */
export const DEFAULT_DYES: Readonly<Record<OutfitZone, number>> = {
  hair: 116, primary: 68, secondary: 21, shoes: 75,
};
