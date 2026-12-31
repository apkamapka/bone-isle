/**
 * TEST ONLY, like the TEST window: shortcuts typed into the chat, for looking at
 * something without playing up to it. They go before the game opens.
 */
import { DIAMOND_KEYS, SOCKETS_MAX } from "./content/companions.ts";
import { MAPS, type Weather, type WorldKey } from "./content/maps.ts";
import { PIECE_KEYS } from "./content/sea.ts";
import { travelTo, type Game } from "./game.ts";
import { companion, gainDiamond, gainSocket, offerCompanion } from "./systems/companion.ts";
import { ELEMENTS } from "./systems/elements.ts";
import { showWindow } from "./systems/fxEvents.ts";
import { OUTFITS, grantOutfit } from "./systems/outfit.ts";
import { gainPiece, sea } from "./systems/sea.ts";
import { forceHour, forceWeather, skyTime } from "./systems/sky.ts";
import { markAttuned } from "./systems/tower.ts";
import { placeWalker, tileCenter, walkable } from "./world/grid.ts";

const MAP_KEYS = Object.keys(MAPS) as WorldKey[];
const WEATHERS: readonly Weather[] = ["rain", "storm", "fog", "snow", "leaves"];

/** What each does, and the line that answers. */
const COMMANDS: Readonly<Record<string, (g: Game, arg: string, ...more: string[]) => string>> = {
  /** `/go 94 100` to a square of this map, `/go town` or `/go town 94 100` to
   *  another one. */
  "/go": (g, ...args) => {
    const map = MAP_KEYS.find((k) => k === args[0]);
    if (map && g.current.key !== map) travelTo(g, map);
    const [x, y] = (map ? args.slice(1) : args).map(Number);
    if (Number.isInteger(x) && Number.isInteger(y)) {
      if (!walkable(g.current, x, y)) return "nobody can stand there";
      placeWalker(g.player, tileCenter(x), tileCenter(y));
      g.player.dest = null;
      g.player.target = null;
    } else if (!map) return `/go x y, or /go and one of: ${MAP_KEYS.join(", ")}`;
    return `${g.current.name}, ${g.player.tx} ${g.player.ty}`;
  },
  /** `/hour 22` holds the sun there; `/hour` lets it go. */
  "/hour": (_g, arg) => {
    const h = Number(arg);
    const held = arg !== "" && h >= 0 && h <= 24;
    forceHour(held ? h : undefined);
    return held ? `it is ${h} o'clock and stays so` : "the day flows again";
  },
  /** `/weather storm`, `/weather clear`, or `/weather` for the real one. */
  "/weather": (_g, arg) => {
    const w = WEATHERS.find((x) => x === arg);
    forceWeather(w ?? (arg === "clear" ? null : undefined));
    return w ?? (arg === "clear" ? "clear sky" : `the sky does as it likes (${WEATHERS.join(", ")}, clear)`);
  },
  /** Land in a moment. */
  "/land": () => {
    const { voyage } = sea();
    if (!voyage) return "you are not at sea";
    voyage.left = Math.min(voyage.left, 1);
    return "land ho";
  },
  /** Every piece of the sea map there is. */
  "/map": () => {
    PIECE_KEYS.forEach(gainPiece);
    showWindow("map");
    return "the whole map";
  },
  /** Every element awake. */
  "/awake": () => {
    ELEMENTS.forEach(markAttuned);
    return "every element is awake";
  },
  /** Every outfit there is, for the tailor's Wardrobe. */
  "/dress": () => {
    Object.keys(OUTFITS).forEach(grantOutfit);
    return "every outfit is yours";
  },
  /** A companion to choose, or yours back at once, with every diamond. */
  "/pet": () => {
    offerCompanion();
    const c = companion();
    if (c.backAt > 0) c.backAt = skyTime();
    while (c.sockets < SOCKETS_MAX) gainSocket();
    DIAMOND_KEYS.forEach(gainDiamond);
    showWindow("companion");
    return "companion and diamonds";
  },
};

/** Run it. Null when this is no command but something to say. */
export function testCommand(g: Game, text: string): string | null {
  const [word, arg = "", ...more] = text.trim().toLowerCase().split(/\s+/);
  return word.startsWith("/") ? COMMANDS[word]?.(g, arg, ...more) ?? null : null;
}
