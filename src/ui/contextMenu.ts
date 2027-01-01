/** The long-press menu (right click with a mouse): every verb a single tap cannot carry. */
import type { Vec } from "../world/types.ts";

export type MenuVerb =
  | "walk"
  | "attack"
  | "look"
  | "loot"
  | "take"
  | "talk"
  | "trade"
  | "use"
  | "move"
  | "open";

export interface MenuEntry {
  verb: MenuVerb;
  label: string;
  /** Live, or waiting for a second player? A disabled entry is drawn dim and says why when pressed,
   *  rather than being silently absent. */
  enabled: boolean;
  /** Shown when a disabled entry is pressed. */
  why?: string;
  run?: () => void;
}

export interface ContextMenu {
  /** Where the finger went down, in device px — the menu hangs off this. */
  sx: number;
  sy: number;
  /** The world point under the finger, for the "walk here" entry. */
  at: Vec;
  entries: MenuEntry[];
  /** Filled in at draw time so the tap handler knows what it drew. */
  rects: { x: number; y: number; w: number; h: number; i: number }[];
}

/** The verbs that always apply to a patch of ground. */
export function groundEntries(walk: () => void, look: () => void): MenuEntry[] {
  return [
    { verb: "walk", label: "Walk here", enabled: true, run: walk },
    { verb: "look", label: "Look", enabled: true, run: look },
  ];
}

/** What the menu needs to know about the person under the cursor. */
export interface PlayerMenuState {
  /** How they are named in the labels. */
  name: string;
  /** Is this the character you are driving? */
  self: boolean;
  /** Is there a trade system yet? (There is not.) */
  tradeLive: boolean;
  /** Would a blow actually land — the skull switch, the level floor, and whatever else `mayHit`
   *  grows. */
  mayAttack: boolean;
  /** Why not, if not. Shown when the dim entry is pressed. */
  attackWhy?: string;
}

export interface PlayerMenuRuns {
  look(): void;
  trade(): void;
  attack(): void;
}

/** Look, Trade, Attack — the menu for another person. */
export function playerEntries(s: PlayerMenuState, run: PlayerMenuRuns): MenuEntry[] {
  const who = s.self ? "yourself" : s.name;
  const trade: MenuEntry = s.self
    ? { verb: "trade", label: "Trade", enabled: false, why: "You cannot trade with yourself." }
    : { verb: "trade", label: `Trade with ${s.name}`, enabled: s.tradeLive,
        why: "Trading opens with the world.", run: run.trade };
  const attack: MenuEntry = s.self
    ? { verb: "attack", label: "Attack", enabled: false, why: "You cannot attack yourself." }
    : { verb: "attack", label: `Attack ${s.name}`, enabled: s.mayAttack,
        why: s.attackWhy ?? "You cannot attack them.", run: run.attack };
  return [
    { verb: "look", label: `Look at ${who}`, enabled: true, run: run.look },
    trade,
    attack,
  ];
}
