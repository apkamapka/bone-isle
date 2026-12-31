import { ok, section } from "../kit.ts";
import * as C from "../../src/ui/chrome.ts";
import * as D from "../../src/ui/dock.ts";
import * as WN from "../../src/ui/window.ts";
import * as I from "../../src/ui/icons.ts";
import * as MB from "../../src/ui/mobile.ts";
import * as dockMod from "../../src/ui/dock.ts";

section("window chrome (bevels replace the flat 1-px outlines)", () => {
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
  const at = (out, px, py) => {
    let c = "";
    for (const r of out) {
      if (px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h) c = r.c;
    }
    return c;
  };
  ok(C.bevelPx(2) === 2 && C.bevelPx(1) === 1, "a bevel is one UI pixel thick");
  ok(
    C.bevelPx(0.2) === 1 && C.bevelPx(0) === 1,
    "…and never thinner than one real pixel, however far the panel is zoomed out",
  );
  ok(C.frameInset(2) === 7 * C.frameZoom(2), "a window frame is seven of its own pixels thick, as the painted one is");
  {
    const a = rec();
    C.raisedBox(a.ctx, 0, 0, 40, 40, "#222", "#fff", "#000", 2);
    ok(
      at(a.out, 20, 0) === "#fff" && at(a.out, 20, 39) === "#000",
      "a raised plate is lit top-left, shadowed bottom-right",
    );
    const b = rec();
    C.sunkenBox(b.ctx, 0, 0, 40, 40, "#222", "#000", "#fff", 2);
    ok(
      at(b.out, 20, 0) === "#000" && at(b.out, 20, 39) === "#fff",
      "…and a sunken well is exactly its mirror — that contrast IS the depth",
    );
    ok(at(a.out, 20, 0) !== at(b.out, 20, 0), "…so a slot can never be mistaken for the panel it sits in");
  }
  {
    const f = rec();
    C.panelFrame(f.ctx, 10.4, 20.6, 100.5, 80.5, 1.7);
    C.slotCell(f.ctx, 12.3, 33.7, 20.5, 20.5, 1.7, { accent: "#caa23a" });
    C.buttonBox(f.ctx, 12.9, 60.2, 30.4, 12.6, 1.7, { on: true });
    const whole = f.out.every(
      (r) => Number.isInteger(r.x) && Number.isInteger(r.y) && Number.isInteger(r.w) && Number.isInteger(r.h),
    );
    ok(whole, `every chrome rect lands on a whole device pixel (${f.out.length} rects, fractional scale)`);
  }
  {
    const f = rec();
    C.panelFrame(f.ctx, 50, 60, 120, 90, 2);
    const inside = f.out.every((r) => r.x >= 50 && r.y >= 60 && r.x + r.w <= 170 && r.y + r.h <= 150);
    ok(inside, "a panel frame draws entirely inside the rect it was given");
    ok(at(f.out, 50, 60) === C.CHROME.stud && at(f.out, 169, 149) === C.CHROME.stud, "…with a rivet in each corner");
  }
  {
    const f = rec();
    C.ring(f.ctx, 0, 0, 0, 10, 2, "#fff");
    C.raisedBox(f.ctx, 0, 0, -5, 10, "#1", "#2", "#3", 2);
    C.sunkenBox(f.ctx, 0, 0, 10, 0, "#1", "#2", "#3", 2);
    ok(f.out.length === 0, "a zero-or-negative box draws nothing at all");
  }
  {
    const plain = rec();
    C.slotCell(plain.ctx, 0, 0, 30, 30, 2);
    const lit = rec();
    C.slotCell(lit.ctx, 0, 0, 30, 30, 2, { accent: C.CHROME.gold });
    ok(!plain.out.some((r) => r.c === C.CHROME.gold), "an empty slot carries no keyline");
    ok(at(lit.out, 15, 2) === C.CHROME.gold, "…and an accented one is ringed just inside its bevel");
    ok(
      C.CHROME.slotFilled !== C.CHROME.goldText,
      "a merely-occupied slot is marked dimmer than a hot one, or the equipment window is a wall of light",
    );
  }
  {
    const off = rec();
    C.buttonBox(off.ctx, 0, 0, 40, 20, 2, {});
    const on = rec();
    C.buttonBox(on.ctx, 0, 0, 40, 20, 2, { on: true });
    ok(at(off.out, 20, 0) !== at(on.out, 20, 0), "pressing a button flips its bevel, so it reads as held");
  }
  ok(
    C.CHROME.slotFace !== C.CHROME.panelFace,
    "a slot is a different value from the panel — two bevel pixels cannot carry the depth alone",
  );
});

section("the docked sidebar (Tibia's layout)", () => {
  ok(
    !D.dockEnabled(D.DOCK_MIN_SCREEN - 1) && D.dockEnabled(D.DOCK_MIN_SCREEN),
    `no column below ${D.DOCK_MIN_SCREEN}px, so phones keep today's floating windows`,
  );
  const laptop = Math.min(1600 / 480, 900 / 320);
  const desktop = Math.min(3840 / 480, 2160 / 320);
  ok(
    D.dockScale(desktop, 2) === D.dockScale(laptop, 2),
    "the column's unit is the same on a laptop and a 4K display — it does not scale with the screen",
  );
  ok(D.dockScale(desktop, 1) < desktop / 2, "…and is far smaller than the HUD unit it used to borrow");
  ok(D.dockScale(0.4, 1) === 0.4, "…but never larger than the interface around it, on a small window");
  ok(
    D.DOCK_INNER === 4 * 32 + 3 * 4 + 24,
    "the column is exactly a container window wide, so nothing in it is rescaled",
  );
  ok(D.DOCK_W === D.DOCK_INNER + 2 * D.DOCK_PAD, "…plus its padding, and nothing else");
  {
    const w = D.dockLayout(1920, 917, D.dockScale(Math.min(1920 / 480, 917 / 320), 1), true).w;
    ok(w / 1920 < 0.14, `and it costs ${((w / 1920) * 100).toFixed(0)}% of a 1920 display — Tibia's proportion`);
  }
  ok(
    D.DOCK_BLOCKS.join(",") === "minimap,status,controls",
    "minimap, then status, then controls — the order Tibia fixes them in",
  );
  {
    const s = D.dockScale(Math.min(1920 / 480, 917 / 320), 1);
    const d = D.dockLayout(1920, 917, s, true);
    ok(d.x + d.w === 1920, "the column is flush with the right edge");
    ok(d.innerX >= d.x && d.innerX + d.innerW <= d.x + d.w, "…and its contents sit inside it");
    let prev = -1;
    for (const b of D.DOCK_BLOCKS) {
      ok(d.blocks[b].y > prev, `${b} sits below whatever precedes it`);
      prev = d.blocks[b].y;
    }
    ok(
      d.stackTop > d.blocks.controls.y + d.blocks.controls.h - 1,
      "containers stack strictly BELOW the fixed block, never above it",
    );
    ok(
      D.overDock(d, d.x + 5, 100) && !D.overDock(d, d.x - 5, 100),
      "a point one side of the column edge docks and the other does not",
    );
    ok(!D.overDock(D.NO_DOCK, 0, 0), "…and nothing is ever over a dock that is not there");
    ok(
      D.blockBarAt(d, d.innerX + 4, d.blocks.status.y + 2) === "status",
      "each block's header bar is clickable, which is how it collapses",
    );
    ok(D.blockBarAt(d, d.innerX + 4, d.stackTop + 40) === null, "…and the stack area is not a header");
  }
  {
    const s = D.dockScale(Math.min(1920 / 480, 917 / 320), 1);
    const before = D.dockLayout(1920, 917, s, true);
    D.toggleBlock("minimap");
    const after = D.dockLayout(1920, 917, s, true);
    D.toggleBlock("minimap");
    ok(
      after.stackTop < before.stackTop,
      `collapsing the minimap hands its space to the containers (${Math.round(before.stackTop)} -> ${Math.round(after.stackTop)})`,
    );
    ok(
      after.blocks.minimap.bodyH === 0 && after.blocks.minimap.h > 0,
      "…and leaves its header bar behind, so it can be opened again",
    );
    ok(D.dockLayout(1920, 917, s, true).stackTop === before.stackTop, "…and toggling back restores it exactly");
  }
});

section("what docks, and what pointedly does not", () => {
  const d = D.dockLayout(1920, 917, D.dockScale(3, 1), true);
  ok(
    WN.DOCKABLE_PANELS.includes("bag") &&
      WN.DOCKABLE_PANELS.includes("loot") &&
      WN.DOCKABLE_PANELS.includes("floor") &&
      WN.DOCKABLE_PANELS.includes("container"),
    "the four carried containers dock",
  );
  ok(
    !WN.DOCKABLE_PANELS.includes("stash"),
    "…the Storage Chest does not, being ten columns wide against the column's four",
  );
  ok(WN.DOCKABLE_PANELS.includes("equip"), "…and so does Equipment, as Tibia's inventory block does");
  for (const k of WN.DOCKABLE_PANELS) {
    if (k === "equip") continue;
    ok(WN.CONTAINER_PANELS.includes(k), `${k} is a container window, so docking it means something`);
  }
  ok(
    WN.isDocked({ kind: "bag", offset: { x: 0, y: 0 }, rect: null, titleBar: null }, d),
    "a freshly opened container docks itself",
  );
  ok(
    !WN.isDocked({ kind: "bag", docked: false, offset: { x: 0, y: 0 }, rect: null, titleBar: null }, d),
    "…one torn out stays out, because the flag is remembered per window",
  );
  ok(
    !WN.isDocked({ kind: "build", offset: { x: 0, y: 0 }, rect: null, titleBar: null }, d),
    "…and a build list never docks however much room there is",
  );
  ok(
    !WN.isDocked({ kind: "bag", offset: { x: 0, y: 0 }, rect: null, titleBar: null }, D.NO_DOCK),
    "…nor does anything when there is no column to dock into",
  );
});

section("control buttons are pictures, not letters", () => {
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
  const names = ["build", "skills", "equip", "bag", "quest"];
  const shapes = new Set();
  for (const n of names) {
    const f = rec();
    I.drawControlIcon(f.ctx, n, 0, 0, 36, false);
    ok(f.out.length >= 3, `${n} draws a glyph`);
    ok(
      f.out.every((r) => r.x >= 0 && r.y >= 0 && r.x + r.w <= 36 && r.y + r.h <= 36),
      `…entirely inside its button`,
    );
    ok(
      f.out.every((r) => Number.isInteger(r.x) && Number.isInteger(r.y)),
      `…on whole pixels, like the rest of the chrome`,
    );
    shapes.add(f.out.map((r) => `${r.x},${r.y},${r.w},${r.h}`).join("|"));
  }
  ok(
    shapes.size === names.length,
    "all five silhouettes are different — five identical boxes would be no better than letters",
  );
  {
    const off = rec();
    I.drawControlIcon(off.ctx, "bag", 0, 0, 36, false);
    const on = rec();
    I.drawControlIcon(on.ctx, "bag", 0, 0, 36, true);
    ok(off.out[0].c !== on.out[0].c, "a pressed button flips the glyph to a dark palette so it stays visible on gold");
  }
  {
    const tiny = rec();
    I.drawControlIcon(tiny.ctx, "quest", 3.4, 7.9, 11.3, false);
    ok(
      tiny.out.every((r) => r.w >= 1 && r.h >= 1),
      "at an awkward size and offset no part of a glyph collapses to nothing",
    );
  }
});

section("control buttons hold their pictures, and icons land on whole multiples", () => {
  ok(D.BTN_COLS * D.BTN_ROWS === MB.DECK_TABS.length, "the column has a button for every window, and no hole");
  const across = (D.DOCK_INNER - (D.BTN_COLS - 1) * 4) / D.BTN_COLS;
  ok(Math.min(across, D.BTN_ROW_H) * D.DOCK_UNIT_CSS >= I.ICON_SRC + 4, "and each is bigger than the picture on it");
  ok(I.ICON_SRC === 16, "glyphs are authored on a 16px grid");
  for (const size of [16, 32, 48]) {
    const out = [];
    const ctx = {
      set fillStyle(_v) {},
      fillRect(x, y, w, h) {
        out.push({ x, y, w, h });
      },
    };
    I.drawControlIcon(ctx, "bag", 0, 0, size, false);
    ok(
      out.every((r) => r.x + r.w <= size && r.y + r.h <= size),
      `a glyph drawn at ${size}px stays inside ${size}px`,
    );
  }
});

section("the side column scrolls", () => {
  const d = dockMod.dockLayout(1920, 917, 2, true);
  dockMod.reportDockStack(d, 0);
  ok(dockMod.dockOverflow(d) === 0, "a stack that fits reports no overflow");
  ok(dockMod.dockScroll() === 0, "…and cannot be scrolled");
  dockMod.scrollDock(d, 300);
  ok(dockMod.dockScroll() === 0, "…even when asked to");
  const band = d.stackBottom - d.stackTop;
  dockMod.reportDockStack(d, band + 400);
  ok(dockMod.dockOverflow(d) === 400, "overflow is what runs past the bottom, exactly");
  dockMod.scrollDock(d, 150);
  ok(dockMod.dockScroll() === 150, "…and the stack moves");
  dockMod.scrollDock(d, 1000);
  ok(dockMod.dockScroll() === 400, "…up to the end and no further");
  dockMod.reportDockStack(d, band + 100);
  ok(dockMod.dockScroll() === 100, "closing something re-clamps the view rather than stranding it");
  dockMod.reportDockStack(d, 0);
  ok(dockMod.dockScroll() === 0, "…and closing everything returns to the top");
});
