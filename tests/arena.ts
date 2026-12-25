/** Small maps, fighters and creatures for the rules tests. */
import type { MapDef, Thing } from "../src/content/maps.ts";
import { createPlayer, refreshDerived, type Player } from "../src/entities/player.ts";
import { MONSTER_DEFS, spawnAtPost, updateMonsters, type Prey } from "../src/entities/monsters.ts";
import type { MonsterKind } from "../src/content/monsters.ts";
import { expNeeded } from "../src/config.ts";
import { tickBlows } from "../src/systems/blows.ts";
import { buildWorld } from "../src/world/build.ts";
import { tileCenter } from "../src/world/grid.ts";
import type { Monster, World } from "../src/world/types.ts";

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
