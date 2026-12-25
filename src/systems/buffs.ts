/** Timed effects on the character: Swiftness, Aegis, Fury and Fury's debt. */
import {
  AEGIS_LOCK_S, AEGIS_RUNE_CUT, FURY_DEBT_FRAC, FURY_DEBT_TICK_S, FURY_LOCK_S,
  FURY_RUNE_MULT, HASTE_RUNE_MULT, MIRE_RUNE_MULT,
} from "../config.ts";

/** Seconds left on each effect. Zero means off; nothing here is ever negative. */
export interface Buffs {
  /** Swiftness — movement multiplier while above zero. */
  haste: number;
  /** Slowdown, ON A PLAYER. Nothing sets this yet: today a Slowdown Crystal mires creatures, which
   *  carry their own `slowS`. */
  slow: number;
  /** Aegis — cuts incoming damage while above zero. */
  aegis: number;
  /** Fury — triple weapon damage while above zero. */
  fury: number;
  /** Fury's aftermath. Drains while above zero, whatever else is happening. */
  debt: number;
  /** Seconds until the next drain lands. Only meaningful while `debt` > 0. */
  debtTick: number;
  /** Seconds until another Fury may be used. Outlives death deliberately. */
  furyLock: number;
  /** Seconds until another Aegis may be used. Outlives death for the same
   *  reason Fury's does — see clearBuffsOnDeath(). */
  aegisLock: number;
}

export function newBuffs(): Buffs {
  return {
    haste: 0, slow: 0, aegis: 0, fury: 0,
    debt: 0, debtTick: 0, furyLock: 0, aegisLock: 0,
  };
}

/** Rebuild from a save. Missing or malformed input loads as "no effects". */
export function loadBuffs(saved: Partial<Buffs> | undefined): Buffs {
  const b = newBuffs();
  if (!saved) return b;
  for (const k of Object.keys(b) as (keyof Buffs)[]) {
    const v = saved[k];
    if (typeof v === "number" && Number.isFinite(v) && v > 0) b[k] = v;
  }
  return b;
}

/** Run every clock down by `dt` and report how many debt ticks came due. */
export function tickBuffs(b: Buffs, dt: number): number {
  b.haste = Math.max(0, b.haste - dt);
  b.slow = Math.max(0, b.slow - dt);
  b.aegis = Math.max(0, b.aegis - dt);
  b.fury = Math.max(0, b.fury - dt);
  b.furyLock = Math.max(0, b.furyLock - dt);
  b.aegisLock = Math.max(0, b.aegisLock - dt);
  if (b.debt <= 0) return 0;

  // Only the time actually inside the debt counts.
  const spent = Math.min(dt, b.debt);
  b.debt -= spent;
  b.debtTick -= spent;
  let due = 0;
  while (b.debtTick <= 0) {
    due++;
    b.debtTick += FURY_DEBT_TICK_S;
  }
  // The debt ending mid-frame stops owing anything further: the last tick of
  // a five-minute burn should not land a beat after the burn is over.
  if (b.debt <= 0) {
    b.debt = 0;
    b.debtTick = 0;
  }
  return due;
}

/** How much of the FULL bar one debt tick takes. */
export function debtBite(maxhp: number): number {
  return Math.max(1, Math.round(maxhp * FURY_DEBT_FRAC));
}

/** The movement multiplier, Swiftness and Slowdown together. */
export function hasteMult(b: Buffs): number {
  if (b.haste > 0) return HASTE_RUNE_MULT;
  return b.slow > 0 ? MIRE_RUNE_MULT : 1;
}

/** Raise a Swiftness, clearing any Slowdown on the way up. */
export function startHaste(b: Buffs, secs: number): void {
  b.haste = secs;
  b.slow = 0;
}

/** Land a Slowdown on a player. Refused outright while Swiftness is up, which is the same rule from
 *  the other side: you cannot re-mire someone who has just spent a charge escaping. Returns true if
 *  it stuck. */
export function applySlow(b: Buffs, secs: number): boolean {
  if (b.haste > 0) return false;
  b.slow = Math.max(b.slow, secs);
  return true;
}

export function furyMult(b: Buffs): number {
  return b.fury > 0 ? FURY_RUNE_MULT : 1;
}

/** Fraction of an incoming hit that Aegis eats. 0 when it is not up. */
export function aegisCut(b: Buffs): number {
  return b.aegis > 0 ? AEGIS_RUNE_CUT : 0;
}

export function furyReady(b: Buffs): boolean {
  return b.furyLock <= 0 && b.fury <= 0 && b.debt <= 0;
}

export function aegisReady(b: Buffs): boolean {
  return b.aegisLock <= 0 && b.aegis <= 0;
}

/** Raise an Aegis and start the five minutes before the next one. */
export function startAegis(b: Buffs, secs: number): void {
  b.aegis = secs;
  b.aegisLock = AEGIS_LOCK_S;
}

/** Start a Fury: the burst, the debt that follows it, and the lock. */
export function startFury(b: Buffs, burstS: number, debtS: number): void {
  b.fury = burstS;
  // The debt covers the burst as well as the five minutes after it, so that `debt` is simply "how
  // long until this is over".
  b.debt = burstS + debtS;
  b.debtTick = burstS + FURY_DEBT_TICK_S;
  b.furyLock = FURY_LOCK_S;
}

/** Death clears the effects but NOT the locks. */
export function clearBuffsOnDeath(b: Buffs): void {
  b.haste = 0;
  b.slow = 0;
  b.aegis = 0;
  b.fury = 0;
  b.debt = 0;
  b.debtTick = 0;
}
