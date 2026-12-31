/**
 * The places a step can trigger: an element's altar, a new island, and the ways
 * between maps. All answer to where the player is STANDING. Nobody clicks a
 * portal.
 */
import { travelTo, type Game } from "../game.ts";
import { HOME, TOWN } from "../content/maps.ts";
import { SEA } from "../content/sea.ts";
import type { Player } from "../entities/player.ts";
import type { Altar, World } from "../world/types.ts";
import { portalCovers } from "../world/collision.ts";
import { chebTiles } from "../world/grid.ts";
import { isAttuned, markAttuned } from "../systems/tower.ts";
import { hasPiece, leadsTo, pieceOf, sea, shipToPort, shore } from "../systems/sea.ts";
import { grantExp } from "../systems/combat.ts";
import { ELEMENT_LABEL, ELEMENT_COLOR } from "../systems/elements.ts";
import { lang } from "../systems/panelPrefs.ts";
import { t } from "../text.ts";
import { sound, floatSelf, logLine } from "../systems/fxEvents.ts";
import { saveNow } from "../systems/persist.ts";
import { tell } from "../intents/actor.ts";
import type { TickControls } from "./controls.ts";

/** The altar that has already said it is awake, so it says it once per visit. */
const greeted = new WeakMap<Player, Altar>();

/** Step up to an altar and its element wakes in you, for good. */
export function checkAltars(g: Game, world: World): void {
  const P = g.player;
  if (!world.altars.length || P.dead) return;
  const altar = world.altars.find((a) => chebTiles(P.tx, P.ty, a.tx, a.ty) <= 1);
  if (!altar) {
    greeted.delete(P);
    return;
  }
  if (greeted.get(P) === altar) return;
  greeted.set(P, altar);
  const color = ELEMENT_COLOR[altar.el];
  if (isAttuned(altar.el)) {
    tell(g, t("altar.awake", lang()), color);
    return;
  }
  markAttuned(altar.el);
  floatSelf(world, P.x, P.y - 64, ELEMENT_LABEL[altar.el], color);
  logLine(`${ELEMENT_LABEL[altar.el]} is awake in you.`, color);
  sound("chime");
  saveNow(g);
}

/** Setting foot on an island for the first time. Only one that is on your own map
 *  counts: a passenger sees it, but does not discover it. */
export function checkLanding(g: Game, world: World): void {
  const k = pieceOf(world.key);
  if (!k || g.player.dead || sea().landed.includes(k) || !hasPiece(k)) return;
  sea().landed.push(k);
  const { name, exp } = SEA[k];
  g.zoneFlash = { text: `You have discovered ${name}!`, t: 4 };
  logLine(`You have discovered ${name}.`, "#ffe9a8");
  sound("reward");
  if (exp) grantExp(world, g.player, exp);
  saveNow(g);
}

/** A portal underfoot carries the player, or says why it does not. */
export function checkPortals(g: Game, c: TickControls): void {
  const P = g.player;
  if (c.reading() || P.tpCd > 0) return;
  const pt = g.current.portals.find((q) => portalCovers(q, P.x, P.y));
  if (!pt) return;
  const from = g.current.key;
  const to = leadsTo(pt, from);
  if (!to) {
    tell(g, pt.closed ?? "the ship is under way", "#b9a6d8");
    P.tpCd = 1.6;
    return;
  }
  const ferry = pt.dest === HOME && to === TOWN;
  if (pt.dest === HOME && from === TOWN && shore() !== TOWN) shipToPort();
  travelTo(g, to, pt.link);
  if (ferry) tell(g, "your ship is not here: a ferry takes you to town", "#8ab6ff");
}
