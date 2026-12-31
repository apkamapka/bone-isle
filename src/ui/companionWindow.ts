/**
 * The companion's window: choosing one when it is offered, and afterwards how
 * it is doing, what it is told to do and which diamonds are set in it.
 *
 * Pictures: `diamond-red` and so on from pack 9, drawn by code until then. The
 * sockets are the nodes of pack 4: `ui-node-locked`, `-buy` (open) and `-bought` (set).
 */
import {
  COMPANIONS, DIAMONDS, ORDERS, SOCKETS_MAX, type CompanionKind, type DiamondKey, type Order,
} from "../content/companions.ts";
import { LOOKS, type LookKey } from "../content/looks.ts";
import { TOWN } from "../content/maps.ts";
import { onHome } from "../game.ts";
import { drawActor } from "../gfx/actors.ts";
import { framesOf } from "../gfx/sheetLayout.ts";
import { piece } from "../gfx/sheets.ts";
import { backIn, companion, companionLook, companionMaxHp } from "../systems/companion.ts";
import { clockText } from "../util.ts";
import { slotCell } from "./chrome.ts";
import { hudText, wrapText } from "./hud.ts";
import { anchor, goldPanel, hovering, skillBar, textButton, type PanelInput } from "./window.ts";

const KINDS = Object.keys(COMPANIONS) as CompanionKind[];
const ORDER_KEYS = Object.keys(ORDERS) as Order[];

/** It stands there and breathes, its feet at the bottom of a square of `size`. */
function figure(p: PanelInput, look: LookKey, x: number, y: number, size: number): void {
  const { ctx } = p.hud;
  const k = size / 64;
  const frame = Math.floor((performance.now() / 1000) * 6) % framesOf(LOOKS[look], "idle");
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(x + size / 2, y + size - 16 * k);
  ctx.scale(k, k);
  drawActor(ctx, look, { anim: "idle", frame }, "down", 0, 0);
  ctx.restore();
}

/** A cut stone in its colour. */
function gem(p: PanelInput, k: DiamondKey, x: number, y: number, size: number): void {
  const { ctx } = p.hud;
  const pic = piece(`diamond-${k}`);
  if (pic) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pic, Math.round(x), Math.round(y), Math.round(size), Math.round(size));
    return;
  }
  const u = size / 12;
  const row = (at: number, half: number, color: string): void => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x + (6 - half) * u), Math.round(y + at * u), Math.round(half * 2 * u), Math.ceil(u));
  };
  const { color } = DIAMONDS[k];
  [3, 4, 5, 4.4, 3.4, 2.4, 1.4, 0.6].forEach((half, i) => row(2 + i, half, color));
  ctx.fillStyle = "rgba(255,255,255,.55)";
  ctx.fillRect(Math.round(x + 4 * u), Math.round(y + 3 * u), Math.ceil(2 * u), Math.ceil(u));
  ctx.fillRect(Math.round(x + 3 * u), Math.round(y + 4 * u), Math.ceil(u), Math.ceil(u));
}

export function drawCompanion(p: PanelInput): void {
  const c = companion();
  if (c.kind) drawMine(p, c.kind);
  else if (c.offered) drawChoice(p);
  else drawNone(p);
}

function drawNone(p: PanelInput): void {
  const { scale: S } = p.hud;
  const w = 230 * S;
  const h = 64 * S;
  const { x, y } = anchor(p, w, h);
  if (!goldPanel(p, x, y, w, h, "COMPANION")) return;
  hudText(p.hud, "Nobody walks beside you yet.", x + w / 2, y + 30 * S, 9 * S, "#f3eedd", "center", true);
  hudText(p.hud, "Somebody is waiting on the first island.", x + w / 2, y + 44 * S, 7.5 * S, "rgba(220,214,190,.7)", "center");
}

/** Three kinds in three colours. They differ in nothing else. */
function drawChoice(p: PanelInput): void {
  const { hud, ui } = p;
  const { ctx, scale: S } = hud;
  const cell = 58 * S;
  const w = 3 * cell + 40 * S;
  const h = 20 * S + 14 * S + 3 * (cell * 0.86) + 42 * S;
  const { x, y } = anchor(p, w, h);
  if (!goldPanel(p, x, y, w, h, "COMPANION")) return;
  const gx = x + 20 * S;
  let gy = y + 32 * S;
  KINDS.forEach((kind, i) => {
    hudText(hud, COMPANIONS[kind].name, gx + (i + 0.5) * cell, y + 25 * S, 9 * S, "#ffe9a8", "center", true);
  });
  const ch = cell * 0.86;
  for (let color = 0; color < 3; color++) {
    KINDS.forEach((kind, i) => {
      const bx = gx + i * cell + 2 * S;
      const on = ui.petPick.kind === kind && ui.petPick.color === color;
      const box = [bx, gy, cell - 4 * S, ch - 3 * S] as const;
      slotCell(ctx, ...box, S, { on, hover: hovering(p, ...box), accent: on ? "#9fe8a8" : undefined });
      ctx.save();
      ctx.beginPath();
      ctx.rect(...box);
      ctx.clip();
      figure(p, companionLook(kind, color), bx + (cell - 4 * S - 66 * S) / 2, gy + ch - 3 * S - 70 * S, 66 * S);
      ctx.restore();
      p.hotspots.push({ x: box[0], y: box[1], w: box[2], h: box[3], fn: () => { ui.petPick = { kind, color }; } });
    });
    gy += ch;
  }
  hudText(hud, "They can all do the same. The choice is for good.", x + w / 2, gy + 6 * S, 6.5 * S, "rgba(220,214,190,.7)", "center", false, w - 12 * S);
  const { kind, color } = ui.petPick;
  textButton(p, x + 30 * S, gy + 14 * S, w - 60 * S, 18 * S, `THIS ${COMPANIONS[kind].name.toUpperCase()} IS MINE`,
    () => p.act.pickCompanion(kind, color), { color: "#9fe8a8" });
}

function drawMine(p: PanelInput, kind: CompanionKind): void {
  const { hud, player, game } = p;
  const { ctx, scale: S } = hud;
  const c = companion();
  const aboard = onHome(game);
  const w = 270 * S;
  const gemH = 19 * S;
  const gems = Math.max(1, c.diamonds.length);
  const h = 20 * S + 74 * S + 40 * S + 16 * S + gems * gemH + 20 * S;
  const { x, y } = anchor(p, w, h);
  if (!goldPanel(p, x, y, w, h, COMPANIONS[kind].name.toUpperCase())) return;
  const max = companionMaxHp(player.level);
  const away = backIn();

  // its picture, its health, or how long until it is back
  slotCell(ctx, x + 10 * S, y + 20 * S, 66 * S, 66 * S, S);
  if (away) ctx.globalAlpha = 0.3;
  figure(p, companionLook(kind, c.color), x + 11 * S, y + 18 * S, 64 * S);
  ctx.globalAlpha = 1;
  const tx = x + 86 * S;
  const room = w - 98 * S;
  if (away) {
    hudText(hud, "It has fallen.", tx, y + 28 * S, 9 * S, "#ff8a7a", "left", true);
    hudText(hud, `Back in ${clockText(away)}, also while you are away`, tx, y + 41 * S, 7 * S, "#9ad0ff", "left", false, room);
  } else {
    hudText(hud, `${Math.ceil(c.hp)} / ${max}`, tx, y + 28 * S, 9 * S, "#f3eedd", "left", true);
    skillBar(p, tx, y + 36 * S, room, 7 * S, c.hp / max, "#5fc05a");
  }
  // the sockets, those still shut included
  for (let i = 0; i < SOCKETS_MAX; i++) {
    const shut = i >= c.sockets;
    const sx = tx + i * 34 * S;
    const art = piece(shut ? "ui-node-locked" : c.set[i] ? "ui-node-bought" : "ui-node-buy");
    if (art) { ctx.imageSmoothingEnabled = false; ctx.drawImage(art, Math.round(sx), Math.round(y + 54 * S), Math.round(28 * S), Math.round(28 * S)); }
    else slotCell(ctx, sx, y + 54 * S, 28 * S, 28 * S, S, { locked: shut, accent: c.set[i] ? DIAMONDS[c.set[i]].color : undefined });
    const set = c.set[i];
    if (set) {
      gem(p, set, sx + 3 * S, y + 57 * S, 22 * S);
      p.hotspots.push({ x: sx, y: y + 54 * S, w: 28 * S, h: 28 * S, fn: () => p.act.setGem(set) });
    } else if (shut && !art) hudText(hud, "shut", sx + 14 * S, y + 68 * S, 6 * S, "rgba(220,214,190,.35)", "center");
  }
  // another colour, in the harbour
  if (game.current.key === TOWN) {
    for (let i = 0; i < 3; i++) {
      textButton(p, x + w - 44 * S + i * 12 * S, y + 72 * S, 11 * S, 11 * S, `${i + 1}`, () => p.act.recolorCompanion(i), { on: c.color === i });
    }
    hudText(hud, "colour", x + w - 26 * S, y + 64 * S, 6.5 * S, "rgba(220,214,190,.6)", "center");
  }

  // what it is told to do
  const oy = y + 96 * S;
  const bw = (w - 20 * S) / ORDER_KEYS.length;
  ORDER_KEYS.forEach((o, i) => {
    textButton(p, x + 10 * S + i * bw, oy, bw - 3 * S, 16 * S, ORDERS[o].name, () => p.act.orderCompanion(o), { on: c.order === o });
  });
  hudText(hud, `It helps you alone: ${ORDERS[c.order].does}.`, x + w / 2, oy + 25 * S, 7 * S, "#b9e07f", "center", false, w - 16 * S);

  // the diamonds in the box
  let ry = oy + 38 * S;
  hudText(hud, "Diamonds", x + 12 * S, ry + 4 * S, 7.5 * S, "#ffe9a8", "left", true);
  hudText(hud, aboard ? `${c.set.length} of ${c.sockets} set` : "set on your ship", x + w - 12 * S, ry + 4 * S, 7 * S, "rgba(220,214,190,.7)", "right");
  ry += 14 * S;
  if (!c.diamonds.length) {
    hudText(hud, "None yet. Islands hold them.", x + w / 2, ry + 8 * S, 7.5 * S, "rgba(220,214,190,.55)", "center");
    return;
  }
  for (const k of c.diamonds) {
    const on = c.set.includes(k);
    const hot = aboard && hovering(p, x + 6 * S, ry, w - 12 * S, gemH - 2 * S);
    if (on || hot) {
      ctx.fillStyle = hot ? "rgba(202,162,58,.2)" : "rgba(202,162,58,.1)";
      ctx.fillRect(x + 6 * S, ry, w - 12 * S, gemH - 2 * S);
    }
    gem(p, k, x + 10 * S, ry + 1 * S, 15 * S);
    hudText(hud, DIAMONDS[k].name, x + 30 * S, ry + 6 * S, 7.5 * S, on ? "#ffe9a8" : "#f3eedd", "left", true, w * 0.5);
    hudText(hud, wrapText(hud, DIAMONDS[k].does, 6.5 * S, w - 90 * S)[0], x + 30 * S, ry + 13.5 * S, 6.5 * S, "rgba(220,214,190,.65)");
    hudText(hud, on ? "SET" : aboard ? "set it" : "", x + w - 12 * S, ry + 9 * S, 7 * S, on ? "#9fe8a8" : "#cfa86a", "right", on);
    if (aboard) p.hotspots.push({ x: x + 6 * S, y: ry, w: w - 12 * S, h: gemH - 2 * S, fn: () => p.act.setGem(k) });
    ry += gemH;
  }
}
