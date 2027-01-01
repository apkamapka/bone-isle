import { ok, section } from "../kit.ts";
import { chestOn } from "../arena.ts";
import { HOME, TOWN } from "../../src/content/maps.ts";
import { createGame, depot, homeWorld, travelTo, type Game } from "../../src/game.ts";
import * as items from "../../src/items.ts";
import { SAVE_V, deleteSave, hasSave, loadGame, saveGame } from "../../src/save.ts";
import { footprint } from "../../src/systems/building.ts";
import { skills } from "../../src/systems/skills.ts";
import { attunedState, markAttuned } from "../../src/systems/tower.ts";
import { feetBlocked } from "../../src/world/collision.ts";
import { placeWalker, tileCenter } from "../../src/world/grid.ts";
import { placeOnGround } from "../../src/world/ground.ts";
import { PLAYER_BODY, Tile } from "../../src/world/types.ts";

const KEY = "bone-isle-save-v2";
const stored = (): Record<string, any> => JSON.parse(localStorage.getItem(KEY)!);
const store = (d: unknown): void => { localStorage.setItem(KEY, JSON.stringify(d)); };

const pad = (tx: number, ty: number, n: number): [number, number][] =>
  Array.from({ length: n * n }, (_, i) => [tx + (i % n), ty + Math.floor(i / n)]);

function lived(): Game {
  deleteSave();
  const g = createGame();
  const P = g.player;
  travelTo(g, "isle");
  placeWalker(P, tileCenter(20), tileCenter(19));
  P.level = 23;
  P.exp = 77;
  P.taskPoints = 4;
  P.eq.weapon = "testSword2";
  items.addItem(P.bag, "wood", 12);
  const inner = items.newContainer("backpack")!;
  items.addItem(inner.items!, "steel", 3);
  items.addStack(P.bag, inner);
  skills.sword.lv = 33;
  markAttuned("storm");
  items.addItem(chestOn(homeWorld(g)).inv!, "iron", 9);
  depot(g)[37] = { kind: "coal", n: 5 };
  g.opened.push("treasure:cave:26,20");
  placeOnGround(g.current, "stone", 2, tileCenter(22), tileCenter(19));
  g.current.corpses.push({ id: 1, name: PLAYER_BODY, x: 700, y: 640, items: items.corpseBag([{ kind: "wood", n: 1 }]), t: 1200, life: 1800 });
  g.current.explored[5] = 1;
  return g;
}

section("a save brings everything back", () => {
  const g = lived();
  saveGame(g);
  ok(hasSave() && stored().v === SAVE_V, "it is written");
  skills.sword.lv = 10;
  const b = loadGame()!;
  const P = b.player;
  ok(b.current.key === "isle" && P.tx === 20 && P.ty === 19, "the same square of the same map");
  ok(P.level === 23 && P.exp === 77 && P.taskPoints === 4 && P.eq.weapon === "testSword2", "level, points, gear");
  ok(skills.sword.lv === 33 && attunedState().includes("storm"), "skills and elements");
  ok(items.bagCount(P.bag, "wood") === 12 && items.bagCount(P.bag, "steel") === 3, "the backpack, and the pack inside it");
  const chest = homeWorld(b).structures.find((s) => s.key === "chest")!;
  ok(items.bagCount(chest.inv!, "iron") === 9, "the chest at home");
  ok(depot(b)[37]?.kind === "coal" && depot(b)[37]?.n === 5 && stored().depot.length === 38, "the depot, every thing in its place");
  ok(b.opened.length === 1, "which treasures are empty");
  ok(b.current.ground.some((s) => s.kind === "stone" && s.n === 2), "what lies on the ground");
  const body = b.current.corpses.find((c) => c.name === PLAYER_BODY);
  ok(body?.t === 1200 && body.life === 1800, "your body, with the time it has left");
  ok(b.current.explored[5] === 1 && b.current.explored[6] === 0, "and what the small map has uncovered");
});

section("the old game's characters start anew", () => {
  store({ v: 14, player: { level: 90, bag: [], eq: {} }, world: "home" });
  ok(loadGame() === null, "a save from before the rebuild is not read");
  store({ v: SAVE_V + 1 });
  ok(loadGame() === null, "nor is one from a newer game than this");
  localStorage.setItem(KEY, "{oops");
  ok(loadGame() === null, "nor a broken one");
  deleteSave();
  ok(!hasSave() && loadGame() === null, "and without one there is nothing to read");
});

section("a character from before the depot", () => {
  saveGame(lived());
  const d = stored();
  d.v = 20;
  delete d.depot;
  store(d);
  const b = loadGame()!;
  ok(b.player.level === 23 && depot(b).every((s) => s === null) && depot(b).length > 0, "is read, and finds it empty");
});

section("a pack may change anything under a save", () => {
  saveGame(lived());
  const d = stored();
  d.current = "sunkenCity";
  d.player.eq.head = "crownOfYesterday";
  d.player.eq.boots = "testSword1";
  d.player.pack.items[9] = { kind: "crownOfYesterday", n: 1 };
  d.ground.isle.push({ kind: "crownOfYesterday", n: 1, x: 1, y: 1 });
  d.ground.sunkenCity = [{ kind: "wood", n: 1, x: 1, y: 1 }];
  d.corpses.isle.push({ name: "dodo", x: 1, y: 1, items: [], t: 5 });
  d.explored.isle = "10x10:100";
  d.outfit.current = "emperor";
  d.slots = [{ type: "nonsense" }, 7];
  d.player.ammo = "crownOfYesterday";
  store(d);
  const b = loadGame()!;
  ok(b.current.key === HOME, "a map that is gone sends you home");
  ok(b.player.eq.head === null && b.player.eq.boots === null && b.player.eq.weapon === "testSword2", "gear that is gone is gone, the rest stays");
  ok(items.bagCount(b.player.bag, "wood") === 12, "the backpack survives a lost item");
  ok(b.worlds.isle.ground.length === 1 && !b.worlds.isle.corpses.some((c) => c.name === "dodo"), "so does the ground");
  ok(b.worlds.isle.explored.every((v) => v === 0), "a map of another size is uncovered again");
  ok(b.player.ammo === null, "and no arrow is loaded that does not exist");

  const e = stored();
  Object.assign(e, d, { current: "isle" });
  e.player.x = 3;
  e.player.y = 3;
  store(e);
  const c = loadGame()!;
  ok(c.current.key === "isle" && !feetBlocked(c.current, c.player.x, c.player.y), "a wall where you stood moves you to where the map begins");
});

section("chests outlive a redrawn ship", () => {
  saveGame(lived());
  const d = stored();
  const chest = d.home.find((s: { key: string }) => s.key === "chest");
  chest.tx = 0; // out in the water, as if the ship had changed its shape
  chest.ty = 0;
  d.home.push({ ...chest });
  store(d);
  const home = homeWorld(loadGame()!);
  const chests = home.structures.filter((s) => s.key === "chest");
  const squares = home.structures.flatMap((s) => pad(s.tx, s.ty, footprint(s.key)));
  ok(chests.length === 2 && squares.every(([x, y]) => home.tile[y][x] === Tile.Deck), "they stand on the nearest free deck");
  ok(new Set(squares.map(String)).size === squares.length, "and on nothing else");
  ok(chests.every((s) => items.bagCount(s.inv!, "iron") === 9), "with everything in them");
});

section("dead when saved", () => {
  const g = lived();
  g.player.hp = 0;
  g.player.dead = true;
  saveGame(g);
  const b = loadGame()!;
  ok(b.current.key === TOWN && b.player.hp === b.player.maxhp && !b.player.dead, "you wake up in town");
  deleteSave();
});
