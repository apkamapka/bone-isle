/** Screen-space HUD: HP/EXP bars, cap, gold, minimap, action bar, overlays. */
import { isSafeTile, placeName } from "../world/collision.ts";
import {
  TILE, AEGIS_LOCK_S, AEGIS_RUNE_S, FURY_DEBT_S, FURY_LOCK_S, FURY_RUNE_S,
  HASTE_RUNE_S, MIRE_RUNE_S,
} from "../config.ts";
import { iconW, iconH, itemSprite } from "../gfx/icons.ts";
import { WAY_COLOR } from "../gfx/lifeBar.ts";
import { SEA } from "../content/sea.ts";
import { shipAboard, voyageDone } from "../systems/sea.ts";
import { clamp, clockText } from "../util.ts";
import { Tile, type Vec } from "../world/types.ts";
import { activeTasks, progressOf } from "../systems/tasks.ts";
import { placeHud, hudUserScale } from "../systems/hudLayout.ts";
import { MONSTER_DEFS, mobLabel } from "../entities/monsters.ts";
import { carryCap, carriedWeight } from "../entities/player.ts";
import { stance, stanceAtk, stanceDef, STANCE_LABEL, STANCE_COLOR } from "../systems/stance.ts";
import type { Player } from "../entities/player.ts";
import type { Game } from "../game.ts";
import { ring, raisedBox, sunkenBox, bevelPx, part, barBox, frameZoom, slotCell, centred, type BarKind } from "./chrome.ts";
import { letters, type Letters } from "./font.ts";
import { drawControlIcon, ICON_SRC, type ControlIcon } from "./icons.ts";
import { pieceInfo } from "../gfx/sheets.ts";

export interface HudCtx {
  ctx: CanvasRenderingContext2D;
  scale: number;
  /** Base scale for panel windows; smaller than `scale` on desktop so big
   *  panels (Forge, task board) don't swallow the screen. Panels additionally
   *  auto-shrink per window if they'd still spill off-screen. */
  panelScale?: number;
  screenW: number;
  screenH: number;
  touch?: boolean;
  /** True only on a REAL touch device (touchUI above is on everywhere). */
  touchInput?: boolean;
  /** The fixed chrome — vitals, purse, minimap, location — is being drawn by something else this
   *  frame (the phone's top strip). */
  fixedChrome?: boolean;
  /** First y (device px) that is world rather than chrome. */
  contentTop?: number;
  /** First y (device px) the row of shortcuts takes at the foot of the map. Windows open
   *  above it. */
  contentBottom?: number;
  /** Width (device px) of the docked desktop sidebar; 0/undefined = none.
   *  When set, the floating vitals/gold/TP/minimap are skipped (the sidebar
   *  draws its own) and centered overlays center on the visible area. */
  sidebarW?: number;
}

/* The HUD keeps its own teal palette — it is a different layer from the amber
 * windows and reading as one would be worse, not better. What it borrows is
 * the DEPTH: frames raised, bars and the minimap sunk into them. */
function panel(h: HudCtx, x: number, y: number, w: number, ph: number): void {
  const { ctx, scale: S } = h;
  if (part(ctx, "ui-popup", x, y, w, ph, frameZoom(S))) return;
  ring(ctx, x, y, w, ph, bevelPx(S), "#050807");
  const b = bevelPx(S);
  raisedBox(ctx, x + b, y + b, w - 2 * b, ph - 2 * b,
    "rgba(12,24,22,.82)", "#4e7268", "#08110f", S);
}

function bar(h: HudCtx, kind: BarKind, x: number, y: number, w: number, ph: number, frac: number, fg: string, bg: string): void {
  const { ctx, scale: S } = h;
  barBox(ctx, kind, x, y, w, ph, frac, () => {
    sunkenBox(ctx, x - S, y - S, w + 2 * S, ph + 2 * S, bg, "#05100e", "#40605a", S);
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, ph);
    ctx.fillStyle = fg;
    ctx.fillRect(x, y, Math.round(w * clamp(frac, 0, 1)), ph);
    ctx.fillStyle = "rgba(255,255,255,.18)";
    ctx.fillRect(x, y, Math.round(w * clamp(frac, 0, 1)), Math.ceil(ph / 3));
  });
}

/** The font `hudText` draws with — exported because MEASURING with a different one is a bug that
 *  looks like a layout bug. */
export function hudFont(size: number): string {
  return letters(size).font;
}

/** One line of writing, its capitals centred on `y`. */
export function hudText(
  h: HudCtx,
  str: string,
  x: number,
  y: number,
  size: number,
  color: string,
  align: CanvasTextAlign = "left",
  /** Written with weight. The letters have only one, so it is their shade that is heavier. */
  bold = false,
  /** Hard width budget in device px. Text longer than this is stepped down a size at a time and
   *  then, if it still will not fit, cut with an ellipsis. */
  maxW?: number,
): void {
  const { ctx, scale: S } = h;
  let shown = str;
  let px = size;
  ctx.font = hudFont(px);
  if (maxW !== undefined && maxW > 0) {
    const floor = Math.max(5 * S, size * 0.6);
    while (px > floor && ctx.measureText(shown).width > maxW) {
      px -= Math.max(1, size * 0.06);
      ctx.font = hudFont(px);
    }
    if (ctx.measureText(shown).width > maxW) {
      while (shown.length > 1 && ctx.measureText(shown + "\u2026").width > maxW) {
        shown = shown.slice(0, -1);
      }
      shown += "\u2026";
    }
  }
  write(ctx, shown, x, y, letters(px), color, align, bold ? "rgba(0,0,0,.85)" : "rgba(0,0,0,.55)");
}

/** Put letters on whole pixels: a pixel font between two of them is a blur. The font
 *  is set already. */
export function write(
  ctx: CanvasRenderingContext2D, str: string, x: number, y: number, l: Letters, color: string,
  align: CanvasTextAlign = "left", shade = "",
): void {
  const wide = align === "left" ? 0 : ctx.measureText(str).width;
  const left = Math.round(align === "center" ? x - wide / 2 : align === "right" ? x - wide : x);
  const base = Math.round(y + l.tall / 2);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  if (shade) {
    const off = Math.max(1, Math.round(l.dot));
    ctx.fillStyle = shade;
    ctx.fillText(str, left + off, base + off);
  }
  ctx.fillStyle = color;
  ctx.fillText(str, left, base);
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
}

/** Each kind of ground on the map in the corner. */
const GROUND_RGB: Readonly<Record<Tile, readonly [number, number, number]>> = {
  [Tile.Water]: [0x1c, 0x60, 0x60],
  [Tile.Grass]: [0x55, 0x7a, 0x34],
  [Tile.Sand]: [0xc8, 0xb4, 0x7a],
  [Tile.Wall]: [0x6b, 0x72, 0x75],
  [Tile.Cave]: [0x4a, 0x45, 0x44],
  [Tile.Dirt]: [0xa8, 0x86, 0x56],
  [Tile.Deck]: [0xa4, 0x75, 0x46],
  [Tile.Chasm]: [0x14, 0x12, 0x1a],
};

/** Underground everything that is not a room is rock, and the floor stands out. */
const UNDER_RGB: Partial<typeof GROUND_RGB> = {
  [Tile.Wall]: [0x1d, 0x19, 0x22],
  [Tile.Cave]: [0x7a, 0x70, 0x68],
  [Tile.Water]: [0x23, 0x52, 0x46],
};

/** A tree on it. */
const TREE_RGB = [0x33, 0x55, 0x24] as const;

/** The minimap's ground, one tiny canvas per map. */
const miniCache = new Map<string, HTMLCanvasElement>();
function minimapTerrain(w: Game["current"]): HTMLCanvasElement {
  const hit = miniCache.get(w.key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = w.w;
  c.height = w.h;
  const cx = c.getContext("2d")!;
  const img = cx.createImageData(w.w, w.h);
  const d = img.data;
  for (let ty = 0; ty < w.h; ty++) {
    for (let tx = 0; tx < w.w; tx++) {
      const i = (ty * w.w + tx) * 4;
      const [r, g, b] = (w.underground && UNDER_RGB[w.tile[ty][tx]]) || GROUND_RGB[w.tile[ty][tx]];
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
      d[i + 3] = 255;
    }
  }
  for (const t of w.trees) d.set(TREE_RGB, (t.ty * w.w + t.tx) * 4);
  cx.putImageData(img, 0, 0);
  miniCache.set(w.key, c);
  return c;
}

/** Fog of war, the same one-canvas-per-world cache as `minimapTerrain` above. */
const fogCache = new Map<string, HTMLCanvasElement>();
function fogCanvas(w: Game["current"]): HTMLCanvasElement {
  const hit = fogCache.get(w.key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = w.w;
  c.height = w.h;
  const cx = c.getContext("2d")!;
  cx.fillStyle = "#000";
  cx.fillRect(0, 0, w.w, w.h);
  for (let ty = 0; ty < w.h; ty++) {
    for (let tx = 0; tx < w.w; tx++) {
      if (w.explored[ty * w.w + tx]) cx.clearRect(tx, ty, 1, 1);
    }
  }
  fogCache.set(w.key, c);
  return c;
}

/** Minimap reveal radius, in tiles — roughly a screen's worth in every direction, the same rough
 *  "walk near it, see it forever" feel as Tibia's own minimap. */
export const EXPLORE_RADIUS = 8;

/** Mark every tile within `EXPLORE_RADIUS` of (tx,ty) as seen, for good. */
export function revealMinimap(w: Game["current"], tx: number, ty: number): void {
  const r = EXPLORE_RADIUS;
  const r2 = r * r;
  const y0 = Math.max(0, ty - r);
  const y1 = Math.min(w.h - 1, ty + r);
  const x0 = Math.max(0, tx - r);
  const x1 = Math.min(w.w - 1, tx + r);
  let cx: CanvasRenderingContext2D | null = null;
  for (let y = y0; y <= y1; y++) {
    const dy = y - ty;
    for (let x = x0; x <= x1; x++) {
      const dx = x - tx;
      if (dx * dx + dy * dy > r2) continue;
      const i = y * w.w + x;
      if (w.explored[i]) continue;
      w.explored[i] = 1;
      cx ??= fogCanvas(w).getContext("2d")!;
      cx.clearRect(x, y, 1, 1);
    }
  }
}

/** Of a bigger map the minimap shows this many tiles across, those around the
 *  player. */
const MINIMAP_TILES = 88;

/** Which part of the map, in tiles, a minimap of this shape shows. */
export function minimapPart(w: Game["current"], p: Vec, width: number, height: number): { x: number; y: number; w: number; h: number } {
  const across = MINIMAP_TILES;
  const down = Math.round((across * height) / width);
  if (w.w <= across && w.h <= down) return { x: 0, y: 0, w: w.w, h: w.h };
  // Whole tiles, or the picture would shimmer with every step.
  const from = (at: number, n: number, of: number): number =>
    n >= of ? Math.floor((of - n) / 2) : Math.round(clamp(at / TILE - n / 2, 0, of - n));
  return { x: from(p.x, across, w.w), y: from(p.y, down, w.h), w: across, h: down };
}

/** The minimap, filling the rect it is given. */
export function drawMinimapAt(
  h: HudCtx, game: Game, p: Player, x: number, y: number, size: number, mh = size,
): void {
  const { ctx, scale: S } = h;
  const w = game.current;
  const seen = minimapPart(w, p, size, mh);
  const sx = size / (seen.w * TILE);
  const sy = mh / (seen.h * TILE);
  /** A point of the map on the screen. */
  const at = (px: number, py: number): readonly [number, number] => [x + (px - seen.x * TILE) * sx, y + (py - seen.y * TILE) * sy];
  // its frame is the rim of a slot, two of the picture's pixels wide
  const rim = 2 * Math.max(1, Math.round(Math.min(size, mh) / 180));
  slotCell(ctx, x - rim, y - rim, size + 2 * rim, mh + 2 * rim, S);
  // terrain: one blit of the per-world cache (pixelated, like the game art)
  const wasSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(minimapTerrain(w), seen.x, seen.y, seen.w, seen.h, x, y, size, mh);
  // fog of war on top, same blit, same pixelation
  ctx.drawImage(fogCanvas(w), seen.x, seen.y, seen.w, seen.h, x, y, size, mh);
  ctx.imageSmoothingEnabled = wasSmooth;
  // portals — only once the ground under them has actually been walked;
  // otherwise the dot is a free spoiler; tap it and the character just walks
  // there, which defeats the entire point of a map that starts covered
  for (const pt of w.portals) {
    const ptx = Math.floor(pt.x / TILE);
    const pty = Math.floor(pt.y / TILE);
    if (!w.explored[pty * w.w + ptx]) continue;
    const [dx, dy] = at(pt.x, pt.y);
    const r = Math.max(2, Math.round(1.6 * S));
    if (dx < x + r || dy < y + r || dx > x + size - r - 1 || dy > y + mh - r - 1) continue;
    const [px, py] = [Math.round(dx), Math.round(dy)];
    ctx.fillStyle = "#0a1622";
    ctx.fillRect(px - r - 1, py - r - 1, 2 * r + 3, 2 * r + 3);
    ctx.fillStyle = WAY_COLOR;
    ctx.fillRect(px - r, py - r, 2 * r + 1, 2 * r + 1);
  }
  // player
  const [mx, my] = at(p.x, p.y);
  ctx.fillStyle = "#ffe9a8";
  ctx.fillRect(mx - 1.5, my - 1.5, 3, 3);
}

/** Reference vitals-panel size (design px) — multiply by a scale to place it. */
export const VITALS_W = 190;
/** Where it floats over the map it is this much smaller than the other writing. */
export const VITALS_FLOAT = 0.75;
/** 82 rather than 68: the last fourteen are the rune-effect strip. Reserved
 *  whether or not anything is running — a HUD panel that changes height as a
 *  buff expires shoves everything under it around mid-fight. */
export const VITALS_H = 82;

/** The HP / EXP / Cap / stance panel at an arbitrary top-left and scale. In the
 *  column it has no frame of its own. */
export function drawVitals(h: HudCtx, p: Player, px: number, py: number, S: number, framed = true): void {
  const hs = { ...h, scale: S };
  if (framed) panel(hs, px, py, VITALS_W * S, VITALS_H * S);
  const left = px + (framed ? 10 : 2) * S;
  const right = px + (VITALS_W - (framed ? 10 : 2)) * S;
  const barX = left + 36 * S;
  const barH = 11 * S;
  /** A line of the panel: what it is, how much of it there is, and the number on the bar. */
  const row = (y: number, name: string, kind: BarKind, frac: number, text: string, ink: string, fg: string, bg: string): void => {
    hudText(hs, name, left, y + barH / 2, 10 * S, ink, "left", true, 34 * S);
    bar(hs, kind, barX, y, right - barX, barH, frac, fg, bg);
    hudText(hs, text, (barX + right) / 2, y + barH / 2, 7 * S, "#fff3d6", "center", true, right - barX - 6 * S);
  };
  const cap = carryCap(p);
  const used = Math.round(carriedWeight(p));
  const full = used >= cap;
  const top = py + 5 * S;
  row(top, "HP", "life", p.hp / p.maxhp, `${Math.ceil(p.hp)} / ${p.maxhp}`, "#ffd9d4", "#e1483b", "#5d1a14");
  row(top + 14 * S, `Lv ${p.level}`, "exp", p.exp / p.expNext, `${Math.floor((100 * p.exp) / p.expNext)}%`, "#e6d4ff", "#b07fe8", "#3c2752");
  row(top + 28 * S, "Cap", full ? "life" : "load", used / cap, `${used} / ${cap}`, full ? "#ffb59a" : "#e8dcc0", full ? "#e06a4a" : "#caa15a", "#3a3222");
  // stance: the one combat setting you change mid-fight, so it lives where
  // your eye already is — next to the HP bar, not buried in a panel
  const st = stance();
  const y = top + 49 * S;
  const box = iconBox(12 * S);
  drawControlIcon(h.ctx, STANCE_ICON[st], Math.round(left), Math.round(y - box / 2), box, false);
  hudText(hs, STANCE_LABEL[st], left + box + 4 * S, y, 10 * S, STANCE_COLOR[st], "left", true);
  hudText(hs, `atk ×${stanceAtk().toFixed(2)}  def ×${stanceDef().toFixed(1)}`, right, y, 7 * S, "rgba(220,214,190,.75)", "right");
  drawEffectStrip(hs, p, left, top + 60 * S, right - left, S);
}

const STANCE_ICON = { offensive: "sword", balanced: "balance", defensive: "defence" } as const;

/** The side of a 16x16 picture in a box this high: whole multiples only. */
const iconBox = (h: number): number => ICON_SRC * Math.max(1, Math.floor((h * 1.2) / ICON_SRC));

/** What one chip needs to draw itself. `frac` fills the bar under it; 0 hides it. */
interface Effect {
  icon: ControlIcon;
  text: string;
  color: string;
  frac: number;
  dim: boolean;
}

function clock(s: number): string {
  if (s < 60) return `${Math.ceil(s)}s`;
  const m = Math.floor(s / 60);
  return s < 600 ? `${m}:${Math.floor(s % 60).toString().padStart(2, "0")}` : `${m}m`;
}

/** The rune-effect strip: what is running right now, and what is not ready yet. */
function drawEffectStrip(h: HudCtx, p: Player, x: number, y: number, w: number, S: number): void {
  const b = p.buffs;
  const live: Effect[] = [];
  const add = (icon: ControlIcon, left: number, frac: number, color: string, dim = false): void => {
    live.push({ icon, text: clock(left), color, frac, dim });
  };
  if (b.debt > 0) add("stateBurning", b.debt, b.debt / FURY_DEBT_S, "#ff8a2a");
  if (b.fury > 0) add("stateFury", b.fury, b.fury / FURY_RUNE_S, "#e01e5a");
  if (b.aegis > 0) add("stateProtected", b.aegis, b.aegis / AEGIS_RUNE_S, "#dfe6f2");
  if (b.haste > 0) add("stateHaste", b.haste, b.haste / HASTE_RUNE_S, "#ffd23a");
  if (b.haste <= 0 && b.slow > 0) add("stateSlowed", b.slow, b.slow / MIRE_RUNE_S, "#3a8fe0");
  // the two long locks, shown only once the thing itself has stopped
  if (b.aegis <= 0 && b.aegisLock > 0) add("stateProtected", b.aegisLock, 1 - b.aegisLock / AEGIS_LOCK_S, "#dfe6f2", true);
  if (b.fury <= 0 && b.debt <= 0 && b.furyLock > 0) add("stateFury", b.furyLock, 1 - b.furyLock / FURY_LOCK_S, "#e01e5a", true);

  const gap = 3 * S;
  const cw = Math.floor((w - gap * 3) / 4);
  const box = iconBox(12 * S);
  const { ctx } = h;
  live.slice(0, 4).forEach((e, i) => {
    const cx = Math.round(x + i * (cw + gap));
    const was = ctx.globalAlpha;
    ctx.globalAlpha = was * (e.dim ? 0.45 : 1);
    drawControlIcon(ctx, e.icon, cx, Math.round(y), box, false);
    hudText(h, e.text, cx + box + 2 * S, y + box / 2, 7 * S, e.dim ? "#dcd6be" : e.color, "left", !e.dim, cw - box - 2 * S);
    // what is left of it, so that a chip about to lapse is visibly nearly empty
    ctx.fillStyle = "rgba(0,0,0,.5)";
    ctx.fillRect(cx, Math.round(y + box + S), cw, Math.max(1, Math.round(1.5 * S)));
    ctx.fillStyle = e.color;
    ctx.fillRect(cx, Math.round(y + box + S), Math.round(cw * clamp(e.frac, 0, 1)), Math.max(1, Math.round(1.5 * S)));
    ctx.globalAlpha = was;
  });
}

/** Break `str` into lines that each fit `maxW`, at spaces where possible. */
export function wrapText(h: HudCtx, str: string, size: number, maxW: number): string[] {
  const { ctx } = h;
  ctx.font = hudFont(size);
  if (maxW <= 0 || ctx.measureText(str).width <= maxW) return [str];
  const lines: string[] = [];
  let line = "";
  for (const word of str.split(" ")) {
    const probe = line ? `${line} ${word}` : word;
    if (ctx.measureText(probe).width <= maxW) { line = probe; continue; }
    if (line) { lines.push(line); line = ""; }
    let rest = word;
    while (ctx.measureText(rest).width > maxW && rest.length > 1) {
      let cut = rest.length;
      while (cut > 1 && ctx.measureText(rest.slice(0, cut)).width > maxW) cut--;
      lines.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    line = rest;
  }
  if (line) lines.push(line);
  return lines;
}

/** Draw `lines` down the page, returning the y just past the last one. */
export function hudLines(
  h: HudCtx, lines: string[], x: number, y: number, size: number, color: string,
  align: CanvasTextAlign = "left", bold = false,
): number {
  let ly = y;
  for (const ln of lines) {
    hudText(h, ln, x, ly, size, color, align, bold);
    ly += size * 1.25;
  }
  return ly;
}

/** The gold + TP row in the desktop sidebar's STATUS block. */
export function drawGoldTP(h: HudCtx, p: Player, x: number, y: number, w: number, rowH: number, S: number): void {
  const { ctx } = h;
  const hs: HudCtx = { ...h, scale: S };
  const mid = y + rowH / 2 + S;
  /* The coin is as big as the row lets it be. */
  const coin = itemSprite("goldCoin");
  const sc = Math.min(1, (rowH - S) / coin.height);
  const cw = Math.round(coin.width * sc);
  const ch = Math.round(coin.height * sc);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(coin, Math.round(x + S), Math.round(mid - ch / 2), cw, ch);
  const right = x + w - 2 * S;
  const size = 10 * S;
  hudText(hs, `${p.taskPoints}`, right, mid, size, "#f3eedd", "right", true);
  ctx.font = hudFont(size);
  const tpX = right - ctx.measureText(`${p.taskPoints}`).width - 4 * S;
  hudText(hs, "TP", tpX, mid, size, "#9ad0ff", "right", true);
  // a width budget up to the TP label: however rich, the figure stops short of it
  const goldX = x + cw + 5 * S;
  hudText(hs, `${p.gold}`, goldX, mid, size, "#ffe9a8", "left", true, tpX - 24 * S - goldX);
}

/** Where the player is, and whether anything can hurt them there. */
export function whereText(game: Game): string {
  const { current: w, player: p } = game;
  return `${placeName(w, p.tx, p.ty)} \u00b7 ${isSafeTile(w, p.tx, p.ty) ? "safe" : "danger"}`;
}

/** The location line under the wordmark, top left: where it is and what it says. */
export function zoneLine(h: HudCtx, game: Game): { text: string; x: number; y: number; size: number } {
  const S = h.scale;
  const pad = 8 * S;
  return { text: whereText(game), x: pad + 2, y: pad + 18 * S, size: 8 * S };
}

export function drawHud(h: HudCtx, game: Game, p: Player): void {
  const { ctx, scale: S, screenW, screenH } = h;
  const pad = 8 * S;
  const sidebar = (h.sidebarW ?? 0) > 0 || !!h.fixedChrome;
  /** Horizontal center of the VISIBLE (non-sidebar) area for overlays. */
  const cx = (screenW - (h.sidebarW ?? 0)) / 2;
  ctx.textBaseline = "middle";

  // bottom-left: HP + EXP + Cap  (draggable on touch via the customizable HUD;
  // scaled by the user's HUD-scale preference; drawn by the sidebar on desktop)
  if (!sidebar) {
    const u = h.touch ? hudUserScale() : 1;
    const Sv = S * u * VITALS_FLOAT;
    const pw = VITALS_W * Sv;
    const ph = VITALS_H * Sv;
    let px = pad;
    let py = screenH - ph - pad;
    if (h.touch) { const pos = placeHud("vitals", pw, ph, screenW, screenH); px = pos.x; py = pos.y; }
    drawVitals(h, p, px, py, Sv);
  }

  // top-right: gold (box auto-sizes so big amounts always fit the frame);
  // in sidebar mode the sidebar draws its own compact gold + TP row
  if (!sidebar) {
    const cd = itemSprite("goldCoin");
    const cdw = iconW(cd, 2 * S);
    const cdh = iconH(cd, 2 * S);
    const goldStr = `${p.gold}`; // carried, as in the sidebar's row
    ctx.font = hudFont(9 * S);
    const goldW = ctx.measureText(goldStr).width;
    ctx.font = hudFont(8 * S);
    const labelW = ctx.measureText("gold").width;
    const iw = Math.max(150 * S, 9 * S + cdw + 6 * S + goldW + 8 * S + labelW + 10 * S);
    const ih = 22 * S;
    const ix = screenW - iw - pad;
    const iy = pad;
    panel(h, ix, iy, iw, ih);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cd, ix + 9 * S, iy + (ih - cdh) / 2, cdw, cdh);
    hudText(h, goldStr, ix + 9 * S + cdw + 6 * S, iy + ih / 2, 9 * S, "#f3eedd", "left", true);
    hudText(h, "gold", ix + iw - 8 * S, iy + ih / 2, 8 * S, "rgba(220,214,190,.6)", "right");

    // task points box, sitting just left of the gold box on the same row
    const tpStr = `${p.taskPoints}`;
    ctx.font = hudFont(9 * S);
    const tpNumW = ctx.measureText(tpStr).width;
    ctx.font = hudFont(8 * S);
    const tpLabW = ctx.measureText("TP").width;
    const tpw = 12 * S + tpLabW + 6 * S + tpNumW + 10 * S;
    const tpx = ix - tpw - 6 * S;
    panel(h, tpx, iy, tpw, ih);
    hudText(h, "TP", tpx + 10 * S, iy + ih / 2, 8 * S, "#9ad0ff", "left", true);
    hudText(h, tpStr, tpx + tpw - 8 * S, iy + ih / 2, 9 * S, "#f3eedd", "right", true);
  }

  // top-left: title + zone. The phone puts the zone in its own strip and has
  // no room for a wordmark laid over the world, so both are skipped there.
  if (!h.fixedChrome) {
  hudText(h, "XEBEKA", pad + 2, pad + 7 * S, 11 * S, "#cfe8d2", "left", true);
  const z = zoneLine(h, game);
  hudText(h, z.text, z.x, z.y, z.size, "rgba(207,232,210,.7)");
  }

  /* Board tracker: one line per errand in hand, up to three. */
  if (!h.fixedChrome) {
    let ty = pad + 29 * S;
    for (const task of activeTasks()) {
      const prog = progressOf(task);
      const done = prog >= task.goal.need;
      hudText(h, `${prog}/${task.goal.need} \u00b7 ${task.title}`, pad + 2, ty, 8 * S,
        done ? "#9fe8a8" : "rgba(154,208,255,.85)");
      ty += 11 * S;
    }
  }

  // Floating minimap top-right — the column hosts its own on desktop, as the
  // first of Tibia's fixed blocks.
  if (!sidebar) {
    // round, in the rim of a ship's compass, when a pack has brought it
    const zoom = Math.max(1, Math.round((74 * S) / 160));
    const mx = screenW - 80 * zoom - 6 * S;
    const my = 34 * S + 80 * zoom;
    if (pieceInfo("ui-minimap")) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(mx, my, 66 * zoom, 0, Math.PI * 2);
      ctx.clip();
      drawMinimapAt(h, game, p, mx - 66 * zoom, my - 66 * zoom, 132 * zoom);
      ctx.restore();
      centred(ctx, "ui-minimap", mx, my, zoom);
    } else drawMinimapAt(h, game, p, screenW - 78 * S, 40 * S, 70 * S);
  }

  // under way: where to, and how long it still takes
  const { voyage } = shipAboard();
  if (voyage && !p.dead) {
    // the unit is a desktop's: on a phone it makes letters nobody can read
    const T = S * (h.fixedChrome ? 1.7 : 1);
    const vy = (h.contentTop ?? 0) + 12 * T;
    const bw = 140 * T;
    hudText(h, `${SEA[voyage.to].name}  ${clockText(voyage.left)}`, cx, vy, 9 * T, "#d6f0f4", "center", true);
    bar(h, "skill", cx - bw / 2, vy + 8 * T, bw, 4 * T, voyageDone(shipAboard()), "#4fb6c8", "#0c2a30");
  }

  // whoever rules this place, for as long as they are after you
  const boss = game.current.monsters.find((m) => m.engaged && MONSTER_DEFS[m.kind].boss);
  if (boss && !p.dead && game.zoneFlash.t <= 0) {
    const T = S * (h.fixedChrome ? 1.7 : 1);
    const by = (h.contentTop ?? 0) + 11 * T;
    const bw = Math.min(230 * T, (screenW - (h.sidebarW ?? 0)) * 0.6);
    hudText(h, mobLabel(boss), cx, by, 11 * T, "#ffe9a8", "center", true);
    bar(h, "boss", cx - bw / 2, by + 8 * T, bw, 8 * T, boss.hp / boss.maxhp, "#b8322a", "#2a0c0c");
  }

  // zone flash (centered on the visible, non-sidebar area)
  if (game.zoneFlash.t > 0) {
    ctx.globalAlpha = clamp(game.zoneFlash.t, 0, 1);
    // on its ribbon, as wide as the map lets it be
    const zoom = h.fixedChrome ? Math.max(1, Math.floor((screenW * 0.85) / 320)) : frameZoom(S);
    const y = (h.contentTop ?? 0) + Math.max(12 * S, 6 * zoom) + 32 * zoom;
    const ribbon = centred(ctx, "ui-banner", cx, y, zoom);
    hudText(h, game.zoneFlash.text, cx, y + (ribbon ? 4 * zoom : 0), ribbon ? 15 * zoom : 16 * S, "#ffe9a8", "center", true, ribbon ? 232 * zoom : undefined);
    ctx.globalAlpha = 1;
  }

  // death overlay
  if (p.dead) {
    ctx.fillStyle = "rgba(20,10,10,.45)";
    ctx.fillRect(0, 0, screenW, screenH);
    hudText(h, "You died", cx, screenH / 2 - 8 * S, 22 * S, "#ff6a5e", "center", true);
    hudText(h, `waking up in town in ${Math.ceil(p.deadT)}...`, cx, screenH / 2 + 12 * S, 10 * S, "#f3eedd", "center");
  }
}
