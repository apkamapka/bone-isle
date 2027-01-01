/** What a player asks of the sea and of their ship: to set sail, to refit it, to
 *  haul something aboard, to glue a piece onto the map. */
import { aboard, homeChests, homeWorld, type Game } from "../game.ts";
import { TILE } from "../config.ts";
import { HOME_PIECE, SEA, SHIP, type PieceKey, type ShipPart } from "../content/sea.ts";
import { TALKS, type TalkKey } from "../content/talks.ts";
import { TOWN } from "../content/maps.ts";
import { amount, removeItem, type ItemKind } from "../items.ts";
import { NPC_DEFS } from "../entities/npcs.ts";
import { dist } from "../util.ts";
import { canAfford, payCost } from "../systems/building.ts";
import {
  ACCESS, atSea, gainPiece, gainScrap, noWayTo, pieceOfScrap, sea, shipLevel, voyageSeconds,
  type Access, type NoWay,
} from "../systems/sea.ts";
import { saveNow } from "../systems/persist.ts";
import { showWindow, sound, tone } from "../systems/fxEvents.ts";
import { nearNpc, tell } from "./actor.ts";
import { handOver } from "./ground.ts";

const NO = "#e0a06a";

/** Why the ship stays where it is, in words. */
export const NO_WAY: Readonly<Record<NoWay, string>> = {
  sailing: "You are under way already.",
  here: "Your ship lies here.",
  unknown: "Your map does not show the way.",
  fog: "Nothing but fog. Nobody knows the way yet.",
  hull: "Rough seas: the ship needs a stronger hull.",
};

/** Weigh anchor. Only from aboard: the ship does not leave without you. */
export function setSail(g: Game, to: PieceKey): boolean {
  if (!(to in SEA)) return false;
  const why = noWayTo(to);
  if (why) { tell(g, NO_WAY[why], NO); return false; }
  if (!aboard(g)) { tell(g, "go aboard your ship first", NO); return false; }
  const s = sea();
  const of = voyageSeconds();
  s.voyage = { from: s.moored, to, left: of, of };
  homeWorld(g).passage = undefined;
  tell(g, `anchor up: ${SEA[to].name}`, "#8ab6ff");
  sound("gust");
  saveNow(g);
  return true;
}

/** Can the ship be worked on right now? Only in the harbour, with you there. */
export function atShipyard(g: Game): boolean {
  return !atSea() && sea().moored === HOME_PIECE && (aboard(g) || g.current.key === TOWN);
}

/** Raise one part of the ship by a level. */
export function refit(g: Game, part: ShipPart): boolean {
  if (!(part in SHIP)) return false;
  const level = shipLevel(part);
  if (level === 3) return false;
  const next = (level + 1) as 2 | 3;
  const cost = SHIP[part].cost[level - 1];
  if (!atShipyard(g)) { tell(g, "only in the harbour", NO); return false; }
  const bag = g.player.bag;
  if (!canAfford(bag, cost, homeChests(g))) { tell(g, "not enough materials", "#d96a5a"); return false; }
  payCost(bag, cost, homeChests(g));
  sea().ship[part] = next;
  tell(g, `${SHIP[part].name} ${"I".repeat(next)}: ${SHIP[part].does[next - 1].toLowerCase()}`, "#b9e07f");
  sound("build");
  saveNow(g);
  return true;
}

/** Say who may come aboard. */
export function letAboard(a: Access): void {
  if (ACCESS.includes(a)) sea().access = a;
}

/** How far a boathook reaches. */
const HOOK_PX = 4.5 * TILE;

/** Pull something out of the water. */
export function haul(g: Game, id: number): void {
  const P = g.player;
  const p = g.current.passage;
  const d = p?.drift.find((q) => q.id === id);
  if (!p || !d) return;
  if (dist(P.x, P.y, d.x, d.y) > HOOK_PX) { tell(g, "too far for the boathook", NO); return; }
  p.drift.splice(p.drift.indexOf(d), 1);
  tell(g, `hauled aboard: ${d.items.map((s) => amount(s.kind, s.n)).join(", ")}`, "#ffe9a8");
  for (const s of d.items) handOver(g, s.kind, s.n);
  sound("splash", { world: g.current, x: d.x, y: d.y });
}

/** Glue a scrap from the backpack onto the map. */
export function useScrap(g: Game, kind: ItemKind): void {
  const k = pieceOfScrap(kind);
  if (!k) return;
  const got = gainScrap(k);
  if (got === "had") { tell(g, "your map has that piece already", NO); return; }
  removeItem(g.player.bag, kind, 1);
  tell(g, got === "whole" ? `Your map shows the way to ${SEA[k].name}!` : "one more scrap on your sea map", "#ffe9a8");
  sound("paper");
  showWindow("map");
  saveNow(g);
}

/** Take the piece of the map that somebody offers in a conversation. */
export function takeOffered(g: Game, talk: TalkKey, answer: number): void {
  const k = TALKS[talk].answers[answer]?.gives;
  if (!k || !nearNpc(g, (n) => NPC_DEFS[n.key].role === "talk") || !gainPiece(k)) return;
  tell(g, "A piece of the sea map!", "#ffe9a8");
  sound("paper");
  tone(520, 0.2, "triangle", 0.05, 120);
  showWindow("map");
  saveNow(g);
}
