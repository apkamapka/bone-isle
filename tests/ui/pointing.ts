import { ok, section } from "../kit.ts";
import * as CM from "../../src/ui/contextMenu.ts";
import { nearestHit, footprintHit } from "../../src/world/pick.ts";

section("the menu over a person and over the ground", () => {
  const noop = { look: () => undefined, trade: () => undefined, attack: () => undefined };
  const other = CM.playerEntries({ name: "Ana", self: false, tradeLive: false, mayAttack: true }, noop);
  ok(other.map((e) => e.verb).join(",") === "look,trade,attack", "look, trade, attack — in that order");
  ok(other[0].verb === "look", "…the harmless one where the finger already is");
  ok(other[other.length - 1].verb === "attack", "…and the irreversible one furthest away");
  ok(
    other.every((e) => e.label.includes("Ana")),
    "every entry names who it is about, so a menu over a crowd is unambiguous",
  );
  ok(
    other[1].enabled === false && other[1].why === "Trading opens with the world.",
    "Trade is dim until there is a world to trade in, and says so",
  );
  ok(other[2].enabled === true, "…while Attack is live once the rules allow it");
  const barred = CM.playerEntries(
    { name: "Ana", self: false, tradeLive: false, mayAttack: false, attackWhy: "Your skull is unlit." },
    noop,
  );
  ok(
    barred[2].enabled === false && barred[2].why === "Your skull is unlit.",
    "a refused attack is dim and carries the caller's reason, not a made-up one",
  );
  const tradeable = CM.playerEntries({ name: "Ana", self: false, tradeLive: true, mayAttack: true }, noop);
  ok(tradeable[1].enabled === true, "…and Trade lights up the day trading ships, with no edit here");
  const self = CM.playerEntries({ name: "You", self: true, tradeLive: true, mayAttack: true }, noop);
  ok(self.map((e) => e.verb).join(",") === "look,trade,attack", "your own menu is the same three entries");
  ok(self[0].enabled === true && self[0].label === "Look at yourself", "…you may always look at yourself");
  ok(
    self[1].enabled === false && self[1].why === "You cannot trade with yourself.",
    "…but not trade with yourself, even once trading is live",
  );
  ok(
    self[2].enabled === false && self[2].why === "You cannot attack yourself.",
    "…nor attack yourself, even with every PvP rule satisfied",
  );
  let sawLook = 0;
  CM.playerEntries(
    { name: "You", self: true, tradeLive: false, mayAttack: false },
    {
      look: () => {
        sawLook++;
      },
      trade: () => undefined,
      attack: () => undefined,
    },
  )[0].run?.();
  ok(sawLook === 1, "…and your own Look is wired to something, not left as a label");
  let walked = 0,
    looked = 0;
  const g = CM.groundEntries(
    () => {
      walked++;
    },
    () => {
      looked++;
    },
  );
  ok(g.map((e) => e.verb).join(",") === "walk,look", "a bare tile still offers walk and look");
  g[0].run?.();
  g[1].run?.();
  ok(walked === 1 && looked === 1, "…and both are wired to what the caller passed");
});

section("what a click points at", () => {
  const T = 32;
  const mid = (t) => t * T + T / 2;
  const plate = { x: mid(10), y: mid(10), tag: "plate" };
  const knight = { x: mid(11), y: mid(10), tag: "knight" };
  const dropped = [plate, knight];
  ok(
    nearestHit(dropped, { x: mid(11), y: mid(10) })?.tag === "knight",
    "pointing at the knight armour describes the knight armour…",
  );
  ok(
    nearestHit(dropped, { x: mid(10), y: mid(10) })?.tag === "plate",
    "…and pointing at the plate describes the plate",
  );
  ok(
    nearestHit([knight, plate], { x: mid(10), y: mid(10) })?.tag === "plate",
    "…whichever order they happen to sit in the array, which is what broke it",
  );
  const onTile = { x: mid(5) + 15, y: mid(5), tag: "on" };
  const nextDoor = { x: mid(6) - 15, y: mid(5), tag: "next" };
  ok(
    nearestHit([nextDoor, onTile], { x: mid(5), y: mid(5) })?.tag === "on",
    "something on the tile you pointed at beats a nearer thing on the next one",
  );
  ok(
    nearestHit([{ x: mid(7), y: mid(7) }], { x: mid(8), y: mid(8) }) !== null,
    "a lone thing one tile away is still found",
  );
  ok(
    nearestHit([{ x: mid(7), y: mid(7) }], { x: mid(9), y: mid(9) }) === null,
    "…and two tiles away is not, so the box is a box and not a scan",
  );
  ok(nearestHit([], { x: 0, y: 0 }) === null, "an empty world answers nothing");
  ok(
    nearestHit([{ x: mid(3), y: mid(3), dead: true }], { x: mid(3), y: mid(3) }, (e) => !e.dead) === null,
    "…and a filtered-out candidate is not a candidate",
  );
  const chest = { tx: 20, ty: 20 };
  const two = () => ({ w: 2, h: 2 });
  for (const [dx, dy] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ]) {
    ok(
      footprintHit([chest], 20 + dx, 20 + dy, two) === chest,
      `every square of a 2x2 footprint answers for it (+${dx},+${dy})`,
    );
  }
  ok(footprintHit([chest], 22, 20, two) === null, "…and the square past it does not");
  ok(footprintHit([chest], 20, 19, two) === null, "…nor the one above, since it grows downward");
  const mill = { tx: 4, ty: 4 };
  ok(
    footprintHit([mill], 8, 8, () => ({ w: 5, h: 5 })) === mill,
    "a five-tile building answers across its whole block",
  );
});

section("a pile is picked up from the top", () => {
  const T = 32;
  const pile = Array.from({ length: 10 }, (_, i) => ({ x: 336, y: 336, drop: i }));
  ok(
    nearestHit(pile, { x: 336, y: 336 })?.drop === 9,
    "ten stacks on one square: the pointer finds the newest, which is the visible one",
  );
  ok(
    nearestHit(pile.slice(0, 2), { x: 336, y: 336 })?.drop === 1,
    "…and so does a pile of two, which is where this is easiest to miss",
  );
  ok(nearestHit([pile[3]], { x: 336, y: 336 })?.drop === 3, "…while one alone is still itself");
  const at = { x: 10 * T + 4, y: 10 * T + 4 };
  const onTile = { x: 10 * T + 30, y: 10 * T + 30, tag: "on-tile" };
  const over = { x: 9 * T + 31, y: 9 * T + 31, tag: "next-door" };
  ok(
    Math.hypot(over.x - at.x, over.y - at.y) < Math.hypot(onTile.x - at.x, onTile.y - at.y),
    "the neighbour really is nearer in pixels, so this test means something",
  );
  ok(nearestHit([over, onTile], at)?.tag === "on-tile", "…and the exact tile still beats it anyway");
  ok(
    nearestHit([onTile, over], at)?.tag === "on-tile",
    "…in either array order, so the tie-break did not become the sort key",
  );
  ok(
    nearestHit([over], at)?.tag === "next-door",
    "…while a lone neighbour is still found, which is why the box is loose",
  );
  ok(nearestHit([{ x: 0, y: 0 }], at) === null, "…and something far away is not");
  ok(
    nearestHit(
      [
        { x: 336, y: 336, hp: 1 },
        { x: 336, y: 336, hp: 0 },
      ],
      { x: 336, y: 336 },
      (e) => e.hp > 0,
    )?.hp === 1,
    "…and a filtered-out candidate cannot win the tie by lying on top",
  );
});
