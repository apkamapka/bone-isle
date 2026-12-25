/** What the forge crafts. */
import type { Recipe } from "./items.ts";

export const RECIPES: readonly Recipe[] = [
  { out: "arrow", outN: 10, cost: { wood: 2 } },
  { out: "trainingArrow", outN: 25, cost: { wood: 1 } },
];
