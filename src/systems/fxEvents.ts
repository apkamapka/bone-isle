/**
 * What the game wants SEEN and HEARD, said as data.
 *
 * The rules never draw and never play a sound: they say what happened and go
 * on. One listener is installed today (fxClient.ts), which shows it at once. A
 * server will collect a tick's events and send each to the players it concerns.
 *
 *   - An event with a PLACE (a world and a spot in it) is for whoever can see
 *     that place: a damage number, a spell, the sound of a hit.
 *   - A float marked `self`, a sound with no `at`, a tone, a buzz and a log
 *     line are for the character the code is acting for.
 *
 * State does not belong here. A burning tile hurts whoever stands on it, so it
 * lives in fields.ts; this is for things that happen once and are then the
 * client's to animate and forget.
 */
import type { Element, Tier } from "./elements.ts";
import type { ActName } from "./anims.ts";
import type { Shot, World } from "../world/types.ts";

/* ---- the vocabulary -------------------------------------------------- */

/** Every sound the game can ask for. The waveforms are in sound/synth.ts. */
export type SfxId =
  | "hit" | "whiff" | "bow" | "knock" | "hurt" | "block" | "death" | "kill"
  | "levelup" | "skillup" | "chop" | "mine" | "heal" | "buff" | "mire" | "fury"
  | "cast" | "rune" | "portal" | "eat" | "coins" | "reward" | "splash"
  | "build" | "forge" | "chime" | "mobheal"
  | "thunder" | "paper" | "burn" | "freeze" | "crumble" | "gust" | "gate";

/** Which aura a flare shows. Its picture is `fx-aura-<name>` (gfx/auraFx.ts). */
export type AuraName = "guard" | "fury" | "mend" | "speed" | "slow" | "recall";

/** The pictures a spell can ask for (gfx/spellFx.ts draws them). */
export type FxSlot = "bolt" | "burst" | "wave" | "nova" | "hit" | "rune" | "field";

/** The shape of a tone's oscillator. */
export type Wave = "sine" | "square" | "triangle" | "sawtooth";

/** Who an act belongs to when it is the player's: creatures and townsfolk have
 *  ids from 1 up. */
export const PLAYER_ID = 0;

/** How fast a spell's bolt crosses the map, px/s. Matches the arrow, so a
 *  fireball and an arrow fired at the same creature arrive together. */
export const BOLT_SPEED = 1040;

/** How long a bolt is in the air. The logic times the bloom that follows a bolt with this, and the
 *  client draws the flight with the same number, so an explosion never beats its own fireball to
 *  the ground. */
export function boltFlight(fromX: number, fromY: number, toX: number, toY: number): number {
  return Math.max(0.06, Math.hypot(toX - fromX, toY - fromY) / BOLT_SPEED);
}

/** A spot in a world, in world pixels. */
export interface Spot {
  world: World;
  x: number;
  y: number;
}

export type FxEvent =
  /** A sound. With `at`, anyone who can see that spot hears it; without, only
   *  the acting character does. */
  | { fx: "sound"; id: SfxId; at?: Spot }
  /** Shake the acting character's phone. */
  | { fx: "buzz"; pattern: number | number[] }
  /** Words drifting up from a spot. `self`: for the acting character only. */
  | { fx: "float"; world: World; x: number; y: number; text: string; color: string; self: boolean }
  /** Open this window for the acting character: something new is waiting in it. */
  | { fx: "show"; window: "map" | "companion" }
  /** A line in the acting character's Server Log. */
  | { fx: "log"; text: string; color?: string }
  /** A short synthesised blip for the acting character: a stack landing in a
   *  bag, a sword going on, a coin purse changing hands. `slide` bends the
   *  pitch by that many Hz over the blip. */
  | { fx: "tone"; freq: number; dur: number; wave: Wave; vol: number; slide?: number }
  /** A creature or townsperson says something over its head. `who` is its id. */
  | { fx: "speech"; world: World; x: number; y: number; who: number; text: string; color: string }
  /** A blow told: a puff of light on whoever it landed on, or the picture `fx-<art>`. */
  | { fx: "spark"; world: World; x: number; y: number; art?: string }
  /** Someone starts to do something: play that animation on them, once. */
  | { fx: "act"; world: World; who: number; act: ActName }
  /** An arrow or a creature's missile in flight. Its hit lands as it arrives. */
  | { fx: "shot"; world: World; shot: Shot }
  /** One pass of an aura flare centred on a spot. */
  | { fx: "flare"; world: World; x: number; y: number; name: AuraName; scale: number }
  /** A spell's bloom on one TILE, `delay` seconds from now. */
  | { fx: "blast"; world: World; tx: number; ty: number; el: Element; tier: Tier; slot: FxSlot; delay: number }
  /** A spell's projectile between two points. Cosmetic, like a shot. */
  | { fx: "bolt"; world: World; fromX: number; fromY: number; toX: number; toY: number; el: Element; tier: Tier };

/* ---- the plumbing ---------------------------------------------------- */

export type FxSink = (ev: FxEvent) => void;

const sinks: FxSink[] = [];

/** Listen to every event from now on. Returns the function that stops it. */
export function onFx(sink: FxSink): () => void {
  sinks.push(sink);
  return () => {
    const i = sinks.indexOf(sink);
    if (i >= 0) sinks.splice(i, 1);
  };
}

/** Report one event. With nobody listening it simply goes nowhere. */
export function emit(ev: FxEvent): void {
  for (const s of sinks) s(ev);
}

/* ---- the words the logic actually writes ----------------------------- */

export function sound(id: SfxId, at?: Spot): void {
  emit(at ? { fx: "sound", id, at } : { fx: "sound", id });
}

export function buzz(pattern: number | number[]): void {
  emit({ fx: "buzz", pattern });
}

/** A fact about a spot: damage, a heal, a miss, a buff going on. */
export function floatAt(world: World, x: number, y: number, text: string, color: string): void {
  emit({ fx: "float", world, x, y, text, color, self: false });
}

/** Words for the acting character only: a refusal, an advance, a reward. */
export function floatSelf(world: World, x: number, y: number, text: string, color: string): void {
  emit({ fx: "float", world, x, y, text, color, self: true });
}

export function showWindow(window: "map" | "companion"): void {
  emit({ fx: "show", window });
}

export function logLine(text: string, color?: string): void {
  emit(color === undefined ? { fx: "log", text } : { fx: "log", text, color });
}

export function tone(freq: number, dur: number, wave: Wave, vol: number, slide?: number): void {
  emit(slide === undefined ? { fx: "tone", freq, dur, wave, vol } : { fx: "tone", freq, dur, wave, vol, slide });
}

export function speech(world: World, who: number, x: number, y: number, text: string, color: string): void {
  emit({ fx: "speech", world, x, y, who, text, color });
}

/** A blow told on whoever stands here. */
export function spark(world: World, x: number, y: number, art?: string): void {
  emit(art === undefined ? { fx: "spark", world, x, y } : { fx: "spark", world, x, y, art });
}

/** Someone (by id, PLAYER_ID for the player) starts an animation. */
export function act(world: World, who: number, name: ActName): void {
  emit({ fx: "act", world, who, act: name });
}

export function projectile(world: World, shot: Shot): void {
  emit({ fx: "shot", world, shot });
}

export function flare(world: World, x: number, y: number, name: AuraName, scale = 1): void {
  emit({ fx: "flare", world, x, y, name, scale });
}

/** Light a tile. Coordinates are TILE indices, as every caller thinks in tiles. */
export function blast(
  world: World, tx: number, ty: number, el: Element, tier: Tier, slot: FxSlot, delay = 0,
): void {
  emit({ fx: "blast", world, tx, ty, el, tier, slot, delay });
}

/** Throw a bolt. Returns its flight time so the caller can time the bloom after it. */
export function bolt(
  world: World, fromX: number, fromY: number, toX: number, toY: number, el: Element, tier: Tier,
): number {
  emit({ fx: "bolt", world, fromX, fromY, toX, toY, el, tier });
  return boltFlight(fromX, fromY, toX, toY);
}
