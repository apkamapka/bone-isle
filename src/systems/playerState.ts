/**
 * Everything a CHARACTER owns that is not their body: progress, choices and
 * clocks, in one object per character.
 *
 * The feature modules (stance, skills, tasks...) read it through `active()`, so
 * a server that holds hundreds of characters only has to say whose turn it is.
 * The body (position, hp, backpack) is on `Player`; creatures and things on the
 * ground belong to `World`; window sizes and the like belong to the device and
 * live in localStorage (panelPrefs, hudLayout).
 */
import { DEFAULT_DYES, DEFAULT_OUTFIT } from "../content/outfits.ts";
import { SOCKETS_FIRST } from "../content/companions.ts";
import { HOME_PIECE } from "../content/sea.ts";
import type { Skill, SkillKey } from "./skills.ts";
import type { Stance } from "./stance.ts";
import type { TaskSave } from "./tasks.ts";
import type { KillSave } from "./kills.ts";
import type { OutfitSave } from "./outfit.ts";
import type { Element } from "./elements.ts";
import type { PvpState } from "./pvp.ts";
import type { CdGroup, CdFamily } from "./cooldowns.ts";
import type { SlotAction } from "./actions.ts";
import type { DerivedBonus } from "../entities/player.ts";
import type { SeaState } from "./sea.ts";
import type { CompanionState } from "./companion.ts";
import type { Friend } from "./friends.ts";
import type { Party } from "./party.ts";

/** Re-exported so actions.ts can pin its own constants against these. */
export { SLOTS_MIN as STATE_SLOTS_MIN, SLOTS_MAX as STATE_SLOTS_MAX };

/** The three combat toggles. Tibia 8.6 has exactly these, as three independent switches rather than
 *  one mode: how hard you swing, whether you follow, and whether you may hit a player at all. */
export interface CombatModes {
  stance: Stance;
  /** Chase opponent (true) vs stand while fighting (false). */
  chase: boolean;
  /** Secure mode: never resolve an attack against another PLAYER. */
  safeMode: boolean;
}

/** One character's progress, choices and clocks. */
export interface PlayerState {
  skills: Record<SkillKey, Skill>;
  modes: CombatModes;
  tasks: TaskSave;
  /** Every creature this character has ever killed, keyed by kind. */
  kills: KillSave;
  outfit: OutfitSave;
  /** Standing among other players: which skull is worn, how long it has left, and how many people
   *  this character has killed. See systems/pvp.ts for why it is here before there is anybody to
   *  kill. */
  pvp: PvpState;
  /** Completed Alchemy Tower research project ids. */
  research: Set<string>;
  /** Elemental lanes this character has paid to open. */
  attuned: Set<Element>;
  /** The map to Xebeka, the islands discovered and the ship (systems/sea.ts). */
  sea: SeaState;
  /** The companion and its diamonds (systems/companion.ts). */
  companion: CompanionState;
  friends: Friend[];
  /** Whom they hunt with, the companions of those who are near and help them too,
   *  and the ship they are a guest on. Never saved: a server sets all three. */
  party: Party | null;
  allies: CompanionState[];
  aboard: SeaState | null;
  /** Timestamps (seconds) of the hits the shield has engaged recently — the rolling window behind
   *  Tibia's "a shield blocks two creatures" rule. */
  shieldBlockTimes: number[];
  /** When this character last DEALT damage; gates Shielding advancement. */
  lastBloodHitAt: number;
  /** When this character last fought: struck at a creature or was struck by one.
   *  Tibia's logout block runs from here (systems/battle.ts). Never saved. */
  lastBattleAt: number;
  /** Crystal cooldowns: the per-ROLE clock and the per-FAMILY wheel. */
  cooldowns: { role: Map<CdGroup, number>; wheel: Map<CdFamily, number> };
  /** The hotbar: every binding (including the hidden tail past the current
   *  length) and how many slots are actually in play. Both are saved per
   *  character already; they were simply living in a module `let`. */
  actionSlots: (SlotAction | null)[];
  actionSlotCount: number;
  /** Passive bonuses from the structures this character owns. Per-character
   *  because home is per-character. */
  bonus: Required<DerivedBonus>;
}

/** A pristine skill table. Cloned per character rather than shared. */
function defaultSkills(): Record<SkillKey, Skill> {
  return {
    sword: { name: "Sword Fighting", lv: 10, pts: 0, color: "#e1483b", active: true, offset: 10, factor: 1.1, base: 50 },
    shield: { name: "Shielding", lv: 10, pts: 0, color: "#5aa1e8", active: true, offset: 10, factor: 1.1, base: 100 },
    dist: { name: "Distance Fighting", lv: 10, pts: 0, color: "#6fc06a", active: true, offset: 10, factor: 1.1, base: 50 },
    // One point for every second at sea: the first voyage is the first level.
    sail: { name: "Sailing", lv: 10, pts: 0, color: "#4fb6c8", active: true, offset: 10, factor: 1.1, base: 60 },
  };
}

/** The wardrobe a brand-new character starts in. */
function defaultOutfit(): OutfitSave {
  return { ...DEFAULT_DYES, current: DEFAULT_OUTFIT, owned: [DEFAULT_OUTFIT] };
}

/** The town's piece of the map, a patched ship in the harbour, and the whole sea ahead. */
export function newSea(): SeaState {
  return {
    pieces: [HOME_PIECE], scraps: {}, landed: [HOME_PIECE], moored: HOME_PIECE, voyage: null,
    ship: { sails: 1, hold: 1, hull: 1 }, access: "friends",
  };
}

/** No companion yet: it is the reward of the first island. */
export function newCompanion(): CompanionState {
  return {
    kind: null, offered: false, color: 0, order: "attack", hp: 0, backAt: 0,
    sockets: SOCKETS_FIRST, diamonds: [], set: [],
  };
}

/** A clean sheet: no skull, no frags. */
function defaultPvp(): PvpState {
  return { skull: "none", t: 0, frags: 0 };
}

/** The hotbar a brand-new character wakes up with: the two utility crystals in slots 1–2, the rest
 *  empty and waiting for whichever element they attune to. */
const SLOTS_MIN = 6;
const SLOTS_MAX = 24;

function defaultActionSlots(): (SlotAction | null)[] {
  return Array.from({ length: SLOTS_MAX }, (_, i): SlotAction | null => {
    if (i === 0) return { type: "crystal", item: "healCrystal" };
    if (i === 1) return { type: "crystal", item: "recallCrystal" };
    return null;
  });
}

/** A brand-new character: nothing trained, nothing done, nothing on cooldown. */
export function newPlayerState(): PlayerState {
  return {
    skills: defaultSkills(),
    modes: { stance: "balanced", chase: true, safeMode: true },
    tasks: { active: [], progress: {}, claims: {}, earned: 0 },
    kills: {},
    outfit: defaultOutfit(),
    pvp: defaultPvp(),
    research: new Set<string>(),
    attuned: new Set<Element>(),
    sea: newSea(),
    companion: newCompanion(),
    friends: [],
    party: null,
    allies: [],
    aboard: null,
    shieldBlockTimes: [],
    lastBloodHitAt: -Infinity,
    lastBattleAt: -Infinity,
    cooldowns: { role: new Map(), wheel: new Map() },
    actionSlots: defaultActionSlots(),
    actionSlotCount: SLOTS_MIN,
    bonus: { maxhp: 0 },
  };
}

/** Lazily created, so that module evaluation order cannot matter. tasks.ts and kills.ts import
 *  `active()` from here and this module imports nothing but types from them — but even if a value
 *  import crept in one day, nothing runs until the first `active()` call, which is long after every
 *  module has loaded. */
let current: PlayerState | null = null;

/** The character this process is currently acting for. */
export function active(): PlayerState {
  return (current ??= newPlayerState());
}

/** Point every feature module at a different character. */
export function setActive(s: PlayerState): void {
  current = s;
}

/** Start over with a pristine character (new game / test isolation). */
export function resetPlayerState(): PlayerState {
  current = newPlayerState();
  return current;
}

/* ---------------- combat modes ---------------- */

export function modes(): CombatModes {
  return active().modes;
}

/** Chase opponent, or stand and swing at whatever is already in reach? */
export function chasing(): boolean {
  return active().modes.chase;
}

export function setChase(on: boolean): void {
  active().modes.chase = on;
}

/** Flip chase and return the new setting — what the button calls. */
export function toggleChase(): boolean {
  const m = active().modes;
  m.chase = !m.chase;
  return m.chase;
}

export function safeMode(): boolean {
  return active().modes.safeMode;
}

export function setSafeMode(on: boolean): void {
  active().modes.safeMode = on;
}

/** May this character resolve an attack against another PLAYER right now? */
export function mayAttackPlayer(): boolean {
  return !active().modes.safeMode;
}
