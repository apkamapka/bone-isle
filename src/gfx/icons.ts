/** The picture of an item, of an empty equipment slot and of a building: from a
 *  pack when there is one, drawn by code until then. */
import type { EqSlot, ItemKind } from "../items.ts";
import { piece, pieceInfo } from "./sheets.ts";
import { standInIcon, standInSlot } from "./standIns/icons.ts";
import { standInBuilding } from "./standIns/props.ts";

export { iconW, iconH } from "./pixels.ts";

/** healthRing -> health-ring, fireSword2 -> fire-sword-2: what a picture is
 *  called on its sheet. tools/glue.py names files by the same rule. */
export function dashed(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").replace(/([a-zA-Z])(\d)/g, "$1-$2").toLowerCase();
}

export function itemSprite(kind: ItemKind): HTMLCanvasElement {
  return piece(`item-${dashed(kind)}`) ?? standInIcon(kind);
}

export function slotSprite(slot: EqSlot): HTMLCanvasElement {
  return piece(`slot-${slot}`) ?? standInSlot(slot);
}

/** Is there a picture of it from a pack? */
export function hasBuilding(key: string, tier = 1): boolean {
  return !!(pieceInfo(`build-${dashed(key)}-${tier}`) ?? pieceInfo(`build-${dashed(key)}`));
}

/** A building at one of its tiers (a treasure chest: 1 shut, 2 open). */
export function buildingSprite(key: string, tier = 1): HTMLCanvasElement {
  return piece(`build-${dashed(key)}-${tier}`) ?? piece(`build-${dashed(key)}`) ?? standInBuilding(key);
}
