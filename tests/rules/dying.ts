import { ok, section } from "../kit.ts";
import { fighter, room, withDice } from "../arena.ts";
import * as cfg from "../../src/config.ts";
import { TOWN } from "../../src/content/maps.ts";
import { createGame, travelTo } from "../../src/game.ts";
import * as items from "../../src/items.ts";
import { applyDeathPenalty, hurtPlayer } from "../../src/systems/combat.ts";
import { resetSkills, skills } from "../../src/systems/skills.ts";
import { tickGame } from "../../src/tick/tick.ts";
import { PLAYER_BODY } from "../../src/world/types.ts";

const still = { axis: () => ({ dx: 0, dy: 0 }), reading: () => false, arrive: () => {} };
const WORN = { weapon: "testSword2", body: "testBody2", boots: "testBoots2" } as const;

section("dying young costs next to nothing", () => {
  const w = room(9, 9);
  const p = fighter(4, 4, cfg.DEATH_PENALTY_LEVEL - 1, WORN);
  items.addItem(p.bag, "wood", 5);
  p.exp = 100;
  applyDeathPenalty(w, p);
  ok(p.exp === 95 && p.level === cfg.DEATH_PENALTY_LEVEL - 1, "five hundredths of the level in hand");
  ok(!!p.pack && items.bagCount(p.bag, "wood") === 5 && w.corpses.length === 0, "the backpack stays on");
});

section("dying to a monster", () => {
  resetSkills();
  skills.sword.lv = 60;
  const w = room(9, 9);
  const p = fighter(4, 4, 14, { ...WORN, amulet: "aolAmulet" });
  items.addItem(p.bag, "wood", 12);
  const total = cfg.totalExpFor(14);
  withDice(0, () => applyDeathPenalty(w, p));
  const now = cfg.totalExpFor(p.level) + p.exp;
  ok(now === Math.floor(total * 0.95), "five percent of all experience is gone");
  ok(p.level === 13 && p.exp < p.expNext, "which can take a level with it");
  ok(skills.sword.lv < 60 || skills.sword.pts === 0, "and five percent of every skill");
  const body = w.corpses[0];
  const pack = body?.items.find((s) => s?.kind === "backpack");
  ok(body?.name === PLAYER_BODY && !!pack?.items?.some((s) => s?.kind === "wood" && s.n === 12),
    "the backpack stays with the body, everything in it");
  ok(p.pack === null && p.bag.length === 0, "and is gone from the back");
  ok(p.eq.weapon === "testSword2" && p.eq.body === "testBody2" && p.eq.amulet === "aolAmulet",
    "worn gear stays on, and an Amulet of Loss is not spent on it");
  ok(body.t === 30 * 60 && body.life === 30 * 60, "the body lies there for half an hour");
  resetSkills();
});

section("dying to another player", () => {
  const w = room(9, 9);
  const p = fighter(4, 4, 30, WORN);
  withDice(0, () => applyDeathPenalty(w, p, true));
  ok(!p.eq.weapon && !p.eq.body && !p.eq.boots, "worn gear may drop");
  const kinds = w.corpses[0].items.flatMap((s) => (s ? [s.kind] : []));
  ok(kinds.includes("testSword2") && kinds.includes("backpack"), "onto the same body");

  const lucky = fighter(4, 4, 30, WORN);
  withDice(cfg.PVP_EQ_DROP_CHANCE, () => applyDeathPenalty(w, lucky, true));
  ok(lucky.eq.weapon === "testSword2", "each piece only sometimes");

  const saved = fighter(4, 4, 30, { ...WORN, amulet: "aolAmulet" });
  withDice(0, () => applyDeathPenalty(w, saved, true));
  ok(saved.eq.weapon === "testSword2" && saved.eq.amulet === null, "an Amulet of Loss breaks and saves it all");
  ok(saved.pack === null, "but not the backpack");
});

section("what is bound never leaves its owner", () => {
  const w = room(9, 9);
  const p = fighter(4, 4, 30);
  items.addItem(p.bag, "oldKey", 1);
  items.addItem(p.bag, "wood", 3);
  applyDeathPenalty(w, p);
  ok(!!p.pack && items.bagCount(p.bag, "oldKey") === 1 && items.bagCount(p.bag, "wood") === 0, "the key stays, the wood does not");
  const pack = w.corpses[0].items.find((s) => s?.kind === "backpack");
  ok(items.bagCount(pack!.items!, "oldKey") === 0, "and there is no second key on the body");
});

section("a blessing halves the experience lost, once", () => {
  const w = room(9, 9);
  const p = fighter(4, 4, 40);
  const total = cfg.totalExpFor(40);
  p.blessed = true;
  applyDeathPenalty(w, p);
  ok(cfg.totalExpFor(p.level) + p.exp === Math.floor(total * 0.975) && !p.blessed, "two and a half percent, and it is spent");
});

section("waking up in town", () => {
  resetSkills();
  const g = createGame();
  travelTo(g, "isle");
  const P = g.player;
  P.level = 20;
  P.expNext = cfg.expNeeded(20);
  items.addItem(P.bag, "wood", 3);
  const where = g.current;
  ok(hurtPlayer(where, P, 1e6) && P.dead, "a hit too many");
  ok(where.corpses.some((c) => c.name === PLAYER_BODY), "the body is on the isle");
  for (let i = 0; i < 4 * 60 && P.dead; i++) tickGame(g, 1 / 60, still);
  ok(!P.dead && g.current.key === TOWN && P.hp === P.maxhp, "three seconds later you are up again in town");
  const at = where.corpses.find((c) => c.name === PLAYER_BODY)!;
  for (let i = 0; i < 29 * 60; i++) tickGame(g, 1, still);
  ok(where.corpses.includes(at), "the body waits, also while nobody is on that map");
  for (let i = 0; i < 70; i++) tickGame(g, 1, still);
  ok(!where.corpses.includes(at), "but not for more than half an hour");
});
