/** "Write this character down now", for the few moments that must not wait for the autosave: a
 *  one-time chest opened, an errand taken or handed in. The rules only say so; whoever runs the
 *  game decides how (main.ts here, the server's own write there), and with nobody listening it goes
 *  nowhere. */
import type { Game } from "../game.ts";

type Saver = (g: Game) => void;

let saver: Saver | null = null;

/** Decide how "save now" is done. Returns the function that undoes it. */
export function onSaveNow(fn: Saver): () => void {
  saver = fn;
  return () => {
    if (saver === fn) saver = null;
  };
}

/** Write this game's character down now, however this process writes. */
export function saveNow(g: Game): void {
  saver?.(g);
}
