import { ok, section } from "../kit.ts";
import { arena, mob } from "../arena.ts";
import { OPEN_S } from "../../src/content/barriers.ts";
import type { Thing } from "../../src/content/maps.ts";
import { createGame, type Game } from "../../src/game.ts";
import { useBarrier } from "../../src/intents/barriers.ts";
import { markAttuned } from "../../src/systems/tower.ts";
import type { Element } from "../../src/systems/elements.ts";
import { barrierAt, tickBarriers } from "../../src/world/barriers.ts";
import { lineOfSight } from "../../src/world/collision.ts";
import { placeOnGround } from "../../src/world/ground.ts";
import { placeWalker, tileCenter, walkable } from "../../src/world/grid.ts";
import type { World } from "../../src/world/types.ts";

const LEGEND: Record<string, Thing> = {
  H: { is: "barrier", kind: "thorns" },
  O: { is: "barrier", kind: "ford" },
  B: { is: "barrier", kind: "boulder" },
  L: { is: "barrier", kind: "pillar", id: "a" },
  G: { is: "barrier", kind: "gate", id: "a" },
  Y: { is: "barrier", kind: "gust", id: "b" },
  S: { is: "spawn" },
};

/** A game in which the player stands on this square of a map drawn here. */
function on(rows: string[], tx: number, ty: number, ...awake: Element[]): { g: Game; w: World } {
  const g = createGame();
  const w = arena(rows, LEGEND);
  g.current = w;
  placeWalker(g.player, tileCenter(tx), tileCenter(ty));
  for (const el of awake) markAttuned(el);
  return { g, w };
}
const NOBODY = { tx: -1, ty: -1 };

section("an element clears its obstacle", () => {
  const rows = ["#########", "#S.H..H.#", "#..H....#", "#########"];
  const { g, w } = on(rows, 1, 1);
  const thorn = barrierAt(w, 3, 1)!;
  useBarrier(g, thorn);
  ok(!walkable(w, 3, 1), "not from afar");
  placeWalker(g.player, tileCenter(2), tileCenter(1));
  useBarrier(g, thorn);
  ok(!walkable(w, 3, 1), "not without its element");
  markAttuned("ice");
  useBarrier(g, thorn);
  ok(!walkable(w, 3, 1), "nor with another");
  markAttuned("fire");
  useBarrier(g, thorn);
  ok(walkable(w, 3, 1) && walkable(w, 3, 2), "with it, and its neighbours go too");
  ok(!walkable(w, 6, 1), "but not the thorns further off");
  tickBarriers(w, OPEN_S - 1, NOBODY);
  ok(walkable(w, 3, 1), "it stays open for a while");
  tickBarriers(w, 2, { tx: 3, ty: 2 });
  ok(walkable(w, 3, 1), "never grows back over anybody");
  mob(w, "rat", 3, 1);
  tickBarriers(w, 2, NOBODY);
  ok(walkable(w, 3, 1), "whoever they are");
  w.monsters.length = 0;
  placeOnGround(w, "wood", 1, tileCenter(3), tileCenter(1));
  tickBarriers(w, 2, NOBODY);
  ok(walkable(w, 3, 1), "nor over what somebody dropped");
  w.ground.length = 0;
  tickBarriers(w, 2, NOBODY);
  ok(!walkable(w, 3, 1) && !walkable(w, 3, 2), "and then it is back");
});

section("water freezes and a boulder crumbles", () => {
  const { g, w } = on(["#########", "#.OO.B..#", "#########"], 1, 1, "ice", "earth");
  ok(!walkable(w, 2, 1) && !walkable(w, 5, 1), "both stand in the way");
  useBarrier(g, barrierAt(w, 2, 1)!);
  ok(walkable(w, 2, 1) && walkable(w, 3, 1), "the whole ford freezes at once");
  placeWalker(g.player, tileCenter(4), tileCenter(1));
  useBarrier(g, barrierAt(w, 5, 1)!);
  ok(walkable(w, 5, 1), "a boulder is gone");
});

section("a pillar opens its gate", () => {
  const { g, w } = on(["#########", "#..G....#", "#L.#...L#", "#########"], 2, 1, "storm");
  const y = tileCenter(1);
  ok(!lineOfSight(w, tileCenter(1), y, tileCenter(5), y), "nobody sees or shoots through a shut gate");
  useBarrier(g, barrierAt(w, 3, 1)!);
  ok(!walkable(w, 3, 1), "lightning does nothing to the gate itself");
  useBarrier(g, barrierAt(w, 1, 2)!);
  ok(walkable(w, 3, 1) && lineOfSight(w, tileCenter(1), y, tileCenter(5), y), "the pillar opens it");
  ok(!walkable(w, 1, 2), "and stays a pillar");
  tickBarriers(w, OPEN_S - 5, NOBODY);
  useBarrier(g, barrierAt(w, 1, 2)!);
  tickBarriers(w, OPEN_S - 5, NOBODY);
  ok(walkable(w, 3, 1), "touched again, it holds the gate for longer");
  tickBarriers(w, 10, NOBODY);
  ok(!walkable(w, 3, 1) && !lineOfSight(w, tileCenter(1), y, tileCenter(5), y), "then it shuts");
});

section("the wind carries over a chasm", () => {
  const { g, w } = on(["##########", "#.YvvvY..#", "##########"], 1, 1);
  ok(!walkable(w, 4, 1), "nobody walks on nothing");
  useBarrier(g, barrierAt(w, 2, 1)!);
  ok(g.player.tx === 1, "it does not lift a stranger");
  markAttuned("shadow");
  useBarrier(g, barrierAt(w, 2, 1)!);
  ok(g.player.tx === 6, "it carries whoever it knows");
  useBarrier(g, barrierAt(w, 6, 1)!);
  ok(g.player.tx === 2, "and back");
  placeWalker(g.player, tileCenter(1), tileCenter(1));
  mob(w, "rat", 6, 1);
  useBarrier(g, barrierAt(w, 2, 1)!);
  ok(g.player.tx === 7, "never onto somebody's square");
});
