import { ok, section } from "../kit.ts";
import { withDice } from "../arena.ts";
import { TILE } from "../../src/config.ts";
import { HOME, TOWN } from "../../src/content/maps.ts";
import type { NpcKey } from "../../src/content/npcs.ts";
import { SHELF, TASKS } from "../../src/content/tasks.ts";
import { TALKS } from "../../src/content/talks.ts";
import { SHOPS, bestBuyer, whoseRole } from "../../src/entities/npcs.ts";
import { createGame, homeChests, homeWorld, onHome, travelTo, type Game } from "../../src/game.ts";
import { castCrystal, recall } from "../../src/intents/cast.ts";
import { build, craft, makeGem, smelt, upgrade } from "../../src/intents/craft.ts";
import { buyFromShelf, changeOutfit, dyeOutfit, takeTask, turnInTask } from "../../src/intents/npcs.ts";
import { buyOffer } from "../../src/intents/tower.ts";
import { buy, sell } from "../../src/intents/trade.ts";
import { openTreasure, treasureOpened } from "../../src/intents/treasure.ts";
import { changeCoins } from "../../src/intents/use.ts";
import * as items from "../../src/items.ts";
import { CHEST_SLOTS, canPlaceAt } from "../../src/systems/building.ts";
import { clearBlows } from "../../src/systems/blows.ts";
import { recordKill } from "../../src/systems/kills.ts";
import * as T from "../../src/systems/tasks.ts";
import { markAttuned } from "../../src/systems/tower.ts";
import { outfitState } from "../../src/systems/outfit.ts";
import { placeWalker, tileCenter } from "../../src/world/grid.ts";
import type { Structure } from "../../src/world/types.ts";

const go = (g: Game, tx: number, ty: number): void => placeWalker(g.player, tileCenter(tx), tileCenter(ty));
const inTown = (who?: NpcKey): Game => {
  const g = createGame();
  travelTo(g, TOWN);
  if (who) beside(g, who);
  return g;
};
const beside = (g: Game, who: NpcKey): void => {
  const n = g.current.npcs.find((q) => q.key === who)!;
  go(g, n.tx, n.ty + 1);
};
const count = (g: Game, k: items.ItemKind): number => items.bagCount(g.player.bag, k);
const slay = (kind: "rat" | "wolf", n: number): void => {
  for (let i = 0; i < n; i++) { recordKill(kind); T.onTaskKill(kind); }
};

section("shops", () => {
  const g = inTown("armourer");
  const npc = g.current.npcs.find((n) => n.key === "armourer")!;
  items.giveGold(g.player.bag, 200);
  const price = SHOPS.armourer!.entries.find((e) => e.kind === "testHelm1")!;
  buy(g, npc, "testHelm1");
  ok(count(g, "testHelm1") === 1 && g.player.gold === 200 - price.buy, "gold for goods");
  sell(g, npc, "testHelm1");
  ok(count(g, "testHelm1") === 0 && g.player.gold === 200 - price.buy + price.sell, "and back, for less");
  sell(g, npc, "testHelm1");
  ok(g.player.gold === 200 - price.buy + price.sell, "nothing for nothing");
  go(g, npc.tx + 6, npc.ty + 3);
  buy(g, npc, "testHelm1");
  ok(count(g, "testHelm1") === 0, "not from across the square");
  const full = inTown("armourer");
  full.player.bag.fill({ kind: "testSword1", n: 1 });
  sell(full, full.current.npcs.find((n) => n.key === "armourer")!, "testSword1");
  ok(count(full, "testSword1") === items.contentsOf(full.player.pack!)!.length, "a full bag refuses the sale instead of losing the coins");
  ok(Object.values(SHOPS).every((s) => s!.entries.every((e) => !e.buy || !e.sell || e.sell < e.buy)), "no shop pays more than it asks");
  ok(bestBuyer("testBody3")!.name === whoseRole("shop"), "the forge can say who buys it");
});

section("the money changer", () => {
  const g = inTown("banker");
  items.addItem(g.player.bag, "goldCoin", 100);
  changeCoins(g, "platinumCoin", 1);
  ok(count(g, "platinumCoin") === 1 && count(g, "goldCoin") === 0, "a hundred gold, one platinum");
  go(g, 20, 13);
  changeCoins(g, "goldCoin", 1);
  ok(count(g, "platinumCoin") === 1, "only over the counter");
});

section("the task board", () => {
  const g = inTown("clerk");
  const P = g.player;
  T.resetTasks();
  const [rats, beasts] = TASKS;
  slay("rat", 5);
  takeTask(g, rats.id);
  ok(T.isActive(rats.id) && T.progressOf(rats) === 0, "it counts from the moment you take it");
  takeTask(g, beasts.id);
  ok(!T.isActive(beasts.id), "a board has nothing for you above your level");
  slay("rat", 7);
  slay("wolf", 3);
  ok(T.progressOf(rats) === 7, "only its own creatures count");
  T.abandonTask(rats.id);
  slay("rat", 2);
  takeTask(g, rats.id);
  ok(T.progressOf(rats) === 7, "dropping it keeps the tally");
  turnInTask(g, rats.id);
  ok(P.taskPoints === 0, "unfinished work pays nothing");
  slay("rat", rats.goal.need);
  const exp = P.exp;
  turnInTask(g, rats.id);
  ok(P.taskPoints === rats.reward.points && P.gold === rats.reward.gold && (P.exp !== exp || P.level > 1), "points, gold and experience");
  ok(!T.isActive(rats.id) && T.claimsOf(rats.id) === 1, "and it is off the list");
  P.level = 40;
  T.acceptTask(rats.id, 40);
  ok(T.progressOf(rats) === 7, "what was killed over the count is kept for the next round");
  ok(T.pointsFor(rats, 1) === rats.reward.points && T.pointsFor(rats, rats.reqLevel + T.TP_LEVEL_GAP + 1) === 0, "no points far below your level");
  T.resetTasks();
  for (const t of TASKS.slice(0, 3)) T.acceptTask(t.id, 40);
  ok(T.activeTasks().length === 3 && !T.acceptTask(TASKS[3].id, 40), "three at a time");
  T.resetTasks();
  T.acceptTask(rats.id, 40);
  slay("rat", rats.goal.need);
  P.bag.fill({ kind: "testSword1", n: 1 });
  turnInTask(g, rats.id);
  ok(T.isActive(rats.id), "no room for the purse, no hand-in");
  T.resetTasks();
});

section("what the points buy", () => {
  const g = inTown("clerk");
  const P = g.player;
  T.resetTasks();
  P.taskPoints = 50;
  buyFromShelf(g, SHELF[0].id);
  ok(P.taskPoints === 50, "a rank comes first");
  T.loadTaskState({ ...T.taskState(), earned: 100 } as never);
  buyFromShelf(g, SHELF[0].id);
  ok(P.taskPoints === 50 - SHELF[0].price && count(g, "blessingScroll") === 1, "then the thing is yours");
  buyFromShelf(g, "outfitKnight");
  beside(g, "tailor");
  changeOutfit(g, "knight");
  ok(outfitState().current === "knight", "an outfit goes to the wardrobe");
  dyeOutfit(g, "primary", 5);
  ok(outfitState().primary === 5, "where dyes are free");
  T.resetTasks();
});

section("conversations", () => {
  for (const [key, t] of Object.entries(TALKS)) {
    ok(t.answers.length > 0, `${key} can be answered`);
    ok(t.answers.every((a) => !a.to || a.to in TALKS), `${key} leads somewhere`);
  }
});

section("building on the ship", () => {
  const g = createGame();
  const home = homeWorld(g);
  ok(onHome(g) && home.structures.some((s) => s.key === "chest" && s.inv!.length === CHEST_SLOTS[1]), "a new game starts there, with a chest");
  const P = g.player;
  const free = (key: "forge" | "tower"): [number, number] => {
    for (let y = 5; y < 13; y++) for (let x = 5; x < 20; x++) if (canPlaceAt(home, key, x, y)) return [x, y];
    throw new Error("the ship is full");
  };
  const put = (key: "forge" | "tower"): ReturnType<typeof build> => {
    const [x, y] = free(key);
    return build(g, key, (x + 1) * TILE, (y + 1) * TILE);
  };
  ok(put("forge") === "poor", "nothing is free");
  const chest = homeChests(g)[0];
  items.addItem(chest, "wood", 999);
  items.addItem(chest, "stone", 999);
  items.addItem(chest, "bones", 400);
  items.addItem(chest, "coal", 400);
  items.addItem(chest, "iron", 400);
  items.addItem(chest, "steel", 400);
  ok(put("forge") === "built", "what lies in the chest pays too");
  ok(build(g, "tower", 1, 1) === "blocked", "not on the water");
  const forge = home.structures.find((s) => s.key === "forge")!;
  ok(!canPlaceAt(home, "tower", forge.tx + 1, forge.ty), "nor on top of each other");
  go(g, forge.tx - 1, forge.ty + 1);
  P.pack = items.newContainer("backpack");
  craft(g, items.RECIPES[0]);
  ok(count(g, "arrow") === 10, "a forge makes arrows");
  items.addItem(P.bag, "testBody3", 1);
  smelt(g, "testBody3");
  ok(count(g, "testBody3") === 0, "and melts gear down");
  makeGem(g);
  ok(count(g, "essentialGem") === 0, "gems need its third tier");
  upgrade(g, forge);
  upgrade(g, forge);
  ok(forge.tier === 3, "which it can be raised to");
  for (const k of ["ratTail", "wolfSkin", "spiderVenom"] as const) items.addItem(P.bag, k, 1);
  items.addItem(P.bag, "coal", 5);
  makeGem(g);
  ok(items.countAcross([P.bag, ...homeChests(g)], "essentialGem") === 1, "then three trophies make one");
  travelTo(g, "isle");
  ok(build(g, "tower", 500, 500) === "away", "and nothing is built anywhere else");
});

section("the tower and its crystals", () => {
  const g = createGame();
  const home = homeWorld(g);
  const tower: Structure = { id: 990001, key: "tower", tx: 9, ty: 9, tier: 1, anim: 0, hurtT: 0 };
  home.structures.push(tower);
  go(g, 8, 10);
  const P = g.player;
  items.addItem(P.bag, "platinumCoin", 90);
  buyOffer(g, "fireEmberShard");
  ok(count(g, "fireEmberShard") === 0, "an element asleep sells nothing");
  markAttuned("fire");
  buyOffer(g, "fireEmberShard");
  const n = count(g, "fireEmberShard");
  ok(n > 0, "awake, it does");
  buyOffer(g, "firePyreShard");
  ok(count(g, "firePyreShard") === 0, "up to the tower's own tier");

  travelTo(g, "isle");
  clearBlows();
  const m = g.current.monsters.find((q) => q.kind === "wolf")!;
  go(g, m.tx - 3, m.ty);
  P.target = { kind: "mob", id: m.id };
  const hp = m.hp;
  withDice(0.5, () => castCrystal(g, "fireEmberShard"));
  ok(count(g, "fireEmberShard") === n - 1 && m.hp === hp, "a crystal is spent as it is thrown");
  travelTo(g, TOWN);
  ok((castCrystal(g, "fireEmberShard"), count(g, "fireEmberShard")) === n - 1, "and never thrown in town");
  items.addItem(P.bag, "recallCrystal", 1);
  recall(g);
  ok(g.current === home && count(g, "recallCrystal") === 0, "Recall takes you to your ship");
});

section("a one-time chest", () => {
  const g = createGame();
  travelTo(g, "cave");
  const chest = g.current.structures.find((s) => s.key === "treasure")!;
  openTreasure(g, chest);
  ok(!treasureOpened(g, chest), "not from afar");
  go(g, chest.tx - 1, chest.ty);
  const P = g.player;
  P.bag.fill({ kind: "testSword1", n: 1 });
  openTreasure(g, chest);
  ok(!treasureOpened(g, chest), "a key is never left on the ground for want of room");
  P.bag.fill(null);
  openTreasure(g, chest);
  ok(treasureOpened(g, chest) && count(g, "oldKey") === 1 && count(g, "platinumCoin") === 5, "it pays what the map says");
  openTreasure(g, chest);
  ok(count(g, "oldKey") === 1, "once");
  ok(g.worlds[HOME] !== g.current, "and remembers whose it was");
});
