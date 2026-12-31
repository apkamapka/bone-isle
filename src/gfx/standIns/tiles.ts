/**
 * Stand-in ground: a small sheet of plain tiles, laid out from what the rules
 * know about a map. It makes the very same thing a drawn map is loaded into, so
 * the renderer does not know the difference.
 */
import { TILE } from "../../config.ts";
import { Tile, type World } from "../../world/types.ts";
import type { MapPicture } from "../ground.ts";
import { painted } from "../pixels.ts";

/** What is where on the stand-in sheet. */
const GRASS = 0;
const WATER = 4;
const SAND = 8;
const DIRT = 10;
const CAVE = 12;
const DECK = 16;
const WALL_TOP = 18;
const WALL_FACE = 19;
const ROCK_TOP = 20;
const ROCK_FACE = 21;
const LOW = 22;
const CHASM = 23;
const CHASM_RIM = 24;
/** 16 of each: which sides (1 up, 2 right, 4 down, 8 left) have an edge. */
const FOAM = 32;
const FRINGE = 48;
const COLS = 16;
const ROWS = 4;

/** The same speckle every time. */
function noise(seed: number): () => number {
  let s = seed * 9301 + 49297;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

type Ctx = CanvasRenderingContext2D;

function at(x: Ctx, tile: number, draw: (box: (px: number, py: number, w: number, h: number, c: string) => void, r: () => number) => void): void {
  const ox = (tile % COLS) * TILE;
  const oy = Math.floor(tile / COLS) * TILE;
  draw((px, py, w, h, c) => {
    x.fillStyle = c;
    x.fillRect(ox + px, oy + py, w, h);
  }, noise(tile + 1));
}

function speckled(x: Ctx, tile: number, base: string, dots: readonly string[], n: number, w = 2, h = 2): void {
  at(x, tile, (box, r) => {
    box(0, 0, TILE, TILE, base);
    for (let i = 0; i < n; i++) {
      box(Math.floor(r() * (TILE - w)), Math.floor(r() * (TILE - h)), w, h, dots[i % dots.length]);
    }
  });
}

let sheet: HTMLCanvasElement | null = null;

function makeSheet(): HTMLCanvasElement {
  return painted(COLS * TILE, ROWS * TILE, (x) => {
    for (let i = 0; i < 4; i++) speckled(x, GRASS + i, "#5f8a42", ["#6c9a4b", "#547c39"], 9 + i * 3, 1, 3);
    for (let f = 0; f < 4; f++) {
      at(x, WATER + f, (box) => {
        box(0, 0, TILE, TILE, "#1f6178");
        for (const [px, py, w] of [[3, 6, 9], [19, 13, 8], [7, 22, 10], [22, 28, 7]] as const) {
          box((px + f * 4) % 24, py + (f % 2), w, 1, "#2f7d95");
          box((px + f * 4 + 2) % 24, py + 1 + (f % 2), Math.max(2, w - 5), 1, "#59a9bd");
        }
      });
    }
    speckled(x, SAND, "#d8c287", ["#c9b277", "#e4d29d"], 10, 2, 1);
    speckled(x, SAND + 1, "#d8c287", ["#c9b277", "#e4d29d"], 18, 2, 1);
    speckled(x, DIRT, "#a88656", ["#98774a", "#b89666"], 12);
    speckled(x, DIRT + 1, "#a88656", ["#98774a", "#b89666"], 20);
    for (let i = 0; i < 3; i++) speckled(x, CAVE + i, "#55504f", ["#4b4645", "#615b59"], 7 + i * 5);
    for (let i = 0; i < 2; i++) {
      at(x, DECK + i, (box) => {
        for (let p = 0; p < 4; p++) {
          box(0, p * 8, TILE, 8, p % 2 ? "#9a6b3f" : "#a47546");
          box(0, p * 8 + 7, TILE, 1, "#6e4a2a");
          box((p * 13 + i * 9) % 28, p * 8, 1, 7, "#6e4a2a");
        }
      });
    }
    for (const [top, face, a, b, c] of [
      [WALL_TOP, WALL_FACE, "#7d6a55", "#5e4e3e", "#94806a"], [ROCK_TOP, ROCK_FACE, "#2f2b30", "#3d383d", "#4c464b"],
    ] as const) {
      speckled(x, top, a, [b, c], 10, 3, 2);
      at(x, face, (box) => {
        box(0, 0, TILE, TILE, b);
        for (let j = 0; j < 4; j++) {
          for (let i = 0; i < 3; i++) box(((i * 12 + (j % 2) * 6) % 36) - 2, j * 8 + 1, 10, 6, c);
        }
        box(0, 0, TILE, 2, a);
        box(0, 28, TILE, 4, "rgba(0,0,0,.3)");
      });
    }
    speckled(x, CHASM, "#0b0a10", ["#121018", "#07060a"], 8, 3, 1);
    at(x, CHASM_RIM, (box, r) => {
      box(0, 0, TILE, TILE, "#0b0a10");
      for (let i = 0; i < 8; i++) box(i * 4, 0, 4, 9 + Math.floor(r() * 9), "#3a3134");
      for (let i = 0; i < 8; i++) box(i * 4, 0, 4, 3 + Math.floor(r() * 5), "#5d5046");
    });
    at(x, LOW, (box) => {
      box(4, 10, 24, 18, "#7a4a28");
      box(4, 10, 24, 4, "#a47546");
      box(4, 26, 24, 2, "#4a2c16");
      box(8, 14, 2, 12, "#5b3b22");
      box(22, 14, 2, 12, "#5b3b22");
    });
    for (let m = 1; m < 16; m++) {
      at(x, FOAM + m, (box) => {
        const c = "rgba(200,240,235,.55)";
        if (m & 1) box(0, 0, TILE, 3, c);
        if (m & 2) box(TILE - 3, 0, 3, TILE, c);
        if (m & 4) box(0, TILE - 3, TILE, 3, c);
        if (m & 8) box(0, 0, 3, TILE, c);
      });
      at(x, FRINGE + m, (box) => {
        const c = "rgba(40,60,20,.28)";
        if (m & 1) box(0, 0, TILE, 2, c);
        if (m & 2) box(TILE - 2, 0, 2, TILE, c);
        if (m & 4) box(0, TILE - 2, TILE, 2, c);
        if (m & 8) box(0, 0, 2, TILE, c);
      });
    }
  });
}

const SIDES: ReadonlyArray<readonly [number, number, number]> = [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]];

export function standInTiles(w: World): MapPicture {
  const base = new Uint16Array(w.w * w.h);
  const over = new Uint16Array(w.w * w.h);
  const tileAt = (x: number, y: number): Tile =>
    w.tile[y]?.[x] ?? (w.underground ? Tile.Wall : Tile.Water);
  /** The sides on which `is` holds for the neighbour. */
  const sides = (x: number, y: number, is: (t: Tile) => boolean): number =>
    SIDES.reduce((m, [ox, oy, bit]) => m | (is(tileAt(x + ox, y + oy)) ? bit : 0), 0);
  for (let y = 0; y < w.h; y++) {
    for (let x = 0; x < w.w; x++) {
      const i = y * w.w + x;
      const pick = (x * 7 + y * 13 + ((x * y) % 5)) % 97;
      const t = w.tile[y][x];
      switch (t) {
        case Tile.Water: {
          base[i] = WATER + 1;
          const m = sides(x, y, (n) => n !== Tile.Water);
          if (m) over[i] = FOAM + m + 1;
          break;
        }
        case Tile.Wall: {
          const top = w.underground ? ROCK_TOP : WALL_TOP;
          if (tileAt(x, y + 1) !== Tile.Wall) base[i] = top + 1 + 1;
          else {
            // Deep in the rock there is nothing to see.
            let open = false;
            for (let oy = -1; oy <= 2; oy++) for (let ox = -1; ox <= 1; ox++) open ||= tileAt(x + ox, y + oy) !== Tile.Wall;
            if (open || !w.underground) base[i] = top + 1;
          }
          break;
        }
        case Tile.Sand: base[i] = SAND + (pick % 2) + 1; break;
        case Tile.Dirt: base[i] = DIRT + (pick % 2) + 1; break;
        case Tile.Cave: base[i] = CAVE + (pick % 3) + 1; break;
        case Tile.Deck: base[i] = DECK + (x % 2) + 1; break;
        case Tile.Chasm: base[i] = (tileAt(x, y - 1) === Tile.Chasm ? CHASM : CHASM_RIM) + 1; break;
        default: {
          base[i] = GRASS + (pick % 4) + 1;
          const m = sides(x, y, (n) => n === Tile.Sand || n === Tile.Dirt);
          if (m) over[i] = FRINGE + m + 1;
        }
      }
    }
  }
  // Low things in the way: solid, but neither water nor wall, and nothing the
  // map itself put there.
  const taken = new Set([...w.trees, ...w.rocks, ...w.altars, ...w.barriers, ...w.structures].map((o) => o.ty * w.w + o.tx));
  for (let y = 0; y < w.h; y++) {
    for (let x = 0; x < w.w; x++) {
      const i = y * w.w + x;
      const t = w.tile[y][x];
      if (w.solid[y][x] && t === Tile.Grass && !taken.has(i) && !onStructure(w, x, y)) over[i] = LOW + 1;
    }
  }
  return {
    sheet: (sheet ??= makeSheet()),
    night: "none",
    dark: false,
    cols: COLS,
    layers: [base, over],
    anims: new Map([[WATER, { fps: 3, tiles: [WATER, WATER + 1, WATER + 2, WATER + 3] }]]),
    sprites: {},
    flat: [],
    standing: [],
    over: [],
    lights: [],
    beyond: w.underground ? undefined : [WATER],
  };
}

const onStructure = (w: World, x: number, y: number): boolean =>
  w.structures.some((s) => x >= s.tx && x < s.tx + 2 && y >= s.ty && y < s.ty + 2);
