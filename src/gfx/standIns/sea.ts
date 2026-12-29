/**
 * Stand-ins for everything at sea until packs 6 and 7: the ship at the pier in
 * its three sizes, the ferry, what drifts by, Xebeka's shadow, and the islands
 * on the sea map.
 */
import type { IsleLook, ShipLevel, ShipPart } from "../../content/sea.ts";
import { bake, chunky, painted } from "../pixels.ts";

const made = new Map<string, HTMLCanvasElement>();
function once(key: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
  let c = made.get(key);
  if (!c) made.set(key, c = make());
  return c;
}

type Ctx = CanvasRenderingContext2D;

/** Rows of pixels between two edges that change from row to row. */
function rows(x: Ctx, y0: number, y1: number, left: (t: number) => number, right: (t: number) => number, color: string): void {
  x.fillStyle = color;
  for (let y = y0; y < y1; y++) {
    const t = (y - y0) / Math.max(1, y1 - y0 - 1);
    const l = Math.round(left(t));
    x.fillRect(l, y, Math.round(right(t)) - l, 1);
  }
}

/** A square sail full of wind. */
function sail(x: Ctx, cx: number, y: number, w: number, h: number): void {
  const belly = (t: number): number => Math.sin(t * Math.PI) * w * 0.14;
  rows(x, y, y + h, (t) => cx - w * (0.42 + 0.08 * t) + belly(t) * 0.5, (t) => cx + w * (0.42 + 0.08 * t) + belly(t), "#efe9d6");
  rows(x, y, y + h, (t) => cx - w * (0.42 + 0.08 * t) + belly(t) * 0.5, (t) => cx - w * 0.22 + belly(t), "#cfc7ae");
  x.fillStyle = "#5b3b22";
  x.fillRect(Math.round(cx - w * 0.46), y - 1, Math.round(w * 0.94), 1);
  x.fillRect(Math.round(cx - w * 0.52), y + h, Math.round(w * 1.06), 1);
}

const SIZE: Readonly<Record<ShipLevel, { w: number; h: number; masts: readonly (readonly [at: number, tall: number])[] }>> = {
  1: { w: 80, h: 80, masts: [[0.52, 0.8]] },
  2: { w: 112, h: 112, masts: [[0.36, 0.7], [0.63, 0.84]] },
  3: { w: 144, h: 128, masts: [[0.26, 0.66], [0.48, 0.88], [0.7, 0.74]] },
};

/** A ship from the side, bow to the right. Its lowest rows are under water. */
function ship(level: ShipLevel): HTMLCanvasElement {
  const { w, h, masts } = SIZE[level];
  return chunky(w, h, (x) => {
    const water = h - 6;
    const hull = Math.round(h * 0.17);
    const deck = water - hull;
    for (const [at, tall] of masts) {
      const mx = Math.round(w * at);
      const top = Math.round(water - (h - 10) * tall);
      x.fillStyle = "#4a2c16";
      x.fillRect(mx, top, 2, deck - top);
      const sw = w * (level === 1 ? 0.5 : level === 2 ? 0.36 : 0.27);
      const room = deck - top - 10;
      sail(x, mx + 1, top + 5, sw * 0.72, Math.round(room * 0.4));
      sail(x, mx + 1, top + 9 + Math.round(room * 0.4), sw, Math.round(room * 0.48));
      x.fillStyle = "#a8432f";
      x.fillRect(mx + 2, top - 3, 8, 2);
      x.fillRect(mx + 2, top - 1, 5, 1);
    }
    // the hull, high at both ends
    rows(x, deck, h, (t) => 5 + t * t * 9, (t) => w - 9 - t * 15, "#7a4a28");
    rows(x, deck + Math.round(hull * 0.55), h, (t) => 7 + t * 7, (t) => w - 16 - t * 9, "#5b3b22");
    x.fillStyle = "#8f5c34";
    x.fillRect(5, deck, w - 14, 2);
    x.fillStyle = "#4a2c16";
    for (let y = deck + 4; y < water; y += 4) x.fillRect(9, y, w - 26, 1);
    rows(x, deck - 3, deck + 4, (t) => w - 16 + t * 2, (t) => w - 1 - t * 7, "#7a4a28");
    x.fillStyle = "#4a2c16";
    for (let i = 0; i < 11; i++) x.fillRect(w - 11 + i, deck - 2 - (i >> 1), 1, 2);
    // the cabin at the stern, with a light in it
    const cabin = Math.round(hull * 0.75);
    x.fillStyle = "#6a4224";
    x.fillRect(4, deck - cabin, Math.round(w * 0.2), cabin);
    x.fillStyle = "#8f5c34";
    x.fillRect(3, deck - cabin - 2, Math.round(w * 0.2) + 2, 2);
    x.fillStyle = "#ffd27a";
    for (let i = 0; i < level; i++) x.fillRect(7 + i * 6, deck - cabin + 3, 3, 3);
    if (level > 1) {
      x.fillStyle = "#1c1410";
      for (let i = 0; i < level * 2; i++) x.fillRect(Math.round(w * 0.3) + i * 9, deck + 5, 3, 3);
    }
  });
}

export function standInShip(level: ShipLevel): HTMLCanvasElement {
  return once(`ship${level}`, () => ship(level));
}
/** How many of its own pixels at the bottom of a ship are under water. */
export const SHIP_DRAUGHT = 12;

export function standInFerry(): HTMLCanvasElement {
  return once("ferry", () => chunky(34, 22, (x) => {
    x.fillStyle = "#4a2c16";
    x.fillRect(15, 0, 1, 12);
    x.fillStyle = "#cfc7ae";
    for (let i = 0; i < 9; i++) x.fillRect(16, 1 + i, i + 1, 1);
    rows(x, 12, 22, (t) => 2 + t * 6, (t) => 32 - t * 7, "#8f5c34");
    x.fillStyle = "#5b3b22";
    x.fillRect(2, 12, 30, 1);
    x.fillRect(4, 16, 25, 1);
  }));
}

/** The planks from a pier up to the ship. */
export function standInGangway(): HTMLCanvasElement {
  return once("gangway", () => chunky(16, 9, (x) => {
    x.fillStyle = "#5b3b22";
    x.fillRect(0, 1, 16, 8);
    for (let i = 0; i < 5; i++) {
      x.fillStyle = i % 2 ? "#b98a52" : "#a47546";
      x.fillRect(i * 3 + 1, 2, 3, 6);
    }
    x.fillStyle = "#4a2c16";
    x.fillRect(0, 0, 1, 9);
    x.fillRect(15, 0, 1, 9);
  }));
}

const AFLOAT: Readonly<Record<string, readonly string[]>> = {
  crate: [
    "..bbbbbbbb..",
    ".bttttttttb.",
    ".btbttttbtb.",
    ".bttbttbttb.",
    ".btttbbtttb.",
    ".bttbttbttb.",
    ".bbbbbbbbbb.",
  ],
  barrel: [
    "..tttttttt..",
    ".tHttttttHt.",
    "txxxxxxxxxxt",
    "tttttttttttt",
    "txxxxxxxxxxt",
    ".tHttttttHt.",
    "..HHHHHHHH..",
  ],
};
export function standInDrift(look: string): HTMLCanvasElement {
  return once(`drift-${look}`, () => bake(AFLOAT[look] ?? AFLOAT.crate));
}

/** A ship as big as an island, far off in the fog: one dark shape. */
export function standInShadow(): HTMLCanvasElement {
  return once("xebeka", () => painted(640, 384, (x) => {
    const dark = "#141a26";
    const water = 372;
    rows(x, 262, water, (t) => 14 + t * t * 60, (t) => 616 - t * 90, dark);
    rows(x, 226, 266, (t) => 10 + t * 4, () => 168, dark);
    rows(x, 196, 230, () => 22, () => 118, dark);
    rows(x, 238, 270, () => 470, (t) => 636 - t * 26, dark);
    for (const [cx, top, w] of [[96, 74, 96], [208, 26, 132], [332, 8, 148], [452, 40, 120], [548, 96, 80]] as const) {
      x.fillStyle = dark;
      x.fillRect(cx - 3, top, 7, 260 - top);
      for (let i = 0; i < 3; i++) {
        const h = (238 - top) / 3;
        const y = Math.round(top + 10 + i * h);
        const sw = w * (0.62 + i * 0.19);
        rows(x, y, Math.round(y + h - 10), (t) => cx - sw * (0.46 - 0.05 * Math.sin(t * Math.PI)), (t) => cx + sw * (0.46 + 0.08 * Math.sin(t * Math.PI)), dark);
        // torn by a hundred years of wind
        x.clearRect(cx + sw * (0.12 + 0.1 * i), y + h * 0.45, sw * 0.12, h * 0.34);
      }
    }
    x.fillStyle = "#e8b45a";
    for (const [lx, ly] of [[44, 210], [70, 210], [96, 210], [40, 244], [128, 244], [520, 252]] as const) x.fillRect(lx, ly, 5, 6);
  }));
}

/* ---------------------------------------------------------------- *
 *  Islands on the sea map
 * ---------------------------------------------------------------- */

interface Isle {
  land: string;
  dark: string;
  shore: string;
  /** What stands on it, drawn from the back to the front. */
  on: (x: Ctx) => void;
}

const box = (x: Ctx, color: string, ...at: readonly (readonly [number, number, number, number])[]): void => {
  x.fillStyle = color;
  for (const [l, t, w, h] of at) x.fillRect(l, t, w, h);
};
const house = (x: Ctx, l: number, t: number, roof: string): void => {
  box(x, "#d8c9a0", [l, t + 3, 5, 4]);
  box(x, roof, [l - 1, t + 2, 7, 1], [l, t + 1, 5, 1], [l + 1, t, 3, 1]);
  box(x, "#5b3b22", [l + 2, t + 5, 1, 2]);
};
const fir = (x: Ctx, l: number, t: number, a: string, b: string): void => {
  box(x, "#4a2c16", [l + 2, t + 6, 1, 2]);
  box(x, a, [l + 2, t, 1, 2], [l + 1, t + 2, 3, 2], [l, t + 4, 5, 2]);
  box(x, b, [l + 2, t + 1, 1, 1], [l + 1, t + 3, 1, 1], [l, t + 5, 2, 1]);
};
const palm = (x: Ctx, l: number, t: number): void => {
  box(x, "#8a5a32", [l + 2, t + 2, 1, 6]);
  box(x, "#4f9a3f", [l, t + 1, 5, 1], [l - 1, t + 2, 2, 1], [l + 4, t + 2, 2, 1], [l + 2, t, 1, 1]);
};
const cross = (x: Ctx, l: number, t: number): void => {
  box(x, "#aeb4b8", [l + 1, t, 1, 5], [l, t + 1, 3, 1]);
};

const ISLES: Readonly<Record<IsleLook, Isle>> = {
  town: { land: "#8fae5c", dark: "#6f8d44", shore: "#e0cc92", on: (x) => {
    house(x, 8, 9, "#a8432f"); house(x, 17, 7, "#7d5aa0"); house(x, 13, 13, "#a8432f"); house(x, 21, 13, "#4f7a9a");
  } },
  forest: { land: "#6f9c3f", dark: "#4f7a2f", shore: "#dcc98e", on: (x) => {
    for (const [l, t] of [[14, 5], [9, 8], [19, 7], [6, 12], [13, 11], [22, 12], [17, 13]] as const) fir(x, l, t, "#2f5a2a", "#4f7f3a");
  } },
  dark: { land: "#4a5348", dark: "#343b36", shore: "#6d6a5c", on: (x) => {
    for (const [l, t] of [[9, 7], [21, 8], [7, 12], [23, 13]] as const) fir(x, l, t, "#23302e", "#34443c");
    house(x, 14, 10, "#2c2433");
    box(x, "#ffcf6a", [15, 14, 1, 1]);
  } },
  tropics: { land: "#a4bd52", dark: "#7f9a3c", shore: "#f0dca2", on: (x) => {
    for (const [l, t] of [[12, 5], [19, 7], [7, 10], [15, 11], [23, 12]] as const) palm(x, l, t);
  } },
  volcano: { land: "#5d5350", dark: "#45393a", shore: "#8a7a6a", on: (x) => {
    for (let i = 0; i < 12; i++) box(x, i < 3 ? "#e8772e" : "#3a2f33", [15 - i * 0.8, 5 + i, 3 + i * 1.6, 1]);
    box(x, "#ffc23e", [16, 4, 2, 2], [17, 8, 1, 5]);
  } },
  snow: { land: "#e6eef4", dark: "#b8cbd8", shore: "#9fb6c4", on: (x) => {
    for (const [l, t] of [[14, 5], [8, 9], [20, 9], [13, 12]] as const) fir(x, l, t, "#5d8a86", "#eef6fa");
  } },
  graves: { land: "#66705a", dark: "#4c5644", shore: "#8d8a74", on: (x) => {
    for (const [l, t] of [[9, 8], [15, 6], [21, 9], [12, 13], [19, 14]] as const) cross(x, l, t);
  } },
  ruins: { land: "#8a9a6a", dark: "#6b7a4e", shore: "#cfc095", on: (x) => {
    box(x, "#c9c2a8", [9, 7, 2, 9], [14, 5, 2, 11], [19, 9, 2, 7], [8, 6, 10, 2]);
    box(x, "#8f8a76", [11, 7, 1, 9], [16, 5, 1, 11], [21, 9, 1, 7]);
  } },
  xebeka: { land: "#0000", dark: "#0000", shore: "#0000", on: (x) => {
    x.drawImage(standInShip(3), 1, 0, 30, 27);
  } },
};

export function standInIsle(look: IsleLook): HTMLCanvasElement {
  return once(`isle-${look}`, () => chunky(32, 32, (x) => {
    const d = ISLES[look];
    const blob = (grow: number, drop: number, color: string): void => {
      for (let y = 0; y < 32; y++) {
        const v = (y - 16 - drop) / (9 + grow);
        if (Math.abs(v) > 1) continue;
        const half = (12 + grow) * Math.sqrt(1 - v * v) + Math.sin(y * 1.7) * 0.8;
        x.fillStyle = color;
        x.fillRect(Math.round(16 - half), y, Math.round(half * 2), 1);
      }
    };
    blob(2, 1, d.shore);
    blob(0, 1, d.dark);
    blob(0, -1, d.land);
    d.on(x);
  }));
}

/** The corner of the sea map: which way is north. */
export function standInRose(): HTMLCanvasElement {
  return once("rose", () => bake([
    ".......r.......",
    ".......r.......",
    "......rrR......",
    "......rrR......",
    "...W..rrR..W...",
    "....WWrrRWW....",
    "..wwwwwkwwwww..",
    "wwwwwwkkkwwwwww",
    "..WWWWWkWWWWW..",
    "....WWwwWWW....",
    "...W..wwW..W...",
    "......wwW......",
    "......wwW......",
    ".......w.......",
    ".......w.......",
  ]));
}

const PARTS: Readonly<Record<ShipPart, readonly string[]>> = {
  sails: [
    "......b.....",
    "...bbbbbbbb.",
    "....wwwwwW..",
    "....wwwwwwW.",
    "...wwwwwwwW.",
    "..wwwwwwwwW.",
    "..wwwwwwwW..",
    "..bbbbbbbbb.",
    "......b.....",
    "......b.....",
    ".....bbb....",
    "............",
  ],
  hold: [
    "............",
    ".bbbbbbbbbb.",
    ".bttttttttb.",
    ".btbttttbtb.",
    ".bttbttbttb.",
    ".btttbbtttb.",
    ".btttbbtttb.",
    ".bttbttbttb.",
    ".btbttttbtb.",
    ".bttttttttb.",
    ".bbbbbbbbbb.",
    "............",
  ],
  hull: [
    "............",
    "...........b",
    "b........bb.",
    "bbbbbbbbbbb.",
    "bttttttttttb",
    ".btttttttttb",
    ".bttttttttb.",
    "..bHHHHHHb..",
    "...bbbbbb...",
    ".u..u..u..u.",
    "u.uu.uu.uu.u",
    "............",
  ],
};
export function standInPart(part: ShipPart): HTMLCanvasElement {
  return once(`part-${part}`, () => bake(PARTS[part], { u: "#4fb6c8" }));
}
