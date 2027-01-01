/** Turns a map's definition (content/maps.ts) into a live world. */
import { TILE } from "../config.ts";
import { HOME, MAPS, type Beat, type MapDef, type Thing, type WorldKey } from "../content/maps.ts";
import { NPC_DEFS } from "../content/npcs.ts";
import { npcRest } from "../entities/npcs.ts";
import { nextEntityId } from "./entities.ts";
import { groupBarriers, isWay } from "./barriers.ts";
import { CHEST_SLOTS, applyStructureSolidity, depotRoom } from "../systems/building.ts";
import { emptyStash } from "../items.ts";
import { Tile } from "./types.ts";
import type { World } from "./types.ts";

/** What each letter is made of, and whether it stops a walker. */
const TERRAIN: Readonly<Record<string, { tile: Tile; solid?: true }>> = {
  "~": { tile: Tile.Water, solid: true },
  ".": { tile: Tile.Grass },
  ",": { tile: Tile.Sand },
  ":": { tile: Tile.Dirt },
  "=": { tile: Tile.Cave },
  "_": { tile: Tile.Deck },
  "#": { tile: Tile.Wall, solid: true },
  "x": { tile: Tile.Grass, solid: true },
  ";": { tile: Tile.Sand, solid: true },
  "%": { tile: Tile.Dirt, solid: true },
  "+": { tile: Tile.Deck, solid: true },
  "*": { tile: Tile.Cave, solid: true },
  "v": { tile: Tile.Chasm, solid: true },
};

const BESIDE: ReadonlyArray<readonly [number, number]> = [
  [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1],
];

/** The ground under a thing is the ground beside it. */
function groundUnder(rows: readonly string[], x: number, y: number, fallback: Tile): Tile {
  for (const [ox, oy] of BESIDE) {
    const t = TERRAIN[rows[y + oy]?.[x + ox] ?? ""];
    if (t && !t.solid) return t.tile;
  }
  return fallback;
}

function havenMask(def: MapDef, w: number, h: number): Uint8Array | undefined {
  if (!def.havens?.length) return undefined;
  const mask = new Uint8Array(w * h);
  for (const [x0, y0, x1, y1] of def.havens) {
    for (let y = Math.max(0, y0); y <= Math.min(h - 1, y1); y++) {
      for (let x = Math.max(0, x0); x <= Math.min(w - 1, x1); x++) mask[y * w + x] = 1;
    }
  }
  return mask;
}

const centre = (t: number): number => t * TILE + TILE / 2;

export function buildWorld(key: WorldKey, def: MapDef = MAPS[key]): World {
  const { rows, legend = {} } = def;
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const tile: Tile[][] = [];
  const solid: boolean[][] = [];
  const things: (Thing & { x: number; y: number })[] = [];
  for (let y = 0; y < h; y++) {
    if (rows[y].length !== w) {
      throw new Error(`map ${key}: row ${y} is ${rows[y].length} wide, expected ${w}`);
    }
    tile[y] = [];
    solid[y] = [];
    for (let x = 0; x < w; x++) {
      const ch = rows[y][x];
      const ground = TERRAIN[ch];
      if (ground) {
        tile[y][x] = ground.tile;
        solid[y][x] = ground.solid === true;
        continue;
      }
      const thing = legend[ch];
      if (!thing) throw new Error(`map ${key}: "${ch}" at ${x},${y} is not in the legend`);
      tile[y][x] = groundUnder(rows, x, y, def.underground ? Tile.Cave : Tile.Grass);
      solid[y][x] = false;
      things.push({ ...thing, x, y });
    }
  }
  const world: World = {
    key,
    name: def.name,
    safe: def.safe === true,
    pvp: def.pvp === true,
    underground: def.underground === true,
    w,
    h,
    tile,
    solid,
    trees: [],
    rocks: [],
    burns: [],
    altars: [],
    barriers: [],
    shut: new Set(),
    monsters: [],
    corpses: [],
    dues: [],
    ground: [],
    npcs: [],
    pets: [],
    respawns: [],
    shots: [],
    structures: [],
    portals: [],
    safeMask: havenMask(def, w, h),
    places: def.places ?? [],
    explored: new Uint8Array(w * h),
    mobPosts: [],
  };
  const ids = new Map<number, string>();
  for (const t of [...things, ...(def.things ?? [])]) {
    put(world, t, t.x, t.y);
    if (t.is === "barrier" && t.id) ids.set(t.y * w + t.x, t.id);
  }
  groupBarriers(world, ids);
  applyStructureSolidity(world);
  return world;
}

function put(w: World, t: Thing, x: number, y: number): void {
  switch (t.is) {
    case "tree":
      w.trees.push({ tx: x, ty: y, hp: 3, maxhp: 3, stump: false, respawnT: 0, hurtT: 0, look: t.look });
      w.solid[y][x] = true;
      return;
    case "rock":
      w.rocks.push({ tx: x, ty: y, hp: 4, maxhp: 4, depleted: false, respawnT: 0, hurtT: 0, gives: t.gives, look: t.look });
      w.solid[y][x] = true;
      return;
    case "monster":
      w.mobPosts.push({ kind: t.kind, tx: x, ty: y });
      return;
    case "npc": {
      const b: Beat = t.beat ?? { up: 1, right: 1, down: 1, left: 1 };
      w.npcs.push({
        id: nextEntityId(),
        key: t.who, name: NPC_DEFS[t.who].name,
        x: centre(x), y: centre(y), tx: x, ty: y,
        bx0: x - (b.left ?? 0), bx1: x + (b.right ?? 0),
        by0: y - (b.up ?? 0), by1: y + (b.down ?? 0),
        dir: t.faces ?? "down", rest: npcRest(), talk: 0,
      });
      return;
    }
    case "portal": {
      const span = t.span ?? 1;
      for (let j = 0; j < span; j++) {
        for (let i = 0; i < span; i++) {
          if (w.solid[y + j]?.[x + i] === undefined) continue;
          w.solid[y + j][x + i] = false;
          w.tile[y + j][x + i] = w.tile[y][x];
        }
      }
      w.portals.push({
        x: centre(x) + ((span - 1) * TILE) / 2, y: centre(y) + ((span - 1) * TILE) / 2,
        dest: t.to, label: t.label, look: t.look ?? "pad", span,
        ...(t.link ? { link: t.link } : {}),
        ...(t.closed ? { closed: t.closed } : {}),
      });
      return;
    }
    case "pier":
      w.portals.push({
        x: centre(x), y: centre(y), dest: HOME, label: "aboard your ship", look: t.look ?? "pier", span: 1, ship: t.ship,
      });
      return;
    case "barrier":
      w.barriers.push({ id: nextEntityId(), kind: t.kind, tx: x, ty: y, group: 0, openS: 0, turnedS: Infinity, look: t.look });
      w.solid[y][x] = !isWay(t.kind);
      if (t.kind === "ford") w.tile[y][x] = Tile.Water;
      return;
    case "burn":
      w.burns.push({ tx: x, ty: y, el: t.el, phase: ((x * 7 + y * 13) % 10) / 10, look: t.look });
      return;
    case "altar":
      w.altars.push({ el: t.el, tx: x, ty: y, look: t.look });
      w.solid[y][x] = true;
      return;
    case "treasure":
      w.structures.push({
        id: nextEntityId(), key: "treasure", tx: x, ty: y, anim: 0,
        prize: t.prize, locked: t.locked, guarded: t.guarded, loose: t.loose, look: t.look,
      });
      if (!t.loose) w.solid[y][x] = true;
      return;
    case "structure": {
      const tier = t.tier ?? 1;
      w.structures.push({
        id: nextEntityId(), key: t.key, tx: x, ty: y, tier, anim: 0, hurtT: 0, look: t.look,
        ...(t.key === "chest" ? { inv: emptyStash(CHEST_SLOTS[tier - 1]) } : t.key === "depot" ? { inv: depotRoom([]) } : {}),
      });
      return;
    }
    case "spawn":
      w.spawn = { x: centre(x), y: centre(y) };
      return;
    case "wake":
      w.wake = { x: centre(x), y: centre(y) };
      return;
  }
}
