/**
 * What every window is made of: its kinds, its frame with the title bar and the
 * buttons on it, where it goes on each kind of screen, its lists and scrollbars.
 * The windows themselves are in panels.ts, seaWindows.ts and companionWindow.ts.
 */
import { iconW, iconH } from "../gfx/icons.ts";
import type { CompanionKind, DiamondKey, Order } from "../content/companions.ts";
import type { PieceKey, ShipPart } from "../content/sea.ts";
import type { OutfitZone } from "../systems/outfit.ts";
import type { Access } from "../systems/sea.ts";
import { hudText, type HudCtx } from "./hud.ts";
import type { Player } from "../entities/player.ts";
import type { StructKey } from "../systems/building.ts";
import type { EqSlot, ItemKind, Recipe } from "../items.ts";
import type { Corpse, GroundItem, Npc, Structure } from "../world/types.ts";
import type { ContainerRef } from "../systems/containers.ts";
import type { Game } from "../game.ts";
import { stepPanelZoom, panelCollapsed, togglePanelCollapsed, panelRows } from "../systems/panelPrefs.ts";
import {
  CHROME, panelFrame, titleBar, tabBox, scrollTrack, scrollThumb, barBox, smallPicture, buttonBox,
  frameInset, frameZoom,
} from "./chrome.ts";
import { dockScroll, type DockLayout } from "./dock.ts";
import type { Rect } from "./mobile.ts";
import { drawResizeArrows, ICON_SRC } from "./icons.ts";

/** Window kinds that may take the phone's side strip. */
export const STRIP_KINDS: ReadonlySet<string> = new Set(["bag", "container"]);

/** Which open window holds the side strip: the earliest one OPENED, not the earliest in the array.
 */
export function stripCandidate(windows: readonly PanelWindow[]): PanelWindow | undefined {
  let best: PanelWindow | undefined;
  for (const w of windows) {
    if (!STRIP_KINDS.has(w.kind) || w.stripOut) continue;
    if (!best || (w.seq ?? 0) < (best.seq ?? 0)) best = w;
  }
  return best;
}

export type PanelKind =
  | "build" | "skills" | "equip" | "bag" | "quest" | "options"
  /** The sea map, the ship and the companion. */
  | "map" | "ship" | "companion"
  | "forge" | "tower" | "loot" | "shop" | "stash" | "tasks" | "wardrobe"
  /** The money changer's counter: the one place coins change denomination. */
  | "exchange"
  /** TEST ONLY — the whole catalog, one gold a stack. Opened by `/test`. */
  | "test"
  /** A container lying on the ground — the loot bag you left by the corpses. */
  | "floor"
  /** A pack opened from inside another container. UNLIKE every other kind, several of these may be
   *  open at once — each addressed by its own `ref`. */
  | "container";

/** Windows that show a container's slots. */
export const CONTAINER_PANELS: readonly PanelKind[] = ["bag", "stash", "loot", "floor", "container"];

/** Windows that may sit in the sidebar. */
export const DOCKABLE_PANELS: readonly PanelKind[] = ["equip", "bag", "loot", "floor", "container"];

/** Gap between two stacked windows, in design units. */
export const DOCK_GAP = 4;

/** Height of the grabbable strip along a container window's bottom edge. */
export const RESIZE_BAR = 6;

/** How many rows of this container to actually show. */
export function visibleRows(kind: PanelKind, totalRows: number): number {
  const want = panelRows(kind);
  if (want <= 0) return totalRows;
  return Math.max(1, Math.min(totalRows, want));
}

/** Width of a container window's scrollbar, in design units. */
export const SCROLLBAR_W = 9;

/** Rows for any container drawn on a phone sheet — a corpse, a pile on the ground, or the second
 *  pack. */
export function lootRows(
  p: PanelInput, slots: readonly unknown[], allRows: number, cell: number, gap: number,
): number {
  if (p.strip) return stripRows(p, allRows, cell, gap, 50 * p.hud.scale);
  if (p.sheet && panelRows(p.win.kind) <= 0) {
    const used = slots.reduce<number>((n, x) => n + (x ? 1 : 0), 0);
    return Math.max(1, Math.min(allRows, used > 4 ? 2 : 1));
  }
  return visibleRows(p.win.kind, allRows);
}

/** How many rows a container shows. */
export function stripRows(
  p: PanelInput, allRows: number, cell: number, gap: number, chrome: number,
): number {
  if (!p.strip) return visibleRows(p.win.kind, allRows);
  const room = Math.floor((p.strip.h - chrome + gap) / (cell + gap));
  return Math.max(1, Math.min(allRows, room));
}

/** The first visible row, clamped to what there is to show. */
export function scrollRow(win: PanelWindow, totalRows: number, shownRows: number): number {
  const max = Math.max(0, totalRows - shownRows);
  const at = Math.min(Math.max(0, Math.floor(win.scroll ?? 0)), max);
  if (at !== win.scroll) win.scroll = at;
  win.scrollMax = max;
  return at;
}

/** How many rows of a LIST panel fit on screen, and where the view starts. */
export function listView(
  p: PanelInput, total: number, rowH: number, chrome: number,
): { first: number; count: number } {
  const room = (p.hud.contentBottom ?? p.hud.screenH) * 0.88 - chrome;
  const count = Math.max(3, Math.min(total, Math.floor(room / rowH)));
  return { first: scrollRow(p.win, total, count), count };
}

/** The scrollbar down the right of a shortened container. */
export function scrollBar(
  p: PanelInput, x: number, y: number, h: number,
  totalRows: number, shownRows: number, at: number,
): void {
  const { ctx, scale: S } = p.hud;
  const w = SCROLLBAR_W * S;
  const btn = w;
  scrollTrack(ctx, x, y + btn, w, h - 2 * btn, S);

  const step = (dir: -1 | 1, by: number): void => {
    const hot = hovering(p, x, by, w, btn);
    const can = dir < 0 ? at > 0 : at < totalRows - shownRows;
    buttonBox(ctx, x, by, w, btn, S, { hover: hot && can, accent: can ? CHROME.gold : undefined });
    hudText(p.hud, dir < 0 ? "\u25B2" : "\u25BC", x + w / 2, by + btn / 2, 5.5 * S,
      can ? "#ffe9a8" : "rgba(255,233,168,.25)", "center", true);
    if (can) p.hotspots.push({ x, y: by, w, h: btn, fn: () => { p.win.scroll = at + dir; } });
  };
  step(-1, y);
  step(1, y + h - btn);

  // Thumb: as tall a fraction of the track as the window is of the container.
  const track = h - 2 * btn;
  const thumbH = Math.max(6 * S, (track * shownRows) / totalRows);
  const span = track - thumbH;
  const thumbY = y + btn + (totalRows > shownRows ? (span * at) / (totalRows - shownRows) : 0);
  scrollThumb(ctx, x + S, thumbY, w - 2 * S, thumbH, S);

  // Paging: the track above the thumb goes up a screenful, below goes down.
  const page = Math.max(1, shownRows);
  if (at > 0) {
    p.hotspots.push({ x, y: y + btn, w, h: thumbY - (y + btn), fn: () => { p.win.scroll = at - page; } });
  }
  if (at < totalRows - shownRows) {
    const below = y + h - btn;
    p.hotspots.push({ x, y: thumbY + thumbH, w, h: below - (thumbY + thumbH), fn: () => { p.win.scroll = at + page; } });
  }
}

/** Draw the resize grip and register the window's foot. */
export function resizeGrip(p: PanelInput, x: number, y: number, w: number, h: number): void {
  const { ctx, scale: S } = p.hud;
  /* No foot on a sheet, and this is not a nicety. */
  if (p.sheet) { p.win.resizeBar = null; return; }
  /* One rect for both the highlight and the hit test. A strip that lights up
   * somewhere you cannot actually grab is worse than no highlight at all. */
  // Down to the edge of the frame, and as wide as it is.
  const out = p.win.rect ?? { x, y, w, h };
  const top = y + h - RESIZE_BAR * 1.6 * S;
  const bar = { x: out.x, y: top, w: out.w, h: out.y + out.h - top };
  const hot = hovering(p, bar.x, bar.y, bar.w, bar.h);
  if (hot) {
    ctx.fillStyle = "rgba(202,162,58,.22)";
    ctx.fillRect(Math.round(bar.x), Math.round(bar.y), Math.round(bar.w), Math.round(bar.h));
  }
  drawResizeArrows(ctx, x + w / 2, top + (RESIZE_BAR * 1.6 * S) / 2, RESIZE_BAR * 1.6 * S,
    hot ? "#ffe9a8" : "rgba(255,233,168,.45)");
  p.win.resizeBar = bar;
}

/** A sheet may grow this much over its natural size and no further. */
export const SHEET_MAX_GROW = 2.2;

/** Is this window in the column right now? */
export function isDocked(win: PanelWindow, dock: DockLayout): boolean {
  return dock.w > 0 && win.docked !== false && DOCKABLE_PANELS.includes(win.kind);
}

/** The width a docked window must be. */
export function dockedW(p: PanelInput, natural: number): number {
  return isDocked(p.win, p.dock) ? p.dock.innerW : natural;
}

/** A window's title bar and the frame round it, for a window of this unit. The space
 *  for the title is a strip of `BAR` units at the top of every window; the rest of
 *  the frame reaches out around that. */
interface Trim {
  /** Height of the title bar, and the side of a button on it. */
  bar: number;
  button: number;
  /** How far the frame is outside of what the window measures itself: above it, to
   *  each side and below. */
  top: number;
  side: number;
  foot: number;
  /** In the column a window has no frame of its own, the column is its frame. */
  bare: boolean;
}

/** Height of the title strip, in design units. */
export const BAR = 14;

function trim(p: PanelInput): Trim {
  const S = p.hud.scale;
  const zoom = frameZoom(S);
  const button = ICON_SRC * Math.max(1, Math.round((13 * S) / ICON_SRC));
  const strip = Math.round(BAR * S);
  if (isDocked(p.win, p.dock) && !p.sheet) {
    const bar = Math.max(button, strip);
    return { bar, button, top: Math.max(0, bar - strip), side: 0, foot: 0, bare: true };
  }
  const bar = Math.max(16 * zoom, button + 2, strip - zoom);
  // On a phone a window is as wide as it may be already.
  const side = p.sheet || p.strip ? 0 : 3 * zoom;
  return { bar, button, top: Math.max(0, frameInset(S) + bar - strip), side, foot: 5 * zoom, bare: false };
}

/** Where this window's contents begin: its frame is put in its place, and they are inside it. */
export function anchor(p: PanelInput, w: number, h: number): { x: number; y: number } {
  const t = trim(p);
  const at = cornerOf(p, w + 2 * t.side, h + t.top + t.foot);
  return { x: at.x + t.side, y: at.y + t.top };
}

/** Where this window's top-left corner goes, frame and all. */
function cornerOf(p: PanelInput, w: number, h: number): { x: number; y: number } {
  const { screenW, screenH, scale: S } = p.hud;
  const d = p.dock;
  /* A phone has exactly one place a panel can go, so there is nothing to decide: the sheet band,
   * bottom-aligned. */
  /* The strip is docked, so it takes no offset at all. */
  if (p.strip) {
    const s = p.strip;
    const over = Math.max(0, h - s.h);
    const sc = Math.max(0, Math.min(over, p.win.sheetScroll ?? 0));
    p.win.sheetOver = over;
    p.win.sheetScroll = sc;
    p.win.sheetY = undefined;
    return { x: Math.round(s.x + s.w - w), y: Math.round(s.y - sc) };
  }
  if (p.sheet) {
    const s = p.sheet;
    const band = p.sheetBand ?? { top: s.y, bottom: s.y + s.h };
    /* Free in both axes, clamped to the screen. */
    const cx = Math.round(s.x + (s.w - w) / 2 + p.win.offset.x);
    const x = Math.round(Math.max(0, Math.min(Math.max(0, screenW - w), cx)));

    const over = Math.max(0, h - s.h);
    p.win.sheetOver = over;
    if (over > 0) {
      /* Taller than the band: the window sits still and the VIEWPORT moves over
       * it. Bottom-pinning a scrolling panel would mean its top drifted every
       * time a row appeared. */
      const sc = Math.max(0, Math.min(over, p.win.sheetScroll ?? 0));
      p.win.sheetScroll = sc;
      p.win.sheetY = undefined;
      return { x, y: Math.round(s.y - sc) };
    }
    p.win.sheetScroll = 0;
    const want = s.y + s.h - h + p.win.offset.y;
    /* falls through to the movable case below */
    const y = Math.round(Math.max(band.top, Math.min(Math.max(band.top, band.bottom - h), want)));
    /* Hold still through a pixel or two of self-inflicted movement. */
    const held = p.win.sheetY;
    const settled = held !== undefined && Math.abs(held - y) <= 2 ? held : y;
    p.win.sheetY = settled;
    return { x, y: settled };
  }
  if (isDocked(p.win, d)) {
    /* The column scrolls: a window that does not fit stays in it and is reached by scrolling. */
    let y = d.stackTop - dockScroll();
    for (const q of p.ui.windows) {
      if (q === p.win) break;
      if (q.rect && isDocked(q, d)) y += q.rect.h + DOCK_GAP * S;
    }
    return { x: d.innerX, y };
  }
  // Centre on the MAP, not the whole canvas: with a sidebar open, dead centre
  // of the canvas is off-centre to everything the player is looking at.
  const x = (screenW - d.w - w) / 2 + p.win.offset.x;
  const y = ((p.hud.contentBottom ?? screenH) - h) / 2 + p.win.offset.y;
  /* Its title bar never leaves the screen, or there would be nothing to pull it back
   * by. What is cut off the way is cut off the drag as well. */
  const bar = 2 * BAR * S;
  const at = {
    x: Math.max(bar - w, Math.min(screenW - d.w - bar, x)),
    y: Math.max(0, Math.min(screenH - bar, y)),
  };
  p.win.offset.x += at.x - x;
  p.win.offset.y += at.y - y;
  return at;
}

export interface Hotspot {
  x: number;
  y: number;
  w: number;
  h: number;
  /** (x, y) is the actual point pressed, in the same screen space as this rect — not just "this
   *  hotspot fired". */
  fn: (x: number, y: number) => void;
  /** The sidebar's scroll track. */
  dockTrack?: boolean;
  /** A control on the HUD EDIT toolbar. */
  editBar?: boolean;
}

/** A draggable inventory cell recorded during draw. */
export interface ItemSlot {
  x: number;
  y: number;
  w: number;
  h: number;
  index: number;
  kind: ItemKind;
  n: number;
  /** A cell inside some container. Mutually exclusive with `eqSlot`. */
  ref?: ContainerRef;
  /** A paperdoll cell: a worn gear slot, or "pack" for the worn backpack. */
  eqSlot?: EqSlot | "pack";
  /** Findable by the context menu's Look lookup, but never a drag source or
   *  drop target — for cells like Ammo that have no single ref/eqSlot to hand
   *  a drag off to (the stack is chosen by cycling, not by dragging one in). */
  lookOnly?: boolean;
}

/** One open, draggable window. Multiple can be open at once (z-order = array order). */
export interface PanelWindow {
  kind: PanelKind;
  /** Container windows: the container this window shows, as an ABSOLUTE address. */
  ref?: ContainerRef;
  /** User drag offset from the panel's default anchor. */
  offset: { x: number; y: number };
  /** Panel body rect this frame (screen px); set during draw. */
  rect: { x: number; y: number; w: number; h: number } | null;
  /** Draggable title-bar hitbox this frame (screen px); set during draw. */
  titleBar: { x: number; y: number; w: number; h: number } | null;
  /** Auto-fit factor (≤1) applied to this window so it never spills off-screen. */
  fit?: number;
  /** Torn out of the phone's side strip by dragging it, and living as an ordinary sheet from now
   *  on. */
  stripOut?: boolean;
  /** Creation order, so "the first pack you opened" survives z-order raising. */
  seq?: number;
  /** Last settled top edge as a sheet, in screen px. */
  sheetY?: number;
  /** How far the sheet VIEWPORT is scrolled, in screen px. */
  sheetScroll?: number;
  /** How far this window overflows its sheet, in screen px; 0 when it fits. */
  sheetOver?: number;
  /** How far this window can be scrolled, in rows. Zero means it cannot. */
  scrollMax?: number;
  /** First visible row when the window is too short to show them all. */
  scroll?: number;
  /** The strip along the bottom edge you can grab to resize the window. */
  resizeBar?: { x: number; y: number; w: number; h: number } | null;
  /** Sitting in the right-hand column rather than floating over the map. */
  docked?: boolean;
}

export interface UiState {
  /** Open windows, back-to-front. The last one is drawn on top and grabs input first. */
  windows: PanelWindow[];
  placing: StructKey | null;
  /** What stands on deck already and is being carried somewhere else; `placing` is
   *  its kind. Null while something new is put down. */
  moving: Structure | null;
  selSlot: EqSlot | null;
  loot: Corpse | null;
  npc: Npc | null;
  /** The Storage Chest whose window is open (chests are independent now). */
  stash: Structure | null;
  /** The container on the ground whose window is open, if any. */
  floor: GroundItem | null;
  shopTab: "buy" | "sell";
  /** Which tab of the task board is showing: the errands or the shelf. */
  taskTab: "tasks" | "shop";
  /** Which tab of the Forge window is showing. */
  forgeTab: "craft" | "smelt" | "gems";
  /** Which page of the TEST window's grid is showing. */
  testPage: number;
  /** Which elemental lane the Alchemy Tower window is showing. */
  towerTab: string;
  /** The island picked on the sea map; the one the ship lies at until then. */
  chartPick: PieceKey | null;
  /** The companion picked but not yet taken. */
  petPick: { kind: CompanionKind; color: number };
  /** The structure whose upgrade is being offered in the build window. */
  upgrading: Structure | null;
  dragging: boolean;
  /** Look/inspect mode: taps describe items instead of using them. */
  lookMode: boolean;
  /** Item currently shown in the inspect popup, if any. */
  inspect: ItemKind | null;
  /** Quantity chooser for moving/dropping part of a stack. */
  split: {
    kind: ItemKind; index: number; ref: ContainerRef; max: number; n: number; canStore: boolean;
    /** A throw already aimed by the drag. */
    at?: { x: number; y: number };
    /** A destination already chosen by the drag — the drop that is waiting on
     *  an amount. Tibia asks the same question for the same gesture. */
    to?: { ref: ContainerRef; index: number | null };
  } | null;
}

export interface PanelActions {
  /** Pick a square for something new, or for `s`, which stands on deck already. */
  startPlacing: (key: StructKey, s?: Structure) => void;
  useItem: (kind: ItemKind, slotIndex: number, ref: ContainerRef) => void;
  equipItem: (kind: ItemKind, slotIndex: number) => void;
  unequip: (slot: EqSlot) => void;
  craft: (r: Recipe) => void;
  smelt: (kind: ItemKind) => void;
  testGrant: (kind: ItemKind) => void;
  makeGem: () => void;
  upgrade: (s: Structure) => void;
  research: (id: string) => void;
  buyOffer: (id: string) => void;
  buyCrystal: (id: string) => void;
  takeLoot: (c: Corpse, index: number) => void;
  /** Empty a world container into the bag. Null means "whatever this window shows". */
  takeAllLoot: (c: Corpse | null) => void;
  buy: (kind: ItemKind) => void;
  sell: (kind: ItemKind) => void;
  acceptTask: (id: string) => void;
  abandonTask: (id: string) => void;
  handInTask: (id: string) => void;
  /** Buy one thing with Task Points. */
  buyShelf: (id: string) => void;
  /** Put on another owned outfit at the Wardrobe. */
  wearOutfit: (id: string) => void;
  moveStack: (ref: ContainerRef, index: number) => void;
  /** Walk into the pack in `index` of `ref`. */
  openNested: (ref: ContainerRef, index: number, win: PanelWindow) => void;
  /** Back up to the container holding this one. */
  navUp: (ref: ContainerRef, win: PanelWindow) => void;
  /** Take the worn backpack off — it has to go somewhere, so this drops it. */
  removePack: () => void;
  setOutfitColor: (zone: OutfitZone, idx: number) => void;
  resetOutfitColors: () => void;
  look: (kind: ItemKind) => void;
  toggleLook: () => void;
  openBag: () => void;
  cycleAmmo: () => void;
  splitConfirm: (mode: "store" | "take" | "drop" | "throw" | "move") => void;
  /** Mint `n` platinum out of `n` hundred gold, or break `n` platinum back
   *  into gold. The money changer is the only caller: coins have no
   *  denomination verb of their own anywhere else in the game. */
  exchangeCoins: (to: "goldCoin" | "platinumCoin", n: number) => void;
  setSail: (to: PieceKey) => void;
  refit: (part: ShipPart) => void;
  letAboard: (who: Access) => void;
  pickCompanion: (kind: CompanionKind, color: number) => void;
  recolorCompanion: (color: number) => void;
  orderCompanion: (o: Order) => void;
  setGem: (k: DiamondKey) => void;
  close: (kind: PanelKind) => void;
}

export interface PanelInput {
  hud: HudCtx;
  ui: UiState;
  game: Game;
  player: Player;
  mouse: { sx: number; sy: number };
  act: PanelActions;
  hotspots: Hotspot[];
  /** Draggable inventory cells recorded this frame (for mouse drag-and-drop). */
  itemSlots: ItemSlot[];
  /** The window currently being drawn (position, drag offset, hitboxes). */
  win: PanelWindow;
  /** Geometry of the docked sidebar; zero-width when there is no sidebar. */
  dock: DockLayout;
  /** On a portrait phone, the band a panel is allowed to occupy: full width, pinned against the
   *  thumb deck. Absent everywhere else. */
  sheet?: Rect | null;
  /** How far up and down a sheet may be dragged; the world band's edges. */
  sheetBand?: { top: number; bottom: number } | null;
  /** Set on the ONE container docked to the phone's side strip. */
  strip?: Rect | null;
}

/** A small square title-bar button; returns nothing, pushes its hotspot. */
export function titleBtn(
  p: PanelInput, bx: number, by: number, bs: number,
  art: string, glyph: string, fill: string, border: string, fg: string, fn: () => void,
): void {
  const { ctx, scale: S } = p.hud;
  p.hotspots.push({ x: bx - 1.5 * S, y: by - 2 * S, w: bs + 3 * S, h: bs + 4 * S, fn });
  if (smallPicture(ctx, art, bx, by, bs)) {
    if (hovering(p, bx, by, bs, bs)) {
      ctx.fillStyle = "rgba(255,233,168,.22)";
      ctx.fillRect(Math.round(bx), Math.round(by), Math.round(bs), Math.round(bs));
    }
    return;
  }
  // `border` still selects the accent so the close button stays visibly red,
  // but the box itself is a raised plate now, not an outline.
  buttonBox(ctx, bx, by, bs, bs, S, {
    face: fill,
    hover: hovering(p, bx, by, bs, bs),
    accent: border === "#6e571f" ? undefined : border,
  });
  if (art === "ui-close") {
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = Math.max(1, 1.4 * S);
    ctx.beginPath();
    ctx.moveTo(bx + 3.5 * S, by + 3.5 * S);
    ctx.lineTo(bx + bs - 3.5 * S, by + bs - 3.5 * S);
    ctx.moveTo(bx + bs - 3.5 * S, by + 3.5 * S);
    ctx.lineTo(bx + 3.5 * S, by + bs - 3.5 * S);
    ctx.stroke();
    return;
  }
  hudText(p.hud, glyph, bx + bs / 2, by + bs / 2, 9 * S, fg, "center");
}

/** Panel chrome: frame, title bar and the [−][+][▾][X] buttons on it. Returns TRUE when the body
 *  should be drawn; FALSE when the window is rolled up to its title bar (Tibia-style), in which case
 *  only the bar was drawn. */
export function goldPanel(p: PanelInput, x: number, y: number, w: number, h: number, title: string): boolean {
  const { ctx, scale: S } = p.hud;
  const kind = p.win.kind;
  const collapsed = panelCollapsed(kind);
  const t = trim(p);
  const zoom = frameZoom(S);
  const rim = t.bare ? 0 : frameInset(S);
  const out = { x: x - t.side, y: y - t.top, w: w + 2 * t.side, h: h + t.top + t.foot };
  if (collapsed) out.h = t.bar + 2 * rim; // rolled up: just the bar and the frame round it
  if (!t.bare) panelFrame(ctx, out.x, out.y, out.w, out.h, S);
  const bar = { x: out.x + rim, y: out.y + rim, w: out.w - 2 * rim, h: t.bar };
  titleBar(ctx, bar.x, bar.y, bar.w, bar.h, S);
  p.win.rect = out;
  // title-bar buttons, right to left: [X] [▾/▸] and, when expanded, [+] [−]
  const bs = t.button;
  const gap = 2 * zoom;
  const by = Math.round(bar.y + (bar.h - bs) / 2);
  let bx = Math.round(bar.x + bar.w - bs - (t.bare ? 2 : 5) * zoom);
  titleBtn(p, bx, by, bs, "ui-close", "", "rgba(160,40,30,.9)", "#ffcabf", "#fff", () => p.act.close(kind));
  /* In the strip only the close box fits, or means anything. */
  if (!p.strip) {
    // collapse / expand toggle
    bx -= bs + gap;
    titleBtn(p, bx, by, bs, collapsed ? "ui-unfold" : "ui-fold", collapsed ? "▸" : "▾", "rgba(40,32,20,.9)", "#6e571f", "#cfa86a",
      () => togglePanelCollapsed(kind));
    if (!collapsed && !isDocked(p.win, p.dock)) {
      // zoom + / −  (per-window, persisted). Hidden while docked: the column has
      // ONE width, so a button that promises to change this window's is lying.
      bx -= bs + gap;
      titleBtn(p, bx, by, bs, "ui-bigger", "+", "rgba(40,32,20,.9)", "#6e571f", "#cfa86a", () => stepPanelZoom(kind, 1));
      bx -= bs + gap;
      titleBtn(p, bx, by, bs, "ui-smaller", "−", "rgba(40,32,20,.9)", "#6e571f", "#cfa86a", () => stepPanelZoom(kind, -1));
    }
  }
  const tx = bar.x + (t.bare ? 6 : 8) * zoom;
  hudText(p.hud, title, tx, bar.y + bar.h / 2 - 2 * zoom, 9 * S, CHROME.goldText, "left", true, bx - gap - tx);
  // draggable region is the title bar minus the button cluster
  p.win.titleBar = { x: out.x, y: out.y, w: Math.max(20 * S, bx - out.x - 4 * S), h: rim + bar.h };
  return !collapsed;
}

export function hovering(p: PanelInput, x: number, y: number, w: number, h: number): boolean {
  return p.mouse.sx >= x && p.mouse.sx < x + w && p.mouse.sy >= y && p.mouse.sy < y + h;
}

/** A button with words on it. `off`: it is there to be read, not pressed. */
export function textButton(
  p: PanelInput, x: number, y: number, w: number, h: number, label: string, fn: () => void,
  opts: { on?: boolean; off?: boolean; color?: string } = {},
): void {
  const { ctx, scale: S } = p.hud;
  const color = opts.off ? "#6d6659" : opts.color ?? (opts.on ? "#ffe9a8" : "#e8dcc0");
  buttonBox(ctx, x, y, w, h, S, {
    on: opts.on, off: opts.off, hover: !opts.off && hovering(p, x, y, w, h), accent: opts.on ? color : undefined,
  });
  hudText(p.hud, label, x + w / 2, y + h / 2 + (opts.on ? frameZoom(S) : 0), 7.5 * S, color, "center", true, w - 6 * S);
  if (!opts.off) p.hotspots.push({ x, y, w, h, fn });
}

/** Draw a sprite as a UI icon in the box it asks for: as near that size as whole pixels
 *  come, in the middle of it. One that has to shrink is as small as the box says. */
export function icon(p: PanelInput, spr: HTMLCanvasElement, x: number, y: number, sc: number): void {
  const w = iconW(spr, sc);
  const h = iconH(spr, sc);
  const zoom = w / spr.width;
  const whole = zoom < 0.9 ? zoom : Math.max(1, Math.round(zoom));
  const dw = Math.round(spr.width * whole);
  const dh = Math.round(spr.height * whole);
  p.hud.ctx.imageSmoothingEnabled = false;
  p.hud.ctx.drawImage(spr, Math.round(x + (w - dw) / 2), Math.round(y + (h - dh) / 2), dw, dh);
}

export function skillBar(p: PanelInput, x: number, y: number, w: number, h: number, frac: number, fg: string): void {
  const { ctx } = p.hud;
  barBox(ctx, "skill", x, y, w, h, frac, () => {
    ctx.fillStyle = "#000";
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = "#241c12";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fg;
    ctx.fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, frac))), h);
  });
}

/* ---------------- Forge (craft · smelt · gems) ---------------- */

/** A row of tabs across the top of a panel. Returns the tab body's top Y. */
export function tabRow(
  p: PanelInput, x: number, y: number, w: number,
  tabs: readonly { id: string; label: string; on: boolean }[],
  active: string, pick: (id: string) => void,
): number {
  const { ctx, scale: S } = p.hud;
  const tw = (w - 8 * S) / tabs.length;
  const th = 15 * S;
  tabs.forEach((t, i) => {
    const tx = x + 4 * S + i * tw;
    const sel = t.id === active;
    tabBox(ctx, tx, y, tw - 2 * S, th, S, { on: sel, locked: !t.on });
    hudText(p.hud, t.label, tx + (tw - 2 * S) / 2, y + th / 2, 8 * S,
      !t.on ? "#8a8672" : sel ? "#ffe9a8" : "#d8d2b4", "center", sel, tw - 10 * S);
    if (t.on) p.hotspots.push({ x: tx, y, w: tw - 2 * S, h: th, fn: () => pick(t.id) });
  });
  return y + th + 4 * S;
}
