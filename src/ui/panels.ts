/** Most of the windows. Each draws itself and pushes clickable hotspots. */
import { buildingSprite, iconW, iconH, itemSprite, slotSprite } from "../gfx/icons.ts";
import { piece } from "../gfx/sheets.ts";
import { portrait } from "../gfx/actors.ts";
import {
  skills, skillNeed, attackPower, mastery, defenseArmor, shieldBlockMax, distanceSkill,
} from "../systems/skills.ts";
import { stance, setStance, STANCES, STANCE_LABEL, STANCE_COLOR } from "../systems/stance.ts";
import { MIN_HIT_RATIO } from "../config.ts";
import {
  STRUCTS, STRUCT_KEYS, canAfford, costText, tierOf, maxTier, upgradeCost, buildCost, countOwned,
} from "../systems/building.ts";
import { RESEARCH, isResearched, towerTierOk, levelOk, isAttuned, offersFor } from "../systems/tower.ts";
import { ELEMENT_LABEL, ELEMENTS, type Element } from "../systems/elements.ts";
import {
  maxActive, pointsFor, offeredTasks, activeTasks, isActive as taskInHand, progressOf, isComplete,
  rewardFits, pointsEarned, claimsOf, type TaskReward,
} from "../systems/tasks.ts";
import {
  SHELF, RANKS, rankIndex, nextRank, shelfLabel, shelfNote, shelfState, type ShelfEntry,
} from "../systems/shelf.ts";
import {
  ITEMS, RECIPES, canCraftAcross, recipeCostText, bagCount, activeArrow, itemInfoLines, countAcross,
  isContainer, isUsable, bagSlotsUsed, walletAcross, maxExchange, type EqSlot, type ItemKind, type Bag,
} from "../items.ts";
import { carryCap, carriedWeight, freeCap, type Player } from "../entities/player.ts";
import { SHOPS, bestBuyer, whoseRole } from "../entities/npcs.ts";
import {
  OUTFIT_COLORS, OUTFITS, HUE_STEPS, SAT_ROWS, zoneLabels, outfitState, wardrobeOutfits, playerDyes,
  playerLook, OUTFIT_ZONES, type OutfitZone,
} from "../systems/outfit.ts";
import { hudText, wrapText, hudLines, hudFont, type HudCtx } from "./hud.ts";
import { townTier } from "../systems/sea.ts";
import { smeltYield, canSmelt, COAL_PER_SMELT, GEM_TROPHIES, GEM_TROPHY_KINDS, GEM_COAL } from "../systems/smelt.ts";
import type { Structure } from "../world/types.ts";
import { slotsOf, stackAt, baseOf, rootOf, type ContainerRef, type RefWorld } from "../systems/containers.ts";
import { homeChests, homeWorld } from "../game.ts";
import { panelZoom } from "../systems/panelPrefs.ts";
import { CHROME, popupFrame, slotCell, buttonBox, keyline, bevelPx, rope, part, centred, frameZoom } from "./chrome.ts";
import { NO_DOCK, dockScroll, dockOverflow, reportDockStack, type DockLayout } from "./dock.ts";
import type { Rect } from "./mobile.ts";
import { drawControlIcon } from "./icons.ts";
import { drawMap, drawShip } from "./seaWindows.ts";
import { drawCompanion } from "./companionWindow.ts";
import { audioSettings, setSfxVolume, setAmbientVolume, setVibration, canVibrate, buzz, sfx } from "../audio.ts";
import {
  stripCandidate, DOCK_GAP, RESIZE_BAR, SCROLLBAR_W, lootRows, scrollRow, listView, scrollBar, resizeGrip, textButton,
  SHEET_MAX_GROW, isDocked, dockedW, anchor, goldPanel, hovering, icon, tabRow, skillBar, type Hotspot,
  type UiState, type PanelInput,
} from "./window.ts";

/** Scroll buttons for a sheet that is taller than its band. */
function sheetScrollBar(p: PanelInput, s: Rect, over: number): void {
  const { ctx } = p.hud;
  const win = p.win;
  const sc = Math.max(0, Math.min(over, win.sheetScroll ?? 0));
  const bs = Math.round(Math.min(s.w * 0.16, s.h * 0.22));
  const bx = Math.round(s.x + s.w - bs);
  const step = Math.round(s.h * 0.8);

  const btn = (by: number, glyph: string, to: number): void => {
    buttonBox(ctx, bx, by, bs, bs, p.hud.scale);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffe9a8";
    ctx.font = hudFont(bs * 0.5);
    ctx.fillText(glyph, bx + bs / 2, by + bs / 2);
    p.hotspots.push({ x: bx, y: by, w: bs, h: bs, fn: () => { win.sheetScroll = to; } });
  };

  // Only the ways that lead on: at the top the window's own X stands where the arrow would.
  if (sc > 0) btn(Math.round(s.y), "\u25b2", Math.max(0, sc - step));
  if (sc < over) btn(Math.round(s.y + s.h - bs), "\u25bc", Math.min(over, sc + step));

  // how far down the list you are, as a slim track in the window's right margin
  const trackY = Math.round(s.y + bs);
  const trackH = Math.max(1, Math.round(s.h - 2 * bs));
  const trackW = Math.round(bs * 0.1);
  const trackX = Math.round(s.x + s.w - trackW * 1.5);
  ctx.fillStyle = "rgba(0,0,0,.45)";
  ctx.fillRect(trackX, trackY, trackW, trackH);
  const thumbH = Math.max(Math.round(bs * 0.4), Math.round((trackH * s.h) / (s.h + over)));
  const thumbY = trackY + Math.round(((trackH - thumbH) * sc) / over);
  ctx.fillStyle = "rgba(202,162,58,.85)";
  ctx.fillRect(trackX, thumbY, trackW, thumbH);
}

/** The column's own scrollbar: a slim track down its right edge. */
function drawDockScrollBar(
  ctx: CanvasRenderingContext2D, hotspots: Hotspot[], d: DockLayout,
): void {
  const over = dockOverflow(d);
  if (over <= 0) return;
  const sc = dockScroll();
  const band = Math.max(1, d.stackBottom - d.stackTop);
  const w = Math.max(3, Math.round(d.s * 3));
  const x = d.x + d.w - w - Math.round(d.s * 2);

  ctx.fillStyle = "rgba(0,0,0,.45)";
  ctx.fillRect(x, d.stackTop, w, band);
  const thumbH = Math.max(Math.round(d.s * 12), Math.round((band * band) / (band + over)));
  const thumbY = d.stackTop + Math.round(((band - thumbH) * sc) / over);
  ctx.fillStyle = "rgba(202,162,58,.85)";
  ctx.fillRect(x, thumbY, w, thumbH);

  /* The grab target is wider than the paint. Three pixels is right for
   * something you look at and wrong for something you catch with a mouse. */
  const grab = Math.max(w, Math.round(d.s * 10));
  hotspots.push({
    x: x - Math.round((grab - w) / 2), y: d.stackTop, w: grab, h: band,
    fn: () => undefined, // pressing the track does nothing; DRAGGING it scrolls
    dockTrack: true,
  });
}

/** The resolution context a container address needs. */
const refCtx = (p: PanelInput): RefWorld =>
  ({ bag: p.player.bag, world: p.game.current, home: homeWorld(p.game) });


/** Centered inspect popup (mobile/keyboard Look). Tap it or press Esc to close. */
function drawInspect(base: Omit<PanelInput, "win">): void {
  const kind = base.ui.inspect;
  if (!kind) return;
  const { ctx, scale: S, screenW, screenH } = base.hud;
  // full-screen backdrop: any tap off the popup dismisses it (and is consumed)
  base.hotspots.push({ x: 0, y: 0, w: screenW, h: screenH, fn: () => { base.ui.inspect = null; } });
  const title = ITEMS[kind].name;
  const fs = 9 * S;
  const pad = 10 * S;
  const spr = itemSprite(kind);
  const iw = iconW(spr, 2 * S);

  /* The card is sized from what it will draw: every line is wrapped or cut to the room there is. */
  const roomW = screenW - pad * 4;
  const titleIndent = iw + 8 * S;
  const budget = Math.max(80 * S, Math.min(360 * S, roomW) - pad * 2);
  const lines: string[] = [];
  for (const l of itemInfoLines(kind)) lines.push(...wrapText(base.hud, l, fs, budget));

  ctx.font = hudFont(fs);
  let tw = titleIndent + ctx.measureText(title).width;
  ctx.font = hudFont(fs);
  for (const l of lines) tw = Math.max(tw, ctx.measureText(l).width);

  const w = Math.min(roomW, Math.max(140 * S, tw + pad * 2));
  const h = pad * 2 + 16 * S + lines.length * (fs + 3 * S) + 14 * S;
  const x = (screenW - (base.hud.sidebarW ?? 0) - w) / 2;
  const y = (screenH - h) / 2;
  popupFrame(ctx, x, y, w, h, S);
  icon(base as PanelInput, spr, x + pad, y + pad, 2 * S);
  hudText(base.hud, title, x + pad + titleIndent, y + pad + 8 * S, fs, "#ffe9a8", "left", true);
  let ly = y + pad + 26 * S;
  for (const l of lines) {
    hudText(base.hud, l, x + pad, ly, fs, "#d7d2c0", "left");
    ly += fs + 3 * S;
  }
  hudText(base.hud, "tap / Esc to close", x + w / 2, y + h - 8 * S, 7 * S, "rgba(220,214,190,.6)", "center");
  base.hotspots.push({ x, y, w, h, fn: () => { base.ui.inspect = null; } });
}

/** What a thing is and does, beside the mouse that rests on it. */
export function drawTooltip(hud: HudCtx, kind: ItemKind, mx: number, my: number): void {
  const { ctx, scale: S, screenW, screenH } = hud;
  const zoom = frameZoom(S);
  const size = 7.5 * S;
  const lineH = 10.5 * S;
  const pad = 8 * S;
  const title = ITEMS[kind].name;
  const lines = itemInfoLines(kind).flatMap((l) => wrapText(hud, l, size, 170 * S));
  ctx.font = hudFont(9 * S);
  let w = ctx.measureText(title).width;
  ctx.font = hudFont(size);
  for (const l of lines) w = Math.max(w, ctx.measureText(l).width);
  w = Math.round(w + 2 * pad);
  const h = Math.round(2 * pad + 8 * S + (lines.length ? 9 * S + lines.length * lineH : 0));
  // to the left of the mouse when there is no room to the right of it, and never off the screen
  const x = Math.round(mx + 18 * zoom + w > screenW ? mx - w - 8 * zoom : mx + 18 * zoom);
  const y = Math.round(Math.max(0, Math.min(screenH - h, my + 8 * zoom)));
  if (!part(ctx, "ui-tooltip", x, y, w, h, zoom)) popupFrame(ctx, x, y, w, h, S);
  hudText(hud, title, x + pad, y + pad + 4 * S, 9 * S, CHROME.goldText, "left", true);
  if (!lines.length) return;
  rope(ctx, x + pad / 2, y + pad + 13 * S, w - pad, S);
  lines.forEach((l, i) => hudText(hud, l, x + pad, y + pad + 17 * S + (i + 0.5) * lineH, size, "#e8dcc0"));
}

/** Quantity chooser for moving/dropping part of a stack (bag ⇄ chest / drop). */
function drawSplit(base: Omit<PanelInput, "win">): void {
  const sp = base.ui.split;
  if (!sp) return;
  const { ctx, scale: S, screenW, screenH } = base.hud;
  // backdrop: tapping outside the chooser cancels it (and is consumed)
  base.hotspots.push({ x: 0, y: 0, w: screenW, h: screenH, fn: () => { base.ui.split = null; } });

  const acts: [string, "store" | "take" | "drop" | "throw" | "move"][] = [];
  if (sp.at) acts.push(["Throw", "throw"]); // target already aimed by the drag
  else if (sp.to) acts.push(["Move", "move"]); // destination already aimed by the drag
  // anything OUT in the world offers only "take": you cannot drop from a chest
  // onto the floor in one gesture, and a corpse has nothing to store into
  else if (rootOf(sp.ref) === "world") acts.push(["Take", "take"]);
  else {
    if (sp.canStore) acts.push(["Store", "store"]);
    acts.push(["Drop", "drop"]);
    acts.push(["Throw", "throw"]); // arm a throw: the next map tap is the target
  }
  // Changing coins is the money changer's job, not this window's.
  acts.push(["Cancel", "drop"]);

  const actFs = 8 * S;
  const actGap = 6 * S;
  const actPad = 14 * S; // side padding inside each button, so text never touches its own border
  /* The row is sized from its own labels: "Platinum" next to "Cancel" is wider than the usual
   * verbs. */
  ctx.font = hudFont(actFs);
  let widestAct = 0;
  for (const [lbl] of acts) widestAct = Math.max(widestAct, ctx.measureText(lbl).width);
  const neededActW = (widestAct + actPad) * acts.length + actGap * (acts.length - 1);

  const w = Math.min(screenW - 16 * S, Math.max(210 * S, neededActW + 20 * S));
  const h = 118 * S;
  const x = (screenW - (base.hud.sidebarW ?? 0) - w) / 2;
  const y = (screenH - h) / 2;
  popupFrame(ctx, x, y, w, h, S);
  const spr = itemSprite(sp.kind);
  icon(base as PanelInput, spr, x + 10 * S, y + 8 * S, 2 * S);
  hudText(base.hud, ITEMS[sp.kind].name, x + 10 * S + iconW(spr, 2 * S) + 8 * S, y + 14 * S, 9 * S, "#ffe9a8", "left", true);
  hudText(base.hud, `How many?  (max ${sp.max})`, x + w / 2, y + 34 * S, 7 * S, "rgba(220,214,190,.7)", "center");
  hudText(base.hud, `${sp.n}`, x + w / 2, y + 52 * S, 14 * S, "#ffe9a8", "center", true);

  const clampN = (v: number): number => Math.max(1, Math.min(sp.max, v));
  const stepBtn = (bx: number, by: number, bw: number, label: string, fn: () => void): void => {
    buttonBox(ctx, bx, by, bw, 14 * S, S, {
      hover: base.mouse.sx >= bx && base.mouse.sx < bx + bw
        && base.mouse.sy >= by && base.mouse.sy < by + 14 * S,
    });
    hudText(base.hud, label, bx + bw / 2, by + 7 * S, 7 * S, "#e8dcc0", "center", true);
    base.hotspots.push({ x: bx, y: by, w: bw, h: 14 * S, fn });
  };
  const steps: [string, number][] = [["-10", -10], ["-1", -1], ["+1", 1], ["+10", 10]];
  const sw = 34 * S;
  let bx = x + (w - (sw * 4 + 6 * S * 3)) / 2;
  const sry = y + 62 * S;
  for (const [lbl, d] of steps) { stepBtn(bx, sry, sw, lbl, () => { sp.n = clampN(sp.n + d); }); bx += sw + 6 * S; }
  const hw = 46 * S;
  const hy = sry + 18 * S;
  let hx = x + (w - (hw * 2 + 8 * S)) / 2;
  stepBtn(hx, hy, hw, "Half", () => { sp.n = clampN(Math.floor(sp.max / 2) || 1); }); hx += hw + 8 * S;
  stepBtn(hx, hy, hw, "All", () => { sp.n = sp.max; });

  const aw = (w - 20 * S - (acts.length - 1) * actGap) / acts.length;
  let ax = x + 10 * S;
  const ay = y + h - 20 * S;
  for (const [lbl, mode] of acts) {
    const isCancel = lbl === "Cancel";
    const col = isCancel ? "#d08a7a" : lbl === "Drop" ? "#d0a24a" : lbl === "Throw" ? "#8ab6ff" : "#8fd08a";
    buttonBox(ctx, ax, ay, aw, 15 * S, S, {
      face: isCancel ? "rgba(60,30,26,.95)" : "rgba(30,44,30,.95)", accent: col,
    });
    hudText(base.hud, lbl, ax + aw / 2, ay + 7 * S, actFs, col, "center", true);
    const capturedMode = mode;
    base.hotspots.push({ x: ax, y: ay, w: aw, h: 15 * S, fn: () => {
      if (isCancel) { base.ui.split = null; return; }
      base.act.splitConfirm(capturedMode);
    } });
    ax += aw + 6 * S;
  }
}

export function drawPanels(
  base: Omit<PanelInput, "win" | "dock" | "sheet" | "strip">
    & { dock?: DockLayout; sheets?: Rect[] | null; strip?: Rect | null },
): void {
  /* An absent dock is a legal state, not an oversight — every headless caller
   * and every narrow screen is in it. Normalising here means no drawing code
   * below has to ask whether the sidebar exists. */
  const dock = base.dock ?? NO_DOCK;
  const sheets = base.sheets ?? null;
  const band = base.sheetBand ?? null;
  /* One container gets the strip: the first one opened that has not been torn
   * out of it. Everything else — shops, the paperdoll, a second pack — queues
   * for the sheets, which have already been narrowed to clear the strip. */
  const strip = base.strip ?? null;
  const stripWin = strip ? stripCandidate(base.ui.windows) : undefined;
  let sheetAt = 0;
  const full: Omit<PanelInput, "win"> = {
    ...base, dock, sheet: sheets?.[0] ?? null, sheetBand: band, strip: null,
  };
  const hud = base.hud;
  const origScale = hud.scale;
  const baseScale = hud.panelScale ?? hud.scale;
  base.ui.windows.forEach((win) => {
    const onStrip = !!strip && win === stripWin;
    const sheet = onStrip
      ? strip
      : sheets && sheets.length
        ? sheets[Math.min(sheetAt++, sheets.length - 1)]
        : null;
    /* Draw each window at the panel scale, times the user's per-window zoom, shrunk by its auto-fit
     * factor so it can never spill off-screen. */
    /* A docked window is drawn at the COLUMN's unit, at full size. */
    const docked = isDocked(win, dock) && !sheet;
    hud.scale = docked ? dock.s : baseScale * panelZoom(win.kind) * (win.fit ?? 1);
    const p: PanelInput = { ...base, win, dock, sheet, sheetBand: band, strip: onStrip ? strip : null };
    /* Clip a scrolling sheet to its band, and remember where this window's
     * hitboxes start so the ones that end up outside the hole can be dropped.
     * A button you cannot see but can still press is worse than no button. */
    const overflowing = !!sheet && (win.sheetOver ?? 0) > 0;
    /* A docked window is clipped to the stack band for the same reason a sheet is clipped to its
     * own: scrolled up, its top half now lies over the fixed blocks, and scrolled down its foot
     * lies over the map. */
    const clipDock = docked && dock.w > 0;
    const hsFrom = base.hotspots.length;
    const isFrom = base.itemSlots.length;
    if (overflowing && sheet) {
      hud.ctx.save();
      hud.ctx.beginPath();
      hud.ctx.rect(sheet.x, sheet.y, sheet.w, sheet.h);
      hud.ctx.clip();
    } else if (clipDock) {
      hud.ctx.save();
      hud.ctx.beginPath();
      hud.ctx.rect(dock.x, dock.stackTop, dock.w, Math.max(0, dock.stackBottom - dock.stackTop));
      hud.ctx.clip();
    }
    switch (win.kind) {
      case "build": drawBuild(p); break;
      case "skills": drawSkills(p); break;
      case "equip": drawEquip(p); break;
      case "bag": drawBag(p); break;
      case "forge": drawForge(p); break;
      case "tower": drawTower(p); break;
      case "loot": drawLoot(p); break;
      case "floor": drawFloor(p); break;
      case "container": drawContainerWin(p); break;
      case "shop": drawShop(p); break;
      case "quest": drawQuests(p); break;
      case "tasks": drawTasks(p); break;
      case "stash": drawStash(p); break;
      case "wardrobe": drawWardrobe(p); break;
      case "exchange": drawExchange(p); break;
      case "map": drawMap(p); break;
      case "ship": drawShip(p); break;
      case "companion": drawCompanion(p); break;
      case "test": drawTest(p); break;
      case "options": drawOptions(p); break;
      default: break;
    }
    if (clipDock && !(overflowing && sheet)) {
      hud.ctx.restore();
      // A button you can see half of you may press; one scrolled entirely out
      // of the band you may not. Same rule as the phone sheets.
      const inBand = (r: { y: number; h: number }): boolean =>
        r.y + r.h > dock.stackTop && r.y < dock.stackBottom;
      base.hotspots.splice(hsFrom, base.hotspots.length - hsFrom,
        ...base.hotspots.slice(hsFrom).filter(inBand));
      base.itemSlots.splice(isFrom, base.itemSlots.length - isFrom,
        ...base.itemSlots.slice(isFrom).filter(inBand));
    }
    if (overflowing && sheet) {
      hud.ctx.restore();
      const inside = (r: { y: number; h: number }): boolean =>
        r.y + r.h > sheet.y && r.y < sheet.y + sheet.h;
      base.hotspots.splice(hsFrom, base.hotspots.length - hsFrom,
        ...base.hotspots.slice(hsFrom).filter(inside));
      base.itemSlots.splice(isFrom, base.itemSlots.length - isFrom,
        ...base.itemSlots.slice(isFrom).filter(inside));
      /* Pinned to the WINDOW's edge rather than the band's. A panel narrower
       * than its lane left the arrows floating in open world, apparently
       * controlling nothing. */
      const over = win.rect ? win.rect.h - sheet.h : 0;
      if (over > 0) sheetScrollBar(p, { ...sheet, x: win.rect!.x, w: win.rect!.w }, over);
    }
    // Auto-fit: if the window (at fit=1) wouldn't fit on screen, compute the
    // exact factor that makes it fit. Corrects on the next frame (invisible
    // at 60fps) and adapts both ways when the window's contents change.
    if (win.rect && !docked) {
      const cur = win.fit ?? 1;
      const natW = win.rect.w / cur;
      const natH = win.rect.h / cur;
      if (sheet) {
        /* WIDTH decides, and height is not consulted at all. */
        win.fit = Math.max(0.35, Math.min(SHEET_MAX_GROW, sheet.w / natW));
      } else {
        const f = Math.min(1, ((hud.screenW - dock.w) * 0.96) / natW, ((hud.contentBottom ?? hud.screenH) * 0.97) / natH);
        /* A frame is a whole number of pixels thick, so a window a little smaller has a
         * thinner one and seems to have room again. It grows only for real room, or it
         * would flicker between the two. */
        win.fit = f < cur || f > cur * 1.06 ? Math.max(0.35, f) : cur;
      }
    }
    if (!sheet) win.sheetY = undefined; // off a phone the memory is meaningless
  });
  /* Tell the dock how tall the stack came out. Measured from the windows that
   * were actually drawn, so a window that closed itself mid-frame cannot leave
   * the column scrollable past the end of nothing. */
  if (dock.w > 0) {
    let wanted = 0;
    for (const q of base.ui.windows) {
      if (q.rect && isDocked(q, dock)) wanted += q.rect.h + DOCK_GAP * baseScale;
    }
    reportDockStack(dock, Math.max(0, wanted - DOCK_GAP * baseScale));
    drawDockScrollBar(hud.ctx, base.hotspots, dock);
  }
  hud.scale = origScale;
  if (base.ui.placing) drawPlacingHint(full);
  drawInspect(full);
  drawSplit(full);
}

/* ---------------- Build ---------------- */

function drawBuild(p: PanelInput): void {
  const { hud, player } = p;
  const { scale: S } = hud;
  const w = 268 * S;
  const baseRowH = 44 * S;
  const home = homeWorld(p.game);
  const chests = homeChests(p.game);
  /** Width the two wrapped lines of a row have to live in, and of a button that moves
   *  what stands on deck already. */
  const moveW = 44 * S;
  const textW = w - 60 * S - moveW - 4 * S;

  /* Rows are MEASURED before the panel is sized, because a cost line that wraps makes its row
   * taller and the frame has to be tall enough to hold it. */
  interface Row {
    key: typeof STRUCT_KEYS[number];
    def: typeof STRUCTS[keyof typeof STRUCTS];
    owned: Structure | null;
    many: boolean; count: number; tier: number; top: number;
    nextCost: ReturnType<typeof buildCost> | null;
    maxed: boolean; afford: boolean; clickable: boolean;
    head: string[]; note: string[]; rowH: number;
  }
  const rows: Row[] = STRUCT_KEYS.map((key) => {
    const def = STRUCTS[key];
    // The best one standing decides what this row offers: nothing built yet means "build tier I",
    // otherwise it means "raise the one you have".
    let owned: Structure | null = null;
    for (const st of home.structures) {
      if (st.key === key && (!owned || tierOf(st) > tierOf(owned))) owned = st;
    }
    const many = def.multi === true;
    const count = many ? countOwned(home, key) : 0;
    const tier = owned ? tierOf(owned) : 0;
    const top = maxTier(key);
    const nextCost = many ? buildCost(key, count) : owned ? upgradeCost(key, tier) : buildCost(key);
    const maxed = !many && owned !== null && nextCost === null;
    const afford = nextCost !== null && canAfford(player.bag, nextCost, chests);

    let head: string[] = [];
    let note: string[] = [];
    if (maxed) {
      head = [top > 1 ? "top tier reached" : "on deck"];
      note = wrapText(hud, def.tiers[tier - 1].desc, 7 * S, textW);
    } else if (nextCost) {
      const verb = many ? (count > 0 ? "Build another:" : "Build:")
        : owned ? `Upgrade to ${"I".repeat(tier + 1)}:` : "Build:";
      const free = !Object.keys(nextCost).length;
      head = wrapText(hud, free ? "Yours: put it where you like" : `${verb} ${costText(nextCost)}`, 8 * S, textW);
      note = wrapText(hud, many ? "Starts at tier I — raise or move it from the chest itself" : def.tiers[tier].desc, 7 * S, textW);
    }
    const extra = Math.max(0, head.length - 1) * 10 * S + Math.max(0, note.length - 1) * 9 * S;
    return {
      key, def, owned, many, count, tier, top, nextCost, maxed, afford,
      clickable: afford && !maxed, head, note, rowH: baseRowH + extra,
    };
  });
  const h = 20 * S + rows.reduce((a, r) => a + r.rowH, 0) + 30 * S;
  const { x, y } = anchor(p, w, h);
  if (!goldPanel(p, x, y, w, h, "BUILD")) return;
  let ry = y + 18 * S;
  for (const r of rows) {
    const { key, def, owned, many, count, tier, top, maxed, clickable, rowH } = r;

    if (hovering(p, x + 4 * S, ry, w - 8 * S, rowH - 2 * S) && clickable) {
      hud.ctx.fillStyle = "rgba(202,162,58,.15)";
      hud.ctx.fillRect(x + 4 * S, ry, w - 8 * S, rowH - 2 * S);
    }
    // Show the tier this row is OFFERING, not the one already standing: the
    // picture beside "Upgrade to II" is then the thing being paid for. A maxed
    // row has nothing left to offer and shows what it owns.
    const shown = many ? 1 : maxed ? tier : Math.min(top, tier + 1);
    const spr = buildingSprite(key, shown);
    // Drawn buildings stand three tiles tall and would burst the row, so the
    // fit is allowed to go fractional below 1x. At or above it, whole steps
    // only — that is what keeps the small baked sprites crisp.
    const fit = Math.min((rowH - 12 * S) / iconH(spr, 1), (34 * S) / iconW(spr, 1));
    const isc = fit >= 1 ? Math.floor(fit) : fit;
    icon(p, spr, x + 27 * S - iconW(spr, isc) / 2, ry + (rowH - iconH(spr, isc)) / 2, isc);

    const label = many
      ? (count > 0 ? `${def.name}  x${count}` : def.name)
      : tier > 0 ? `${def.name}  ${"I".repeat(tier)}` : def.name;
    hudText(hud, label, x + 48 * S, ry + 9 * S, 10 * S, clickable || maxed ? "#f3eedd" : "#8a8070", "left", true);
    if (top > 1) {
      const right = many ? `${count} built` : tier > 0 ? `tier ${tier} / ${top}` : `tier 0 / ${top}`;
      hudText(hud, right, x + w - 12 * S, ry + 9 * S, 7 * S, "#e8dcc0", "right");
    }
    // Both blocks are already wrapped; each line simply follows the last.
    const headColor = maxed ? "#9fe8a8" : r.afford ? "#b9e07f" : "#d96a5a";
    const afterHead = hudLines(hud, r.head, x + 48 * S, ry + 21 * S, 8 * S, headColor);
    hudLines(hud, r.note, x + 48 * S, Math.max(afterHead, ry + 31 * S), 7 * S, "rgba(220,214,190,.6)");
    if (clickable) {
      const ryy = ry;
      const target = many ? null : owned;
      p.hotspots.push({
        x: x + 4 * S, y: ryy, w: w - 8 * S, h: rowH - 2 * S,
        fn: target ? () => p.act.upgrade(target) : () => p.act.startPlacing(key),
      });
    }
    if (owned && !many) {
      textButton(p, x + w - moveW - 10 * S, ry + rowH - 19 * S, moveW, 13 * S, "MOVE", () => p.act.startPlacing(key, owned), { color: "#8fd8ff" });
    }
    ry += rowH;
  }
  hudText(hud, hud.touchInput ? "Moving is free: MOVE, or hold a finger on the thing" : "Moving is free: MOVE, or right click the thing on deck",
    x + w / 2, y + h - 10 * S, 7 * S, "rgba(220,214,190,.6)", "center", false, w - 12 * S);
}

function drawPlacingHint(p: { hud: HudCtx; ui: UiState }): void {
  const { hud, ui } = p;
  const key = ui.placing;
  if (!key) return;
  const what = `${ui.moving ? "Moving" : "Placing"}: ${STRUCTS[key].name}`;
  const msg = hud.touchInput
    ? `${what} — tap a square on deck, tap it again to put it there`
    : `${what} — click a clear square on deck ([Esc] cancel)`;
  hudText(hud, msg, hud.screenW / 2, (hud.contentTop ?? 0) + 18 * hud.scale, 9 * hud.scale, "#9fe8a8", "center", true);
}

/* ---------------- Skills ---------------- */

function drawSkills(p: PanelInput): void {
  const { hud } = p;
  const { scale: S } = hud;
  const w = 216 * S;
  const rows = Object.keys(skills) as (keyof typeof skills)[];
  // 74 rather than 62: the last ten pixels are the rune-effect line below the
  // fed status. Reserved unconditionally even when nothing is up — a window
  // that changes height as a buff expires is worse than ten idle pixels.
  const h = 20 * S + rows.length * 26 * S + 74 * S;
  const { x, y } = anchor(p, w, h);
  if (!goldPanel(p, x, y, w, h, "SKILLS")) return;
  let ry = y + 20 * S;
  for (const key of rows) {
    const s = skills[key];
    const need = skillNeed(s);
    const pct = s.active ? Math.floor((s.pts / need) * 100) : 0;
    hudText(hud, s.name, x + 10 * S, ry + 5 * S, 8 * S, "#f3eedd", "left", true);
    // Worn Distance (the Hunter set) shows beside the trained level, never
    // folded into it: the bar and the percentage are training, the bonus is not.
    const worn = key === "dist" ? distanceSkill(p.player.eq) - s.lv : 0;
    hudText(hud, worn > 0 ? `Lv ${s.lv} +${worn}` : `Lv ${s.lv}`, x + w - 46 * S, ry + 5 * S, 8 * S, "#ffe9a8", "right");
    hudText(hud, `${pct}%`, x + w - 12 * S, ry + 5 * S, 8 * S, s.active ? "#cfe8d2" : "#8a8070", "right");
    skillBar(p, x + 10 * S, ry + 11 * S, w - 22 * S, 6 * S, s.active ? s.pts / need : 0, s.color);
    if (!s.active) hudText(hud, "(coming soon)", x + 12 * S, ry + 14 * S, 6 * S, "rgba(220,214,190,.45)");
    ry += 26 * S;
  }

  // ---- stance: three buttons, because a fight mode is a choice, not a toggle
  hudText(hud, "Stance", x + 10 * S, ry + 5 * S, 7 * S, "rgba(220,214,190,.7)");
  const cur = stance();
  const bw = (w - 20 * S) / STANCES.length;
  const by = ry + 11 * S;
  STANCES.forEach((st, i) => {
    const bx = x + 10 * S + i * bw;
    const on = st === cur;
    buttonBox(hud.ctx, bx + 1 * S, by, bw - 2 * S, 14 * S, S, {
      on, face: on ? "rgba(0,0,0,.45)" : "rgba(0,0,0,.2)",
      hover: hovering(p, bx + 1 * S, by, bw - 2 * S, 14 * S),
      accent: on ? STANCE_COLOR[st] : undefined,
    });
    hudText(hud, STANCE_LABEL[st], bx + bw / 2, by + 7 * S, 7 * S, on ? STANCE_COLOR[st] : "rgba(220,214,190,.55)", "center", on);
    p.hotspots.push({ x: bx + 1 * S, y: by, w: bw - 2 * S, h: 14 * S, fn: () => setStance(st) });
  });

  // ---- what those numbers actually come out as, so the maths is inspectable
  const pl = p.player;
  const maxMelee = attackPower(pl.level, pl.eq);
  const spec = Math.round((mastery("sword") - 1) * 100);
  hudText(hud, `Max hit ${Math.round(maxMelee * MIN_HIT_RATIO)}–${maxMelee}`, x + 10 * S, ry + 33 * S, 7 * S, "#e8dcc0");
  hudText(hud, spec > 0 ? `Specialist +${spec}%` : "Hybrid — no specialist bonus", x + w - 12 * S, ry + 33 * S, 7 * S, spec > 0 ? "#9fe8a8" : "rgba(220,214,190,.5)", "right");
  hudText(hud, `Armor ${defenseArmor(pl.eq)} · shield block ≤${shieldBlockMax(pl.eq).toFixed(1)}`, x + 10 * S, ry + 43 * S, 7 * S, "rgba(154,208,255,.8)");

  // fed status (Tibia-style regeneration): time left, or a nudge to eat
  const fed = pl.fedS;
  if (fed > 0) {
    const mm = Math.floor(fed / 60);
    const ss = Math.floor(fed % 60).toString().padStart(2, "0");
    hudText(hud, `Fed ${mm}:${ss} — regenerating`, x + 10 * S, ry + 53 * S, 7 * S, "#9ad08a");
  } else {
    hudText(hud, "Hungry — eat food to regenerate", x + 10 * S, ry + 53 * S, 7 * S, "rgba(224,160,106,.9)");
  }

  /* Whatever a rune is currently doing to you, on one line. */
  const b = pl.buffs;
  const secs = (v: number) => `${Math.ceil(v)}s`;
  const marks: [string, string][] = [];
  if (b.debt > 0) marks.push([`BURNING ${secs(b.debt)}`, "#ff8a2a"]);
  if (b.fury > 0) marks.push([`Fury ${secs(b.fury)}`, "#e01e5a"]);
  if (b.aegis > 0) marks.push([`Guard ${secs(b.aegis)}`, "#dfe6f2"]);
  if (b.haste > 0) marks.push([`Speed ${secs(b.haste)}`, "#ffd23a"]);
  if (b.haste <= 0 && b.slow > 0) marks.push([`Slowed ${secs(b.slow)}`, "#3a8fe0"]);
  if (b.fury <= 0 && b.debt <= 0 && b.furyLock > 0) {
    marks.push([`Fury in ${Math.ceil(b.furyLock / 60)}m`, "rgba(184,224,30,.55)"]);
  }
  if (marks.length) {
    let mx = x + 10 * S;
    for (const [label, col] of marks) {
      hudText(hud, label, mx, ry + 63 * S, 7 * S, col);
      mx += (label.length * 4.4 + 8) * S;
    }
  }
}

/* ---------------- Equipment ---------------- */

const SLOT_LABEL: Readonly<Record<EqSlot, string>> = {
  amulet: "Amulet", head: "Head", ring: "Ring", weapon: "Weapon",
  body: "Body", shield: "Shield", legs: "Legs", boots: "Boots",
};

/** Equipment grid arranged like Tibia's paperdoll: amulet & head up top, the two hands flanking the
 *  body, ring & legs below, boots at the foot, and the ammo slot the player loads by hand. Empty
 *  cells keep the diamond. */
type EqCell = EqSlot | "ammo" | "backpack" | null;
const EQ_LAYOUT: readonly EqCell[] = [
  "amulet", "head",   "backpack",
  "weapon", "body",   "shield",
  "ring",   "legs",   "ammo",
  null,     "boots",  null,
];

function drawEquip(p: PanelInput): void {
  const { hud, player } = p;
  const { ctx, scale: S } = hud;
  const slot = 30 * S;
  const gap = 6 * S;
  const cols = 3;
  const rows = 4;
  const gridW = slot * cols + gap * (cols - 1);
  const w = dockedW(p, gridW + 28 * S);
  const h = 20 * S + slot * rows + gap * (rows - 1) + 60 * S;
  const { x, y } = anchor(p, w, h);
  if (!goldPanel(p, x, y, w, h, "EQUIPMENT")) return;
  const gx = x + (w - gridW) / 2;
  const gy = y + 20 * S;
  const ammoKind = activeArrow(player.bag, player.ammo);
  /** What lies in a slot, or the shape of what goes there. A painted shape needs no
   *  name under it; a drawn one leaves room for that. */
  const inside = (spr: HTMLCanvasElement, cx: number, cy: number, shape: HTMLCanvasElement | null, name: string, full: boolean): void => {
    const art = full ? spr : shape ?? spr;
    if (!full && !shape) ctx.globalAlpha = 0.4;
    icon(p, art, cx + (slot - iconW(art, 2 * S)) / 2, cy + (slot - iconH(art, 2 * S)) / 2 - (shape ? 0 : 3 * S), 2 * S);
    ctx.globalAlpha = 1;
    if (!shape) hudText(hud, name, cx + slot / 2, cy + slot - 5 * S, 6 * S, `rgba(220,214,190,${full ? 0.8 : 0.5})`, "center");
  };
  EQ_LAYOUT.forEach((cell, i) => {
    if (cell === null) return;
    const cx = gx + (i % cols) * (slot + gap);
    const cy = gy + Math.floor(i / cols) * (slot + gap);

    if (cell === "backpack") {
      /* A REAL slot now, not a button that opens a window. The backpack is a thing you wear: drag
       * one in to put it on, drag it out to take it off, and with the slot empty you are carrying
       * nothing to carry things in. */
      const worn = player.pack;
      slotCell(ctx, cx, cy, slot, slot, S, {
        hover: hovering(p, cx, cy, slot, slot),
        accent: worn ? CHROME.slotFilled : undefined,
      });
      inside(itemSprite("backpack"), cx, cy, piece("slot-pack"), "Bag", !!worn);
      /* Registered as a drop target EVEN WHEN EMPTY. */
      p.itemSlots.push({ x: cx, y: cy, w: slot, h: slot, index: 0, kind: "backpack", n: worn ? 1 : 0, eqSlot: "pack" });
      if (worn) {
        const used = (worn.items ?? []).filter((q) => q !== null).length;
        hudText(hud, `${used}/${worn.items?.length ?? 0}`, cx + slot - 3 * S, cy + slot - 5 * S, 6 * S, "#ffe9a8", "right", true);
        p.hotspots.push({ x: cx, y: cy, w: slot, h: slot,
          fn: () => (p.ui.lookMode ? p.act.look(worn.kind) : p.act.openBag()) });
      }
      return;
    }

    if (cell === "ammo") {
      slotCell(ctx, cx, cy, slot, slot, S, {
        hover: hovering(p, cx, cy, slot, slot),
        accent: ammoKind ? CHROME.slotFilled : undefined,
      });
      // An explicit pick is worth showing: "auto" and "I chose these" behave
      // differently the moment the stack runs out.
      const chosen = player.ammo !== null && ammoKind === player.ammo;
      inside(itemSprite(ammoKind ?? "arrow"), cx, cy, piece("slot-ammo"), chosen ? "Ammo *" : "Ammo", !!ammoKind);
      if (chosen && piece("slot-ammo")) hudText(hud, "*", cx + 5 * S, cy + 6 * S, 8 * S, "#ffe9a8", "center", true);
      if (ammoKind) {
        const n = bagCount(player.bag, ammoKind);
        hudText(hud, `${n}`, cx + slot - 3 * S, cy + slot - 5 * S, 7 * S, "#ffe9a8", "right", true);
        // Registered so the long-press/right-click context menu can find it — without this the Ammo
        // cell was the one paperdoll slot "Look" could never reach, even though the same arrows in
        // the bag work fine. lookOnly keeps it out of probeSlotDrag: this stack is chosen by
        // cycling, not by dragging a single item in or out.
        p.itemSlots.push({ x: cx, y: cy, w: slot, h: slot, index: 0, kind: ammoKind, n, lookOnly: true });
      }
      // Clicking cycles through the ammo actually in the bag. Look mode still
      // inspects, so the slot never stops being readable.
      const k = ammoKind;
      p.hotspots.push({
        x: cx, y: cy, w: slot, h: slot,
        fn: () => (p.ui.lookMode && k ? p.act.look(k) : p.act.cycleAmmo()),
      });
      return;
    }

    const key = cell;
    const equipped = player.eq[key];
    slotCell(ctx, cx, cy, slot, slot, S, {
      hover: hovering(p, cx, cy, slot, slot),
      accent: equipped ? CHROME.slotFilled : undefined,
    });
    inside(equipped ? itemSprite(equipped) : slotSprite(key), cx, cy, piece(`slot-${key}`), SLOT_LABEL[key], !!equipped);
    if (equipped) {
      const eqk = equipped;
      // register as a draggable item cell so worn gear can be dragged straight
      // to the ground / bag / storage chest, exactly like a backpack item
      p.itemSlots.push({ x: cx, y: cy, w: slot, h: slot, index: 0, kind: eqk, n: 1, eqSlot: key });
      p.hotspots.push({ x: cx, y: cy, w: slot, h: slot, fn: () => (p.ui.lookMode ? p.act.look(eqk) : p.act.unequip(key)) });
    } else {
      // an empty cell takes a drop too
      p.itemSlots.push({ x: cx, y: cy, w: slot, h: slot, index: 0, kind: "backpack", n: 0, eqSlot: key });
    }
  });

  let sy = gy + slot * rows + gap * (rows - 1) + 10 * S;
  rope(ctx, x + 6 * S, sy, w - 12 * S, S);
  sy += 10 * S;
  const cap = carryCap(player);
  const used = Math.round(carriedWeight(player));
  const stats: ReadonlyArray<readonly [string, string]> = [
    ["HP", `${Math.ceil(player.hp)} / ${player.maxhp}`],
    ["Cap", `${used} / ${cap} oz`],
  ];
  for (const [k, v] of stats) {
    hudText(hud, k, x + 12 * S, sy, 8 * S, "#cfe8d2");
    hudText(hud, v, x + w - 12 * S, sy, 8 * S, "#ffe9a8", "right");
    sy += 11 * S;
  }
}

/* ---------------- Bag ---------------- */

function drawBag(p: PanelInput): void {
  const { hud, player } = p;
  const { ctx, scale: S } = hud;

  /* Navigated into a pack inside the bag: this window IS a container view now.
   * Tibia never opens a second window for a bag-in-a-bag — it walks the one
   * you clicked in, and the back arrow walks it out again. */
  if (p.win.ref && p.win.ref.c !== "bag") { drawContainerWin(p); return; }

  // No backpack, no window worth drawing — say so plainly instead of showing
  // an empty grid the player will try to click things into.
  if (!player.pack) {
    const w = dockedW(p, 190 * S);
    const h = 62 * S;
    const { x, y } = anchor(p, w, h);
    if (!goldPanel(p, x, y, w, h, "NO BACKPACK")) return;
    hudText(hud, "You are not wearing a backpack.", x + w / 2, y + 26 * S, 8 * S, "#e0a06a", "center");
    hudText(hud, "Drag one onto the Bag slot to carry things.", x + w / 2, y + 40 * S, 7 * S, "rgba(220,214,190,.6)", "center");
    return;
  }

  const ref: ContainerRef = { c: "bag" };
  const slots = slotsOf(ref, refCtx(p));
  if (!slots) return;

  const cols = p.strip ? 1 : 4;
  const allRows = Math.ceil(slots.length / cols);
  const cell = 32 * S;
  const gap = 4 * S;
  const rows = lootRows(p, slots, allRows, cell, gap);
  const gridW = cols * cell + (cols - 1) * gap;
  const w = dockedW(p, gridW + 24 * S);
  const h = 20 * S + rows * cell + (rows - 1) * gap + 20 * S + RESIZE_BAR * S;
  const { x, y } = anchor(p, w, h);
  if (!goldPanel(p, x, y, w, h, "BACKPACK")) return;
  const gx = x + (w - gridW) / 2;
  const gy = y + 20 * S;

  const at = scrollRow(p.win, allRows, rows);
  const from = at * cols;
  const cap = from + rows * cols;
  slots.forEach((stackSlot, i) => {
    /* Cells outside the visible window are skipped completely — not drawn, not clickable, not a
     * drop target. */
    if (i < from || i >= cap) return;
    const v = i - from;
    const cx = gx + (v % cols) * (cell + gap);
    const cy = gy + Math.floor(v / cols) * (cell + gap);
    const hov = hovering(p, cx, cy, cell, cell);
    // A pack inside the bag keeps its gold keyline: it is the one cell whose
    // click OPENS something rather than using it, and that is worth marking.
    slotCell(ctx, cx, cy, cell, cell, S, { hover: hov, accent: stackSlot?.items ? CHROME.gold : undefined });
    if (stackSlot) {
      const spr = itemSprite(stackSlot.kind);
      const dw = iconW(spr, 2 * S);
      const dh = iconH(spr, 2 * S);
      icon(p, spr, cx + (cell - dw) / 2, cy + (cell - dh) / 2, 2 * S);
      if (stackSlot.n > 1) hudText(hud, `${stackSlot.n}`, cx + cell - 3 * S, cy + cell - 5 * S, 7 * S, "#ffe9a8", "right", true);
      if (stackSlot.items) {
        const used = stackSlot.items.filter((q) => q !== null).length;
        hudText(hud, `${used}/${stackSlot.items.length}`, cx + cell / 2, cy + cell - 4 * S, 6 * S,
          used >= stackSlot.items.length ? "#d96a5a" : "rgba(220,214,190,.75)", "center");
      }
      const def = ITEMS[stackSlot.kind];
      const idx = i;
      const k = stackSlot.kind;
      p.itemSlots.push({ x: cx, y: cy, w: cell, h: cell, ref, index: idx, kind: k, n: stackSlot.n });
      if (p.ui.lookMode) {
        p.hotspots.push({ x: cx, y: cy, w: cell, h: cell, fn: () => p.act.look(k) });
      } else if (isContainer(k)) {
        // a pack opens; it is never "used" and never worn from here
        p.hotspots.push({ x: cx, y: cy, w: cell, h: cell, fn: () => p.act.openNested(ref, idx, p.win) });
      } else if (def.slot) {
        p.hotspots.push({ x: cx, y: cy, w: cell, h: cell, fn: () => p.act.equipItem(k, idx) });
      } else if (isUsable(k)) {
        p.hotspots.push({ x: cx, y: cy, w: cell, h: cell, fn: () => p.act.useItem(k, idx, ref) });
      } else {
        p.hotspots.push({ x: cx, y: cy, w: cell, h: cell, fn: () => p.act.moveStack(ref, idx) });
      }
    } else {
      // empty cells take a drop here too — see the note in drawGrid
      p.itemSlots.push({ x: cx, y: cy, w: cell, h: cell, ref, index: i, kind: "wood", n: 0 });
    }
  });
  /* Say so when rows are hidden. Until scrolling exists they are genuinely
   * out of reach, and a window that quietly stops showing half your bag is
   * far worse than one that admits it. */
  if (rows < allRows) {
    scrollBar(p, x + w - (SCROLLBAR_W + 2) * S, gy, rows * (cell + gap) - gap, allRows, rows, at);
  }
  const hint = rows < allRows
    ? `${from + 1}\u2013${Math.min(cap, slots.length)} of ${slots.length}`
    : p.ui.lookMode ? "Look mode — click any item to inspect it"
      : "Click gear to equip · potion/food to use · a pack to open it";
  hudText(hud, hint, x + w / 2, y + h - 13 * S, 7 * S,
    rows < allRows ? "#e8c06a" : "rgba(220,214,190,.6)", "center", false, w - 12 * S);
  resizeGrip(p, x, y, w, h);
}

/** A thing for sale or to be made, in a slot at the left end of its row: as big as whole
 *  pixels allow. */
function rowItem(p: PanelInput, spr: HTMLCanvasElement, x: number, ry: number, rowH: number): void {
  const { ctx, scale: S } = p.hud;
  const zoom = Math.max(1, Math.floor(rowH / 36));
  const side = 36 * zoom;
  const cx = Math.round(x + 24 * S - side / 2);
  const cy = Math.round(ry + (rowH - side) / 2);
  slotCell(ctx, cx, cy, side, side, S);
  const big = Math.max(1, Math.floor((32 * zoom) / Math.max(spr.width, spr.height)));
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(spr, Math.round(cx + (side - spr.width * big) / 2), Math.round(cy + (side - spr.height * big) / 2), spr.width * big, spr.height * big);
}

/** A sum of gold ending at `right`: the number, and the coin before it. */
function price(p: PanelInput, gold: number, right: number, y: number, size: number, color: string): void {
  const { ctx } = p.hud;
  hudText(p.hud, `${gold}`, right, y, size, color, "right", true);
  ctx.font = hudFont(size);
  const spr = itemSprite("goldCoin");
  const side = size * 1.5;
  const sc = side / iconW(spr, 1);
  icon(p, spr, right - ctx.measureText(`${gold}`).width - side - size * 0.3, y - iconH(spr, sc) / 2, sc);
}

function drawForge(p: PanelInput): void {
  const { hud, player, ui, game } = p;
  const { scale: S } = hud;
  const tier = townTier();
  // Tabs the forge cannot serve stay visible but dead: a player should be able
  // to SEE that gem-cutting is what a third island buys.
  if (ui.forgeTab === "gems" && tier < 3) ui.forgeTab = "smelt";

  const smeltables = smeltableRows(player, homeChests(game));
  const rowH = 28 * S;
  /* The GEMS tab counts two rows more than it has trophies: the coal line and the Cut button, both
   * of which live in the body rather than the footer. */
  const bodyRows = ui.forgeTab === "craft" ? RECIPES.length
    : ui.forgeTab === "smelt" ? Math.max(1, smeltables.length)
    : GEM_TROPHIES.length + 2;
  const w = 292 * S;
  const h = 20 * S + 19 * S + Math.min(bodyRows, 12) * rowH + 22 * S;
  const { x, y } = anchor(p, w, h);
  if (!goldPanel(p, x, y, w, h, `FORGE ${"I".repeat(tier)}`)) return;

  let ry = tabRow(p, x, y + 16 * S, w, [
    { id: "craft", label: "CRAFT", on: true },
    { id: "smelt", label: "SMELT", on: true },
    { id: "gems", label: "GEMS", on: tier >= 3 },
  ], ui.forgeTab, (id) => { ui.forgeTab = id as "craft" | "smelt" | "gems"; });

  if (ui.forgeTab === "craft") ry = forgeCraft(p, x, ry, w, rowH);
  else if (ui.forgeTab === "smelt") ry = forgeSmelt(p, x, ry, w, rowH, tier, smeltables);
  else ry = forgeGems(p, x, ry, w, rowH);

  const foot = ui.forgeTab === "craft" ? "Uses your backpack and the chests on your ship"
    : ui.forgeTab === "smelt"
      ? `Burns ${COAL_PER_SMELT} coal per piece · ${tier < 3 ? "better with every island you discover" : "nothing it cannot melt"}`
    : `${GEM_TROPHY_KINDS} different trophies + ${GEM_COAL} coal per gem`;
  hudText(hud, foot, x + w / 2, y + h - 9 * S, 7 * S, "rgba(220,214,190,.6)", "center");
}

function forgeCraft(p: PanelInput, x: number, ry: number, w: number, rowH: number): number {
  const { hud, player } = p;
  const S = hud.scale;
  const bags = [player.bag, ...homeChests(p.game)];
  // Anyone hunting for "make iron" opens CRAFT first and finds three arrows.
  hudText(hud, "Iron, steel and gems are not crafted -> see SMELT", x + w / 2, ry, 7 * S, "rgba(220,214,190,.55)", "center");
  ry += 11 * S;
  for (const r of RECIPES) {
    const ok = canCraftAcross(bags, r) && walletAcross(bags) >= (r.gold ?? 0);
    if (hovering(p, x + 4 * S, ry, w - 8 * S, rowH - 2 * S) && ok) {
      hud.ctx.fillStyle = "rgba(202,162,58,.15)";
      hud.ctx.fillRect(x + 4 * S, ry, w - 8 * S, rowH - 2 * S);
    }
    const spr = itemSprite(r.out);
    rowItem(p, spr, x, ry, rowH - 2 * S);
    hudText(hud, ITEMS[r.out].name, x + 42 * S, ry + 8 * S, 9 * S, ok ? "#f3eedd" : "#8a8070", "left", true);
    hudText(hud, recipeCostText(r), x + 42 * S, ry + 18 * S, 7 * S, ok ? "#b9e07f" : "#d96a5a");
    if (ok) {
      const rr = r; const ryy = ry;
      p.hotspots.push({ x: x + 4 * S, y: ryy, w: w - 8 * S, h: rowH - 2 * S, fn: () => p.act.craft(rr) });
    }
    ry += rowH;
  }
  return ry;
}

/** Rows the SMELT tab shows at once before it scrolls. */
const SMELT_ROWS = 12;

/** Everything the furnace will accept, across the backpack AND every storage chest, one row per
 *  KIND with a count. */
function smeltableRows(player: Player, chests: readonly Bag[]): { kind: ItemKind; n: number }[] {
  const seen = new Map<ItemKind, number>();
  const walk = (bag: Bag): void => {
    for (const sl of bag) {
      if (!sl) continue;
      if (canSmelt(sl.kind)) seen.set(sl.kind, (seen.get(sl.kind) ?? 0) + sl.n);
      if (sl.items) walk(sl.items);
    }
  };
  for (const bag of [player.bag, ...chests]) walk(bag);
  return [...seen].map(([kind, n]) => ({ kind, n }));
}

function forgeSmelt(
  p: PanelInput, x: number, ry: number, w: number, rowH: number,
  tier: number, rows: { kind: ItemKind; n: number }[],
): number {
  const { hud, player } = p;
  const S = hud.scale;
  const coal = countAcross([player.bag, ...homeChests(p.game)], "coal");
  // Coal gets its own line rather than just grey rows. A row that is dark for
  // an unstated reason is indistinguishable from a broken button.
  if (coal < COAL_PER_SMELT) {
    hudText(hud, "NO COAL — the furnace will not light.", x + w / 2, ry, 8 * S, "#d96a5a", "center", true);
    hudText(hud, "Some creatures carry coal.", x + w / 2, ry + 10 * S, 7 * S, "rgba(220,214,190,.55)", "center");
    ry += 22 * S;
  }
  if (!rows.length) {
    hudText(hud, "Nothing you own will melt.", x + w / 2, ry + 6 * S, 8 * S, "rgba(220,214,190,.55)", "center");
    hudText(hud, "Only metal does.", x + w / 2, ry + 16 * S, 7 * S, "rgba(220,214,190,.4)", "center");
    return ry + rowH;
  }
  /* Twelve rows at most, as the window is sized; anything past them scrolls
   * rather than being cut off without a word. */
  const shown = Math.min(rows.length, SMELT_ROWS);
  const scroll = rows.length > shown;
  const first = scroll ? scrollRow(p.win, rows.length, shown) : 0;
  if (scroll) scrollBar(p, x + w - (SCROLLBAR_W + 4) * S, ry, shown * rowH, rows.length, shown, first);
  const rowW = scroll ? w - 8 * S - (SCROLLBAR_W + 4) * S : w - 8 * S;
  for (const row of rows.slice(first, first + shown)) {
    const y = smeltYield(row.kind, tier as 1 | 2 | 3, ITEMS[row.kind].slot);
    const ok = coal >= COAL_PER_SMELT;
    if (hovering(p, x + 4 * S, ry, rowW, rowH - 2 * S) && ok) {
      hud.ctx.fillStyle = "rgba(202,162,58,.15)";
      hud.ctx.fillRect(x + 4 * S, ry, rowW, rowH - 2 * S);
    }
    const spr = itemSprite(row.kind);
    rowItem(p, spr, x, ry, rowH - 2 * S);
    const label = row.n > 1 ? `${ITEMS[row.kind].name}  x${row.n}` : ITEMS[row.kind].name;
    hudText(hud, label, x + 42 * S, ry + 8 * S, 9 * S, ok ? "#f3eedd" : "#8a8070", "left", true);
    const parts = [y.iron > 0 ? `${y.iron} iron` : "", y.steel > 0 ? `${y.steel} steel` : ""].filter(Boolean);
    hudText(hud, `-> ${parts.join(" + ")}`, x + 42 * S, ry + 18 * S, 7 * S, ok ? "#b9e07f" : "#8a8070");
    // What a shop actually pays for it: the number the melt is weighed against.
    const buyer = bestBuyer(row.kind);
    if (buyer) {
      hudText(hud, `${buyer.gold}g at the ${buyer.name}`, x + 4 * S + rowW - 4 * S, ry + 13 * S, 7 * S, "rgba(220,214,190,.45)", "right");
    }
    if (ok) {
      const rr = row; const ryy = ry;
      p.hotspots.push({ x: x + 4 * S, y: ryy, w: rowW, h: rowH - 2 * S, fn: () => p.act.smelt(rr.kind) });
    }
    ry += rowH;
  }
  return ry;
}

/** The GEMS tab: what you are holding, and one button that turns it into an Essential Gem. */
function forgeGems(p: PanelInput, x: number, ry: number, w: number, rowH: number): number {
  const { hud, player } = p;
  const { ctx } = hud;
  const S = hud.scale;
  const bags = [player.bag, ...homeChests(p.game)];
  const coal = countAcross(bags, "coal");
  const held = GEM_TROPHIES.map((t) => ({ t, n: countAcross(bags, t) }));
  const kinds = held.filter((h) => h.n > 0).length;
  const ready = kinds >= GEM_TROPHY_KINDS && coal >= GEM_COAL;

  /** One stock line: banded background, icon fitted to the band, name, count. */
  const stockRow = (kind: ItemKind, n: number, enough: boolean, i: number): void => {
    if (i % 2 === 1) {
      ctx.fillStyle = "rgba(0,0,0,.16)";
      ctx.fillRect(x + 8 * S, ry, w - 16 * S, rowH - 2 * S);
    }
    const spr = itemSprite(kind);
    // fit the icon to the row in BOTH axes: a wide trophy must not reach the
    // name column any more than a tall one may reach the row below
    const box = rowH - 8 * S;
    const sc = Math.max(1, Math.min(
      Math.floor(box / iconH(spr, 1)),
      Math.floor((22 * S) / iconW(spr, 1)),
    ));
    icon(p, spr, x + 12 * S + (22 * S - iconW(spr, sc)) / 2,
      ry + (rowH - 2 * S - iconH(spr, sc)) / 2, sc);
    hudText(hud, ITEMS[kind].name, x + 40 * S, ry + (rowH - 2 * S) / 2, 8 * S,
      n > 0 ? "#f3eedd" : "#6d6659", "left");
    hudText(hud, String(n), x - 14 * S + w, ry + (rowH - 2 * S) / 2, 8 * S,
      enough ? "#b9e07f" : n > 0 ? "#e8dcc0" : "#6d6659", "right");
    ry += rowH;
  };

  held.forEach((h, i) => stockRow(h.t, h.n, h.n > 0, i));
  // coal is an ingredient too, and the one people actually run out of
  stockRow("coal", coal, coal >= GEM_COAL, held.length);

  // the Cut button, sized to its own label and centred
  const bh = Math.max(18 * S, rowH - 6 * S);
  const bw = 160 * S;
  const bx = x + (w - bw) / 2;
  const by = ry + 2 * S;
  buttonBox(ctx, bx, by, bw, bh, S, {
    face: ready ? "rgba(78,52,120,.95)" : undefined, off: !ready,
    accent: ready ? "#c9a6ff" : undefined,
    hover: ready && hovering(p, bx, by, bw, bh),
  });
  const gemSpr = itemSprite("essentialGem");
  const gsc = Math.max(1, Math.floor((bh - 6 * S) / iconH(gemSpr, 1)));
  icon(p, gemSpr, bx + 8 * S, by + (bh - iconH(gemSpr, gsc)) / 2, gsc);
  hudText(hud, ready ? "CUT GEM" : `${kinds}/${GEM_TROPHY_KINDS} kinds · ${coal}/${GEM_COAL} coal`,
    bx + bw / 2 + 6 * S, by + bh / 2, 8.5 * S,
    ready ? "#e0ccff" : "#9a9a9a", "center", true);
  if (ready) p.hotspots.push({ x: bx, y: by, w: bw, h: bh, fn: () => p.act.makeGem() });
  ry += bh + 4 * S;

  return ry;
}

/* ---------------- Alchemy Tower ---------------- */

/** The tower's tabs: the five elemental lanes, then everything older. */
export const TOWER_TABS: readonly { id: string; label: string }[] = [
  ...ELEMENTS.map((el) => ({ id: el, label: ELEMENT_LABEL[el].toUpperCase() })),
  { id: "other", label: "OTHER" },
];

/** What the OTHER tab lists. The elemental tabs are a shop: see offersFor(). */
function towerRows(tab: string): typeof RESEARCH[number][] {
  return tab === "other" ? RESEARCH.filter((r) => r.element === undefined) : [];
}

/** One cost line, materials and gold together. Either half may be empty: the elemental line is
 *  gold-only, the four originals are materials-only, and the strongest crystals are both. */
function priceText(cost: Parameters<typeof costText>[0], gold: number | undefined): string {
  const parts = [costText(cost), gold ? `${gold} gold` : ""].filter(Boolean);
  return parts.join(" + ") || "free";
}

function drawTower(p: PanelInput): void {
  const { hud, player, game, ui } = p;
  const { ctx, scale: S } = hud;
  const tt = townTier();
  const el = ui.towerTab === "other" ? null : (ui.towerTab as Element);
  const rows = towerRows(ui.towerTab);
  const offers = el ? offersFor(el, tt) : [];
  // An element nobody has awakened shows an empty shelf, not a list of locked
  // rows, and says where it is awakened.
  const asleep = el !== null && !isAttuned(el);
  const w = 300 * S;
  const rowH = 34 * S;
  const bodyRows = Math.max(1, rows.length + offers.length);
  const h = 20 * S + 19 * S + (asleep ? rowH : 0) + bodyRows * rowH + 22 * S;
  const { x, y } = anchor(p, w, h);
  if (!goldPanel(p, x, y, w, h, `ALCHEMY TOWER ${"I".repeat(tt)}`)) return;

  let ry = tabRow(p, x, y + 16 * S, w,
    TOWER_TABS.map((t) => ({ id: t.id, label: t.label, on: true })),
    ui.towerTab, (id) => { ui.towerTab = id; });

  const row = (fill: boolean): void => {
    if (fill) {
      ctx.fillStyle = "rgba(202,162,58,.15)";
      ctx.fillRect(x + 4 * S, ry, w - 8 * S, rowH - 2 * S);
    }
  };

  /* Every line in a row gets a width budget, or a long description runs out over the world. */
  const lineW = w - 54 * S;
  const nameW = w - 118 * S;

  if (asleep) {
    hudText(hud, `${ELEMENT_LABEL[el]} is asleep in you`, x + 12 * S, ry + 9 * S, 9 * S, "#c98a5a", "left", true);
    hudText(hud, "Find its altar out in the world and step up to it.", x + 12 * S, ry + 21 * S, 7 * S,
      "rgba(220,214,190,.6)", "left", false, w - 24 * S);
    ry += rowH;
  }

  if (!rows.length && !offers.length && !asleep) {
    hudText(hud, "Nothing at this tier yet.", x + w / 2, ry + 10 * S, 8 * S, "rgba(220,214,190,.55)", "center");
    ry += rowH;
  }

  // --- the elemental shelf: five crystals, bought outright ---
  for (const o of offers) {
    const affordable = canAfford(player.bag, o.cost, homeChests(game))
      && walletAcross([player.bag, ...homeChests(game)]) >= o.gold;
    row(hovering(p, x + 4 * S, ry, w - 8 * S, rowH - 2 * S) && affordable);
    const spr = itemSprite(o.crystal);
    rowItem(p, spr, x, ry, rowH - 2 * S);
    hudText(hud, ITEMS[o.crystal].name, x + 42 * S, ry + 8 * S, 9 * S, "#f3eedd", "left", true, nameW);
    hudText(hud, `owned: ${bagCount(player.bag, o.crystal)}`, x + w - 12 * S, ry + 8 * S, 7 * S, "#e8dcc0", "right");
    hudText(hud, `Buy x${o.buyN}:  ${priceText(o.cost, o.gold)}`, x + 42 * S, ry + 19 * S, 7 * S, affordable ? "#b9e07f" : "#d96a5a", "left", false, lineW);
    hudText(hud, o.desc, x + 42 * S, ry + 28 * S, 6.5 * S, "rgba(220,214,190,.5)", "left", false, lineW);
    if (affordable) {
      const id = o.id;
      const ryy = ry;
      p.hotspots.push({ x: x + 4 * S, y: ryy, w: w - 8 * S, h: rowH - 2 * S, fn: () => p.act.buyOffer(id) });
    }
    ry += rowH;
  }

  // --- the non-elemental shelf: the two originals, then the five crystals ---
  for (const r of rows) {
    const researched = isResearched(r.id);
    const cost = researched ? r.buyCost : r.researchCost;
    const gold = researched ? r.buyGold : r.researchGold;
    const affordable = canAfford(player.bag, cost, homeChests(game))
      && walletAcross([player.bag, ...homeChests(game)]) >= (gold ?? 0);
    // The level gate outranks money. A row the character is too low for says so and says nothing
    // about gold — "need 2500 gold" in front of a level-12 character reads as "save up", which is
    // the wrong lesson and a long one to unlearn.
    const tooLow = !levelOk(r, player.level);
    const clickable = !tooLow && affordable && (researched || towerTierOk(r, tt));
    row(hovering(p, x + 4 * S, ry, w - 8 * S, rowH - 2 * S) && clickable);
    const spr = itemSprite(r.crystal);
    rowItem(p, spr, x, ry, rowH - 2 * S);
    hudText(hud, r.name, x + 42 * S, ry + 8 * S, 9 * S, tooLow ? "rgba(243,238,221,.45)" : "#f3eedd", "left", true, nameW);
    if (tooLow) {
      hudText(hud, `level ${r.minLevel}`, x + w - 12 * S, ry + 8 * S, 7 * S, "#c98a5a", "right");
      hudText(hud, `Needs level ${r.minLevel} — you are ${player.level}`, x + 42 * S, ry + 19 * S, 7 * S, "#c98a5a", "left", false, lineW);
    } else if (researched) {
      hudText(hud, `owned: ${bagCount(player.bag, r.crystal)}`, x + w - 12 * S, ry + 8 * S, 7 * S, "#e8dcc0", "right");
      hudText(hud, `Buy x${r.buyN}:  ${priceText(r.buyCost, r.buyGold)}`, x + 42 * S, ry + 19 * S, 7 * S, affordable ? "#b9e07f" : "#d96a5a", "left", false, lineW);
    } else {
      hudText(hud, "LOCKED", x + w - 12 * S, ry + 8 * S, 7 * S, "#c98a5a", "right");
      hudText(hud, `Research:  ${priceText(r.researchCost, r.researchGold)}`, x + 42 * S, ry + 19 * S, 7 * S, affordable ? "#c9a6ff" : "#d96a5a", "left", false, lineW);
    }
    hudText(hud, r.desc, x + 42 * S, ry + 28 * S, 6.5 * S, "rgba(220,214,190,.5)", "left", false, lineW);
    if (clickable) {
      const id = r.id;
      const ryy = ry;
      const fn = researched ? () => p.act.buyCrystal(id) : () => p.act.research(id);
      p.hotspots.push({ x: x + 4 * S, y: ryy, w: w - 8 * S, h: rowH - 2 * S, fn });
    }
    ry += rowH;
  }

  const foot = ui.towerTab === "other"
    ? "No tiers, never hidden — gated by level"
    : asleep
      ? "Each element is awakened once, for good"
      : tt < 3 ? `Tier ${tt} · stronger ones for every island you discover` : `Tier ${tt} · there is nothing stronger`;
  hudText(hud, foot, x + w / 2, y + h - 9 * S, 7 * S, "rgba(220,214,190,.6)", "center");
}

/* ---------------- Corpse loot & floor containers ---------------- */

/** A corpse, or a container lying on the ground. One renderer, because from the player's side they
 *  are the same object: a grid of slots out in the world that you can take from, drop into, and
 *  walk away from. */
function drawWorldContainer(
  p: PanelInput, ref: ContainerRef, topTitle: string, onTakeAll: () => void,
): void {
  const { hud } = p;
  const { ctx, scale: S } = hud;
  const slots = slotsOf(ref, refCtx(p));
  if (!slots) return;

  const cols = p.strip ? 1 : 4;
  const allRows = Math.ceil(slots.length / cols);
  const cell = 30 * S;
  const gap = 4 * S;
  const rows = lootRows(p, slots, allRows, cell, gap);
  const gridW = cols * cell + (cols - 1) * gap;
  const w = dockedW(p, gridW + 24 * S);
  const h = 20 * S + rows * cell + (rows - 1) * gap + 30 * S + RESIZE_BAR * S;
  const { x, y } = anchor(p, w, h);
  if (!goldPanel(p, x, y, w, h, topTitle)) return;

  const gx = x + (w - gridW) / 2;
  let gy = y + 18 * S;
  const at = scrollRow(p.win, allRows, rows);
  drawGrid(p, slots, gx, gy, cols, cell, gap, (i) => p.act.moveStack(ref, i), ref, rows, at);
  if (rows < allRows) {
    scrollBar(p, x + w - (SCROLLBAR_W + 2) * S, gy, rows * (cell + gap) - gap, allRows, rows, at);
  }
  gy += rows * (cell + gap) + 4 * S;

  const bw = w - 24 * S;
  const by = y + h - 24 * S;
  buttonBox(ctx, x + 12 * S, by, bw, 14 * S, S, {
    face: "rgba(202,162,58,.25)", accent: CHROME.gold,
    hover: hovering(p, x + 12 * S, by, bw, 14 * S),
  });
  /* "Take all" still empties the WHOLE container, not just the visible rows —
   * it works on the loot, not on what happens to be on screen. */
  hudText(hud, rows < allRows ? `Take all (${slots.length})` : "Take all",
    x + w / 2, by + 7 * S, 8 * S, "#ffe9a8", "center", true, bw - 6 * S);
  p.hotspots.push({ x: x + 12 * S, y: by, w: bw, h: 14 * S, fn: onTakeAll });
  resizeGrip(p, x, y, w, h);
}

/** A pack opened from inside another container, in a window of its very own. */
function drawContainerWin(p: PanelInput): void {
  const { hud } = p;
  const { scale: S } = hud;
  const ref = p.win.ref;
  if (!ref) return;
  const slots = slotsOf(ref, refCtx(p));
  if (!slots) return;

  const cols = p.strip ? 1 : 4;
  const allRows = Math.ceil(slots.length / cols);
  const cell = 32 * S;
  const gap = 4 * S;
  const rows = lootRows(p, slots, allRows, cell, gap);
  const gridW = cols * cell + (cols - 1) * gap;
  const w = dockedW(p, gridW + 24 * S);
  const h = 20 * S + rows * cell + (rows - 1) * gap + 16 * S + RESIZE_BAR * S;
  const { x, y } = anchor(p, w, h);
  if (!goldPanel(p, x, y, w, h, containerTitle(p, ref, "CONTAINER"))) return;
  navBar(p, x, y, ref);

  const gx = x + (w - gridW) / 2;
  const gy = y + 20 * S;
  const at = scrollRow(p.win, allRows, rows);
  drawGrid(p, slots, gx, gy, cols, cell, gap, (i) => p.act.moveStack(ref, i), ref, rows, at);
  if (rows < allRows) {
    scrollBar(p, x + w - (SCROLLBAR_W + 2) * S, gy, rows * (cell + gap) - gap, allRows, rows, at);
  }
  const used = slots.filter((q) => q !== null).length;
  const foot = rows < allRows
    ? `${used}/${slots.length} · ${at * cols + 1}\u2013${Math.min((at + rows) * cols, slots.length)}`
    : `${used}/${slots.length} · ${ref.c === "bag" ? "on your back" : containerHome(ref)}`;
  hudText(hud, foot, x + w / 2, y + h - 11 * S, 6.5 * S,
    rows < allRows ? "#e8c06a" : "rgba(220,214,190,.6)", "center", false, w - 12 * S);
  resizeGrip(p, x, y, w, h);
}

function drawLoot(p: PanelInput): void {
  const c = p.ui.loot;
  if (!c) return;
  drawWorldContainer(p, { c: "corpse", id: c.id }, "CORPSE — loot",
    () => p.act.takeAllLoot(c));
}

function drawFloor(p: PanelInput): void {
  const gi = p.ui.floor;
  if (!gi) return;
  drawWorldContainer(p, { c: "ground", id: gi.id }, ITEMS[gi.kind].name.toUpperCase(),
    () => p.act.takeAllLoot(null));
}

/* ---------------- NPC shop ---------------- */

function drawShop(p: PanelInput): void {
  const { hud, ui, player } = p;
  const npc = ui.npc;
  if (!npc) return;
  const shop = SHOPS[npc.key];
  if (!shop) return;
  const { ctx, scale: S } = hud;
  const w = 300 * S;
  const rowH = 28 * S;
  const rows = shop.entries.filter((e) => (ui.shopTab === "buy" ? e.buy > 0 : e.sell > 0));
  const chrome = 70 * S;
  const { first, count } = listView(p, Math.max(1, rows.length), rowH, chrome);
  const h = 36 * S + count * rowH + 22 * S;
  const { x, y } = anchor(p, w, h);
  if (!goldPanel(p, x, y, w, h, npc.name)) return;
  // Switching tab shows a different list; keeping the old offset would open
  // it part-way down, or past its end.
  tabRow(p, x, y + 16 * S, 140 * S, [{ id: "buy", label: "Buy", on: true }, { id: "sell", label: "Sell", on: true }],
    ui.shopTab, (id) => { ui.shopTab = id as "buy" | "sell"; p.win.scroll = 0; });
  /* Labelled "carried" on purpose: the HUD counts your chests too, and a shop
   * does not. Without the word, the two numbers disagreeing looks like a bug. */
  price(p, player.gold, x + w - 12 * S, y + 24 * S, 8 * S, "#ffe9a8");
  hudText(hud, "carried", x + w - 70 * S, y + 24 * S, 7 * S, "rgba(220,214,190,.6)", "right");
  const listY = y + 34 * S;
  let ry = listY;
  if (rows.length === 0) {
    hudText(hud, ui.shopTab === "buy" ? "Nothing for sale." : "You have nothing to sell here.", x + w / 2, ry + 8 * S, 8 * S, "rgba(220,214,190,.5)", "center");
  }
  if (rows.length > count) {
    scrollBar(p, x + w - (SCROLLBAR_W + 4) * S, listY, count * rowH, rows.length, count, first);
  }
  for (const e of rows.slice(first, first + count)) {
    const cost = ui.shopTab === "buy" ? e.buy : e.sell;
    const have = bagCount(player.bag, e.kind);
    const canDo = ui.shopTab === "buy" ? player.gold >= cost : have > 0;
    if (hovering(p, x + 4 * S, ry, w - 8 * S, rowH - 2 * S) && canDo) {
      ctx.fillStyle = "rgba(202,162,58,.15)";
      ctx.fillRect(x + 4 * S, ry, w - 8 * S, rowH - 2 * S);
    }
    const spr = itemSprite(e.kind);
    rowItem(p, spr, x, ry, rowH - 2 * S);
    const sells = ui.shopTab === "sell";
    hudText(hud, ITEMS[e.kind].name, x + 42 * S, ry + (sells ? 8 : 13) * S, 8.5 * S, canDo ? "#f3eedd" : "#9c9682", "left", true);
    if (sells) hudText(hud, `you have ${have}`, x + 42 * S, ry + 19 * S, 7 * S, "rgba(220,214,190,.65)");
    price(p, cost, x + w - (rows.length > count ? SCROLLBAR_W + 10 : 14) * S, ry + 13 * S, 9 * S, canDo ? "#ffe9a8" : "#e07a6a");
    if (canDo) {
      const kind = e.kind;
      const ryy = ry;
      p.hotspots.push({
        x: x + 4 * S, y: ryy, w: w - 8 * S, h: rowH - 2 * S,
        fn: () => (ui.shopTab === "buy" ? p.act.buy(kind) : p.act.sell(kind)),
      });
    }
    ry += rowH;
  }
  hudText(hud, "Click a row to trade one · [Esc] to leave", x + w / 2, y + h - 9 * S, 7 * S, "rgba(220,214,190,.6)", "center");
}

/* ---------------- Quests ---------------- */

/** Everything the player has taken on. Today that is the errands off the task
 *  board; pack 10 brings the quests of the isles. */
function drawQuests(p: PanelInput): void {
  const { hud } = p;
  const { scale: S } = hud;
  const taken = activeTasks();
  const w = 280 * S;
  const rowH = 34 * S;
  const h = 20 * S + Math.max(1, taken.length) * rowH + 6 * S;
  const { x, y } = anchor(p, w, h);
  if (!goldPanel(p, x, y, w, h, "QUEST LOG")) return;
  let ry = y + 18 * S;
  if (!taken.length) {
    hudText(hud, "Nothing taken on yet.", x + 12 * S, ry + 9 * S, 8 * S, "#e8dcc0", "left");
    hudText(hud, `The ${whoseRole("tasks")} in town has work for you.`, x + 12 * S, ry + 21 * S, 7 * S,
      "rgba(220,214,190,.6)", "left");
    return;
  }
  for (const def of taken) {
    const n = progressOf(def);
    const done = isComplete(def);
    hudText(hud, def.title, x + 12 * S, ry + 7 * S, 9 * S, done ? "#9fe8a8" : "#f3eedd", "left", true, w - 80 * S);
    hudText(hud, done ? "hand it in" : `${n} / ${def.goal.need}`, x + w - 12 * S, ry + 7 * S, 8 * S,
      done ? "#9fe8a8" : "#ffe9a8", "right");
    hudText(hud, def.desc, x + 12 * S, ry + 17 * S, 7 * S, "rgba(220,214,190,.6)", "left", false, w - 24 * S);
    skillBar(p, x + 12 * S, ry + 23 * S, w - 24 * S, 5 * S, n / def.goal.need, done ? "#9fe8a8" : "#caa15a");
    ry += rowH;
  }
}

/* ---------------- Task board ---------------- */

/** `points` is what the errand pays THIS character: none far below his level. */
function rewardText(r: TaskReward, points: number = r.points): string {
  const parts: string[] = [points > 0 ? `${points} TP` : "no TP"];
  if (r.gold) parts.push(`${r.gold}g`);
  if (r.exp) parts.push(`${r.exp}xp`);
  return parts.join(" \u00b7 ");
}

/**
 * The task board: what is in hand, and what else is offered at this level,
 * easiest first. The lower list scrolls. A row shows its tally only when there
 * is one; a dropped errand keeps its number and says so. The second tab is what
 * the points buy, drawn by `drawShelf`.
 */
function drawTasks(p: PanelInput): void {
  const { hud, player } = p;
  const { ctx, scale: S } = hud;

  const inHand = activeTasks();
  /* `offeredTasks` already sorts easiest first; the filter only drops what is
   * in hand, so the order the player reads down the board is the order the
   * creatures get harder. */
  const avail = offeredTasks(player.level).filter((t) => !taskInHand(t.id));

  const w = 330 * S;
  const headerH = 24 * S;
  const tabH = 18 * S;
  const handRowH = 44 * S;
  const taskRowH = 30 * S;
  const shelfRowH = 26 * S;
  const labelH = 12 * S;
  const handH = inHand.length ? inHand.length * handRowH : 24 * S;
  const onShop = p.ui.taskTab === "shop";
  const chrome = 18 * S + headerH + tabH + labelH + handH + labelH + 16 * S;
  const shelfRows = onShop ? shelfList() : [];
  const shopChrome = 18 * S + headerH + tabH + labelH + 16 * S;
  /* One list per tab, and only the showing one asks for a view: the scroll
   * offset belongs to the window, and sizing the hidden list would clamp it
   * to the wrong length. */
  const { first, count } = onShop
    ? listView(p, Math.max(1, shelfRows.length), shelfRowH, shopChrome)
    : listView(p, Math.max(1, avail.length), taskRowH, chrome);
  const shown = onShop ? [] : avail.slice(first, first + count);
  const shelfShown = shelfRows.slice(first, first + count);
  const h = onShop ? shopChrome + shelfShown.length * shelfRowH : chrome + shown.length * taskRowH;

  const { x, y } = anchor(p, w, h);
  if (!goldPanel(p, x, y, w, h, `TASK BOARD \u2014 ${whoseRole("tasks")}`)) return;

  let ry = y + 18 * S;
  hudText(hud, `Task Points: ${player.taskPoints}`, x + 12 * S, ry + 6 * S, 9 * S, "#9ad0ff", "left", true);
  hudText(hud, `lifetime ${pointsEarned()}`, x + w - 12 * S, ry + 6 * S, 7 * S, "rgba(220,214,190,.55)", "right");
  ry += headerH;

  const tabW = 62 * S;
  ([["tasks", "Tasks"], ["shop", "Shop"]] as const).forEach(([tab, label], i) => {
    const tx = x + 12 * S + i * (tabW + 6 * S);
    const on = p.ui.taskTab === tab;
    buttonBox(ctx, tx, ry, tabW, 13 * S, S, {
      on, face: on ? "rgba(202,162,58,.3)" : undefined,
      hover: hovering(p, tx, ry, tabW, 13 * S), accent: on ? CHROME.gold : undefined,
    });
    hudText(hud, label, tx + tabW / 2, ry + 6.5 * S, 8 * S, on ? "#ffe9a8" : "#cfa86a", "center", true);
    const ty = ry;
    // The two tabs are different lists; an offset carried across opens the
    // other one part-way down, or past its end.
    p.hotspots.push({ x: tx, y: ty, w: tabW, h: 13 * S, fn: () => { p.ui.taskTab = tab; p.win.scroll = 0; } });
  });
  ry += tabH;

  if (onShop) {
    drawShelf(p, x, y, ry, w, h, shelfRows, shelfShown, first, count, shelfRowH, labelH);
    return;
  }

  /* ---- in hand ---- */
  hudText(hud, `IN HAND \u2014 ${inHand.length}/${maxActive()}`, x + 12 * S, ry + 6 * S, 7 * S,
    "rgba(255,233,168,.85)", "left", true);
  ry += labelH;
  if (!inHand.length) {
    hudText(hud, `Nothing in hand. Take up to ${maxActive() > 3 ? "four" : "three"} below.`, x + 14 * S, ry + 8 * S, 8 * S,
      "rgba(220,214,190,.6)", "left");
    ry += 24 * S;
  }
  for (const t of inHand) {
    const need = t.goal.need;
    const prog = progressOf(t);
    const complete = isComplete(t);
    const fits = rewardFits(player, t);
    ctx.fillStyle = "rgba(20,30,40,.5)";
    ctx.fillRect(x + 8 * S, ry, w - 16 * S, handRowH - 6 * S);
    hudText(hud, t.title, x + 14 * S, ry + 9 * S, 8.5 * S, complete ? "#9fe8a8" : "#ffe9a8", "left", true,
      w - 120 * S);
    hudText(hud, t.desc, x + 14 * S, ry + 19 * S, 6 * S, "rgba(220,214,190,.6)", "left", false, w - 120 * S);
    skillBar(p, x + 14 * S, ry + 24 * S, w - 118 * S, 5 * S, prog / need, complete ? "#9fe8a8" : "#caa15a");
    hudText(hud, `${prog}/${need}`, x + 14 * S, ry + 34 * S, 7 * S, complete ? "#9fe8a8" : "#e8dcc0");
    hudText(hud, "[drop]", x + 62 * S, ry + 34 * S, 6.5 * S, "rgba(230,130,110,.85)", "left");
    const did = t.id;
    p.hotspots.push({ x: x + 60 * S, y: ry + 28 * S, w: 40 * S, h: 12 * S, fn: () => p.act.abandonTask(did) });

    const bw = 78 * S, bh = 24 * S, bx = x + w - bw - 10 * S, by = ry + 7 * S;
    const canHand = complete && fits;
    buttonBox(ctx, bx, by, bw, bh, S, {
      face: canHand ? "rgba(52,110,52,.92)" : undefined, off: !canHand,
      accent: canHand ? "#9fe8a8" : undefined,
      hover: canHand && hovering(p, bx, by, bw, bh),
    });
    const label = canHand ? "HAND IN" : complete ? "bag full" : "in progress";
    hudText(hud, label, bx + bw / 2, by + bh / 2, 8 * S, canHand ? "#eaffea" : "#9a9a9a", "center", true);
    if (canHand) p.hotspots.push({ x: bx, y: by, w: bw, h: bh, fn: () => p.act.handInTask(did) });
    ry += handRowH;
  }

  /* ---- on the board ---- */
  const full = inHand.length >= maxActive();
  const head = full ? "ON THE BOARD \u2014 hands full"
    : avail.length > count ? `ON THE BOARD \u2014 ${avail.length}, easiest first`
    : "ON THE BOARD";
  hudText(hud, head, x + 12 * S, ry + 6 * S, 7 * S, "rgba(255,233,168,.85)", "left", true);
  ry += labelH;
  const listY = ry;
  if (avail.length > count) {
    scrollBar(p, x + w - (SCROLLBAR_W + 4) * S, listY, count * taskRowH, avail.length, count, first);
  }
  for (const t of shown) {
    const prog = progressOf(t);
    const ready = isComplete(t);
    const done = claimsOf(t.id);
    const rowW = avail.length > count ? w - 12 * S - (SCROLLBAR_W + 4) * S : w - 12 * S;
    if (!full && hovering(p, x + 6 * S, ry, rowW, taskRowH - 2 * S)) {
      ctx.fillStyle = "rgba(202,162,58,.15)";
      ctx.fillRect(x + 6 * S, ry, rowW, taskRowH - 2 * S);
    }
    const col = full ? "#8a8070" : ready ? "#9fe8a8" : "#f3eedd";
    /* The repeat count is worth a word: "x3 done" is the difference between
     * "I have never taken this" and "this is my fourth hundred orcs". */
    const tail = done ? `  \u00d7${done} done` : "";
    const rx = x + 6 * S + rowW - 6 * S;
    hudText(hud, t.title + tail, x + 12 * S, ry + 9 * S, 8.5 * S, col, "left", true, rowW - 104 * S);
    hudText(hud, t.desc, x + 12 * S, ry + 19 * S, 6 * S, "rgba(220,214,190,.55)", "left", false, rowW - 104 * S);
    /* No tally until there is one to show: an errand counts from the moment it
     * is taken, so "0/100" on an untouched row would read as lost progress. */
    hudText(hud, prog > 0 ? `${prog}/${t.goal.need}` : `${t.goal.need} kills`, rx, ry + 9 * S, 7 * S,
      ready ? "#9fe8a8" : prog > 0 ? "rgba(255,233,168,.8)" : "rgba(220,214,190,.6)", "right");
    hudText(hud, rewardText(t.reward, pointsFor(t, player.level)), rx, ry + 20 * S, 6.5 * S, "rgba(202,162,58,.9)", "right");
    if (!full) {
      const id = t.id;
      const yy = ry;
      p.hotspots.push({ x: x + 6 * S, y: yy, w: rowW, h: taskRowH - 2 * S, fn: () => p.act.acceptTask(id) });
    }
    ry += taskRowH;
  }
  hudText(hud, "Counts once taken \u00b7 dropping keeps the tally \u00b7 errands repeat", x + w / 2,
    y + h - 8 * S, 6.5 * S, "rgba(220,214,190,.55)", "center");
}

/* ---------------- What Task Points buy ---------------- */

type ShelfRow = { rank: number } | { entry: ShelfEntry };

/** The shelf as the list shows it: each rank, then what it opens. */
function shelfList(): ShelfRow[] {
  const rows: ShelfRow[] = [];
  RANKS.forEach((_, i) => {
    rows.push({ rank: i });
    for (const e of SHELF) if (e.rank === i) rows.push({ entry: e });
  });
  return rows;
}

/**
 * The shelf: the ranks in order, each followed by what it opens.
 *
 * A rank not yet reached shows its stock greyed rather than hidden. The shelf
 * is the one place the game says what the hunting is for, and an empty list
 * would hide the point of the points. The price is written on the button that
 * pays it, which is green only when the click would buy.
 */
function drawShelf(
  p: PanelInput, x: number, y: number, top: number, w: number, h: number,
  rows: readonly ShelfRow[], shown: readonly ShelfRow[], first: number, count: number,
  rowH: number, labelH: number,
): void {
  const { hud, player } = p;
  const { ctx, scale: S } = hud;
  let ry = top;
  const held = rankIndex();
  const nx = nextRank();
  const status = held < 0 ? `NO RANK YET — ${RANKS[0].name} at ${RANKS[0].at}`
    : nx ? `RANK: ${RANKS[held].name.toUpperCase()} — ${nx.name} at ${nx.at}`
    : `RANK: ${RANKS[held].name.toUpperCase()}`;
  hudText(hud, status, x + 12 * S, ry + 6 * S, 7 * S, "rgba(255,233,168,.85)", "left", true);
  ry += labelH;
  const scroll = rows.length > count;
  if (scroll) scrollBar(p, x + w - (SCROLLBAR_W + 4) * S, ry, count * rowH, rows.length, count, first);
  const rowW = scroll ? w - 12 * S - (SCROLLBAR_W + 4) * S : w - 12 * S;
  const rx = x + 6 * S + rowW - 6 * S;
  for (const row of shown) {
    if ("rank" in row) {
      const k = RANKS[row.rank];
      const reached = held >= row.rank;
      hudText(hud, k.name.toUpperCase(), x + 12 * S, ry + rowH - 9 * S, 7.5 * S,
        reached ? "#ffe9a8" : "rgba(170,160,140,.7)", "left", true);
      hudText(hud, `${k.at} lifetime TP`, rx, ry + rowH - 9 * S, 6.5 * S,
        reached ? "rgba(202,162,58,.9)" : "rgba(170,160,140,.6)", "right");
      ry += rowH;
      continue;
    }
    const e = row.entry;
    const st = shelfState(player, e);
    const locked = st === "rank";
    const owned = st === "owned";
    const box = 20 * S;
    const ix = x + 10 * S;
    const iy = ry + (rowH - box) / 2;
    slotCell(ctx, ix, iy, box, box, S);
    const g = e.good;
    const spr = g.type === "item" ? itemSprite(g.item) : g.type === "outfit" ? piece(`outfit-${g.outfit}`) : null;
    if (spr) {
      const sc = 1.4 * S;
      icon(p, spr, ix + (box - iconW(spr, sc)) / 2, iy + (box - iconH(spr, sc)) / 2, sc);
    } else {
      const sz = Math.max(16, Math.floor((box - 4 * S) / 16) * 16);
      drawControlIcon(ctx, g.type === "outfit" ? "equip" : "quest", ix + (box - sz) / 2, iy + (box - sz) / 2, sz, false);
    }
    const bw = 52 * S;
    const bh = 16 * S;
    const tx = ix + box + 6 * S;
    const textW = rx - bw - 6 * S - tx;
    hudText(hud, shelfLabel(e), tx, ry + 9 * S, 8 * S,
      locked ? "#8a8070" : owned ? "#9fe8a8" : "#f3eedd", "left", true, textW);
    hudText(hud, shelfNote(e), tx, ry + 19 * S, 6 * S, "rgba(220,214,190,.55)", "left", false, textW);
    const bx = rx - bw;
    const by = ry + (rowH - bh) / 2;
    const can = st === "ok" || st === "heavy";
    buttonBox(ctx, bx, by, bw, bh, S, {
      face: can ? "rgba(52,110,52,.92)" : undefined, off: !can,
      accent: can ? "#9fe8a8" : undefined,
      hover: can && hovering(p, bx, by, bw, bh),
    });
    hudText(hud, owned ? "owned" : `${e.price} TP`, bx + bw / 2, by + bh / 2, 7.5 * S,
      can ? "#eaffea" : st === "points" ? "#d9a07a" : "#9a9a9a", "center", true);
    if (can) {
      const id = e.id;
      p.hotspots.push({ x: bx, y: by, w: bw, h: bh, fn: () => p.act.buyShelf(id) });
    }
    ry += rowH;
  }
  hudText(hud, "Ranks count every point earned · spending keeps them", x + w / 2,
    y + h - 8 * S, 6.5 * S, "rgba(220,214,190,.55)", "center");
}

/* ---------------- Storage chest (stash) ---------------- */

/** One grid of container cells — the single renderer behind the backpack, the chest, a corpse and a
 *  loot bag on the floor. */
function drawGrid(
  p: PanelInput,
  slots: Bag,
  gx: number,
  gy: number,
  cols: number,
  cell: number,
  gap: number,
  onClick: (index: number) => void,
  ref?: ContainerRef,
  /** Draw only this many rows: Cells outside the window are skipped ENTIRELY — no hotspot, no drop
   *  target. A cell you cannot see must not be able to swallow an item. */
  maxRows?: number,
  /** First visible row. Everything above it is scrolled out of sight. */
  firstRow = 0,
  /** Over a chest a click carries things to and fro. Nobody drinks a potion there
   *  because they wanted to put it away. */
  carries = false,
): void {
  const { hud } = p;
  const { ctx, scale: S } = hud;
  /* The index a cell CARRIES and the place it is DRAWN come apart the moment the grid scrolls.
   * Everything registered — hotspot, drop target, tooltip — uses the true index `i`; only the
   * position uses the visible one. */
  const from = firstRow * cols;
  const cap = maxRows === undefined ? slots.length : Math.min(slots.length, from + maxRows * cols);
  slots.forEach((slot, i) => {
    if (i < from || i >= cap) return;
    const v = i - from;
    const cx = gx + (v % cols) * (cell + gap);
    const cy = gy + Math.floor(v / cols) * (cell + gap);
    const hov = hovering(p, cx, cy, cell, cell);
    slotCell(ctx, cx, cy, cell, cell, S, { hover: hov, accent: slot?.items ? CHROME.gold : undefined });
    if (slot) {
      const spr = itemSprite(slot.kind);
      const dw = iconW(spr, 2 * S);
      const dh = iconH(spr, 2 * S);
      icon(p, spr, cx + (cell - dw) / 2, cy + (cell - dh) / 2, 2 * S);
      if (slot.n > 1) hudText(hud, `${slot.n}`, cx + cell - 3 * S, cy + cell - 5 * S, 7 * S, "#ffe9a8", "right", true);
      // a pack shows how full it is, so you can tell your loot bag from your
      // spare without opening either
      if (slot.items) {
        const used = slot.items.filter((q) => q !== null).length;
        hudText(hud, `${used}/${slot.items.length}`, cx + cell / 2, cy + cell - 4 * S, 6 * S,
          used >= slot.items.length ? "#d96a5a" : "rgba(220,214,190,.75)", "center");
      }
      const idx = i;
      const kind = slot.kind;
      const nested = isContainer(kind);
      if (ref) p.itemSlots.push({ x: cx, y: cy, w: cell, h: cell, ref, index: idx, kind, n: slot.n });
      /* A consumable is used where it lies, in every grid that has one. */
      const consumable = !carries && !nested && !ITEMS[kind].slot && isUsable(kind);
      p.hotspots.push({
        x: cx, y: cy, w: cell, h: cell,
        fn: () => (p.ui.lookMode ? p.act.look(kind)
          : nested && ref ? p.act.openNested(ref, idx, p.win)
          : consumable && ref ? p.act.useItem(kind, idx, ref)
          : onClick(idx)),
      });
    } else if (ref) {
      /* An EMPTY cell is a drop target too. */
      p.itemSlots.push({ x: cx, y: cy, w: cell, h: cell, ref, index: i, kind: "wood", n: 0 });
    }
  });
}

/** The title bar's "up one level" arrow. Only drawn when there is a way up. */
function navBar(p: PanelInput, x: number, y: number, ref: ContainerRef): void {
  const { ctx, scale: S } = p.hud;
  if (ref.c !== "nested") return;
  const bs = 12 * S;
  const bx = x + 6 * S;
  const by = y + 3 * S;
  const hot = hovering(p, bx, by, bs, bs);
  buttonBox(ctx, bx, by, bs, bs, S, { hover: hot, accent: CHROME.gold });
  hudText(p.hud, "\u25B2", bx + bs / 2, by + bs / 2, 7 * S, "#ffe9a8", "center", true);
  p.hotspots.push({ x: bx, y: by, w: bs, h: bs, fn: () => p.act.navUp(ref, p.win) });
  /* Carve this button OUT of the title bar's drag region. */
  const tb = p.win.titleBar;
  if (tb) {
    const cut = bx + bs + 4 * S - tb.x;
    if (cut > 0) { tb.x += cut; tb.w = Math.max(0, tb.w - cut); }
  }
}

/** What to write on a container window's title bar. */
function containerTitle(p: PanelInput, ref: ContainerRef, top: string): string {
  // the worn pack, opened beside a window that walked into a pack inside it
  if (ref.c === "bag") return p.player.pack ? ITEMS[p.player.pack.kind].name.toUpperCase() : top;
  const st = stackAt(ref, refCtx(p));
  return st ? ITEMS[st.kind].name.toUpperCase() : top;
}

/** Where a nested container window says it lives, for the footer hint. */
function containerHome(ref: ContainerRef): string {
  switch (baseOf(ref).c) {
    case "bag": return "in your backpack";
    case "stash": return "in the storage chest";
    case "corpse": return "in the corpse";
    case "ground": return "on the ground";
    // never surfaces: a loose address lives for one statement and is never
    // held by a window, so no window can ever be asked where one lives
    case "loose": return "in hand";
  }
}

function drawStash(p: PanelInput): void {
  const { hud, player } = p;
  const { ctx, scale: S } = hud;
  const chest = p.ui.stash;
  const inv = chest?.inv;
  if (!chest || !inv) return;
  const cols = 10;
  const cell = 26 * S;
  const gap = 3 * S;
  const gridW = cols * cell + (cols - 1) * gap;
  const isDepot = chest.key === "depot";
  const stashRef: ContainerRef = { c: "stash", id: chest.id };
  const shown = slotsOf(stashRef, refCtx(p)) ?? inv;
  const bagRows = Math.ceil(player.bag.length / cols);
  const headH = 12 * S;
  // Chests are the one structure a player can own several of, so raising one
  // has to happen here rather than in the build panel: the window belongs to a
  // particular chest, which answers "which one?" before it can be asked.
  const chestTier = tierOf(chest);
  const upCost = upgradeCost(chest.key, chestTier);
  const upH = 22 * S;
  // The depot has no end, so it shows as many rows as there is room for and scrolls.
  const allRows = Math.ceil(shown.length / cols);
  const chrome = 20 * S + headH + 14 * S + headH + bagRows * (cell + gap) + 10 * S + upH;
  const room = Math.floor(((hud.contentBottom ?? hud.screenH) - 14 * S - chrome) / (cell + gap));
  const stashRows = Math.min(allRows, p.sheet ? 4 : Math.max(3, Math.min(isDepot ? 7 : 10, room)));
  const at = scrollRow(p.win, allRows, stashRows);
  const bar = stashRows < allRows ? (SCROLLBAR_W + 3) * S : 0;
  const w = gridW + 24 * S + bar;
  const h = chrome + stashRows * (cell + gap);
  const { x, y } = anchor(p, w, h);
  if (!goldPanel(p, x, y, w, h, isDepot ? "DEPOT" : "STORAGE CHEST")) return;
  const gx = x + 12 * S;
  let gy = y + 18 * S;

  /* The load counts EVERY slot in the chest's tree, not just the top row. */
  const used = bagSlotsUsed(inv);
  const full = !isDepot && used >= inv.length;
  hudText(hud, isDepot ? `Depot — click to take  (${used} in it)` : `Chest — click to take  (${used}/${inv.length})`,
    x + 12 * S, gy + 5 * S, 8 * S, full ? "#d96a5a" : "#cfe8d2", "left", true);
  gy += headH;
  drawGrid(p, shown, gx, gy, cols, cell, gap, (i) => p.act.moveStack(stashRef, i), stashRef, stashRows, at, true);
  if (bar) scrollBar(p, x + w - (SCROLLBAR_W + 4) * S, gy, stashRows * (cell + gap) - gap, allRows, stashRows, at);
  gy += stashRows * (cell + gap) + 8 * S;

  rope(ctx, x + 6 * S, gy, w - 12 * S, S);
  gy += 8 * S;

  hudText(hud, "Backpack — click to store", x + 12 * S, gy + 5 * S, 8 * S, "#cfe8d2", "left", true);
  gy += headH;
  drawGrid(p, player.bag, gx, gy, cols, cell, gap, (i) => p.act.moveStack({ c: "bag" }, i), { c: "bag" }, bagRows, 0, true);
  gy += bagRows * (cell + gap) + 4 * S;

  if (isDepot) {
    hudText(hud, "There is no limit to what fits in here. Only you can open it.", x + 12 * S, gy + 9 * S, 7.5 * S, "#9fe8a8", "left", false, w - 24 * S);
    return;
  }
  const roman = "I".repeat(chestTier);
  const moveW = 40 * S;
  textButton(p, x + w - moveW - 12 * S, gy + 2 * S, moveW, 14 * S, "MOVE",
    () => { p.act.close("stash"); p.act.startPlacing("chest", chest); }, { color: "#8fd8ff" });
  if (!upCost) {
    hudText(hud, `Tier ${roman} — top tier reached`, x + 12 * S, gy + 8 * S, 8 * S, "#9fe8a8", "left");
    return;
  }
  const canPay = canAfford(player.bag, upCost, homeChests(p.game));
  const bw = 150 * S;
  const bx = x + w - bw - moveW - 16 * S;
  const by = gy + 2 * S;
  const bh = 14 * S;
  const hot = hovering(p, bx, by, bw, bh);
  hudText(hud, `Tier ${roman} — ${inv.length} slots`, x + 12 * S, gy + 9 * S, 8 * S, "#cfe8d2", "left");
  buttonBox(ctx, bx, by, bw, bh, S, {
    face: canPay ? (hot ? "rgba(140,200,110,.34)" : "rgba(90,140,70,.24)") : "rgba(60,50,40,.5)",
    accent: canPay ? "#b9e07f" : undefined,
  });
  hudText(hud, `Upgrade to ${"I".repeat(chestTier + 1)}: ${costText(upCost)}`, bx + bw / 2, by + 9 * S, 7 * S,
    canPay ? "#b9e07f" : "#d96a5a", "center", false, bw - 8 * S);
  if (canPay) p.hotspots.push({ x: bx, y: by, w: bw, h: bh, fn: () => p.act.upgrade(chest) });
}

/* ---------------- Wardrobe (outfit dyes) ---------------- */

/** Which dye zone the shared palette grid is currently painting. */
let dyeZone: OutfitZone = "primary";

/** The Wardrobe: the player as they are on the map, one dye row per part of the
 *  outfit, and the outfits they own. */
function drawWardrobe(p: PanelInput): void {
  const { hud } = p;
  const { ctx, scale: S } = hud;
  const st = outfitState();
  const zones = OUTFIT_ZONES;

  // Tibia's layout: preview + zone selector on the left, one shared 19 x 7
  // palette on the right. Three separate 133-swatch rows would never fit.
  const sw = 7 * S;                 // swatch size
  const sg = 1 * S;                 // swatch gap
  const gridW = HUE_STEPS * (sw + sg) - sg;
  const gridH = SAT_ROWS * (sw + sg) - sg;
  const btnW = 46 * S;
  const btnH = 12 * S;
  const previewW = 52 * S;
  const previewH = 58 * S;
  const leftW = Math.max(previewW, btnW);
  const pad = 10 * S;

  const w = leftW + gridW + pad * 3;
  const bodyH = Math.max(previewH + 4 * S + zones.length * (btnH + 3 * S), gridH);
  const h = 20 * S + bodyH + 30 * S;
  const { x, y } = anchor(p, w, h);
  if (!goldPanel(p, x, y, w, h, `WARDROBE \u2014 ${whoseRole("wardrobe")}`)) return;

  const top = y + 18 * S;
  const lx = x + pad;

  slotCell(ctx, lx, top, previewW, previewH, S);
  const me = portrait(playerLook(), playerDyes());
  if (me) {
    const k = Math.max(1, Math.floor((previewH - 6 * S) / me.height));
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(me, Math.round(lx + (previewW - me.width * k) / 2), Math.round(top + (previewH - me.height * k) / 2),
      me.width * k, me.height * k);
  }

  // zone selector — the grid paints whichever one is armed
  let by = top + previewH + 4 * S;
  for (const zone of zones) {
    const on = dyeZone === zone;
    buttonBox(ctx, lx, by, btnW, btnH, S, {
      on, face: on ? "rgba(110,87,31,.9)" : undefined,
      hover: hovering(p, lx, by, btnW, btnH), accent: on ? CHROME.gold : undefined,
    });
    hudText(hud, zoneLabels()[zone], lx + btnW / 2, by + btnH / 2, 6.5 * S,
      on ? "#fff4d0" : "#cfe8d2", "center", true);
    const z = zone;
    p.hotspots.push({ x: lx, y: by, w: btnW, h: btnH, fn: () => { dyeZone = z; } });
    by += btnH + 3 * S;
  }

  // the shared palette: 19 hues across, 7 saturation/value rows down
  const gx0 = x + leftW + pad * 2;
  const gy0 = top;
  const cur = st[dyeZone];
  for (let i = 0; i < OUTFIT_COLORS.length; i++) {
    const gx = gx0 + (i % HUE_STEPS) * (sw + sg);
    const gy = gy0 + Math.floor(i / HUE_STEPS) * (sw + sg);
    ctx.fillStyle = OUTFIT_COLORS[i];
    ctx.fillRect(gx, gy, sw, sw);
    if (cur === i) {
      const b = bevelPx(S);
      keyline(ctx, gx - 2 * b, gy - 2 * b, sw + 4 * b, sw + 4 * b, CHROME.goldText, S);
    }
    const ii = i;
    p.hotspots.push({ x: gx, y: gy, w: sw, h: sw, fn: () => p.act.setOutfitColor(dyeZone, ii) });
  }

  // the outfit, under the palette: arrows through what this
  // character owns. The dyes stay; they are the character's, not the outfit's.
  {
    const owned = wardrobeOutfits();
    const wearing = st.current;
    const oy = gy0 + gridH + 10 * S;
    hudText(hud, "Outfit", gx0, oy, 6.5 * S, "rgba(220,214,190,.6)", "left");
    const rowY = oy + 6 * S;
    const aw = 14 * S;
    if (owned.length > 1) {
      const at = Math.max(0, owned.indexOf(wearing));
      ([[gx0, -1, "‹"], [gx0 + gridW - aw, 1, "›"]] as const).forEach(([ax, step, glyph]) => {
        buttonBox(ctx, ax, rowY, aw, btnH, S, { hover: hovering(p, ax, rowY, aw, btnH) });
        hudText(hud, glyph, ax + aw / 2, rowY + btnH / 2, 9 * S, "#e8dcc0", "center", true);
        const next = owned[(at + step + owned.length) % owned.length];
        p.hotspots.push({ x: ax, y: rowY, w: aw, h: btnH, fn: () => p.act.wearOutfit(next) });
      });
    }
    hudText(hud, OUTFITS[wearing]?.name ?? wearing, gx0 + gridW / 2, rowY + btnH / 2, 8 * S,
      "#ffe9a8", "center", true, gridW - 2 * aw - 8 * S);
  }

  // back to the first colours
  const bw = 90 * S;
  const bh = 13 * S;
  const bx = x + (w - bw) / 2;
  const ry = y + h - 22 * S;
  buttonBox(ctx, bx, ry, bw, bh, S, { hover: hovering(p, bx, ry, bw, bh) });
  hudText(hud, "First colours", bx + bw / 2, ry + bh / 2, 7 * S, "#e8dcc0", "center", true);
  p.hotspots.push({ x: bx, y: ry, w: bw, h: bh, fn: () => p.act.resetOutfitColors() });
  hudText(hud, "Pick a zone, then a dye — free, any time", x + w / 2, y + h - 6 * S, 6.5 * S, "rgba(220,214,190,.55)", "center");
}

/* ---------------- The money changer (gold ⇄ platinum) ---------------- */

/* ---------------- Options ---------------- */
/** What Options' Logout does: main.ts hands in the same function as Ctrl+L. */
let logoutHandler: () => void = () => {};

export function setLogoutHandler(fn: () => void): void {
  logoutHandler = fn;
}

function drawOptions(p: PanelInput): void {
  const { hud } = p;
  const { ctx, scale: S } = hud;
  const st = audioSettings();
  const w = 230 * S;
  const rowH = 28 * S;
  const h = 18 * S + rowH * 4 + 8 * S;
  const { x, y } = anchor(p, w, h);
  if (!goldPanel(p, x, y, w, h, "OPTIONS")) return;
  const bw = 16 * S;
  const bh = 15 * S;
  const segs = 10;
  const segW = 5 * S;
  const segGap = 1 * S;
  const barW = segs * segW + (segs - 1) * segGap;
  const bx0 = x + w - 10 * S - (bw * 2 + barW + 8 * S);
  let py = y + 18 * S;
  const volume = (label: string, v: number, set: (n: number) => void): void => {
    const by = py + (rowH - bh) / 2;
    hudText(hud, label, x + 10 * S, py + rowH / 2, 7.5 * S, "#f3eedd", "left", true);
    const step = (bx: number, text: string, next: number): void => {
      const can = next !== v;
      const hov = can && hovering(p, bx, by, bw, bh);
      buttonBox(ctx, bx, by, bw, bh, S, {
        face: can ? "rgba(30,44,30,.95)" : undefined, off: !can, accent: can ? "#caa15a" : undefined, hover: hov,
      });
      hudText(hud, text, bx + bw / 2, by + bh / 2, 8 * S, can ? "#ffe9a8" : "#8a8070", "center", true);
      if (can) p.hotspots.push({ x: bx, y: by, w: bw, h: bh, fn: () => set(next) });
    };
    step(bx0, "-", Math.max(0, Math.round(v * 10 - 1) / 10));
    const sx0 = bx0 + bw + 4 * S;
    const lit = Math.round(v * segs);
    const zoom = frameZoom(S);
    const painted = part(ctx, "ui-slider", sx0, by + bh / 2 - 6 * zoom, barW, 12 * zoom, zoom);
    if (painted) centred(ctx, "ui-slider-handle", sx0 + 8 * zoom + (barW - 16 * zoom) * v, by + bh / 2, zoom);
    for (let i = 0; i < segs; i++) {
      const sx = sx0 + i * (segW + segGap);
      if (!painted) {
        ctx.fillStyle = i < lit ? "#caa15a" : "rgba(255,255,255,.12)";
        ctx.fillRect(Math.round(sx), Math.round(by + 3 * S), Math.max(1, Math.round(segW)), Math.round(bh - 6 * S));
      }
      const level = (i + 1) / segs;
      p.hotspots.push({ x: sx, y: by, w: segW + segGap, h: bh, fn: () => set(level) });
    }
    step(sx0 + barW + 4 * S, "+", Math.min(1, Math.round(v * 10 + 1) / 10));
    py += rowH;
  };
  volume("Sound effects", st.sfx, (n) => { setSfxVolume(n); sfx("coins"); });
  volume("Ambience", st.ambient, (n) => setAmbientVolume(n));
  const can = canVibrate();
  const tw = 46 * S;
  const tx = x + w - 10 * S - tw;
  const ty = py + (rowH - bh) / 2;
  hudText(hud, "Vibration", x + 10 * S, py + rowH / 2, 7.5 * S, can ? "#f3eedd" : "#8a8070", "left", true);
  const on = can && st.vibration;
  buttonBox(ctx, tx, ty, tw, bh, S, {
    on, face: can ? "rgba(30,44,30,.95)" : undefined, off: !can,
    accent: can ? "#caa15a" : undefined, hover: can && hovering(p, tx, ty, tw, bh),
  });
  hudText(hud, can ? (st.vibration ? "ON" : "OFF") : "n/a", tx + tw / 2, ty + bh / 2, 7 * S,
    can ? "#ffe9a8" : "#8a8070", "center", true);
  if (can) {
    p.hotspots.push({ x: tx, y: ty, w: tw, h: bh, fn: () => {
      const next = !st.vibration;
      setVibration(next);
      if (next) buzz(40);
    } });
  }
  /* LOGOUT, Ctrl+L for a hand with no keyboard: back to the character list,
   * and refused during a fight exactly like the key. */
  py += rowH;
  const lw = 84 * S;
  const lx = x + (w - lw) / 2;
  const ly = py + (rowH - bh) / 2;
  buttonBox(ctx, lx, ly, lw, bh, S, { face: "rgba(30,44,30,.95)", accent: "#caa15a", hover: hovering(p, lx, ly, lw, bh) });
  hudText(hud, "Logout", lx + lw / 2, ly + bh / 2, 7.5 * S, "#ffe9a8", "center", true);
  p.hotspots.push({ x: lx, y: ly, w: lw, h: bh, fn: () => logoutHandler() });
}

/**
 * The money changer's window.
 *
 * The rate is the coins' own values and there is no fee: a hundred gold is a
 * platinum coin and a platinum coin is a hundred gold, in both directions,
 * for nothing. The changer is a convenience, not a market.
 *
 * Both rows offer the same three amounts. `Max` is the interesting one: it
 * asks `maxExchange` rather than dividing, because what you can change is
 * limited by room in the bag and, going DOWN, by what your arms can still
 * carry — a hundred gold weigh ten ounces where the platinum coin they
 * replace weighs a tenth of one.
 */
function drawExchange(p: PanelInput): void {
  const { hud, player } = p;
  const { ctx, scale: S } = hud;

  const gold = bagCount(player.bag, "goldCoin");
  const plat = bagCount(player.bag, "platinumCoin");
  const maxUp = maxExchange(player.bag, "platinumCoin", freeCap(player));
  const maxDown = maxExchange(player.bag, "goldCoin", freeCap(player));

  const w = 250 * S;
  const purseH = 30 * S;
  const rowH = 40 * S;
  const h = 18 * S + purseH + rowH * 2 + 16 * S;
  const { x, y } = anchor(p, w, h);
  if (!goldPanel(p, x, y, w, h, `MONEY CHANGER \u2014 ${whoseRole("exchange")}`)) return;

  // what you are carrying, in the two coins this window is about
  let py = y + 18 * S;
  ctx.fillStyle = "rgba(20,30,40,.5)";
  ctx.fillRect(x + 8 * S, py, w - 16 * S, purseH - 6 * S);
  const coinLine = (kind: "goldCoin" | "platinumCoin", cx: number, n: number): void => {
    const spr = itemSprite(kind);
    icon(p, spr, cx, py + (purseH - 6 * S - iconH(spr, 2 * S)) / 2, 2 * S);
    hudText(hud, `${n}`, cx + iconW(spr, 2 * S) + 6 * S, py + (purseH - 6 * S) / 2,
      9 * S, "#ffe9a8", "left", true);
  };
  coinLine("goldCoin", x + 14 * S, gold);
  coinLine("platinumCoin", x + w / 2 + 6 * S, plat);
  py += purseH;

  // one row per direction, three amounts each
  const row = (
    label: string, to: "goldCoin" | "platinumCoin", cap: number,
  ): void => {
    hudText(hud, label, x + 12 * S, py + 8 * S, 7.5 * S, "#f3eedd", "left", true);
    const amounts: [string, number][] = [["x1", 1], ["x10", 10], ["Max", cap]];
    const bw = 46 * S;
    const bh = 15 * S;
    const gap = 8 * S;
    let bx = x + (w - (bw * amounts.length + gap * (amounts.length - 1))) / 2;
    const by = py + 18 * S;
    for (const [lbl, n] of amounts) {
      const can = n > 0 && cap >= n;
      buttonBox(ctx, bx, by, bw, bh, S, {
        face: can ? "rgba(30,44,30,.95)" : undefined, off: !can,
        accent: can ? "#caa15a" : undefined,
        hover: can && hovering(p, bx, by, bw, bh),
      });
      const text = lbl === "Max" ? (cap > 0 ? `Max ${cap}` : "Max") : lbl;
      hudText(hud, text, bx + bw / 2, by + bh / 2, 7 * S, can ? "#ffe9a8" : "#8a8070", "center", true);
      if (can) {
        const amount = n;
        const bxx = bx;
        p.hotspots.push({ x: bxx, y: by, w: bw, h: bh, fn: () => p.act.exchangeCoins(to, amount) });
      }
      bx += bw + gap;
    }
    py += rowH;
  };
  row("100 Gold  ->  1 Platinum", "platinumCoin", maxUp);
  row("1 Platinum  ->  100 Gold", "goldCoin", maxDown);

  hudText(hud, "no fee - counted across your whole backpack",
    x + w / 2, y + h - 7 * S, 6.5 * S, "rgba(220,214,190,.55)", "center");
}

/* ---------------- TEST window (/test) ---------------- */

/** Test only — a grid of the entire catalog, one slot's worth for a gold: a full stack of anything
 *  that stacks, a single piece of anything that does not. */
export const TEST_KINDS = Object.keys(ITEMS) as ItemKind[];
const TEST_COLS = 10;
const TEST_ROWS = 8;
const TEST_PER_PAGE = TEST_COLS * TEST_ROWS;

function drawTest(p: PanelInput): void {
  const { hud, player, ui } = p;
  const S = hud.scale;
  const pages = Math.ceil(TEST_KINDS.length / TEST_PER_PAGE);
  ui.testPage = ((ui.testPage % pages) + pages) % pages;

  const w = 292 * S;
  const cell = (w - 20 * S) / TEST_COLS;
  const h = 20 * S + 13 * S + TEST_ROWS * cell + 20 * S;
  const { x, y } = anchor(p, w, h);
  if (!goldPanel(p, x, y, w, h, "TEST")) return;

  let ry = y + 20 * S;
  hudText(hud, "TEST — click an item for a stack @ 1 gold", x + w / 2, ry, 8 * S, "#e08a7a", "center", true);
  // page arrows
  const ay = ry - 1 * S;
  for (const [glyph, dir, ax] of [["<", -1, x + 10 * S], [">", 1, x + w - 22 * S]] as const) {
    hud.ctx.fillStyle = "rgba(0,0,0,.3)";
    hud.ctx.fillRect(ax, ay, 12 * S, 11 * S);
    hudText(hud, glyph, ax + 6 * S, ay + 2 * S, 8 * S, "#e8dcc0", "center", true);
    const d = dir;
    p.hotspots.push({ x: ax, y: ay, w: 12 * S, h: 11 * S, fn: () => { ui.testPage += d; } });
  }
  hudText(hud, `${ui.testPage + 1}/${pages}`, x + w - 34 * S, ry, 7 * S, "rgba(220,214,190,.6)", "right");
  ry += 13 * S;

  const start = ui.testPage * TEST_PER_PAGE;
  for (let i = 0; i < TEST_PER_PAGE; i++) {
    const kind = TEST_KINDS[start + i];
    if (!kind) break;
    const cx = x + 10 * S + (i % TEST_COLS) * cell;
    const cy = ry + Math.floor(i / TEST_COLS) * cell;
    const hot = hovering(p, cx, cy, cell - 1 * S, cell - 1 * S);
    hud.ctx.fillStyle = hot ? "rgba(202,162,58,.25)" : "rgba(0,0,0,.22)";
    hud.ctx.fillRect(cx, cy, cell - 1 * S, cell - 1 * S);
    const spr = itemSprite(kind);
    const sc = Math.max(1, Math.floor((cell - 4 * S) / Math.max(iconW(spr, 1), iconH(spr, 1))));
    icon(p, spr, cx + (cell - 1 * S - iconW(spr, sc)) / 2, cy + (cell - 1 * S - iconH(spr, sc)) / 2, sc);
    if (hot) hudText(hud, ITEMS[kind].name, x + w / 2, y + h - 9 * S, 8 * S, "#ffe9a8", "center", true);
    const k = kind;
    p.hotspots.push({ x: cx, y: cy, w: cell - 1 * S, h: cell - 1 * S, fn: () => p.act.testGrant(k) });
  }
  if (player.gold < 1) {
    hudText(hud, "(no gold)", x + w / 2, y + h - 9 * S, 8 * S, "#d96a5a", "center");
  }
}
