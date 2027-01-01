/** Small maps, fighters and creatures for the rules tests. */
import type { MapDef, Thing } from "../src/content/maps.ts";
import { createPlayer, refreshDerived, type Player } from "../src/entities/player.ts";
import { MONSTER_DEFS, spawnAtPost, updateMonsters, type MonsterDef, type Prey } from "../src/entities/monsters.ts";
import type { MonsterKind } from "../src/content/monsters.ts";
import { TILE, expNeeded } from "../src/config.ts";
import { emptyStash } from "../src/items.ts";
import { tickBlows } from "../src/systems/blows.ts";
import { CHEST_SLOTS, canPlaceAt, replaceStructures } from "../src/systems/building.ts";
import { buildWorld } from "../src/world/build.ts";
import { nextEntityId } from "../src/world/entities.ts";
import { tileCenter } from "../src/world/grid.ts";
import type { Monster, Structure, World } from "../src/world/types.ts";

/**
 * Two creatures for rules that nobody on the first island uses yet: one that mends
 * its own kind and one that throws every shape of spell. Listing the creatures does
 * not find them.
 */
const spare = (key: string, def: MonsterDef): MonsterKind => {
  Object.defineProperty(MONSTER_DEFS, key, { value: def, configurable: true });
  return key as MonsterKind;
};
export const HEALER = spare("testHealer", { ...MONSTER_DEFS.spider, healer: true });
export const CASTER = spare("testCaster", {
  ...MONSTER_DEFS.wolf, element: "fire",
  ranged: { range: 9 * TILE, dmg: [30, 78], brute: true, fx: { el: "fire", tier: 0 } },
  spells: [
    { name: "Roar", element: "fire", tier: 0, shape: "nova", dmg: [22, 58], range: 1.9 * TILE, cooldownS: 7 },
    { name: "Breath", element: "fire", tier: 0, shape: "cone", dmg: [26, 68], range: 5 * TILE, cooldownS: 4.5, depth: 4 },
    { name: "Fire", element: "fire", tier: 0, shape: "field", dmg: [0, 0], range: 8 * TILE, cooldownS: 7, fieldS: 8 },
  ],
});

/** Put a chest with room for fifty things on a deck, for nothing. */
export function chestOn(deck: World): Structure {
  for (let y = 1; y < deck.h; y++) {
    for (let x = 1; x < deck.w; x++) {
      if (!canPlaceAt(deck, "chest", x, y)) continue;
      const s: Structure = { id: nextEntityId(), key: "chest", tx: x, ty: y, tier: 2, anim: 0, inv: emptyStash(CHEST_SLOTS[1]) };
      replaceStructures(deck, [...deck.structures, s]);
      return s;
    }
  }
  throw new Error("the ship is full");
}

/** A map drawn in the test: `#` rock, `:` ground, letters from the legend. */
export function arena(rows: string[], legend: Record<string, Thing> = {}, more: Partial<MapDef> = {}): World {
  return buildWorld("isle", { name: "Arena", rows, legend, ...more } as MapDef);
}

/** A bare room, walled all round. */
export function room(w: number, h: number, more: Partial<MapDef> = {}): World {
  const rows = Array.from({ length: h }, (_, y) =>
    y === 0 || y === h - 1 ? "#".repeat(w) : `#${":".repeat(w - 2)}#`);
  return arena(rows, {}, more);
}

/** A player standing on this tile, at this level, with this on. */
export function fighter(tx: number, ty: number, level = 1, eq: Partial<Player["eq"]> = {}): Player {
  const p = createPlayer({ x: tileCenter(tx), y: tileCenter(ty) });
  p.level = level;
  p.expNext = expNeeded(level);
  Object.assign(p.eq, eq);
  refreshDerived(p);
  p.hp = p.maxhp;
  return p;
}

/** A creature on this very tile, awake but calm and never an elite. */
export function mob(w: World, kind: MonsterKind, tx: number, ty: number): Monster {
  spawnAtPost(w, kind, tx, ty);
  const m = w.monsters[w.monsters.length - 1];
  Object.assign(m, { elite: undefined, hp: MONSTER_DEFS[kind].hp, maxhp: MONSTER_DEFS[kind].hp, atkCd: 0, wanderT: 99 });
  if (m.tx !== tx || m.ty !== ty) throw new Error(`${kind} would not stand on ${tx},${ty}`);
  return m;
}

/** Let the creatures and the blows in the air run for a while. */
export function pass(w: World, seconds: number, prey: Prey, onHit: (m: Monster, ranged: boolean) => void = () => {}): void {
  for (let t = 0; t < seconds; t += 1 / 60) {
    updateMonsters(w, 1 / 60, prey, onHit);
    tickBlows(w, 1 / 60);
  }
}

/** Run `f` with every roll of the dice giving `v`. */
export function withDice<T>(v: number, f: () => T): T {
  const real = Math.random;
  Math.random = () => v;
  try {
    return f();
  } finally {
    Math.random = real;
  }
}
