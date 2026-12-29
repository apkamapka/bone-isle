/**
 * The elements at work in the world: what stands in the way until somebody with
 * the right element awake in them clears it. Where each one stands is in
 * maps.ts, and neighbours of a kind always give way together.
 *
 * No crystal is spent on it. After OPEN_S it is back, but never on top of
 * anybody or anything.
 */
import type { Element } from "../systems/elements.ts";
import type { SfxId } from "../systems/fxEvents.ts";

export type BarrierKind = "thorns" | "ford" | "pillar" | "gate" | "boulder" | "gust";

export interface BarrierDef {
  name: string;
  /** The element that clears it. A gate has none: its pillar moves it. */
  el?: Element;
  /** Said to someone who cannot clear it. */
  hint: string;
  /** Said when it gives way. */
  done: string;
  sound: SfxId;
  /** How long it takes to give way or to come back, for the picture. */
  turnS: number;
}

export const BARRIERS: Readonly<Record<BarrierKind, BarrierDef>> = {
  thorns: {
    name: "Thorns", el: "fire", sound: "burn", turnS: 0.8,
    hint: "Thorns. Fire would clear them.", done: "the thorns burn away",
  },
  ford: {
    name: "Deep water", el: "ice", sound: "freeze", turnS: 0.8,
    hint: "Too deep to wade. If only it froze.", done: "the water freezes over",
  },
  pillar: {
    name: "Old mechanism", el: "storm", sound: "gate", turnS: 0.3,
    hint: "An old mechanism. Lightning would wake it.", done: "the mechanism wakes",
  },
  gate: {
    name: "Stone gate", sound: "gate", turnS: 0.8,
    hint: "It will not budge. Something else must open it.", done: "the gate opens",
  },
  boulder: {
    name: "Boulder", el: "earth", sound: "crumble", turnS: 0.8,
    hint: "A boulder. The earth itself would have to move it.", done: "the boulder crumbles",
  },
  gust: {
    name: "Whirl of wind", el: "shadow", sound: "gust", turnS: 0.8,
    hint: "The wind rises from the chasm. It does not know you yet.", done: "the wind carries you across",
  },
};

/** Seconds a way stays open. */
export const OPEN_S = 90;
