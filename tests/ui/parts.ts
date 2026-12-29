import { ok, section } from "../kit.ts";
import { addSheet, piece } from "../../src/gfx/sheets.ts";
import { barBox, buttonBox, part, panelFrame, slotCell, tabBox } from "../../src/ui/chrome.ts";

/** A screen that writes down every picture and every box drawn on it. */
function watched(): { ctx: CanvasRenderingContext2D; pictures: [HTMLCanvasElement, number, number][]; boxes: () => number } {
  const pictures: [HTMLCanvasElement, number, number][] = [];
  let boxes = 0;
  const ctx = new Proxy({}, {
    get: (_t, prop) => {
      if (prop === "drawImage") return (c: HTMLCanvasElement, x: number, y: number) => { pictures.push([c, x, y]); };
      if (prop === "fillRect") return () => { boxes++; };
      return () => undefined;
    },
    set: () => true,
  }) as CanvasRenderingContext2D;
  return { ctx, pictures, boxes: () => boxes };
}

section("windows made of pictures", () => {
  const plain = watched();
  panelFrame(plain.ctx, 10, 10, 300, 200, 2);
  buttonBox(plain.ctx, 10, 10, 60, 30, 2, { hover: true });
  slotCell(plain.ctx, 10, 10, 60, 60, 2);
  ok(plain.pictures.length === 0 && plain.boxes() > 0, "without a pack they are drawn by code");

  const names = ["ui-window", "ui-button", "ui-button-down", "ui-slot", "ui-tab", "ui-bar", "ui-bar-life"];
  const away = addSheet({
    file: "parts",
    pieces: Object.fromEntries(names.map((n, i) => [n, { x: i * 48, y: 0, w: 48, h: 48 }])),
  }, document.createElement("canvas"));

  const seen = watched();
  panelFrame(seen.ctx, 10, 20, 300, 200, 2);
  const [frame] = seen.pictures;
  ok(seen.boxes() === 0 && frame[0].width === 300 && frame[0].height === 200 && frame[1] === 10 && frame[2] === 20, "with one, a frame is one picture of just the size asked for");
  panelFrame(seen.ctx, 50, 60, 300, 200, 2);
  ok(seen.pictures[1][0] === frame[0], "put together once, however often it is drawn");

  const which = (draw: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement => {
    const w = watched();
    draw(w.ctx);
    return w.pictures[0]?.[0];
  };
  const button = (o: object): HTMLCanvasElement => which((c) => buttonBox(c, 0, 0, 60, 30, 2, o));
  ok(button({}) !== button({ on: true }), "a pressed button is another picture");
  ok(button({ hover: true }) === button({}), "a state nobody drew looks like the plain one");
  ok(!!which((c) => slotCell(c, 0, 0, 60, 60, 2, { locked: true })) && !!which((c) => tabBox(c, 0, 0, 50, 20, 2, { on: true })), "slots and tabs too");
  ok(part(watched().ctx, "ui-window", 0, 0, 12, 9, 3) && part(watched().ctx, "ui-window", 0, 0, 0, 5, 3), "a frame smaller than its corners still fits");
  let byCode = 0;
  barBox(watched().ctx, "life", 0, 0, 100, 10, 0.5, () => { byCode++; });
  ok(byCode === 0, "a bar is a full picture over an empty one");
  away();
  barBox(watched().ctx, "life", 0, 0, 100, 10, 0.5, () => { byCode++; });
  ok(byCode === 1 && piece("ui-window") === null, "and all of it is gone with the sheet");
});
