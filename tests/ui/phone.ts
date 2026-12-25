import { ctx2d, drawWindows, ok, section, uiState } from "../kit.ts";
import * as MB from "../../src/ui/mobile.ts";
import { mobileLayout, sheetSlots, sheetBand } from "../../src/ui/mobile.ts";
import * as PN from "../../src/ui/panels.ts";
import { createGame } from "../../src/game.ts";
import { resetPanelPrefs } from "../../src/systems/panelPrefs.ts";
import * as items from "../../src/items.ts";
import * as mob from "../../src/ui/mobile.ts";
import * as chat from "../../src/systems/chat.ts";

section("the portrait phone gets a deck, and only the portrait phone", () => {
  ok(MB.deckEnabled(412, 915, true), "a phone held upright gets the deck");
  ok(MB.deckEnabled(915, 412, true), "…and so does the same phone turned sideways, with its own layout");
  ok(
    !MB.deckEnabled(1200, 560, false),
    "…but a short wide window with no touch does NOT: that is a desktop dragged smaller, and it has the column",
  );
  ok(!MB.deckEnabled(1920, 1080, false), "…and a desktop never does, so the column work is untouched");
  ok(
    !MB.deckEnabled(1080, 1920, false),
    "…nor does a tall desktop window, which is wide enough for the column it already has",
  );
  ok(MB.deckEnabled(400, 800, false), "…but a narrow upright window does, matching the existing `mobile` size test");
  const off = MB.noDeck(1830);
  ok(
    !off.on && off.mapTop === 0 && off.mapBottom === 1830,
    "the off state still answers every question — the world is the whole canvas",
  );
  ok(MB.mapFocusFrac(off, 1830) === 0.5, "…and parks the player dead centre, as before");
});

section("nothing on the deck is too small to press", () => {
  for (const [w, h, dpr] of [
    [320, 568, 2],
    [360, 640, 2],
    [412, 915, 2.5],
    [390, 844, 3],
  ]) {
    const d = MB.mobileLayout(w * dpr, h * dpr, dpr, 0, 0);
    const css = (v) => v / dpr;
    const targets = [
      ["tab", d.tabs[0]],
      ["minimap", d.minimap],
      ["slot", d.slots[0]],
      ["menu", d.menu],
      ["edit", d.edit],
      ["swap", d.swap],
    ];
    for (const [name, r] of targets) {
      ok(
        Math.min(css(r.w), css(r.h)) >= MB.TOUCH_MIN_CSS - 1,
        `${w}x${h}@${dpr}: the ${name} clears a fingertip (${Math.round(Math.min(css(r.w), css(r.h)))} CSS px)`,
      );
    }
    ok(
      css(d.slots[0].h) >= MB.TOUCH_MIN_CSS * 0.9,
      `${w}x${h}@${dpr}: an action slot is a full touch target tall — it is the control pressed under pressure`,
    );
  }
});

section("the bands tile the screen exactly, with no seam and no overlap", () => {
  const W = 412 * 2,
    H = 915 * 2;
  const d = MB.mobileLayout(W, H, 2, 0, 0);
  ok(d.mapTop === d.topH && d.mapBottom === d.deckY, "the world band is exactly what the two plates do not claim");
  ok(
    d.deckY + d.deckH >= H - 1 && d.deckY + d.deckH <= H + 1,
    "…the deck reaches the bottom edge, leaving no strip of world under it",
  );
  for (const r of [d.info, d.purse, d.vitals, d.menu, d.chase, d.atk, d.swap, d.minimap]) {
    ok(r.y >= 0 && r.y + r.h <= d.topH, "a top-strip widget stays inside the top strip");
  }
  for (const r of d.slots) {
    ok(r.y >= d.deckY && r.y + r.h <= H, "a deck widget stays inside the deck");
  }
  for (const r of [d.info, ...d.tabs, ...d.slots, d.swap, d.minimap]) {
    ok(r.x >= 0 && r.x + r.w <= W, "…and inside the screen's own width");
  }
  for (const r of [...d.tabs, d.edit]) {
    ok(r.y >= d.topH, "a drop-down tab hangs below the strip rather than inside it");
  }
  ok(d.tabs[d.tabs.length - 1].x + d.tabs[d.tabs.length - 1].w <= W, "…and the last one still fits the screen");
  ok(
    d.menu.x < d.chase.x && d.chase.x < d.atk.x && d.atk.x < d.swap.x && d.swap.x < d.minimap.x,
    "the utility row reads left to right: reveal, chase, mark, swap, map",
  );
  for (let i = 1; i < d.slots.length; i++) {
    ok(d.slots[i].x >= d.slots[i - 1].x + d.slots[i - 1].w, `slot ${i + 1} starts after slot ${i} ends`);
  }
  ok(d.slots.length === 6, "there are six action slots, matching the desktop hotbar");
  ok(d.tabs.length === MB.DECK_TABS.length, "one tab per panel, and no more");
  ok(d.purse.x >= d.info.x, "the purse shares the info row from the right");
});

section("a panel never swallows the whole world", () => {
  const d = MB.mobileLayout(412 * 2, 915 * 2, 2, 0, 0);
  ok(d.sheet.y >= d.mapTop, "the sheet starts inside the world band, not under the top strip");
  ok(d.sheet.y + d.sheet.h <= d.mapBottom + 1, "…and ends against the deck, not beneath it");
  const openWorld = (d.sheet.y - d.mapTop) / 32 / 2;
  ok(openWorld >= 6, `with a panel open you can still see ${openWorld.toFixed(1)} tiles of world`);
  ok(d.sheet.w > 412 * 2 * 0.9, "…and the panel is full width, so its cells are worth pressing");
});

section("the notch and the gesture bar move the CHROME, not the map", () => {
  const flat = MB.mobileLayout(412 * 2, 915 * 2, 2, 0, 0);
  const inset = MB.mobileLayout(412 * 2, 915 * 2, 2, 40, 60);
  ok(inset.topH > flat.topH && inset.deckH > flat.deckH, "insets grow the plates");
  ok(
    inset.slots[0].y + inset.slots[0].h <= 915 * 2 - 60 + 1,
    "…so the bottom row of slots clears the gesture bar, where a press is a system swipe",
  );
  ok(inset.info.y >= 40, "…and the top row clears the notch");
});

section("a phone holds two panels, because every move needs two ends", () => {
  const d = MB.mobileLayout(412 * 2, 915 * 2, 2, 0, 0);
  ok(MB.MAX_SHEETS === 2, "two, and the oldest gives way to a third");
  ok(MB.sheetSlots(d, 0).length === 0, "no panels, no slots");
  const one = MB.sheetSlots(d, 1);
  ok(one.length === 1 && one[0].h === d.sheet.h, "one panel gets the whole band");
  const two = MB.sheetSlots(d, 2);
  ok(two.length === 2, "two panels get one slot each");
  ok(two[0].y + two[0].h <= two[1].y, "…stacked, not overlapping");
  ok(two[1].y + two[1].h <= d.mapBottom + 1, "…and the lower one stops at the deck");
  ok(two[0].y >= d.mapTop, "…while the upper one starts below the strip");
  ok(two[0].h + two[1].h > d.sheet.h, "the band grows rather than being halved");
  const rowsish = two[0].h / 2 / 32;
  ok(rowsish >= 3, `each panel is ${rowsish.toFixed(1)} tiles tall — enough for a row of items and its chrome`);
  ok(two[0].w === d.sheet.w && two[1].w === d.sheet.w, "both stay full width");
  ok(MB.sheetSlots(d, 3).length === 2, "a third panel is refused a slot of its own");
  const band = MB.sheetBand(d);
  ok(
    band.top === d.mapTop && band.bottom === d.mapBottom,
    "a sheet may be dragged anywhere in the world band and no further",
  );
});

section("the first container docks to a strip beside the map", () => {
  for (const [w, h] of [
    [412, 915],
    [360, 800],
    [320, 568],
  ]) {
    const d = MB.mobileLayout(w * 2, h * 2, 2, 0, 48);
    const st = MB.stripRect(d);
    ok(st.y === d.mapTop && st.y + st.h === d.mapBottom, `${w}x${h}: the strip runs the full height of the world band`);
    ok(st.x + st.w <= w * 2 && st.x > w * 2 * 0.6, "…hard against the right edge, where the thumb is not");
    ok(st.w / 2 >= MB.TOUCH_MIN_CSS, `…and a column of it is ${Math.round(st.w / 2)} CSS px wide — a cell you can hit`);
    const bandW = (w * 2 - st.w) / 2,
      bandH = (d.mapBottom - d.mapTop) / 2;
    const withStrip = (bandW / 32) * (bandH / 32);
    const sheetH = MB.sheetSlots(d, 1)[0].h / 2;
    const withSheet = (w / 32) * ((bandH - sheetH) / 32);
    ok(
      withStrip > withSheet * 1.5,
      `${w}x${h}: ${Math.round(withStrip)} tiles of world stay visible, against ${Math.round(withSheet)} behind a sheet`,
    );
    ok(st.w / (w * 2) < 0.23, "…and the strip costs under a quarter of the width");
  }
  const d = MB.mobileLayout(412 * 2, 915 * 2, 2, 0, 48);
  const st = MB.stripRect(d);
  for (const n of [1, 2]) {
    for (const r of MB.sheetSlots(d, n, st.w)) {
      ok(r.x + r.w <= st.x + 1, `a sheet (of ${n}) stops where the strip begins`);
    }
  }
  ok(MB.sheetSlots(d, 1, 0)[0].w > MB.sheetSlots(d, 1, st.w)[0].w, "…and takes the width back when nothing is docked");
  ok(
    Math.abs(MB.mapFocusFracX(d, 824, 0) - 0.5) < 1e-9,
    "no strip, no shift — the player stands in the middle of the glass",
  );
  ok(
    MB.mapFocusFracX(d, 824, st.w) < 0.5,
    "…with one, the focus moves left, onto the middle of what you can actually see",
  );
});

section("the strip goes to the FIRST pack, whatever the z-order says", () => {
  const mk = (kind, seq, extra = {}) => ({ kind, seq, ...extra });
  const bag = mk("bag", 0),
    sub = mk("container", 1);
  ok(PN.stripCandidate([bag, sub]) === bag, "the backpack from the tab takes the strip, not the pack opened inside it");
  ok(PN.stripCandidate([sub, bag]) === bag, "…and it keeps it after the other pack is raised over it");
  ok(PN.stripCandidate([mk("loot", 0), bag]) === bag, "a corpse never takes the strip, even when it was opened first");
  ok(
    PN.stripCandidate([mk("stash", 0), bag]) === bag,
    "a storage chest never takes the strip either, even opened first…",
  );
  ok(
    PN.stripCandidate([mk("stash", 0)]) === undefined,
    "…and alone it takes NO strip, so it opens as the full-width sheet it needs",
  );
  ok(
    PN.stripCandidate([mk("floor", 0)]) === undefined,
    "…same for a bag left lying on the ground: somewhere you go, not something you carry",
  );
  ok(PN.stripCandidate([mk("shop", 0), mk("skills", 1)]) === undefined, "…nor does anything that is not a pack");
  ok(
    PN.stripCandidate([mk("bag", 0, { stripOut: true }), sub]) === sub,
    "…and a pack torn out of the strip hands it to the next one",
  );
  ok(PN.stripCandidate([]) === undefined, "no windows, no strip");
});

section("the strip sits hard against the glass", () => {
  for (const [w, h] of [
    [412, 915],
    [360, 800],
  ]) {
    const d = MB.mobileLayout(w * 2, h * 2, 2, 0, 48);
    const st = MB.stripRect(d);
    ok(st.x + st.w === w * 2, `${w}px: the strip's outer edge IS the screen edge`);
    ok(st.x + st.w > d.sheet.x + d.sheet.w, "…which is further out than a sheet reaches");
  }
});

section("a corpse opens sized to its loot", () => {
  resetPanelPrefs?.();
  const g = createGame();
  const ctx = ctx2d();
  const d = mobileLayout(412 * 2, 915 * 2, 2, 0, 48);
  const heightFor = (items) => {
    const body = { id: 900000 + items, name: "beggar", x: 0, y: 0, t: 60, items: new Array(16).fill(null) };
    for (let i = 0; i < items; i++) body.items[i] = { kind: "bones", n: 1 };
    g.current.corpses.length = 0;
    g.current.corpses.push(body);
    const win = { kind: "loot", seq: 0, offset: { x: 0, y: 0 }, rect: null, titleBar: null };
    for (let f = 0; f < 2; f++) {
      drawWindows({
        hud: { ctx, scale: 1.72, screenW: 412 * 2, screenH: 915 * 2, touchInput: true, contentTop: d.mapTop },
        ui: uiState({ windows: [win], loot: body }),
        game: g,
        act: new Proxy({}, { get: () => () => {} }),
        sheets: sheetSlots(d, 1),
        sheetBand: sheetBand(d),
      });
    }
    return win.rect?.h ?? 0;
  };
  const one = heightFor(2),
    two = heightFor(7),
    band = sheetSlots(d, 1)[0].h;
  ok(one > 0 && two > 0, "a corpse draws on a sheet");
  ok(two > one, `a heavy corpse (7 items) is taller than a light one (${Math.round(one)} → ${Math.round(two)})`);
  ok(one < band * 0.5, "…and a light one takes under half the band it is allowed");
  ok(two < band * 0.7, "…a heavy one still leaves most of the world visible");
  ok(heightFor(4) === one, "four items is still one row — four IS a row");
  ok(heightFor(5) === two, "…and the fifth is what forces the second");
  ok(heightFor(16) === two, "…a full corpse stops at two rows and scrolls the rest");
});

section("the strip slides out of the way and comes back", () => {
  const W = 412 * 2;
  const d = MB.mobileLayout(W, 915 * 2, 2, 0, 48);
  const open = MB.stripRect(d, 0);
  const away = MB.stripRect(d, 1);
  ok(open.x + open.w === W, "open, the strip's outer edge is the screen edge");
  ok(away.x >= W - 1, "…slid away, the panel itself is off the glass entirely");
  ok(away.w === open.w && away.y === open.y, "…same size and height either way — it moved, it did not shrink");
  const gOpen = MB.stripHandle(d, open),
    gAway = MB.stripHandle(d, away);
  ok(gOpen.x + gOpen.w <= open.x + 1, "the tab sits on the strip's inner edge");
  ok(
    gAway.x + gAway.w <= W && gAway.x > W - d.u,
    "…and stays on screen when the strip is gone, or there is no way back",
  );
  ok(gOpen.h >= MB.TOUCH_MIN_CSS * 2 && gOpen.w >= 12, "…and is tall enough to hit without aiming");
  const cOpen = MB.stripClaim(d, open, W),
    cAway = MB.stripClaim(d, away, W);
  ok(cOpen > cAway * 3, `slid away it claims ${cAway} of ${cOpen} device px — the map gets the rest back`);
  ok(
    MB.mapFocusFracX(d, W, cAway) > MB.mapFocusFracX(d, W, cOpen),
    "…so the camera lets the player drift back toward the middle of the glass",
  );
  ok(MB.sheetSlots(d, 1, cAway)[0].w > MB.sheetSlots(d, 1, cOpen)[0].w, "…and a sheet widens into the space as well");
});

section("sideways, the chrome goes down the SIDES", () => {
  for (const [w, h, dpr] of [
    [915, 412, 2],
    [844, 390, 3],
    [800, 360, 2],
  ]) {
    const d = MB.mobileLayout(w * dpr, h * dpr, dpr, 0, 0);
    ok(d.landscape, `${w}x${h}: the sideways layout is the one that answers`);
    ok(
      d.deckH === 0 && d.mapBottom === h * dpr,
      "…there is no band across the foot; the world runs to the bottom edge",
    );
    ok(d.mapLeft > 0 && d.mapRight < w * dpr, "…and takes two bands off the sides instead");
    ok(
      d.topH < h * dpr * 0.12,
      `…while the status row costs ${((d.topH / (h * dpr)) * 100).toFixed(0)}% of the height, not a quarter of it`,
    );
    for (const [name, r] of [
      ["slot", d.slots[0]],
      ["menu", d.menu],
      ["edit", d.edit],
      ["swap", d.swap],
      ["minimap", d.minimap],
    ]) {
      ok(
        Math.min(r.w, r.h) / dpr >= MB.TOUCH_MIN_CSS - 1,
        `${w}x${h}: the ${name} clears a fingertip (${Math.round(Math.min(r.w, r.h) / dpr)} CSS px)`,
      );
    }
    ok(
      d.slots.every((r) => r.x + r.w <= d.mapLeft),
      "the six slots stand clear of the map, on the left",
    );
    for (let i = 1; i < d.slots.length; i++) {
      ok(d.slots[i].y >= d.slots[i - 1].y + d.slots[i - 1].h, `slot ${i + 1} sits below slot ${i}`);
    }
    for (const r of [d.menu, d.swap, d.chase, d.atk, d.minimap]) {
      ok(r.x >= d.mapRight, "a control stays in the right-hand column");
      ok(r.x + r.w <= w * dpr, "…and inside the glass");
    }
    ok(d.edit.y > d.tabs[0].y && d.edit.y >= d.topH, "…and the edit toggle hangs on the drop-down's second row");
    ok(d.info.y === d.vitals.y && d.vitals.y === d.purse.y, "status, vitals and purse share one row");
    ok(
      d.info.x + d.info.w <= d.vitals.x && d.vitals.x + d.vitals.w <= d.purse.x,
      "…reading left to right without overlapping",
    );
    const mw = d.mapRight - d.mapLeft,
      mh = d.mapBottom - d.mapTop;
    ok(
      (mw * mh) / (w * dpr * h * dpr) > 0.7,
      `…leaving ${Math.round(((mw * mh) / (w * dpr * h * dpr)) * 100)}% of the glass as world`,
    );
    ok(mw / mh > 1.6, "…and the map stays wide, which is the whole reason to turn the phone");
  }
  const d = MB.mobileLayout(915 * 2, 412 * 2, 2, 0, 0);
  const two = MB.sheetSlots(d, 2);
  ok(two.length === 2, "two panels, two lanes");
  ok(two[0].x + two[0].w <= two[1].x, "…side by side, not stacked");
  ok(two[0].y === two[1].y && two[0].h === two[1].h, "…each keeping the full height of the band");
  ok(two[0].h > two[0].w * 0.5, "…which is what stacking them would have thrown away");
  const st = MB.stripRect(d, 0);
  ok(st.x + st.w === d.mapRight, "the container strip docks against the control column, not the glass behind it");
  ok(MB.overDeck(d, 4, (d.mapTop + d.mapBottom) / 2), "the left column refuses world taps");
  ok(MB.overDeck(d, 915 * 2 - 4, (d.mapTop + d.mapBottom) / 2), "…so does the right one");
  ok(
    !MB.overDeck(d, (d.mapLeft + d.mapRight) / 2, (d.mapTop + d.mapBottom) / 2),
    "…and the map between them still walks the player",
  );
  ok(MB.mapFocusFracX(d, 915 * 2, 0) < 0.5, "the camera aims at the middle of the map, not of the glass");
  ok(
    Math.abs(MB.mapFocusFracX(d, 915 * 2, 0) - (d.mapLeft + d.mapRight) / 2 / (915 * 2)) < 1e-9,
    "…which is exactly the midpoint between the two columns",
  );
  ok(
    d.slots.every((r) => r.y + r.h <= d.mapBottom),
    "…and no slot hangs off the bottom edge",
  );
});

section("the player sits in the middle of the WINDOW, not the canvas", () => {
  const H = 915 * 2;
  const d = MB.mobileLayout(412 * 2, H, 2, 0, 0);
  const frac = MB.mapFocusFrac(d, H);
  const onScreen = frac * H;
  ok(Math.abs(onScreen - (d.mapTop + d.mapBottom) / 2) < 1, "the focus lands on the centre of the visible band");
  ok(Math.abs(frac - 0.5) > 0.0005, "…which is NOT the centre of the canvas");
  ok(MB.overDeck(d, 200, 4) && MB.overDeck(d, 200, H - 4), "both plates refuse world taps");
  ok(!MB.overDeck(d, 200, (d.mapTop + d.mapBottom) / 2), "…and the band between them accepts them");
});

section("the phone deck carries the combat controls", () => {
  const port = mob.mobileLayout(1080, 2400, 3, 0, 0);
  const land = mob.mobileLayout(2400, 1080, 3, 0, 0);
  for (const [name, d] of [
    ["portrait", port],
    ["landscape", land],
  ]) {
    ok(d.chase.w > 0 && d.chase.h > 0, `${name}: chase has a box`);
    ok(d.atk.w > 0 && d.atk.h > 0, `${name}: the mark button has a box`);
    const min = mob.TOUCH_MIN_CSS * 3;
    ok(d.chase.h >= min && d.atk.h >= min && d.atk.w >= min, `${name}: both clear the finger floor`);
    const row = [d.menu, d.chase, d.atk, d.swap, d.minimap];
    let clear = true;
    for (let i = 0; i < row.length; i++) {
      for (let j = i + 1; j < row.length; j++) {
        const a = row[i],
          b = row[j];
        if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) clear = false;
      }
    }
    ok(clear, `${name}: no two controls overlap`);
    ok(d.swap.w > 0, `${name}: the swap still gets real width after the two new buttons`);
  }
  ok(port.edit.y > port.topH, "portrait: EDIT moved off the strip into the drop-down");
  ok(port.edit.y > port.tabs[0].y, "…onto the grid's second row, below the five panel tabs");
  ok(port.chat.y === port.edit.y && port.chat.x < port.edit.x, "…with CHAT beside it, first on that row");
  ok(land.edit.y > land.tabs[0].y, "landscape: likewise");
});

section("the drop-down is a grid", () => {
  for (const [name, d] of [
    ["portrait", mob.mobileLayout(1080, 2400, 3, 0, 0)],
    ["landscape", mob.mobileLayout(2400, 1080, 3, 0, 0)],
  ]) {
    const cells = [...d.tabs, d.chat, d.edit];
    ok(cells.length === 7, `${name}: seven cells live in the drop-down`);
    const rows = new Set(cells.map((c) => c.y));
    ok(rows.size === 2, `${name}: laid out on two rows, not one long one`);
    const cols = new Set(d.tabs.map((c) => c.x));
    ok(cols.size === 5, `${name}: five to a row`);
    const min = mob.TOUCH_MIN_CSS * 3;
    ok(
      cells.every((c) => c.w >= min * 0.9 && c.h >= min),
      `${name}: every cell is still thumb-sized — which a seven-wide row would not be`,
    );
    let clear = true;
    for (let i = 0; i < cells.length; i++) {
      for (let j = i + 1; j < cells.length; j++) {
        const a = cells[i],
          b = cells[j];
        if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) clear = false;
      }
    }
    ok(clear, `${name}: no two cells overlap`);
  }
});

section("the combat row on six phones", () => {
  for (const [w, h, dpr] of [
    [360, 800, 3],
    [412, 915, 2],
    [360, 780, 2],
    [915, 412, 2],
    [844, 390, 3],
    [800, 360, 2],
  ]) {
    const d = MB.mobileLayout(Math.round(w * dpr), Math.round(h * dpr), dpr, 0, 0);
    const tag = `${w}x${h}@${dpr}`;
    const min = MB.TOUCH_MIN_CSS * dpr;
    ok(d.skull.w > 0 && d.skull.h > 0, `${tag}: the skull switch has a box`);
    ok(
      Math.min(d.skull.w, d.skull.h) >= min - 1,
      `${tag}: …that clears a fingertip (${Math.round(Math.min(d.skull.w, d.skull.h) / dpr)} CSS px)`,
    );
    if (d.landscape) {
      ok(d.chase.w > d.chase.h, `${tag}: chase stays a full-width bar, like the rest of the column`);
    } else {
      ok(Math.abs(d.chase.w - d.chase.h) <= 1, `${tag}: chase is square now that it carries a glyph, not a word`);
    }
    const row = [d.menu, d.chase, d.atk, d.skull, d.swap, d.minimap];
    let clear = true;
    for (let i = 0; i < row.length; i++) {
      for (let j = i + 1; j < row.length; j++) {
        const a = row[i],
          b = row[j];
        if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) clear = false;
      }
    }
    ok(clear, `${tag}: no two controls overlap — an overlap silently steals taps`);
    ok(d.swap.w >= min, `${tag}: the swap still clears a finger after the skull moved in`);
    if (d.landscape) {
      const bottom = Math.max(...row.map((r) => r.y + r.h));
      ok(bottom <= Math.round(h * dpr) - d.margin, `${tag}: the whole column still fits above the bottom edge`);
      ok(d.minimap.w === d.minimap.h, `${tag}: the minimap stays square after shrinking`);
      ok(
        d.minimap.x >= d.mapRight && d.minimap.x + d.minimap.w <= Math.round(w * dpr),
        `${tag}: …and centred inside the column, not pinned to one edge`,
      );
      for (const r of row) ok(r.x >= d.mapRight, `${tag}: every control stays out of the map`);
    } else {
      ok(
        d.menu.x < d.chase.x &&
          d.chase.x < d.atk.x &&
          d.atk.x < d.skull.x &&
          d.skull.x < d.swap.x &&
          d.swap.x < d.minimap.x,
        `${tag}: the row reads left to right: reveal, chase, mark, skull, swap, map`,
      );
      for (const r of row) ok(r.y >= 0 && r.y + r.h <= d.topH, `${tag}: …all of it inside the top strip`);
    }
  }
});

section("LOOK in the drop-down", () => {
  for (const [w, h, dpr] of [
    [360, 800, 3],
    [412, 915, 2],
    [915, 412, 2],
    [800, 360, 2],
  ]) {
    const d = MB.mobileLayout(Math.round(w * dpr), Math.round(h * dpr), dpr, 0, 0);
    const tag = `${w}x${h}@${dpr}`;
    ok(d.look.w > 0 && d.look.h > 0, `${tag}: the LOOK cell exists`);
    ok(Math.min(d.look.w, d.look.h) >= MB.TOUCH_MIN_CSS * dpr - 1, `${tag}: …and clears a fingertip`);
    const cells = [...d.tabs, d.chat, d.edit, d.look];
    let clear = true;
    for (let i = 0; i < cells.length; i++) {
      for (let j = i + 1; j < cells.length; j++) {
        const a = cells[i],
          b = cells[j];
        if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) clear = false;
      }
    }
    ok(clear, `${tag}: no drop-down cell overlaps another`);
    ok(d.look.h === d.edit.h && d.look.w === d.edit.w, `${tag}: …and LOOK is the same size as the buttons beside it`);
  }
  localStorage.setItem("bone-isle-hud-v2", JSON.stringify({ locked: false, scale: 1 }));
  localStorage.removeItem("bone-isle-hud-v2");
});

section("a longer hotbar costs map, never fingers", () => {
  for (const [w, h, dpr] of [
    [360, 800, 3],
    [412, 915, 2],
    [915, 412, 2],
    [800, 360, 2],
  ]) {
    let lastMap = Infinity;
    for (const n of [6, 12, 18, 24]) {
      const d = MB.mobileLayout(Math.round(w * dpr), Math.round(h * dpr), dpr, 0, 0, n);
      const tag = `${w}x${h}@${dpr} n=${n}`;
      ok(d.slots.length === n, `${tag}: every slot gets a box`);
      ok(
        Math.min(...d.slots.map((r) => Math.min(r.w, r.h))) >= MB.TOUCH_MIN_CSS * dpr - 1,
        `${tag}: …all of them finger-sized`,
      );
      let clear = true;
      let onScreen = true;
      for (let i = 0; i < n; i++) {
        const a = d.slots[i];
        if (a.x < 0 || a.y < 0 || a.x + a.w > Math.round(w * dpr) || a.y + a.h > Math.round(h * dpr))
          onScreen = false;
        for (let j = i + 1; j < n; j++) {
          const b = d.slots[j];
          if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) clear = false;
        }
      }
      ok(clear, `${tag}: no two slots overlap`);
      ok(onScreen, `${tag}: …and none of them is off the glass`);
      if (d.landscape) {
        ok(d.slots[0].x <= d.slots[n - 1].x, `${tag}: slot 1 stays on the outer column, overflow marches inward`);
        ok(
          d.slots.every((r) => r.x + r.w <= d.mapLeft),
          `${tag}: …and the map starts past ALL the columns, not just the first`,
        );
      } else {
        ok(d.slots[0].y >= d.slots[n - 1].y, `${tag}: slot 1 stays on the bottom row, overflow stacks above`);
      }
      const map = (d.mapBottom - d.mapTop) * (d.mapRight - d.mapLeft);
      ok(map < lastMap, `${tag}: a longer bar costs map, which is the honest trade`);
      ok(map > 0, `${tag}: …but never all of it`);
      lastMap = map;
    }
  }
});

section("the strip that changes the hotbar", () => {
  for (const [w, h, dpr] of [
    [360, 800, 3],
    [412, 915, 2],
    [915, 412, 2],
    [800, 360, 2],
  ]) {
    for (const n of [6, 24]) {
      const d = MB.mobileLayout(Math.round(w * dpr), Math.round(h * dpr), dpr, 0, 0, n);
      const tag = `${w}x${h}@${dpr} n=${n}`;
      const kb = d.keysBar;
      ok(kb.h >= MB.TOUCH_MIN_CSS * dpr - 1, `${tag}: the strip is a full fingertip tall, not a fraction of one`);
      ok(
        kb.x >= 0 && kb.y >= d.topH && kb.x + kb.w <= Math.round(w * dpr) && kb.y + kb.h <= Math.round(h * dpr),
        `${tag}: …on the glass and clear of the top strip`,
      );
      ok(
        !d.slots.some((r) => kb.x < r.x + r.w && r.x < kb.x + kb.w && kb.y < r.y + r.h && r.y < kb.y + kb.h),
        `${tag}: …and never covers a slot, which is the thing it is changing`,
      );
      const third = Math.floor((kb.w - 2 * d.gap) / 3);
      ok(
        third >= MB.TOUCH_MIN_CSS * dpr - 1,
        `${tag}: …with the minus and plus each finger-wide (${Math.round(third / dpr)} CSS px)`,
      );
    }
    const d6 = MB.mobileLayout(Math.round(w * dpr), Math.round(h * dpr), dpr, 0, 0, 6);
    ok(
      [...d6.tabs, d6.chat, d6.edit, d6.look].length === 8,
      `${w}x${h}@${dpr}: the drop-down keeps its last two cells free for later`,
    );
  }
});
