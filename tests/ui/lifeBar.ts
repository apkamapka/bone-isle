import { ok, section } from "../kit.ts";
import * as LB from "../../src/gfx/lifeBar.ts";

section("life over every head, and a trail for what was just lost", () => {
  ok(LB.lifePercent(1000, 1000) === 100, "full life is 100%");
  ok(LB.lifePercent(1, 1000) === 1, "a single hit point left is 1%, never an empty bar");
  ok(LB.lifePercent(921, 1000) === 93, "…because the percent is rounded UP");
  ok(LB.lifePercent(0, 1000) === 0 && LB.lifePercent(-5, 100) === 0, "the dead read 0");
  ok(LB.lifePercent(50, 0) === 0, "…and so does a broken maximum, instead of Infinity");
  ok(LB.lifePercent(150, 100) === 100, "an overheal cannot push the fill out of its frame");
  const bands = [
    [100, "#00bc00"],
    [93, "#00bc00"],
    [92, "#50a150"],
    [61, "#50a150"],
    [60, "#a1a100"],
    [31, "#a1a100"],
    [30, "#bf0a0a"],
    [9, "#bf0a0a"],
    [8, "#910f0f"],
    [4, "#910f0f"],
    [3, "#850c0c"],
    [1, "#850c0c"],
  ];
  const wrong = bands.filter(([p, c]) => LB.lifeColor(p) !== c).map(([p]) => p);
  ok(
    wrong.length === 0,
    `green, pale green, yellow, red, dark red, darker red (${wrong.join(",") || "all right"})`,
  );
  ok(new Set(bands.map(([p]) => LB.lifeColor(p))).size === 6, "…six distinct colours, not five and a duplicate");
  LB.resetLifeTrails();
  ok(LB.lifeTrail(7, 100, 0) === 100, "a bar seen for the first time has no trail");
  ok(LB.lifeTrail(7, 60, 1) === 100, "a hit leaves the lost chunk on the bar");
  ok(LB.lifeTrail(7, 60, 1 + LB.TRAIL_HOLD_S - 0.01) === 100, "…at full length through the hold");
  const drain = LB.lifeTrail(7, 60, 1 + LB.TRAIL_HOLD_S + 0.25);
  ok(Math.abs(drain - (100 - 0.25 * LB.TRAIL_DRAIN_PER_S)) < 1e-9, `…then drains at a steady rate (${drain})`);
  ok(LB.lifeTrail(7, 60, 5) === 60, "…and comes to rest on the fill, never below it");
  LB.resetLifeTrails();
  LB.lifeTrail(8, 100, 0);
  LB.lifeTrail(8, 80, 0);
  LB.lifeTrail(8, 60, 0.3);
  ok(LB.lifeTrail(8, 60, 0.7) === 100, "two quick blows read as one trail from the top, still held");
  LB.resetLifeTrails();
  LB.lifeTrail(9, 40, 0);
  ok(LB.lifeTrail(9, 90, 0.1) === 90, "healing grows the fill and leaves no trail behind");
  LB.resetLifeTrails();
  LB.lifeTrail(1, 100, 0);
  LB.lifeTrail(2, 100, 0);
  LB.lifeTrail(1, 30, 0.1);
  ok(
    LB.lifeTrail(2, 100, 0.2) === 100 && LB.lifeTrail(1, 30, 0.2) === 100,
    "every head keeps its own trail — one creature's wound is not another's",
  );
  LB.lifeTrail(3, 50, 10);
  LB.sweepLifeTrails(10);
  ok(LB.lifeTrailCount() === 1, "a bar not drawn for a couple of seconds is forgotten, so the dead do not pile up");
  ok(LB.lifeTrail(1, 30, 10) === 30, "…and one that comes back into view starts clean");
  LB.sweepLifeTrails(11);
  ok(LB.lifeTrailCount() === 2, "…while bars still on screen are kept");
  LB.resetLifeTrails();
  const rec = [];
  const ctx = {
    fillStyle: "",
    fillRect(x, y, w, h) {
      rec.push({ style: String(ctx.fillStyle), x, y, w, h });
    },
  };
  LB.drawLifeBar(ctx, 100, 50, 100, 100);
  ok(
    rec.length === 2 &&
      rec[0].style === "#000" &&
      rec[0].w === LB.LIFE_BAR_W + 2 &&
      rec[0].h === LB.LIFE_BAR_H + 2,
    "a full bar is a one-pixel black frame…",
  );
  ok(
    rec[1].style === "#00bc00" && rec[1].w === LB.LIFE_BAR_W && rec[1].x === rec[0].x + 1,
    "…filled end to end, in green",
  );
  rec.length = 0;
  LB.drawLifeBar(ctx, 100, 50, 50, 100);
  const ghost = rec.find((r) => r.style === LB.TRAIL_COLOR);
  const fill = rec.find((r) => r.style === LB.lifeColor(50));
  ok(
    !!ghost && !!fill && ghost.x === fill.x + fill.w && fill.w + ghost.w === LB.LIFE_BAR_W,
    "the trail starts exactly where the fill stops and runs out to where life was",
  );
  rec.length = 0;
  LB.drawLifeBar(ctx, 100, 50, 1, 1);
  ok(
    rec.some((r) => r.style === LB.lifeColor(1) && r.w === 1),
    "1% is still one pixel you can see",
  );
  rec.length = 0;
  LB.drawLifeBar(ctx, 100, 50, 0, 0);
  ok(rec.length === 1, "an empty bar is just its frame");
});

section("a name in the colour of its life", () => {
  const rec = [];
  const ctx = {
    font: "",
    textAlign: "left",
    textBaseline: "top",
    lineJoin: "miter",
    lineWidth: 1,
    strokeStyle: "",
    fillStyle: "",
    strokeText(text, x, y) {
      rec.push({
        op: "stroke",
        text,
        x,
        y,
        style: String(ctx.strokeStyle),
        font: ctx.font,
        width: ctx.lineWidth,
        align: ctx.textAlign,
      });
    },
    fillText(text, x, y) {
      rec.push({
        op: "fill",
        text,
        x,
        y,
        style: String(ctx.fillStyle),
        font: ctx.font,
        width: ctx.lineWidth,
        align: ctx.textAlign,
      });
    },
  };
  LB.drawNameTag(ctx, 100.4, 50.6, "Fire Imp", 45);
  ok(
    rec.length === 2 && rec[0].op === "stroke" && rec[1].op === "fill",
    "a name is an outline first and the letters over it",
  );
  ok(
    rec[0].style === "#000" && rec[0].width === 2,
    "…a black two-pixel stroke, one pixel of it outside the letters",
  );
  ok(rec[1].style === LB.lifeColor(45), "…and the letters in the colour of the bar under them");
  ok(
    rec.every((r) => r.text === "Fire Imp" && r.x === 100 && r.y === 51 && r.align === "center"),
    "…centred over the bar, on whole pixels",
  );
  ok(
    rec[1].font === LB.NAME_FONT && /bold 10px/.test(LB.NAME_FONT) && /sans-serif/.test(LB.NAME_FONT),
    "…in a bold ten-pixel sans, with a fallback for the phone that has no Verdana",
  );
  ok(
    ctx.textBaseline === "alphabetic",
    "…measured from its baseline, whatever the last thing to touch the context left it on",
  );
  rec.length = 0;
  LB.drawNameTag(ctx, 100, 50, "Player", 100);
  ok(rec[1]?.style === "#00bc00", "a name at full life is green, like its bar");
  rec.length = 0;
  LB.drawNameTag(ctx, 100, 50, "", 100);
  ok(rec.length === 0, "…and an empty name paints nothing at all");
});

section("a townsperson wears NPC under the name", () => {
  const rec = [];
  const ctx = {
    font: "",
    textAlign: "left",
    textBaseline: "top",
    lineJoin: "miter",
    lineWidth: 1,
    strokeStyle: "",
    fillStyle: "",
    strokeText(text, x, y) {
      rec.push({ op: "stroke", text, x, y, style: String(ctx.strokeStyle) });
    },
    fillText(text, x, y) {
      rec.push({ op: "fill", text, x, y, style: String(ctx.fillStyle) });
    },
  };
  LB.drawNpcTag(ctx, 200, 100, "Banker");
  const name = rec.filter((r) => r.text === "Banker");
  const tag = rec.filter((r) => r.text === LB.NPC_LABEL);
  ok(
    LB.NPC_LABEL === "NPC" && name.length === 2 && tag.length === 2,
    "an NPC is drawn as his name and the word NPC, each outlined and filled",
  );
  ok(
    rec.every((r, i) => (i % 2 === 0) === (r.op === "stroke")) &&
      rec.filter((r) => r.op === "stroke").every((r) => r.style === "#000"),
    "…each a black outline first, the letters over it — the same lettering as every other name",
  );
  ok(
    name[0].y < tag[0].y && name.every((r) => r.x === 200) && tag.every((r) => r.x === 200),
    "…the name on top, NPC under it, both centred over him",
  );
  ok(
    tag[0].y === 100 - LB.NPC_LABEL_LIFT && name[0].y === 100 - LB.NPC_NAME_LIFT,
    "…measured off the top of his sprite",
  );
  ok(LB.NPC_NAME_LIFT - 2 > LB.NPC_LABEL_LIFT + 8, "…with the name's descenders clear of the label's capitals");
  ok(
    name[1].style === LB.NPC_NAME_COLOR &&
      tag[1].style === LB.NPC_LABEL_COLOR &&
      LB.NPC_NAME_COLOR !== LB.NPC_LABEL_COLOR,
    "the name leads in gold and the label follows in a dimmer one",
  );
  const bands = new Set(Array.from({ length: 101 }, (_, p) => LB.lifeColor(p)));
  ok(
    !bands.has(LB.NPC_NAME_COLOR) && !bands.has(LB.NPC_LABEL_COLOR),
    "…neither of them one of the six life colours, so an NPC never reads as a wounded creature",
  );
});
