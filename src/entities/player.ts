/** The player: state, backpack, equipment and derived stats. */
import { newBuffs, hasteMult } from "../systems/buffs.ts";
import { companionHelp } from "../systems/companion.ts";
import { holdBonus } from "../systems/sea.ts";
import type { Buffs } from "../systems/buffs.ts";
import { HP_BASE, HP_PER_LEVEL, PLAYER_BASE_HP, PLAYER_BASE_SPEED, SPEED_PER_LEVEL, PLAYER_ATTACK_RATE, expNeeded, CAP_BASE, CAP_PER_LEVEL } from "../config.ts";
import type { Dir } from "../systems/anims.ts";
import { toTile, tileCenter } from "../world/grid.ts";
import { activeBonus } from "../systems/derived.ts";
import { PLAYER_ID } from "../systems/fxEvents.ts";
import { ITEMS, walletValue, emptyEquipment, gearStat, setSpeedBonus, itemWeight, bagWeight, addItem, newContainer, NO_BAG } from "../items.ts";
import type { Bag, Equipment, ItemKind, ItemStack } from "../items.ts";
import type { Vec, Tree, RockNode } from "../world/types.ts";

/**
 * What the player is currently auto-acting on — BY ID, not by reference.
 * "Attack that one" has to be a number the moment a server owns the creature,
 * and a held id simply fails to resolve once the creature is gone.
 */
export type Target =
  | { kind: "mob"; id: number }
  | { kind: "dummy"; id: number }
  | { kind: "corpse"; id: number }
  | { kind: "npc"; id: number }
  | { kind: "structure"; id: number }
  | { kind: "barrier"; id: number }
  | { kind: "ground"; id: number };

/** Resource node the player is walking up to and harvesting. */
export type GatherTask =
  | { kind: "tree"; obj: Tree }
  | { kind: "rock"; obj: RockNode };

export interface Player {
  /** Who this is in the world: PLAYER_ID at the controls, a number of their own
   *  on a server. */
  id: number;
  x: number;
  y: number;
  /** Logical tile the player stands on (claims) — grid movement core. */
  tx: number;
  ty: number;
  hp: number;
  maxhp: number;
  /** What the coins in your backpack are worth. */
  readonly gold: number;
  /** Task points — a separate currency earned from repeatable board tasks. */
  taskPoints: number;
  level: number;
  exp: number;
  expNext: number;
  atkCd: number;
  /** Seconds of "fed" time left — HP regenerates only while this is > 0.
   *  Eating food banks more, capped at FED_MAX_S (Tibia's 20 minutes). */
  fedS: number;
  /** Set by a blessing scroll, spent by the next death, which then costs half
   *  the experience. Saved. */
  blessed: boolean;
  /** Timed effects from the utility runes. Saved — see systems/buffs.ts. */
  buffs: Buffs;
  atkRate: number;
  regen: number;
  /** Seconds until companions may next heal them. */
  healIn: number;
  dest: Vec | null;
  target: Target | null;
  gather: GatherTask | null;
  /** The arrow kind the player loaded into the Ammo slot, or null for "let the bow decide". */
  ammo: ItemKind | null;
  dead: boolean;
  deadT: number;
  tpCd: number;
  /** The way the player faces: which row of the sheet is drawn, and where a
   *  wave crystal goes. */
  dir: Dir;
  /** The worn backpack, or null when you are carrying nothing to carry things in. */
  pack: ItemStack | null;
  /** The worn backpack's slots. */
  readonly bag: Bag;
  eq: Equipment;
}

/** Create a fresh player positioned at `spawn`. */
export function createPlayer(spawn: Vec): Player {
  // You start wearing one. A bagless level-1 character would be unable to
  // pick up the first stick of wood, which is a tutorial nobody wants.
  const pack = newContainer("backpack")!;
  const bag = pack.items!;
  // A bow, a quiver and nothing else: crystals are earned.
  addItem(bag, "testBow1", 1);
  addItem(bag, "testSword1", 1);
  addItem(bag, "arrow", 30);
  return {
    id: PLAYER_ID,
    x: tileCenter(toTile(spawn.x)),
    y: tileCenter(toTile(spawn.y)),
    tx: toTile(spawn.x),
    ty: toTile(spawn.y),
    hp: PLAYER_BASE_HP,
    maxhp: PLAYER_BASE_HP,
    taskPoints: 0,
    level: 1,
    exp: 0,
    expNext: expNeeded(1),
    atkCd: 0,
    fedS: 0,
    blessed: false,
    buffs: newBuffs(),
    atkRate: PLAYER_ATTACK_RATE,
    regen: 0,
    healIn: 0,
    dest: null,
    target: null,
    gather: null,
    ammo: null,
    dead: false,
    deadT: 0,
    tpCd: 0,
    dir: "down",
    pack,
    get bag(): Bag { return this.pack?.items ?? NO_BAG; },
    get gold(): number { return walletValue(this.bag); },
    eq: emptyEquipment(),
  };
}

/** Passive bonuses to max HP from owned structures (Garden). */
export interface DerivedBonus {
  maxhp?: number;
}

/** Recompute max HP: HP_BASE + HP_PER_LEVEL * level, plus gear and structures. */
export function refreshDerived(p: Player, bonus: DerivedBonus = activeBonus): void {
  p.maxhp = HP_BASE + HP_PER_LEVEL * p.level + gearStat(p.eq, "maxhp") + (bonus.maxhp ?? 0);
  if (p.hp > p.maxhp) p.hp = p.maxhp;
}

/** Movement speed in px/s: base + character level (Tibia 8.6 style) + worn
 *  gear + a complete set's speed bonus (only the Zephyr has one). */
export function playerSpeed(p: Player): number {
  const base = PLAYER_BASE_SPEED + (p.level - 1) * SPEED_PER_LEVEL
    + gearStat(p.eq, "speed") + setSpeedBonus(p.eq);
  // Swiftness multiplies the WHOLE figure, boots included. Adding a flat bonus
  // instead would have made the rune worth least to the character who has
  // invested in speed, which is the wrong way round for something you buy.
  return base * hasteMult(p.buffs) * companionHelp().speed;
}

/** Maximum weight (oz) the player can carry in the backpack. Grows with level
 *  and with the ship's hold. */
export function carryCap(p: Player): number {
  return CAP_BASE + (p.level - 1) * CAP_PER_LEVEL + holdBonus();
}

/** Current weight (oz) the player is hauling: everything on him, Tibia's way. */
export function carriedWeight(p: Player): number {
  let worn = 0;
  for (const kind of Object.values(p.eq)) if (kind) worn += ITEMS[kind].weight;
  return worn + (p.pack ? ITEMS[p.pack.kind].weight + bagWeight(p.bag) : 0);
}

/** Spare carry capacity in oz (never negative for display purposes). */
export function freeCap(p: Player): number {
  return carryCap(p) - carriedWeight(p);
}

/** Whether the player can still pick up `n` of `kind` without going over cap. */
export function canCarry(p: Player, kind: ItemKind, n = 1): boolean {
  return itemWeight(kind, n) <= freeCap(p);
}
