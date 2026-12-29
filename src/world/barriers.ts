/**
 * The obstacles on a map that an element clears for a while: which squares
 * belong together, giving way, and coming back. What clears them is
 * content/barriers.ts, asking for it is intents/barriers.ts.
 */
import { BARRIERS, OPEN_S, type BarrierKind } from "../content/barriers.ts";
import { chebTiles, toTile } from "./grid.ts";
import type { Barrier, World } from "./types.ts";

/** Can one stand on it while it is NOT cleared? Only on a whirl of wind. */
export function isWay(kind: BarrierKind): boolean {
  return kind === "gust";
}

/** What a square with an `id` belongs with, whatever it is made of. */
const LINKED: ReadonlySet<BarrierKind> = new Set<BarrierKind>(["pillar", "gate", "gust"]);

/** Give every obstacle its group: the same id for what is linked by one, and
 *  touching neighbours for the rest. */
export function groupBarriers(w: World, ids: ReadonlyMap<number, string>): void {
  let next = 1;
  const named = new Map<string, number>();
  for (const b of w.barriers) {
    if (b.group) continue;
    const id = LINKED.has(b.kind) ? ids.get(b.ty * w.w + b.tx) : undefined;
    if (id) {
      const key = `${b.kind === "gust" ? "gust" : "gate"}:${id}`;
      if (!named.has(key)) named.set(key, next++);
      b.group = named.get(key)!;
      continue;
    }
    b.group = next++;
    const queue = [b];
    for (const q of queue) {
      for (const o of w.barriers) {
        if (o.group || o.kind !== q.kind || chebTiles(o.tx, o.ty, q.tx, q.ty) > 1) continue;
        o.group = q.group;
        queue.push(o);
      }
    }
  }
  reshut(w);
}

/** Remember which squares hold a gate nobody can see through. */
function reshut(w: World): void {
  w.shut.clear();
  for (const b of w.barriers) if (b.kind === "gate" && b.openS <= 0) w.shut.add(b.ty * w.w + b.tx);
}

export function barrierAt(w: World, tx: number, ty: number): Barrier | null {
  return w.barriers.find((b) => b.tx === tx && b.ty === ty) ?? null;
}

export function groupOf(w: World, b: Barrier): Barrier[] {
  return w.barriers.filter((o) => o.group === b.group);
}

/** Out of the way, for everybody, for a while. */
export function openBarrier(w: World, b: Barrier): void {
  for (const o of groupOf(w, b)) {
    if (o.openS <= 0) o.turnedS = 0;
    o.openS = OPEN_S;
    // A pillar stays a pillar.
    if (o.kind !== "pillar") w.solid[o.ty][o.tx] = false;
  }
  reshut(w);
}

/** Does anybody stand on this square, or anything lie there? */
function inUse(w: World, tx: number, ty: number): boolean {
  const on = (e: { tx: number; ty: number }): boolean => e.tx === tx && e.ty === ty;
  const lies = (e: { x: number; y: number }): boolean => toTile(e.x) === tx && toTile(e.y) === ty;
  return w.monsters.some(on) || w.npcs.some(on) || w.pets.some(on) || w.corpses.some(lies) || w.ground.some(lies);
}

/** Time passing: what is open comes back, unless something is still there. */
export function tickBarriers(w: World, dt: number, player: { tx: number; ty: number }): void {
  if (!w.barriers.length) return;
  const busy = (tx: number, ty: number): boolean => (tx === player.tx && ty === player.ty) || inUse(w, tx, ty);
  const back = new Set<number>();
  for (const b of w.barriers) {
    b.turnedS += dt;
    if (b.openS <= 0) continue;
    b.openS = Math.max(0, b.openS - dt);
    if (b.openS <= 0) back.add(b.group);
  }
  for (const group of back) {
    const all = w.barriers.filter((b) => b.group === group);
    if (all.some((b) => b.kind !== "pillar" && busy(b.tx, b.ty))) {
      for (const b of all) b.openS = 1;
      continue;
    }
    for (const b of all) {
      b.turnedS = 0;
      if (!isWay(b.kind)) w.solid[b.ty][b.tx] = true;
    }
    reshut(w);
  }
}

/** How far it has turned, 0 to 1, for the picture. */
export function turned(b: Barrier): number {
  return Math.min(1, b.turnedS / BARRIERS[b.kind].turnS);
}
