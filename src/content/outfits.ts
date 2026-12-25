/**
 * What a player can wear on the Wardrobe's shelf. Each outfit is one look, for
 * a man and for a woman, with four parts the player dyes: the hair and three
 * colours of the clothes.
 *
 * STAND-INS until pack 1, under the names that pack will bring.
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
    look: { male: "heroMale", female: "heroFemale" },
    labels: { hair: "Hair", primary: "Shirt", secondary: "Pants", shoes: "Shoes" },
  },
  knight: {
    name: "Knight",
    look: { male: "knightMale", female: "knightFemale" },
    labels: { hair: "Hair", primary: "Surcoat", secondary: "Mail", shoes: "Trim" },
  },
};

/** What every character starts in. */
export const DEFAULT_OUTFIT = "sailor";
/** And dyed in: brown hair, a blue shirt, charcoal pants. Places on the dye rack
 *  (systems/outfit.ts). */
export const DEFAULT_DYES: Readonly<Record<OutfitZone, number>> = {
  hair: 116, primary: 68, secondary: 95, shoes: 114,
};
