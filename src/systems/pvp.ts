/** PvP: the two skulls, and the switch that says whether you mean to fight other people at all.
 *  Only on maps marked for it (`pvp` in content/maps.ts), and never within a party. Nobody can be
 *  fought before there is a server, but skulls are part of every save already. White: you hit
 *  somebody who had not hit you. Red: you have killed. Both hang beside the head. The switch is
 *  PlayerState's safeMode read the other way round. */
import { active, safeMode, setSafeMode } from "./playerState.ts";

export type Skull = "none" | "white" | "red";

/** How long an unprovoked attacker wears the white skull. */
export const WHITE_SKULL_S = 15 * 60;

/** How long a killer wears the red one, in hours of play and not of wall clock. A stand-in for
 *  Tibia's count over many days, which needs a server. */
export const RED_SKULL_S = 8 * 60 * 60;

/** The level below which nobody may be attacked and nobody may attack. */
export const PVP_MIN_LEVEL = 10;

/** One character's standing. Lives on PlayerState; saved with the rest. */
export interface PvpState {
  skull: Skull;
  /** Seconds left on the current skull; 0 when there is none. */
  t: number;
  /** Players killed. Kept past the skull — a frag is a fact, not a timer. */
  frags: number;
}


function st(): PvpState {
  return active().pvp;
}

export function skull(): Skull {
  return st().skull;
}

/** Seconds before the current skull clears. Zero when there is none. */
export function skullLeft(): number {
  return st().t;
}

export function frags(): number {
  return st().frags;
}

/** Is the white-skull button lit — does this character MEAN to fight people? */
export function pvpArmed(): boolean {
  return !safeMode();
}

export function setPvpArmed(on: boolean): void {
  setSafeMode(!on);
}

/** Flip the switch and report the new setting — what the button calls. */
export function togglePvpArmed(): boolean {
  const now = !pvpArmed();
  setPvpArmed(now);
  return now;
}

/** Where two players meet, and what they are to each other. */
export interface Meeting {
  /** The map is one where players may fight (World.pvp). */
  pvp: boolean;
  /** One of the two stands on a protected square. */
  haven?: boolean;
  /** They hunt together (systems/party.ts). */
  party?: boolean;
}

/** May this character land a blow on that one, right now? */
export function mayHit(attackerLevel: number, victimLevel: number, m: Meeting): boolean {
  if (!pvpArmed() || !m.pvp || m.haven || m.party) return false;
  return attackerLevel >= PVP_MIN_LEVEL && victimLevel >= PVP_MIN_LEVEL;
}

/** Take the white skull for starting a fight. */
export function markAggressor(): void {
  const s = st();
  if (s.skull === "red") return;
  s.skull = "white";
  s.t = WHITE_SKULL_S;
}

/** Take the red skull for a kill, and count the frag. */
export function markKiller(): void {
  const s = st();
  s.frags += 1;
  s.skull = "red";
  s.t = RED_SKULL_S;
}

/** Resolve a blow against another player. */
export function resolvePlayerHit(attackerLevel: number, victimLevel: number, m: Meeting, provoked = false): boolean {
  if (!mayHit(attackerLevel, victimLevel, m)) return false;
  if (!provoked) markAggressor();
  return true;
}

/** Run the skull's clock down. Called once per frame with the rest of them. */
export function tickSkull(dt: number): void {
  const s = st();
  if (s.skull === "none") return;
  s.t -= dt;
  if (s.t <= 0) {
    s.skull = "none";
    s.t = 0;
  }
}

/** The icon a skull is drawn with, or null for a clean character. */
export function skullIcon(s: Skull): "skullWhite" | "skullRed" | null {
  if (s === "white") return "skullWhite";
  if (s === "red") return "skullRed";
  return null;
}

