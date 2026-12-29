/**
 * The companion's side of a character: which one it is, how it is doing, the
 * diamonds owned and the ones set in it, and what all that is worth in a fight.
 * How it walks and gets hurt is tick/companion.ts.
 */
import {
  BACK_AFTER_S, COMPANIONS, DIAMONDS, ORDERS, SOCKETS_FIRST, SOCKETS_MAX,
  type CompanionKind, type DiamondKey, type Order,
} from "../content/companions.ts";
import type { LookKey } from "../content/looks.ts";
import { active, newCompanion } from "./playerState.ts";
import { skyTime } from "./sky.ts";

export interface CompanionState {
  /** Null until one has been chosen. */
  kind: CompanionKind | null;
  /** The reward is won and the choice is waiting. */
  offered: boolean;
  color: number;
  order: Order;
  hp: number;
  /** When it comes back after falling, by the real clock; 0 while it is here. */
  backAt: number;
  sockets: number;
  /** Diamonds this character owns, and which of them are set. They are bound to
   *  the character and outlive the companion. */
  diamonds: DiamondKey[];
  set: DiamondKey[];
}

export function companion(): CompanionState {
  return active().companion;
}

/** Has one been chosen, whatever became of it since? */
export function hasCompanion(): boolean {
  return companion().kind !== null;
}

/** Is it up and about? */
export function companionUp(): boolean {
  const c = companion();
  return c.kind !== null && c.backAt <= 0;
}

export function companionLook(kind: CompanionKind, color: number): LookKey {
  return COMPANIONS[kind].looks[color] ?? COMPANIONS[kind].looks[0];
}

/** It grows with its owner. */
export function companionMaxHp(level: number): number {
  return 60 + 8 * level;
}

/** Seconds until it is back; 0 while it is here. */
export function backIn(): number {
  const at = companion().backAt;
  return at > 0 ? Math.max(0, Math.ceil(at - skyTime())) : 0;
}

/* ---------------------------------------------------------------- *
 *  What the owner decides
 * ---------------------------------------------------------------- */

/** The reward of the first island. False when they have one, or it is waiting. */
export function offerCompanion(): boolean {
  const c = companion();
  if (c.kind || c.offered) return false;
  c.offered = true;
  return true;
}

/** Take the offered companion. The first choice is for good; later only its
 *  colour can change. */
export function chooseCompanion(kind: CompanionKind, color: number, level: number): boolean {
  const c = companion();
  if (!c.offered || c.kind || !(kind in COMPANIONS)) return false;
  c.kind = kind;
  c.color = color;
  c.offered = false;
  c.hp = companionMaxHp(level);
  return true;
}

/** Another colour, which the harbour is the place for. */
export function recolorCompanion(color: number): void {
  if (color === 0 || color === 1 || color === 2) companion().color = color;
}

export function orderCompanion(o: Order): void {
  if (o in ORDERS) companion().order = o;
}

/** A new diamond for the box. False when they have that one already. */
export function gainDiamond(k: DiamondKey): boolean {
  const c = companion();
  if (c.diamonds.includes(k)) return false;
  c.diamonds.push(k);
  // The first one goes straight in: an empty socket next to a loose diamond is
  // a window nobody opened.
  if (c.set.length < c.sockets) c.set.push(k);
  return true;
}

export function gainSocket(): boolean {
  const c = companion();
  if (c.sockets >= SOCKETS_MAX) return false;
  c.sockets++;
  return true;
}

/** Put a diamond in, or take it out. False when there is no socket free. */
export function toggleDiamond(k: DiamondKey): boolean {
  const c = companion();
  if (c.set.includes(k)) {
    c.set = c.set.filter((d) => d !== k);
    return true;
  }
  if (!c.diamonds.includes(k) || c.set.length >= c.sockets) return false;
  c.set.push(k);
  return true;
}

/* ---------------------------------------------------------------- *
 *  Falling and coming back
 * ---------------------------------------------------------------- */

/** It falls. The clock runs also while the player is away. */
export function companionFell(): void {
  const c = companion();
  c.hp = 0;
  c.backAt = skyTime() + BACK_AFTER_S / (c.set.includes("black") ? 2 : 1);
}

/** Has it come back just now? Whole again if so. */
export function companionReturns(level: number): boolean {
  const c = companion();
  if (!c.kind || c.backAt <= 0 || skyTime() < c.backAt) return false;
  c.backAt = 0;
  c.hp = companionMaxHp(level);
  return true;
}

/* ---------------------------------------------------------------- *
 *  What it is worth
 * ---------------------------------------------------------------- */

const ORDER_SHARE = 0.1;
const DIAMOND_SHARE = 0.06;
const YELLOW_SPEED = 0.08;
/** Healing, as a share of all health every few seconds (tick/companion.ts). */
const HEAL_ORDER = 0.04;
const HEAL_GREEN = 0.02;

/** What companions do for one player. */
export interface Help {
  /** Times the damage they deal, and the damage they take. */
  hit: number;
  hurt: number;
  speed: number;
  /** What share of all health they give back at a time. */
  heal: number;
}

/**
 * Orders and the yellow diamond help the owner alone; red, blue and green help
 * the whole party. `others` are the companions of party members who are near,
 * and two of one colour count once.
 */
export function helpOf(own: CompanionState, others: readonly CompanionState[] = []): Help {
  const up = (c: CompanionState): boolean => c.kind !== null && c.backAt <= 0;
  const near = [own, ...others].filter(up);
  const shared = (d: DiamondKey, share: number): number => (near.some((c) => c.set.includes(d)) ? share : 0);
  const ordered = (o: Order, share: number): number => (up(own) && own.order === o ? share : 0);
  return {
    hit: 1 + ordered("attack", ORDER_SHARE) + shared("red", DIAMOND_SHARE),
    hurt: 1 - ordered("guard", ORDER_SHARE) - shared("blue", DIAMOND_SHARE),
    speed: up(own) && own.set.includes("yellow") ? 1 + YELLOW_SPEED : 1,
    heal: ordered("heal", HEAL_ORDER) + shared("green", HEAL_GREEN),
  };
}

/** The same for the character the code is acting for. */
export function companionHelp(): Help {
  return helpOf(companion(), active().allies);
}

/** Is this diamond at work right now? */
export function diamondWorks(k: DiamondKey): boolean {
  return companionUp() && companion().set.includes(k);
}

/* ---------------------------------------------------------------- *
 *  Saving
 * ---------------------------------------------------------------- */

/** Read back, forgiving: a kind or a diamond that is gone from the game is forgotten. */
export function loadCompanion(v: unknown): void {
  const out = newCompanion();
  const s = (v && typeof v === "object" ? v : {}) as Partial<Record<keyof CompanionState, unknown>>;
  if (typeof s.kind === "string" && s.kind in COMPANIONS) out.kind = s.kind as CompanionKind;
  out.offered = s.offered === true && !out.kind;
  if (s.color === 1 || s.color === 2) out.color = s.color;
  if (typeof s.order === "string" && s.order in ORDERS) out.order = s.order as Order;
  if (Number(s.hp) > 0) out.hp = Number(s.hp);
  if (Number(s.backAt) > 0) out.backAt = Number(s.backAt);
  out.sockets = Math.min(SOCKETS_MAX, Math.max(SOCKETS_FIRST, Math.floor(Number(s.sockets) || SOCKETS_FIRST)));
  const known = (list: unknown): DiamondKey[] =>
    [...new Set(Array.isArray(list) ? list.filter((d): d is DiamondKey => typeof d === "string" && d in DIAMONDS) : [])];
  out.diamonds = known(s.diamonds);
  out.set = known(s.set).filter((d) => out.diamonds.includes(d)).slice(0, out.sockets);
  active().companion = out;
}
