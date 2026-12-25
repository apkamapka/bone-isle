import { ok, section } from "../kit.ts";
import { MONSTER_DEFS } from "../../src/content/monsters.ts";
import { monsterResist } from "../../src/entities/monsters.ts";
import * as items from "../../src/items.ts";
import { CRYSTAL_SPECS } from "../../src/systems/crystals.ts";
import * as E from "../../src/systems/elements.ts";
import { OFFERS, RESEARCH } from "../../src/systems/tower.ts";

section("five elements in a ring", () => {
  ok(E.ELEMENT_RING.length === 5 && E.ELEMENTS.every((el) => E.ELEMENT_RING.includes(el)), "each is on it once");
  E.ELEMENT_RING.forEach((el, i) => {
    const beats = E.ELEMENT_RING[(i + 1) % 5];
    const loses = E.ELEMENT_RING[(i + 4) % 5];
    ok(E.elementEdgeMultiplier(el, beats) === 1.1 && E.elementEdgeMultiplier(el, loses) === 0.9, `${el} beats ${beats}, loses to ${loses}`);
    ok(E.elementEdgeMultiplier(el, el) === 0.9, `${el} resists itself`);
    const rest = E.ELEMENTS.filter((o) => ![beats, loses, el].includes(o));
    ok(rest.every((o) => E.elementEdgeMultiplier(el, o) === 1), `${el} is even with the other two`);
  });
  ok(E.elementEdgeMultiplier(undefined, "fire") === 1 && E.elementEdgeMultiplier("fire", undefined) === 1, "no element, no edge");
  for (const own of E.ELEMENTS) {
    const profile = E.elementDefenseProfile(own);
    ok(E.ELEMENTS.every((inc) => (profile[inc] ?? 1) === E.elementEdgeMultiplier(inc, own)), `${own} defends as the ring says`);
  }
});

section("what creatures resist", () => {
  const imp = monsterResist(MONSTER_DEFS.imp)!;
  ok(MONSTER_DEFS.imp.element === "fire" && imp.fire === 0.9 && (imp.ice ?? 1) === E.elementEdgeMultiplier("ice", "fire"),
    "a creature with an element takes its place on the ring");
  ok(monsterResist(MONSTER_DEFS.spider) === MONSTER_DEFS.spider.resist, "one without keeps its own table");
  ok(E.resistanceOf(undefined, "fire") === 1, "plain flesh resists nothing");
  ok(Object.values(MONSTER_DEFS).every((d) => E.ELEMENTS.every((el) => {
    const r = E.resistanceOf(monsterResist(d), el);
    return r > 0 && r <= 2;
  })), "nothing is immune and nothing takes more than double");
});

section("crystals grow by tier and level", () => {
  const roll = (tier: 0 | 1 | 2, lv: number, res?: Record<string, number>): number => {
    let t = 0;
    for (let i = 0; i < 4000; i++) t += E.crystalDamage([14, 22], tier, lv, res, "fire");
    return t / 4000;
  };
  const first = roll(0, 20);
  ok(roll(2, 20) / first > 4 && roll(2, 20) / first < 5.5, "tier III is worth four to five of tier I");
  ok(roll(0, 100) / roll(0, 1) > 1.5, "levels count");
  ok(roll(0, 20, { fire: 0.25 }) < first * 0.4 && roll(0, 20, { fire: 1.6 }) > first * 1.4, "so does resistance");
  ok(E.crystalDamage([0.1, 0.1], 0, 1, { fire: 0.01 }, "fire") >= 1, "and something always lands");
});

section("the crystal shelf is complete", () => {
  const kinds = Object.keys(CRYSTAL_SPECS) as items.ItemKind[];
  ok(kinds.length === 75 && kinds.every((k) => items.ITEMS[k]?.crystal), "five elements, three tiers, five shapes");
  const sold = new Set(OFFERS.map((o) => o.crystal));
  ok(kinds.every((k) => sold.has(k)), "every one can be bought");
  ok(E.ELEMENTS.every((el) => [0, 1, 2].every((t) =>
    OFFERS.some((o) => o.element === el && o.tier === t && o.crystal.endsWith("Arrow") && items.ITEMS[o.crystal].element === el))),
  "and an arrowhead of every element at every tier");
  ok(!items.ITEMS.arrow.element, "a plain arrow has none");
  ok(RESEARCH.every((r) => r.element === undefined && (r.openFromStart || (r.researchGold ?? 0) > 0)), "the rest is bought outright or opened for gold");
});
