/**
 * Stand-in things that stand on the map: trees, rocks, ways in and out, and the
 * buildings, until packs 6 and 10 and the first real maps bring their own.
 */
import { rndi } from "../../util.ts";
import type { StructKey } from "../../systems/building.ts";
import { PAL, bake, chunky } from "../pixels.ts";

const made = new Map<string, HTMLCanvasElement>();
function once(key: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
  let c = made.get(key);
  if (!c) made.set(key, c = make());
  return c;
}

function tree(): HTMLCanvasElement {
  return chunky(16, 28, (x) => {
    const greens = ["#2f5226", "#3f6d33", "#5d8f3f"] as const;
    x.fillStyle = PAL.t;
    x.fillRect(7, 22, 2, 6);
    x.fillStyle = "#4a2c16";
    x.fillRect(7, 27, 2, 1);
    x.fillRect(6, 26, 1, 2);
    const layers: ReadonlyArray<readonly [number, number]> = [[22, 7], [16, 6], [10, 4]];
    let tip = 4;
    for (const [bottom, halfw] of layers) {
      const top = bottom - 8;
      for (let row = top; row < bottom; row++) {
        const t = (row - top) / (bottom - top);
        const half = Math.max(1, Math.round(halfw * t) + rndi(-1, 0));
        x.fillStyle = greens[1];
        x.fillRect(8 - half, row, half * 2, 1);
        x.fillStyle = greens[2];
        x.fillRect(8 - half, row, 1 + (row % 2), 1);
        x.fillStyle = greens[0];
        x.fillRect(8 + half - 1 - (row % 2), row, 1 + (row % 2), 1);
        if (Math.random() < 0.7) {
          x.fillStyle = "#1e3a19";
          x.fillRect(8 - half, row, 1, 1);
          x.fillRect(8 + half - 1, row, 1, 1);
        }
      }
      tip = top;
    }
    x.fillStyle = "#1e3a19";
    x.fillRect(7, tip, 2, 2);
    x.fillStyle = "#5d8f3f";
    x.fillRect(7, tip + 1, 1, 1);
  });
}

function forge(): HTMLCanvasElement {
  return chunky(28, 26, (x) => {
    x.fillStyle = "#4f5557"; x.fillRect(18, 2, 7, 10);
    x.fillStyle = "#7d8487"; x.fillRect(19, 3, 5, 8);
    x.fillStyle = "#2f3436"; x.fillRect(18, 2, 7, 1);
    x.fillStyle = "#5f6669"; x.fillRect(2, 10, 24, 15);
    x.fillStyle = "#7d8487"; x.fillRect(3, 11, 22, 13);
    x.fillStyle = "#999fa2";
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 4; i++)
        x.fillRect(4 + i * 5 + (j % 2) * 2, 12 + j * 4, 4, 3);
    x.fillStyle = "#1c1410"; x.fillRect(9, 15, 9, 9);
    x.fillStyle = "#e8772e"; x.fillRect(11, 21, 5, 2);
    x.fillStyle = "#ffc23e"; x.fillRect(12, 20, 3, 2);
    x.fillStyle = "#2f3436"; x.fillRect(21, 21, 4, 2); x.fillRect(22, 23, 2, 1);
    x.fillRect(2, 24, 24, 1);
  });
}

function tower(): HTMLCanvasElement {
  return chunky(28, 27, (x) => {
    x.fillStyle = "#5b3b22"; x.fillRect(3, 12, 22, 13);
    x.fillStyle = "#7a5a32"; x.fillRect(4, 13, 20, 11);
    x.fillStyle = "#4a2c16";
    for (let j = 0; j < 3; j++) x.fillRect(4, 15 + j * 3, 20, 1);
    x.fillStyle = "#2e6e6a";
    for (let r = 0; r < 8; r++) x.fillRect(2 + r, 12 - r, 24 - r * 2, 1);
    x.fillStyle = "#3f8d87";
    for (let r = 1; r < 8; r += 2) x.fillRect(2 + r, 12 - r, 24 - r * 2, 1);
    x.fillStyle = "#1d4b48"; x.fillRect(9, 4, 10, 1);
    x.fillStyle = "#2b2017"; x.fillRect(12, 18, 5, 7);
    x.fillStyle = "#e3b341"; x.fillRect(6, 16, 3, 3);
    x.fillStyle = "#efe9d6"; x.fillRect(19, 15, 5, 4);
    x.fillStyle = "#a8432f"; x.fillRect(21, 15, 1, 4);
    x.fillStyle = "#2f3436"; x.fillRect(3, 24, 22, 1);
  });
}

function range(): HTMLCanvasElement {
  return chunky(15, 21, (x) => {
    x.fillStyle = PAL.t; x.fillRect(7, 12, 2, 8);
    x.fillStyle = "#4a2c16"; x.fillRect(4, 19, 8, 1);
    x.fillStyle = PAL.y;
    x.fillRect(4, 2, 8, 12); x.fillRect(3, 4, 10, 8); x.fillRect(2, 6, 12, 4);
    x.fillStyle = "#b8964a";
    x.fillRect(3, 10, 4, 2); x.fillRect(4, 12, 4, 1);
    x.fillStyle = PAL.w;
    x.fillRect(6, 4, 4, 1); x.fillRect(5, 5, 1, 6); x.fillRect(10, 5, 1, 6); x.fillRect(6, 11, 4, 1);
    x.fillStyle = PAL.r;
    x.fillRect(7, 7, 2, 2);
  });
}

function dummy(): HTMLCanvasElement {
  return chunky(14, 21, (x) => {
    x.fillStyle = PAL.t; x.fillRect(6, 6, 2, 14);
    x.fillStyle = "#4a2c16"; x.fillRect(2, 9, 10, 1);
    x.fillStyle = PAL.y; x.fillRect(4, 7, 6, 8);
    x.fillStyle = "#b8964a"; x.fillRect(4, 11, 6, 1); x.fillRect(4, 7, 1, 8);
    x.fillStyle = PAL.y; x.fillRect(5, 2, 4, 4);
    x.fillStyle = "#b8964a"; x.fillRect(5, 4, 4, 1);
    x.fillStyle = PAL.b; x.fillRect(4, 14, 6, 1);
    x.fillStyle = "#2b2017"; x.fillRect(6, 3, 1, 1); x.fillRect(8, 3, 1, 1);
  });
}

function chest(): HTMLCanvasElement {
  return chunky(18, 14, (x) => {
    x.fillStyle = "#5b3b22"; x.fillRect(1, 5, 16, 8);
    x.fillStyle = "#7a4a28"; x.fillRect(2, 6, 14, 6);
    x.fillStyle = "#6e4a2a"; x.fillRect(1, 2, 16, 4);
    x.fillStyle = "#8a5a32"; x.fillRect(2, 2, 14, 2);
    x.fillStyle = "#3a2a1a";
    x.fillRect(1, 5, 16, 1);
    x.fillRect(4, 2, 1, 11); x.fillRect(13, 2, 1, 11);
    x.fillStyle = "#c9c2a8";
    x.fillRect(1, 12, 1, 1); x.fillRect(16, 12, 1, 1);
    x.fillRect(1, 2, 1, 1); x.fillRect(16, 2, 1, 1);
    x.fillStyle = "#e3b341"; x.fillRect(8, 6, 2, 3);
    x.fillStyle = "#9a7424"; x.fillRect(8, 7, 2, 1);
  });
}

function treasure(): HTMLCanvasElement {
  return chunky(15, 10, (x) => {
    x.fillStyle = "#5b3b22"; x.fillRect(0, 3, 15, 7);
    x.fillStyle = "#7a4a28"; x.fillRect(1, 4, 13, 5);
    x.fillStyle = "#c9a23a"; x.fillRect(0, 0, 15, 4);
    x.fillStyle = "#e3b341"; x.fillRect(1, 0, 13, 2);
    x.fillStyle = "#3a2a1a";
    x.fillRect(0, 3, 15, 1);
    x.fillRect(3, 0, 1, 10); x.fillRect(11, 0, 1, 10);
    x.fillStyle = "#c9c2a8";
    x.fillRect(0, 9, 1, 1); x.fillRect(14, 9, 1, 1);
    x.fillRect(0, 0, 1, 1); x.fillRect(14, 0, 1, 1);
    x.fillStyle = "#efe9d6"; x.fillRect(7, 4, 2, 3);
    x.fillStyle = "#9a7424"; x.fillRect(7, 5, 2, 1);
  });
}

const PROPS = {
  rock: () => bake([
    "...MMMm...",
    "..MmmmmM..",
    ".Mmmmmmmm.",
    "MmmmmmmmmM",
    "MMmmmmmMM.",
    ".MMMMMMM..",
  ]),
  stump: () => bake([".tttttt.", "tWWwWWtt", "ttttttt.", ".tt..tt."]),
  rubble: () => bake(["..M..m..", ".mm.MM.m", "M.mm..m."]),
  campfire: () => bake([
    "...rr...",
    "..rccr..",
    ".rccccr.",
    ".rcRRcr.",
    "b.rrrr.b",
    ".bbkkbb.",
    "b..bb..b",
  ]),
  caveMouth: () => bake([
    "......xxxxxxxxxx......",
    "....xxMMMMMMMMMMxx....",
    "...xMMMMMMMMMMMMMMx...",
    "..xMMMkkkkkkkkkkMMMx..",
    "..xMMkkkkkkkkkkkkMMx..",
    ".xMMkkkkeeeeeekkkkMMx.",
    ".xMkkkeeeeeeeeeekkkMx.",
    ".xMkkkeeeeeeeeeekkkMx.",
    ".xMMkkkeeeeeeeekkkMMx.",
    ".xMMkkkkkkkkkkkkkMMxx.",
    "..xMMkkkkkkkkkkkMMx...",
    "..xMMMMkkkkkkMMMMx....",
    "...xMMMMMMMMMMMMx.....",
    "....xMMMMMMMMMMx......",
    ".....xxMMMMMMxx.......",
    ".......xxxxxx.........",
  ]),
  ladder: () => bake([
    "t......t",
    "tttttttt",
    "t......t",
    "t......t",
    "tttttttt",
    "t......t",
    "t......t",
    "tttttttt",
    "t......t",
    "t......t",
    "tttttttt",
    "t......t",
  ]),
} as const;
export type PropName = keyof typeof PROPS;

export function standInProp(name: PropName): HTMLCanvasElement {
  return once(name, PROPS[name]);
}

/** Three trees, told apart by where they stand. */
export function standInTree(tx: number, ty: number): HTMLCanvasElement {
  return once(`tree${(tx * 7 + ty * 13) % 3}`, tree);
}

const BUILDINGS: Readonly<Record<StructKey | "treasure", () => HTMLCanvasElement>> = {
  forge, tower, depot: chest, range, dummy, chest, treasure,
};

export function standInBuilding(key: string): HTMLCanvasElement {
  return once(`b-${key}`, BUILDINGS[key as StructKey] ?? PROPS.rock);
}
