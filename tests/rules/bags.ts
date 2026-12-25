import { ok, section } from "../kit.ts";
import * as items from "../../src/items.ts";
import * as C from "../../src/systems/containers.ts";
import * as B from "../../src/systems/building.ts";
import * as G from "../../src/world/ground.ts";
import * as PL from "../../src/entities/player.ts";
import * as USE from "../../src/intents/use.ts";
import * as SM from "../../src/systems/smelt.ts";
import { createPlayer } from "../../src/entities/player.ts";
import { createGame } from "../../src/game.ts";
import { BAG_SIZE as cfgBagSize } from "../../src/config.ts";

section("room in a bag", () => {
  const bag = items.emptyBag();
  ok(items.bagRoomFor(bag, "wood", 9999), "empty bag fits a full wood stack");
  bag.fill({ kind: "testSword1", n: 1 });
  ok(!items.bagRoomFor(bag, "wood", 1), "full bag of gear fits nothing");
  bag[0] = { kind: "wood", n: 9990 };
  ok(items.bagRoomFor(bag, "wood", 9), "partial stack still absorbs 9");
  ok(!items.bagRoomFor(bag, "wood", 10), "…but not 10");
});

section("containers are a tree", () => {
  const pack = items.newContainer("backpack");
  ok(pack.items.length === cfgBagSize, "a fresh pack has BAG_SIZE slots of its own");
  ok(items.newContainer("wood") === null, "…and a log is not a container");
  const inner = items.newContainer("backpack");
  items.addItem(inner.items, "steel", 30);
  pack.items[0] = inner;
  ok(
    items.bagCount(pack.items, "steel") === 30,
    "counting reaches INTO a nested pack — material hidden in a sub-bag must still be spendable",
  );
  ok(
    items.bagWeight(pack.items) === items.ITEMS.backpack.weight + 30 * items.ITEMS.steel.weight,
    "…and weight counts the pack plus everything in it",
  );
  ok(items.bagSlotsUsed(pack.items) === 2, "the load counts the pack AND its contents");
  ok(items.stackSlotCost(inner) === 2, "…which is what a chest is charged for it");
  const p = createPlayer({ x: 0, y: 0 });
  items.addItem(p.bag, "steel", 5);
  const sub = items.newContainer("backpack");
  items.addItem(sub.items, "steel", 5);
  items.addStack(p.bag, sub);
  ok(items.removeItem(p.bag, "steel", 7), "a cost larger than the top bag holds still resolves");
  ok(items.bagCount(p.bag, "steel") === 3, "…taking exactly what was asked for");
  ok(items.bagCount(sub.items, "steel") === 3, "…and emptying the visible bag before rummaging in the sub-pack");
  const tidy = items.emptyBag();
  const keep = items.newContainer("backpack");
  items.addItem(keep.items, "essentialGem", 2);
  tidy[3] = keep;
  items.addItem(tidy, "wood", 5);
  items.addItem(tidy, "wood", 5);
  items.compactBag(tidy);
  const survivor = tidy.find((q) => q?.kind === "backpack");
  ok(
    !!survivor && items.bagCount(survivor.items, "essentialGem") === 2,
    "compacting a bag never rebuilds a pack 'by kind' and strands its contents",
  );
  const root = { c: "bag" };
  const nested = { c: "nested", via: root, i: 0 };
  const deeper = { c: "nested", via: nested, i: 2 };
  ok(C.isInside(deeper, nested), "a ref knows when it sits inside another");
  ok(!C.isInside(nested, deeper), "…and the relation is not symmetric");
  ok(C.isInside(nested, nested), "…a container counts as inside itself");
  ok(
    C.rootOf(deeper) === "player" && C.rootOf({ c: "corpse", body: null }) === "world",
    "root tells the weight rule from the reach rule",
  );
  ok(C.depthOf(deeper) === 2 && C.depthOf(root) === 0, "depth counts the trail");
  const p2 = createPlayer({ x: 0, y: 0 });
  const bp = items.newContainer("backpack");
  p2.bag[0] = bp;
  items.addItem(bp.items, "wood", 4);
  ok(
    C.slotsOf({ c: "nested", via: root, i: 0 }, p2)?.length === cfgBagSize,
    "a nested ref resolves to the pack's own slots",
  );
  ok(
    C.slotsOf({ c: "nested", via: root, i: 1 }, p2) === null,
    "…and an empty slot resolves to nothing, not to an empty bag",
  );
  p2.bag[0] = null;
  ok(
    C.slotsOf({ c: "nested", via: root, i: 0 }, p2) === null,
    "a window pointing at a vanished pack resolves to nothing, so the sweep can close it",
  );
  const bare = createPlayer({ x: 0, y: 0 });
  bare.pack = null;
  ok(bare.bag.length === 0, "with no pack there is no bag");
  ok(items.addItem(bare.bag, "wood", 1) === 1, "…and nothing fits in it");
  const shopBag = items.emptyBag();
  const loaded = items.newContainer("backpack");
  items.addItem(loaded.items, "wood", 1);
  shopBag[0] = loaded;
  ok(
    !items.removeItemUnpacked(shopBag, "backpack", 1),
    "an NPC refuses a backpack with things in it — selling it would eat the contents",
  );
  items.removeItem(loaded.items, "wood", 1);
  ok(items.removeItemUnpacked(shopBag, "backpack", 1), "…and takes it once emptied");
  {
    ok(B.CHEST_SLOTS.length === 3, "the chest still has three tiers");
    const inv = items.emptyStash(B.CHEST_SLOTS[0]);
    const packed = items.newContainer("backpack");
    items.addItem(packed.items, "iron", 5 * items.ITEMS.iron.stack);
    items.addStack(inv, packed);
    ok(items.bagSlotsUsed(inv) === 6, "a pack holding five stacks costs a tier-I chest six of its ten slots");
    ok(
      items.bagSlotsUsed(inv) < B.CHEST_SLOTS[0],
      "…leaving room, but nowhere near the 160 that nesting would grant unbudgeted",
    );
  }
});

section("two packs side by side", () => {
  {
    const p = createPlayer({ x: 0, y: 0 });
    const a = items.newContainer("backpack");
    const b = items.newContainer("backpack");
    items.addItem(a.items, "steel", 5);
    p.bag[0] = a;
    p.bag[1] = b;
    const root = { c: "bag" };
    const refA = { c: "nested", via: root, i: 0 };
    const refB = { c: "nested", via: root, i: 1 };
    ok(!C.sameRef(refA, refB), "the two packs address differently");
    ok(
      C.slotsOf(refA, p) === a.items && C.slotsOf(refB, p) === b.items,
      "…and each resolves to its own slots, so both can be on screen at once",
    );
    ok(
      !C.isInside(refB, refA) && !C.isInside(refA, refB),
      "…neither is inside the other, so a move between them is legal",
    );
    items.addStack(C.slotsOf(refB, p), C.slotsOf(refA, p)[0]);
    a.items[0] = null;
    ok(
      items.bagCount(b.items, "steel") === 5 && items.bagCount(a.items, "steel") === 0,
      "…steel crosses from one to the other",
    );
  }
});

section("a pack inside a pack", () => {
  {
    const p = createPlayer({ x: 0, y: 0 });
    const spare = items.newContainer("backpack");
    p.bag[0] = { kind: "wood", n: 10 };
    p.bag[1] = spare;
    const bagRef = { c: "bag" };
    const intoSpare = { c: "nested", via: bagRef, i: 1 };
    ok(C.slotsOf(intoSpare, p) === spare.items, "slot 1 resolves to the spare pack's own slots");
    const inner = C.slotsOf(intoSpare, p);
    items.addStack(inner, p.bag[0]);
    p.bag[0] = null;
    ok(items.bagCount(inner, "wood") === 10, "…so wood dropped on it lands INSIDE it");
    ok(p.bag[1] === spare, "…and the pack has not moved cell");
  }
  {
    const p = createPlayer({ x: 0, y: 0 });
    items.giveGold(p.bag, 3157);
    ok(
      items.bagCount(p.bag, "platinumCoin") === 31 && items.bagCount(p.bag, "goldCoin") === 57,
      "…which is why the old row misled: 3157 gp is 31 platinum + 57 gold",
    );
    ok(p.gold === 3157, "…and the HUD total, which is what it always meant, still reads 3157");
  }
});

section("what a pack weighs, and a purse in two places", () => {
  {
    const pack = items.newContainer("backpack");
    const bare = items.itemInfoLines("backpack", pack).join(" | ");
    ok(bare.includes("18 oz"), "an empty pack still reads its own 18 oz");
    ok(bare.includes("0/16") && bare.includes("Empty"), "…and says it is empty");
    items.addItem(pack.items, "steel", 60);
    const laden = items.itemInfoLines("backpack", pack).join(" | ");
    const inside = 60 * items.ITEMS.steel.weight;
    ok(
      laden.includes(`${18 + inside} oz`),
      `a laden pack reads its REAL weight, ${18 + inside} oz, not the catalog's 18`,
    );
    ok(
      laden.includes("18 empty") && laden.includes(`${inside} inside`),
      "…broken down, so the number is explainable rather than just larger",
    );
    ok(
      items.itemInfoLines("backpack").join(" ").includes("18 oz"),
      "…and asking about the KIND alone still answers about the kind",
    );
    const p = createPlayer({ x: 0, y: 0 });
    ok(
      items.stackWeight(pack) > items.ITEMS.backpack.weight,
      "carrying maths uses the same total the tooltip now shows",
    );
    void p;
  }
  {
    const p = createPlayer({ x: 0, y: 0 });
    items.giveGold(p.bag, 57);
    const chest = items.emptyStash(50);
    items.giveGold(chest, 3100);
    ok(
      items.walletAcross([p.bag, chest]) === 3157 && p.gold === 57,
      "a cost that may draw on a chest counts both; the carried purse counts one bag",
    );
  }
});

section("nothing eats what is inside a container", () => {
  const bag = items.emptyBag();
  const full = items.newContainer("backpack");
  items.addItem(full.items, "steel", 40);
  items.addStack(bag, full);
  ok(!items.removeItem(bag, "backpack", 1), "removeItem refuses a loaded pack — a recipe cost must never eat one");
  ok(items.bagCount(bag, "steel") === 40, "…and the steel inside is untouched");
  ok(!items.removeAcross([bag], "backpack", 1), "removeAcross tells the same truth");
  items.removeItem(full.items, "steel", 40);
  ok(items.removeItem(bag, "backpack", 1), "…and an EMPTY pack is spendable like anything else");
  {
    const log = { kind: "wood", n: 5, x: 0, y: 0, t: 1 };
    const sack = items.newContainer("backpack");
    const loot = { kind: "backpack", n: 1, x: 0, y: 0, t: 1, items: sack.items };
    ok(C.groundDecays(log), "a stray log still fades from the ground after its hour");
    ok(!C.groundDecays(loot), "…but a container never does: a loot bag that rots is a trap, not a feature");
    ok(
      !C.groundDecays({ kind: "backpack", n: 1, x: 0, y: 0, t: -999 }),
      "…even one whose timer already ran out, so an old save cannot lose one on load",
    );
  }
});

section("how deep packs may go", () => {
  const mk = () => items.newContainer("backpack");
  const worn = items.contentsOf(mk());
  const at = { bag: worn, world: {}, home: {} };
  let ref = { c: "bag" };
  let deepest = 0;
  for (let lvl = 1; lvl <= 8; lvl++) {
    const slots = C.slotsOf(ref, at);
    if (!slots) break;
    const pack = mk();
    items.addStack(slots, pack);
    const child = { c: "nested", via: ref, i: slots.indexOf(pack) };
    if (!C.slotsOf(child, at)) break;
    deepest = lvl;
    ref = child;
  }
  ok(deepest === C.MAX_NEST_DEPTH, `the readable floor is exactly MAX_NEST_DEPTH deep (${deepest})`);
  ok(C.depthOf(ref) === C.MAX_NEST_DEPTH, "…and the ref that names it agrees");
  ok(
    !C.slotsOf({ c: "nested", via: ref, i: 0 }, at),
    "…while one past it resolves to nothing, which is what made items unreachable",
  );
});

section("money is an item", () => {
  ok(
    items.COIN_KINDS[0] === "platinumCoin" && items.COIN_KINDS[1] === "goldCoin",
    "coins are ordered biggest first, derived from the catalog",
  );
  ok(
    items.ITEMS.platinumCoin.coin === 100 && items.ITEMS.goldCoin.coin === 1,
    "a platinum coin is worth a hundred gold",
  );
  const bag = items.emptyBag();
  ok(items.giveGold(bag, 250) === 0, "250 gp fits an empty pack");
  ok(items.walletValue(bag) === 250, "…and is worth exactly that");
  ok(
    items.bagCount(bag, "platinumCoin") === 2 && items.bagCount(bag, "goldCoin") === 50,
    "…held as 2 platinum + 50 gold, not 250 loose coins",
  );
  ok(items.bagWeight(bag) < 6, `a folded purse of 250 weighs under 6 oz (${items.bagWeight(bag).toFixed(1)})`);
  const purse = items.emptyBag();
  items.giveGold(purse, 100);
  ok(items.bagCount(purse, "platinumCoin") === 1, "100 gp is one platinum coin");
  ok(items.takeGold(purse, 7), "…and you can still pay 7 with it");
  ok(items.walletValue(purse) === 93, "…leaving 93");
  ok(items.bagCount(purse, "goldCoin") === 93, "…as loose change, the platinum broken open");
  ok(!items.takeGold(purse, 94), "you cannot pay more than you hold");
  ok(items.walletValue(purse) === 93, "…and a refused payment takes nothing");
  const p = createPlayer({ x: 0, y: 0 });
  items.giveGold(p.bag, 500);
  ok(p.gold === 500, "the player's gold IS the coins in their pack");
  const sub = items.newContainer("backpack");
  items.giveGold(sub.items, 300);
  items.addStack(p.bag, sub);
  ok(p.gold === 800, "…counted through a pack inside the pack, like any other item");
  p.pack = null;
  ok(p.gold === 0, "…and a player with no backpack is carrying no money at all");
  const stuffed = items.emptyBag();
  for (let i = 0; i < stuffed.length; i++) stuffed[i] = { kind: "testSword2", n: 1 };
  ok(
    !items.walletRoomFor(stuffed, 5),
    "a full pack has no room for change — the shop must refuse BEFORE taking the goods",
  );
  ok(items.walletValue(stuffed) === 0, "…and asking the question moved no money");
  stuffed[0] = null;
  ok(items.walletRoomFor(stuffed, 5), "one free cell is enough");
  const body = items.corpseBag([{ kind: "ratTail", n: 1 }], 150);
  ok(items.walletValue(body) === 150, "a slain thing's gold sits in the body as coins");
  ok(
    body.some((q) => q?.kind === "platinumCoin"),
    "…folded, so looting a body does not cost you 21 oz of pockets",
  );
  const bag27 = items.emptyBag();
  bag27[0] = { kind: "goldCoin", n: 150 };
  ok(items.exchangeCoins(bag27, "platinumCoin", 1), "150 gold makes one platinum on request");
  ok(items.bagCount(bag27, "goldCoin") === 50, "…leaving the 50 that didn't fit the rate behind");
  ok(items.bagCount(bag27, "platinumCoin") === 1, "…as one platinum coin");
  const many27 = items.emptyBag();
  many27[0] = { kind: "goldCoin", n: 100 };
  many27[1] = { kind: "goldCoin", n: 100 };
  many27[2] = { kind: "goldCoin", n: 70 };
  ok(items.exchangeCoins(many27, "platinumCoin", 2), "an amount larger than one is served in one go");
  ok(
    items.bagCount(many27, "platinumCoin") === 2 && items.bagCount(many27, "goldCoin") === 70,
    "…drawn across the stacks it took to pay for it",
  );
  const back27 = items.emptyBag();
  back27[0] = { kind: "platinumCoin", n: 3 };
  ok(items.exchangeCoins(back27, "goldCoin", 2), "platinum changes back down on request");
  ok(
    items.bagCount(back27, "goldCoin") === 200 && items.bagCount(back27, "platinumCoin") === 1,
    "…into exactly the two hundred gold they're worth, the third coin untouched",
  );
  const rate27 = items.emptyBag();
  rate27[0] = { kind: "goldCoin", n: 100 };
  items.exchangeCoins(rate27, "platinumCoin", 1);
  items.exchangeCoins(rate27, "goldCoin", 1);
  ok(items.walletValue(rate27) === 100, "a round trip there and back costs nothing — no fee either way");
  const short27 = items.emptyBag();
  short27[0] = { kind: "goldCoin", n: 50 };
  ok(!items.exchangeCoins(short27, "platinumCoin", 1), "50 gold is not enough to change up");
  ok(short27[0]?.n === 50, "…and a refusal touches nothing");
  ok(!items.exchangeCoins(short27, "platinumCoin", 0), "nor is a nonsense amount served");
  const jammed27 = items.emptyBag();
  jammed27[0] = { kind: "goldCoin", n: 150 };
  for (let i = 1; i < jammed27.length; i++) jammed27[i] = { kind: "testSword2", n: 1 };
  ok(
    !items.exchangeCoins(jammed27, "platinumCoin", 1),
    "a full bag refuses a change that can't fully clear the cell it started in",
  );
  ok(jammed27[0]?.n === 150, "…and a refusal here touches nothing either");
  const tight27 = items.emptyBag();
  tight27[0] = { kind: "goldCoin", n: 100 };
  for (let i = 1; i < tight27.length; i++) tight27[i] = { kind: "testSword2", n: 1 };
  ok(
    items.exchangeCoins(tight27, "platinumCoin", 1),
    "a full bag still allows the one change that empties its own cell exactly",
  );
  ok(items.bagCount(tight27, "platinumCoin") === 1, "…landing the platinum where the gold was");
  const nested27 = items.emptyBag();
  const pack27 = items.newContainer("backpack");
  pack27.items[0] = { kind: "goldCoin", n: 100 };
  nested27[0] = pack27;
  ok(items.exchangeCoins(nested27, "platinumCoin", 1), "gold in a nested pack is reachable");
  ok(
    items.bagCount(nested27, "platinumCoin") === 1 && items.bagCount(nested27, "goldCoin") === 0,
    "…spent from where it lay",
  );
  const cap27 = items.emptyBag();
  cap27[0] = { kind: "goldCoin", n: 100 };
  cap27[1] = { kind: "goldCoin", n: 100 };
  cap27[2] = { kind: "goldCoin", n: 50 };
  ok(items.maxExchange(cap27, "platinumCoin") === 2, "Max up is what the coins actually buy");
  const down27 = items.emptyBag();
  down27[0] = { kind: "platinumCoin", n: 5 };
  ok(items.maxExchange(down27, "goldCoin") === 5, "Max down is every platinum, given room and capacity");
  ok(
    items.maxExchange(down27, "goldCoin", 20) === 2,
    "…but arms come first: 9.9 oz per coin means 20 oz free buys two",
  );
  ok(items.maxExchange(down27, "goldCoin", 0) === 0, "…and nothing at all when nothing can be carried");
  ok(items.maxExchange(items.emptyBag(), "platinumCoin") === 0, "an empty purse offers no exchange");
});

section("arrows are loaded by hand", () => {
  const g = createGame();
  const P = g.player;
  ok(items.AMMO_KINDS.length > 2, `${items.AMMO_KINDS.length} arrow kinds can be loaded, not a hard-coded pair`);
  ok(
    items.AMMO_KINDS.includes("shadowGloomArrow"),
    "…including the elemental arrows that used to sit in the bag doing nothing",
  );
  ok(
    !items.AMMO_KINDS.includes("trainingArrow"),
    "…but never practice arrows, which are not for shooting monsters with",
  );
  ok(
    items.AMMO_KINDS.every((k) => k in items.ITEMS && items.ITEMS[k].ammo),
    "every listed kind is real ammo",
  );
  P.bag.fill(null);
  items.addItem(P.bag, "arrow", 20);
  items.addItem(P.bag, "shadowGloomArrow", 5);
  ok(
    items.activeArrow(P.bag, null) === "shadowGloomArrow",
    "with no pick the bow falls back to the hardest-hitting arrow carried",
  );
  ok(items.activeArrow(P.bag, "arrow") === "arrow", "…but an explicit pick beats the automatic one, however weak");
  const seen = new Set();
  let cur = null;
  for (let i = 0; i < 6; i++) {
    cur = items.cycleArrow(P.bag, cur);
    if (cur) seen.add(cur);
  }
  ok(
    seen.size === 2 && seen.has("arrow") && seen.has("shadowGloomArrow"),
    "cycling walks the carried kinds and nothing else",
  );
  items.removeItem(P.bag, "shadowGloomArrow", 5);
  ok(
    items.activeArrow(P.bag, "shadowGloomArrow") === "arrow",
    "a pick that runs out falls back instead of leaving the bow empty",
  );
  P.bag.fill(null);
  ok(
    items.activeArrow(P.bag, "arrow") === null && items.cycleArrow(P.bag, null) === null,
    "an empty quiver stays empty",
  );
});

section("a pile keeps its order", () => {
  const T = 32;
  const mid = (t) => t * T + T / 2;
  const bare = () => ({ ground: [] });
  const w = bare();
  G.placeOnGround(w, "wood", 3, mid(10) - 7, mid(10) + 6);
  G.placeOnGround(w, "testSword1", 1, mid(10) + 5, mid(10) - 8);
  const newest = G.placeOnGround(w, "stone", 2, mid(10) + 2, mid(10) + 2);
  ok(
    w.ground.map((g) => g.kind).join(",") === "wood,testSword1,stone",
    "three things dropped on one square keep the order they were dropped in",
  );
  ok(
    w.ground.every((g) => g.x === mid(10) && g.y === mid(10)),
    "…all on the square's own centre, so the renderer's y-sort cannot reshuffle them",
  );
  ok(G.topOfPile(w, mid(10), mid(10)) === newest, "…and the last one down is the top of the pile");
  ok(
    G.pileAt(w, mid(10), mid(10)).length === 3 && G.pileAt(w, mid(11), mid(10)).length === 0,
    "…which is one pile on one square, and nothing on the next one over",
  );
  const w68b = bare();
  const buried = G.placeOnGround(w68b, "wood", 10, mid(4), mid(4));
  G.placeOnGround(w68b, "testSword1", 1, mid(4), mid(4));
  const fresh = G.placeOnGround(w68b, "wood", 5, mid(4), mid(4));
  ok(buried.n === 10 && fresh !== buried, "wood dropped onto a sword does not sink into the wood underneath it");
  ok(
    G.topOfPile(w68b, mid(4), mid(4)) === fresh && w68b.ground.length === 3,
    "…it lies on top, where it was just dropped",
  );
  ok(
    G.placeOnGround(w68b, "wood", 4, mid(4), mid(4)) === fresh && fresh.n === 9,
    "…and the NEXT armful joins it, because now IT is the top",
  );
  const w68c = bare();
  G.placeOnGround(w68c, "testSword1", 1, mid(2), mid(2));
  const second = G.placeOnGround(w68c, "testSword1", 1, mid(2), mid(2));
  ok(
    w68c.ground.length === 2 && G.topOfPile(w68c, mid(2), mid(2)) === second,
    "two swords are two objects, the second lying on the first",
  );
  const w68d = bare();
  const sack = items.newContainer("backpack");
  items.addItem(sack.items, "wolfSkin", 7);
  const packA = G.placeOnGround(w68d, "backpack", 1, mid(6), mid(6), { items: sack.items });
  const packB = G.placeOnGround(w68d, "backpack", 1, mid(6), mid(6), {
    items: items.newContainer("backpack").items,
  });
  ok(
    w68d.ground.length === 2 && packA !== packB && packA.n === 1,
    "two backpacks on one square stay two backpacks",
  );
  ok(items.bagCount(packA.items, "wolfSkin") === 7, "…so the one underneath keeps every skin in it");
  ok(
    G.topOfPile(w68d, mid(6), mid(6)) === packB,
    "…and the one you put down last is still the one you pick up first",
  );
  const w68e = bare();
  const old = G.placeOnGround(w68e, "testSword1", 1, mid(1), mid(1));
  G.placeOnGround(w68e, "stone", 2, mid(9), mid(9));
  G.moveToPile(w68e, old, mid(9) + 6, mid(9) - 5);
  ok(
    G.topOfPile(w68e, mid(9), mid(9)) === old,
    "a stack dragged onto another square lands on TOP of what is already there",
  );
  ok(old.x === mid(9) && old.y === mid(9), "…on that square's centre, like everything else");
  ok(G.pileAt(w68e, mid(1), mid(1)).length === 0, "…and the square it left is bare");
  const w68f = bare();
  const under = G.placeOnGround(w68f, "stone", 1, mid(3), mid(3));
  const over = G.placeOnGround(w68f, "testSword1", 1, mid(3), mid(3));
  ok(G.topOfPile(w68f, mid(3), mid(3)) === over, "the sword lies on the stone");
  G.moveToPile(w68f, under, mid(3), mid(3));
  ok(
    G.topOfPile(w68f, mid(3), mid(3)) === under && w68f.ground.length === 2,
    "…and dragging the stone onto its own square brings it back up, losing nothing",
  );
  const w68g = bare();
  const heap = G.placeOnGround(w68g, "wood", 6, mid(7), mid(7));
  const loose = G.placeOnGround(w68g, "wood", 4, mid(8), mid(7));
  ok(
    G.moveToPile(w68g, loose, mid(7), mid(7)) === heap && heap.n === 10 && w68g.ground.length === 1,
    "wood dragged onto wood joins it instead of doubling the pile",
  );
});

section("smelting from inside packs, and what worn gear weighs", () => {
  const g = createGame();
  const p = g.player;
  p.pack = items.newContainer("backpack");
  const spare = items.newContainer("backpack");
  items.addItem(spare.items, "testBoots3", 1);
  items.addItem(p.bag, "testBoots3", 1);
  items.addStack(p.bag, spare);
  items.addItem(p.bag, "coal", 5);
  ok(items.countAcross([p.bag], "testBoots3") === 2, "(two pairs of boots: one loose, one in a spare pack)");
  ok(
    SM.applySmelt([p.bag], "testBoots3", 2) !== null &&
      SM.applySmelt([p.bag], "testBoots3", 2) !== null &&
      items.countAcross([p.bag], "testBoots3") === 0,
    "…and the furnace melts both, the one in the spare pack as well",
  );
  p.eq.weapon = "testSword2";
  p.eq.shield = "testShield2";
  items.addItem(p.bag, "testBow2", 1);
  PL.refreshDerived(p);
  const before = PL.carriedWeight(p);
  ok(
    before >= items.ITEMS.testSword2.weight + items.ITEMS.testShield2.weight + items.ITEMS.testBow2.weight,
    `the sword and shield in hand count toward the load (${before} oz)`,
  );
  USE.swapWeapon(g);
  ok(
    p.eq.weapon === "testBow2" && p.eq.shield === null && PL.carriedWeight(p) === before,
    `…so swapping them for the bow leaves the load where it was (${PL.carriedWeight(p)} oz)`,
  );
  USE.swapWeapon(g);
  ok(
    p.eq.weapon === "testSword2" && p.eq.shield === "testShield2" && PL.carriedWeight(p) === before,
    "…and so does swapping back",
  );
  items.addItem(p.bag, "stone", Math.ceil(PL.carryCap(p) / items.ITEMS.stone.weight) + 5);
  ok(PL.freeCap(p) < 0, "(loaded past the cap)");
  USE.unequip(g, "weapon");
  ok(
    p.eq.weapon === null && items.countAcross([p.bag], "testSword2") === 1,
    "taking gear off into your own pack is never 'too heavy': it weighed the same on you",
  );
});
