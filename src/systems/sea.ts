/**
 * What a character has of the sea: the pieces of the map in hand, the islands
 * they have stood on, their ship and where it lies.
 *
 * It belongs to the character, never to an island: every player discovers the
 * sea alone. What is out there is content/sea.ts.
 */
import {
  HOLD_OZ, HOME_PIECE, PIECE_KEYS, SAIL_TIME, SEA, SHIP_PARTS, VOYAGE, type PieceKey, type ShipLevel, type ShipPart,
} from "../content/sea.ts";
import { CABIN, HOME, TOWN, type WorldKey } from "../content/maps.ts";
import { TILE } from "../config.ts";
import type { ItemKind } from "../content/items.ts";
import type { Portal } from "../world/types.ts";
import { active, newSea } from "./playerState.ts";
import { skills } from "./skills.ts";

export interface Voyage {
  from: PieceKey;
  to: PieceKey;
  /** Seconds left, and how many it was in all. */
  left: number;
  of: number;
}

/** Whom the owner lets aboard. */
export type Access = "nobody" | "party" | "friends" | "all";
export const ACCESS: readonly Access[] = ["nobody", "party", "friends", "all"];

export interface SeaState {
  /** Pieces of the map, in the order they were found. */
  pieces: PieceKey[];
  /** Scraps glued so far on pieces that are not whole yet. */
  scraps: Partial<Record<PieceKey, number>>;
  /** Islands stood on, in the order they were discovered. */
  landed: PieceKey[];
  /** Where the ship lies, or lay before it set out. */
  moored: PieceKey;
  voyage: Voyage | null;
  ship: Record<ShipPart, ShipLevel>;
  access: Access;
}

export function sea(): SeaState {
  return active().sea;
}

/** The ship this character stands on: a friend's while they are its guest, and
 *  their own the rest of the time. */
export function shipAboard(): SeaState {
  return active().aboard ?? sea();
}

/* ---------------------------------------------------------------- *
 *  The map to Xebeka
 * ---------------------------------------------------------------- */

export function hasPiece(k: PieceKey): boolean {
  return sea().pieces.includes(k);
}

/** How much of a piece can be made out: nothing, an outline in the fog, the
 *  island and its name, or all of it, and then a ship can go there. */
export type Sight = "none" | "outline" | "named" | "whole";

export function sightOf(k: PieceKey): Sight {
  if (hasPiece(k)) return "whole";
  const n = sea().scraps[k] ?? 0;
  return n <= 0 ? "none" : n === 1 ? "outline" : "named";
}

/** Glue a whole piece on. False when it is there already. */
export function gainPiece(k: PieceKey): boolean {
  const s = sea();
  if (s.pieces.includes(k)) return false;
  s.pieces.push(k);
  delete s.scraps[k];
  return true;
}

/** Glue one scrap of a hidden island's piece on. */
export function gainScrap(k: PieceKey): "had" | "scrap" | "whole" {
  const need = SEA[k].scraps?.of;
  if (!need || hasPiece(k)) return "had";
  const s = sea();
  const n = (s.scraps[k] ?? 0) + 1;
  if (n >= need) {
    gainPiece(k);
    return "whole";
  }
  s.scraps[k] = n;
  return "scrap";
}

/** Which piece this scrap belongs to. */
export function pieceOfScrap(kind: ItemKind): PieceKey | null {
  return PIECE_KEYS.find((k) => SEA[k].scraps?.item === kind) ?? null;
}

/** The island whose map this is; null for a map no ship comes to. */
export function pieceOf(map: WorldKey): PieceKey | null {
  return PIECE_KEYS.find((k) => SEA[k].map === map) ?? null;
}

/** Islands discovered, the town not counted. */
export function discoveries(): number {
  return sea().landed.filter((k) => k !== HOME_PIECE).length;
}

/** How good the smith and the crystal tower are to this character: a second
 *  island makes them better, and a third. */
export function townTier(): 1 | 2 | 3 {
  return Math.min(3, Math.max(1, discoveries())) as 1 | 2 | 3;
}

/* ---------------------------------------------------------------- *
 *  The ship
 * ---------------------------------------------------------------- */

export function shipLevel(part: ShipPart): ShipLevel {
  return sea().ship[part];
}

/** Every level of Sailing above the first makes a voyage this much shorter, down
 *  to a floor, and the eye reach this much further into the fog. */
const SAILING_TIME = 0.01;
const SAILING_TIME_MOST = 0.3;
const SAILING_SIGHT_PX = 0.12 * TILE;
const FOG_SIGHT_PX = 6 * TILE;
const FOG_SIGHT_MOST_PX = 12 * TILE;

const sailingAbove = (): number => Math.max(0, skills.sail.lv - skills.sail.offset);

/** Seconds a voyage takes with this ship and this sailor. */
export function voyageSeconds(): number {
  const skill = 1 - Math.min(SAILING_TIME_MOST, sailingAbove() * SAILING_TIME);
  return Math.round(VOYAGE.seconds * SAIL_TIME[shipLevel("sails") - 1] * skill);
}

/** How far this character sees in the fog, in px. */
export function fogSight(): number {
  return Math.min(FOG_SIGHT_MOST_PX, FOG_SIGHT_PX + sailingAbove() * SAILING_SIGHT_PX);
}

/** What the hold lets them carry on top of their own strength, in oz. */
export function holdBonus(): number {
  return HOLD_OZ[shipLevel("hold") - 1];
}

export function atSea(): boolean {
  return sea().voyage !== null;
}

/** How far along the voyage is, 0 to 1. */
export function voyageDone(s: SeaState = sea()): number {
  return s.voyage ? 1 - s.voyage.left / s.voyage.of : 1;
}

/** Why the ship will not go there; null when it will. */
export type NoWay = "sailing" | "here" | "unknown" | "fog" | "hull";

export function noWayTo(k: PieceKey): NoWay | null {
  const s = sea();
  if (s.voyage) return "sailing";
  if (s.moored === k) return "here";
  if (!hasPiece(k)) return "unknown";
  if (!SEA[k].map) return "fog";
  if ((SEA[k].hull ?? 1) > s.ship.hull) return "hull";
  return null;
}

/** The map a ship lies at; this character's own unless told otherwise. */
export function shore(s: SeaState = sea()): WorldKey {
  return SEA[s.moored].map ?? TOWN;
}

/** Under whose sky this map is. A deck has none of its own: it is wherever the
 *  ship is. */
export function placeOf(map: WorldKey): WorldKey | "sea" {
  if (map !== HOME) return map;
  return shipAboard().voyage ? "sea" : shore(shipAboard());
}

/** Whom a stranger is to the owner of a ship. */
export interface Visitor {
  party?: boolean;
  friend?: boolean;
}

/** May they come aboard? Every setting also lets in whom the narrower ones do:
 *  friends means the party too. */
export function mayBoard(a: Access, who: Visitor): boolean {
  if (a === "all") return true;
  return a !== "nobody" && (who.party === true || (a === "friends" && who.friend === true));
}

/** Where a way leads this character right now; null while it leads nowhere. */
export function leadsTo(pt: Pick<Portal, "dest" | "closed">, from: WorldKey): WorldKey | null {
  if (pt.closed) return null;
  // The cabin is its captain's alone: a guest stays on deck, whoever let them aboard.
  if (pt.dest === CABIN) return active().aboard ? null : CABIN;
  // And its door leads out on that deck, wherever the ship is.
  if (from === CABIN) return HOME;
  // Off a deck there is only the shore that this ship lies at, whosever it is.
  if (pt.dest === "shore") return shipAboard().voyage ? null : shore(shipAboard());
  // Without your ship at the pier a ferry takes you to town. In town the ship
  // comes back for you.
  if (pt.dest === HOME && from !== TOWN && shore() !== from) return TOWN;
  return pt.dest;
}

/** Why a way that leads nowhere (`leadsTo`) does not. */
export function shutBecause(pt: Pick<Portal, "dest" | "closed">): string {
  return pt.closed ?? (pt.dest === CABIN ? "only the captain goes in there" : "the ship is under way");
}

/** Bring the ship home to the harbour, whatever it was doing. */
export function shipToPort(): void {
  const s = sea();
  s.voyage = null;
  s.moored = HOME_PIECE;
}

/* ---------------------------------------------------------------- *
 *  Saving
 * ---------------------------------------------------------------- */

/** Read back, forgiving: pieces that are gone from the game are forgotten. */
export function loadSea(v: unknown): void {
  const out = newSea();
  const s = (v && typeof v === "object" ? v : {}) as Partial<Record<keyof SeaState, unknown>>;
  const known = (k: unknown): k is PieceKey => typeof k === "string" && k in SEA;
  const keys = (list: unknown): PieceKey[] => [...new Set([HOME_PIECE, ...(Array.isArray(list) ? list.filter(known) : [])])];
  out.pieces = keys(s.pieces);
  out.landed = keys(s.landed);
  for (const [k, n] of Object.entries((s.scraps ?? {}) as Record<string, unknown>)) {
    const of = known(k) ? SEA[k].scraps?.of : undefined;
    if (known(k) && of && typeof n === "number" && n > 0 && !out.pieces.includes(k)) out.scraps[k] = Math.min(of - 1, Math.floor(n));
  }
  if (known(s.moored) && SEA[s.moored].map) out.moored = s.moored;
  const ship = (s.ship ?? {}) as Partial<Record<ShipPart, unknown>>;
  for (const p of SHIP_PARTS) {
    const l = ship[p];
    if (l === 2 || l === 3) out.ship[p] = l;
  }
  if (ACCESS.includes(s.access as Access)) out.access = s.access as Access;
  const way = s.voyage as Partial<Voyage> | null | undefined;
  if (way && known(way.from) && known(way.to) && SEA[way.to].map && Number(way.of) > 0 && Number(way.left) > 0) {
    out.voyage = { from: way.from, to: way.to, of: Number(way.of), left: Math.min(Number(way.left), Number(way.of)) };
  }
  active().sea = out;
}
