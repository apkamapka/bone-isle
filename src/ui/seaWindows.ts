/**
 * The sea map and the ship.
 *
 * The map is a sheet of parchment torn into pieces. The town's lies in the very
 * middle; every other one is glued on beside it, and wherever there is none the
 * edge is torn. Nothing in the window says how many there are.
 *
 * Pictures of pack 7: `map-parchment` (the whole sheet, the pieces are cut out
 * of it), `isle-town`, `isle-forest` and so on, `mark-ship`, `map-rose`. And of
 * pack 6: `ship-sails-1` to `ship-hull-3`. Until then they are drawn by code.
 */
import { HOME_PIECE, PIECE_KEYS, SEA, SHIP, SHIP_PARTS, type PieceKey, type ShipLevel } from "../content/sea.ts";
import { MAPS } from "../content/maps.ts";
import { aboard, homeChests } from "../game.ts";
import { standInIsle, standInPart, standInRose, standInShip } from "../gfx/standIns/sea.ts";
import { painted } from "../gfx/pixels.ts";
import { piece } from "../gfx/sheets.ts";
import { NO_WAY, atShipyard } from "../intents/sea.ts";
import { canAfford, costText } from "../systems/building.ts";
import {
  ACCESS, hasPiece, noWayTo, sea, shipLevel, sightOf, voyageDone, voyageSeconds, type Access, type Sight,
} from "../systems/sea.ts";
import { skills } from "../systems/skills.ts";
import { clockText } from "../util.ts";
import { sunkenBox } from "./chrome.ts";
import { hudFont, hudLines, hudText, wrapText, write, type HudCtx } from "./hud.ts";
import { letters } from "./font.ts";
import { anchor, goldPanel, hovering, skillBar, textButton, type PanelInput } from "./window.ts";

/* ---------------------------------------------------------------- *
 *  One piece of parchment
 * ---------------------------------------------------------------- */

const PAPER = "#d8c08c";
const INK = "#5a4326";

const dice = (n: number): number => {
  const s = Math.sin(n * 91.7 + 11.3) * 24634.6345;
  return s - Math.floor(s);
};

/** The edge of a piece, `u` px wide: straight where another is glued on, torn
 *  where there is nothing. `glued` says so for the top, right, bottom and left. */
function edge(x: CanvasRenderingContext2D, u: number, m: number, seed: number, glued: readonly boolean[]): void {
  const TEETH = 13;
  const corners = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;
  x.beginPath();
  corners.forEach(([cx, cy], side) => {
    const [nx, ny] = corners[(side + 1) % 4];
    const inward = [[0, 1], [-1, 0], [0, -1], [1, 0]][side];
    for (let i = 0; i < TEETH; i++) {
      const t = i / TEETH;
      const torn = i === 0
        ? (glued[side] || glued[(side + 3) % 4] ? 0 : 0.05)
        : glued[side] ? 0 : 0.012 + 0.055 * dice(seed + side * 31 + i);
      const px = m + u * (cx + (nx - cx) * t + inward[0] * torn);
      const py = m + u * (cy + (ny - cy) * t + inward[1] * torn);
      if (side === 0 && i === 0) x.moveTo(px, py);
      else x.lineTo(px, py);
    }
  });
  x.closePath();
}

const cut = new Map<string, HTMLCanvasElement>();
/** Room around a piece for its shadow, as a share of its size. */
const MARGIN = 0.06;

/** The island's shape in one colour, for what is only half known. */
function silhouette(pic: HTMLCanvasElement, color: string): HTMLCanvasElement {
  return painted(pic.width, pic.height, (x) => {
    x.drawImage(pic, 0, 0);
    x.globalCompositeOperation = "source-in";
    x.fillStyle = color;
    x.fillRect(0, 0, pic.width, pic.height);
  });
}

const islePicture = (k: PieceKey): HTMLCanvasElement => piece(`isle-${SEA[k].look}`) ?? standInIsle(SEA[k].look);

/** One piece with all that is drawn on it, `u` px wide. */
function sheetOf(k: PieceKey, u: number, sight: Sight, glued: readonly boolean[]): HTMLCanvasElement {
  const key = `${k}:${u}:${sight}:${glued.map(Number).join("")}`;
  const have = cut.get(key);
  if (have) return have;
  if (cut.size > 60) cut.clear();
  const [ax, ay] = SEA[k].at;
  const seed = ax * 17 + ay * 43;
  const m = Math.ceil(u * MARGIN);
  const c = painted(u + 2 * m, u + 2 * m, (x) => {
    x.save();
    x.translate(0, Math.max(1, u * 0.02));
    edge(x, u, m, seed, glued);
    x.fillStyle = "rgba(0,0,0,.45)";
    x.fill();
    x.restore();
    edge(x, u, m, seed, glued);
    x.fillStyle = PAPER;
    x.fill();
    x.save();
    x.clip();
    const sheet = piece("map-parchment");
    if (sheet) {
      // Every piece shows its own part of one big sheet.
      const sw = sheet.width / 5;
      x.drawImage(sheet, ((((ax + 2) % 5) + 5) % 5) * sw, ((((ay + 1) % 3) + 3) % 3) * (sheet.height / 3), sw, sheet.height / 3, m, m, u, u);
    } else {
      for (let i = 0; i < 34; i++) {
        const s = u * (0.02 + 0.08 * dice(seed + i * 3));
        x.fillStyle = i % 3 ? "rgba(120,86,40,.07)" : "rgba(255,244,210,.12)";
        x.fillRect(m + dice(seed + i) * u, m + dice(seed + i + 0.5) * u, s * 2, s);
      }
    }
    // the sea, as a few strokes of ink
    x.strokeStyle = "rgba(84,104,104,.5)";
    x.lineWidth = Math.max(1, u * 0.012);
    for (let i = 0; i < 9; i++) {
      const wx = m + u * (0.08 + 0.84 * dice(seed + i * 7 + 1));
      const wy = m + u * (0.08 + 0.84 * dice(seed + i * 7 + 2));
      x.beginPath();
      x.arc(wx, wy, u * 0.03, Math.PI, 0);
      x.arc(wx + u * 0.06, wy, u * 0.03, Math.PI, 0);
      x.stroke();
    }
    const pic = islePicture(k);
    const s = u * 0.62;
    x.imageSmoothingEnabled = false;
    const at = [m + (u - s) / 2, m + u * 0.13, s, s] as const;
    if (sight === "whole" && SEA[k].map) x.drawImage(pic, ...at);
    else if (sight === "named") { x.globalAlpha = 0.6; x.drawImage(silhouette(pic, INK), ...at); }
    if (sight !== "whole" || !SEA[k].map) {
      if (sight === "outline") {
        x.globalAlpha = 0.16;
        for (let i = 0; i < 5; i++) x.drawImage(silhouette(pic, INK), at[0] + (dice(i) - 0.5) * u * 0.08, at[1] + (dice(i + 9) - 0.5) * u * 0.08, s, s);
      }
      // fog over what nobody has seen
      for (let i = 0; i < (sight === "named" ? 7 : 16); i++) {
        const r = u * (0.12 + 0.16 * dice(seed + i * 5));
        const fx = m + dice(seed + i * 11) * u;
        const fy = m + dice(seed + i * 13) * u;
        const g = x.createRadialGradient(fx, fy, 0, fx, fy, r);
        g.addColorStop(0, "rgba(232,230,218,.75)");
        g.addColorStop(1, "rgba(232,230,218,0)");
        x.globalAlpha = 0.8;
        x.fillStyle = g;
        x.fillRect(fx - r, fy - r, 2 * r, 2 * r);
      }
    }
    x.globalAlpha = 1;
    x.restore();
    edge(x, u, m, seed, glued);
    x.strokeStyle = "rgba(74,52,24,.55)";
    x.lineWidth = Math.max(1, u * 0.012);
    x.stroke();
  });
  cut.set(key, c);
  return c;
}

/* ---------------------------------------------------------------- *
 *  The map
 * ---------------------------------------------------------------- */

/** The piece glued on last, and when: it slides into its place. */
let fresh: { k: PieceKey; at: number } | null = null;
const GLUE_S = 0.9;

/** Something new was just glued on: show it happening. */
export function markGlued(): void {
  const s = sea();
  const torn = PIECE_KEYS.filter((k) => s.scraps[k]);
  const k = s.pieces[s.pieces.length - 1];
  const last = torn.find((q) => sightOf(q) !== seenAs.get(q)) ?? k;
  fresh = { k: last, at: performance.now() / 1000 };
}
/** How each piece looked when the map was last drawn. */
const seenAs = new Map<PieceKey, Sight>();

/** Pieces there is anything to show of. */
const visible = (): PieceKey[] => PIECE_KEYS.filter((k) => sightOf(k) !== "none");

interface Spread { u: number; cx: number; cy: number }

/** How big the pieces are for all of them to fit, the town in the middle. */
function spread(x: number, y: number, w: number, h: number): Spread {
  const at = visible().map((k) => SEA[k].at);
  const rx = Math.max(...at.map(([ax]) => Math.abs(ax)));
  const ry = Math.max(...at.map(([, ay]) => Math.abs(ay)));
  const u = Math.floor(Math.min(w / (2 * rx + 1.25), h / (2 * ry + 1.25), h * 0.66));
  return { u, cx: x + w / 2, cy: y + h / 2 };
}

const middle = (s: Spread, k: PieceKey): readonly [number, number] => [s.cx + SEA[k].at[0] * s.u, s.cy + SEA[k].at[1] * s.u];

/** A dotted line on the parchment. */
function route(ctx: CanvasRenderingContext2D, from: readonly [number, number], to: readonly [number, number], S: number, color: string): void {
  const n = Math.max(2, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / (6 * S)));
  ctx.fillStyle = color;
  const d = Math.max(2, Math.round(1.6 * S));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    ctx.fillRect(Math.round(from[0] + (to[0] - from[0]) * t - d / 2), Math.round(from[1] + (to[1] - from[1]) * t - d / 2), d, d);
  }
}

function drawChart(p: PanelInput, x: number, y: number, w: number, h: number, pick: PieceKey): void {
  const { ctx, scale: S } = p.hud;
  sunkenBox(ctx, x, y, w, h, "#2b2118", "#0d0906", "#5a4718", S);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 2, y + 2, w - 4, h - 4);
  ctx.clip();
  // the chart table
  for (let i = 0; i * 14 * S < h; i++) {
    ctx.fillStyle = i % 2 ? "#33271b" : "#2f2419";
    ctx.fillRect(x, y + i * 14 * S, w, 14 * S);
  }
  const s = spread(x, y, w, h);
  const shown = visible();
  const has = (ax: number, ay: number): boolean => shown.some((k) => SEA[k].at[0] === ax && SEA[k].at[1] === ay);
  const now = performance.now() / 1000;
  if (fresh && now - fresh.at > GLUE_S) fresh = null;
  // The newest lies on top of the others until it is in its place.
  for (const k of [...shown].sort((a, b) => Number(a === fresh?.k) - Number(b === fresh?.k))) {
    const [ax, ay] = SEA[k].at;
    const sight = sightOf(k);
    const pic = sheetOf(k, s.u, sight, [has(ax, ay - 1), has(ax + 1, ay), has(ax, ay + 1), has(ax - 1, ay)]);
    const [mx, my] = middle(s, k);
    const late = fresh?.k === k ? 1 - Math.min(1, (now - fresh.at) / GLUE_S) : 0;
    ctx.save();
    ctx.translate(mx + ax * late * late * s.u * 0.8, my + ay * late * late * s.u * 0.8);
    ctx.rotate(late * late * 0.35);
    ctx.globalAlpha = 1 - late * 0.5;
    ctx.drawImage(pic, Math.round(-pic.width / 2), Math.round(-pic.height / 2));
    ctx.restore();
    seenAs.set(k, sight);
    const x0 = mx - s.u / 2;
    const y0 = my - s.u / 2;
    const name = sight === "outline" ? "?" : SEA[k].name || "?";
    if (s.u > 44 * S) hudInk(p.hud, name, mx, my + s.u * 0.34, Math.min(8 * S, s.u * 0.085), s.u * 0.86);
    if (k === pick || hovering(p, x0, y0, s.u, s.u)) {
      ctx.strokeStyle = k === pick ? "#a8432f" : "rgba(168,67,47,.45)";
      ctx.lineWidth = Math.max(2, 1.4 * S);
      ctx.strokeRect(x0 + s.u * 0.09, y0 + s.u * 0.09, s.u * 0.82, s.u * 0.82);
    }
    p.hotspots.push({ x: x0, y: y0, w: s.u, h: s.u, fn: () => { p.ui.chartPick = k; } });
  }
  drawShipMark(p, s, pick);
  const rose = piece("map-rose") ?? standInRose();
  const rs = Math.min(30 * S, h * 0.2);
  ctx.globalAlpha = 0.75;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(rose, Math.round(x + w - rs - 5 * S), Math.round(y + h - rs - 5 * S), Math.round(rs), Math.round(rs));
  ctx.globalAlpha = 1;
  ctx.restore();
}

/** Words written on the parchment. */
function hudInk(h: HudCtx, text: string, x: number, y: number, size: number, maxW: number): void {
  const { ctx } = h;
  let fits = size;
  ctx.font = hudFont(fits);
  while (fits > 6 && ctx.measureText(text).width > maxW) ctx.font = hudFont(fits *= 0.9);
  write(ctx, text, x, y, letters(fits), "#4a3318", "center");
}

/** Your ship where it lies or on its way, and the way to what is picked. */
function drawShipMark(p: PanelInput, s: Spread, pick: PieceKey): void {
  const { ctx, scale: S } = p.hud;
  const { voyage, moored } = sea();
  const from = middle(s, voyage?.from ?? moored);
  const to = voyage ? middle(s, voyage.to) : noWayTo(pick) === null ? middle(s, pick) : null;
  if (to) route(ctx, from, to, S, voyage ? "#a8432f" : "rgba(168,67,47,.6)");
  const t = voyage ? voyageDone() : 0;
  const dest = to ?? from;
  const bx = from[0] + (dest[0] - from[0]) * t + (voyage ? 0 : s.u * 0.27);
  const by = from[1] + (dest[1] - from[1]) * t + (voyage ? 0 : s.u * 0.2);
  const pic = piece("mark-ship") ?? standInShip(1);
  const size = Math.max(14 * S, s.u * 0.24);
  const bob = voyage ? Math.sin(performance.now() / 300) * S : 0;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(pic, Math.round(bx - size / 2), Math.round(by - size * 0.7 + bob), Math.round(size), Math.round(size));
}

/** What to say of an island, in a line or two. */
function facts(k: PieceKey): string[] {
  const d = SEA[k];
  const sight = sightOf(k);
  if (k === HOME_PIECE) return ["Shops, the smith and the crystal tower."];
  if (sight === "outline") return ["Something is out there. One scrap does not say what."];
  if (sight === "named") return ["Pieces of the way there are still missing."];
  if (!d.map) return ["Nothing but fog. Nobody knows the way yet."];
  const out = [d.levels ? `Levels ${d.levels[0]}-${d.levels[1]}` : ""];
  if (d.hull && d.hull > shipLevel("hull")) out.push(`rough seas, hull ${"I".repeat(d.hull)}`);
  if (MAPS[d.map].pvp) out.push("players may fight here");
  return [out.filter(Boolean).join(" · "), sea().landed.includes(k) ? "Discovered." : "You have not set foot there yet."];
}

export function drawMap(p: PanelInput): void {
  const { scale: S } = p.hud;
  const w = 310 * S;
  // On a phone lying on its side the words go beside the map, not under it.
  const beside = !!p.sheet && p.sheet.w > 1.3 * p.sheet.h;
  const h = beside ? (w * p.sheet!.h) / p.sheet!.w : 256 * S;
  const { x, y } = anchor(p, w, h);
  if (!goldPanel(p, x, y, w, h, "SEA MAP")) return;
  const s = sea();
  const { chartPick } = p.ui;
  const pick = chartPick && sightOf(chartPick) !== "none" ? chartPick : s.voyage?.to ?? s.moored;
  const top = y + 18 * S;
  if (beside) {
    const iw = 96 * S;
    drawChart(p, x + 8 * S, top, w - iw - 22 * S, h - 26 * S, pick);
    drawPicked(p, x + w - iw - 8 * S, top + 4 * S, iw, true, pick);
  } else {
    drawChart(p, x + 8 * S, top, w - 16 * S, h - 70 * S, pick);
    drawPicked(p, x + 12 * S, y + h - 46 * S, w - 24 * S, false, pick);
  }
}

/** What is picked and the button that goes there; at sea, how far it still is.
 *  `narrow`: one under another. */
function drawPicked(p: PanelInput, x: number, y: number, w: number, narrow: boolean, pick: PieceKey): void {
  const { hud } = p;
  const { scale: S } = hud;
  const { voyage } = sea();
  if (voyage) {
    const at = narrow ? y + 18 * S : y + 6 * S;
    hudText(hud, `${narrow ? "" : "Under way to "}${SEA[voyage.to].name}`, x, y + 6 * S, 9 * S, "#ffe9a8", "left", true, narrow ? w : w - 60 * S);
    hudText(hud, clockText(voyage.left), narrow ? x : x + w, at, 9 * S, "#9ad0ff", narrow ? "left" : "right", true);
    skillBar(p, x, at + 10 * S, w, 7 * S, voyageDone(), "#4fb6c8");
    return;
  }
  const btnW = narrow ? w : 92 * S;
  const room = narrow ? w : w - btnW - 8 * S;
  const name = sightOf(pick) === "outline" ? "An outline in the fog" : SEA[pick].name || "Fog";
  hudText(hud, name, x, y + 6 * S, 9 * S, "#ffe9a8", "left", true, room);
  const lines = facts(pick).flatMap((f) => (narrow ? wrapText(hud, f, 7 * S, w) : [f]));
  const below = hudLines(hud, lines, x, y + 18 * S, 7 * S, "rgba(220,214,190,.75)");

  const why = noWayTo(pick);
  const here = aboard(p.game);
  const bx = narrow ? x : x + w - btnW;
  const by = narrow ? below + 4 * S : y;
  textButton(p, bx, by, btnW, 18 * S, why === "here" ? "YOU ARE HERE" : `SET SAIL ${clockText(voyageSeconds())}`,
    () => p.act.setSail(pick), { off: why !== null || !here, color: "#9fe8a8" });
  const reason = why && why !== "here" && hasPiece(pick) ? NO_WAY[why] : !why && !here ? "Go aboard your ship first." : "";
  if (reason) hudLines(hud, wrapText(hud, reason, 6.5 * S, btnW).slice(0, 3), bx, by + 25 * S, 6.5 * S, "#e0a06a");
}

/* ---------------------------------------------------------------- *
 *  The ship
 * ---------------------------------------------------------------- */

const BOARDERS: Readonly<Record<Access, string>> = { nobody: "Nobody", party: "Party", friends: "Friends", all: "All" };

export function drawShip(p: PanelInput): void {
  const { hud, player, game } = p;
  const { ctx, scale: S } = hud;
  const w = 300 * S;
  const rowH = 44 * S;
  const h = 20 * S + SHIP_PARTS.length * rowH + 74 * S;
  const { x, y } = anchor(p, w, h);
  if (!goldPanel(p, x, y, w, h, "SHIP")) return;
  const s = sea();
  const docked = atShipyard(game);
  let ry = y + 18 * S;
  for (const part of SHIP_PARTS) {
    const def = SHIP[part];
    const level = shipLevel(part);
    const next = level < 3 ? (level + 1) as 2 | 3 : null;
    const cost = next && def.cost[next - 2];
    const ready = !!cost && docked && canAfford(player.bag, cost, homeChests(game));
    if (ready && hovering(p, x + 4 * S, ry, w - 8 * S, rowH - 2 * S)) {
      ctx.fillStyle = "rgba(202,162,58,.15)";
      ctx.fillRect(x + 4 * S, ry, w - 8 * S, rowH - 2 * S);
    }
    const pic = partPicture(part, level);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pic, Math.round(x + 10 * S), Math.round(ry + 6 * S), Math.round(28 * S), Math.round(28 * S));
    const tx = x + 48 * S;
    const room = w - 60 * S;
    hudText(hud, `${def.name} ${"I".repeat(level)}`, tx, ry + 8 * S, 9 * S, "#f3eedd", "left", true);
    hudText(hud, def.does[level - 1], x + w - 12 * S, ry + 8 * S, 7 * S, "#9ad0ff", "right", false, w * 0.5);
    if (next && cost) {
      hudText(hud, `${"I".repeat(next)}: ${def.does[next - 1]}`, tx, ry + 20 * S, 7.5 * S, "#e8dcc0", "left", false, room);
      hudText(hud, costText(cost), tx, ry + 31 * S, 7.5 * S, ready ? "#b9e07f" : docked ? "#d96a5a" : "#8a8070", "left", false, room);
    } else {
      hudText(hud, "There is no better one", tx, ry + 20 * S, 7.5 * S, "#9fe8a8");
    }
    if (ready) p.hotspots.push({ x: x + 4 * S, y: ry, w: w - 8 * S, h: rowH - 2 * S, fn: () => p.act.refit(part) });
    ry += rowH;
  }
  hudText(hud, "Who may come aboard (your cabin and chests stay yours)", x + 12 * S, ry + 5 * S, 7 * S, "rgba(220,214,190,.7)");
  const bw = (w - 20 * S) / ACCESS.length;
  ACCESS.forEach((a, i) => {
    textButton(p, x + 10 * S + i * bw, ry + 11 * S, bw - 3 * S, 14 * S, BOARDERS[a], () => p.act.letAboard(a), { on: s.access === a });
  });
  const where = s.voyage ? `Under way to ${SEA[s.voyage.to].name}` : `Lies at ${SEA[s.moored].name}`;
  hudText(hud, where, x + 12 * S, ry + 36 * S, 7.5 * S, "#ffe9a8", "left", true, w * 0.52);
  hudText(hud, `Sailing ${skills.sail.lv} · a voyage takes ${clockText(voyageSeconds())}`, x + w - 12 * S, ry + 36 * S, 7 * S, "rgba(154,208,255,.85)", "right", false, w * 0.46);
  hudText(hud, docked ? "Click a part to refit it. Metal comes from the smith." : "Refitting is done in the harbour.",
    x + w / 2, y + h - 10 * S, 7 * S, "rgba(220,214,190,.6)", "center", false, w - 16 * S);
}

const partPicture = (part: (typeof SHIP_PARTS)[number], level: ShipLevel): HTMLCanvasElement =>
  piece(`ship-${part}-${level}`) ?? standInPart(part);
