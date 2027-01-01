/**
 * The client: the canvas, the player's hands and every window. The world is
 * drawn by gfx/worldView.ts, the rules run in tick/ and intents/.
 */
import "./style.css";
import { VIEW_W, VIEW_H, TILE, MIN_VIEW_W, MIN_VIEW_H, NPC_TALK_HOLD_S, worldZoom } from "./config.ts";
import { blockedAt, unstick } from "./world/collision.ts";
import { carryCap, carriedWeight } from "./entities/player.ts";
import { toTile } from "./world/grid.ts";
import { nearestHit, footprintHit } from "./world/pick.ts";
import { dashed, itemSprite, iconW, iconH } from "./gfx/icons.ts";
import { loadSheets, piece, pieceInfo } from "./gfx/sheets.ts";
import { pictureOf } from "./gfx/ground.ts";
import { hitBox } from "./gfx/actors.ts";
import { drawWorld, WAY_NEAR, wayGoes, type Marks } from "./gfx/worldView.ts";
import { MONSTER_DEFS } from "./content/monsters.ts";
import { TALKS, type TalkKey } from "./content/talks.ts";
import { BARRIERS } from "./content/barriers.ts";
import { COMPANIONS, type CompanionKind, type DiamondKey, type Order } from "./content/companions.ts";
import type { PieceKey, ShipPart } from "./content/sea.ts";
import type { LookKey } from "./content/looks.ts";
import { HOME } from "./content/maps.ts";
import { logoutBlocked, LOGOUT_REFUSED } from "./systems/battle.ts";
import { clamp, dist } from "./util.ts";
import { refreshDerived } from "./entities/player.ts";
import type { Target } from "./entities/player.ts";
import { mobName, mobLabel } from "./entities/monsters.ts";
import { STRUCTS, structCenter, canMoveTo, canPlaceAt, footprint, isMovable, solidRows } from "./systems/building.ts";
import { setActiveBonus } from "./systems/derived.ts";
import { type OutfitZone } from "./systems/outfit.ts";
import { crystalCooldownLeft, isAimedCrystal } from "./systems/crystals.ts";
import { cooldownFrac } from "./systems/cooldowns.ts";
import {
  actionSlots, setSlot, BINDABLE_CRYSTALS,
  actionSlotCount, addActionSlots, removeActionSlots,
  ACTION_SLOTS_MIN, ACTION_SLOTS_MAX, ACTION_SLOT_STEP,
} from "./systems/actions.ts";
import {
  hudLocked, toggleHudLock, placeHud, moveHudGroup, saveHudLayout, resetHudLayout, loadHudLayout,
  hudUserScale, stepHudUserScale, hudMenuOpen, toggleHudMenu, applyHudPreset, snapHudGroup,
  type HudGroup,
} from "./systems/hudLayout.ts";
import { ELEMENT_LABEL } from "./systems/elements.ts";
import { isAttuned } from "./systems/tower.ts";
import { loadPanelPrefs, panelZoom, setPanelRows } from "./systems/panelPrefs.ts";
import { cycleStance, STANCE_LABEL, STANCE_COLOR } from "./systems/stance.ts";
import { chasing, toggleChase } from "./systems/playerState.ts";
import { pvpArmed, togglePvpArmed, skull } from "./systems/pvp.ts";
import { sinceLightning, skyOver } from "./systems/sky.ts";
import { companion } from "./systems/companion.ts";
import { hasPiece, leadsTo, placeOf, type Access } from "./systems/sea.ts";
import { markGlued } from "./ui/seaWindows.ts";
import { corpseById, groundById, structureById } from "./world/entities.ts";
import { NPC_DEFS, hasRole } from "./entities/npcs.ts";
import { ITEMS, amount, bagCount, isContainer, compactBag } from "./items.ts";
import { updateFx } from "./fx.ts";
import { PLAYER_ID } from "./systems/fxEvents.ts";
import {
  SELF, activeChannel, formatLine, lineAlpha, logServer,
  markAllRead, overlayLines, say, tickChat, unread,
} from "./systems/chat.ts";
import { chatInput, initChatInput } from "./ui/chatInput.ts";
import { groundEntries, playerEntries, type ContextMenu, type MenuEntry } from "./ui/contextMenu.ts";
import { updateSpellFx } from "./gfx/spellFx.ts";
import { tickAuraFx } from "./gfx/auraFx.ts";
import { installFxClient, setWindowOpener } from "./fxClient.ts";
import { unlockAudio, beep, setAmbient, ambientFor, hearSky } from "./audio.ts";
import { initInput, moveAxis, spellKeyLabel } from "./input.ts";
import { initTouch, drawJoystick, isTouchDevice } from "./ui/touch.ts";
import { aboard, createGame, travelTo, homeChests, homeWorld, onHome, type Game } from "./game.ts";
import { saveGame, loadGame } from "./save.ts";
import { push as pushSave, sendOnLeave, checkIn, startAutosave } from "./net/cloudSave.ts";
import { VITALS_FLOAT, VITALS_H, VITALS_W, drawHud, drawVitals, drawGoldTP, drawMinimapAt, hudText, hudFont, write, zoneLine, whereText, minimapPart, revealMinimap, type HudCtx } from "./ui/hud.ts";
import {
  buttonBox, centred, slotCell, popupFrame, titleBar, scrollThumb, barBox, sunkenBox, smallPicture, cooldownShade, part, frameZoom,
  CHROME, type BarKind,
} from "./ui/chrome.ts";
import { letters, loadFonts } from "./ui/font.ts";
import { deckEnabled, mobileLayout, noDeck, overDeck, zoneEnd, TOUCH_MIN_CSS, mapFocusFrac, mapFocusFracX, sheetSlots, sheetBand, stripRect, stripHandle, stripClaim, DECK_TABS, MAX_SHEETS, type MobileLayout } from "./ui/mobile.ts";
import { drawControlIcon, ICON_SRC, type ControlIcon } from "./ui/icons.ts";
import {
  dockEnabled, dockLayout, dockScale, overDock, toggleBlock, NO_DOCK,
  dockOverflow, dockScroll, setDockScroll, scrollDock,
  VITALS_FIT, GOLD_ROW_H, BTN_COLS, BTN_ROWS, BTN_ROW_H, SWAP_H, BLOCK_BAR,
  type DockLayout, type DockBlock,
} from "./ui/dock.ts";
import { drawPanels, drawTooltip, setLogoutHandler } from "./ui/panels.ts";
import {
  isDocked, visibleRows, stripCandidate, STRIP_KINDS, DOCKABLE_PANELS,
  type UiState, type Hotspot, type ItemSlot, type PanelActions, type PanelKind, type PanelWindow,
} from "./ui/window.ts";
import {
  openDialogue, closeDialogue, dialogueOpen, dialogueTap, advanceDialogue, tickDialogue, drawDialogue,
} from "./ui/dialogue.ts";
import type { Vec, World, Corpse, GroundItem, Npc, NpcKey, Portal, Structure } from "./world/types.ts";
import type { EqSlot, ItemKind, Recipe } from "./items.ts";
import { slotsOf, baseOf, rootOf, sameRef, isInside } from "./systems/containers.ts";
import { tell, withinReach, structInReach, atWorkshop, nearNpc } from "./intents/actor.ts";
import {
  refCtxOf, refSlots, refUsable, askToOpen, moveItems, takeAllFrom, closeIfEmpty, takeOne,
  dropFromContainer, liftFloorStack, wearPackFrom, wearPackFromFloor, movePackTo, dropWornPack, unequipInto,
} from "./intents/containers.ts";
import { throwGroundItem, pickupGround, dropFromEq } from "./intents/ground.ts";
import { useItem, equipItem, unequip, cycleAmmo, changeCoins, swapWeapon } from "./intents/use.ts";
import { buy, sell, testGrant } from "./intents/trade.ts";
import { craft, smelt, makeGem, upgrade, build, rebuild } from "./intents/craft.ts";
import { buyOffer, research, buyCrystal } from "./intents/tower.ts";
import { castCrystal, recall } from "./intents/cast.ts";
import { takeTask, dropTask, turnInTask, buyFromShelf, changeOutfit, dyeOutfit, resetDyes } from "./intents/npcs.ts";
import { openTreasure, treasureOpened } from "./intents/treasure.ts";
import { haul, letAboard, refit, setSail, takeOffered } from "./intents/sea.ts";
import { orderIt, pickCompanion, recolor, setGem } from "./intents/companion.ts";
import { useBarrier } from "./intents/barriers.ts";
import { setTarget, targetNearest } from "./intents/target.ts";
import { onSaveNow } from "./systems/persist.ts";
import { tickGame } from "./tick/tick.ts";
import { testCommand } from "./testCommands.ts";
import type { TickControls } from "./tick/controls.ts";
import { targetBarrier, targetCorpse, targetGround, targetNpc, targetStruct, attackMode } from "./tick/targets.ts";
import { barrierAt } from "./world/barriers.ts";
import type { ContainerRef, RefWorld } from "./systems/containers.ts";
import type { StructKey } from "./systems/building.ts";

/* The rules report what should be seen and heard as events; this turns them
 * into sounds, numbers and animations. Before anything else, so none is lost. */
installFxClient();
const painted = Promise.all([loadSheets(), loadFonts()]);

const screen = document.createElement("canvas");
screen.style.imageRendering = "pixelated";
document.body.appendChild(screen);
const sctx = screen.getContext("2d", { alpha: false })!;

const view = document.createElement("canvas");
const vctx = view.getContext("2d")!;

/** Responsive sizing. The world renders to `view` at an internal resolution derived from the window
 *  aspect ratio (so phones in portrait get a tall, full-screen view instead of a letterboxed
 *  480x320 strip). */
let VW = VIEW_W;
let VH = VIEW_H;
let vScale = 2;
let scale = 2;
let touchUI = false;
/** Width of the docked sidebar in device px; 0 when there is no sidebar. */
let sidebarW = 0;
/** The column as last measured, for pointer handlers that run between frames. */
let lastDock: DockLayout = NO_DOCK;
/** Device px per design unit INSIDE the column (see dock.ts). */
let dockUnit = 1;
/** The portrait-phone layout. */
let deck: MobileLayout = noDeck();
/** Is the phone's panel drop-down showing? */
let deckMenu = false;

/** Is the side strip slid away? */
let stripAway = false;

/** The side strip's geometry this frame, or null when nothing is docked to it. */
function activeStrip(): { x: number; y: number; w: number; h: number } | null {
  if (!deck.on) return null;
  return stripCandidate(ui.windows) ? stripRect(deck, stripAway ? 1 : 0) : null;
}

/** Width the strip and its tab are claiming from the map this frame. */
function stripWidth(): number {
  const s = activeStrip();
  return s ? stripClaim(deck, s, screen.width) : 0;
}

/** Stamped onto every window as it opens. */
let winSeq = 0;

/** Notch and gesture-bar insets, in CSS px. */
let safeProbe: HTMLElement | null = null;
function safeInsets(): { top: number; bottom: number } {
  if (typeof document === "undefined" || !document.body) return { top: 0, bottom: 0 };
  if (!safeProbe) {
    safeProbe = document.createElement("div");
    safeProbe.id = "safe-probe";
    document.body.appendChild(safeProbe);
  }
  const cs = getComputedStyle(safeProbe);
  return { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 };
}


const DESIGN_W = 480; // reference width the HUD is authored against
const DESIGN_H = 320; // reference height — on wide desktops this caps HUD/panel size so tall panels fit

function resize(): void {
  const cw = Math.max(1, innerWidth);
  const ch = Math.max(1, innerHeight);
  const dpr = Math.min(devicePixelRatio || 1, 2);

  // Mobile (touch or narrow) keeps the tall, chunky, immersive framing.
  // Desktop zooms out so tiles aren't giant and much more of the island is
  // visible (a classic top-down feel) — HUD sizing is unaffected.
  const mobile = isTouchDevice() || Math.min(cw, ch) < 620;

  screen.width = Math.round(cw * dpr);
  screen.height = Math.round(ch * dpr);
  screen.style.width = cw + "px";
  screen.style.height = ch + "px";
  sctx.imageSmoothingEnabled = false;

  // HUD design unit. On a wide desktop the height is the tight constraint (tall
  // panels must fit), so we take the smaller of the width/height ratios. On a
  // portrait phone width still wins, so mobile sizing is unchanged.
  scale = Math.min(screen.width / DESIGN_W, screen.height / DESIGN_H);

  /* The sidebar takes its width out of the map instead of covering it, and has
   * a unit of its own in CSS pixels: it does not grow with the display. */
  dockUnit = dockScale(scale, dpr);
  sidebarW = dockEnabled(cw) && !mobile
    ? dockLayout(screen.width, screen.height, dockUnit, true).w
    : 0;

  /* The phone's two bands are measured here, from the same numbers the
   * renderer uses, for the same reason the column is: one measurement, no
   * chance of the plate and the hit areas disagreeing by a rounding. */
  if (deckEnabled(cw, ch, isTouchDevice())) {
    const safe = safeInsets();
    deck = mobileLayout(screen.width, screen.height, dpr, safe.top * dpr, safe.bottom * dpr,
      actionSlotCount());
  } else {
    deck = noDeck(screen.height);
  }

  const f = worldZoom(cw, ch, mobile);
  VW = Math.max(MIN_VIEW_W, Math.ceil(((screen.width - sidebarW) / dpr) / f));
  VH = Math.max(MIN_VIEW_H, Math.ceil(ch / f));
  view.width = VW;
  view.height = VH;

  // World pixels map onto the VISIBLE strip, not the whole canvas, so every
  // screen->world conversion in the file keeps working untouched.
  vScale = (screen.width - sidebarW) / VW;
  // The customizable HUD (on-screen buttons, draggable groups, EDIT HUD, rebind
  // picker, quick-swap) is available everywhere — it works with mouse on desktop
  // just as with touch on mobile. Only the world zoom above differs by device.
  touchUI = true;
}
addEventListener("resize", resize);
addEventListener("orientationchange", () => setTimeout(resize, 100));
resize();

loadHudLayout(); // restore any customized mobile HUD positions + lock state
loadPanelPrefs(); // restore per-window zoom + collapse preferences

const game: Game = loadGame() ?? createGame();
// "save now" from a request (a chest opened, an errand taken) is the browser's save
onSaveNow(saveGame);
// keep passive structure bonuses (Garden HP) in sync from the start
setActiveBonus({ maxhp: 0 });
refreshDerived(game.player);
// merge any stacks that older saves left fragmented (stack limits grew)
compactBag(game.player.bag);
for (const inv of homeChests(game)) compactBag(inv);
const P = game.player;
unstick(game.current, P); // a map redrawn since the last save may have put a wall here
const cam = { x: 0, y: 0 };
/**
 * Building by touch: the first tap parks the green or red ghost on a square, a
 * second one on the same square builds. A mouse shows it by hovering.
 */
let placeGhost: { tx: number; ty: number } | null = null;
let moveMarker: { x: number; y: number; t: number } | null = null;
/** A corpse clicked mid-fight: we walk over WITHOUT dropping the attack
 *  target, and the loot window pops the moment it's in use range. */
let pendingLoot: Corpse | null = null;
let saveTimer = 0;
let last = performance.now();

const ui: UiState = { windows: [], placing: null, moving: null, selSlot: null, loot: null, npc: null, stash: null, floor: null, shopTab: "buy", taskTab: "tasks",
  forgeTab: "craft",
  testPage: 0,
  towerTab: "fire",
  chartPick: null,
  petPick: { kind: "dog", color: 0 },
  upgrading: null, dragging: false, lookMode: false, inspect: null, split: null };

/* Something new is waiting in a window: a piece of the map, a companion. */
setWindowOpener((which) => {
  if (which === "map") markGlued();
  openWindow(which);
});

const mouse = { sx: 0, sy: 0 };
let hotspots: Hotspot[] = [];
let itemSlots: ItemSlot[] = [];
// mouse drag-and-drop of inventory items
let suppressClick = false;
/** A drag in flight. Exactly one of `ref` / `eqSlot` / `floor` says where it came from: a cell in
 *  some container, the paperdoll, or a loose stack lying on the map. */
let itemDrag: {
  index: number; kind: ItemKind; n: number; sx: number; sy: number; active: boolean; touch?: boolean;
  ref?: ContainerRef;
  eqSlot?: EqSlot | "pack";
  floor?: GroundItem;
} | null = null;
/** Pending mobile throw (chosen in the quantity popup): next world tap aims it. */
let throwPending: { kind: ItemKind; n: number } | null = null;
/** An armed Burst. Selecting the crystal does not cast it — it puts the game in targeting mode and
 *  the NEXT world click says where the fireball lands, which is how Tibia has always thrown a great
 *  fireball. */
let aimPending: ItemKind | null = null;

/** Begin a (not yet active) drag of a loose ground item under (sx,sy).
 *  Shared by mouse pointerdown and the touch drag hooks. A plain tap/click
 *  (release without movement) still resolves as walk-over-and-pick-up. */
function probeGroundDrag(sx: number, sy: number, isTouch: boolean): boolean {
  if (P.dead || ui.lookMode || ui.split || ui.inspect) return false;
  /* An open menu is modal over the world. */
  if (ctxMenu) return false;
  if (pointInOpenPanel(sx, sy) || ui.placing || hudEditing()) return false;
  const wx = sx / vScale + cam.x;
  const wy = sy / vScale + cam.y;
  const world = cw();
  /* BACKWARDS, so the stack you can SEE is the stack you grab. */
  for (let i = world.ground.length - 1; i >= 0; i--) {
    const gi = world.ground[i];
    if (Math.abs(wx - gi.x) < 18 && wy > gi.y - 28 && wy < gi.y + 8) {
      itemDrag = { index: -1, kind: gi.kind, n: gi.n, sx, sy, active: false, floor: gi, touch: isTouch };
      return true;
    }
  }
  return false;
}

/** Begin a (not yet active) item drag if (sx,sy) lands on an inventory slot.
 *  Shared by mouse pointerdown and the touch drag hooks. */
function probeSlotDrag(sx: number, sy: number, isTouch: boolean): boolean {
  if (ui.lookMode || ui.split || ui.inspect) return false;
  if (ctxMenu) return false; // modal — see the note in probeGroundDrag
  for (let i = itemSlots.length - 1; i >= 0; i--) {
    const it = itemSlots[i];
    if (sx >= it.x && sx < it.x + it.w && sy >= it.y && sy < it.y + it.h) {
      // empty cells are registered so things can be dropped INTO them; there
      // is nothing in one to pick up
      if (it.n <= 0 || it.lookOnly) return false;
      itemDrag = { index: it.index, kind: it.kind, n: it.n, sx, sy, active: false, touch: isTouch, ref: it.ref, eqSlot: it.eqSlot };
      return true;
    }
  }
  return false;
}

// HUD customization: the rebind picker and dragging its parts
let assignSlot: number | null = null;
let hudDrag: { id: HudGroup; dx: number; dy: number; moved: boolean; gw: number; gh: number } | null = null;
let hudGrips: { id: HudGroup; x: number; y: number; w: number; h: number; gx: number; gy: number; gw: number; gh: number }[] = [];
/** Is the HUD unlocked, its parts to be dragged and its slots re-bound? */
function hudEditing(): boolean {
  return !hudLocked();
}

const cw = (): World => game.current;
/** What a container address needs in order to resolve. */
const refCtx = (): RefWorld => refCtxOf(game);
/** Say something to the player: a float over their head and a line in the Server Log. It is `tell`
 *  (intents/actor.ts) — the one voice the requests answer in — so a refusal from a click and one
 *  from a rule read alike. */
const flash = (t: string, c?: string): void => { tell(game, t, c); };

/* ---------------- window management (multiple panels open at once) ---------------- */

function findWindow(kind: PanelKind): PanelWindow | undefined {
  return ui.windows.find((w) => w.kind === kind);
}
function hasWindow(kind: PanelKind): boolean {
  return ui.windows.some((w) => w.kind === kind);
}

/** A tidy starting offset per panel so a fresh window doesn't bury the others. */
function defaultOffset(kind: PanelKind): { x: number; y: number } {
  const S = scale;
  switch (kind) {
    case "equip": return { x: 0, y: 0 };
    case "skills": return { x: 0, y: 0 };
    case "bag": return { x: -120 * S, y: 30 * S };
    case "quest": return { x: -30 * S, y: -40 * S };
    case "forge": return { x: 70 * S, y: 10 * S };
    case "tower": return { x: 60 * S, y: -10 * S };
    case "build": return { x: -50 * S, y: -20 * S };
    case "stash": return { x: 40 * S, y: 20 * S };
    case "tasks": return { x: 20 * S, y: -20 * S };
    case "wardrobe": return { x: 0, y: 10 * S };
    case "exchange": return { x: 10 * S, y: 0 };
    case "test": return { x: 0, y: -10 * S };
    case "loot": return { x: 60 * S, y: 40 * S };
    default: return { x: 0, y: 0 };
  }
}

function bringToFront(kind: PanelKind): void {
  const i = ui.windows.findIndex((w) => w.kind === kind);
  if (i >= 0 && i < ui.windows.length - 1) {
    const [w] = ui.windows.splice(i, 1);
    ui.windows.push(w);
  }
}

/** Raise one specific window object (container windows are not unique). */
function raise(win: PanelWindow): void {
  const i = ui.windows.indexOf(win);
  if (i >= 0 && i < ui.windows.length - 1) {
    ui.windows.splice(i, 1);
    ui.windows.push(win);
  }
}

/** The open window showing exactly this container, if there is one. */
function windowShowing(ref: ContainerRef): PanelWindow | undefined {
  return ui.windows.find((w) => w.ref && sameRef(w.ref, ref))
    ?? ui.windows.find((w) => {
      // Only an UNNAVIGATED window answers for its home container. One that
      // has walked into a sub-pack is showing something else, and treating it
      // as the backpack is what makes a second backpack window impossible.
      if (w.ref) return false;
      const base = baseRefOf(w.kind);
      return !!base && sameRef(base, ref);
    });
}

/** Open a pack in a window of its own — or raise the one already showing it. */
function openContainer(ref: ContainerRef): void {
  if (!slotsOf(ref, refCtx())) return;
  const open = windowShowing(ref);
  if (open) { raise(open); return; }
  /* Containers push straight onto the stack rather than going through openWindow, so the phone's
   * two-sheet ceiling has to be applied here too — without it a bag opened from a corpse opened
   * from a chest quietly made a third sheet that nothing had room to draw. */
  if (deck.on) while (ui.windows.length >= MAX_SHEETS) ui.windows.shift();
  const n = ui.windows.length;
  ui.windows.push({
    kind: "container",
    ref,
    seq: winSeq++,
    offset: deck.on ? { x: 0, y: 0 } : { x: -40 * scale + n * 8 * scale, y: -20 * scale + n * 8 * scale },
    rect: null,
    titleBar: null,
  });
  beep(380, 0.05, "sine", 0.04, 40);
}

/** The painted cursors, and the pixel of each that points. */
const CURSORS = {
  "": [1, 1], attack: [1, 1], talk: [1, 1], pick: [16, 14], use: [11, 1], aim: [16, 16],
} as const;
type CursorName = keyof typeof CURSORS;
const cursorCss = new Map<CursorName, string>();

/** A cursor for the style sheet; "" until its sheet is here, and then the browser's own shows. */
function paintedCursor(name: CursorName): string {
  let css = cursorCss.get(name);
  if (css === undefined) {
    const art = piece(name ? `ui-cursor-${name}` : "ui-cursor");
    if (!art) return "";
    css = `url(${art.toDataURL()}) ${CURSORS[name].join(" ")}, auto`;
    cursorCss.set(name, css);
  }
  return css;
}

/** What a click where the mouse is would do. */
function cursorOver(): CursorName {
  const { sx, sy } = mouse;
  const over = (r: { x: number; y: number; w: number; h: number }): boolean => sx >= r.x && sx < r.x + r.w && sy >= r.y && sy < r.y + r.h;
  if (dialogueOpen()) return "";
  if (overChrome(sx, sy) || pointInOpenPanel(sx, sy) || assignSlot !== null || ui.split || ui.inspect) {
    // the whole-screen ones only close what is open
    return hotspots.some((r) => over(r) && r.w * r.h < (screen.width * screen.height) / 8) ? "use" : "";
  }
  if (aimPending || throwPending) return "aim";
  if (P.dead) return "";
  const world = cw();
  const w = { x: sx / vScale + cam.x, y: sy / vScale + cam.y };
  if (world.monsters.some((m) => onBody(w, m, MONSTER_DEFS[m.kind].look))) return "attack";
  if (world.npcs.some((n) => onBody(w, n, NPC_DEFS[n.key].look))) return "talk";
  if (world.ground.some((gi) => Math.abs(w.x - gi.x) < 18 && w.y > gi.y - 28 && w.y < gi.y + 8)) return "pick";
  if (world.corpses.some((c) => Math.abs(w.x - c.x) < 20 && Math.abs(w.y - c.y) < 16)) return "pick";
  const tx = toTile(w.x), ty = toTile(w.y);
  if (structureUnder(world, w)?.loose) return "pick";
  if (structureUnder(world, w) || barrierAt(world, tx, ty) || wayUnder(world, w)) return "use";
  if (world.passage?.drift.some((q) => Math.abs(q.x - w.x) < 22 && Math.abs(q.y - w.y) < 22)) return "pick";
  if (world.trees.some((t) => t.tx === tx && !t.stump && w.y > t.ty * TILE - 22 && w.y < t.ty * TILE + 36)) return "use";
  if (world.rocks.some((r) => r.tx === tx && r.ty === ty && !r.depleted)) return "use";
  return "";
}

/** Point the mouse cursor at what it is over. */
let cursorNow = "";
function updateCursor(): void {
  if (isTouchDevice()) return;
  let want = paintedCursor(cursorOver());
  if (sizing) want = "ns-resize";
  else {
    for (let i = ui.windows.length - 1; i >= 0; i--) {
      const rb = ui.windows[i].resizeBar;
      if (!rb) continue;
      if (mouse.sx >= rb.x && mouse.sx < rb.x + rb.w && mouse.sy >= rb.y && mouse.sy < rb.y + rb.h) {
        want = "ns-resize";
        break;
      }
    }
  }
  // Only on change: assigning a style every frame is a needless style recalc.
  if (want !== cursorNow) {
    cursorNow = want;
    screen.style.cursor = want;
  }
}

/** How many rows the container behind this window has in total. */
function rowsInWindow(win: PanelWindow): number {
  const ref = viewRefOf(win);
  if (!ref) return 0;
  const slots = slotsOf(ref, refCtx());
  if (!slots) return 0;
  return Math.ceil(slots.length / 4);
}

/** Height of one row of this window, in device px. */
function rowPixels(win: PanelWindow): number {
  const base = isDocked(win, lastDock) ? lastDock.s : scale * panelZoom(win.kind) * (win.fit ?? 1);
  const cell = win.kind === "loot" || win.kind === "floor" ? 30 : 32;
  return (cell + 4) * base;
}

/** Close every container window whose pack has gone (moved, dropped, looted). */
function sweepContainerWindows(): void {
  for (let i = ui.windows.length - 1; i >= 0; i--) {
    const w = ui.windows[i];
    if (w.kind !== "container" || !w.ref) continue;
    // a window pointing at a pack that no longer exists has nothing to show
    // and, worse, is a live drop target aimed at nowhere
    if (!slotsOf(w.ref, refCtx()) || !refUsable(game, w.ref)) ui.windows.splice(i, 1);
  }
}

function openWindow(kind: PanelKind): void {
  const existing = findWindow(kind);
  if (existing) { bringToFront(kind); return; }
  /* A phone holds two panels, and the oldest gives way. */
  if (deck.on) while (ui.windows.length >= MAX_SHEETS) ui.windows.shift();
  // cascade slightly if several windows are already stacked
  const base = defaultOffset(kind);
  const n = ui.windows.length;
  ui.windows.push({
    kind,
    seq: winSeq++,
    /* The phone places windows itself — into a lane, centred — so the desktop
     * starting offsets are not a tidy stagger here, they are a panel shoved a
     * thumb's width off to one side for no reason the player can see. */
    offset: deck.on ? { x: 0, y: 0 } : { x: base.x + n * 6 * scale, y: base.y + n * 6 * scale },
    rect: null,
    titleBar: null,
  });
}

function closeWindow(kind: PanelKind): void {
  const i = ui.windows.findIndex((w) => w.kind === kind);
  if (i >= 0) ui.windows.splice(i, 1);
  if (kind === "loot") ui.loot = null;
  if (kind === "shop") ui.npc = null;
  if (kind === "stash") ui.stash = null;
  if (kind === "floor") ui.floor = null;
  beep(300, 0.05, "sine", 0.04);
}

function toggleWindow(kind: PanelKind): void {
  stopPlacing();
  if (hasWindow(kind)) closeWindow(kind);
  else openWindow(kind);
}

function togglePanel(which: PanelKind): void {
  if (which === "bag") { toggleBag(); return; }
  toggleWindow(which);
}

/** The backpack button (and its key). */
function toggleBag(): void {
  stopPlacing();
  if (!P.pack) { toggleWindow("bag"); return; } // the "no backpack" notice
  const showing = windowShowing({ c: "bag" });
  if (showing) {
    if (showing.kind === "bag") { closeWindow("bag"); return; }
    ui.windows.splice(ui.windows.indexOf(showing), 1);
    beep(300, 0.05, "sine", 0.04);
    return;
  }
  if (hasWindow("bag")) openContainer({ c: "bag" });
  else openWindow("bag");
}

/** Is the backpack itself on screen? What its button lights up for. */
function bagShown(): boolean {
  return P.pack ? !!windowShowing({ c: "bag" }) : hasWindow("bag");
}

/** Whether a panel's button should read as on. */
function panelOn(kind: PanelKind): boolean {
  return kind === "bag" ? bagShown() : hasWindow(kind);
}

/* ---------------- panel actions ---------------- */

const act: PanelActions = {
  startPlacing: (key: StructKey, s?: Structure) => {
    ui.placing = key;
    ui.moving = s ?? null;
    placeGhost = null;
    if (hasWindow("build")) closeWindow("build");
    if (!onHome(game)) flash("go out on deck and pick a square", "#9fe8a8");
  },
  useItem: (kind: ItemKind, slotIndex: number, from?: ContainerRef) => {
    /* The rules are in intents/use.ts. */
    const r = useItem(game, kind, from);
    if (r === "move" && from) openMoveChooser(from, slotIndex);
    else if (r === "crystal") useCrystalItem(kind);
  },
  equipItem: (kind: ItemKind) => { equipItem(game, kind); },
  unequip: (slot: EqSlot) => { unequip(game, slot); },
  smelt: (kind: ItemKind) => { smelt(game, kind); },
  testGrant: (kind: ItemKind) => { testGrant(game, kind); },
  makeGem: () => { makeGem(game); },
  upgrade: (s: Structure) => { upgrade(game, s); },
  craft: (r: Recipe) => { craft(game, r); },
  buyOffer: (id: string) => { buyOffer(game, id); },
  research: (id: string) => { research(game, id); },
  buyCrystal: (id: string) => { buyCrystal(game, id); },
  takeLoot: (c: Corpse, index: number) => { takeOne(game, c, index); },
  takeAllLoot: (c: Corpse | null) => {
    // null = "whatever the front container window is showing" (a floor bag)
    const ref = c ? ({ c: "corpse", id: c.id } as ContainerRef)
      : ui.floor ? ({ c: "ground", id: ui.floor.id } as ContainerRef) : null;
    if (ref) takeAllFrom(game, ref);
  },
  buy: (kind: ItemKind) => { if (ui.npc) buy(game, ui.npc, kind); },
  sell: (kind: ItemKind) => { if (ui.npc) sell(game, ui.npc, kind); },
  acceptTask: (id: string) => { takeTask(game, id); },
  abandonTask: (id: string) => { dropTask(game, id); },
  handInTask: (id: string) => { turnInTask(game, id); },
  buyShelf: (id: string) => { buyFromShelf(game, id); },
  wearOutfit: (id: string) => { changeOutfit(game, id); },
  moveStack: (ref: ContainerRef, index: number) => { openMoveChooser(ref, index); },
  openNested: (ref: ContainerRef, index: number, win: PanelWindow) => { navInto(ref, index, win); },
  navUp: (ref: ContainerRef) => { navUp(ref); },
  removePack: () => { dropWornPack(game); },
  splitConfirm: (mode: "store" | "take" | "drop" | "throw" | "move") => { splitConfirm(mode); },
  exchangeCoins: (to: "goldCoin" | "platinumCoin", n: number) => { changeCoins(game, to, n); },
  look: (kind: ItemKind) => { ui.inspect = kind; },
  toggleLook: () => { ui.lookMode = !ui.lookMode; if (!ui.lookMode) ui.inspect = null; },
  /* Opening the pack from the equipment slot asks for a VIEW of the backpack, not for "the bag
   * window" — which, once it has walked into a sub-pack, is showing something else entirely. */
  openBag: () => { openContainer({ c: "bag" }); },
  cycleAmmo: () => { cycleAmmo(game); },
  setSail: (to: PieceKey) => { if (setSail(game, to)) closeWindow("map"); },
  refit: (part: ShipPart) => { refit(game, part); },
  letAboard: (who: Access) => { letAboard(who); },
  pickCompanion: (kind: CompanionKind, color: number) => { pickCompanion(game, kind, color); },
  recolorCompanion: (color: number) => { recolor(game, color); },
  orderCompanion: (o: Order) => { orderIt(o); },
  setGem: (k: DiamondKey) => { setGem(game, k); },
  setOutfitColor: (zone: OutfitZone, idx: number) => { dyeOutfit(game, zone, idx); },
  resetOutfitColors: () => { resetDyes(game); },
  close: (kind: PanelKind) => { closeWindow(kind); },
};

/* ---------------- storage chest ---------------- */

/* ---------------- container moves (one rule for every window) ---------------- */

/** How many are actually in a slot right now (the drag may be stale). */
const currentN = (ref: ContainerRef, index: number): number => {
  const arr = refSlots(game, ref);
  const s = arr ? arr[index] : null;
  return s ? s.n : 0;
};

/** Resolve where a dragged item was released. */
function resolveItemDrop(rx: number, ry: number): void {
  const d = itemDrag;
  if (!d) return;

  // ---- released over a specific cell ----
  for (let i = itemSlots.length - 1; i >= 0; i--) {
    const it = itemSlots[i];
    if (!(rx >= it.x && rx < it.x + it.w && ry >= it.y && ry < it.y + it.h)) continue;

    // onto the paperdoll
    if (it.eqSlot) {
      if (it.eqSlot === "pack") { dropOnBagSlot(d); return; }
      if (d.ref) act.equipItem(d.kind, d.index);
      return;
    }
    if (!it.ref) return;

    // from the paperdoll
    if (d.eqSlot) {
      if (d.eqSlot === "pack") { movePackTo(game, it.ref); return; }
      unequipInto(game, d.eqSlot, it.ref);
      return;
    }
    // from the floor
    if (d.floor) { liftFloorStack(game, d.floor, it.ref, it.index); return; }
    // container → container
    if (d.ref) askThenMove(d.ref, d.index, it.ref, it.index);
    return;
  }

  // ---- released on a backpack button: into the pack you are wearing ----
  if (bagButtonAt(rx, ry)) { intoWornPack(d); return; }

  // ---- released over a window, but not on a cell: aim at that container ----
  const overRef = containerWindowAt(rx, ry);
  if (overRef) {
    if (d.eqSlot === "pack") { movePackTo(game, overRef); return; }
    if (d.eqSlot) { unequipInto(game, d.eqSlot, overRef); return; }
    if (d.floor) { liftFloorStack(game, d.floor, overRef, null); return; }
    if (d.ref) askThenMove(d.ref, d.index, overRef, null);
    return;
  }
  if (pointInOpenPanel(rx, ry)) return; // some other panel — cancel quietly
  /* The same for the rest of the HUD. */
  if (overChrome(rx, ry)) return;

  // ---- released on the map → throw it there (Tibia-style) ----
  const wx = rx / vScale + cam.x;
  const wy = ry / vScale + cam.y;
  if (d.eqSlot === "pack") { dropWornPack(game, wx, wy); return; }
  if (d.eqSlot) { dropFromEq(game, d.eqSlot, wx, wy); return; }
  // a loose stack is shoved along the floor — from within reach only, which
  // the request checks for itself
  if (d.floor) { throwGroundItem(game, d.floor, wx, wy); return; }
  if (!d.ref) return;
  if (rootOf(d.ref) === "world") {
    // Straight from a body or a floor bag onto the ground beside it, without a detour through the
    // backpack. The request checks reach itself.
    dropFromContainer(game, d.ref, d.index, currentN(d.ref, d.index), wx, wy);
    return;
  }
  const n = currentN(d.ref, d.index);
  const slots = refSlots(game, d.ref);
  const st = slots ? slots[d.index] : null;
  if (n > 1 && !st?.items) {
    // a stack asks how many to throw; the aimed spot rides along in `at`
    ui.split = { kind: d.kind, index: d.index, ref: d.ref, max: n, n, canStore: false, at: { x: wx, y: wy } };
  } else if (n >= 1) {
    dropFromContainer(game, d.ref, d.index, n, wx, wy);
  }
}

/** Complete a drag between containers, asking HOW MANY first when the stack is worth asking about.
 */
function askThenMove(from: ContainerRef, fi: number, to: ContainerRef, ti: number | null): void {
  const slots = refSlots(game, from);
  const st = slots ? slots[fi] : null;
  if (!st) return;
  // rearranging INSIDE one container is positional, never a quantity question
  const rearrange = sameRef(from, to) && !(ti !== null && slots![ti]?.items);
  if (st.items || st.n <= 1 || rearrange) {
    if (moveItems(game, from, fi, to, ti, st.n)) closeIfEmpty(game, from);
    return;
  }
  ui.split = { kind: st.kind, index: fi, ref: from, max: st.n, n: st.n, canStore: false, to: { ref: to, index: ti } };
}

/** What a window is currently looking at. */
function viewRefOf(w: PanelWindow): ContainerRef | null {
  return w.ref ?? baseRefOf(w.kind);
}

/** The container window under this screen point, if the point missed its cells. */
function containerWindowAt(rx: number, ry: number): ContainerRef | null {
  for (let i = ui.windows.length - 1; i >= 0; i--) {
    const w = ui.windows[i];
    if (!w.rect) continue;
    if (!(rx >= w.rect.x && rx < w.rect.x + w.rect.w && ry >= w.rect.y && ry < w.rect.y + w.rect.h)) continue;
    return viewRefOf(w);
  }
  return null;
}

/** The container a root window shows. Nested windows carry their own `ref`. */
function baseRefOf(kind: PanelKind): ContainerRef | null {
  if (kind === "bag") return P.pack ? { c: "bag" } : null;
  if (kind === "stash") return ui.stash ? { c: "stash", id: ui.stash.id } : null;
  if (kind === "loot") return ui.loot ? { c: "corpse", id: ui.loot.id } : null;
  if (kind === "floor") return ui.floor ? { c: "ground", id: ui.floor.id } : null;
  return null;
}

/** Double-tap a stack to send it to the other open container. */
function sendStack(from: ContainerRef, index: number): boolean {
  const slots = refSlots(game, from);
  const st = slots?.[index];
  if (!slots || !st) return false;

  // Newest window first: with three containers open, the one you just opened
  // is the one you are filling.
  const open: ContainerRef[] = [];
  for (let i = ui.windows.length - 1; i >= 0; i--) {
    const r = viewRefOf(ui.windows[i]);
    if (r) open.push(r);
  }
  if (P.pack) open.push({ c: "bag" });

  const dest = open.find((r) => !sameRef(baseOf(r), baseOf(from)) && !isInside(r, from) && refUsable(game, r));
  if (!dest) {
    flash("open another container to send to", "#e0a06a");
    return false;
  }
  if (!moveItems(game, from, index, dest, null, st.n)) return false;
  beep(420, 0.04, "sine", 0.03, -30);
  return true;
}

/* ---------------- the worn backpack ---------------- */

/** Something dropped on the Bag slot of the paperdoll. */
function dropOnBagSlot(d: NonNullable<typeof itemDrag>): void {
  if (!P.pack || isContainer(d.kind)) { wearDragged(d); return; }
  intoWornPack(d);
}

/** Into the worn backpack, wherever the stack came from: a pack inside it, a chest, a body, the
 *  floor or the paperdoll. */
function intoWornPack(d: NonNullable<typeof itemDrag>): void {
  if (!P.pack) { flash("you are not wearing a backpack", "#e0a06a"); return; }
  const bag: ContainerRef = { c: "bag" };
  if (d.eqSlot === "pack") return; // the pack itself, dropped on its own button
  if (d.eqSlot) { unequipInto(game, d.eqSlot, bag); return; }
  if (d.floor) { liftFloorStack(game, d.floor, bag, null); return; }
  // already loose in the backpack: there is no "more inside" to move it to
  if (d.ref && !sameRef(d.ref, bag)) askThenMove(d.ref, d.index, bag, null);
}

/** Where the backpack buttons are this frame — the column's, the phone deck's and the floating
 *  panel column's. Each is a drop target as well as a button. */
let bagButtons: { x: number; y: number; w: number; h: number }[] = [];
function bagButtonAt(sx: number, sy: number): boolean {
  return bagButtons.some((b) => sx >= b.x && sx < b.x + b.w && sy >= b.y && sy < b.y + b.h);
}

/** Is this point on the HUD rather than the map: a button, the side column,
 *  or one of the phone's two plates? Geometry only — unlike
 *  `overTouchButton`, which also swallows presses while a mode is armed. */
function overChrome(sx: number, sy: number): boolean {
  if (overDeck(deck, sx, sy)) return true;
  if (lastDock.w > 0 && sx >= lastDock.x) return true;
  return touchButtons.some((b) => sx >= b.x && sx < b.x + b.w && sy >= b.y && sy < b.y + b.h);
}

/** Put on the backpack the player just dragged onto the Bag slot. */
function wearDragged(d: NonNullable<typeof itemDrag>): void {
  if (d.floor) { wearPackFromFloor(game, d.floor); return; }
  if (d.eqSlot || !d.ref) return;
  wearPackFrom(game, d.ref, d.index);
}

/** Open the quantity chooser for a container slot (or move a single item flat). */
function openMoveChooser(ref: ContainerRef, index: number): void {
  const arr = refSlots(game, ref);
  const slot = arr ? arr[index] : null;
  if (!slot) return;
  // a container is never split, and tapping one opens it rather than moving it
  if (slot.items) return;
  const canStore = ui.windows.some((w) => w.kind === "stash");
  // one item, single obvious action → skip the chooser. On touch a bag item
  // still opens it, because Drop vs Throw is a real choice there (no mouse
  // drag exists to aim a throw with).
  if (slot.n <= 1) {
    if (rootOf(ref) === "world") { moveItems(game, ref, index, { c: "bag" }, null, 1); closeIfEmpty(game, ref); return; }
    if (canStore && ui.stash) { moveItems(game, ref, index, { c: "stash", id: ui.stash.id }, null, 1); return; }
    if (!touchUI) { dropFromContainer(game, ref, index, 1); return; }
  }
  ui.split = { kind: slot.kind, index, ref, max: slot.n, n: slot.n, canStore };
}

function splitConfirm(mode: "store" | "take" | "drop" | "throw" | "move"): void {
  const sp = ui.split;
  if (!sp) return;
  const n = Math.max(1, Math.min(sp.max, sp.n));
  // the source may have walked out of reach or rotted while the chooser sat
  // open, so every path re-validates rather than trusting the captured ref
  if (mode === "move") {
    if (sp.to) { moveItems(game, sp.ref, sp.index, sp.to.ref, sp.to.index, n); closeIfEmpty(game, sp.ref); }
  } else if (mode === "store") {
    if (!ui.stash || !hasWindow("stash")) { ui.split = null; return; }
    moveItems(game, sp.ref, sp.index, { c: "stash", id: ui.stash.id }, null, n);
  } else if (mode === "take") {
    moveItems(game, sp.ref, sp.index, { c: "bag" }, null, n);
    closeIfEmpty(game, sp.ref);
  } else if (mode === "throw") {
    if (sp.at) dropFromContainer(game, sp.ref, sp.index, n, sp.at.x, sp.at.y); // aimed by the drag
    else {
      // arm the throw: the NEXT tap on the map is the target tile
      throwPending = { kind: sp.kind, n };
      flash("tap the ground to throw", "#8ab6ff");
    }
  } else {
    dropFromContainer(game, sp.ref, sp.index, n);
  }
  ui.split = null;
}

/** Trigger action slot `index` (keys 1–6 / on-screen buttons). */
function useAction(index: number): void {
  const slot = actionSlots[index];
  if (!slot) return;
  if (slot.type === "crystal") { useCrystalItem(slot.item); return; }
  if (slot.type === "swap") { swapWeapon(game); return; }
  // "attack" slot type is reserved for a future basic-attack binding.
}

/** A crystal chosen — from the hotbar, a key, or a click on it in the pack. */
function useCrystalItem(kind: ItemKind): void {
  if (P.dead) return;
  if (kind === "recallCrystal") { recall(game); return; }
  if (isAimedCrystal(kind)) {
    // selecting the armed crystal again puts the cursor away, the same toggle
    // clicking your own target uses to stop attacking
    if (aimPending === kind) { aimPending = null; flash("cast cancelled", "#8ab6ff"); return; }
    // check the stack BEFORE arming, so selecting an empty one says so now
    // rather than after the player has picked a square
    if (bagCount(P.bag, kind) <= 0) { flash("no crystal", "#8ab6ff"); return; }
    aimPending = kind;
    flash(`${ITEMS[kind].name}: click a target`, "#ffce4a");
    return;
  }
  castCrystal(game, kind);
}

/** `/tp`: back to your ship from anywhere, for whoever a map has locked in.
 *  It moves the player and saves, and touches nothing else. */
function tpHome(): void {
  if (P.dead) return;
  if (aboard(game)) { flash("already on your ship", "#8ab6ff"); return; }
  travelTo(game, HOME);
  flash("back on your ship", "#c9a6ff");
  saveGame(game);
}

/* ---------------- container window navigation ---------------- */

/** Open the pack in slot `index` of `ref`. */
function navInto(ref: ContainerRef, index: number, win?: PanelWindow): void {
  const target: ContainerRef = { c: "nested", via: ref, i: index };
  if (!slotsOf(target, refCtx())) return;
  /* In place, if the click came from the window already showing `ref`. */
  const view = win ? viewRefOf(win) : null;
  /* On a phone, a spare sheet beats navigating in place. */
  const spareSheet = deck.on && ui.windows.length < MAX_SHEETS;
  if (win && view && sameRef(view, ref) && !spareSheet) {
    win.ref = target;
    // A pack you walk into opens at the top, never half-way down the one you
    // just left.
    win.scroll = 0;
    beep(380, 0.05, "sine", 0.04, 40);
    return;
  }
  openContainer(target);
}

/** Go up to the container holding this one. */
function navUp(ref: ContainerRef, win?: PanelWindow): void {
  if (ref.c !== "nested") return;
  // In place, mirroring navInto: the arrow walks THIS window back out.
  const view = win ? viewRefOf(win) : null;
  if (win && view && sameRef(view, ref)) {
    const home = baseRefOf(win.kind);
    win.ref = home && sameRef(home, ref.via) ? undefined : ref.via;
    win.scroll = 0;
    beep(300, 0.05, "sine", 0.04, -40);
    return;
  }
  const here = ui.windows.find((w) => w.ref && sameRef(w.ref, ref));
  const parent = ref.via;
  const parentOpen = windowShowing(parent);
  if (here) ui.windows.splice(ui.windows.indexOf(here), 1);
  if (parentOpen) raise(parentOpen);
  else if (parent.c === "nested") openContainer(parent);
  else if (parent.c === "bag") openWindow("bag");
  else if (parent.c === "stash") {
    const st = structureById(cw(), parent.id, homeWorld(game));
    if (st) { ui.stash = st; openWindow("stash"); }
  } else if (parent.c === "corpse") {
    const c = corpseById(cw(), parent.id);
    if (c) { ui.loot = c; openWindow("loot"); }
  } else if (parent.c === "ground") {
    const gi = groundById(cw(), parent.id);
    if (gi) { ui.floor = gi; openWindow("floor"); }
  }
  beep(300, 0.05, "sine", 0.04, -40);
}

/* ---------------- input wiring ---------------- */

function pointInOpenPanel(sx: number, sy: number): boolean {
  for (const win of ui.windows) {
    const r = win.rect;
    if (r && sx >= r.x && sx < r.x + r.w && sy >= r.y && sy < r.y + r.h) return true;
  }
  return false;
}

/** Is it still there for this player? Gold they have taken is not. */
const thereStill = (s: Structure): boolean => !(s.loose && treasureOpened(game, s));

/** The structure under a world point: its footprint, down to its feet and up to its head. */
function structureUnder(world: World, w: Vec): Structure | undefined {
  return world.structures.find((s) => {
    const c = structCenter(s);
    const tall = STRUCTS[s.key as keyof typeof STRUCTS]?.tall ?? 0;
    const up = s.loose ? TILE + 8 : Math.max(TILE, solidRows(s.key) * TILE, tall);
    return thereStill(s) && Math.abs(w.x - c.x) < (footprint(s.key) * TILE) / 2 && w.y > c.baseY - up && w.y < c.baseY + 8;
  });
}

/** What a structure is called, tier and all. */
function structureName(s: Structure): string {
  const def = STRUCTS[s.key as keyof typeof STRUCTS];
  if (!def) return s.key !== "treasure" ? "something built here" : s.loose ? "gold, there for the taking" : "a treasure chest";
  const tier = (s.tier ?? 1) > 1 ? ` (tier ${s.tier})` : "";
  return `${def.name}${tier}`;
}

/** Is that tile the one the player is standing on? */
function onPlayerTile(tx: number, ty: number): boolean {
  return P.tx === tx && P.ty === ty;
}

/** Describe what is on a tile, into the log. */
function lookAtTile(at: Vec): void {
  const world = cw();
  const tx = toTile(at.x);
  const ty = toTile(at.y);

  /* Yourself first: if you pointed at your own square, the answer is you, even with a rat on the
   * next tile. */
  if (onPlayerTile(tx, ty)) {
    logServer(`You see yourself — level ${P.level}, ${Math.ceil(P.hp)}/${P.maxhp} hp.`);
    const s = skull();
    if (s !== "none") {
      logServer(s === "red"
        ? "You are marked with a red skull."
        : "You are marked with a white skull.");
    }
    return;
  }

  /* Then things that MOVE, then things that were dropped, then things that were built, then the
   * landscape. */
  const m = nearestHit(world.monsters, at, (x) => x.hp > 0);
  if (m) { logServer(`You see ${mobLabel(m)} — ${Math.ceil(m.hp)}/${m.maxhp} hp.`); return; }
  const n = nearestHit(world.npcs, at);
  if (n) { logServer(`You see ${n.name}.`); return; }
  const gi = nearestHit(world.ground, at);
  if (gi) { logServer(`You see ${amount(gi.kind, gi.n)}.`); return; }
  const c = nearestHit(world.corpses, at);
  if (c) { logServer(`You see the remains of ${mobName(c.name)}.`); return; }

  /* Everything below is found by tile, and each has a footprint bigger than the square that names
   * it. */
  const st = footprintHit(world.structures.filter(thereStill), tx, ty,
    (s) => { const k = footprint(s.key); return { w: k, h: k }; });
  if (st) { logServer(`You see ${structureName(st)}.`); return; }
  const tr = world.trees.find((t) => t.tx === tx && t.ty === ty);
  if (tr) { logServer(tr.stump ? "You see a tree stump." : "You see a tree."); return; }
  const rk = world.rocks.find((r) => r.tx === tx && r.ty === ty);
  if (rk) { logServer(rk.depleted ? "You see a spent rock." : "You see a rock."); return; }
  const al = world.altars.find((a) => a.tx === tx && a.ty === ty);
  if (al) {
    logServer(`You see an altar of ${ELEMENT_LABEL[al.el].toLowerCase()}. ${isAttuned(al.el) ? "It answers to you." : "It is asleep."}`);
    return;
  }
  const fi = world.burns.find((b) => b.tx === tx && b.ty === ty);
  if (fi) { logServer(fi.el === "fire" ? "You see a fire. Standing in it hurts." : `You see ${ELEMENT_LABEL[fi.el].toLowerCase()} on the ground. Standing in it hurts.`); return; }
  const ob = barrierAt(world, tx, ty);
  if (ob) { logServer(ob.openS > 0 ? "An element cleared the way here. Not for long." : BARRIERS[ob.kind].hint); return; }
  if (nearestHit(world.pets, at)) { logServer(`You see your ${COMPANIONS[companion().kind!].name.toLowerCase()}.`); return; }
  const way = world.portals.find((p) => Math.abs(p.x - at.x) <= (p.span * TILE) / 2 && Math.abs(p.y - at.y) <= (p.span * TILE) / 2);
  if (way) { logServer(leadsTo(way, world.key) ? `You see the way ${way.label}.` : "You see a way that is still closed."); return; }

  logServer(`You see the ground. (${tx}, ${ty})`);
}

/* ---------------- the long-press menu ---------------- */

let ctxMenu: ContextMenu | null = null;

/** Click-to-walk on the minimap, Tibia's own gesture for it. */
function walkToMinimapPoint(
  sx: number, sy: number, mapX: number, mapY: number, w: number, mh: number,
): void {
  const part = minimapPart(game.current, P, w, mh);
  walkToPoint({
    x: (part.x + ((sx - mapX) / w) * part.w) * TILE,
    y: (part.y + ((sy - mapY) / mh) * part.h) * TILE,
  });
}

/** Walk to a world point, the way every route into "go there" wants it. */
function walkToPoint(at: Vec): void {
  P.dest = { x: at.x, y: at.y };
  P.gather = null;
  const keepShot = !!P.target
    && (P.target.kind === "mob" || P.target.kind === "dummy")
    && attackMode(game).ranged;
  if (!keepShot) P.target = null;
  moveMarker = { x: at.x, y: at.y, t: 0.5 };
}

/** Build and open the menu for whatever is under the pointer. */
function openContextMenu(sx: number, sy: number): void {
  if (P.dead || hudEditing()) return;
  /* Not under a modal box. The box is drawn last and over everything, so a
   * menu opened while it is up would be invisible AND would eat the next
   * press, since the menu is asked before the box is. */
  if (dialogueOpen()) return;

  /* An inventory slot, before anything else. */
  for (let i = itemSlots.length - 1; i >= 0; i--) {
    const it = itemSlots[i];
    if (sx < it.x || sx >= it.x + it.w || sy < it.y || sy >= it.y + it.h) continue;
    if (it.n <= 0) return; // an empty cell has nothing to describe
    const kind = it.kind;
    const entries: MenuEntry[] = [{ verb: "look", label: `Look at ${ITEMS[kind].name}`, enabled: true,
      run: () => { ui.inspect = kind; } }];
    /* A PACK gets the second verb Tibia gives it. A click walks the window
     * you clicked in into the pack — and this opens it in a window of its
     * own instead, so the pack and the one it sits in are both on screen. */
    const inPack: ContainerRef | null = it.eqSlot === "pack" ? { c: "bag" }
      : it.ref && isContainer(kind) ? { c: "nested", via: it.ref, i: it.index } : null;
    if (inPack && slotsOf(inPack, refCtx())) {
      const there = inPack;
      entries.push({ verb: "open", label: "Open in new window", enabled: true, run: () => { openContainer(there); } });
    }
    ctxMenu = { sx, sy, at: { x: 0, y: 0 }, entries, rects: [] };
    return;
  }

  // A press on the rest of the chrome is a press on chrome; this is for the world.
  if (pointInOpenPanel(sx, sy) || overTouchButton(sx, sy)) return;

  const at: Vec = { x: sx / vScale + cam.x, y: sy / vScale + cam.y };
  const world = cw();
  const entries: MenuEntry[] = [];
  const tx = toTile(at.x);
  const ty = toTile(at.y);

  /* People first; today that is only you. */
  if (onPlayerTile(tx, ty)) {
    entries.push(...playerEntries(
      { name: SELF, self: true, tradeLive: false, mayAttack: false },
      { look: () => lookAtTile(at), trade: () => undefined, attack: () => undefined },
    ));
  }

  /* `nearestHit`, not `find` — same reason as the look. A menu offering "Take Plate Armor" while
   * the cursor is on the knight armour beside it is worse than the look getting it wrong, because
   * the look only misinforms and the menu acts. */
  const m = nearestHit(world.monsters, at, (x) => x.hp > 0);
  if (m) {
    entries.push({ verb: "attack", label: `Attack ${mobLabel(m)}`, enabled: true,
      run: () => { setTarget(game, { kind: "mob", id: m.id }, false); } });
  }
  const c = nearestHit(world.corpses, at);
  if (c) {
    entries.push({ verb: "loot", label: "Look inside", enabled: true,
      run: () => { setTarget(game, { kind: "corpse", id: c.id }, false); } });
  }
  const gi = nearestHit(world.ground, at);
  if (gi) {
    entries.push({ verb: "take", label: `Take ${ITEMS[gi.kind].name}`, enabled: true,
      run: () => { setTarget(game, { kind: "ground", id: gi.id }, false); } });
  }
  const n = nearestHit(world.npcs, at);
  if (n) {
    entries.push({ verb: "talk", label: `Talk to ${n.name}`, enabled: true,
      run: () => { setTarget(game, { kind: "npc", id: n.id }, false); } });
    /* The entry this whole menu was built for. Greyed rather than missing:
     * the shape the player learns today is the shape they keep. */
    entries.push({ verb: "trade", label: `Trade with ${n.name}`, enabled: false,
      why: "Trading opens with the world." });
  }
  /* What stands on your own deck can be carried somewhere else. */
  const st = structureUnder(world, at);
  if (st && onHome(game) && isMovable(world, st)) {
    entries.push({ verb: "move", label: `Move the ${STRUCTS[st.key as StructKey].name}`, enabled: true,
      run: () => { act.startPlacing(st.key as StructKey, st); } });
  }
  /* Walk, and Look for a mouse only: on a phone the menu would cover the very thing described, so
   * touch has its LOOK toggle instead. */
  entries.push(...(deck.on
    ? [{ verb: "walk" as const, label: "Walk here", enabled: true, run: () => walkToPoint(at) }]
    : groundEntries(() => walkToPoint(at), () => lookAtTile(at))));

  ctxMenu = { sx, sy, at, entries, rects: [] };
}

function closeContextMenu(): void {
  ctxMenu = null;
}

/** A tap while the menu is open: run an entry, or dismiss. Returns handled. */
function contextMenuTap(sx: number, sy: number): boolean {
  if (!ctxMenu) return false;
  for (const r of ctxMenu.rects) {
    if (sx >= r.x && sx < r.x + r.w && sy >= r.y && sy < r.y + r.h) {
      const e = ctxMenu.entries[r.i];
      closeContextMenu();
      if (!e.enabled) { flash(e.why ?? "not yet", "#e0a06a"); return true; }
      e.run?.();
      return true;
    }
  }
  closeContextMenu();
  return true; // the dismissing tap is spent on dismissing; it does not also walk
}

/** Leave the mode in which the next click puts something down. */
function stopPlacing(): void {
  ui.placing = null;
  ui.moving = null;
  placeGhost = null;
}

function handleWorldTap(sx: number, sy: number): void {
  unlockAudio();
  /* The dialogue box is asked first, because it is drawn over everything. */
  if (dialogueTap(sx, sy)) return;
  if (contextMenuTap(sx, sy)) return;
  /* The edit toolbar comes before the picker's scrim, or its buttons would only close the picker.
 */
  if (assignSlot !== null) {
    for (let i = hotspots.length - 1; i >= 0; i--) {
      const hsp = hotspots[i];
      if (!hsp.editBar) continue;
      if (sx >= hsp.x && sx < hsp.x + hsp.w && sy >= hsp.y && sy < hsp.y + hsp.h) {
        hsp.fn(sx, sy);
        return;
      }
    }
  }
  // hotspots are collected during draw; the topmost window's are last, so
  // check them first (reverse) to respect z-order on overlapping panels.
  for (let i = hotspots.length - 1; i >= 0; i--) {
    const hsp = hotspots[i];
    if (sx >= hsp.x && sx < hsp.x + hsp.w && sy >= hsp.y && sy < hsp.y + hsp.h) {
      hsp.fn(sx, sy);
      return;
    }
  }
  /* The drop-down is dismissed by the tap that misses it, like every menu.
   * Reached only after the hotspot sweep above, so a tap that DID land on a tab
   * has already opened its panel and closed the menu itself. */
  if (deckMenu) { deckMenu = false; return; }
  // in HUD edit mode only hotspots (slots / lock / reset / picker) act — no walking
  if (hudEditing()) return;
  // an open inspect popup is dismissed by tapping empty space
  if (ui.inspect) { ui.inspect = null; return; }
  if (ui.split) { ui.split = null; return; }
  // clicking anywhere on an open panel body (not a hotspot) is swallowed so it
  // doesn't walk the player; panels stay open (Tibia-style) until you close them.
  if (pointInOpenPanel(sx, sy)) return;
  const w: Vec = { x: sx / vScale + cam.x, y: sy / vScale + cam.y };
  // an armed throw (mobile quantity chooser) aims at this tap and resolves it
  if (throwPending) {
    const t = throwPending;
    throwPending = null;
    const idx = P.bag.findIndex((s) => s !== null && s.kind === t.kind);
    if (idx >= 0) dropFromContainer(game, { c: "bag" }, idx, t.n, w.x, w.y);
    return;
  }
  // an armed Burst lands here. The cursor is spent by the click whether or not
  // the throw was legal, exactly as Tibia spends it — a miss costs the aim,
  // never the charge, and re-arming is one click.
  if (aimPending) {
    const kind = aimPending;
    aimPending = null;
    /* The request holds a Burst to the protected-zone rule like anything that
     * hurts — and every Burst hurts — and to the Tower's tier. */
    castCrystal(game, kind, { x: w.x, y: w.y });
    return;
  }
  if (ui.placing) {
    if (!onHome(game)) {
      // From the cabin one still has to get out on deck.
      if (aboard(game)) { worldClick(w); return; }
      flash("you can only build on your ship", "#e0a06a");
      stopPlacing();
      return;
    }
    const key = ui.placing;
    const moving = ui.moving;
    const n = STRUCTS[key].single ? 1 : 2;
    const tx = Math.round(w.x / TILE - n / 2);
    const ty = Math.round(w.y / TILE - n / 2);
    // Touch: first tap parks the ghost, a second tap on the SAME tile builds.
    // (No hover on a phone — without this the preview never showed at all.)
    if (isTouchDevice() && !(placeGhost && placeGhost.tx === tx && placeGhost.ty === ty)) {
      placeGhost = { tx, ty };
      const fits = moving ? canMoveTo(homeWorld(game), moving, tx, ty) : canPlaceAt(homeWorld(game), key, tx, ty);
      flash(fits ? "tap again to put it here" : "it can't stand here: pick another square", fits ? "#9fe8a8" : "#e0a06a");
      return;
    }
    /* Built, or nothing to build it with: build mode ends. A square it will
     * not stand on keeps the mode, so the player can try another. */
    if ((moving ? rebuild(game, moving, w.x, w.y) : build(game, key, w.x, w.y)) !== "blocked") stopPlacing();
    return;
  }
  /* Look mode: the tap DESCRIBES what it landed on and does nothing else. */
  if (ui.lookMode) { lookAtTile(w); return; }
  worldClick(w);
}

/* ---------------- screen wake lock ---------------- */

/** Stop the phone dimming out mid-hunt. */
let wakeLock: { release: () => Promise<void>; released: boolean } | null = null;

async function acquireWakeLock(): Promise<void> {
  const nav = navigator as unknown as {
    wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void>; released: boolean }> };
  };
  if (!nav.wakeLock || document.visibilityState !== "visible") return;
  try {
    wakeLock = await nav.wakeLock.request("screen");
  } catch {
    // refused (battery saver, no permission, unsupported) — not our problem
    wakeLock = null;
  }
}

function initWakeLock(): void {
  if (typeof document === "undefined") return;
  void acquireWakeLock();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && (!wakeLock || wakeLock.released)) void acquireWakeLock();
  });
}

/* ---------------- chat ---------------- */

/** Open the input field: Reading chat needs no button — the log lies on the world and is always
 *  there. Only WRITING needs chrome, and only while it is happening, which is why this is a verb
 *  rather than a panel. */
function openChat(prefill = ""): void {
  markAllRead();
  chatInput().open(prefill);
}

function closeChat(): void {
  chatInput().close();
}

/** Send what was typed: There is exactly one channel to send to, so there is nothing to choose and
 *  nothing to refuse except an empty line — which is silently dropped, because "you typed nothing"
 *  is not news. */
function sendChat(text: string): void {
  if (text.trim().toLowerCase() === "/tp") {
    tpHome();
    closeChat();
    return;
  }
  // Testing: one of everything in the game.
  if (text.trim().toLowerCase() === "/test") {
    openWindow("test");
    flash("TEST window", "#e08a7a");
    closeChat();
    return;
  }
  const done = testCommand(game, text);
  if (done) flash(done, "#e08a7a");
  else say(activeChannel(), text, SELF, PLAYER_ID);
  closeChat();
}

initChatInput({ send: sendChat, cancel: closeChat });
initWakeLock();

initInput(screen, {
  onLogout: () => logout(),
  toWorld: (sx, sy): Vec => ({ x: sx / vScale + cam.x, y: sy / vScale + cam.y }),
  onMove: (sx, sy) => { mouse.sx = sx; mouse.sy = sy; },
  onPanel: togglePanel,
  onSpell: (i) => useAction(i),
  onLook: () => {
    ui.lookMode = !ui.lookMode;
    if (!ui.lookMode) ui.inspect = null;
    flash(ui.lookMode ? "look mode on" : "look mode off", "#8ab6ff");
  },
  onStance: () => {
    const s = cycleStance();
    flash(STANCE_LABEL[s], STANCE_COLOR[s]);
  },
  onChat: () => { if (chatInput().isOpen()) closeChat(); else openChat(); },
  onChase: () => {
    const on = toggleChase();
    flash(on ? "chase opponent" : "stand while fighting", on ? "#e1483b" : "#5aa1e8");
  },
  // SPACE turns the page while the sage is talking, and goes back to being
  // "attack nearest" the moment he stops.
  onAttackNearest: () => { if (dialogueOpen()) advanceDialogue(); else attackNearest(); },
  onEscape: () => {
    // The box is modal and is therefore always "the thing in my way".
    if (dialogueOpen()) { closeDialogue(); return; }
    if (chatInput().isOpen()) { closeChat(); return; }
    /* The menu goes first. It is drawn on top of everything and opened by a
     * gesture, so it is what "the thing in my way" means while it is up. */
    if (ctxMenu) { closeContextMenu(); return; }
    if (throwPending) { throwPending = null; flash("throw cancelled", "#8ab6ff"); return; }
    if (aimPending) { aimPending = null; flash("cast cancelled", "#8ab6ff"); return; }
    if (assignSlot !== null) { assignSlot = null; return; }
    if (ui.split) { ui.split = null; return; }
    if (ui.inspect) { ui.inspect = null; return; }
    if (ui.placing) { stopPlacing(); return; }
    // close the top-most open panel, one press at a time
    const top = ui.windows[ui.windows.length - 1];
    if (top) closeWindow(top.kind);
  },
  onClick: ({ sx, sy, button }) => {
    if (suppressClick) return;
    if (button === 2) {
      /* Right-click opens the MENU — the same one a long press opens on a phone. */
      if (P.dead || ui.dragging) return;
      // …except while aiming, where right-click still means "put the cursor
      // away" rather than opening a menu on top of your own fireball.
      if (aimPending) { aimPending = null; flash("cast cancelled", "#8ab6ff"); return; }
      if (ui.placing) return;
      // A second right-click moves the menu rather than stacking one.
      closeContextMenu();
      openContextMenu(sx, sy);
      return;
    }
    handleWorldTap(sx, sy);
  },
});
/** How long the second tap has to arrive. */
const DOUBLE_TAP_MS = 320;

let lastSlotTap: { ref: ContainerRef; index: number; t: number } | null = null;

if (isTouchDevice()) initTouch(screen, handleWorldTap, overTouchButton, {
  // finger drag-and-drop from inventory panels: still finger = tap (use/
  // equip/chooser as before), moving finger = drag with the same drop rules
  // as the mouse (swap/merge, store, pick up, throw onto the world)
  probe: (sx, sy) => probeSlotDrag(sx, sy, true) || probeGroundDrag(sx, sy, true),
  move: (sx, sy) => {
    if (!itemDrag) return;
    mouse.sx = sx; mouse.sy = sy;
    if (!itemDrag.active && Math.hypot(sx - itemDrag.sx, sy - itemDrag.sy) > 8 * scale) itemDrag.active = true;
  },
  end: (sx, sy, moved) => {
    if (!itemDrag) { if (!moved) handleWorldTap(sx, sy); return; }
    if (itemDrag.active) resolveItemDrop(sx, sy);
    else if (!moved) {
      /* A second still tap on the SAME slot, soon enough, sends the stack across instead of using
       * it. */
      const now = performance.now();
      const same = lastSlotTap
        && lastSlotTap.index === itemDrag.index
        && sameRef(lastSlotTap.ref, itemDrag.ref ?? { c: "bag" })
        && now - lastSlotTap.t < DOUBLE_TAP_MS;
      if (same) {
        lastSlotTap = null;
        sendStack(itemDrag.ref ?? { c: "bag" }, itemDrag.index);
      } else {
        lastSlotTap = { ref: itemDrag.ref ?? { c: "bag" }, index: itemDrag.index, t: now };
        handleWorldTap(itemDrag.sx, itemDrag.sy); // the plain tap: use / equip
      }
    }
    itemDrag = null;
  },
}, openContextMenu);

// Right-click: suppress the browser's context menu so it never interrupts play.
screen.addEventListener("contextmenu", (e) => e.preventDefault());

// Drag any open panel by grabbing its title bar (works with mouse, pen, touch).
let drag: { win: PanelWindow; gx: number; gy: number; ox: number; oy: number; baseX: number; baseY: number; w: number; h: number; oscroll: number } | null = null;
/** Dragging a container window's FOOT, which changes how many rows it shows. */
let sizing: { win: PanelWindow; kind: PanelKind; gy: number; rows: number; rowPx: number; total: number } | null = null;
/** Canvas-space coordinates of any pointer-ish event (pointer, mouse, wheel). */
const toScreen = (e: { clientX: number; clientY: number }): { x: number; y: number } => {
  const r = screen.getBoundingClientRect();
  const kx = r.width ? screen.width / r.width : 1;
  const ky = r.height ? screen.height / r.height : 1;
  return { x: (e.clientX - r.left) * kx, y: (e.clientY - r.top) * ky };
};
screen.addEventListener("pointerdown", (e) => {
  const s = toScreen(e);
  /* While the menu is up, nothing behind it may claim the press — not a title bar, not a resize
   * foot, not an item. */
  if (ctxMenu) return;
  /* The picker is modal, and while it is up a press inside its list is a SCROLL until it proves
   * otherwise. */
  if (assignSlot !== null) {
    const b = assignBody;
    if (b && s.x >= b.x && s.x < b.x + b.w && s.y >= b.y && s.y < b.y + b.h && b.max > 0) {
      assignDrag = { grabX: s.x, grabY: s.y, from: assignScroll, moved: false };
      e.preventDefault();
    }
    return;
  }
  // mouse convenience: right-click an action slot to open the rebind picker
  if (e.button === 2) {
    for (const r of actionSlotRects) {
      if (s.x >= r.x && s.x < r.x + r.w && s.y >= r.y && s.y < r.y + r.h) {
        assignSlot = r.i;
        assignScroll = 0;
        e.preventDefault();
        return;
      }
    }
  }
  /* The foot is tested BEFORE the title bar and before item drags: it is a
   * thin strip at the very bottom of a window, and whatever sits under it
   * would otherwise win the press. */
  for (let i = ui.windows.length - 1; i >= 0; i--) {
    const win = ui.windows[i];
    const rb = win.resizeBar;
    if (!rb || !win.rect) continue;
    if (!(s.x >= rb.x && s.x < rb.x + rb.w && s.y >= rb.y && s.y < rb.y + rb.h)) continue;
    const total = rowsInWindow(win);
    if (total <= 1) continue; // a one-row container has nothing to give up
    bringToFront(win.kind);
    sizing = { win, kind: win.kind, gy: s.y, rows: visibleRows(win.kind, total), rowPx: rowPixels(win), total };
    ui.dragging = true;
    try { screen.setPointerCapture(e.pointerId); } catch { /* older browsers */ }
    e.preventDefault();
    return;
  }
  // search top-most first so the visually-front window wins the grab
  for (let i = ui.windows.length - 1; i >= 0; i--) {
    const win = ui.windows[i];
    const tb = win.titleBar;
    const pr = win.rect;
    if (!tb || !pr) continue;
    if (s.x >= tb.x && s.x < tb.x + tb.w && s.y >= tb.y && s.y < tb.y + tb.h) {
      bringToFront(win.kind);
      // Grabbed in the phone's side strip or in the desktop column, a window
      // comes loose: one that will not follow the finger reads as broken.
      if (deck.on && STRIP_KINDS.has(win.kind) && !win.stripOut) {
        const st = activeStrip();
        if (st && pr.x >= st.x - 1) {
          win.stripOut = true;
          win.offset.x = 0;
          win.offset.y = 0;
        }
      }
      if (isDocked(win, lastDock)) {
        win.docked = false;
        const fx = (screen.width - lastDock.w - pr.w) / 2;
        const fy = (screen.height - pr.h) / 2;
        win.offset.x = pr.x - fx;
        win.offset.y = pr.y - fy;
      }
      drag = { win, gx: s.x, gy: s.y, ox: win.offset.x, oy: win.offset.y, baseX: pr.x - win.offset.x, baseY: pr.y - win.offset.y, w: pr.w, h: pr.h, oscroll: win.sheetScroll ?? 0 };
      ui.dragging = true;
      try { screen.setPointerCapture(e.pointerId); } catch { /* older browsers */ }
      e.preventDefault();
      return;
    }
  }
  /* The sidebar's scroll track. Checked before the panels below it because it
   * is drawn over them: what you can see, you grab. */
  if (lastDock && lastDock.w > 0 && dockOverflow(lastDock) > 0) {
    for (const hsp of hotspots) {
      if (!hsp.dockTrack) continue;
      if (s.x >= hsp.x && s.x < hsp.x + hsp.w && s.y >= hsp.y && s.y < hsp.y + hsp.h) {
        dockDrag = { grabY: s.y, from: dockScroll() };
        suppressClick = true;
        try { screen.setPointerCapture(e.pointerId); } catch { /* older browsers */ }
        e.preventDefault();
        return;
      }
    }
  }
  // mobile HUD edit: grab a group's drag grip to reposition it
  if (hudEditing()) {
    for (const g of hudGrips) {
      if (s.x >= g.x && s.x < g.x + g.w && s.y >= g.y && s.y < g.y + g.h) {
        hudDrag = { id: g.id, dx: s.x - g.gx, dy: s.y - g.gy, moved: false, gw: g.gw, gh: g.gh };
        ui.dragging = true;
        suppressClick = true;
        try { screen.setPointerCapture(e.pointerId); } catch { /* older browsers */ }
        e.preventDefault();
        return;
      }
    }
  }
  // item drag-and-drop (mouse; touch drags run through the touch.ts hooks)
  if (e.pointerType === "mouse" && e.button === 0 && !ui.lookMode && !ui.split && !ui.inspect) {
    if (probeSlotDrag(s.x, s.y, false)) {
      suppressClick = true; // the item's click is resolved on release instead
      try { screen.setPointerCapture(e.pointerId); } catch { /* older browsers */ }
      return;
    }
    // ground items can be grabbed too: drag to another tile to push them
    // around (Tibia-style) or onto the bag panel to pick them up. A plain
    // click (no movement) walks over and picks up, resolved on release.
    if (probeGroundDrag(s.x, s.y, false)) {
      suppressClick = true;
      try { screen.setPointerCapture(e.pointerId); } catch { /* older browsers */ }
      return;
    }
  }
});
/* The wheel scrolls the container window under the pointer. */
screen.addEventListener("wheel", (e) => {
  if (assignSlot !== null) {
    // Modal: while the picker is up it takes the wheel, whatever is behind it.
    assignScroll = Math.max(0, assignScroll + (e.deltaY > 0 ? 1 : -1));
    e.preventDefault();
    return;
  }
  const s = toScreen(e);
  for (let i = ui.windows.length - 1; i >= 0; i--) {
    const win = ui.windows[i];
    const r = win.rect;
    if (!r) continue;
    if (!(s.x >= r.x && s.x < r.x + r.w && s.y >= r.y && s.y < r.y + r.h)) continue;
    /* One path for every kind of scrollable window. The panel that drew it
     * recorded how far it can go, so the wheel does not have to know whether
     * it is looking at a container grid or a sixty-line shop list. */
    const max = win.scrollMax ?? 0;
    if (max <= 0) return; // nothing hidden: let the page have the event
    const dir = e.deltaY > 0 ? 1 : -1;
    win.scroll = clamp((win.scroll ?? 0) + dir, 0, max);
    e.preventDefault();
    return;
  }
  /* Nothing under the pointer wanted it, so the COLUMN takes it — but only when the pointer is
   * actually over the column. */
  if (lastDock && lastDock.w > 0 && s.x >= lastDock.x && dockOverflow(lastDock) > 0) {
    scrollDock(lastDock, (e.deltaY > 0 ? 1 : -1) * Math.round(40 * scale));
    e.preventDefault();
  }
}, { passive: false });

/** Dragging the sidebar's scroll track. */
let dockDrag: { grabY: number; from: number } | null = null;

screen.addEventListener("pointermove", (e) => {
  if (assignDrag && assignBody) {
    const s = toScreen(e);
    const dy = s.y - assignDrag.grabY;
    /* Content follows the finger: drag UP and the list moves up, which means
     * the offset goes DOWN the list. The row height is the ruler, so a finger
     * travelling one row's worth of pixels moves the list by one row. */
    const rows = -dy / assignBody.rowH;
    const want = clamp(Math.round(assignDrag.from + rows), 0, assignBody.max);
    if (want !== assignScroll) assignScroll = want;
    /* A few pixels of slop before it counts as a drag, so a tap with a shaky
     * thumb still binds the row it landed on. */
    if (Math.abs(dy) > 4 * scale) assignDrag.moved = true;
    e.preventDefault();
    return;
  }
  if (dockDrag && lastDock) {
    const s = toScreen(e);
    /* The thumb travels the band while the content travels the overflow, so
     * a pixel of thumb is worth (overflow / band) pixels of content. Without
     * that ratio a long stack crawls and a short one bolts. */
    const band = Math.max(1, lastDock.stackBottom - lastDock.stackTop);
    const ratio = dockOverflow(lastDock) / band;
    setDockScroll(lastDock, dockDrag.from + (s.y - dockDrag.grabY) * ratio);
    e.preventDefault();
    return;
  }
  if (sizing) {
    const s = toScreen(e);
    /* Rounded, not truncated, so the edge feels stuck to the cursor rather
     * than lagging half a row behind it. */
    const delta = Math.round((s.y - sizing.gy) / sizing.rowPx);
    const want = clamp(sizing.rows + delta, 1, sizing.total);
    /* Dragged all the way open, the preference is cleared rather than pinned
     * at today's row count — so the window keeps following the container if
     * the pack is later swapped for a bigger one. */
    setPanelRows(sizing.kind, want >= sizing.total ? 0 : want);
    e.preventDefault();
    return;
  }
  if (itemDrag && !itemDrag.touch) {
    const s = toScreen(e);
    mouse.sx = s.x; mouse.sy = s.y;
    if (!itemDrag.active && Math.hypot(s.x - itemDrag.sx, s.y - itemDrag.sy) > 5 * scale) itemDrag.active = true;
    e.preventDefault();
    return;
  }
  if (hudDrag) {
    const s = toScreen(e);
    hudDrag.moved = true;
    moveHudGroup(hudDrag.id, s.x - hudDrag.dx, s.y - hudDrag.dy, screen.width, screen.height);
    e.preventDefault();
    return;
  }
  if (!drag) return;
  const s = toScreen(e);
  const dy = s.y - drag.gy;
  /* A window taller than its band is already filling it and clipped to it, so there is no
   * "somewhere else" to move it to — dragging it up and down IS scrolling it, and that is what the
   * gesture is wired to. */
  const over = drag.win.sheetOver ?? 0;
  if (deck.on && over > 0) {
    drag.win.sheetScroll = clamp(drag.oscroll - dy, 0, over);
    drag.win.offset.x = drag.ox + (s.x - drag.gx);
    e.preventDefault();
    return;
  }
  let nx = drag.ox + (s.x - drag.gx);
  let ny = drag.oy + dy;
  // keep at least a strip of the panel on screen so it stays grabbable
  const keep = 60 * scale;
  const left = clamp(drag.baseX + nx, keep - drag.w, screen.width - keep);
  const top = clamp(drag.baseY + ny, 0, screen.height - 20 * scale);
  nx = left - drag.baseX;
  ny = top - drag.baseY;
  drag.win.offset.x = nx;
  drag.win.offset.y = ny;
  e.preventDefault();
});
const endDrag = (): void => {
  if (sizing) { sizing = null; ui.dragging = false; return; }
  /* Dropped on the column: dock it. Only the title bar's own corner counts,
   * not the pointer — dragging by the right-hand end of a wide bar would
   * otherwise refuse to dock a window that is visibly over the column. */
  if (drag && DOCKABLE_PANELS.includes(drag.win.kind) && lastDock.w > 0) {
    const r = drag.win.rect;
    if (r && overDock(lastDock, r.x + r.w, r.y)) {
      drag.win.docked = true;
      drag.win.offset.x = 0;
      drag.win.offset.y = 0;
    }
  }
  drag = null;
  ui.dragging = false;
};
addEventListener("pointerup", (e) => {
  if (assignDrag) {
    /* The tap is handled here: pointerdown called preventDefault, which cancels the browser's own
     * click as well. */
    if (assignDrag.moved) {
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 0);
    } else {
      handleWorldTap(assignDrag.grabX, assignDrag.grabY);
    }
    assignDrag = null;
    return;
  }
  if (dockDrag) { dockDrag = null; ui.dragging = false; }
  if (hudDrag) {
    // tidy up: snap to a pixel grid, magnetize to nearby screen edges
    if (hudDrag.moved) {
      snapHudGroup(
        hudDrag.id, hudDrag.gw, hudDrag.gh, screen.width, screen.height,
        8 * scale, 16 * scale, 6 * scale,
      );
    }
    saveHudLayout();
    hudDrag = null;
    ui.dragging = false;
    setTimeout(() => { suppressClick = false; }, 0);
    return;
  }
  if (itemDrag && !itemDrag.touch) {
    const s = toScreen(e as PointerEvent);
    if (itemDrag.active) resolveItemDrop(s.x, s.y);
    else handleWorldTap(itemDrag.sx, itemDrag.sy); // no real drag → treat as a click
    itemDrag = null;
    // clear the click suppression after this gesture completes
    setTimeout(() => { suppressClick = false; }, 0);
  }
  endDrag();
});
addEventListener("pointercancel", () => { dockDrag = null; hudDrag = null; if (itemDrag && !itemDrag.touch) itemDrag = null; suppressClick = false; endDrag(); });

/** Someone in town says this, and the player answers (content/talks.ts). What
 *  they have been given already is not offered again. */
function talk(who: NpcKey, key: TalkKey): void {
  const line = TALKS[key];
  openDialogue({
    who, bodyKey: line.says,
    choices: line.answers.flatMap((a, i) => (a.gives && hasPiece(a.gives) ? [] : [{
      key: a.text,
      run: () => {
        if (a.gives) takeOffered(game, key, i);
        if (a.to) talk(who, a.to as TalkKey);
      },
    }])),
  });
}

/** Open a body, once it is the player's to open. */
function openBody(c: Corpse): void {
  if (!askToOpen(game, c)) return;
  ui.loot = c;
  openWindow("loot");
}

/** Open a corpse without letting go of what you are fighting. */
function lootKeepingAttack(c: Corpse): void {
  if (withinReach(game, c.x, c.y)) openBody(c);
  else {
    pendingLoot = c;
    P.dest = { x: c.x, y: c.y };
  }
  moveMarker = null;
}

/** Is this point on the figure standing there? */
function onBody(w: Vec, e: Vec, look: LookKey): boolean {
  const b = hitBox(look);
  return Math.abs(w.x - e.x) < b.half && w.y > e.y - b.up && w.y < e.y + b.down;
}

/** Something afloat under this point, or an obstacle that can be worked on. */
function useAt(world: World, w: Vec, reach: number): boolean {
  const d = world.passage?.drift.find((q) => Math.abs(q.x - w.x) < reach && Math.abs(q.y - w.y) < reach);
  if (d) {
    haul(game, d.id);
    return true;
  }
  const b = barrierAt(world, toTile(w.x), toTile(w.y));
  if (!b || (b.openS > 0 && b.kind !== "pillar")) return false;
  setTarget(game, { kind: "barrier", id: b.id });
  moveMarker = null;
  return true;
}

function worldClick(w: Vec): void {
  if (P.dead) return;
  const world = cw();
  // A finger is about a centimetre wide and a snake is eighteen pixels; the
  // exact hitboxes below are what a mouse deserves and what a thumb cannot
  // hit. See `forgivingTap`.
  if (touchUI && forgivingTap(world, w)) return;

  /* Bodies first, but only while you are already fighting: a body lies where its owner died, which
   * is where its friends still stand. */
  if (P.target?.kind === "mob") {
    for (const c of world.corpses) {
      if (Math.abs(w.x - c.x) < 20 && Math.abs(w.y - c.y) < 16) {
        lootKeepingAttack(c);
        return;
      }
    }
  }

  // monsters
  for (const m of world.monsters) {
    if (onBody(w, m, MONSTER_DEFS[m.kind].look)) {
      // clicking the monster you're already attacking STOPS the attack (Tibia-style toggle)
      if (setTarget(game, { kind: "mob", id: m.id }) === "marked") moveMarker = null;
      return;
    }
  }
  // dropped ground items — walk over and pick up (Tibia-style, no telekinesis).
  for (let i = world.ground.length - 1; i >= 0; i--) {
    const gi = world.ground[i];
    if (Math.abs(w.x - gi.x) < 18 && w.y > gi.y - 28 && w.y < gi.y + 8) {
      setTarget(game, { kind: "ground", id: gi.id });
      moveMarker = null;
      return;
    }
  }
  // corpses, for a player who is NOT mid-fight: marked and walked to like
  // anything else, which is what opens the window on arrival.
  for (const c of world.corpses) {
    if (Math.abs(w.x - c.x) < 20 && Math.abs(w.y - c.y) < 16) {
      setTarget(game, { kind: "corpse", id: c.id });
      moveMarker = null;
      return;
    }
  }
  // NPCs
  for (const n of world.npcs) {
    if (onBody(w, n, NPC_DEFS[n.key].look)) {
      // he stops and turns to face you — the request does that
      setTarget(game, { kind: "npc", id: n.id });
      moveMarker = null;
      return;
    }
  }
  // structures (dummy to hit, forge/chest to use).
  const s = structureUnder(world, w);
  if (s) {
    // re-clicking the dummy you're training on stops the attack (toggle)
    const kind = s.key === "dummy" || s.key === "range" ? "dummy" : "structure";
    if (setTarget(game, { kind, id: s.id }) === "marked") moveMarker = null;
    return;
  }
  if (useAt(world, w, isTouchDevice() ? 40 : 22)) return;
  // trees
  for (const tr of world.trees) {
    if (tr.stump) continue;
    const cx = tr.tx * TILE + TILE / 2;
    if (Math.abs(w.x - cx) < 16 && w.y > tr.ty * TILE + TILE - 54 && w.y < tr.ty * TILE + TILE + 4) {
      P.gather = { kind: "tree", obj: tr };
      P.target = null; P.dest = null; moveMarker = null; pendingLoot = null;
      return;
    }
  }
  // rocks
  for (const rk of world.rocks) {
    if (rk.depleted) continue;
    const cx = rk.tx * TILE + TILE / 2;
    const cy = rk.ty * TILE + TILE / 2;
    if (Math.abs(w.x - cx) < 16 && Math.abs(w.y - cy) < 16) {
      P.gather = { kind: "rock", obj: rk };
      P.target = null; P.dest = null; moveMarker = null; pendingLoot = null;
      return;
    }
  }
  // otherwise: walk there. Meant for a way in, a click beside it still finds it.
  const way = wayUnder(world, w);
  const r = way ? ((way.span - 1) * TILE) / 2 : 0;
  const to = way ? { x: clamp(w.x, way.x - r, way.x + r), y: clamp(w.y, way.y - r, way.y + r) } : { x: w.x, y: w.y };
  P.dest = to;
  P.target = null; P.gather = null; pendingLoot = null;
  moveMarker = { ...to, t: 0.5 };
}

/** The way in or out under a world point, give or take the edge of its picture. The
 *  sign over it counts too, and so do the rungs or the door on the wall behind it. */
function wayUnder(world: World, w: Vec): Portal | undefined {
  const by = touchUI ? 12 : 5;
  const on = world.portals.find((p) => {
    const half = (p.span * TILE) / 2 + by;
    return Math.abs(w.x - p.x) < half && Math.abs(w.y - p.y) < half;
  });
  if (on) return on;
  const wall = blockedAt(world, w.x, w.y);
  return world.portals.find((p) => {
    const above = p.y - (p.span * TILE) / 2 - w.y;
    if (above < 0 || Math.abs(w.x - p.x) > 18 || dist(P.x, P.y, p.x, p.y) > WAY_NEAR) return false;
    const to = leadsTo(p, world.key);
    return above < 32 || (wall && to && above < 2.5 * TILE && wayGoes(p, world.key, to) !== "down");
  });
}

/* ---------------- interaction ranges ---------------- */

/** Tap tolerance: on TOUCH, a tap that lands near something counts as a tap on it. */
function forgivingTap(world: World, w: Vec): boolean {
  const tx = toTile(w.x);
  const ty = toTile(w.y);
  /** Within one tile of the tap, in tile space. */
  const near = (ex: number, ey: number): boolean =>
    Math.abs(toTile(ex) - tx) <= 1 && Math.abs(toTile(ey) - ty) <= 1;
  /** Of the candidates that qualify, the one nearest the finger — and on a tie, the one on TOP. */
  const pick = <T extends { x: number; y: number }>(list: readonly T[]): T | null => {
    let best: T | null = null;
    let bestD = Infinity;
    for (const e of list) {
      if (!near(e.x, e.y)) continue;
      const d = dist(w.x, w.y, e.x, e.y);
      if (d <= bestD) { best = e; bestD = d; }
    }
    return best;
  };

  /* Bodies first while a fight is on: on touch this search runs before worldClick does. */
  if (P.target?.kind === "mob") {
    const lootable = pick(world.corpses);
    if (lootable) { lootKeepingAttack(lootable); return true; }
  }

  const m = pick(world.monsters.filter((x) => x.hp > 0));
  if (m) {
    // the creature already marked: the tap stops the attack (Tibia's toggle)
    if (setTarget(game, { kind: "mob", id: m.id }) === "marked") moveMarker = null;
    return true;
  }
  const gi = pick(world.ground);
  if (gi) {
    setTarget(game, { kind: "ground", id: gi.id });
    moveMarker = null;
    return true;
  }
  const c = pick(world.corpses);
  if (c) {
    // no fight on: mark and walk, like anything else. The loot-while-attacking
    // dance is handled at the top, where it belongs.
    setTarget(game, { kind: "corpse", id: c.id });
    moveMarker = null;
    return true;
  }
  const n = pick(world.npcs);
  if (n) {
    // he stops and turns to face you — the request does that
    setTarget(game, { kind: "npc", id: n.id });
    moveMarker = null;
    return true;
  }
  const gold = pick(world.structures.filter((s) => s.loose && thereStill(s)).map((s) => ({ ...structCenter(s), id: s.id })));
  if (gold) {
    setTarget(game, { kind: "structure", id: gold.id });
    moveMarker = null;
    return true;
  }
  return false;
}

/* ---------------- proximity panels (Tibia-style auto-close) ---------------- */

/**
 * Refresh the "someone is talking to me" hold. A townsperson is in conversation
 * while you hold them as a target OR while the window they opened is up — the
 * windows say whose they are by role. The hold runs out on its own once all of
 * that stops being true.
 */
function tickNpcTalk(world: World): void {
  const hold = (n: Npc | null | undefined): void => {
    if (n && world.npcs.includes(n)) n.talk = NPC_TALK_HOLD_S;
  };
  if (P.target?.kind === "npc") { const n = targetNpc(game); if (n) hold(n); }
  if (hasWindow("shop")) hold(ui.npc);
  if (hasWindow("tasks")) hold(world.npcs.find((n) => hasRole(n, "tasks")));
  if (hasWindow("wardrobe")) hold(world.npcs.find((n) => hasRole(n, "wardrobe")));
  if (hasWindow("exchange")) hold(world.npcs.find((n) => hasRole(n, "exchange")));
}

let proximityT = 0;
/** Close the loot and floor windows whose body or bag is gone. */
function sweepVanished(): void {
  const worlds = Object.values(game.worlds);
  const loot = ui.loot;
  if (loot && !worlds.some((w) => w.corpses.includes(loot))) {
    // a sheet pushed off a phone leaves its subject behind with no window;
    // that is simply forgotten, with no close sound for a window not there
    if (hasWindow("loot")) closeWindow("loot");
    else ui.loot = null;
  }
  const floor = ui.floor;
  if (floor && !worlds.some((w) => w.ground.includes(floor))) {
    if (hasWindow("floor")) closeWindow("floor");
    else ui.floor = null;
  }
}

/** Interaction panels stay open while dragging other windows around (Tibia-style — clicking
 *  elsewhere never closes them), but they DO close when the player walks away from their source. */
function tickProximityPanels(dt: number): void {
  sweepVanished();
  proximityT -= dt;
  if (proximityT > 0) return;
  proximityT = 0.25;
  const checks: ReadonlyArray<readonly [PanelKind, () => boolean]> = [
    ["forge", () => atWorkshop(game, "forge")],
    ["tower", () => atWorkshop(game, "tower")],
    ["stash", () => {
      const st = ui.stash;
      return !!st && aboard(game) && cw().structures.includes(st) && structInReach(game, st);
    }],
    ["shop", () => !!ui.npc && cw().npcs.includes(ui.npc) && nearNpc(game, (n) => n === ui.npc)],
    ["tasks", () => nearNpc(game, (n) => hasRole(n, "tasks"))],
    ["wardrobe", () => nearNpc(game, (n) => hasRole(n, "wardrobe"))],
    ["exchange", () => nearNpc(game, (n) => hasRole(n, "exchange"))],
    ["loot", () => !!ui.loot && cw().corpses.includes(ui.loot)
      && withinReach(game, ui.loot.x, ui.loot.y)],
    ["floor", () => !!ui.floor && cw().ground.includes(ui.floor)
      && withinReach(game, ui.floor.x, ui.floor.y)],
  ];
  for (const [kind, inRange] of checks) {
    if (hasWindow(kind) && !inRange()) {
      closeWindow(kind);
      flash("too far away", "#e0a06a");
    }
  }
  sweepContainerWindows();
}

/* What the tick (tick/tick.ts) needs from whoever holds the controls. */
const controls: TickControls = {
  axis: () => moveAxis(),
  reading: () => dialogueOpen(),
  arrive: (t) => { useArrived(t); },
};

function update(dt: number): void {
  const world = cw();
  // Clocks that run whatever the player is doing, death included.
  tickChat(dt);
  tickDialogue(dt);
  // mid-fight loot walk: the corpse clicked during combat pops open the
  // moment we're in range (or is forgotten if it despawned / got looted away)
  if (pendingLoot) {
    if (!world.corpses.includes(pendingLoot)) pendingLoot = null;
    else if (withinReach(game, pendingLoot.x, pendingLoot.y)) {
      openBody(pendingLoot);
      pendingLoot = null;
      P.dest = null;
    }
  }
  const tick = tickGame(game, dt, controls);
  // steering by hand drops the body we were walking over to loot
  if (tick.steered) pendingLoot = null;

  // what only the eye sees: numbers, sparks, spells and auras
  updateFx(dt);
  updateSpellFx(dt);
  tickAuraFx(dt);
  if (tick.dead) return;

  // structure anim
  for (const s of world.structures) { s.anim = (s.anim ?? 0) + dt; if (s.hurtT) s.hurtT = Math.max(0, s.hurtT - dt); }

  // arrows in flight (cosmetic — the hit already landed when fired)
  for (let i = world.shots.length - 1; i >= 0; i--) {
    const sh = world.shots[i];
    sh.p += dt / sh.dur;
    if (sh.p >= 1) world.shots.splice(i, 1);
  }

  // a pad that carried the player this frame left them on another map: the
  // minimap catches up on the next one
  if (cw() === world) revealMinimap(world, P.tx, P.ty);
  tickNpcTalk(world);
  setAmbient(ambientFor(world.key));
  const place = placeOf(world.key);
  hearSky(skyOver(place), sinceLightning(place));
  tickProximityPanels(dt);
  if (moveMarker) { moveMarker.t -= dt; if (moveMarker.t <= 0) moveMarker = null; }

  // autosave every 5s
  saveTimer += dt;
  if (saveTimer > 5) { saveTimer = 0; saveGame(game); }
}

/** Mark the nearest creature, or let the current mark go (intents/target.ts).
 *  Picking one forgets a body the player was walking over to loot. */
function attackNearest(): void {
  if (targetNearest(game) === "marked") pendingLoot = null;
}

/** The player has walked up to something that is USED rather than fought — the tick says so
 *  (`TickControls.arrive`) and lets go of the mark right after. */
function useArrived(t: Target): void {
  if (t.kind === "corpse") {
    const c = targetCorpse(game, t);
    if (c) openBody(c);
  } else if (t.kind === "ground") {
    /* A container on the floor opens; anything else is picked up. */
    const gi = targetGround(game, t);
    if (gi) {
      if (isContainer(gi.kind)) { ui.floor = gi; openWindow("floor"); }
      else pickupGround(game, gi);
    }
  } else if (t.kind === "npc") {
    const n = targetNpc(game, t);
    if (!n) return;
    const def = NPC_DEFS[n.key];
    switch (def.role) {
      case "shop": ui.npc = n; ui.shopTab = "buy"; openWindow("shop"); break;
      case "tasks": openWindow("tasks"); break;
      case "wardrobe": openWindow("wardrobe"); break;
      case "exchange": openWindow("exchange"); break;
      case "talk": talk(n.key, def.talk); break;
      case "forge": case "tower": case "ship": openWindow(def.role); break;
    }
  } else if (t.kind === "structure") {
    const st = targetStruct(game, t);
    if (!st) return;
    if (st.key === "forge") openWindow("forge");
    else if (st.key === "tower") openWindow("tower");
    else if (st.key === "chest" || st.key === "depot") { ui.stash = st; openWindow("stash"); }
    else if (st.key === "treasure") openTreasure(game, st);
  } else if (t.kind === "barrier") {
    const b = targetBarrier(game, t);
    if (b) useBarrier(game, b);
  }
}

/* ---------------- render ---------------- */

/** What the player's own hands add to the picture of the world. */
function marks(): Marks {
  const at = { x: mouse.sx / vScale + cam.x, y: mouse.sy / vScale + cam.y };
  let placing: Marks["placing"] = null;
  if (ui.placing && onHome(game)) {
    const n = STRUCTS[ui.placing].single ? 1 : 2;
    // A finger does not hover: only the square it parked the ghost on shows.
    if (placeGhost) placing = { key: ui.placing, moving: ui.moving, ...placeGhost };
    else if (!isTouchDevice()) {
      placing = { key: ui.placing, moving: ui.moving, tx: Math.round(at.x / TILE - n / 2), ty: Math.round(at.y / TILE - n / 2) };
    }
  }
  return { placing, open: hasWindow("stash") ? ui.stash : null, aiming: aimPending ? { kind: aimPending, ...at } : null, walk: moveMarker };
}

function render(): void {
  /* The player is always in the middle of what can be SEEN of the map: the
   * thumb deck covers the bottom and the strip the right edge. At the edge of a
   * map the world simply runs out, into sea or into the dark. */
  cam.x = P.x - VW * mapFocusFracX(deck, screen.width, stripWidth());
  cam.y = P.y - VH * mapFocusFrac(deck, screen.height);
  drawWorld({ ctx: vctx, cam, w: VW, h: VH, now: performance.now() / 1000 }, game, marks());

  // scale up to screen
  sctx.drawImage(view, 0, 0, VW, VH, 0, 0, screen.width - sidebarW, screen.height);

  // HUD + panels (screen space). One UI everywhere: desktop uses the
  // same customizable HUD and panel sizing as mobile; each panel still
  // auto-shrinks per window if it would spill off-screen.
  const hud: HudCtx = {
    ctx: sctx, scale,
    screenW: screen.width, screenH: screen.height, touch: touchUI,
    touchInput: isTouchDevice(),
    sidebarW,
    // the phone's top strip draws vitals, purse, location and minimap itself
    fixedChrome: deck.on,
    contentTop: deck.mapTop,
    contentBottom: sidebarW ? hotbarTop() : screen.height,
  };
  const dock = dockLayout(screen.width, screen.height, dockUnit, sidebarW > 0);
  lastDock = dock;
  drawHud(hud, game, P);
  /* The floating layout's battle mark, straight after the location
   * line at the top left. The column and the phone strip draw their own. */
  if (!sidebarW && !deck.on && logoutBlocked(P.dead)) {
    const z = zoneLine(hud, game);
    sctx.font = hudFont(z.size);
    const box = Math.round(z.size * 1.6);
    drawSquareIcon(sctx, "battle", z.x + sctx.measureText(z.text).width + Math.round(z.size * 0.5),
      z.y - box / 2, box, box, false, undefined, 1);
  }
  hotspots = [];
  itemSlots = [];
  drawChatLog();
  if (dock.w > 0) drawSidebar(hud, dock);
  /* On a big screen the windows lie over the buttons. A phone's deck is the edge of
   * its screen, and comes after them. */
  if (!deck.on) drawControls();
  for (const win of ui.windows) { win.rect = null; win.titleBar = null; win.resizeBar = null; }
  const sideStrip = activeStrip();
  const sheeted = ui.windows.length - (sideStrip ? 1 : 0);
  drawPanels({
    hud, ui, game, player: P, mouse, act, hotspots, itemSlots, dock, strip: sideStrip,
    sheets: deck.on ? sheetSlots(deck, sheeted, stripWidth()) : null,
    sheetBand: deck.on ? sheetBand(deck) : null,
  });
  if (!isTouchDevice() && !itemDrag?.active && !ctxMenu && !ui.split && !ui.inspect && assignSlot === null && !dialogueOpen()) {
    const over = (r: { x: number; y: number; w: number; h: number }): boolean => hoverAt(r.x, r.y, r.w, r.h);
    const slot = [...itemSlots].reverse().find((r) => r.n > 0 && over(r));
    const bound = !pointInOpenPanel(mouse.sx, mouse.sy) && actionSlotRects.find(over);
    const key = bound ? actionSlots[bound.i] : null;
    const kind = slot?.kind ?? (key?.type === "crystal" ? key.item : null);
    if (kind) drawTooltip(hud, kind, mouse.sx, mouse.sy);
  }
  drawContextMenu();
  updateCursor();
  // ghost of the item being dragged, following the cursor
  if (itemDrag && itemDrag.active) {
    const spr = itemSprite(itemDrag.kind);
    const gw = iconW(spr, 2 * scale);
    const gh = iconH(spr, 2 * scale);
    sctx.imageSmoothingEnabled = false;
    sctx.globalAlpha = 0.85;
    sctx.drawImage(spr, Math.round(mouse.sx - gw / 2), Math.round(mouse.sy - gh / 2), gw, gh);
    sctx.globalAlpha = 1;
    if (itemDrag.n > 1 && itemDrag.ref) {
      const dn = currentN(itemDrag.ref, itemDrag.index);
      ink(`${dn}`, mouse.sx + gw / 2, mouse.sy + gh / 2 - 3 * scale, 7 * scale, "#ffe9a8", "right", "#000");
    }
  }
  if (deck.on) drawControls();
  drawJoystick(sctx);
  drawAssignPicker();
  /* Last, so it lies over everything. */
  drawDialogue(hud, deck.on ? sheetBand(deck) : null, mouse);
}

/** The buttons and shortcuts. Everything the edit toolbar registers is marked, so the
 *  picker's scrim cannot swallow it. */
function drawControls(): void {
  const first = hotspots.length;
  drawTouchControls();
  if (hudEditing()) for (let i = first; i < hotspots.length; i++) hotspots[i].editBar = true;
}

/** On-screen buttons (panel toggles + action crystals) for touch. */
let touchButtons: { x: number; y: number; w: number; h: number }[] = [];

/** Writing on a control, its capitals centred on the point. */
function ink(
  str: string, x: number, y: number, size: number, color: string,
  align: CanvasTextAlign = "center", shade = "rgba(0,0,0,.6)",
): void {
  sctx.font = hudFont(size);
  write(sctx, str, x, y, letters(size), color, align, shade);
}

/** The colour of what is written on a button. */
const inkOf = (on: boolean): string => (on ? CHROME.goldText : "#e9e2c8");

function tButton(x: number, y: number, s: number, label: string, icon: ControlIcon, on: boolean, fn: () => void): void {
  buttonBox(sctx, x, y, s, s, scale, { on });
  drawSquareIcon(sctx, icon, x, y, s, s * 0.86, on, undefined, 0.8);
  ink(label, x + s / 2, y + s * 0.8, s * 0.2, inkOf(on));
  hotspots.push({ x, y, w: s, h: s, fn });
  touchButtons.push({ x, y, w: s, h: s });
}

/** Tap an action slot: bind it in edit mode, otherwise trigger it. */
function slotTap(i: number): void {
  if (hudEditing()) { assignSlot = i; assignScroll = 0; beep(360, 0.05, "sine", 0.04); }
  else useAction(i);
}

/** A flat rectangular HUD button with a single label. Registers a hotspot. */
function hudBtn(
  x: number, y: number, w: number, h: number, label: string, on: boolean, fn: () => void,
  /** Drawn dim, still pressable, and its handler is expected to say WHY. */
  dim = false,
): void {
  buttonBox(sctx, x, y, w, h, scale, { on, off: dim });
  ink(label, x + w / 2, y + h / 2, h * 0.42, dim ? "rgba(233,226,200,.4)" : inkOf(on));
  hotspots.push({ x, y, w, h, fn });
  touchButtons.push({ x, y, w, h });
}

/** Bow in hand, or the blade: what the quick swap puts there next. */
const swapsTo = (): "sword" | "bow" => (P.eq.weapon && ITEMS[P.eq.weapon].bow ? "sword" : "bow");

/** The quick swap: the weapon it brings, and its name where there is room for one. */
function drawSwap(x: number, y: number, w: number, h: number, S: number, fn: () => void): void {
  const to = swapsTo();
  buttonBox(sctx, x, y, w, h, S, {});
  const size = h * 0.42;
  sctx.font = hudFont(size);
  const word = to === "bow" ? "BOW" : "MELEE";
  const wide = sctx.measureText(word).width;
  const icon = Math.max(ICON_SRC, Math.floor((h * 0.86) / ICON_SRC) * ICON_SRC);
  const gap = Math.round(icon * 0.3);
  const both = icon + gap + wide;
  if (both < w - 4 * S) {
    const left = Math.round(x + (w - both) / 2);
    drawControlIcon(sctx, to, left, Math.round(y + (h - icon) / 2), icon, false);
    ink(word, left + icon + gap, y + h / 2, size, "#e9e2c8", "left");
  } else drawControlIcon(sctx, to, Math.round(x + (w - icon) / 2), Math.round(y + (h - icon) / 2), icon, false);
  hotspots.push({ x, y, w, h, fn });
  touchButtons.push({ x, y, w, h });
}

/** One action slot (crystal / swap / empty) in the mobile action bar. */
function drawActionSlot(i: number, x: number, y: number, w: number, h: number): void {
  const slot = actionSlots[i];
  const ctx = sctx;
  const editing = hudEditing();
  /* The slot is captioned with the KEY that fires it, not its ordinal. */
  const key = spellKeyLabel(i);
  const charges = slot?.type === "crystal" ? bagCount(P.bag, slot.item) : 0;
  const usable = slot?.type === "swap" || charges > 0;
  /* An UNBOUND slot is drawn down to a shadow, not merely darker. */
  const was = ctx.globalAlpha;
  if (!slot && !editing) ctx.globalAlpha = was * 0.5;
  slotCell(ctx, x, y, w, h, scale, {
    accent: editing ? "#8ab6ff" : undefined, rarity: editing ? "blue" : undefined,
    hover: !editing && !!slot && mouse.sx >= x && mouse.sx < x + w && mouse.sy >= y && mouse.sy < y + h,
  });
  const small = h * 0.2;
  const inset = Math.round(h * 0.1);
  if (slot) {
    ctx.globalAlpha = was * (usable ? 1 : 0.4); // out of charges: dimmed, not hidden
    if (slot.type === "crystal") {
      const spr = itemSprite(slot.item);
      const painted = !!pieceInfo(`item-${dashed(slot.item)}`);
      /* Its own picture speaks for itself; under a drawn one stands a name. */
      const room = Math.min(w, h) * (painted ? 0.9 : 0.5);
      const zoom = Math.max(room < spr.width ? room / spr.width : 1, Math.floor(room / Math.max(spr.width, spr.height)));
      const iw = Math.round(spr.width * zoom);
      const ih = Math.round(spr.height * zoom);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(spr, Math.round(x + (w - iw) / 2), Math.round(y + (painted ? (h - ih) / 2 : h * 0.16)), iw, ih);
      if (!painted) ink(ITEMS[slot.item].name.split(" ")[0], x + w / 2, y + h * 0.72, small, "#e9e2c8");
    } else {
      const size = Math.max(ICON_SRC, Math.floor((Math.min(w, h) * 0.7) / ICON_SRC) * ICON_SRC);
      drawControlIcon(ctx, swapsTo(), Math.round(x + (w - size) / 2), Math.round(y + (h - size) / 2), size, false);
    }
    ctx.globalAlpha = was;
  } else if (editing) ink("+", x + w / 2, y + h / 2, h * 0.36, "#8ab6ff");
  /* The cooldown: a shade that lifts by eighths, so you can see which slots are ready. */
  if (slot?.type === "crystal") {
    const frac = cooldownFrac(slot.item);
    if (frac > 0) {
      if (!cooldownShade(ctx, x, y, w, h, frac)) {
        ctx.fillStyle = "rgba(10,14,22,.62)";
        ctx.fillRect(x + 1, y + 1, w - 2, Math.round((h - 2) * frac));
      }
      const left = crystalCooldownLeft(slot.item);
      ink(left >= 1 ? `${Math.ceil(left)}` : left.toFixed(1), x + w / 2, y + h / 2, h * 0.3, "#fff3c8", "center", "#000");
    }
  }
  if (!slot && !editing) ctx.globalAlpha = was * 0.6;
  if (isTouchDevice()) { /* a finger has no F-keys */ }
  else ink(key, x + inset, y + inset + small * 0.36, small, usable ? "#cfd3a8" : "#8a8f7c", "left");
  ctx.globalAlpha = was; // …but the HOTSPOT is full strength: an empty slot is still bindable
  if (slot?.type === "crystal") {
    ink(`${charges}`, x + w - inset, y + h - inset - small * 0.36, small, charges ? "#ffe9a8" : "#a89a86", "right", "#000");
  }
  const idx = i;
  hotspots.push({ x, y, w, h, fn: () => slotTap(idx) });
  touchButtons.push({ x, y, w, h });
  actionSlotRects.push({ i: idx, x, y, w, h });
}

/** The docked column: Tibia's fixed order, top to bottom: minimap, status bar, controls — then open
 *  containers stack below, drawn by drawPanels off the same DockLayout. */
function drawSidebar(h: HudCtx, d: DockLayout): void {
  const ctx = sctx;
  const S = d.s;
  const bar = Math.round(BLOCK_BAR * S);

  // The column is one long window, and its blocks are what is in it.
  if (!part(ctx, "ui-window", d.x, 0, d.w, h.screenH, frameZoom(S))) {
    ctx.fillStyle = CHROME.plate;
    ctx.fillRect(d.x, 0, d.w, h.screenH);
    ctx.fillStyle = CHROME.panelEdge;
    ctx.fillRect(d.x, 0, Math.max(1, Math.round(S)), h.screenH);
  }

  const header = (b: DockBlock, label: string): void => {
    const r = d.blocks[b];
    titleBar(ctx, d.innerX, r.y, d.innerW, bar, S);
    hudText(h, label, d.innerX + 6 * S, r.y + bar / 2 - 1, 9 * S, CHROME.goldText, "left", true);
    if (!smallPicture(ctx, r.collapsed ? "ui-unfold" : "ui-fold", d.innerX + d.innerW - bar - 1, r.y, bar)) {
      hudText(h, r.collapsed ? "\u25B8" : "\u25BE", d.innerX + d.innerW - 5 * S, r.y + bar / 2, 7 * S, CHROME.gold, "right", true);
    }
    hotspots.push({ x: d.innerX, y: r.y, w: d.innerW, h: bar, fn: () => toggleBlock(b) });
    touchButtons.push({ x: d.innerX, y: r.y, w: d.innerW, h: bar });
  };

  header("minimap", "MAP");
  /* The gear: OPTIONS rides on the map's own bar, left of its fold
   * arrow — the column has no spare row, and this is where Tibia keeps its
   * options too. Pushed after the bar's hotspot, so it wins inside its box. */
  {
    const r = d.blocks.minimap;
    const gw = bar;
    const gx = d.innerX + d.innerW - 2 * bar - Math.round(4 * S);
    drawSquareIcon(ctx, "options", gx, r.y, gw, bar, hasWindow("options"), undefined, 1);
    hotspots.push({ x: gx, y: r.y, w: gw, h: bar, fn: () => togglePanel("options") });
    touchButtons.push({ x: gx, y: r.y, w: gw, h: bar });
  }
  {
    const r = d.blocks.minimap;
    if (!r.collapsed) {
      drawMinimapAt({ ...h, scale: S }, game, P, d.innerX, r.bodyY, d.innerW, r.bodyH);
      hotspots.push({
        x: d.innerX, y: r.bodyY, w: d.innerW, h: r.bodyH,
        fn: (sx, sy) => walkToMinimapPoint(sx, sy, d.innerX, r.bodyY, d.innerW, r.bodyH),
      });
    }
  }

  header("status", "STATUS");
  /* The battle mark sits left of the fold arrow, so a folded STATUS still shows it. */
  if (logoutBlocked(P.dead)) {
    drawSquareIcon(ctx, "battle", d.innerX + d.innerW - 2 * bar - Math.round(4 * S), d.blocks.status.y,
      bar, bar, false, undefined, 1);
  }
  {
    const r = d.blocks.status;
    if (!r.collapsed) {
      const goldH = Math.round(GOLD_ROW_H * S);
      drawGoldTP(h, P, d.innerX, r.bodyY, d.innerW, goldH, S);
      drawVitals(h, P, d.innerX, r.bodyY + goldH, S * VITALS_FIT, false);
    }
  }

  header("controls", "CONTROLS");
  // The block's CONTENTS are drawn later, from drawTouchControls: the action
  // slots register into lists that it clears, so drawing them here would have
  // them wiped in the same frame.
}

/** Is the mouse over this? A finger is never over anything. */
const hoverAt = (x: number, y: number, w: number, h: number): boolean =>
  !isTouchDevice() && mouse.sx >= x && mouse.sx < x + w && mouse.sy >= y && mouse.sy < y + h;

/** The panel buttons, action slots and weapon swap, living in the column. */
function drawDockControls(d: DockLayout, top: number): void {
  const S = d.s;
  const gap = Math.round(4 * S);

  /* First the panel buttons, as PICTURES. */
  const bw = (d.innerW - gap * (BTN_COLS - 1)) / BTN_COLS;
  const bh = Math.round(BTN_ROW_H * S);
  DECK_TABS.forEach((panel, i) => {
    const bx = d.innerX + (i % BTN_COLS) * (bw + gap);
    const by = top + Math.floor(i / BTN_COLS) * (bh + gap);
    const on = panelOn(panel);
    if (panel === "bag") bagButtons.push({ x: bx, y: by, w: bw, h: bh });
    buttonBox(sctx, bx, by, bw, bh, S, { on, hover: hoverAt(bx, by, bw, bh) });
    /* Snapped to a whole multiple of the 16px source grid — see `drawSquareIcon`. */
    drawSquareIcon(sctx, panel, bx, by, bw, bh, on, undefined, 0.86, on ? 1 : 0);
    hotspots.push({ x: bx, y: by, w: bw, h: bh, fn: () => togglePanel(panel) });
    touchButtons.push({ x: bx, y: by, w: bw, h: bh });
  });

  /* Then the three combat controls, side by side — quick weapon swap, chase/stand, and whether
   * other PLAYERS are fair game. */
  const wy = top + BTN_ROWS * (bh + gap);
  const wh = Math.round(SWAP_H * S);
  /* Square, and sized off the row's own height so the pair cannot drift out
   * of proportion if SWAP_H ever moves. */
  const sq = wh;
  const swapW = Math.max(1, d.innerW - 2 * (sq + gap));
  drawSwap(d.innerX, wy, swapW, wh, S, () => swapWeapon(game));

  /* Chase is a STATE, not an action, so unlike the swap it stays lit while on — the player has to
   * be able to answer "am I following?" without pressing anything. */
  const cx = d.innerX + swapW + gap;
  const chase = chasing();
  buttonBox(sctx, cx, wy, sq, wh, S, { on: chase, hover: hoverAt(cx, wy, sq, wh) });
  drawSquareIcon(sctx, chase ? "chase" : "stand", cx, wy, sq, wh, chase);
  hotspots.push({ x: cx, y: wy, w: sq, h: wh, fn: () => toggleChase() });
  touchButtons.push({ x: cx, y: wy, w: sq, h: wh });

  /* …and the white skull: do I mean to fight other people? */
  const px = cx + sq + gap;
  const armed = pvpArmed();
  buttonBox(sctx, px, wy, sq, wh, S, { on: armed, hover: hoverAt(px, wy, sq, wh) });
  skullButtonIcon(sctx, px, wy, sq, wh, armed);
  hotspots.push({ x: px, y: wy, w: sq, h: wh, fn: () => togglePvpSwitch() });
  touchButtons.push({ x: px, y: wy, w: sq, h: wh });

  /* Last: mark, chat, edit — the three the phone deck grew and the column
   * did not. Thirds rather than halves because none of them needs a word
   * longer than four letters, and a fourth row would cost another container. */
  const ry = wy + wh + gap;
  const third = Math.round((d.innerW - gap * 2) / 3);
  const marked = P.target?.kind === "mob";
  buttonBox(sctx, d.innerX, ry, third, wh, S, { on: marked, hover: hoverAt(d.innerX, ry, third, wh) });
  drawSquareIcon(sctx, "battle", d.innerX, ry, third, wh, marked, undefined, 0.7);
  hotspots.push({ x: d.innerX, y: ry, w: third, h: wh, fn: () => attackNearest() });
  touchButtons.push({ x: d.innerX, y: ry, w: third, h: wh });

  const chx = d.innerX + third + gap;
  const chatOn = chatInput().isOpen();
  buttonBox(sctx, chx, ry, third, wh, S, { on: chatOn, hover: hoverAt(chx, ry, third, wh) });
  ink("CHAT", chx + third / 2, ry + wh / 2, wh * 0.42, inkOf(chatOn));
  /* Unread rides here on the desktop, where there is no reveal button to hang
   * it on — same pip, same rule: only a person speaking lights it. */
  unreadPip(sctx, chx + third, ry, wh);
  hotspots.push({ x: chx, y: ry, w: third, h: wh,
    fn: () => { if (chatInput().isOpen()) closeChat(); else openChat(); } });
  touchButtons.push({ x: chx, y: ry, w: third, h: wh });

  const ex = chx + third + gap;
  const editing = hudEditing();
  buttonBox(sctx, ex, ry, third, wh, S, { on: editing, hover: hoverAt(ex, ry, third, wh) });
  ink(editing ? "DONE" : "EDIT", ex + third / 2, ry + wh / 2, wh * 0.42, inkOf(editing));
  hotspots.push({ x: ex, y: ry, w: third, h: wh, fn: () => {
    toggleHudLock();
    flash(hudLocked() ? "slots locked" : "click a slot to bind it", "#8ab6ff");
  } });
  touchButtons.push({ x: ex, y: ry, w: third, h: wh });
}

/** Height of a hotbar slot, in HUD design units. */
const HOTBAR_SLOT = 30;

/** Slots per row on a desktop hotbar. */
const HOTBAR_ROW_MAX = 12;

/** Rows of shortcuts on a big screen. */
const hotbarRows = (): number => Math.max(1, Math.ceil(actionSlotCount() / HOTBAR_ROW_MAX));

/** Where the row of shortcuts begins, on a big screen. */
function hotbarTop(): number {
  return Math.round(screen.height - (hotbarRows() * (HOTBAR_SLOT + 4) + 8) * scale);
}

/** The action bar, across the foot of the map. */
function drawHotbar(): void {
  const S = scale;
  const slot = HOTBAR_SLOT * S;
  const gap = 4 * S;
  const n = actionSlotCount();
  /* Split into EVEN rows rather than filling twelve and leaving a stub. */
  const rows = hotbarRows();
  const perRow = Math.ceil(n / rows);
  const mapW = screen.width - sidebarW;
  const bottom = Math.round(screen.height - slot - 8 * S);
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / perRow);
    const col = i % perRow;
    /* How many are actually on THIS row — the last one may be short by one
     * when the count does not divide evenly — so each row centres on itself
     * instead of hanging off the left. */
    const inRow = Math.min(perRow, n - row * perRow);
    const total = inRow * slot + (inRow - 1) * gap;
    const x0 = Math.round((mapW - total) / 2);
    /* Rows stack UPWARD: the bottom row keeps the line the bar has always
     * been on, so adding a row moves nothing the hand already knows. */
    drawActionSlot(i, x0 + col * (slot + gap),
      bottom - (rows - 1 - row) * (slot + gap), slot, slot);
  }
}

/** Edit-mode outline + a drag handle (grip) for a movable HUD group. */
function drawGroupGrip(id: HudGroup, gx: number, gy: number, gw: number, gh: number): void {
  const ctx = sctx;
  ctx.strokeStyle = "rgba(138,182,255,.9)";
  ctx.lineWidth = Math.max(1, scale);
  ctx.setLineDash([4 * scale, 3 * scale]);
  ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
  ctx.setLineDash([]);
  const bs = clamp(Math.min(screen.width, screen.height) * 0.115, 54, 132);
  const w = Math.min(gw, bs * 0.9);
  const h = bs * 0.34;
  let y = gy - h - 3 * scale;
  if (y < 2 * scale) y = gy + gh + 3 * scale;
  ctx.fillStyle = "rgba(138,182,255,.92)";
  ctx.fillRect(gx, y, w, h);
  ctx.fillStyle = "#0d1622";
  for (let d = 0; d < 3; d++) ctx.fillRect(gx + w / 2 - 6 * scale + d * 5 * scale, y + h / 2 - 0.5 * scale, 3 * scale, scale);
  hudGrips.push({ id, x: gx, y, w, h, gx, gy, gw, gh });
}

/** Lengthen or shorten the hotbar by one row. */
function stepHotkeyRows(delta: -1 | 1): void {
  if (!(delta < 0 ? removeActionSlots() : addActionSlots())) {
    flash(delta < 0 ? `${ACTION_SLOTS_MIN} is the fewest` : `${ACTION_SLOTS_MAX} is the most`,
      "#e0a06a");
    return;
  }
  resize();          // the deck measures its slots there, not per frame
  saveGame(game);
  flash(`${actionSlotCount()} hotkeys`, "#8ab6ff");
}

/** Action-slot rects this frame (mouse right-click = open the rebind picker). */
let actionSlotRects: { i: number; x: number; y: number; w: number; h: number }[] = [];

/** A thin bar for the phone's status strip: sunk frame, fill, gloss. */
function deckBar(kind: BarKind, x: number, y: number, w: number, h: number, frac: number, fg: string, bg: string): void {
  const ctx = sctx;
  barBox(ctx, kind, x, y, w, h, frac, () => {
    sunkenBox(ctx, x, y, w, h, bg, "#05100e", "#40605a", scale);
    const fill = Math.round((w - 2) * clamp(frac, 0, 1));
    ctx.fillStyle = fg;
    ctx.fillRect(Math.round(x + 1), Math.round(y + 1), fill, Math.round(h - 2));
    ctx.fillStyle = "rgba(255,255,255,.18)";
    ctx.fillRect(Math.round(x + 1), Math.round(y + 1), fill, Math.ceil((h - 2) / 3));
  });
}

/** The unit the phone's own buttons are drawn in: a fingertip is 32 of a frame's pixels. */
const deckUnit = (d: MobileLayout): number => d.u / 44;

/** The portrait-phone deck. See ui/mobile.ts for why it is shaped like this. */
function drawDeck(): void {
  const ctx = sctx;
  const d = deck;
  const u = d.u;
  const h: HudCtx = {
    ctx, scale, screenW: screen.width, screenH: screen.height,
    touch: true, touchInput: isTouchDevice(),
  };
  const hair = Math.max(1, Math.round(u * 0.025));

  // --- plates. Opaque, because a translucent one still reads as world -------
  ctx.fillStyle = CHROME.plate;
  ctx.fillRect(0, 0, screen.width, d.topH);
  const edge = "#8a6a26";
  if (d.landscape) {
    /* Sideways the chrome runs down the sides, so the map keeps the full height
     * it has — the axis this orientation is short of. */
    ctx.fillRect(0, d.topH, d.mapLeft, screen.height - d.topH);
    ctx.fillRect(d.mapRight, d.topH, screen.width - d.mapRight, screen.height - d.topH);
    ctx.fillStyle = edge;
    ctx.fillRect(0, d.topH - hair, screen.width, hair);
    ctx.fillRect(d.mapLeft - hair, d.topH, hair, screen.height - d.topH);
    ctx.fillRect(d.mapRight, d.topH, hair, screen.height - d.topH);
  } else {
    ctx.fillRect(0, d.deckY, screen.width, screen.height - d.deckY);
    ctx.fillStyle = edge;
    ctx.fillRect(0, d.topH - hair, screen.width, hair);
    ctx.fillRect(0, d.deckY, screen.width, hair);
  }
  ctx.textBaseline = "middle";

  // --- info row: where you are, whether you may leave, and how rich -------
  const zone = whereText(game);
  /* The battle mark follows the location. Its room is held back from
   * the label whether or not a fight is on: a label that shrank the moment a
   * creature swung would be the strip flinching mid-fight. */
  const markBox = Math.round(u * 0.42);
  const zoneW = Math.max(1, zoneEnd(d) - d.info.x - markBox - d.gap);
  hudText(h, zone, d.info.x, d.info.y + d.info.h / 2, u * 0.27, "#cfe8d2", "left", true, zoneW);
  if (logoutBlocked(P.dead)) {
    ctx.font = hudFont(u * 0.27);
    const shown = Math.min(ctx.measureText(zone).width, zoneW);
    drawSquareIcon(ctx, "battle", d.info.x + shown + d.gap, d.info.y + (d.info.h - markBox) / 2,
      markBox, markBox, false, undefined, 1);
  }
  const tp = `TP ${P.taskPoints}`;
  hudText(h, tp, d.purse.x + d.purse.w, d.purse.y + d.purse.h / 2, u * 0.25, "#9ad0ff", "right", true);
  ctx.font = hudFont(u * 0.25);
  const tpW = ctx.measureText(tp).width + u * 0.4;
  const coin = itemSprite("goldCoin");
  const cs = Math.max(1, Math.round(u * 0.3));
  const cw2 = iconW(coin, cs / coin.height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(coin, Math.round(d.purse.x), Math.round(d.purse.y + (d.purse.h - cs) / 2), cw2, cs);
  hudText(h, `${P.gold}`, d.purse.x + cw2 + u * 0.12, d.purse.y + d.purse.h / 2,
    u * 0.27, "#f3eedd", "left", true, d.purse.w - cw2 - tpW - u * 0.2);

  // --- vitals: the two numbers you actually watch, HP and how full you are --
  const cap = carryCap(P);
  const used = Math.round(carriedWeight(P));
  /** One labelled bar. Both orientations want the same thing in a different box. */
  const vbar = (
    kind: BarKind, bx: number, by: number, bwid: number, bhi: number,
    frac: number, label: string, fg: string, bg: string, col: string, bold: boolean,
  ): number => {
    const labW = Math.round(u * 1.5);
    const inner = Math.max(1, bwid - labW);
    deckBar(kind, bx, by, inner, bhi, frac, fg, bg);
    hudText(h, label, bx + bwid, by + bhi / 2, u * 0.24, col, "right", bold, labW - u * 0.1);
    return by + bhi / 2;
  };
  let hpMid: number;
  if (d.landscape) {
    /* Shoulder to shoulder. Sideways there is width for both on the one row,
     * and that row is the whole of the status chrome — three stacked rows would
     * spend the axis this orientation cannot spare. */
    const half = Math.floor((d.vitals.w - d.gap * 2) / 2);
    const bh = Math.round(d.vitals.h * 0.62);
    const by = d.vitals.y + Math.round((d.vitals.h - bh) / 2);
    hpMid = vbar("life", d.vitals.x, by, half, bh, P.hp / P.maxhp,
      `${Math.ceil(P.hp)}/${P.maxhp}`, "#e1483b", "#5d1a14", "#ffd9d4", true);
    vbar("load", d.vitals.x + half + d.gap * 2, by, d.vitals.w - half - d.gap * 2, bh, used / cap,
      `${used}/${cap}`, used >= cap ? "#e06a4a" : "#caa15a", "#3a3222",
      used >= cap ? "#ffb59a" : "#e8dcc0", false);
  } else {
    const barH = Math.round((d.vitals.h - Math.max(2, Math.round(u * 0.05))) / 2);
    hpMid = vbar("life", d.vitals.x, d.vitals.y, d.vitals.w, barH, P.hp / P.maxhp,
      `${Math.ceil(P.hp)}/${P.maxhp}`, "#e1483b", "#5d1a14", "#ffd9d4", true);
    vbar("load", d.vitals.x, d.vitals.y + d.vitals.h - barH, d.vitals.w, barH, used / cap,
      `${used}/${cap}`, used >= cap ? "#e06a4a" : "#caa15a", "#3a3222",
      used >= cap ? "#ffb59a" : "#e8dcc0", false);
  }
  /* Level rides inside the HP bar's own slack rather than taking a line of its
   * own: a status strip that grows a row per number ends up taller than the map
   * it is describing. */
  hudText(h, `Lv ${P.level}`, d.vitals.x + u * 0.15, hpMid, u * 0.2,
    "rgba(230,212,255,.9)", "left", true);

  /* ---------------- utility row: reveal, edit, swap, minimap ---------------- */
  const editing = hudEditing();
  const anyOpen = DECK_TABS.some((k) => hasWindow(k as PanelKind));
  const mOn = deckMenu || anyOpen;
  const S = deckUnit(d);
  buttonBox(ctx, d.menu.x, d.menu.y, d.menu.w, d.menu.h, S, { on: mOn });
  if (deckMenu) ink("\u00d7", d.menu.x + d.menu.w / 2, d.menu.y + d.menu.h / 2, u * 0.5, CHROME.goldText);
  else {
    // three bars: the same sign on every phone
    const bw = Math.round(u * 0.42), bh = Math.max(2, Math.round(u * 0.07));
    ctx.fillStyle = inkOf(mOn);
    for (let i = -1; i <= 1; i++) {
      ctx.fillRect(Math.round(d.menu.x + (d.menu.w - bw) / 2), Math.round(d.menu.y + d.menu.h / 2 + i * bh * 2 - bh / 2), bw, bh);
    }
  }
  /* Unread chat rides on the reveal button rather than on a chat button of its
   * own. There is no permanent chat button — the log is the way in — so this
   * is the only control that is always on screen and can carry the count. */
  unreadPip(ctx, d.menu.x + d.menu.w, d.menu.y, u);
  hotspots.push({ ...d.menu, fn: () => { deckMenu = !deckMenu; } });
  touchButtons.push({ x: d.menu.x, y: d.menu.y, w: d.menu.w, h: d.menu.h });

  /* Chase, drawn as a lit STATE rather than a press. Red for pursuit and blue for holding ground,
   * the same language the stance chip uses: red is committed, blue is careful. */
  const onChase = chasing();
  buttonBox(ctx, d.chase.x, d.chase.y, d.chase.w, d.chase.h, S, { on: onChase });
  drawSquareIcon(ctx, onChase ? "chase" : "stand", d.chase.x, d.chase.y, d.chase.w, d.chase.h, onChase, undefined, 0.66);
  hotspots.push({ ...d.chase, fn: () => { if (!editing) toggleChase(); } });
  touchButtons.push({ ...d.chase });

  /* Mark the nearest creature. Crossed swords, drawn rather than lettered: there is no three-letter
   * word for "attack the nearest thing" that reads at this size, and the glyph is the one every
   * Tibia client already uses. */
  const marked = P.target?.kind === "mob";
  if (!centred(ctx, marked ? "ui-attack-button-down" : "ui-attack-button", d.atk.x + d.atk.w / 2, d.atk.y + d.atk.h / 2,
    Math.max(1, Math.floor(Math.min(d.atk.w, d.atk.h) / 48)) / 2)) {
    buttonBox(ctx, d.atk.x, d.atk.y, d.atk.w, d.atk.h, S, { on: marked });
    drawSquareIcon(ctx, "atk", d.atk.x, d.atk.y, d.atk.w, d.atk.h, marked, undefined, 0.66);
  }
  hotspots.push({ ...d.atk, fn: () => { if (!editing) attackNearest(); } });
  touchButtons.push({ ...d.atk });

  /* The white skull: do I mean to fight other PLAYERS? */
  const armed = pvpArmed();
  buttonBox(ctx, d.skull.x, d.skull.y, d.skull.w, d.skull.h, S, { on: armed });
  skullButtonIcon(ctx, d.skull.x, d.skull.y, d.skull.w, d.skull.h, armed);
  hotspots.push({ ...d.skull, fn: () => { if (!editing) togglePvpSwitch(); } });
  touchButtons.push({ ...d.skull });

  drawSwap(d.swap.x, d.swap.y, d.swap.w, d.swap.h, S, () => { if (!editing) swapWeapon(game); });
  drawMinimapAt(h, game, P, d.minimap.x, d.minimap.y, d.minimap.w);
  touchButtons.push({ ...d.minimap });
  hotspots.push({
    ...d.minimap,
    fn: (sx, sy) => { if (!editing) walkToMinimapPoint(sx, sy, d.minimap.x, d.minimap.y, d.minimap.w, d.minimap.h); },
  });

  /* --- the drop-down, over the world, only while it is open ---------------- */
  if (deckMenu) {
    const r0 = d.tabs[0];
    /* The plate now covers TWO rows — the grid's height, not one tab's. Taken
     * from the lowest cell rather than assumed, so the plate cannot drift out
     * of step with the layout the way a hard-coded `2 *` would. */
    const lowest = Math.max(d.edit.y + d.edit.h, d.chat.y + d.chat.h, r0.y + r0.h);
    ctx.fillStyle = CHROME.plate;
    ctx.fillRect(d.mapLeft, d.topH, Math.max(1, d.mapRight - d.mapLeft), lowest - d.topH + d.gap);
    ctx.fillStyle = edge;
    ctx.fillRect(d.mapLeft, lowest + d.gap, Math.max(1, d.mapRight - d.mapLeft), hair);
    d.tabs.forEach((r, i) => {
      const kind = DECK_TABS[i] as PanelKind;
      const on = panelOn(kind);
      if (kind === "bag") bagButtons.push({ ...r });
      buttonBox(ctx, r.x, r.y, r.w, r.h, S, { on });
      /* Nudged up by a hair: these are the only glyphs with a word underneath
       * them, so centring on the box would centre the PAIR too low. */
      drawSquareIcon(ctx, DECK_TABS[i], r.x, r.y, r.w, r.h, on,
        undefined, 0.7, -u * 0.09);
      hudText(h, DECK_TABS[i] === "companion" ? "friend" : DECK_TABS[i], r.x + r.w / 2, r.y + r.h - u * 0.13, u * 0.17,
        inkOf(on), "center", false, r.w - u * 0.08);
      hotspots.push({ x: r.x, y: r.y, w: r.w, h: r.h, fn: () => { togglePanel(kind); deckMenu = false; } });
      touchButtons.push({ ...r });
    });
    /* Chat on the second row. The log lying on the world is the usual way in —
     * you tap what you are already reading — so this covers the one case that
     * cannot: a quiet world with no log to tap. */
    const cr = d.chat;
    const chatOpen = chatInput().isOpen();
    buttonBox(ctx, cr.x, cr.y, cr.w, cr.h, S, { on: chatOpen });
    hudText(h, "CHAT", cr.x + cr.w / 2, cr.y + cr.h / 2, u * 0.24, inkOf(chatOpen), "center", true, cr.w - u * 0.08);
    hotspots.push({ x: cr.x, y: cr.y, w: cr.w, h: cr.h, fn: () => {
      deckMenu = false;
      if (chatInput().isOpen()) closeChat(); else openChat();
    } });
    touchButtons.push({ ...cr });

    /* …and the edit toggle beside it. It lost its seat on the utility row to
     * the combat controls: you bind a slot once, and you toggle pursuit
     * mid-fight, so the rare control is the one that moves. */
    const er = d.edit;
    buttonBox(ctx, er.x, er.y, er.w, er.h, S, { on: editing });
    hudText(h, editing ? "DONE" : "EDIT", er.x + er.w / 2, er.y + er.h / 2, u * 0.24, inkOf(editing), "center", true, er.w - u * 0.08);
    hotspots.push({ x: er.x, y: er.y, w: er.w, h: er.h, fn: () => {
      toggleHudLock();
      flash(hudLocked() ? "slots locked" : "tap a slot to bind it", "#8ab6ff");
    } });
    touchButtons.push({ ...er });

    /* And LOOK, the third mode on this row. */
    const lr = d.look;
    const looking = ui.lookMode;
    buttonBox(ctx, lr.x, lr.y, lr.w, lr.h, S, { on: looking });
    hudText(h, "LOOK", lr.x + lr.w / 2, lr.y + lr.h / 2, u * 0.24, looking ? "#8fd0ff" : inkOf(false), "center", true, lr.w - u * 0.08);
    hotspots.push({ x: lr.x, y: lr.y, w: lr.w, h: lr.h, fn: () => {
      deckMenu = false;
      ui.lookMode = !ui.lookMode;
      if (!ui.lookMode) ui.inspect = null;
      flash(ui.lookMode ? "look mode on — tap anything" : "look mode off", "#8ab6ff");
    } });
    touchButtons.push({ ...lr });

    /* …and OPTIONS, the fourth on this row: sound and vibration.
     * A gear rather than a word — the row has spent its words already. */
    const orr = d.opts;
    const optOpen = hasWindow("options");
    buttonBox(ctx, orr.x, orr.y, orr.w, orr.h, S, { on: optOpen });
    drawSquareIcon(ctx, "options", orr.x, orr.y, orr.w, orr.h, optOpen, undefined, 0.6);
    hotspots.push({ x: orr.x, y: orr.y, w: orr.w, h: orr.h, fn: () => {
      deckMenu = false;
      togglePanel("options");
    } });
    touchButtons.push({ ...orr });
  }
  // Empty slots are drawn too: a full row of six is one your thumb learns.
  d.slots.forEach((r, i) => drawActionSlot(i, r.x, r.y, r.w, r.h));

  /* ---------------- how many slots there are, while EDIT is on ---------------- */
  if (hudEditing()) {
    const kb = d.keysBar;
    const n = actionSlotCount();
    const third = Math.floor((kb.w - 2 * d.gap) / 3);
    const cells: { x: number; w: number }[] = [
      { x: kb.x, w: third },
      { x: kb.x + third + d.gap, w: kb.w - 2 * (third + d.gap) },
      { x: kb.x + kb.w - third, w: third },
    ];
    for (const [i, c] of cells.entries()) {
      const mid = i === 1;
      const can = i === 0 ? n > ACTION_SLOTS_MIN : n < ACTION_SLOTS_MAX;
      buttonBox(ctx, c.x, kb.y, c.w, kb.h, S, mid ? { on: true } : { off: !can });
      hudText(h, mid ? `${n} HOTKEYS` : i === 0 ? `\u2212${ACTION_SLOT_STEP}` : `+${ACTION_SLOT_STEP}`,
        c.x + c.w / 2, kb.y + kb.h / 2, u * 0.26,
        mid ? "#e9e2c8" : can ? "#e9e2c8" : "rgba(233,226,200,.3)",
        "center", true, c.w - u * 0.1);
      if (!mid) {
        const delta = i === 0 ? -1 : 1;
        hotspots.push({ x: c.x, y: kb.y, w: c.w, h: kb.h, fn: () => stepHotkeyRows(delta) });
      }
      touchButtons.push({ x: c.x, y: kb.y, w: c.w, h: kb.h });
    }
  }

  /* --- the strip's tab, drawn last so it rides over the panel it controls --- */
  const side = activeStrip();
  if (side) {
    const gr = stripHandle(d, side);
    buttonBox(ctx, gr.x, gr.y, gr.w, gr.h, S, { accent: CHROME.gold });
    ctx.fillStyle = "#e8c06a";
    const dot = Math.max(1, Math.round(u * 0.045));
    for (let i = -1; i <= 1; i++) {
      ctx.fillRect(Math.round(gr.x + gr.w / 2 - dot / 2),
        Math.round(gr.y + gr.h / 2 + i * dot * 3), dot, dot);
    }
    for (const at of [0.2, 0.8]) ink(stripAway ? "\u25c0" : "\u25b6", gr.x + gr.w / 2, gr.y + gr.h * at, u * 0.3, CHROME.goldText);
    hotspots.push({ ...gr, fn: () => { stripAway = !stripAway; } });
    touchButtons.push({ x: gr.x, y: gr.y, w: gr.w, h: gr.h });
  }

  if (editing) {
    hudText(h, "tap a slot to bind \u00b7 EDIT again when done",
      screen.width / 2, d.mapTop + u * 0.35, u * 0.21, "rgba(207,232,210,.92)", "center", false,
      screen.width - u * 0.5);
  }
}

/** The message log, lying on the world. */
function drawChatLog(): void {
  const lines = overlayLines();
  if (!lines.length) return;

  const S = scale;
  const size = Math.max(9, Math.round((deck.on ? deck.u * 0.24 : 9 * S)));
  const lh = Math.round(size * 1.45);
  const pad = Math.round(size * 0.7);
  const left = (deck.on ? deck.mapLeft : 0) + pad;
  const maxW = (deck.on ? deck.mapRight : screen.width - dockWidth()) - left - pad;

  // Bottom edge: above the deck normally, above the keyboard while typing.
  const dpr = screen.height / Math.max(1, cssHeight());
  const typing = chatInput().isOpen();
  const bottom = typing
    ? Math.min(deck.on ? deck.deckY : screen.height, chatInput().topCss() * dpr) - pad
    : (deck.on ? deck.deckY : hotbarTop()) - pad;

  let y = bottom - (lines.length - 1) * lh;
  const top = y - lh;
  for (const l of lines) {
    const a = lineAlpha(l);
    if (a > 0) {
      sctx.globalAlpha = a;
      ink(fitLine(formatLine(l), maxW, size), left, y - size * 0.36, size, l.color, "left", "rgba(0,0,0,.85)");
    }
    y += lh;
  }
  sctx.globalAlpha = 1;

  // The block itself is the affordance — see the comment above.
  if (!typing) {
    hotspots.push({
      x: left - pad, y: top, w: maxW + pad * 2, h: bottom - top + pad,
      fn: () => openChat(),
    });
  }
}

/** Trim a line to the width available, with an ellipsis when it will not fit. */
function fitLine(text: string, maxW: number, size: number): string {
  sctx.font = hudFont(size);
  if (sctx.measureText(text).width <= maxW) return text;
  let n = text.length;
  while (n > 4 && sctx.measureText(`${text.slice(0, n)}\u2026`).width > maxW) n--;
  return `${text.slice(0, n)}\u2026`;
}

/** CSS height of the canvas, for turning device px back into layout px. */
function cssHeight(): number {
  const r = screen.getBoundingClientRect?.();
  return r && r.height ? r.height : screen.height;
}

/** How much width the desktop sidebar is taking, or zero. */
function dockWidth(): number {
  return lastDock?.w ?? 0;
}

/** A 16x16 glyph, centred in a button and snapped to a whole multiple of its source grid. */
function drawSquareIcon(
  ctx: CanvasRenderingContext2D, icon: ControlIcon,
  bx: number, by: number, bw: number, bh: number,
  on: boolean, tint?: string, fill = 0.72, dy = 0,
): void {
  const gs = Math.max(ICON_SRC, Math.floor((Math.min(bw, bh) * fill) / ICON_SRC) * ICON_SRC);
  drawControlIcon(ctx, icon, Math.round(bx + (bw - gs) / 2), Math.round(by + (bh - gs) / 2 + dy),
    gs, on, tint);
}

/** The white-skull switch, drawn the same way on the column and on the deck. */
function skullButtonIcon(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, bw: number, bh: number, armed: boolean,
): void {
  const was = ctx.globalAlpha;
  ctx.globalAlpha = was * (armed ? 1 : 0.34);
  drawSquareIcon(ctx, "skullWhite", bx, by, bw, bh, armed);
  ctx.globalAlpha = was;
}

/** Flip the PvP switch, and say so out loud. */
function togglePvpSwitch(): void {
  const on = togglePvpArmed();
  flash(on ? "you will attack other players" : "you will not harm other players",
    on ? "#e1483b" : "#8ab6ff");
}

/** The unread-message pip: a small dot on a control's top-right corner. */
function unreadPip(ctx: CanvasRenderingContext2D, rx: number, ry: number, u: number): void {
  const n = unread();
  if (n <= 0) return;
  const r = Math.max(4, Math.round(u * 0.17));
  const cx = Math.round(rx - r * 0.6);
  const cy = Math.round(ry + r * 0.6);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = "#e1483b";
  ctx.fill();
  ink(n > 9 ? "9+" : String(n), cx, cy, r * 1.3, "#fff", "center", "");
}

/** The long-press menu, hanging off the finger on whichever side has room. */
function drawContextMenu(): void {
  const cm = ctxMenu;
  if (!cm) return;
  const S = scale;
  const rowH = Math.round((deck.on ? deck.u : 22 * S) * 0.9);
  const pad = Math.round(rowH * 0.34);
  const font = Math.round(rowH * 0.4);
  sctx.font = hudFont(font);
  let wid = 0;
  for (const e of cm.entries) wid = Math.max(wid, sctx.measureText(e.label).width);
  const w = Math.round(wid + pad * 2);
  const h = rowH * cm.entries.length;

  // flip toward whichever side and edge has the room
  let x = cm.sx + Math.round(rowH * 0.3);
  let y = cm.sy - Math.round(rowH * 0.3);
  if (x + w > screen.width) x = Math.max(0, cm.sx - w - Math.round(rowH * 0.3));
  if (y + h > screen.height) y = Math.max(0, screen.height - h);
  if (y < 0) y = 0;

  /* `popupFrame`, not a hand-rolled outline. */
  popupFrame(sctx, x, y, w, h, S);

  cm.rects = [];
  cm.entries.forEach((e, i) => {
    const ry = y + i * rowH;
    if (i > 0) {
      sctx.fillStyle = "rgba(202,162,58,.16)";
      sctx.fillRect(x + pad / 2, ry, w - pad, 1);
    }
    // A disabled entry is dim, not hidden: it teaches the shape of the menu
    // the player will eventually have, and says why when pressed.
    if (e.enabled && hoverAt(x, ry, w, rowH)) {
      sctx.fillStyle = "rgba(255,233,168,.14)";
      sctx.fillRect(x + pad / 2, ry, w - pad, rowH);
    }
    ink(e.label, x + pad, ry + rowH / 2, font, e.enabled ? "#ffe9a8" : "rgba(233,226,200,.4)", "left");
    cm.rects.push({ x, y: ry, w, h: rowH, i });
    touchButtons.push({ x, y: ry, w, h: rowH });
  });
}

function drawTouchControls(): void {
  touchButtons = [];
  bagButtons = [];
  hudGrips = [];
  actionSlotRects = [];

  if (deck.on) { drawDeck(); return; }

  const editing = hudEditing();
  const u = hudUserScale();
  const bs = clamp(Math.min(screen.width, screen.height) * 0.115, 54, 132) * u;
  const m = bs * 0.16;
  const gap = bs * 0.16;
  /* Movable HUD groups are placed against the MAP, not the canvas. */
  const sw = screen.width - sidebarW, sh = screen.height;

  /* With a column open, the panel buttons, action slots and weapon swap live
   * in it as fixed widgets (Tibia keeps their equivalents there). They are not
   * draggable in that mode, so they get no grip and the HUD editor skips them. */
  const docked = lastDock.w > 0;
  if (docked) {
    const r = lastDock.blocks.controls;
    if (!r.collapsed) drawDockControls(lastDock, r.bodyY);
    drawHotbar();
  }

  // --- panel-button column (group "panels"), collapsible behind a ≡ button ---
  const pbtns: [string, PanelKind & ControlIcon][] = [
    ["Build", "build"], ["Skills", "skills"], ["Equip", "equip"], ["Bag", "bag"], ["Quest", "quest"],
    ["Map", "map"], ["Ship", "ship"], ["Friend", "companion"], ["Options", "options"],
  ];
  const menuOpen = !docked && (hudMenuOpen() || editing);
  const togH = bs * 0.5;
  /* Two columns: one of nine buttons is taller than a phone. */
  const perCol = Math.ceil(pbtns.length / 2);
  const colH = togH + (menuOpen ? gap + perCol * bs + (perCol - 1) * gap : 0);
  const colW = menuOpen ? 2 * bs + gap : bs;
  if (!docked) {
    const panelPos = placeHud("panels", colW, colH, sw, sh);
    const anyOpen = pbtns.some(([, k]) => hasWindow(k));
    hudBtn(panelPos.x, panelPos.y, bs, togH, menuOpen ? "≡ ×" : "≡", !menuOpen && anyOpen, () => {
      if (!editing) toggleHudMenu();
    });
    if (menuOpen) {
      pbtns.forEach(([label, panel], i) => {
        const bx = panelPos.x + Math.floor(i / perCol) * (bs + gap);
        const by = panelPos.y + togH + gap + (i % perCol) * (bs + gap);
        if (panel === "bag") bagButtons.push({ x: bx, y: by, w: bs, h: bs });
        tButton(bx, by, bs, label, panel, panelOn(panel), () => togglePanel(panel));
      });
    }
    if (editing) drawGroupGrip("panels", panelPos.x, panelPos.y, colW, colH);
  }

  // --- action slots: independently-placeable squares (group "slot0..N") ---
  const sw6 = bs * 0.92;
  if (!docked) {
    for (let i = 0; i < actionSlotCount(); i++) {
      if (!editing && !actionSlots[i]) continue; // keep the play HUD tidy — empty slots only show in edit mode
      const gid = `slot${i}` as HudGroup;
      const pos = placeHud(gid, sw6, bs, sw, sh);
      drawActionSlot(i, pos.x, pos.y, sw6, bs);
      if (editing) drawGroupGrip(gid, pos.x, pos.y, sw6, bs);
    }
  }

  // --- quick weapon-swap button (group "swap") ---
  if (!docked) {
    const swW = bs * 1.15, swH = bs * 0.62;
    const swapPos = placeHud("swap", swW, swH, sw, sh);
    drawSwap(swapPos.x, swapPos.y, swW, swH, scale, () => { if (!editing) swapWeapon(game); });
    if (editing) drawGroupGrip("swap", swapPos.x, swapPos.y, swW, swH);
  }

  // --- lock / edit toggle: sits beside the vitals (HP) frame ---
  const vw = VITALS_W * VITALS_FLOAT * scale * u, vh = VITALS_H * VITALS_FLOAT * scale * u;
  const vp = docked
    ? { x: m, y: sh - vh - m }   // no floating vitals with a column; anchor LOCK HUD bottom-left
    : placeHud("vitals", vw, vh, sw, sh);
  if (editing && !docked) drawGroupGrip("vitals", vp.x, vp.y, vw, vh);
  /* EDIT HUD only exists to rearrange movable groups. With a column open there
   * are none left — the buttons, slots, swap and vitals all live in it as fixed
   * widgets — so the button would open an editor with nothing to edit. */
  if (!docked) {
    const lockW = bs * 1.6, lockH = bs * 0.5;
    const gripClear = bs * 0.34 + 6 * scale; // leave room for the vitals drag grip in edit mode
    const lockX = clamp(vp.x, m, sw - lockW - m);
    // on the side of the panel that has room: under one at the top, over one at the foot
    const lockY = clamp(vp.y < sh / 2 ? vp.y + vh + 4 * scale : vp.y - lockH - gripClear, m, sh - lockH - m);
    hudBtn(lockX, lockY, lockW, lockH, editing ? "LOCK HUD" : "EDIT HUD", editing, () => {
      toggleHudLock();
      flash(hudLocked() ? "HUD locked" : "HUD unlocked — drag handles, tap slots", "#8ab6ff");
    });
  }

  /* ---------------- edit strip, pinned top-centre while editing ---------------- */
  if (editing) {
    const btnH = bs * 0.5;
    const sq = bs * 0.55;
    let rowY = m + 2 * scale;

    if (!docked) {
      const pctW = bs * 1.1;
      const row1W = sq * 2 + pctW + bs * 1.3 + gap * 3;
      let ex = clamp((sw - row1W) / 2, m, sw - row1W - m);
      hudBtn(ex, rowY, sq, btnH, "\u2212", false, () => { stepHudUserScale(-1); saveHudLayout(); });
      ex += sq + gap;
      slotCell(sctx, ex, rowY, pctW, btnH, scale, { face: "rgba(16,26,24,.85)" });
      ink(`${Math.round(u * 100)}%`, ex + pctW / 2, rowY + btnH / 2, btnH * 0.42, "#e9e2c8");
      ex += pctW + gap;
      hudBtn(ex, rowY, sq, btnH, "+", false, () => { stepHudUserScale(1); saveHudLayout(); });
      ex += sq + gap;
      hudBtn(ex, rowY, bs * 1.3, btnH, "RESET", false, () => {
        resetHudLayout();
        flash("HUD layout reset", "#8ab6ff");
      });
      rowY += btnH + gap;

      const pw3 = bs * 1.5;
      const row2W = pw3 * 3 + gap * 2;
      let px2 = clamp((sw - row2W) / 2, m, sw - row2W - m);
      for (const [label, name] of [["CLASSIC", "classic"], ["COMPACT", "compact"], ["LEFTY", "lefty"]] as const) {
        hudBtn(px2, rowY, pw3, btnH, label, false, () => {
          applyHudPreset(name);
          flash(`preset: ${label.toLowerCase()}`, "#8ab6ff");
        });
        px2 += pw3 + gap;
      }
      rowY += btnH + gap;
    }

    /* ---------------- how many hotkeys ---------------- */
    const n = actionSlotCount();
    const countW = bs * 1.5;
    const row3W = sq * 2 + countW + gap * 2;
    let px3 = clamp((sw - row3W) / 2, m, sw - row3W - m);
    /* Refused rather than silently ignored, inside `stepHotkeyRows`: the floor
     * exists because a hotbar of zero is not a smaller hotbar, it is a missing
     * one, and a button that does nothing without saying why is a bug report. */
    hudBtn(px3, rowY, sq, btnH, "\u2212", false, () => stepHotkeyRows(-1), n <= ACTION_SLOTS_MIN);
    px3 += sq + gap;
    slotCell(sctx, px3, rowY, countW, btnH, scale, { face: "rgba(16,26,24,.85)" });
    ink(`${n} KEYS`, px3 + countW / 2, rowY + btnH / 2, btnH * 0.42, "#e9e2c8");
    px3 += countW + gap;
    hudBtn(px3, rowY, sq, btnH, "+", false, () => stepHotkeyRows(1), n >= ACTION_SLOTS_MAX);

    /* The hint names only what is actually on screen. "Drag handles" with the
     * column up would be pointing at handles that are not there. */
    const hy = clamp(rowY + btnH + gap, m, sh - m);
    ink(docked
      ? `click a slot to bind \u00b7 \u00b1${ACTION_SLOT_STEP} hotkeys`
      : `drag handles \u00b7 click a slot to bind \u00b7 \u00b1${ACTION_SLOT_STEP} hotkeys`,
      sw / 2, hy, 9 * scale, "#dfeadb", "center", "rgba(0,0,0,.85)");
  }
}

/** How far the rebind picker's list is scrolled, in rows. */
let assignScroll = 0;

/** Where the picker's scrollable body is, and how tall a row is, recorded as it draws. */
let assignBody: { x: number; y: number; w: number; h: number; rowH: number; max: number } | null = null;

/** A finger dragging the picker's list. */
let assignDrag: { grabX: number; grabY: number; from: number; moved: boolean } | null = null;

/** The rebind picker overlay: choose what an action slot triggers. */
function drawAssignPicker(): void {
  if (assignSlot === null) { assignBody = null; return; }
  const slotIdx = assignSlot;
  const ctx = sctx;
  const S = scale;
  const sw = screen.width, sh = screen.height;
  /* The scrim covers the whole canvas, column included — it is a modal. The
   * DIALOG, though, centres on the map, because dead centre of the canvas is
   * off-centre to everything the player is looking at. */
  const mapW = sw - sidebarW;
  ctx.fillStyle = "rgba(0,0,0,.55)";
  ctx.fillRect(0, 0, sw, sh);
  // full-screen scrim closes the picker (pushed first, so rows below take priority)
  hotspots.push({ x: 0, y: 0, w: sw, h: sh, fn: () => { assignSlot = null; } });

  /* What you carry comes first, the rest after it in registry order: there are seventy-odd
   * crystals. */
  type Row = {
    label: string; sub: string; icon?: ItemKind; have: number; fn: () => void;
  };
  const rows: Row[] = [];
  const owned: Row[] = [];
  const empty: Row[] = [];
  for (const k of BINDABLE_CRYSTALS) {
    const have = bagCount(P.bag, k);
    (have > 0 ? owned : empty).push({
      label: ITEMS[k].name,
      sub: have > 0 ? `${have} charges` : "none carried",
      icon: k, have,
      fn: () => { setSlot(slotIdx, { type: "crystal", item: k }); assignSlot = null; saveGame(game); },
    });
  }
  rows.push({ label: "Swap Weapon", sub: "toggle bow / melee", have: 1,
    fn: () => { setSlot(slotIdx, { type: "swap" }); assignSlot = null; saveGame(game); } });
  rows.push({ label: "Clear slot", sub: "leave empty", have: 1,
    fn: () => { setSlot(slotIdx, null); assignSlot = null; saveGame(game); } });
  rows.push(...owned, ...empty);

  const w = clamp(mapW * 0.66, 220 * S, 420 * S);
  /* Rows tall enough for a FINGER on the phone, where this dialog was a wall
   * of eight-pixel text. `scale` is the world's ruler and is small there;
   * TOUCH_MIN_CSS is the one number that means "a fingertip". */
  const rowH = deck.on
    ? Math.max(30 * S, Math.round(TOUCH_MIN_CSS * Math.min(devicePixelRatio || 1, 2) * 0.92))
    : 30 * S;
  /* Every bindable crystal is a row here, and there are dozens. Sized to the
   * list, the dialog ran off the top and bottom of the display; capped and
   * scrolled, the rows stay the size they were designed at. */
  const shown = Math.max(3, Math.min(rows.length, Math.floor((sh * 0.8 - 36 * S) / rowH)));
  assignScroll = clamp(assignScroll, 0, Math.max(0, rows.length - shown));
  const h = 26 * S + shown * rowH + 10 * S;
  const x = (mapW - w) / 2, y = (sh - h) / 2;
  popupFrame(ctx, x, y, w, h, S, "rgba(16,20,24,.97)");
  ink(`Bind slot ${slotIdx + 1}`, x + w / 2, y + 14 * S, 11 * S, CHROME.goldText);
  let ry = y + 26 * S;
  /* Published for the pointer handlers, which run long before this does. The
   * body is the row area only — the title is not draggable, so a press there
   * still falls through to the scrim and closes the dialog. */
  assignBody = {
    x: x + 6 * S, y: ry, w: w - 12 * S, h: shown * rowH,
    rowH, max: Math.max(0, rows.length - shown),
  };
  if (rows.length > shown) {
    /* Arrows sized for whatever is pointing at them. Nine pixels is a mouse target; on a phone `S`
     * is the world's small ruler and nine of them is a speck, which is how this list ended up
     * unscrollable on the one device that has no wheel. */
    const sbw = deck.on
      ? Math.max(9 * S, Math.round(TOUCH_MIN_CSS * Math.min(devicePixelRatio || 1, 2) * 0.8))
      : 9 * S;
    const sx = x + w - sbw - 4 * S;
    const arrow = (dir: -1 | 1, ay: number, can: boolean): void => {
      buttonBox(ctx, sx, ay, sbw, sbw, S, { off: !can });
      ink(dir < 0 ? "\u25B2" : "\u25BC", sx + sbw / 2, ay + sbw / 2, 6 * S, can ? "#ffe9a8" : "rgba(255,233,168,.25)");
      if (can) hotspots.push({ x: sx, y: ay, w: sbw, h: sbw, fn: () => { assignScroll += dir; } });
    };
    const trackH = shown * rowH;
    arrow(-1, ry, assignScroll > 0);
    arrow(1, ry + trackH - sbw, assignScroll < rows.length - shown);
    const track = trackH - 2 * sbw;
    const th = Math.max(6 * S, (track * shown) / rows.length);
    const ty = ry + sbw + ((track - th) * assignScroll) / Math.max(1, rows.length - shown);
    scrollThumb(ctx, sx + S, ty, sbw - 2 * S, th, S);
  }
  for (const r of rows.slice(assignScroll, assignScroll + shown)) {
    const rx = x + 6 * S;
    const rw = w - 12 * S;
    const rh = rowH - 4 * S;
    /* A crystal you are not carrying is dimmed, not hidden — binding one you are about to buy is a
     * reasonable thing to want. */
    const live = r.have > 0;
    buttonBox(ctx, rx, ry + 2 * S, rw, rh, S,
      { face: live ? "rgba(40,52,60,.92)" : "rgba(28,34,40,.86)" });

    /* The ICON, which is most of the readability. */
    let tx0 = rx + 10 * S;
    if (r.icon) {
      const spr = itemSprite(r.icon);
      const box = rh - 6 * S;
      const k = Math.max(1, Math.floor(box / Math.max(spr.width, spr.height)));
      const iw = spr.width * k, ih = spr.height * k;
      const was = ctx.globalAlpha;
      if (!live) ctx.globalAlpha = was * 0.4;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(spr, Math.round(rx + 6 * S + (box - iw) / 2),
        Math.round(ry + 2 * S + (rh - ih) / 2), iw, ih);
      ctx.globalAlpha = was;
      tx0 = rx + 6 * S + box + 8 * S;
    }

    ink(r.label, tx0, ry + rowH * 0.38, 9 * S, live ? "#f3eedd" : "rgba(243,238,221,.45)", "left");
    /* Charges in green when there are some. The number is the whole reason
     * this line exists and it was the same grey as the word "none". */
    ink(r.sub, tx0, ry + rowH * 0.7, 7 * S, live ? "#9fe8a8" : "rgba(220,214,190,.35)", "left");
    const yy = ry, fn = r.fn;
    hotspots.push({ x: rx, y: yy + 2 * S, w: rw, h: rh, fn });
    ry += rowH;
  }
}

/** True if a screen point lies on any on-screen button (blocks the joystick). */
function overTouchButton(sx: number, sy: number): boolean {
  if (dialogueOpen()) return true;      // modal box — nothing behind it steers
  if (assignSlot !== null) return true; // rebind picker open — absorb all touches
  if (hudEditing()) return true;        // edit mode — no walking while arranging
  if (throwPending) return true;        // aiming a throw — the tap must land, not steer
  if (aimPending) return true;          // aiming a Burst — likewise
  // the two plates are not the world: a press on them must never walk or steer
  if (overDeck(deck, sx, sy)) return true;
  for (const b of touchButtons) {
    if (sx >= b.x && sx < b.x + b.w && sy >= b.y && sy < b.y + b.h) return true;
  }
  return pointInOpenPanel(sx, sy);
}

/* ---------------- main loop ---------------- */

const READY_WAIT_MS = 8000;

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  if (game.tpFlash > 0) game.tpFlash = Math.max(0, game.tpFlash - dt * 2.2);
  if (game.zoneFlash.t > 0) game.zoneFlash.t -= dt;
  render();
  requestAnimationFrame(frame);
}

/** The map the player stands on, the painted interface and the letters: the game begins
 *  when they are all here, or after a few seconds without what is missing. */
export const ready: Promise<void> = (async () => {
  const until = performance.now() + READY_WAIT_MS;
  await Promise.race([painted, new Promise((late) => setTimeout(late, READY_WAIT_MS))]);
  while (!pictureOf(game.current) && performance.now() < until) await new Promise((soon) => setTimeout(soon, 30));
  last = performance.now();
  requestAnimationFrame(frame);
})();

/** Shown when Ctrl+L cannot get the save to the database; the save stays kept in the browser. */
const SAVE_FAILED = "Could not save to the server. Try again in a moment.";
let leaving = false;

/** Ctrl+L, and Logout in the options: back to the character list, as in Tibia. Refused during a
 *  fight and for a minute after it (systems/battle.ts); a dead character may always go. */
function logout(): void {
  if (logoutBlocked(P.dead)) {
    flash(LOGOUT_REFUSED, "#ffffff");
    return;
  }
  if (leaving) return;
  leaving = true;
  saveGame(game);
  void pushSave().then((r) => {
    // "ended": the character was entered elsewhere meanwhile, and the page
    // is already on its way back to the list with a notice saying so.
    if (r === "saved") location.reload();
    else if (r === "failed") {
      leaving = false;
      flash(SAVE_FAILED, "#ffffff");
    }
  });
}
setLogoutHandler(logout);

addEventListener("beforeunload", () => saveGame(game));
/* A hidden tab may never come back (a phone closes it without a word), so
 * hiding it sends the save to the database as closing does. Back
 * in view, the game asks whether the character was entered elsewhere since. */
addEventListener("pagehide", () => {
  saveGame(game);
  sendOnLeave();
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    saveGame(game);
    sendOnLeave();
  } else {
    checkIn();
  }
});
startAutosave();
