/**
 * Townsfolk: what they can do for a player, what their shops pay, and how they
 * pace around their posts. The people themselves are content (content/npcs.ts).
 */
import { ITEMS } from "../items.ts";
import { NPC_WALK_SPEED, NPC_REST_MIN_S, NPC_REST_MAX_S } from "../config.ts";
import { rnd, rndi } from "../util.ts";
import { toTile, glideWalker, tryStep, atCenter } from "../world/grid.ts";
import { onPortal } from "../world/collision.ts";
import { Crowd } from "../world/crowd.ts";
import { dirToward } from "../systems/anims.ts";
import { NPC_DEFS, NPC_KEYS, type NpcKey } from "../content/npcs.ts";
import type { ItemKind } from "../content/items.ts";
import type { LookKey } from "../content/looks.ts";
import type { TalkKey } from "../content/talks.ts";
import type { Npc, World } from "../world/types.ts";

export { NPC_DEFS, NPC_KEYS };

/** What opens when you walk up to someone. */
export type NpcRole = "shop" | "talk" | "tasks" | "wardrobe" | "exchange"
  /** The smith, the crystal seller and the shipwright: their workshop's window. */
  | "forge" | "tower" | "ship";

export type NpcDef = {
  name: string;
  /** What they are, for the look and the window's title. */
  title: string;
  /** The pictures they wear (content/looks.ts). */
  look: LookKey;
  /** What they call out now and then. */
  voice?: readonly string[];
} & (
  | { role: "shop"; greeting: string; sells: readonly ItemKind[]; buys: readonly ItemKind[] }
  /** A conversation, by its first entry in content/talks.ts. */
  | { role: "talk"; talk: TalkKey }
  | { role: "tasks" | "wardrobe" | "exchange" | "forge" | "tower" | "ship" }
);

export function hasRole(n: Npc, role: NpcRole): boolean {
  return NPC_DEFS[n.key].role === role;
}

/* ---------------------------------------------------------------- *
 *  Shops
 * ---------------------------------------------------------------- */

/** A row in a shop. 0 means "not from me" and "not to me". */
export interface ShopEntry {
  kind: ItemKind;
  /** Gold the player pays for one. */
  buy: number;
  /** Gold the player gets for one. */
  sell: number;
}

export interface NpcShop {
  greeting: string;
  entries: ShopEntry[];
}

const buyPrice = (k: ItemKind): number => Math.max(1, Math.round(ITEMS[k].value * 2));
/* A worth of 0 pays 0 even on a buy list, so what the forge makes can never be
 * turned back into gold by mistake. */
const sellPrice = (k: ItemKind): number =>
  ITEMS[k].value > 0 ? Math.max(1, Math.round(ITEMS[k].value * 0.5)) : 0;

function shopOf(key: NpcKey): NpcShop | undefined {
  const d = NPC_DEFS[key];
  if (d.role !== "shop") return undefined;
  const entries: ShopEntry[] = d.sells.map((kind) => ({
    kind, buy: buyPrice(kind), sell: d.buys.includes(kind) ? sellPrice(kind) : 0,
  }));
  for (const kind of d.buys) {
    if (!d.sells.includes(kind)) entries.push({ kind, buy: 0, sell: sellPrice(kind) });
  }
  return { greeting: d.greeting, entries };
}

export const SHOPS: Readonly<Partial<Record<NpcKey, NpcShop>>> = Object.fromEntries(
  NPC_KEYS.flatMap((k) => {
    const s = shopOf(k);
    return s ? [[k, s]] : [];
  }),
);

/** What this person pays for one; 0 when they do not take it. */
export function sellsFor(npc: NpcKey, kind: ItemKind): number {
  return SHOPS[npc]?.entries.find((e) => e.kind === kind)?.sell ?? 0;
}

/** Who pays best for this, and how much; null when nobody takes it. */
export function bestBuyer(kind: ItemKind): { name: string; gold: number } | null {
  let best: { name: string; gold: number } | null = null;
  for (const k of NPC_KEYS) {
    const gold = sellsFor(k, kind);
    if (gold > (best?.gold ?? 0)) best = { name: NPC_DEFS[k].name, gold };
  }
  return best;
}

/** The first person who does this job: whose window it is. */
export function whoseRole(role: NpcRole): string {
  const k = NPC_KEYS.find((q) => NPC_DEFS[q].role === role);
  return k ? NPC_DEFS[k].name : "";
}

/* ---------------------------------------------------------------- *
 *  Pacing
 * ---------------------------------------------------------------- */

/** How long to stand about before the next step. */
export function npcRest(): number {
  return rnd(NPC_REST_MIN_S, NPC_REST_MAX_S);
}

export function faceToward(n: Npc, px: number, py: number): void {
  n.dir = dirToward(px - n.x, py - n.y, n.dir);
}

const STEPS4: ReadonlyArray<readonly [number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const crowd = new Crowd();

/**
 * Pace the townsfolk. One square, a long pause, another square, always inside
 * their beat and never onto a portal or a body. Someone being talked to stands
 * still and looks at you.
 */
export function updateNpcs(w: World, dt: number, px: number, py: number): void {
  if (!w.npcs.length) return;
  const ptx = toTile(px);
  const pty = toTile(py);
  crowd.read(w);
  const taken = (tx: number, ty: number): boolean =>
    (tx === ptx && ty === pty) || crowd.has(tx, ty) || onPortal(w, tx, ty);
  for (const n of w.npcs) {
    if (n.talk > 0) n.talk = Math.max(0, n.talk - dt);
    const budget = glideWalker(n, NPC_WALK_SPEED * dt);
    if (!atCenter(n)) continue;
    if (n.talk > 0) {
      faceToward(n, px, py);
      n.rest = npcRest();
      continue;
    }
    if (n.bx0 === n.bx1 && n.by0 === n.by1) continue;
    n.rest -= dt;
    if (n.rest > 0) continue;
    n.rest = npcRest();
    // Now and then: a look round instead of a step.
    if (rndi(0, 3) === 0) continue;
    const first = rndi(0, 3);
    for (let i = 0; i < 4; i++) {
      const [sx, sy] = STEPS4[(first + i) % 4];
      const { tx, ty } = n;
      const nx = tx + sx;
      const ny = ty + sy;
      if (nx < n.bx0 || nx > n.bx1 || ny < n.by0 || ny > n.by1) continue;
      if (!tryStep(w, n, sx, sy, taken)) continue;
      crowd.move(tx, ty, nx, ny);
      n.dir = dirToward(sx, sy, n.dir);
      glideWalker(n, budget);
      break;
    }
  }
}
