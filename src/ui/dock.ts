/** The docked sidebar, laid out the way Tibia's is. */
import { panelCollapsed, togglePanelCollapsed } from "../systems/panelPrefs.ts";

/** CSS pixels per design unit inside the column. */
export const DOCK_UNIT_CSS = 1.25;

/** A container window's natural width: 4 columns of 32, 3 gaps of 4, 24 margin. */
export const DOCK_INNER = 4 * 32 + 3 * 4 + 24;
/** Breathing room either side of the contents. */
export const DOCK_PAD = 6;
/** Total column width in design units. */
export const DOCK_W = DOCK_INNER + 2 * DOCK_PAD;

/** Vitals are authored 190 wide; rescale them onto the column's ruler. */
import { VITALS_H } from "./hud.ts";

export const VITALS_FIT = DOCK_INNER / 190;

/** Height of a collapsed block: its header bar and nothing else. */
export const BLOCK_BAR = 12;
/** Gap between blocks, and between the buttons inside them. */
const GAP = 4;

/** Fixed-block heights, expanded, in design units. */
export const MINIMAP_H = 120;
export const GOLD_ROW_H = 14;
/** Mirrors VITALS_H from hud.ts. Imported rather than retyped: this file had
 *  its own copy of the number and the two drifted the first time the vitals
 *  panel grew a row. */
export const STATUS_H = GOLD_ROW_H + GAP + Math.round(VITALS_H * VITALS_FIT);
/* The row of panel buttons: square, and derived rather than picked: five buttons across the column's
 * hundred units leaves about seventeen each, and a 17x34 button is a stretched
 * slot with a small picture floating in the middle of it. */
export const BTN_ROW_H = Math.floor((DOCK_INNER - 4 * GAP) / 5);
export const SWAP_H = 20;
/** Three rows: panel buttons, then swap and chase, then mark, chat and edit. */
export const CONTROLS_H = BTN_ROW_H + GAP + SWAP_H + GAP + SWAP_H;

/** Narrower than this (CSS px) and the column costs more map than it saves, so there is no sidebar
 *  at all and every window floats as it did before. Phones therefore keep today's behaviour
 *  untouched. */
export const DOCK_MIN_SCREEN = 900;

/** Is the sidebar showing at this window size? */
export function dockEnabled(cssW: number): boolean {
  return cssW >= DOCK_MIN_SCREEN;
}

/** Device px per design unit inside the column. */
export function dockScale(hudScale: number, dpr: number): number {
  return Math.min(hudScale, DOCK_UNIT_CSS * Math.max(1, dpr));
}

/** The three fixed blocks, in Tibia's order. Containers stack under them. */
export type DockBlock = "minimap" | "status" | "controls";
export const DOCK_BLOCKS: readonly DockBlock[] = ["minimap", "status", "controls"];

/** Expanded height of a block, in design units. */
export function blockHeight(b: DockBlock): number {
  if (b === "minimap") return MINIMAP_H;
  if (b === "status") return STATUS_H;
  return CONTROLS_H;
}

/** Persisted per-block collapse, sharing the panel-preference store. */
export function blockCollapsed(b: DockBlock): boolean {
  return panelCollapsed(`dock:${b}`);
}
export function toggleBlock(b: DockBlock): void {
  togglePanelCollapsed(`dock:${b}`);
}

export interface BlockRect {
  /** Top of the block, header bar included. */
  y: number;
  /** Total height, bar included. */
  h: number;
  /** Top of the block's CONTENT, below the bar. */
  bodyY: number;
  /** Content height; zero when collapsed. */
  bodyH: number;
  collapsed: boolean;
}

export interface DockLayout {
  /** Column width in device px (0 when there is no sidebar). */
  w: number;
  /** Left edge of the column in device px. */
  x: number;
  /** Left edge of the column's contents. */
  innerX: number;
  /** Content width in device px. */
  innerW: number;
  /** Device px per design unit inside the column. */
  s: number;
  /** The fixed blocks, already positioned. */
  blocks: Record<DockBlock, BlockRect>;
  /** Top of the area container windows stack into. */
  stackTop: number;
  /** First y a stacked window may NOT occupy. */
  stackBottom: number;
}

const EMPTY_BLOCK: BlockRect = { y: 0, h: 0, bodyY: 0, bodyH: 0, collapsed: true };

/** No sidebar. The safe default for any caller that has not measured one. */
export const NO_DOCK: DockLayout = {
  w: 0, x: 0, innerX: 0, innerW: 0, s: 1,
  blocks: { minimap: EMPTY_BLOCK, status: EMPTY_BLOCK, controls: EMPTY_BLOCK },
  stackTop: 0, stackBottom: 0,
};

/** Measure the column. `s` is the DOCK's unit (see `dockScale`), not the HUD's. */
export function dockLayout(screenW: number, screenH: number, s: number, enabled: boolean): DockLayout {
  if (!enabled) return { ...NO_DOCK, x: screenW, innerX: screenW };

  const w = Math.round(DOCK_W * s);
  const x = screenW - w;
  const pad = Math.round(DOCK_PAD * s);
  const innerX = x + pad;
  const innerW = Math.round(DOCK_INNER * s);
  const bar = Math.round(BLOCK_BAR * s);
  const gap = Math.round(GAP * s);

  let y = pad;
  const blocks = {} as Record<DockBlock, BlockRect>;
  for (const b of DOCK_BLOCKS) {
    const collapsed = blockCollapsed(b);
    const bodyH = collapsed ? 0 : Math.round(blockHeight(b) * s);
    const h = bar + bodyH;
    blocks[b] = { y, h, bodyY: y + bar, bodyH, collapsed };
    y += h + gap;
  }

  return { w, x, innerX, innerW, s, blocks, stackTop: y, stackBottom: screenH - pad };
}

/** How far the container stack is scrolled, in device px. */
let scroll = 0;
/** Total height the stack wanted last frame, measured while drawing it. */
let stackWanted = 0;

/** How far past the bottom the stack runs. Zero when everything fits. */
export function dockOverflow(d: DockLayout): number {
  return Math.max(0, stackWanted - (d.stackBottom - d.stackTop));
}

export function dockScroll(): number {
  return scroll;
}

/** Move the stack, clamped to what there is. */
export function setDockScroll(d: DockLayout, v: number): void {
  scroll = Math.max(0, Math.min(dockOverflow(d), v));
}

export function scrollDock(d: DockLayout, dy: number): void {
  setDockScroll(d, scroll + dy);
}

/** Record how tall the stack came out, and re-clamp. */
export function reportDockStack(d: DockLayout, wanted: number): void {
  stackWanted = wanted;
  if (scroll > dockOverflow(d)) scroll = dockOverflow(d);
}

/** Is this point inside the column? Used to decide a drag's destination. */
export function overDock(d: DockLayout, sx: number, sy: number): boolean {
  return d.w > 0 && sx >= d.x && sy >= 0 && sy < d.stackBottom;
}

/** Which fixed block's header bar is at this point, if any. */
export function blockBarAt(d: DockLayout, sx: number, sy: number): DockBlock | null {
  if (d.w === 0 || sx < d.x) return null;
  const bar = Math.round(BLOCK_BAR * d.s);
  for (const b of DOCK_BLOCKS) {
    const r = d.blocks[b];
    if (sy >= r.y && sy < r.y + bar) return b;
  }
  return null;
}
