/** A running game: the maps, the player, and moving between them. */
import { MONSTERS_ENABLED } from "./config.ts";
import { CABIN, HOME, MAPS, TOWN, type WorldKey } from "./content/maps.ts";
import { spawnAtPost } from "./entities/monsters.ts";
import { createPlayer, type Player } from "./entities/player.ts";
import { emptyStash, type Bag } from "./items.ts";
import { clearBlows } from "./systems/blows.ts";
import { depotRoom } from "./systems/building.ts";
import { sound } from "./systems/fxEvents.ts";
import { clearMonsterSpells } from "./systems/monsterSpells.ts";
import { resetPlayerState } from "./systems/playerState.ts";
import { shipAboard, shipToPort, shore } from "./systems/sea.ts";
import { buildWorld } from "./world/build.ts";
import { isSafeTile, placeName, portalSpawn, worldSpawn } from "./world/collision.ts";
import { placeWalker, toTile } from "./world/grid.ts";
import type { Portal, Vec, World } from "./world/types.ts";

export interface Game {
  worlds: Record<WorldKey, World>;
  /** The map the player is standing on. */
  current: World;
  player: Player;
  zoneFlash: { text: string; t: number };
  tpFlash: number;
  /** One-time chests this character has already opened. */
  opened: string[];
}

/** The player's own map: the deck of their ship. */
export function homeWorld(g: Game): World {
  return g.worlds[HOME];
}

/** Is the player on it? A friend's deck is not home: what stands there is theirs. */
export function onHome(g: Game): boolean {
  return g.current === homeWorld(g);
}

/** Is the player aboard their own ship, be it on deck or in the cabin? */
export function aboard(g: Game): boolean {
  return onHome(g) || g.current === g.worlds[CABIN];
}

/** What is in the depot in their cabin. There is always room for more. */
export function depot(g: Game): Bag {
  const s = g.worlds[CABIN].structures.find((q) => q.key === "depot");
  return depotRoom(s ? (s.inv ??= []) : []);
}

/** Everything the player keeps on their ship, the chests on deck and the depot:
 *  workshops and shops reach into all of it. */
export function homeChests(g: Game): Bag[] {
  const out: Bag[] = [];
  for (const s of homeWorld(g).structures) {
    if (s.key === "chest") out.push((s.inv ??= emptyStash()));
  }
  out.push(depot(g));
  return out;
}

export function buildWorlds(): Record<WorldKey, World> {
  const out = {} as Record<WorldKey, World>;
  for (const k of Object.keys(MAPS) as WorldKey[]) out[k] = buildWorld(k);
  return out;
}

/** Put every creature on the post its map gives it. */
export function populateWorld(w: World): void {
  w.monsters.length = 0;
  w.respawns.length = 0;
  if (!MONSTERS_ENABLED) return;
  for (const post of w.mobPosts) spawnAtPost(w, post.kind, post.tx, post.ty);
}

export function populateAll(worlds: Record<WorldKey, World>): void {
  for (const w of Object.values(worlds)) populateWorld(w);
}

/** The banner on arrival at this point of a map. */
export function zoneText(w: World, at: Vec): string {
  const tx = toTile(at.x);
  const ty = toTile(at.y);
  const how = isSafeTile(w, tx, ty) ? "safe" : w.pvp ? "dangerous, players may fight" : "dangerous";
  return `${placeName(w, tx, ty)}  (${how})`;
}

/** A brand new character, on a brand new sea. */
export function createGame(): Game {
  const worlds = buildWorlds();
  populateAll(worlds);
  resetPlayerState();
  const home = worlds[HOME];
  const start = worldSpawn(home);
  return {
    worlds,
    current: home,
    player: createPlayer(start),
    zoneFlash: { text: zoneText(home, start), t: 2.2 },
    tpFlash: 0,
    opened: [],
  };
}

/** Leaving a map: whatever was on its way there stays there. */
function arrive(g: Game, world: World, at: Vec): void {
  clearMonsterSpells();
  clearBlows();
  g.current.shots.length = 0;
  g.current = world;
  const P = g.player;
  placeWalker(P, at.x, at.y);
  P.dest = null;
  P.target = null;
  P.gather = null;
}

/** Where whoever or whatever leaves `from` at `at` comes out in `target`: beside the
 *  way that leads back, the one with the same `link` if there are several, or else
 *  the nearest. */
export function comesOut(target: World, from: WorldKey, at: Vec, link?: string): Vec {
  const away = (pt: Vec): number => Math.hypot(pt.x - at.x, pt.y - at.y);
  const other = (pt: Portal): number => (link !== undefined && pt.link !== link ? 1 : 0);
  const back = target.portals
    .filter((pt) => (pt.dest === "shore" ? shore(shipAboard()) : pt.dest) === from)
    .sort((a, b) => other(a) - other(b) || away(a) - away(b))[0];
  return back ? portalSpawn(target, back) : worldSpawn(target);
}

/** Cross to another map. */
export function travelTo(g: Game, dest: WorldKey, link?: string): void {
  const target = g.worlds[dest];
  const P = g.player;
  arrive(g, target, comesOut(target, g.current.key, P, link));
  P.tpCd = 1.6;
  g.tpFlash = 1;
  g.zoneFlash = { text: zoneText(target, P), t: 2.8 };
  sound("portal");
}

/** Calm the deck: whatever climbed aboard is gone, and nothing drifts by. */
export function clearDeck(g: Game): void {
  const deck = homeWorld(g);
  deck.passage = undefined;
  deck.monsters.length = 0;
  deck.safe = MAPS[HOME].safe === true;
}

/** The dead wake up in town, whole, in the place set for it. The ship comes
 *  back by itself, so there is something to fetch the backpack with. */
export function respawnInTown(g: Game): void {
  const town = g.worlds[TOWN];
  shipToPort();
  clearDeck(g);
  arrive(g, town, town.wake ?? worldSpawn(town));
  const P = g.player;
  P.hp = P.maxhp;
  P.dead = false;
  g.zoneFlash = { text: zoneText(town, P), t: 2 };
}
