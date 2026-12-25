/** Shared data shapes for the world: ground, nodes, creatures, townsfolk. */
import type { Bag, ItemStack } from "../items.ts";
import type { Element } from "../systems/elements.ts";
import type { Dir } from "../systems/anims.ts";
import type { MonsterKind } from "../content/monsters.ts";
import type { NpcKey } from "../content/npcs.ts";
import type { Prize, WorldKey } from "../content/maps.ts";

export type { Dir, MonsterKind, NpcKey, WorldKey };

/**
 * What the ground IS, for the rules and the minimap: what stops a walker, what
 * stops an arrow, what a thrown thing sinks in. How it LOOKS is the client's
 * business (gfx/ground.ts).
 */
export const Tile = {
  Water: 0,
  Grass: 1,
  Sand: 2,
  Wall: 3,
  Cave: 4,
  Dirt: 5,
  /** Planks: a ship's deck, a pier, a bridge. */
  Deck: 6,
} as const;
export type Tile = (typeof Tile)[keyof typeof Tile];

/** A point in world (pixel) space. */
export interface Vec {
  x: number;
  y: number;
}

/** What a thing looks like: the name of a sprite on the map's own drawing
 *  (gfx/ground.ts), or "none" when the drawing already shows it. Without one, or
 *  on a map without a drawing, a stand-in is drawn. */
export type MapLook = string;

/** A way to another map. */
export interface Portal {
  x: number;
  y: number;
  dest: WorldKey;
  label: string;
  /** Also "pad", "ladderDown", "ladderUp" and "caveMouth", drawn by code. */
  look: MapLook;
  /** Side of the block it covers, in tiles. Every square of it carries you. */
  span: number;
  /** Shut, and the sentence that says why. */
  closed?: string;
}

/** A tree that can be chopped. Occupies one tile. */
export interface Tree {
  tx: number;
  ty: number;
  hp: number;
  maxhp: number;
  stump: boolean;
  respawnT: number;
  hurtT: number;
  look?: MapLook;
}

/** A rock that can be mined. Occupies one tile. */
export interface RockNode {
  tx: number;
  ty: number;
  hp: number;
  maxhp: number;
  depleted: boolean;
  respawnT: number;
  hurtT: number;
  look?: MapLook;
}

/** A square that burns whoever stands on it: a campfire, a vent, a lava crust. */
export interface BurnTile {
  tx: number;
  ty: number;
  el: Element;
  /** Offset into the flicker, so neighbours do not pulse in unison. */
  phase: number;
  look?: MapLook;
}

/** An altar that awakens one element in whoever steps up to it. */
export interface Altar {
  el: Element;
  tx: number;
  ty: number;
  look?: MapLook;
}



/** Something standing on the map: a chest, a forge, a training dummy. */
export interface Structure {
  id: number;
  key: string;
  tx: number;
  ty: number;
  /** 1..3, raised in place. Absent on what the map itself put down. */
  tier?: number;
  anim: number;
  hurtT?: number;
  /** Storage chests: what is inside this one. */
  inv?: Bag;
  look?: MapLook;
  /** One-time treasure: what it pays, once per character. */
  prize?: readonly Prize[];
}

/** An item stack lying on the ground. */
export interface GroundItem {
  id: number;
  kind: ItemStack["kind"];
  n: number;
  x: number;
  y: number;
  t: number;
  /** Containers only: what is inside the pack lying here. */
  items?: Bag;
}

/** A live creature. */
export interface Monster {
  /** Stable identity: over a network "that one" is a number, not a pointer. */
  id: number;
  kind: MonsterKind;
  x: number;
  y: number;
  /** The tile it holds. One creature per square. */
  tx: number;
  ty: number;
  hp: number;
  maxhp: number;
  speed: number;
  /** Seconds left of a slowdown. */
  slowS?: number;
  atkRate: number;
  atkCd: number;
  /** One cooldown per spell, made on the first cast. */
  spellCd?: number[];
  wanderT: number;
  dir: Dir;
  hurtT: number;
  /** Next moment a burning square may bite it again (see tick/fight.ts). */
  burnAt?: number;
  /** Seconds of forced aggression left after taking a hit. */
  aggroT: number;
  /** The last tile it actually SAW its prey on. It walks there before it gives up. */
  seen?: { tx: number; ty: number };
  /** It has noticed its prey, and sees a little further until it loses it. */
  engaged?: boolean;
  /** Which way round it goes when the direct way is blocked by a body. */
  orbit: 1 | -1;
  /** The rare, stronger one. */
  elite?: boolean;
  /** Seconds until it next says something. */
  voiceT?: number;
  /** A coward cries out once as it breaks. */
  fleeSaid?: boolean;
  /** A healer's own clock. */
  healCd?: number;
  /** The tile it is posted to, and returns to life on. */
  guard?: { tx: number; ty: number };
  /** Home point and leash, in px. */
  hx?: number;
  hy?: number;
  hr?: number;
}

/** What a body on the ground was: a creature's kind, or a player's. */
export const PLAYER_BODY = "your body";

/** A lootable body. */
export interface Corpse {
  id: number;
  name: string;
  x: number;
  y: number;
  /** A real container: fixed length, with holes. */
  items: Bag;
  /** Seconds until it is gone, and how long it lies in all. */
  t: number;
  life: number;
}

/** A townsperson. They hold one tile and pace a small beat around their post. */
export interface Npc {
  id: number;
  key: NpcKey;
  name: string;
  x: number;
  y: number;
  tx: number;
  ty: number;
  /** The rectangle they may walk, in tiles, inclusive. */
  bx0: number;
  by0: number;
  bx1: number;
  by1: number;
  dir: Dir;
  /** Seconds of standing about before the next step. */
  rest: number;
  /** Seconds left of "someone is talking to me": stand still, face them. */
  talk: number;
  voiceT?: number;
}

/** A flying arrow or spit. Only a picture: the hit is settled by the rules. */
export interface Shot {
  /** Its picture, `shot-<look>`; a line in `color` until some pack has it. */
  look?: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  p: number;
  dur: number;
  color?: string;
  wide?: boolean;
}

/** A creature waiting to come back. */
export interface Respawn {
  kind: MonsterKind;
  t: number;
  guard?: { tx: number; ty: number };
}

/** One map, alive. */
export interface World {
  key: WorldKey;
  name: string;
  /** Nothing hostile happens anywhere on it. */
  safe: boolean;
  /** A room cut into the rock: dark beyond its edge instead of open sea. */
  underground: boolean;
  w: number;
  h: number;
  tile: Tile[][];
  solid: boolean[][];
  trees: Tree[];
  rocks: RockNode[];
  burns: BurnTile[];
  altars: Altar[];
  monsters: Monster[];
  corpses: Corpse[];
  ground: GroundItem[];
  npcs: Npc[];
  respawns: Respawn[];
  shots: Shot[];
  structures: Structure[];
  portals: Portal[];
  /** Where a new character starts and a lost one is put back. */
  spawn?: Vec;
  /** Where the dead wake up. Only the town has one. */
  wake?: Vec;
  /** The haven inside a dangerous map: one byte per tile, `ty * w + tx`. No
   *  creature may spawn on it or step onto it. */
  safeMask?: Uint8Array;
  /** Fog of war on the minimap: 1 once a tile has been seen. */
  explored: Uint8Array;
  /** Where the map's author posted each creature. They return to their own post. */
  mobPosts: { kind: MonsterKind; tx: number; ty: number }[];
}
