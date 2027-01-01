import { ok, section } from "../kit.ts";
import { withDice } from "../arena.ts";
import { TILE } from "../../src/config.ts";
import { CABIN, HOME, TOWN } from "../../src/content/maps.ts";
import type { NpcKey } from "../../src/content/npcs.ts";
import { SHELF, TASKS } from "../../src/content/tasks.ts";
import { TALKS } from "../../src/content/talks.ts";
import { SHOPS, bestBuyer, whoseRole } from "../../src/entities/npcs.ts";
import { aboard, createGame, depot, homeChests, homeWorld, onHome, travelTo, type Game } from "../../src/game.ts";
import { castCrystal, recall } from "../../src/intents/cast.ts";
import { moveItems, refUsable } from "../../src/intents/containers.ts";
import { build, craft, makeGem, rebuild, smelt, upgrade } from "../../src/intents/craft.ts";
import { buyFromShelf, changeOutfit, dyeOutfit, takeTask, turnInTask } from "../../src/intents/npcs.ts";
import { buyOffer } from "../../src/intents/tower.ts";
import { buy, sell } from "../../src/intents/trade.ts";
import { openTreasure, treasureOpened } from "../../src/intents/treasure.ts";
import { changeCoins } from "../../src/intents/use.ts";
import * as items from "../../src/items.ts";
import { CHEST_SLOTS, DEPOT_COLS, canMoveTo, canPlaceAt, footprint, type StructKey } from "../../src/systems/building.ts";
import { clearBlows } from "../../src/systems/blows.ts";
import { companion } from "../../src/systems/companion.ts";
import { recordKill } from "../../src/systems/kills.ts";
import { gatherTick } from "../../src/systems/gather.ts";
import { hasPiece, leadsTo, sea } from "../../src/systems/sea.ts";
import * as T from "../../src/systems/tasks.ts";
import { markAttuned } from "../../src/systems/tower.ts";
import { outfitState } from "../../src/systems/outfit.ts";
import { tickVoyage } from "../../src/tick/voyage.ts";
import { placeWalker, tileCenter } from "../../src/world/grid.ts";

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
  const g = inTown("mayor");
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
  const g = inTown("mayor");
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
  ok(onHome(g) && home.structures.length === 0, "a new game starts there, on an empty deck");
  const put = (key: StructKey): ReturnType<typeof build> => {
    const half = footprint(key) / 2;
    for (let y = 5; y < 13; y++) {
      for (let x = 5; x < 20; x++) if (canPlaceAt(home, key, x, y)) return build(g, key, (x + half) * TILE, (y + half) * TILE);
    }
    throw new Error("the ship is full");
  };
  ok(put("dummy") === "built" && put("range") === "built", "the dummy and the target are the player's from the start");
  ok(put("chest") === "poor", "nothing else is free");
  const old = depot(g);
  items.addItem(old, "wood", 999);
  items.addItem(old, "stone", 999);
  items.addItem(old, "bones", 400);
  ok(put("chest") === "built" && homeChests(g).length === 2, "what lies in the depot pays too");
  ok(build(g, "chest", 1, 1) === "blocked", "not on the water");
  const chest = home.structures[home.structures.length - 1];
  ok(!canPlaceAt(home, "chest", chest.tx + 1, chest.ty), "nor on top of each other");
  upgrade(g, chest);
  upgrade(g, chest);
  ok(chest.tier === 3 && chest.inv!.length === CHEST_SLOTS[2], "a chest can be raised twice");
  ok(put("forge") === "blocked" && put("tower") === "blocked", "the workshops are the town's");
  ok(put("depot") === "blocked", "and the depot stays in the cabin");

  // ---- moving
  const dummy = home.structures.find((s) => s.key === "dummy")!;
  dummy.tier = 2;
  const was = [dummy.tx, dummy.ty] as const;
  const free: [number, number][] = [];
  for (let y = 5; y < 13; y++) for (let x = 5; x < 20; x++) if (canPlaceAt(home, "dummy", x, y)) free.push([x, y]);
  const [nx, ny] = free[free.length - 1];
  ok(rebuild(g, dummy, tileCenter(nx), tileCenter(ny)) === "built" && dummy.tx === nx && dummy.ty === ny, "anything on deck goes where the player wants it");
  ok(!home.solid[was[1]][was[0]] && home.solid[ny][nx] && dummy.tier === 2, "leaves its old square free, and stays what it is");
  ok(rebuild(g, dummy, tileCenter(chest.tx), tileCenter(chest.ty + 1)) === "blocked" && dummy.tx === nx, "but not into something else");
  ok(rebuild(g, dummy, tileCenter(1), tileCenter(1)) === "blocked", "nor overboard");
  ok(canMoveTo(home, chest, chest.tx + 1, chest.ty) || canMoveTo(home, chest, chest.tx - 1, chest.ty) || !canPlaceAt(home, "chest", chest.tx, chest.ty),
    "one step to the side does not run into itself");
  items.addItem(chest.inv!, "coal", 7);
  const door = home.portals.find((p) => p.dest === CABIN)!;
  ok(rebuild(g, chest, door.x, door.y + TILE) === "blocked", "nobody blocks the cabin's door");
  ok(items.bagCount(chest.inv!, "coal") === 7, "and a chest keeps what is in it");
  travelTo(g, "isle");
  ok(build(g, "chest", 500, 500) === "away" && rebuild(g, chest, 500, 500) === "away", "nothing is built anywhere else");
});

section("the cabin and its depot", () => {
  const g = createGame();
  const P = g.player;
  travelTo(g, CABIN);
  ok(aboard(g) && !onHome(g), "the cabin is aboard, and is not the deck");
  const box = g.current.structures.find((s) => s.key === "depot")!;
  const ref = { c: "stash", id: box.id } as const;
  const bag = { c: "bag" } as const;
  go(g, box.tx + 5, box.ty + 3);
  ok(!refUsable(g, ref), "one has to stand at it");
  go(g, box.tx, box.ty + 1);
  let stored = 0;
  for (let i = 0; i < 700; i++) {
    P.bag[0] = { kind: "testSword1", n: 1 };
    if (moveItems(g, bag, 0, ref, null, 1)) stored++;
  }
  ok(stored === 700 && items.bagCount(depot(g), "testSword1") === 700, "seven hundred swords go in");
  ok(depot(g).length % DEPOT_COLS === 0 && depot(g).filter((s) => s === null).length >= DEPOT_COLS, "and there is a free row still");
  depot(g).fill(null, 5);
  ok(depot(g).length < 100 && items.bagCount(depot(g), "testSword1") === 5, "emptied, it folds up again");
  P.bag[0] = { kind: "wood", n: 50 };
  ok(moveItems(g, bag, 0, ref, depot(g).length - 1, 50) && depot(g).some((s) => s?.kind === "wood"), "a thing may lie in any place of it");
  travelTo(g, HOME);
  ok(onHome(g) && !refUsable(g, ref), "out on deck it is out of reach");
  ok(homeChests(g).some((b) => items.bagCount(b, "wood") === 50), "though shops and workshops take from it");
  sea().voyage = { from: "town", to: "isle", left: 40, of: 60 };
  travelTo(g, CABIN);
  tickVoyage(g, 1);
  ok(sea().voyage!.left === 39, "a voyage goes on while its captain sleeps");
  tickVoyage(g, 60);
  ok(sea().voyage === null && sea().moored === "isle" && g.current.key === CABIN, "and ends without throwing anybody out of bed");
  const out = g.current.portals[0];
  ok(leadsTo(out, CABIN) === HOME, "from there one comes out on deck, wherever the ship lies");
});

section("gold on the ground", () => {
  const g = createGame();
  travelTo(g, "mine");
  const P = g.player;
  const heap = g.current.structures.find((s) => s.loose)!;
  ok(!g.current.solid[heap.ty][heap.tx], "stops nobody");
  go(g, heap.tx, heap.ty);
  const before = P.gold;
  openTreasure(g, heap);
  ok(treasureOpened(g, heap) && P.gold > before, "it can be picked up");
  const had = P.gold;
  openTreasure(g, heap);
  ok(P.gold === had, "once");
  const crystal = g.current.rocks.find((r) => r.gives === "quartz")!;
  while (!crystal.depleted) gatherTick(g.current, P, { kind: "rock", obj: crystal });
  ok(count(g, "quartz") === 6 && count(g, "stone") === 0, "and a crystal breaks into quartz");
  const lying = Object.values(g.worlds).flatMap((w) => w.structures.filter((s) => s.loose));
  ok(lying.length > 10 && lying.every((s) => s.look && s.prize?.length), "every heap there is pays something");
  ok(items.amount("goldCoin", 90) === "90 Gold Coins" && items.amount("goldCoin", 1) === "Gold Coin" && items.amount("wood", 12) === "12 Wood",
    "and what was found is told the way people say it");
});

/** Stand at a workshop of the town. */
const at = (g: Game, key: "forge" | "tower"): void => {
  const s = g.worlds[TOWN].structures.find((q) => q.key === key)!;
  go(g, s.tx, s.ty + 2);
};

section("the smith", () => {
  const g = inTown();
  const P = g.player;
  const chest = homeChests(g)[0];
  for (const k of ["wood", "coal", "iron", "steel"] as const) items.addItem(chest, k, 400);
  craft(g, items.RECIPES[0]);
  ok(count(g, "arrow") === 30, "answers only to whoever stands at the forge");
  at(g, "forge");
  craft(g, items.RECIPES[0]);
  ok(count(g, "arrow") === 40, "makes arrows out of what lies on your ship");
  items.addItem(P.bag, "testBody3", 1);
  smelt(g, "testBody3");
  ok(count(g, "testBody3") === 0 && count(g, "steel") === 0, "melts gear down, into iron at first");
  sea().landed.push("isle", "dark");
  items.addItem(P.bag, "testBody3", 1);
  smelt(g, "testBody3");
  ok(count(g, "steel") > 0, "and into steel once you have discovered two islands");
  for (const k of ["ratTail", "wolfSkin", "spiderVenom"] as const) items.addItem(P.bag, k, 1);
  makeGem(g);
  ok(count(g, "essentialGem") === 0, "gems take three");
  sea().landed.push("hidden");
  makeGem(g);
  ok(count(g, "essentialGem") === 1, "and then three trophies make one");
});

section("the tower and its crystals", () => {
  const g = inTown();
  at(g, "tower");
  const P = g.player;
  items.addItem(P.bag, "platinumCoin", 90);
  buyOffer(g, "fireEmberShard");
  ok(count(g, "fireEmberShard") === 0, "an element asleep sells nothing");
  markAttuned("fire");
  buyOffer(g, "fireEmberShard");
  const n = count(g, "fireEmberShard");
  ok(n > 0, "awake, it does");
  buyOffer(g, "firePyreShard");
  ok(count(g, "firePyreShard") === 0, "the strongest wait for whoever has seen more of the sea");

  travelTo(g, "isle");
  clearBlows();
  const m = g.current.monsters.find((q) => q.kind === "wolf")!;
  go(g, m.tx - 3, m.ty);
  P.target = { kind: "mob", id: m.id };
  const hp = m.hp;
  withDice(0.5, () => castCrystal(g, "fireEmberShard"));
  ok(count(g, "fireEmberShard") === n - 1 && m.hp === hp, "a crystal is spent as it is thrown");
  items.addItem(P.bag, "firePyreShard", 1);
  castCrystal(g, "firePyreShard");
  ok(count(g, "firePyreShard") === 1, "one too strong for you stays in the bag");
  travelTo(g, TOWN);
  ok((castCrystal(g, "fireEmberShard"), count(g, "fireEmberShard")) === n - 1, "and none is ever thrown in town");
  items.addItem(P.bag, "recallCrystal", 1);
  recall(g);
  ok(g.current === homeWorld(g) && count(g, "recallCrystal") === 0, "Recall takes you to your ship");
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

  travelTo(g, "isle");
  const far = g.current.structures.find((s) => s.key === "treasure")!;
  go(g, far.tx, far.ty + 1);
  items.removeItem(P.bag, "oldKey", 1);
  openTreasure(g, far);
  ok(!treasureOpened(g, far), "a locked one wants its key");
  items.addItem(P.bag, "oldKey", 1);
  openTreasure(g, far);
  ok(treasureOpened(g, far) && count(g, "oldKey") === 0, "which stays in the lock");
  ok(hasPiece("dark") && companion().offered && companion().diamonds.includes("white"), "and some prizes never touch the backpack");
});

section("what the Rat King keeps", () => {
  const g = createGame();
  travelTo(g, "throne");
  const chest = g.current.structures.find((s) => s.key === "treasure" && !s.loose)!;
  const gold = g.current.structures.find((s) => s.loose)!;
  const king = g.current.monsters.find((m) => m.kind === "ratKing")!;
  go(g, gold.tx, gold.ty);
  openTreasure(g, gold);
  ok(!treasureOpened(g, gold), "his gold is his");
  go(g, chest.tx, chest.ty + 1);
  openTreasure(g, chest);
  ok(!treasureOpened(g, chest) && !companion().offered, "nobody gets at it while he lives");
  g.current.monsters.splice(g.current.monsters.indexOf(king), 1);
  openTreasure(g, chest);
  ok(treasureOpened(g, chest) && companion().offered, "and then it is a friend for life");
  go(g, gold.tx, gold.ty);
  openTreasure(g, gold);
  ok(treasureOpened(g, gold), "and the gold is whoever's beat him");
});
