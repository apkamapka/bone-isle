/**
 * What the game's tick needs from whoever is playing.
 *
 * The tick moves the game on by one frame and runs without a screen. The few
 * things in it that belong to the person at the controls it asks for, instead
 * of reaching into the keyboard or the windows. In the browser main.ts answers;
 * on a server the answers will come from the player's last message.
 */
import type { Target } from "../entities/player.ts";

export interface TickControls {
  /** Which way the keys or the stick point: each of dx, dy in -1..1. */
  axis(): { dx: number; dy: number };
  /** Is a box up on this player's screen? While it is, the feet stop and a
   *  portal under them waits until it is closed. */
  reading(): boolean;
  /** The player has walked up to something that is used rather than fought: a
   *  body, a stack on the ground, a townsperson, a building. */
  arrive(t: Target): void;
}

/** What one tick did that the client has to follow. */
export interface TickReport {
  /** The player was face down: only the clocks and the spells moved on. */
  dead: boolean;
  /** The player stepped by hand, which cancels any errand the client was
   *  walking them to. */
  steered: boolean;
}
