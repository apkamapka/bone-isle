/** What a player asks of their companion: which one it is, what it does, which
 *  diamonds are set in it. */
import { onHome, type Game } from "../game.ts";
import { COMPANIONS, DIAMONDS, type CompanionKind, type DiamondKey, type Order } from "../content/companions.ts";
import { TOWN } from "../content/maps.ts";
import {
  chooseCompanion, companion, hasCompanion, orderCompanion, recolorCompanion, toggleDiamond,
} from "../systems/companion.ts";
import { saveNow } from "../systems/persist.ts";
import { sound, tone } from "../systems/fxEvents.ts";
import { tell } from "./actor.ts";

/** Take the one that was offered. */
export function pickCompanion(g: Game, kind: CompanionKind, color: number): void {
  if (!chooseCompanion(kind, color, g.player.level)) return;
  tell(g, `${COMPANIONS[kind].name === "Bird" ? "A bird lands" : `A ${COMPANIONS[kind].name.toLowerCase()} sits down`} beside you.`, "#9fe8a8");
  sound("reward");
  saveNow(g);
}

/** Another colour: in the harbour only. */
export function recolor(g: Game, color: number): void {
  if (!hasCompanion()) return;
  if (g.current.key !== TOWN) { tell(g, "only in the harbour", "#e0a06a"); return; }
  recolorCompanion(color);
  tone(480, 0.05, "sine", 0.04, 60);
}

export function orderIt(o: Order): void {
  orderCompanion(o);
  tone(420, 0.05, "sine", 0.04, 40);
}

/** Set a diamond, or take it out: on the ship only. */
export function setGem(g: Game, k: DiamondKey): void {
  if (!onHome(g)) { tell(g, "diamonds are set on your ship", "#e0a06a"); return; }
  const was = companion().set.includes(k);
  if (!toggleDiamond(k)) { tell(g, "no socket free", "#e0a06a"); return; }
  tell(g, `${DIAMONDS[k].name} ${was ? "taken out" : "set"}`, DIAMONDS[k].color);
  sound("chime");
  saveNow(g);
}
