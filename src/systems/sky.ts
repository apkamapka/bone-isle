/**
 * The time of day and the weather.
 *
 * A day lasts one real hour, as in Tibia. Both are read straight off the clock,
 * so they are the same for everybody and nothing about them is saved or sent.
 * What a map makes of them is its `sky` in content/maps.ts, and the open sea's
 * in content/sea.ts.
 */
import { MAPS, type MapSky, type Weather, type WorldKey } from "../content/maps.ts";
import { VOYAGE } from "../content/sea.ts";
import { clamp } from "../util.ts";

/** Real seconds in one day. */
export const DAY_S = 3600;
/** How long one weather lasts, and how long it takes to come and to go. */
export const WEATHER_S = 420;
const TURN_S = 25;

let clock: () => number = () => Date.now() / 1000;

/** Seconds, the same for everybody. */
export function skyTime(): number {
  return clock();
}

/** Tests turn the clock by hand; null gives the real one back. */
export function setSkyClock(fn: (() => number) | null): void {
  clock = fn ?? (() => Date.now() / 1000);
}

/** TEST ONLY: one weather and one hour everywhere, until undefined gives the real
 *  ones back. */
let forced: Weather | null | undefined;
let forcedHour: number | undefined;
export function forceWeather(w: Weather | null | undefined): void {
  forced = w;
}
export function forceHour(h: number | undefined): void {
  forcedHour = h;
}

/** The hour of the day, 0 to 24. Every full real hour is midnight. */
export function hourOf(t: number = clock()): number {
  return ((t % DAY_S) / DAY_S) * 24;
}

/** How much daylight there is, 0 to 1: dawn from five to seven, dusk from
 *  seven to nine in the evening. */
export function daylight(hour: number): number {
  const ease = (v: number): number => v * v * (3 - 2 * v);
  if (hour < 12) return ease(clamp((hour - 5) / 2, 0, 1));
  return ease(clamp((21 - hour) / 2, 0, 1));
}

export interface Sky {
  /** 1 is full day, 0 is night. */
  light: number;
  /** Inside the rock: no day, no weather, only what lamps show. */
  cave: boolean;
  weather: Weather | null;
  /** How much of that weather there is, 0 to 1. It comes and goes slowly. */
  much: number;
}

/** The same number, 0 to 1, for the same words every time. */
function dice(what: string, n: number): number {
  let h = 0x811c9dc5 ^ n;
  for (let i = 0; i < what.length; i++) h = Math.imul(h ^ what.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** The weather a sky has at a moment. `where` keeps two islands from always
 *  having the same. */
function weatherAt(sky: MapSky, where: string, t: number): { weather: Weather | null; much: number } {
  if (forced !== undefined) return { weather: forced, much: forced ? 1 : 0 };
  const spell = Math.floor(t / WEATHER_S);
  let roll = dice(where, spell);
  for (const [kind, share] of Object.entries(sky.weather ?? {}) as [Weather, number][]) {
    if (roll < share) {
      const at = t - spell * WEATHER_S;
      return { weather: kind, much: clamp(Math.min(at, WEATHER_S - at) / TURN_S, 0, 1) };
    }
    roll -= share;
  }
  return { weather: null, much: 0 };
}

/** What the sky looks like right now over a map, or over the open sea. */
export function skyOver(key: WorldKey | "sea", t: number = clock()): Sky {
  if (key !== "sea" && MAPS[key].underground) return { light: 0, cave: true, weather: null, much: 0 };
  const sky = (key === "sea" ? VOYAGE.sky : MAPS[key].sky) ?? {};
  return {
    light: sky.time === "night" ? 0 : sky.time === "day" ? 1 : daylight(forcedHour ?? hourOf(t)),
    cave: false,
    ...weatherAt(sky, key, t),
  };
}

/** A storm throws a bolt somewhere in every stretch of this length. */
const BOLT_EVERY_S = 11;

/** Seconds since lightning last struck there; Infinity when it has not. */
export function sinceLightning(key: WorldKey | "sea", t: number = clock()): number {
  if (skyOver(key, t).weather !== "storm") return Infinity;
  for (let n = Math.floor(t / BOLT_EVERY_S); n > t / BOLT_EVERY_S - 2; n--) {
    const at = (n + dice(`${key} bolt`, n) * 0.9) * BOLT_EVERY_S;
    if (at <= t) return t - at;
  }
  return Infinity;
}
