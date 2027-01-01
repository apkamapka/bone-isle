import { ok, section } from "../kit.ts";
import { TOWN } from "../../src/content/maps.ts";
import { createGame, travelTo } from "../../src/game.ts";
import { tickGame } from "../../src/tick/tick.ts";
import { portalTiles } from "../../src/world/collision.ts";
import { arena, fighter, mob, pass, room } from "../arena.ts";
import { MONSTER_SLEEP_TILES, MONSTER_AGGRO_HIT_S, PLAYER_BASE_SPEED, SPEED_PER_LEVEL } from "../../src/config.ts";
import { playerSpeed } from "../../src/entities/player.ts";
import { Crowd } from "../../src/world/crowd.ts";
import {
  atCenter, chebTiles, findPath, glideWalker, placeWalker, stepDir, tileCenter, tryStep, walkable,
} from "../../src/world/grid.ts";

const at = (tx: number, ty: number) => ({ x: tileCenter(tx), y: tileCenter(ty), tx, ty });

section("walking goes tile by tile", () => {
  const w = room(9, 9);
  const e = at(4, 4);
  const taken = (tx: number, ty: number) => tx === 5 && ty === 4;
  ok(!tryStep(w, e, 1, 0, taken) && e.tx === 4, "nobody steps onto a taken square");
  ok(tryStep(w, e, 1, 1, taken) && e.tx === 5 && e.ty === 5, "a diagonal past them works, and claims its square at once");
  glideWalker(e, 3);
  ok(!atCenter(e), "the figure is still on its way");
  for (let i = 0; i < 64 && !atCenter(e); i++) glideWalker(e, 4);
  ok(e.x === tileCenter(5) && e.y === tileCenter(5), "a step once begun ends in the middle of the square");
  const d = stepDir(0.7, -0.7);
  ok(Math.abs(d.sx) === 1 && Math.abs(d.sy) === 1 && stepDir(1, 0).sy === 0, "a stick is read as one of eight ways");
  ok(!tryStep(w, at(1, 1), -1, 0), "walls stop everyone");
});

section("speed comes from the level", () => {
  const p = fighter(1, 1);
  ok(playerSpeed(p) === PLAYER_BASE_SPEED, "level 1 walks at the base speed");
  p.level = 50;
  ok(playerSpeed(p) === PLAYER_BASE_SPEED + 49 * SPEED_PER_LEVEL, "every level adds a little");
});

section("finding a way", () => {
  const w = arena([
    "#########",
    "#:::#:::#",
    "#:::#:::#",
    "#:::#:::#",
    "#:::::::#",
    "#########",
  ]);
  const path = findPath(w, 1, 1, 7, 1);
  const end = path[path.length - 1];
  ok(end.x === 7 && end.y === 1, "it leads round the wall to the goal");
  ok(path.every((t, i) => {
    const from = i ? path[i - 1] : { x: 1, y: 1 };
    return chebTiles(from.x, from.y, t.x, t.y) === 1 && walkable(w, t.x, t.y);
  }), "one free square after another");
  const blocked = (tx: number, ty: number) => tx === 4 && ty === 4;
  const near = findPath(w, 1, 1, 7, 1, blocked);
  ok(near.length > 0 && near.every((t) => t.x < 4), "with the only gap taken it leads as close as it can get");
  ok(findPath(w, 2, 2, 2, 2).length === 0, "nowhere to go is no way at all");
});

section("a goal nobody can reach costs little", () => {
  // The player on an islet, a pack on the shore: what used to stutter.
  const rows = Array.from({ length: 80 }, (_, y) =>
    Array.from({ length: 80 }, (_, x) => (Math.max(Math.abs(x - 40), Math.abs(y - 40)) === 4 ? "~" : ".")).join(""));
  const w = arena(rows);
  const t0 = performance.now();
  for (let i = 0; i < 200; i++) findPath(w, 10 + (i % 20), 10, 40, 40);
  const each = (performance.now() - t0) / 200;
  ok(each < 8, `a search that finds nothing takes ${each.toFixed(2)} ms on an 80x80 map`);
  const prey = { ...at(40, 40), dead: false };
  for (let i = 0; i < 40; i++) mob(w, "wolf", 30 + (i % 20), 32 - Math.floor(i / 20));
  const t1 = performance.now();
  pass(w, 5, prey);
  const tick = (performance.now() - t1) / 300;
  ok(tick < 4, `40 wolves that cannot get there cost ${tick.toFixed(2)} ms a frame`);
});

section("who stands where", () => {
  const w = room(9, 9);
  const m = mob(w, "rat", 3, 3);
  const c = new Crowd().read(w);
  ok(c.has(3, 3) && !c.has(4, 3), "a creature holds its square");
  c.move(3, 3, 4, 3);
  ok(!c.has(3, 3) && c.has(4, 3), "and gives it up when it steps");
  w.monsters.splice(w.monsters.indexOf(m), 1);
  ok(!c.read(w).has(3, 3) && !c.has(4, 3), "reading again forgets who is gone");
});

section("a pack surrounds its prey", () => {
  const w = room(24, 24);
  for (let i = 0; i < 4; i++) mob(w, "wolf", 4 + i, 12);
  const prey = { ...at(9, 12), dead: false };
  pass(w, 8, prey);
  const near = w.monsters.filter((m) => chebTiles(m.tx, m.ty, 9, 12) <= 1);
  ok(near.length === 4, `all four got to it instead of queueing (${near.length})`);
  ok(new Set(near.map((m) => `${m.tx},${m.ty}`)).size === 4, "each on a square of its own");
});

section("a corner does not end a chase", () => {
  const w = arena([
    "############",
    "#::::::::::#",
    "#::::::::::#",
    "#::::#####:#",
    "#::::#:::::#",
    "#::::#:::::#",
    "############",
  ]);
  const m = mob(w, "wolf", 4, 2);
  const prey = { ...at(8, 2), dead: false };
  pass(w, 0.5, prey);
  Object.assign(prey, at(10, 3)); // round the corner, out of sight
  pass(w, 0.2, prey);
  Object.assign(prey, at(9, 5));
  pass(w, 4, prey);
  ok(m.tx >= 7, "it follows to where it last saw them");
});

section("monsters far away sleep", () => {
  const w = room(MONSTER_SLEEP_TILES * 2 + 10, 8);
  const m = mob(w, "wolf", 2, 4);
  m.wanderT = 0;
  const prey = { ...at(MONSTER_SLEEP_TILES * 2 + 5, 4), dead: false };
  pass(w, 10, prey);
  ok(m.tx === 2 && m.ty === 4, "it does not even stroll");
  m.aggroT = MONSTER_AGGRO_HIT_S;
  m.seen = { tx: 20, ty: 4 };
  pass(w, 2, prey);
  ok(m.tx > 2, "unless it is after someone");
});

section("nobody falls down a manhole by the way", () => {
  const g = createGame();
  travelTo(g, TOWN);
  const P = g.player;
  const still = { axis: () => ({ dx: 0, dy: 0 }), reading: () => false, arrive: () => {} };
  const holes = g.current.portals.filter((p) => p.dest === "sewers" && p.span === 1);
  ok(holes.length >= 9, `there is one in every street (${holes.length})`);
  const links = new Set(holes.map((p) => p.link));
  ok(links.size === holes.length && g.worlds.sewers.portals.filter((p) => p.dest === TOWN).every((p) => links.has(p.link)),
    "and each comes out at a ladder of its own");
  for (const hole of holes) {
    const { tx, ty } = portalTiles(hole)[0];
    const sides = [[-2, 0, 2, 0], [0, -2, 0, 2]].filter(([a, b, c, d]) =>
      [[a, b], [c, d]].every(([ox, oy]) => walkable(g.current, tx + ox, ty + oy) && walkable(g.current, tx + ox / 2, ty + oy / 2)));
    for (const [a, b, c, d] of sides) {
      placeWalker(P, tileCenter(tx + a), tileCenter(ty + b));
      P.dest = { x: tileCenter(tx + c), y: tileCenter(ty + d) };
      for (let i = 0; i < 300 && P.dest; i++) tickGame(g, 1 / 30, still);
      ok(g.current.key === TOWN && P.tx === tx + c && P.ty === ty + d, `past the one at ${tx},${ty} one walks round it`);
    }
    placeWalker(P, tileCenter(tx), tileCenter(ty - 3));
    if (!walkable(g.current, tx, ty - 3)) placeWalker(P, tileCenter(tx), tileCenter(ty + 2));
    P.tpCd = 0;
    P.dest = { x: hole.x, y: hole.y };
    for (let i = 0; i < 300 && g.current.key === TOWN; i++) tickGame(g, 1 / 30, still);
    ok(g.current.key === "sewers", `whoever means the one at ${tx},${ty} goes down it`);
    travelTo(g, TOWN);
  }
});
