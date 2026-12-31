/**
 * Stand-in characters, drawn by code in the packs' own layout: the same frames,
 * rows, size and feet, shadow included. Whatever works with these works with
 * the real sheets.
 */
import { DIRS, type AnimName, type Dir } from "../../systems/anims.ts";
import type { LookDef } from "../../content/looks.ts";
import { cellOf, frameOf, framesOf, sheetLayout } from "../sheetLayout.ts";
import { painted } from "../pixels.ts";

export interface StandIn {
  body: "human" | "beast" | "spider" | "bird";
  /** Clothes or fur, and their darker part. */
  main?: string;
  trim?: string;
  hair?: string;
  skin?: string;
  longHair?: boolean;
  robe?: boolean;
  helmet?: boolean;
  horns?: boolean;
  weapon?: "sword" | "staff" | "none";
  /** 1 is the usual size. */
  size?: number;
}

type Ctx = CanvasRenderingContext2D;
interface Look {
  s: StandIn;
  shirt: readonly [string, string];
  pants: readonly [string, string];
  shoes: readonly [string, string];
  hair: readonly [string, string];
  skin: string;
}

const darker = (hex: string): string => {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number): string => Math.round(v * 0.74).toString(16).padStart(2, "0");
  return `#${c(n >> 16)}${c((n >> 8) & 255)}${c(n & 255)}`;
};

function box(x: Ctx, px: number, py: number, w: number, h: number, color: string): void {
  x.fillStyle = color;
  x.fillRect(Math.round(px), Math.round(py), Math.round(w), Math.round(h));
}

/** A thick line of whole pixels. */
function line(x: Ctx, x0: number, y0: number, x1: number, y1: number, t: number, color: string): void {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let i = 0; i <= n; i++) box(x, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, t, t, color);
}

function shadow(x: Ctx, w: number): void {
  x.fillStyle = "rgba(0,0,0,.24)";
  x.beginPath();
  x.ellipse(32, 60, w, 3.5, 0, 0, Math.PI * 2);
  x.fill();
}

/** Where the weapon hand points through a swing, a draw and a throw, in
 *  degrees from straight ahead. */
const SWING = [-70, -110, 10, 45, 25];

function human(x: Ctx, k: Look, anim: AnimName, f: number, dir: Dir): void {
  const side = dir === "left" || dir === "right";
  const back = dir === "up";
  const { s } = k;
  if (dir === "left") {
    // Drawn facing right and turned over.
    x.translate(64, 0);
    x.scale(-1, 1);
  }
  shadow(x, 11);
  const walk = anim === "walk" ? Math.sin((f / 6) * Math.PI * 2) : 0;
  const bob = anim === "idle" ? (f >= 2 && f <= 4 ? 1 : 0) : anim === "walk" ? (f % 3 === 1 ? -1 : 0) : 0;
  const lean = anim === "attack" ? [0, -1, 3, 2, 1][f] : 0;
  const y = bob;
  const cx = 32 + (side ? lean : 0);

  // legs
  const legW = 5;
  if (s.robe) {
    box(x, cx - (side ? 6 : 8), 46 + y, side ? 12 : 16, 14 - y, k.shirt[1]);
    box(x, cx - (side ? 5 : 7) + walk * 2, 60, side ? 9 : 14, 2, k.shoes[0]);
  } else if (side) {
    for (const [sw, shade] of [[-walk, 1], [walk, 0]] as const) {
      line(x, cx - 2, 47 + y, cx - 2 + sw * 5, 57, legW, k.pants[shade]);
      box(x, cx - 2 + sw * 5, 58, legW + 2, 4, k.shoes[shade]);
    }
  } else {
    for (const [ox, up] of [[-7, Math.max(0, walk)], [2, Math.max(0, -walk)]] as const) {
      box(x, cx + ox, 47 + y, legW, 11 - up * 3 - y, k.pants[ox < 0 ? 0 : 1]);
      box(x, cx + ox, 58 - up * 3, legW, 4, k.shoes[0]);
    }
  }

  const reach = armReach(anim, f);
  const hand = side ? { x: cx + 9 + reach * 4, y: 44 + y - reach * 5 } : { x: cx + 9, y: 46 + y - reach * 9 };
  if (back || (side && anim !== "idle" && anim !== "walk")) weapon(x, k, anim, f, side, back, hand);

  // body
  const bw = side ? 11 : 16;
  box(x, cx - bw / 2, 34 + y, bw, 14, k.shirt[0]);
  box(x, cx - bw / 2, 45 + y, bw, 3, k.shirt[1]);
  if (!side) box(x, cx - 1, 34 + y, 2, 11, k.shirt[1]);

  // arms
  if (side) {
    const swing = walk * 4;
    line(x, cx - 2, 36 + y, hand.x - 5 - (reach ? 0 : swing), hand.y, 4, k.shirt[1]);
    box(x, hand.x - 5 - (reach ? 0 : swing), hand.y, 4, 4, k.skin);
  } else {
    box(x, cx - 12, 35 + y, 4, 11 + walk * 2, k.shirt[1]);
    box(x, cx - 12, 46 + y + walk * 2, 4, 3, k.skin);
    line(x, cx + 8, 35 + y, cx + 8, hand.y, 4, k.shirt[1]);
    box(x, cx + 8, hand.y, 4, 3, k.skin);
  }

  head(x, k, cx, 21 + y, side, back);
  if (!back && !(side && anim !== "idle" && anim !== "walk")) weapon(x, k, anim, f, side, back, hand);
}

/** 0 with the arms down, 1 with the hand held out. */
function armReach(anim: AnimName, f: number): number {
  if (anim === "attack") return [0.6, 0.9, 1, 0.8, 0.3][f];
  if (anim === "shoot") return [0.4, 0.8, 1, 1, 1, 0.5][f];
  if (anim === "cast" || anim === "super") return [0.2, 0.6, 0.9, 1, 1, 0.6][Math.min(5, f)];
  return 0;
}

function weapon(
  x: Ctx, k: Look, anim: AnimName, f: number, side: boolean, back: boolean, hand: { x: number; y: number },
): void {
  const { s } = k;
  if (anim === "shoot") {
    // A bow, held out, and the string drawn back until the arrow goes.
    const bx = side ? hand.x : hand.x - 6;
    const drawn = f < 4 ? 2 + f * 2 : 0;
    for (let i = -9; i <= 9; i++) box(x, bx + 3 - (i * i) / 20, hand.y + 1 + i, 2, 1, "#7a4a28");
    line(x, bx, hand.y - 8, bx - drawn, hand.y + 1, 1, "#efe9d6");
    line(x, bx - drawn, hand.y + 1, bx, hand.y + 10, 1, "#efe9d6");
    return;
  }
  if (anim === "cast" || anim === "super") {
    const glow = [0, 2, 4, 6, 8, 4][Math.min(5, f)];
    x.fillStyle = "rgba(180,220,255,.45)";
    x.beginPath();
    x.arc(hand.x, hand.y, glow + 2, 0, Math.PI * 2);
    x.fill();
    box(x, hand.x - glow / 4, hand.y - glow / 4, glow / 2, glow / 2, "#ffffff");
    if (s.weapon !== "staff") return;
  }
  if (!s.weapon || s.weapon === "none") return;
  const ahead = side ? 0 : back ? -90 : 90;
  const deg = anim === "attack" ? ahead + SWING[f] * (back ? -1 : 1) : side ? -65 : -90;
  const a = (deg * Math.PI) / 180;
  const len = s.weapon === "staff" ? 24 : 17;
  const from = s.weapon === "staff" ? -10 : 0;
  line(x, hand.x + Math.cos(a) * from, hand.y + Math.sin(a) * from,
    hand.x + Math.cos(a) * len, hand.y + Math.sin(a) * len, 2, s.weapon === "staff" ? "#7a4a28" : "#cfd8da");
  if (s.weapon === "sword") box(x, hand.x - 1, hand.y - 1, 4, 4, "#8a6410");
}

function head(x: Ctx, k: Look, cx: number, y: number, side: boolean, back: boolean): void {
  const { s } = k;
  if (s.longHair) box(x, cx - (side ? 8 : 8), y + 4, side ? 7 : 16, 14, k.hair[1]);
  box(x, cx - 6, y + 1, side ? 13 : 12, 12, back ? k.hair[0] : k.skin);
  if (back) box(x, cx - 6, y + 9, 12, 4, k.hair[1]);
  box(x, cx - 7, y - 1, side ? 13 : 14, 5, k.hair[0]);
  if (!back) box(x, cx - 7, y + 2, side ? 5 : 3, 8, k.hair[side ? 0 : 1]);
  if (!back && !side) box(x, cx + 5, y + 2, 2, 8, k.hair[1]);
  if (s.helmet) {
    box(x, cx - 7, y - 2, 14, 7, "#8a989e");
    box(x, cx - 7, y + 4, 14, 1, "#4a4a52");
  }
  if (s.horns) {
    box(x, cx - 9, y - 4, 3, 5, "#efe9d6");
    box(x, cx + 6, y - 4, 3, 5, "#efe9d6");
  }
  if (back) return;
  if (side) {
    box(x, cx + 3, y + 6, 2, 3, "#2b2017");
  } else {
    box(x, cx - 4, y + 6, 2, 3, "#2b2017");
    box(x, cx + 2, y + 6, 2, 3, "#2b2017");
  }
}

function beast(x: Ctx, k: Look, anim: AnimName, f: number, dir: Dir): void {
  const [main, dark] = k.shirt;
  if (dir === "left") {
    x.translate(64, 0);
    x.scale(-1, 1);
  }
  const walk = anim === "walk" ? Math.sin((f / 6) * Math.PI * 2) : 0;
  const breath = anim === "idle" && f >= 2 && f <= 4 ? 1 : 0;
  const lunge = anim === "attack" ? [-2, -4, 7, 4, 1][f] : 0;
  shadow(x, 14);
  if (dir === "left" || dir === "right") {
    const cx = 30 + lunge;
    line(x, cx - 14, 46, cx - 21, 40 + walk * 2, 3, dark);
    for (const [ox, sw] of [[-11, walk], [-6, -walk], [5, -walk], [10, walk]] as const) {
      line(x, cx + ox, 50, cx + ox + sw * 3, 59, 3, dark);
    }
    box(x, cx - 14, 41 + breath, 27, 12 - breath, main);
    box(x, cx - 14, 49, 27, 4, dark);
    box(x, cx + 9, 36 + breath, 12, 11, main);
    box(x, cx + 19, 41 + breath, 6, 5, main);
    box(x, cx + 10, 32 + breath, 3, 5, dark);
    box(x, cx + 17, 39 + breath, 2, 2, "#ffe27a");
    if (anim === "attack" && f === 2) box(x, cx + 20, 46, 5, 2, "#efe9d6");
    return;
  }
  const front = dir === "down";
  const y = lunge * (front ? 1 : -1) * 0.6;
  if (!front) line(x, 31, 48 + y, 31 + walk * 3, 57, 3, dark);
  for (const [ox, up] of [[-8, walk], [5, -walk]] as const) box(x, 32 + ox, 51 + y, 4, 10 - Math.max(0, up) * 3 - y, dark);
  box(x, 23, 38 + y + breath, 18, 15, main);
  box(x, 23, 49 + y, 18, 4, dark);
  const hy = (front ? 38 : 32) + y + breath;
  box(x, 25, hy, 14, 11, main);
  box(x, 24, hy - 4, 4, 5, dark);
  box(x, 36, hy - 4, 4, 5, dark);
  if (!front) return;
  box(x, 27, hy + 4, 2, 2, "#ffe27a");
  box(x, 35, hy + 4, 2, 2, "#ffe27a");
  box(x, 29, hy + 7, 6, 5, dark);
}

function spider(x: Ctx, k: Look, anim: AnimName, f: number, dir: Dir): void {
  const [main, dark] = k.shirt;
  const walk = anim === "walk" ? f : 0;
  const rear = anim === "attack" ? [0, -3, 4, 2, 0][f] : anim === "shoot" ? [0, -2, -4, -4, 2, 0][f] : 0;
  shadow(x, 15);
  for (const m of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const up = (walk + i + (m > 0 ? 3 : 0)) % 6 < 2 ? 3 : 0;
      const kx = 32 + m * (12 + (i % 2) * 2);
      const ky = 41 + i * 3 - up;
      line(x, 32 + m * 5, 47 + i, kx, ky, 2, dark);
      line(x, kx, ky, 32 + m * (17 + (i % 2) * 2), 52 + i * 3 - up, 2, dark);
    }
  }
  const [dx, dy] = dir === "up" ? [0, -1] : dir === "down" ? [0, 1] : dir === "right" ? [1, 0] : [-1, 0];
  const hx = 32 + dx * (9 + rear * 0.5);
  const hy = 49 + dy * (6 + rear * 0.5);
  const abdomen = (): void => {
    x.fillStyle = main;
    x.beginPath();
    x.ellipse(32 - dx * 5, 46 - dy * 4 + rear * 0.4, 10, 9, 0, 0, Math.PI * 2);
    x.fill();
    box(x, 30 - dx * 5, 42 - dy * 4 + rear * 0.4, 4, 5, k.pants[0]);
  };
  const face = (): void => {
    box(x, hx - 5, hy - 5, 10, 9, dark);
    if (dir === "up") return;
    for (const ox of dir === "down" ? [-3, 1] : [dx > 0 ? 2 : -4]) box(x, hx + ox, hy - 2, 2, 2, "#ff5a4a");
  };
  if (dir === "up") { face(); abdomen(); } else { abdomen(); face(); }
}

/** It never lands: the same height above its shadow in every frame. */
function bird(x: Ctx, k: Look, _anim: AnimName, f: number, dir: Dir): void {
  const [main, trim] = k.shirt;
  if (dir === "left") {
    x.translate(64, 0);
    x.scale(-1, 1);
  }
  shadow(x, 8);
  const flap = Math.sin(((f + 0.5) / 6) * Math.PI * 2);
  const y = 34 + Math.round(flap * 2);
  const tip = y - Math.round(flap * 9);
  if (dir === "left" || dir === "right") {
    line(x, 25, y + 4, 16, y + 8, 3, darker(main));
    line(x, 31, y + 1, 26, tip - 2, 5, darker(main));
    box(x, 24, y, 15, 9, main);
    box(x, 36, y - 5, 9, 9, main);
    box(x, 45, y - 1, 4, 3, trim);
    box(x, 41, y - 3, 2, 2, "#1c1a22");
    line(x, 32, y + 2, 28, tip, 5, trim);
    return;
  }
  for (const m of [-1, 1]) line(x, 32 + m * 6 - 2, y + 2, 32 + m * 17 - 2, tip, 5, m < 0 ? main : darker(main));
  box(x, 26, y - 1, 12, 12, main);
  box(x, 27, y - 8, 10, 9, main);
  if (dir === "up") {
    box(x, 29, y + 9, 6, 6, darker(main));
    return;
  }
  box(x, 30, y - 3, 4, 4, trim);
  box(x, 28, y - 6, 2, 2, "#1c1a22");
  box(x, 34, y - 6, 2, 2, "#1c1a22");
}

const DRAW = { human, beast, spider, bird } as const;

/** The whole sheet for a look that has no file yet. */
export function drawStandIn(def: LookDef): HTMLCanvasElement {
  const s: StandIn = def.stand ?? { body: "human" };
  const pair = (zone: "hair" | "primary" | "secondary" | "shoes", fallback: string): readonly [string, string] => {
    const d = def.dye?.[zone];
    return d ? [d[0], d[1] ?? d[0]] : [fallback, darker(fallback)];
  };
  const k: Look = {
    s,
    shirt: s.body === "human" ? pair("primary", s.main ?? "#6a7a8a") : [s.main ?? "#8a7a6a", s.trim ?? "#5d5046"],
    pants: pair("secondary", s.trim ?? "#3a3f46"),
    shoes: pair("shoes", "#33261c"),
    hair: pair("hair", s.hair ?? "#4a3320"),
    skin: s.skin ?? "#e8b98a",
  };
  const { top, w, h } = sheetLayout(def);
  const grow = s.size ?? 1;
  /** One figure in its own frame, its feet where a real one has them. */
  const figure = (x: Ctx, fx: number, fy: number, size: number, anim: AnimName, f: number, dir: Dir): void => {
    x.save();
    x.beginPath();
    x.rect(fx, fy, size, size);
    x.clip();
    x.translate(fx + size / 2, fy + size / 2 + 32);
    x.scale(grow, grow);
    x.translate(-32, -64);
    DRAW[s.body](x, k, anim, f, dir);
    x.restore();
  };
  return painted(w, h, (x) => {
    for (const anim of def.anims) {
      const n = framesOf(def, anim);
      const size = frameOf(def, anim);
      for (let f = 0; f < n; f++) {
        if (anim !== "death") {
          DIRS.forEach((dir, row) => {
            const at = cellOf(def, anim, row, f);
            figure(x, at.x, top[anim]! + at.y, size, anim, Math.min(f, 7), dir);
          });
          continue;
        }
        // Tips over sideways and stays down.
        const p = Math.min(1, (f / (n - 1)) * 1.15) ** 2;
        const at = cellOf(def, anim, 0, f);
        x.save();
        x.beginPath();
        x.rect(at.x, top.death! + at.y, size, size);
        x.clip();
        x.translate(at.x + size / 2, top.death! + at.y + size / 2 + 32 - 3 * grow);
        x.rotate((p * Math.PI) / 2);
        x.translate(p * 5, 3 * grow);
        x.scale(grow, grow);
        x.translate(-32 - p * 14, -64 + p * 4);
        DRAW[s.body](x, k, "idle", 0, "down");
        x.restore();
      }
    }
  });
}
