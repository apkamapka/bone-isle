import { ok, section } from "../kit.ts";
import { withDice } from "../arena.ts";
import { HOME, TOWN } from "../../src/content/maps.ts";
import { HOLD_OZ, SEA, SHIP, VOYAGE } from "../../src/content/sea.ts";
import { carryCap } from "../../src/entities/player.ts";
import { createGame, homeChests, homeWorld, travelTo, type Game } from "../../src/game.ts";
import { haul, refit, setSail, takeOffered, useScrap } from "../../src/intents/sea.ts";
import { portalAt } from "../../src/intents/ground.ts";
import * as items from "../../src/items.ts";
import { loadGame, saveGame } from "../../src/save.ts";
import {
  atSea, fogSight, gainPiece, hasPiece, noWayTo, sea, sightOf, townTier, voyageSeconds,
} from "../../src/systems/sea.ts";
import { hurtPlayer } from "../../src/systems/combat.ts";
import { skills } from "../../src/systems/skills.ts";
import { tickGame } from "../../src/tick/tick.ts";
import type { TickControls } from "../../src/tick/controls.ts";
import { placeWalker, tileCenter, toTile } from "../../src/world/grid.ts";

const still: TickControls = { axis: () => ({ dx: 0, dy: 0 }), reading: () => false, arrive: () => {} };
const go = (g: Game, tx: number, ty: number): void => placeWalker(g.player, tileCenter(tx), tileCenter(ty));
const run = (g: Game, s: number, each: () => void = () => {}): void => {
  for (let t = 0; t < s; t += 0.1) { tickGame(g, 0.1, still); each(); }
};
/** Step onto the way on this map and be carried. */
const through = (g: Game): void => {
  const pt = g.current.portals.find((p) => p.dest === "shore" || p.dest === HOME)!;
  g.player.tpCd = 0;
  go(g, toTile(pt.x), toTile(pt.y));
  tickGame(g, 0.01, still);
  tickGame(g, 0.01, still);
};
/** Sail there on a quiet sea. */
const sail = (g: Game, to: keyof typeof SEA): void => {
  withDice(0.99, () => { setSail(g, to); run(g, voyageSeconds() + 1); });
};

section("the sea map", () => {
  const g = createGame();
  ok(sea().pieces.join() === "town" && noWayTo("isle") === "unknown", "it starts with the town's piece alone");
  travelTo(g, TOWN);
  takeOffered(g, "sailorXebeka", 0);
  ok(!hasPiece("isle"), "nobody hands a piece over from across the square");
  const old = g.current.npcs.find((n) => n.key === "oldSailor")!;
  go(g, old.tx, old.ty + 1);
  takeOffered(g, "sailorXebeka", 0);
  ok(hasPiece("isle"), "the old sailor gives his");
  const bag = g.player.bag;
  items.addItem(bag, "hiddenScrap", 4);
  ok(sightOf("hidden") === "none", "a hidden island cannot be guessed at");
  useScrap(g, "hiddenScrap");
  ok(sightOf("hidden") === "outline", "the first scrap shows an outline in the fog");
  useScrap(g, "hiddenScrap");
  ok(sightOf("hidden") === "named" && noWayTo("hidden") === "unknown", "the next one its name");
  useScrap(g, "hiddenScrap");
  ok(sightOf("hidden") === "whole" && noWayTo("hidden") === "hull", "the last opens it, to a ship that can take the seas there");
  useScrap(g, "hiddenScrap");
  ok(items.bagCount(bag, "hiddenScrap") === 1, "and a spare one is kept to trade");
});

section("a voyage", () => {
  const g = createGame();
  gainPiece("isle");
  ok(!setSail(g, "dark") && !atSea(), "nobody sails where their map does not show the way");
  through(g);
  ok(g.current.key === TOWN, "the gangway leads to the island the ship lies at");
  ok(!setSail(g, "isle"), "the ship does not leave without you");
  through(g);
  ok(g.current.key === HOME, "and the pier back aboard");
  withDice(0.99, () => {
    ok(setSail(g, "isle") && atSea(), "anchor up");
    ok(!setSail(g, "town"), "one voyage at a time");
    through(g);
    ok(g.current.key === HOME, "nobody steps off at sea");
    go(g, 12, 9);
    const g2 = (saveGame(g), loadGame()!);
    ok(sea().voyage?.to === "isle", "a voyage goes on after a break");
    run(g2, voyageSeconds() + 1);
    ok(!atSea() && sea().moored === "isle", "and ends");
    ok(skills.sail.lv > 10 || skills.sail.pts > 40, "having taught something about sailing");
    const before = g2.player.exp + g2.player.level * 1e6;
    through(g2);
    ok(g2.current.key === "isle" && sea().landed.includes("isle"), "a first landing is a discovery");
    ok(g2.player.exp + g2.player.level * 1e6 > before, "and worth experience");
    const again = g2.player.exp + g2.player.level * 1e6;
    through(g2);
    through(g2);
    ok(g2.player.exp + g2.player.level * 1e6 === again, "once");
  });
});

section("a passenger sees an island and does not discover it", () => {
  const g = createGame();
  sea().moored = "dark";
  through(g);
  run(g, 0.3);
  ok(g.current.key === "dark" && !sea().landed.includes("dark") && !hasPiece("dark"), "it is not on their map");
});

section("without a ship at the pier", () => {
  const g = createGame();
  travelTo(g, "isle");
  const pier = g.current.portals.find((p) => p.dest === HOME)!;
  ok(portalAt(g, pier.x, pier.y) === null, "nothing can be thrown aboard");
  through(g);
  ok(g.current.key === TOWN, "a ferry takes you to town");
  sea().moored = "isle";
  through(g);
  ok(g.current.key === HOME && sea().moored === "town", "where your ship comes back for you");
});

section("things happen at sea", () => {
  const g = createGame();
  const deck = homeWorld(g);
  const P = g.player;
  gainPiece("isle");
  P.hp = P.maxhp = 9999;
  // A low roll: something will climb aboard, and the fog is not empty.
  withDice(0.01, () => {
    setSail(g, "isle");
    go(g, 12, 9);
    let raiders = 0;
    let drifted = 0;
    run(g, voyageSeconds() - 1, () => { raiders = Math.max(raiders, deck.monsters.length); drifted = Math.max(drifted, deck.passage!.drift.length); });
    ok(raiders > 0 && !deck.safe, "something climbs aboard, and then the deck is no refuge");
    ok(deck.passage!.shadowAt !== null, "and a shadow passes in the fog for whoever holds a piece");
    ok(drifted > 0, "things drift by");
    run(g, 3);
    ok(!deck.monsters.length && deck.safe, "whatever is left goes over the side when you land");
  });

  const calm = createGame();
  gainPiece("isle");
  setSail(calm, "isle");
  run(calm, 0.2);
  const d = { id: 77, look: "crate", x: tileCenter(12), y: tileCenter(5), items: [{ kind: "wood" as const, n: 5 }] };
  homeWorld(calm).passage!.drift.push(d);
  go(calm, 12, 11);
  haul(calm, 77);
  ok(items.bagCount(calm.player.bag, "wood") === 0, "a boathook is only so long");
  go(calm, 12, 7);
  haul(calm, 77);
  ok(items.bagCount(calm.player.bag, "wood") === 5 && !homeWorld(calm).passage!.drift.includes(d), "but reaches from the rail");
});

section("death at sea", () => {
  const g = createGame();
  gainPiece("isle");
  withDice(0.99, () => {
    setSail(g, "isle");
    run(g, 5);
    hurtPlayer(g.current, g.player, 99999, true);
    run(g, 4);
  });
  ok(g.current.key === TOWN && !atSea() && sea().moored === "town", "you and your ship are both back in the harbour");
});

section("a better ship", () => {
  const g = createGame();
  ok(!refit(g, "sails"), "nothing is free");
  for (const k of ["wood", "iron", "steel"] as const) items.addItem(homeChests(g)[0], k, 900);
  const slow = voyageSeconds();
  const light = carryCap(g.player);
  ok(refit(g, "sails") && voyageSeconds() < slow, "sails make a voyage shorter");
  ok(refit(g, "hold") && carryCap(g.player) === light + HOLD_OZ[1], "a hold carries more");
  gainPiece("hidden");
  ok(refit(g, "hull") && noWayTo("hidden") === null, "a hull opens rough seas");
  ok(refit(g, "hull") && !refit(g, "hull") && sea().ship.hull === 3, "up to the third level");
  sea().moored = "isle";
  ok(!refit(g, "sails") && sea().ship.sails === 2, "and only in the harbour");
  ok(Object.values(SHIP).every((p) => p.does.length === 3), "every level says what it does");
  const seen = fogSight();
  skills.sail.lv = 30;
  ok(voyageSeconds() < VOYAGE.seconds * 0.85 && fogSight() > seen, "a sailor is faster too, and sees further in the fog");
});

section("the town looks after whoever has seen the sea", () => {
  createGame();
  ok(townTier() === 1, "at first a little");
  sea().landed.push("isle");
  ok(townTier() === 1, "one island is where everybody starts");
  sea().landed.push("dark", "hidden");
  ok(townTier() === 3, "three are as good as it gets");
});

section("a saved sea", () => {
  const g = createGame();
  gainPiece("isle");
  Object.assign(sea(), { landed: ["town", "isle"], moored: "isle", scraps: { hidden: 2 }, access: "all" });
  sea().ship.hull = 2;
  saveGame(g);
  createGame();
  loadGame();
  const s = sea();
  ok(s.pieces.join() === "town,isle" && s.landed.length === 2 && s.moored === "isle", "pieces, landings and where the ship lies");
  ok(s.scraps.hidden === 2 && s.ship.hull === 2 && s.access === "all", "scraps, the ship and who may board it");
  const data = JSON.parse(localStorage.getItem("bone-isle-save-v2")!);
  data.sea = { pieces: ["isle", "gone", 7], landed: "no", moored: "gone", scraps: { hidden: 99, gone: 1 }, ship: { hull: 9 }, voyage: { to: "gone", left: 5, of: 9 } };
  localStorage.setItem("bone-isle-save-v2", JSON.stringify(data));
  loadGame();
  const t = sea();
  ok(t.pieces.join() === "town,isle" && t.moored === "town" && t.voyage === null && t.ship.hull === 1 && t.scraps.hidden === 2, "and what no longer exists is forgotten");
  delete data.sea;
  localStorage.setItem("bone-isle-save-v2", JSON.stringify(data));
  loadGame();
  ok(sea().pieces.join() === "town", "an older save starts with the town's piece");
});
