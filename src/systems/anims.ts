/**
 * How a character's pictures move: the one table the rules and the screen share.
 *
 * It mirrors the sprite packs. Every animation is a strip of frames with one
 * row per direction, in the order of `DIRS`; death is a single row and its
 * last frame stays on the ground as the body. The rules need this too: a blow
 * lands on the frame where the blade arrives, not on the frame the arm starts.
 */

/** The four ways a character can face, in the order the packs lay out rows. */
export type Dir = "up" | "right" | "down" | "left";
export const DIRS: readonly Dir[] = ["up", "right", "down", "left"];

export type AnimName = "idle" | "walk" | "attack" | "shoot" | "cast" | "super" | "death";
/** The animations something DOES, as opposed to the ones it is found in. */
export type ActName = "attack" | "shoot" | "cast" | "super";

export interface AnimDef {
  frames: number;
  fps: number;
  loop: boolean;
  /** The frame that counts, from 1: the hit, or the shot leaving the hand. */
  hit?: number;
}

export const ANIMS: Readonly<Record<AnimName, AnimDef>> = {
  idle: { frames: 6, fps: 5, loop: true },
  // The stride follows the ground covered (WALK_CYCLE_PX), so fps is only a fallback.
  walk: { frames: 6, fps: 9, loop: true },
  attack: { frames: 5, fps: 12, loop: false, hit: 3 },
  shoot: { frames: 6, fps: 16, loop: false, hit: 5 },
  cast: { frames: 6, fps: 16, loop: false, hit: 5 },
  super: { frames: 8, fps: 12, loop: false, hit: 5 },
  death: { frames: 7, fps: 9, loop: false },
};

/** The order the rows stand in on a character's sheet (see gfx/actors.ts). */
export const SHEET_ORDER: readonly AnimName[] = ["idle", "walk", "attack", "shoot", "cast", "super", "death"];

/** Ground covered by one full stride of a grown man, in px. Faster feet, faster legs. */
export const WALK_CYCLE_PX = 48;

/** Where one character's pictures keep a time of their own (content/looks.ts). */
export interface OwnTime {
  /** Frames a second. */
  fps?: Partial<Record<AnimName, number>>;
  /** The frame an act lands on, from 1. */
  hits?: Partial<Record<ActName, number>>;
}

export function fpsOf(anim: AnimName, own?: OwnTime): number {
  return own?.fps?.[anim] ?? ANIMS[anim].fps;
}

/** Seconds from the start of an act to the frame where it lands. */
export function hitDelay(act: ActName, own?: OwnTime): number {
  return ((own?.hits?.[act] ?? ANIMS[act].hit ?? 1) - 1) / fpsOf(act, own);
}

/** The way to face for a step or a look along (dx, dy). Sideways wins a near tie,
 *  because the side view shows the most of what the figure is doing. */
export function dirToward(dx: number, dy: number, current: Dir): Dir {
  if (!dx && !dy) return current;
  if (Math.abs(dy) > Math.abs(dx) * 1.4) return dy < 0 ? "up" : "down";
  return dx < 0 ? "left" : "right";
}
