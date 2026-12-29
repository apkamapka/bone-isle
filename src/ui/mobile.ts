/** The portrait-phone layout. A phone has no spare width and plenty of height, so the map keeps the
 *  top and a deck for the thumbs takes the bottom. */

/** A finger needs about this much, in CSS px. Everything is sized up from it. */
export const TOUCH_MIN_CSS = 44;

/** The tabs across the top strip, in order. */
export const DECK_TABS = ["build", "skills", "equip", "bag", "quest", "map", "ship", "companion"] as const;

/** Buttons in a row of the drop-down: the tabs, then chat, edit, look and options. */
const DROP_COLS = 6;

/** Action slots on the deck — the same six the desktop hotbar carries. */
export const DECK_SLOTS = 6;

/** Panels a phone may hold open at once. See `sheetSlots` for why it is two. */
export const MAX_SHEETS = 2;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MobileLayout {
  /** False when this screen gets the floating HUD instead. */
  on: boolean;
  /** Phone held sideways: The two orientations are not variations on one layout, they are
   *  opposites, and the reason is which axis has slack. */
  landscape: boolean;
  /** The touch unit every measurement below is derived from (device px). */
  u: number;
  gap: number;
  margin: number;

  /** Read-only strip at the top, plate included. */
  topH: number;
  /** Location name / task line. */
  info: Rect;
  /** HP + capacity bars. */
  vitals: Rect;
  /** Gold and task points, right-aligned on the info row. */
  purse: Rect;
  /** The button that reveals the tabs. Collapsed by default: all of them on permanent display cost a
   *  whole touch row of the strip, and you open a panel about once a minute. */
  menu: Rect;
  /** HUD-edit toggle, in the drop-down with the other things used once a session. */
  edit: Rect;
  /** Weapon swap — bindable to a slot as well, which is why it may sit here. */
  swap: Rect;
  /** Chase opponent / stand while fighting. A STATE, so it stays lit while on: "am I following?"
   *  has to be answerable without pressing anything. */
  chase: Rect;
  /** Mark the nearest creature — Tibia's crossed swords. */
  atk: Rect;
  /** Do I mean to fight other PLAYERS? A white skull, lit when armed. */
  skull: Rect;
  /** Open the chat input, from the drop-down. */
  chat: Rect;
  /** The LOOK toggle: tap a thing, read what it is. */
  look: Rect;
  /** OPTIONS, beside LOOK on the drop-down's second row. */
  opts: Rect;
  /** Where the hotbar-length strip goes while EDIT is on. */
  keysBar: Rect;
  /** Minimap, square, at the right end of the utility row. */
  minimap: Rect;
  /** The panel tabs, positioned BELOW the strip as a drop-down. */
  tabs: Rect[];

  /** Thumb deck at the foot, plate included. It is now the six slots and
   *  nothing else — every other control moved up into the strip. */
  deckY: number;
  deckH: number;
  /** The six action slots. */
  slots: Rect[];

  /** The band of screen the world is visible through. */
  mapTop: number;
  mapBottom: number;
  /** ...and its left and right edges, which only move in landscape. */
  mapLeft: number;
  mapRight: number;
  /** Where an open panel sits: full width, pinned against the deck. */
  sheet: Rect;
}

/** Does this screen get the deck? */
export function deckEnabled(cssW: number, cssH: number, touch: boolean): boolean {
  if (cssH > cssW) return (touch || Math.min(cssW, cssH) < 620) && true;
  /* Sideways, only on a real touch device. */
  return touch && Math.min(cssW, cssH) < 620;
}

/** Where the location label on the info row has to stop. */
export function zoneEnd(d: MobileLayout): number {
  const shares = d.purse.x >= d.info.x && d.purse.x < d.info.x + d.info.w;
  return shares ? d.purse.x - d.u * 0.25 : d.info.x + d.info.w;
}

/** Everything is off, but every field is present. The safe default. */
export function noDeck(screenH = 0): MobileLayout {
  const z: Rect = { x: 0, y: 0, w: 0, h: 0 };
  return {
    on: false, landscape: false, u: 0, gap: 0, margin: 0,
    topH: 0, info: z, vitals: z, purse: z,
    menu: z, edit: z, swap: z, chase: z, atk: z, skull: z, chat: z, look: z, opts: z,
    keysBar: z, minimap: z, tabs: [],
    deckY: screenH, deckH: 0, slots: [],
    mapTop: 0, mapBottom: screenH, mapLeft: 0, mapRight: 0, sheet: z,
  };
}

/** Measure the layout: `safeTop` / `safeBottom` are the device-pixel insets a notch and a gesture
 *  bar claim. */
export function mobileLayout(
  screenW: number,
  screenH: number,
  dpr: number,
  safeTop = 0,
  safeBottom = 0,
  /** How many action slots to lay out. */
  slotCount = DECK_SLOTS,
): MobileLayout {
  const u = Math.max(
    TOUCH_MIN_CSS * dpr,
    Math.min(Math.round(Math.min(screenW, screenH) * 0.125), 120 * dpr),
  );
  if (screenW > screenH) return landscapeLayout(screenW, screenH, u, safeTop, safeBottom, slotCount, dpr);
  const gap = Math.max(2, Math.round(u * 0.06));
  const m = Math.max(2, Math.round(u * 0.08));
  const innerX = m;
  const innerW = Math.max(1, screenW - 2 * m);

  /* --- top strip: two thin read-only rows, then the tabs ------------------ */
  const infoH = Math.round(u * 0.5);
  const vitalsH = Math.round(u * 0.52);
  const tabH = u;

  let y = safeTop + m;
  const info: Rect = { x: innerX, y, w: innerW, h: infoH };
  /* The purse shares the info row rather than taking one of its own: the two
   * numbers are four glyphs wide between them and a row each would cost more
   * height than the whole capacity bar. */
  const purseW = Math.min(Math.round(innerW * 0.46), Math.round(u * 3.6));
  const purse: Rect = { x: innerX + innerW - purseW, y, w: purseW, h: infoH };
  y += infoH + gap;
  const vitals: Rect = { x: innerX, y, w: innerW, h: vitalsH };
  y += vitalsH + gap;

  /* Utility row: reveal, edit, swap, minimap. Swap takes whatever the other
   * three leave, which is most of it — you aim at it in a hurry, and the desktop
   * column draws it as one wide bar under its buttons for the same reason. */
  const menu: Rect = { x: innerX, y, w: tabH, h: tabH };
  /* Chase carries a figure and not a word, so it is a square like its neighbours. */
  const chase: Rect = { x: menu.x + menu.w + gap, y, w: tabH, h: tabH };
  const atk: Rect = { x: chase.x + chase.w + gap, y, w: tabH, h: tabH };
  /* Next to chase and mark, not off in a menu: all three are answers to "how
   * am I fighting right now", and a player checks them as one glance. */
  const skull: Rect = { x: atk.x + atk.w + gap, y, w: tabH, h: tabH };
  const minimap: Rect = { x: innerX + innerW - tabH, y, w: tabH, h: tabH };
  const swapX = skull.x + skull.w + gap;
  const swap: Rect = { x: swapX, y, w: Math.max(1, minimap.x - gap - swapX), h: tabH };
  y += tabH + m;
  const topH = y;

  /* The drop-down: two rows of six, not one long one. */
  const tabW = Math.floor((innerW - (DROP_COLS - 1) * gap) / DROP_COLS);
  const tabY = topH + gap;
  const cell = (i: number): Rect => ({
    x: innerX + (i % DROP_COLS) * (tabW + gap),
    y: tabY + Math.floor(i / DROP_COLS) * (tabH + gap),
    w: tabW, h: tabH,
  });
  const tabs: Rect[] = DECK_TABS.map((_, i) => cell(i));
  const chat: Rect = cell(DECK_TABS.length);
  const edit: Rect = cell(DECK_TABS.length + 1);
  const look: Rect = cell(DECK_TABS.length + 2);
  const opts: Rect = cell(DECK_TABS.length + 3);

  /* ---------------- thumb deck: the action slots, and nothing else ---------------- */
  const rows = Math.max(1, Math.ceil(slotCount / DECK_SLOTS));
  const slotH = Math.round(u * 1.02);
  const deckH = m + rows * slotH + (rows - 1) * gap + m + safeBottom;
  const deckY = Math.max(topH, screenH - deckH);

  const slotW = Math.floor((innerW - (DECK_SLOTS - 1) * gap) / DECK_SLOTS);
  const slots: Rect[] = [];
  for (let i = 0; i < slotCount; i++) {
    const row = Math.floor(i / DECK_SLOTS);
    const col = i % DECK_SLOTS;
    slots.push({
      x: innerX + col * (slotW + gap),
      y: deckY + m + (rows - 1 - row) * (slotH + gap),
      w: slotW, h: slotH,
    });
  }

  /* The length strip rides directly on top of the deck, over the map. It is
   * only ever drawn in edit mode, so the map keeps this band the rest of the
   * time — and while it IS drawn, it is touching the thing it changes. */
  /* Full fingertip, no fraction of one. */
  const keysBarH = Math.max(Math.round(u * 0.62), Math.round(TOUCH_MIN_CSS * dpr));
  const keysBar: Rect = {
    x: innerX, y: Math.max(topH, deckY - gap - keysBarH), w: innerW, h: keysBarH,
  };

  /* --- the map window, and the sheet an open panel drops into ------------- */
  const mapTop = topH;
  const mapBottom = deckY;
  const mapH = Math.max(1, mapBottom - mapTop);
  /* A panel takes about two thirds of the world band and no more. */
  const sheetH = Math.min(mapH, Math.max(Math.round(u * 3), Math.round(mapH * 0.58)));
  const sheet: Rect = { x: innerX, y: mapBottom - sheetH, w: innerW, h: sheetH };

  return {
    on: true, landscape: false, u, gap, margin: m,
    topH, info, vitals, purse,
    menu, edit, swap, chase, atk, skull, chat, look, opts, keysBar, minimap, tabs,
    deckY, deckH, slots,
    mapTop, mapBottom, mapLeft: 0, mapRight: screenW, sheet,
  };
}

/** The same deck, turned on its side. */
function landscapeLayout(
  screenW: number, screenH: number, u: number, safeTop: number, safeBottom: number,
  slotCount: number, dpr: number,
): MobileLayout {
  const gap = Math.max(2, Math.round(u * 0.06));
  const m = Math.max(2, Math.round(u * 0.08));

  /* --- one status row across the top -------------------------------------- */
  const rowH = Math.round(u * 0.62);
  const topH = safeTop + m + rowH + m;
  const rowY = safeTop + m;
  const infoW = Math.round(screenW * 0.26);
  const purseW = Math.round(Math.min(screenW * 0.24, u * 4.2));
  const info: Rect = { x: m, y: rowY, w: infoW, h: rowH };
  const purse: Rect = { x: screenW - m - purseW, y: rowY, w: purseW, h: rowH };
  const vitX = m + infoW + gap;
  const vitals: Rect = { x: vitX, y: rowY, w: Math.max(1, purse.x - gap - vitX), h: rowH };

  /* --- left column: the six slots, nothing else --------------------------- */
  const colY = topH + m;
  const colH = Math.max(1, screenH - safeBottom - m - colY);
  const slotW = Math.round(u * 1.15);
  /* Sideways the slots run down the LEFT edge as a column, so extra rows are
   * extra columns marching inward. Same rule as upright: the first six keep
   * the edge nearest the thumb and the overflow sits beside them. */
  const perCol = DECK_SLOTS;
  const cols = Math.max(1, Math.ceil(slotCount / perCol));
  const slotH = Math.min(Math.round(u * 1.02), Math.floor((colH - (perCol - 1) * gap) / perCol));
  const slotsH = perCol * slotH + (perCol - 1) * gap;
  const slotY0 = colY + Math.max(0, Math.round((colH - slotsH) / 2));
  const slots: Rect[] = [];
  for (let i = 0; i < slotCount; i++) {
    const col = Math.floor(i / perCol);
    slots.push({
      x: m + col * (slotW + gap),
      y: slotY0 + (i % perCol) * (slotH + gap),
      w: slotW, h: slotH,
    });
  }

  /* --- right column: map, then the controls ------------------------------- */
  const rightW = Math.round(u * 1.85);
  const rightX = screenW - m - rightW;
  /* All four full width, stacked. Splitting the reveal and the edit toggle onto one shared row
   * fitted, but on the smallest landscape phone it put them at 41 CSS px across — under a
   * fingertip, which the touch unit exists to prevent. */
  let ry = colY;
  /* The map is a square of its own size, not the column's width. */
  const mapSide = Math.round(u * 1.5);
  const minimap: Rect = {
    x: rightX + Math.round((rightW - mapSide) / 2), y: ry, w: mapSide, h: mapSide,
  };
  ry += mapSide + gap;
  /* The four mid-fight controls take the easy middle of the column, in the order you reach for
   * them: swap the weapon, mark something, decide whether to follow it, decide whether you are
   * fighting people. */
  const swap: Rect = { x: rightX, y: ry, w: rightW, h: u };
  ry += u + gap;
  const atk: Rect = { x: rightX, y: ry, w: rightW, h: u };
  ry += u + gap;
  const chase: Rect = { x: rightX, y: ry, w: rightW, h: u };
  ry += u + gap;
  const skull: Rect = { x: rightX, y: ry, w: rightW, h: u };
  ry += u + gap;
  const menu: Rect = { x: rightX, y: ry, w: rightW, h: u };

  /* --- what is left is the world ------------------------------------------ */
  const mapTop = topH;
  const mapBottom = screenH;
  /* The map starts past ALL the slot columns, not past one. Reading `slotW`
   * alone was correct while there was exactly one column and would have put
   * the second one on top of the world. */
  const mapLeft = m + cols * slotW + (cols - 1) * gap + m;
  const mapRight = rightX - m;

  /* The drop-down still hangs horizontally under the status row: the tabs
   * stacked in the right column would be taller than the column is. */
  const tabsW = Math.max(1, mapRight - mapLeft);
  const tabW = Math.floor((tabsW - (DROP_COLS - 1) * gap) / DROP_COLS);
  const tabY = topH + gap;
  const cell = (i: number): Rect => ({
    x: mapLeft + (i % DROP_COLS) * (tabW + gap),
    y: tabY + Math.floor(i / DROP_COLS) * (u + gap),
    w: tabW, h: u,
  });
  const tabs: Rect[] = DECK_TABS.map((_, i) => cell(i));
  const chat: Rect = cell(DECK_TABS.length);
  const edit: Rect = cell(DECK_TABS.length + 1);
  const look: Rect = cell(DECK_TABS.length + 2);
  const opts: Rect = cell(DECK_TABS.length + 3);

  /* Sideways there is no room under the slots — the column is centred in a band it very nearly
   * fills, and putting the strip above or below it landed ON the slots on every screen tested. */
  const keysBarH = Math.max(Math.round(u * 0.62), Math.round(TOUCH_MIN_CSS * dpr));
  const keysBar: Rect = {
    x: m + cols * slotW + (cols - 1) * gap + gap,
    y: screenH - safeBottom - m - keysBarH,
    w: Math.round(u * 4.2), h: keysBarH,
  };

  /* A panel takes a LANE of the map rather than a band across it — width is
   * what this orientation has spare, so spending width is what costs least. */
  const sheet: Rect = { x: mapLeft, y: mapTop + gap, w: tabsW, h: Math.max(1, mapBottom - mapTop - 2 * gap) };

  return {
    on: true, landscape: true, u, gap, margin: m,
    topH, info, vitals, purse,
    menu, edit, swap, chase, atk, skull, chat, look, opts, keysBar, minimap, tabs,
    deckY: screenH, deckH: 0, slots,
    mapTop, mapBottom, mapLeft, mapRight, sheet,
  };
}

/** Where the open panels go — one rect per panel, top to bottom. */
export function sheetSlots(d: MobileLayout, count: number, stripW = 0): Rect[] {
  if (!d.on || count <= 0) return [];
  /* A sheet never runs under the strip: two panels fighting for the same
   * pixels is how you end up unable to see which one you are dragging into. */
  const narrow = (r: Rect): Rect => (stripW > 0 ? { ...r, w: Math.max(1, r.w - stripW) } : r);
  if (count === 1) return [narrow(d.sheet)];
  if (d.landscape) {
    /* Side by side, because sideways it is WIDTH that is spare. Stacking two
     * panels here would give each about five tiles of height and leave half the
     * screen's width holding nothing. */
    const lane = narrow(d.sheet);
    const each = Math.floor((lane.w - d.gap * 2) / 2);
    return [
      { x: lane.x, y: lane.y, w: each, h: lane.h },
      { x: lane.x + each + d.gap * 2, y: lane.y, w: each, h: lane.h },
    ];
  }
  const mapH = Math.max(1, d.mapBottom - d.mapTop);
  /* The band grows when a second panel arrives. Splitting the one-panel band
   * would leave each half too short for a row of items plus its chrome, which
   * would make two panels useless exactly when you need them most. */
  const bandH = Math.min(mapH, Math.round(mapH * 0.76));
  const top = d.mapBottom - bandH;
  const gap = d.gap * 2;
  const each = Math.floor((bandH - gap) / 2);
  return [
    narrow({ x: d.sheet.x, y: top, w: d.sheet.w, h: each }),
    narrow({ x: d.sheet.x, y: top + each + gap, w: d.sheet.w, h: each }),
  ];
}

/** The container strip: one column of slots down the right edge of the world. */
export function stripRect(d: MobileLayout, hidden = 0): Rect {
  const w = Math.round(d.u * 1.6);
  /* Hard against the glass, not inset by the sheet's margin. */
  /* The map's right edge, which sideways is the inner edge of the control
   * column rather than the glass. */
  const right = d.landscape ? d.mapRight : d.sheet.x + d.sheet.w + d.margin;
  /* `hidden` slides it off to the right. Nothing about a pack you are carrying
   * says it has to be on screen while you fight, and shoving it away has to be
   * cheaper than closing it — closing loses your place in a sixteen-slot list. */
  const off = Math.round(w * Math.max(0, Math.min(1, hidden)));
  return { x: right - w + off, y: d.mapTop, w, h: d.mapBottom - d.mapTop };
}

/** The tab you grab to slide the strip away, and to bring it back. */
export function stripHandle(d: MobileLayout, s: Rect): Rect {
  const w = Math.max(2, Math.round(d.u * 0.4));
  const h = Math.round(d.u * 1.8);
  return { x: s.x - w, y: Math.round(s.y + (s.h - h) / 2), w, h };
}

/** How much width the strip actually claims right now, tab included. */
export function stripClaim(d: MobileLayout, s: Rect, screenW: number): number {
  const right = d.on && d.landscape ? d.mapRight : screenW;
  return Math.max(0, right - stripHandle(d, s).x);
}

/** Where the player sits ACROSS the screen, as a fraction of canvas width. */
export function mapFocusFracX(d: MobileLayout, screenW: number, stripW: number): number {
  if (screenW <= 0) return 0.5;
  const left = d.on && d.landscape ? d.mapLeft : 0;
  const right = (d.on && d.landscape ? d.mapRight : screenW) - stripW;
  return (left + right) / 2 / screenW;
}

/** How far a sheet may be dragged: it must stay wholly inside the world band. */
export function sheetBand(d: MobileLayout): { top: number; bottom: number } {
  return { top: d.mapTop, bottom: d.mapBottom };
}

/** Is this point on either plate (and therefore not on the world)? */
export function overDeck(d: MobileLayout, sx: number, sy: number): boolean {
  if (!d.on) return false;
  if (sy < d.mapTop || sy >= d.deckY) return true;
  // sideways there are two more bands, down the sides
  return d.landscape && (sx < d.mapLeft || sx >= d.mapRight);
}

/** Where the player should sit on screen, as a fraction of the canvas height. */
export function mapFocusFrac(d: MobileLayout, screenH: number): number {
  if (!d.on || screenH <= 0) return 0.5;
  return (d.mapTop + d.mapBottom) / 2 / screenH;
}
