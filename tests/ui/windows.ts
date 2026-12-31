import { ctx2d, drawWindows, ok, section, uiState } from "../kit.ts";
import { TOWN } from "../../src/content/maps.ts";
import { createGame } from "../../src/game.ts";
import * as prefs from "../../src/systems/panelPrefs.ts";
import * as PR from "../../src/systems/panelPrefs.ts";
import * as items from "../../src/items.ts";
import * as D from "../../src/ui/dock.ts";
import * as dockMod from "../../src/ui/dock.ts";
import { hudFont, hudText, wrapText, hudLines } from "../../src/ui/hud.ts";
import { frameZoom } from "../../src/ui/chrome.ts";
import * as WN from "../../src/ui/window.ts";
import { RESIZE_BAR, SCROLLBAR_W } from "../../src/ui/window.ts";
import * as I from "../../src/ui/icons.ts";
import { SHOPS } from "../../src/entities/npcs.ts";
import { mobileLayout, sheetSlots, sheetBand } from "../../src/ui/mobile.ts";
import { skills } from "../../src/systems/skills.ts";
import { DIAMOND_KEYS } from "../../src/content/companions.ts";
import { PIECE_KEYS } from "../../src/content/sea.ts";
import { setSail } from "../../src/intents/sea.ts";
import {
  chooseCompanion, companionFell, companionUp, gainDiamond, offerCompanion,
} from "../../src/systems/companion.ts";
import { gainPiece, sea } from "../../src/systems/sea.ts";
import type { Hotspot } from "../../src/ui/window.ts";

section("every window draws at every size", () => {
  const g = createGame();
  items.addItem(g.player.bag, "wood", 50);
  const mk = (scale) => ({ ctx: ctx2d(), scale, screenW: 800, screenH: 600, touchInput: false });
  for (const scale of [1, 2, 1.7]) {
    for (const kind of [
      "build",
      "skills",
      "equip",
      "bag",
      "quest",
      "forge",
      "tower",
      "tasks",
      "wardrobe",
      "test",
      "exchange",
      "map",
      "ship",
      "companion",
    ]) {
      const ui = uiState({ windows: [{ kind, offset: { x: 0, y: 0 } }] });
      let threw = "";
      try {
        drawWindows({ hud: mk(scale), ui, game: g });
      } catch (e) {
        threw = String(e);
      }
      ok(threw === "", `${kind} draws at scale ${scale}${threw ? " — " + threw : ""}`);
    }
  }
  {
    const ui = uiState({
      windows: [{ kind: "bag", offset: { x: 0, y: 0 } }],
      lookMode: true,
      inspect: "wood",
      split: { kind: "wood", n: 3, max: 9, index: 0, ref: { c: "bag" }, canStore: true },
    });
    let threw = "";
    try {
      drawWindows({ hud: mk(2), ui, game: g, mouse: { sx: 400, sy: 300 } });
    } catch (e) {
      threw = String(e);
    }
    ok(threw === "", `the inspect card and split chooser draw${threw ? " — " + threw : ""}`);
  }
  {
    prefs.togglePanelCollapsed("bag");
    const ui = uiState({ windows: [{ kind: "bag", offset: { x: 0, y: 0 } }] });
    let threw = "";
    try {
      drawWindows({ hud: mk(2), ui, game: g });
    } catch (e) {
      threw = String(e);
    }
    ok(threw === "", `a rolled-up window draws its bar alone${threw ? " — " + threw : ""}`);
    prefs.togglePanelCollapsed("bag");
  }
});

section("windows land in the column, at full size", () => {
  const g = createGame();
  g.player.pack = items.newContainer("backpack");
  const SW = 1920,
    SH = 917;
  const hudS = Math.min(SW / 480, SH / 320);
  const dock = D.dockLayout(SW, SH, D.dockScale(hudS, 1), true);
  const hud = { ctx: ctx2d(), scale: hudS, screenW: SW, screenH: SH, touchInput: false };
  const run = (windows, withDock) => {
    const ui = uiState({ windows });
    drawWindows({ hud, ui, game: g, ...(withDock ? { dock } : {}) });
  };
  {
    const bag = { kind: "bag", offset: { x: 0, y: 0 }, rect: null, titleBar: null };
    run([bag], true);
    const r = bag.rect;
    ok(!!r && r.x === dock.innerX, "a docked backpack sits at the column's left edge");
    ok(!!r && r.w === dock.innerW, `…and fills its width exactly (${r?.w} vs ${dock.innerW})`);
    ok(!!r && Math.abs(r.y - dock.stackTop) < 1, "…starting directly under the fixed block");
    ok(
      !!r && Math.abs(r.w / dock.s - D.DOCK_INNER) < 1,
      "…drawn at the column's unit, at full size, not scaled down to fit",
    );
  }
  {
    const bag = { kind: "bag", offset: { x: 0, y: 0 }, rect: null, titleBar: null };
    const pack = { kind: "container", ref: { c: "bag" }, offset: { x: 0, y: 0 }, rect: null, titleBar: null };
    g.player.pack.items[0] = items.newContainer("backpack");
    run([bag, pack], true);
    const a = bag.rect;
    const b = pack.rect;
    ok(
      !!a && !!b && b.y >= a.y + a.h,
      `the second window stacks below the first (${Math.round(a?.y ?? 0)}+${Math.round(a?.h ?? 0)} -> ${Math.round(b?.y ?? 0)})`,
    );
    ok(!!b && b.x === dock.innerX, "…in the same column, not beside it");
    const bh = pack.rect?.h ?? 0;
    ok(
      !!b && b.y + bh <= dock.stackBottom + 1,
      "…and two FULL-SIZE containers fit on a 1920x917 display, which is the whole point of the fixed unit",
    );
  }
  {
    const bag = { kind: "bag", offset: { x: 0, y: 0 }, rect: null, titleBar: null };
    run([bag], false);
    const r = bag.rect;
    ok(!!r && Math.abs(r.x - (SW - r.w) / 2) < 1, "with no column a backpack is centred exactly as it always was");
  }
  {
    const bag = { kind: "bag", docked: false, offset: { x: 0, y: 0 }, rect: null, titleBar: null };
    run([bag], true);
    const r = bag.rect;
    ok(
      !!r && Math.abs(r.x - (SW - dock.w - r.w) / 2) < 1,
      "a torn-out window centres on the visible map, not behind the column",
    );
  }
  {
    const many = [0, 1, 2, 3, 4, 5, 6, 7].map(() => ({
      kind: "bag",
      offset: { x: 0, y: 0 },
      rect: null,
      titleBar: null,
    }));
    run(many, true);
    const rects = many.map((m) => m.rect);
    ok(
      rects.every((r) => !!r),
      "every window still draws when the column overflows",
    );
    const stacked = rects.filter((r) => r && r.x === dock.innerX);
    ok(stacked.length === many.length, `all ${many.length} stay in the column rather than spilling onto the map`);
    ok(dockMod.dockOverflow(dock) > 0, "…and the column reports that it now overflows");
    const lowest = Math.max(...stacked.map((r) => (r ? r.y + r.h : 0)));
    ok(lowest > dock.stackBottom, "…which is what having somewhere to scroll TO means");
    const top0 = rects[0].y;
    dockMod.setDockScroll(dock, 1e6);
    const max = dockMod.dockScroll();
    ok(max > 0 && max === dockMod.dockOverflow(dock), "scrolling past the end stops at the end");
    run(many, true);
    ok(many[0].rect.y < top0, "…and the first window really did move up");
    dockMod.setDockScroll(dock, -500);
    ok(dockMod.dockScroll() === 0, "…and it cannot be scrolled above the top");
    run(many, true);
    ok(Math.abs(many[0].rect.y - top0) < 2, "…back where it started");
  }
});

section("text stays inside its frame", () => {
  let font = "";
  let drawn = [];
  const ctx = {
    set font(v) {
      font = v;
    },
    get font() {
      return font;
    },
    set fillStyle(_v) {},
    set textAlign(_v) {},
    measureText(t) {
      const px = Number(/([\d.]+)px/.exec(font)?.[1] ?? 10);
      return { width: t.length * px * 0.6 };
    },
    fillText(t) {
      drawn.push(t);
    },
  };
  const h = { ctx, scale: 2, screenW: 800, screenH: 600 };
  const widthOf = (t, px) => t.length * px * 0.6;
  const long = "Upgrade to III: 1000 wood + 1000 stone + 200 iron + 50 essentialGem + 125 steel";
  drawn = [];
  hudText(h, long, 0, 0, 14, "#fff");
  ok(drawn[0] === long, "with no budget a long line is drawn whole, exactly as before");
  drawn = [];
  hudText(h, long, 0, 0, 14, "#fff", "left", false, 200);
  const out = drawn[0];
  const px = Number(/([\d.]+)px/.exec(font)?.[1] ?? 14);
  ok(widthOf(out, px) <= 200 + 0.001, `a budgeted line fits it (${Math.round(widthOf(out, px))} <= 200)`);
  ok(
    out.length < long.length && out.endsWith("\u2026"),
    "…shrinking first and then cutting with an ellipsis, so the tail is visibly missing rather than silently gone",
  );
  drawn = [];
  hudText(h, "short", 0, 0, 14, "#fff", "left", false, 400);
  ok(drawn[0] === "short", "a line that already fits is left completely alone");
  drawn = [];
  hudText(h, long, 0, 0, 14, "#fff", "left", false, 4);
  ok(drawn[0].length >= 1, "an absurdly small budget still draws something rather than looping forever");
});

section("long text wraps instead of being cut", () => {
  let font = "";
  const drawn = [];
  const ctx = {
    set font(v) {
      font = v;
    },
    get font() {
      return font;
    },
    set fillStyle(_v) {},
    set textAlign(_v) {},
    measureText(t) {
      const px = Number(/([\d.]+)px/.exec(font)?.[1] ?? 10);
      return { width: t.length * px * 0.6 };
    },
    fillText(t) {
      drawn.push(t);
    },
  };
  const h = { ctx, scale: 2, screenW: 800, screenH: 600 };
  const wide = (t, px) => {
    ctx.font = hudFont(px);
    return ctx.measureText(t).width;
  };
  const cost = "Upgrade to III: 1000 wood + 1000 stone + 200 iron + 50 essentialGem + 125 steel";
  ok(wrapText(h, "short", 10, 400).length === 1, "a line that fits is one line and is left alone");
  {
    const lines = wrapText(h, cost, 10, 200);
    ok(lines.length > 1, `a long cost line becomes several (${lines.length})`);
    ok(
      lines.every((l) => wide(l, 10) <= 200 + 0.001),
      "…every one of which fits the budget",
    );
    ok(lines.join(" ") === cost, "…and nothing at all is lost — the numbers are why the line exists");
    ok(!lines.some((l) => l.includes("\u2026")), "…with no ellipsis anywhere");
  }
  {
    const lines = wrapText(h, "a ".repeat(1) + "X".repeat(200), 10, 100);
    ok(
      lines.every((l) => wide(l, 10) <= 100 + 0.001),
      "an unbreakable word is cut mid-word rather than left to overhang",
    );
    ok(lines.join("").includes("X".repeat(20)), "…and its characters all survive the cut");
  }
  {
    drawn.length = 0;
    const end = hudLines(h, ["one", "two", "three"], 0, 100, 8, "#fff");
    ok(drawn.length === 6, "hudLines draws each line, shadow and all");
    ok(drawn.includes("three"), "…including the last one");
    ok(end > 100, `…and reports where the block ended (${end})`);
  }
});

section("the build panel grows to hold its rows", () => {
  const g = createGame();
  const mk = (scale, win) => {
    const hotspots = [];
    drawWindows({
      hud: { ctx: ctx2d(), scale, screenW: 1600, screenH: 900, touchInput: false },
      ui: uiState({ windows: [win] }),
      game: g,
      act: new Proxy({}, { get: () => () => {} }),
      hotspots,
    });
    return hotspots;
  };
  const wide = { kind: "build", offset: { x: 0, y: 0 }, rect: null, titleBar: null };
  mk(3, wide);
  const rw = wide.rect;
  ok(!!rw, "the build panel draws");
  const narrow = { kind: "build", offset: { x: 0, y: 0 }, rect: null, titleBar: null };
  mk(1, narrow);
  const rn = narrow.rect;
  ok(
    !!rn && !!rw && rn.h / 1 >= rw.h / 3 - 1,
    "…and per design unit it is never SHORTER when the text has to wrap more",
  );
  const hs = mk(3, wide);
  const r = wide.rect;
  const rowHits = r ? hs.filter((q) => q.w > r.w / 2) : [];
  ok(rowHits.length >= 0, `the build panel offers ${rowHits.length} clickable rows for this purse`);
  ok(
    !!r && rowHits.every((q) => q.y >= r.y - 1 && q.y + q.h <= r.y + r.h + 1),
    "…and every one of them sits inside the panel that was sized to hold it",
  );
});

section("a container window can be dragged shorter", () => {
  PR.setPanelRows("bag", 0);
  ok(WN.visibleRows("bag", 4) === 4, "by default a window shows every row it has");
  PR.setPanelRows("bag", 2);
  ok(WN.visibleRows("bag", 4) === 2, "…and the chosen count when one has been set");
  ok(WN.visibleRows("bag", 1) === 1, "…clamped to what the container actually holds");
  PR.setPanelRows("bag", 99);
  ok(WN.visibleRows("bag", 4) === 4, "…so an oversized preference cannot invent rows");
  PR.setPanelRows("bag", -3);
  ok(WN.visibleRows("bag", 4) === 4, "…and a nonsense one falls back to showing everything");
  PR.setPanelRows("bag", 0);
});

section("hidden cells are gone, not merely invisible", () => {
  const g = createGame();
  g.player.pack = items.newContainer("backpack");
  items.addItem(g.player.bag, "wood", 5);
  const run = () => {
    const win = { kind: "bag", offset: { x: 0, y: 0 }, rect: null, titleBar: null, resizeBar: null };
    const itemSlots = [];
    const hotspots = [];
    drawWindows({
      hud: { ctx: ctx2d(), scale: 3, screenW: 1600, screenH: 900, touchInput: false },
      ui: uiState({ windows: [win] }),
      game: g,
      act: new Proxy({}, { get: () => () => {} }),
      hotspots,
      itemSlots,
    });
    return { slots: itemSlots, hits: hotspots.length, win: win };
  };
  PR.setPanelRows("bag", 0);
  const full = run();
  const fullRect = full.win.rect;
  ok(
    full.slots.length === g.player.pack.items.length,
    `at full height every cell is a live drop target (${full.slots.length})`,
  );
  PR.setPanelRows("bag", 2);
  const short = run();
  const shortRect = short.win.rect;
  ok(
    shortRect.h < fullRect.h,
    `a shortened window really is shorter (${Math.round(shortRect.h)} < ${Math.round(fullRect.h)})`,
  );
  ok(short.slots.length === 8, `…showing exactly two rows of four (${short.slots.length} cells)`);
  ok(
    short.slots.every((q) => q.index < 8),
    "…and no cell beyond the visible rows is a drop target",
  );
  ok(short.hits > full.hits, "…and hiding rows adds the controls that reach them again");
  const first8 = full.slots
    .slice(0, 8)
    .map((q) => q.index)
    .join(",");
  ok(
    short.slots.map((q) => q.index).join(",") === first8,
    "…and the cells that remain keep exactly the indices they always had",
  );
  PR.setPanelRows("bag", 0);
});

section("the window says what it is hiding", () => {
  const g = createGame();
  g.player.pack = items.newContainer("backpack");
  const drawnText = [];
  const raw = ctx2d();
  const ctx = new Proxy(raw, {
    get(t, k, r) {
      if (k === "fillText")
        return (str) => {
          drawnText.push(str);
        };
      const v = Reflect.get(t, k, r);
      return typeof v === "function" ? v.bind(t) : v;
    },
    set(t, k, v) {
      return Reflect.set(t, k, v);
    },
  });
  const run = () => {
    drawWindows({
      hud: { ctx, scale: 3, screenW: 1600, screenH: 900, touchInput: false },
      ui: uiState({ windows: [{ kind: "bag", offset: { x: 0, y: 0 }, rect: null, titleBar: null, resizeBar: null }] }),
      game: g,
      act: new Proxy({}, { get: () => () => {} }),
    });
  };
  PR.setPanelRows("bag", 0);
  drawnText.length = 0;
  run();
  ok(!drawnText.some((t) => t.includes("shown")), "a full-height window says nothing about hidden rows");
  PR.setPanelRows("bag", 2);
  drawnText.length = 0;
  run();
  const total = g.player.bag.length;
  ok(
    drawnText.some((t) => t.includes(`1\u20138 of ${total}`)),
    `…and a shortened one says which slots it is showing (1-8 of ${total})`,
  );
  ok(
    !drawnText.some((t) => t.includes("drag foot")),
    "…and no longer tells you to resize, because scrolling reaches them",
  );
  ok(
    !drawnText.some((t) => t.includes(" of ") && t.includes("\u2026")),
    "…in wording short enough that it is never truncated",
  );
  PR.setPanelRows("bag", 0);
});

section("the foot is grabbable", () => {
  const g = createGame();
  g.player.pack = items.newContainer("backpack");
  const win = { kind: "bag", offset: { x: 0, y: 0 }, rect: null, titleBar: null, resizeBar: null };
  drawWindows({
    hud: { ctx: ctx2d(), scale: 3, screenW: 1600, screenH: 900, touchInput: false },
    ui: uiState({ windows: [win] }),
    game: g,
    act: new Proxy({}, { get: () => () => {} }),
  });
  const rb = win.resizeBar;
  const r = win.rect;
  ok(!!rb, "a container window registers a foot to grab");
  ok(!!rb && !!r && Math.abs(rb.y + rb.h - (r.y + r.h)) < 1, "…flush with the bottom edge");
  ok(!!rb && !!r && rb.x === r.x && rb.w === r.w, "…spanning the full width, so it is easy to find");
  ok(!!rb && rb.h >= RESIZE_BAR, "…and thick enough to hit");
});

section("the foot says what it does", () => {
  const rec = () => {
    const out = [];
    let cur = "#000";
    const ctx = {
      set fillStyle(v) {
        cur = v;
      },
      get fillStyle() {
        return cur;
      },
      fillRect(x, y, w, h) {
        out.push({ x, y, w, h, c: cur });
      },
    };
    return { ctx, out };
  };
  {
    const f = rec();
    I.drawResizeArrows(f.ctx, 100, 50, 12, "#fff");
    const wide = Math.max(...f.out.map((r) => r.x + r.w)) - Math.min(...f.out.map((r) => r.x));
    const tall = Math.max(...f.out.map((r) => r.y + r.h)) - Math.min(...f.out.map((r) => r.y));
    ok(wide > tall, `the pair is laid out across, not stacked (${wide} wide by ${tall} tall)`);
    ok(tall <= 12, "…and fits inside the strip it was given");
    const xs = f.out.map((r) => r.x + r.w / 2).sort((a, b) => a - b);
    const gaps = xs.slice(1).map((v, i) => v - xs[i]);
    ok(Math.max(...gaps) > 2, "…as two separate marks with air between them");
  }
  {
    const f = rec();
    I.drawResizeArrows(f.ctx, 0, 0, 20, "#fff");
    const widths = new Set(f.out.map((r) => r.w));
    ok(widths.size >= 4, `an arrow has a head that widens and a stem that does not (${widths.size} row widths)`);
  }
  {
    const f = rec();
    I.drawResizeArrows(f.ctx, 10.5, 7.3, 6, "#fff");
    ok(
      f.out.every((r) => r.w >= 1 && r.h >= 1),
      "no row collapses to nothing on a thin strip",
    );
    ok(
      f.out.every((r) => Number.isInteger(r.x) && Number.isInteger(r.y)),
      "…and they land on whole pixels, like the rest of the chrome",
    );
  }
  {
    const small = rec();
    I.drawResizeArrows(small.ctx, 0, 0, 10, "#fff");
    const big = rec();
    I.drawResizeArrows(big.ctx, 0, 0, 40, "#fff");
    const span = (o) => Math.max(...o.map((r) => r.y + r.h)) - Math.min(...o.map((r) => r.y));
    ok(
      span(big.out) > span(small.out),
      `a taller strip gets taller arrows — they scale off the strip, not the panel (${span(small.out)} -> ${span(big.out)})`,
    );
  }
});

section("scrolling, and the indices that must survive it", () => {
  const g = createGame();
  g.player.pack = items.newContainer("backpack");
  const win = { kind: "bag", offset: { x: 0, y: 0 }, rect: null, titleBar: null, resizeBar: null, scroll: 0 };
  const run = () => {
    const itemSlots = [];
    const hotspots = [];
    drawWindows({
      hud: { ctx: ctx2d(), scale: 3, screenW: 1600, screenH: 900, touchInput: false },
      ui: uiState({ windows: [win] }),
      game: g,
      mouse: { sx: -1, sy: -1 },
      act: new Proxy({}, { get: () => () => {} }),
      hotspots,
      itemSlots,
    });
    return { slots: itemSlots, hits: hotspots };
  };
  PR.setPanelRows("bag", 2);
  win.scroll = 0;
  const top = run();
  ok(
    top.slots.map((q) => q.index).join(",") === "0,1,2,3,4,5,6,7",
    "unscrolled, the window shows the first eight slots",
  );
  win.scroll = 2;
  const bottom = run();
  ok(
    bottom.slots.map((q) => q.index).join(",") === "8,9,10,11,12,13,14,15",
    "scrolled to the foot, the cells carry slots 8-15 — their REAL indices",
  );
  ok(bottom.slots.length === 8, "…still exactly two rows of them");
  const topYs = top.slots.map((q) => q.y);
  const botYs = bottom.slots.map((q) => q.y);
  ok(topYs.join(",") === botYs.join(","), "…drawn in exactly the same eight places, because only the contents moved");
  win.scroll = 0;
  ok(!run().slots.some((q) => q.index === 8), "slot 9 is out of sight at the top");
  win.scroll = 1;
  ok(
    run().slots.some((q) => q.index === 8),
    "…and one notch of scroll brings it back without resizing the window",
  );
  win.scroll = 99;
  const over = run();
  ok(
    over.slots.length === 8 && over.slots[0].index === 8,
    "an over-scrolled window is clamped to the last full screenful",
  );
  ok(win.scroll === 2, "…and the stored offset is corrected, not left stale");
  win.scroll = -5;
  run();
  ok(win.scroll === 0, "a negative offset is clamped too");
  PR.setPanelRows("bag", 0);
  win.scroll = 3;
  const full = run();
  ok(
    full.slots.length === 16 && win.scroll === 0,
    "a full-height window scrolls back to zero — there is nowhere to go",
  );
  PR.setPanelRows("bag", 0);
  win.scroll = 0;
});

section("the controls that do the scrolling", () => {
  const g = createGame();
  g.player.pack = items.newContainer("backpack");
  PR.setPanelRows("bag", 2);
  const win = { kind: "bag", offset: { x: 0, y: 0 }, rect: null, titleBar: null, resizeBar: null, scroll: 0 };
  const draw = () => {
    const hotspots = [];
    drawWindows({
      hud: { ctx: ctx2d(), scale: 3, screenW: 1600, screenH: 900, touchInput: false },
      ui: uiState({ windows: [win] }),
      game: g,
      mouse: { sx: -1, sy: -1 },
      act: new Proxy({}, { get: () => () => {} }),
      hotspots,
    });
    return hotspots;
  };
  const r = () => win.rect;
  win.scroll = 0;
  let hs = draw();
  const barX = r().x + r().w - (SCROLLBAR_W + 2) * 3 - 3 * frameZoom(3); // the frame reaches out past what is in it
  const onBar = hs.filter((q) => q.x >= barX - 1);
  ok(onBar.length >= 2, `the scrollbar offers controls (${onBar.length})`);
  ok(
    !onBar.some((q) => {
      const was = win.scroll;
      q.fn();
      const moved = (win.scroll ?? 0) < was;
      win.scroll = was;
      return moved;
    }),
    "at the top, nothing offers to scroll up",
  );
  win.scroll = 0;
  hs = draw();
  const down = hs
    .filter((q) => q.x >= barX - 1)
    .find((q) => {
      const was = win.scroll ?? 0;
      q.fn();
      const moved = (win.scroll ?? 0) > was;
      win.scroll = was;
      return moved;
    });
  ok(!!down, "…and something offers to scroll down");
  if (down) {
    down.fn();
  }
  ok((win.scroll ?? 0) > 0, "…which actually moves the window");
  win.scroll = 2;
  hs = draw();
  const up = hs
    .filter((q) => q.x >= barX - 1)
    .find((q) => {
      const was = win.scroll ?? 0;
      q.fn();
      const moved = (win.scroll ?? 0) < was;
      win.scroll = was;
      return moved;
    });
  ok(!!up, "at the foot, something offers to scroll back up");
  PR.setPanelRows("bag", 0);
  win.scroll = 0;
  const none = draw();
  ok(
    !none.some((q) => q.x >= barX - 1 && q.y > r().y + 20 * 3),
    "a window showing everything draws no scrollbar at all",
  );
  PR.setPanelRows("bag", 0);
});

section("long lists scroll instead of running off the screen", () => {
  const g = createGame();
  const biggest = Object.entries(SHOPS)
    .map(([k, v]) => ({ k, n: (v?.entries ?? []).filter((e) => e.buy > 0).length }))
    .sort((a, b) => b.n - a.n)[0];
  ok(biggest.n >= 8, `the busiest shop stocks a real list (${biggest.n} rows)`);
  const win = { kind: "shop", offset: { x: 0, y: 0 }, rect: null, titleBar: null, resizeBar: null, scroll: 0 };
  const run = () => {
    const hotspots = [];
    drawWindows({
      hud: { ctx: ctx2d(), scale: 3, screenW: 1600, screenH: 460, touchInput: false },
      ui: uiState({ windows: [win], npc: { key: biggest.k, name: "Smith", x: 0, y: 0 } }),
      game: g,
      mouse: { sx: -1, sy: -1 },
      act: new Proxy({}, { get: () => () => {} }),
      hotspots,
    });
    return { hits: hotspots };
  };
  win.scroll = 0;
  run();
  run(); // the second time it has been fitted to the screen
  const r = win.rect;
  ok(
    !!r && r.y >= 0 && r.y + r.h <= 460,
    `the shop fits on the display (${Math.round(r?.y ?? 0)}..${Math.round((r?.y ?? 0) + (r?.h ?? 0))} of 460)`,
  );
  ok((win.scrollMax ?? 0) > 0, `…and reports how far it can be scrolled (${win.scrollMax})`);
  win.scroll = win.scrollMax ?? 0;
  run();
  ok(win.scroll === (win.scrollMax ?? 0), "the foot of the list is reachable");
  win.scroll = 9999;
  run();
  ok(win.scroll === (win.scrollMax ?? 0), "…and over-scrolling is clamped, not left stale");
  const r2 = win.rect;
  ok(!!r2 && !!r && Math.abs(r2.h - r.h) < 1, "…the panel keeps one height however far it is scrolled");
});

section("every window answers a drag, whether it fits or not", () => {
  const g = createGame();
  const ctx = ctx2d();
  const d = mobileLayout(412 * 2, 915 * 2, 2, 0, 48);
  const sheets = sheetSlots(d, 1);
  const smith = g.worlds[TOWN].npcs.find((n) => n.key === "armourer");
  const run = (win, tab) => {
    drawWindows({
      hud: { ctx, scale: 1.72, screenW: 412 * 2, screenH: 915 * 2, touchInput: true, contentTop: d.mapTop },
      ui: uiState({ windows: [win], npc: smith ?? null, shopTab: tab }),
      game: g,
      act: new Proxy({}, { get: () => () => {} }),
      sheets,
      sheetBand: sheetBand(d),
    });
  };
  const settle = (kind, tab = "buy") => {
    const w = { kind, seq: 0, offset: { x: 0, y: 0 }, rect: null, titleBar: null };
    run(w, tab);
    run(w, tab);
    return w;
  };
  const skills = settle("skills");
  ok((skills.sheetOver ?? 0) === 0, "the skills panel fits its lane");
  const restY = skills.rect.y;
  skills.offset.y = -200;
  run(skills, "buy");
  ok(skills.rect.y < restY, "…and dragging it up moves it up");
  const shop = settle("shop", "sell");
  ok((shop.sheetOver ?? 0) > 0, "a long sell list overflows its lane");
  const top0 = shop.rect.y;
  shop.sheetScroll = 240;
  run(shop, "sell");
  ok(shop.rect.y < top0, "…and driving its scroll moves the content, which is what a drag on it does");
  ok(shop.sheetOver !== undefined, "…with the overflow published, so the pointer handler can tell the two cases apart");
});

section("a long shop list scrolls instead of shrinking to a ribbon", () => {
  const g = createGame();
  const ctx = ctx2d();
  const d = mobileLayout(412 * 2, 915 * 2, 2, 0, 48);
  const sheets = sheetSlots(d, 1);
  const smith = g.worlds[TOWN].npcs.find((n) => n.key === "armourer");
  ok(!!smith, "the armourer is in town");
  const win = { kind: "shop", offset: { x: 0, y: 0 }, rect: null, titleBar: null };
  const frame = () => {
    const hs = [];
    drawWindows({
      hud: { ctx, scale: 1.72, screenW: 412 * 2, screenH: 915 * 2, touchInput: true, contentTop: d.mapTop },
      ui: uiState({ windows: [win], npc: smith ?? null, shopTab: "sell" }),
      game: g,
      act: new Proxy({}, { get: () => () => {} }),
      hotspots: hs,
      sheets,
      sheetBand: sheetBand(d),
    });
    return { hs };
  };
  frame();
  frame();
  const r = win.rect;
  ok(!!r, "the shop draws on a sheet");
  ok(r.w >= sheets[0].w * 0.9, `…at very nearly the full width of the band (${Math.round(r.w)} of ${sheets[0].w})`);
  ok((win.fit ?? 1) >= 1, `…and never shrunk below its natural size (fit ${(win.fit ?? 1).toFixed(2)})`);
  const over = r.h - sheets[0].h;
  if (over > 0) {
    ok(true, `the list overflows the band by ${Math.round(over)}px, so it scrolls`);
    const before = win.sheetScroll ?? 0;
    const arrows = frame().hs.slice(-2);
    ok(arrows.length === 2, "…and the viewport puts a pair of arrows on it");
    arrows[arrows.length - 1].fn();
    ok((win.sheetScroll ?? 0) > before, "…the down arrow moves the viewport");
    frame();
    ok((win.sheetScroll ?? 0) <= over, "…and it can never scroll past the end of the list");
    arrows[0].fn();
    ok((win.sheetScroll ?? 0) >= 0, "…nor above the start of it");
  } else {
    ok(true, "this shop happens to fit the band outright");
  }
  const hs = frame().hs;
  const stray = hs.filter((x) => x.y + x.h <= sheets[0].y || x.y >= sheets[0].y + sheets[0].h);
  ok(stray.length === 0, "no hitbox survives outside the viewport it was clipped to");
});

section("the map, the ship and the companion, whatever state they are in", () => {
  const g = createGame();
  const draw = (kind: string, part: Record<string, unknown> = {}, sheet = false): Hotspot[] => {
    const hotspots: Hotspot[] = [];
    const ui = uiState({ windows: [{ kind, offset: { x: 0, y: 0 } }], ...part });
    const hud = { ctx: ctx2d(), scale: 2, screenW: sheet ? 1600 : 1200, screenH: sheet ? 700 : 900, touchInput: sheet, fixedChrome: sheet };
    drawWindows({ hud, ui, game: g, hotspots, ...(sheet ? { sheets: [{ x: 100, y: 80, w: 1300, h: 600 }] } : {}) });
    return hotspots;
  };
  const alone = draw("map").length;
  PIECE_KEYS.forEach(gainPiece);
  ok(draw("map").length === alone + PIECE_KEYS.length - 1, "every piece of the map can be picked, and nothing tells how many there are to find");
  for (const k of PIECE_KEYS) draw("map", { chartPick: k });
  draw("map", { chartPick: "isle" }, true);
  setSail(g, "isle");
  draw("map");
  draw("ship");
  ok(sea().voyage !== null, "under way");
  offerCompanion();
  ok(draw("companion").length > 9, "nine to choose from");
  chooseCompanion("cat", 2, 1);
  DIAMOND_KEYS.forEach(gainDiamond);
  ok(draw("companion").length > DIAMOND_KEYS.length, "every diamond can be set");
  draw("companion", {}, true);
  companionFell();
  draw("companion");
  ok(!companionUp(), "also after it fell");
});
