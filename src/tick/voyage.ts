/**
 * The ship under way: the time it takes, what drifts by, what climbs aboard,
 * and what can be seen in the fog. What a voyage is made of is content/sea.ts.
 */
import { aboard, clearDeck, homeWorld, type Game } from "../game.ts";
import { TILE } from "../config.ts";
import { CABIN } from "../content/maps.ts";
import { HOME_PIECE, RAIDERS, SEA, VOYAGE, type Flotsam } from "../content/sea.ts";
import { spawnOnce } from "../entities/monsters.ts";
import { rnd, rndi } from "../util.ts";
import { STEPS8, chebTiles, toTile, walkable } from "../world/grid.ts";
import { onPortal } from "../world/collision.ts";
import { nextEntityId } from "../world/entities.ts";
import { Tile, type Passage, type World } from "../world/types.ts";
import { addSkillXp } from "../systems/skills.ts";
import { sea, type Voyage } from "../systems/sea.ts";
import { floatSelf, logLine, sound, tone } from "../systems/fxEvents.ts";
import { saveNow } from "../systems/persist.ts";
import { tell } from "../intents/actor.ts";

/** How fast the sea runs past the ship, in px a second. */
export const RUSH = 70;
/** How long Xebeka's shadow is in sight, in seconds. */
export const SHADOW_S = 16;
/** Pieces of the map, the town's not counted, that bring it as near as it gets. */
const SHADOW_PIECES = 6;
/** Whoever climbs aboard does so at least this many tiles from the player. */
const RAID_TILES = 4;

/** What this voyage has in store. */
function newPassage(v: Voyage): Passage {
  const found = sea().pieces.length - 1;
  return {
    drift: [],
    driftIn: rnd(3, 8),
    raidAt: Math.random() < VOYAGE.raid ? v.left * rnd(0.35, 0.7) : null,
    shadowAt: found > 0 && Math.random() < VOYAGE.shadow ? v.left * rnd(0.45, 0.85) : null,
    shadowNear: Math.min(1, found / SHADOW_PIECES),
  };
}

/** The first and the last row of planks. */
export function deckRows(w: World): [number, number] {
  const planks = w.tile.map((row) => row.some((t) => t !== Tile.Water));
  return [planks.indexOf(true), planks.lastIndexOf(true)];
}

function pickFlotsam(): Flotsam {
  let roll = rnd(0, VOYAGE.flotsam.reduce((n, f) => n + f.odds, 0));
  return VOYAGE.flotsam.find((f) => (roll -= f.odds) <= 0) ?? VOYAGE.flotsam[0];
}

/** Things come from ahead, along either side, and fall behind. */
function tickDrift(deck: World, p: Passage, dt: number): void {
  for (const d of p.drift) d.x -= RUSH * dt;
  p.drift = p.drift.filter((d) => d.x > -2 * TILE);
  p.driftIn -= dt;
  if (p.driftIn > 0) return;
  p.driftIn = rnd(...VOYAGE.flotsamEvery);
  const f = pickFlotsam();
  const items = f.items.map(([kind, from, to]) => ({ kind, n: rndi(from, to) })).filter((s) => s.n > 0);
  const [top, bottom] = deckRows(deck);
  const lane = Math.random() < 0.5 ? top - 1 : bottom + 2;
  p.drift.push({ id: nextEntityId(), look: f.look, x: (deck.w + 1) * TILE, y: lane * TILE, items });
}

/** Something climbs over the side, away from the player. Whoever sits in the cabin
 *  hears it, and finds it waiting when they come out. */
function raid(g: Game, deck: World, v: Voyage): void {
  const door = deck.portals.find((q) => q.dest === CABIN);
  const P = g.current === deck || !door ? g.player : { x: door.x, y: door.y, tx: toTile(door.x), ty: toTile(door.y) };
  const isle = SEA[v.to === HOME_PIECE ? v.from : v.to];
  const from = isle.levels?.[0] ?? 1;
  const who = [...RAIDERS].reverse().find((r) => r.from <= from) ?? RAIDERS[0];
  const edge: [number, number][] = [];
  for (let y = 0; y < deck.h; y++) {
    for (let x = 0; x < deck.w; x++) {
      if (walkable(deck, x, y) && !onPortal(deck, x, y) && chebTiles(x, y, P.tx, P.ty) >= RAID_TILES
        && STEPS8.some(([ox, oy]) => deck.tile[y + oy]?.[x + ox] === Tile.Water)) edge.push([x, y]);
    }
  }
  for (let n = rndi(...who.n); n > 0 && edge.length; n--) {
    const [[x, y]] = edge.splice(rndi(0, edge.length - 1), 1);
    spawnOnce(deck, who.kind, x, y);
  }
  if (!deck.monsters.length) return;
  deck.safe = false;
  tell(g, "Something is climbing aboard!", "#ff6a5e");
  sound("splash", { world: deck, x: P.x, y: P.y });
}

/** The voyage moves on, whatever the player is doing on deck. */
export function tickVoyage(g: Game, dt: number): void {
  const s = sea();
  const v = s.voyage;
  if (!v) return;
  const deck = homeWorld(g);
  const P = g.player;
  const before = v.left;
  v.left = Math.max(0, v.left - dt);
  if (v.left <= 0) {
    land(g, v);
    return;
  }
  const p = (deck.passage ??= newPassage(v));
  const past = (at: number | null): boolean => at !== null && before > at && v.left <= at;
  tickDrift(deck, p, dt);
  if (!aboard(g)) return;
  // It is the sea that teaches sailing, not the bunk.
  if (g.current === deck) addSkillXp("sail", dt, (t) => floatSelf(deck, P.x, P.y - 52, t, "#7dff9e"));
  if (past(p.raidAt)) raid(g, deck, v);
  else if (!deck.safe && !deck.monsters.length) {
    deck.safe = true;
    tell(g, "the deck is yours again", "#9fe8a8");
  }
  if (past(p.shadowAt)) {
    logLine("Something vast moves in the fog, beyond the far rail.", "#b9a6d8");
    tone(58, 2.2, "sine", 0.08, -14);
  }
}

/** Land. Whoever was fighting on deck goes back over the side. */
function land(g: Game, v: Voyage): void {
  const s = sea();
  s.moored = v.to;
  s.voyage = null;
  clearDeck(g);
  const { name } = SEA[v.to];
  g.zoneFlash = { text: `Land ho! ${name}`, t: 3.5 };
  logLine(`Your ship lies at ${name}.`, "#ffe9a8");
  sound("chime");
  saveNow(g);
}
