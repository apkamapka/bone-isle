/**
 * The client half of systems/fxEvents.ts: every event the rules report becomes
 * the sound, number, animation or flame it names. Once a server is in between,
 * this is where its events will arrive.
 */
import { onFx, type FxEvent } from "./systems/fxEvents.ts";
import { sfx, buzz, beep } from "./audio.ts";
import { addFloat, addSpark } from "./fx.ts";
import { playAct } from "./gfx/actors.ts";
import { addFlare } from "./gfx/auraFx.ts";
import { addBlast, addBolt } from "./gfx/spellFx.ts";
import { logServer, bubble } from "./systems/chat.ts";

/** How a window is opened; main.ts, which has them, says so. */
let opener: ((window: "map" | "companion") => void) | null = null;
export function setWindowOpener(fn: typeof opener): void {
  opener = fn;
}

/** Put one event on screen (or in the speakers, or in the log). */
export function playFx(ev: FxEvent): void {
  switch (ev.fx) {
    case "sound": sfx(ev.id); return;
    case "buzz": buzz(ev.pattern); return;
    case "float": addFloat(ev.world, ev.x, ev.y, ev.text, ev.color); return;
    case "log": logServer(ev.text, ev.color); return;
    case "show": opener?.(ev.window); return;
    case "tone": beep(ev.freq, ev.dur, ev.wave, ev.vol, ev.slide); return;
    case "speech": bubble(ev.who, ev.text, ev.color); return;
    case "spark": addSpark(ev.world, ev.x, ev.y, ev.art); return;
    case "act": playAct(ev.who, ev.act, performance.now() / 1000); return;
    case "shot": ev.world.shots.push(ev.shot); return;
    case "flare": addFlare(ev.world, ev.x, ev.y, ev.name, ev.scale); return;
    case "blast": addBlast(ev.world, ev.tx, ev.ty, ev.el, ev.tier, ev.slot, ev.delay); return;
    case "bolt": addBolt(ev.world, ev.fromX, ev.fromY, ev.toX, ev.toY, ev.el, ev.tier); return;
    default: {
      // A new kind of event that nobody draws is a type error here, not a
      // silent gap on screen.
      const unhandled: never = ev;
      void unhandled;
    }
  }
}

let installed = false;

/** Start playing the logic's events. Safe to call more than once. */
export function installFxClient(): void {
  if (installed) return;
  installed = true;
  onFx(playFx);
}
