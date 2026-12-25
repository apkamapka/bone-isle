/**
 * What has started but not landed yet.
 *
 * A swing is decided when the arm starts and felt when the blade arrives, and
 * an arrow is felt when it gets there. Whoever strikes says how long that takes
 * (systems/anims.ts knows the frames) and what happens then.
 */
import type { World } from "../world/types.ts";

interface Blow {
  world: World;
  t: number;
  land: () => void;
}

const blows: Blow[] = [];

/** Do this on `world` in `s` seconds, unless the player has left it by then. */
export function landIn(world: World, s: number, land: () => void): void {
  if (s <= 0) land();
  else blows.push({ world, t: s, land });
}

/** Run the clock. A blow may start another one: that one waits its own turn. */
export function tickBlows(world: World, dt: number): void {
  const due: Blow[] = [];
  for (let i = blows.length - 1; i >= 0; i--) {
    const b = blows[i];
    if (b.world !== world) {
      blows.splice(i, 1);
      continue;
    }
    b.t -= dt;
    if (b.t > 0) continue;
    blows.splice(i, 1);
    due.unshift(b);
  }
  for (const b of due) b.land();
}

export function clearBlows(): void {
  blows.length = 0;
}

export function pendingBlows(): number {
  return blows.length;
}
