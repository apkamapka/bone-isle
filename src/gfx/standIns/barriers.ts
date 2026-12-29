/** Stand-ins for the obstacles the elements clear, until pack 10. */
import type { BarrierKind } from "../../content/barriers.ts";
import { chunky, painted } from "../pixels.ts";

const made = new Map<string, HTMLCanvasElement>();
function once(key: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
  let c = made.get(key);
  if (!c) made.set(key, c = make());
  return c;
}

type Ctx = CanvasRenderingContext2D;
const box = (x: Ctx, color: string, ...at: readonly (readonly [number, number, number, number])[]): void => {
  x.fillStyle = color;
  for (const [l, t, w, h] of at) x.fillRect(l, t, w, h);
};

const SHUT: Readonly<Record<Exclude<BarrierKind, "ford" | "gust">, (x: Ctx) => void>> = {
  thorns: (x) => {
    for (const [l, t, w, h] of [[1, 9, 14, 3], [3, 5, 10, 3], [0, 13, 16, 3], [5, 2, 7, 2]] as const) box(x, "#3a4a24", [l, t, w, h]);
    for (const [l, t, w, h] of [[2, 8, 12, 1], [4, 4, 8, 1], [1, 12, 14, 1], [6, 1, 5, 1]] as const) box(x, "#5f7a35", [l, t, w, h]);
    box(x, "#7a4a28", [2, 7, 1, 8], [8, 3, 1, 12], [13, 6, 1, 9], [5, 6, 1, 7]);
    box(x, "#d8cfa8", [0, 8, 1, 1], [3, 3, 1, 1], [12, 2, 1, 1], [15, 11, 1, 1], [7, 0, 1, 1], [10, 7, 1, 1], [4, 11, 1, 1]);
    box(x, "#a8324a", [6, 5, 1, 1], [11, 9, 1, 1], [3, 13, 1, 1]);
  },
  boulder: (x) => {
    box(x, "#4a4f52", [2, 5, 12, 10], [4, 3, 8, 13], [1, 7, 14, 6]);
    box(x, "#70777b", [3, 5, 9, 7], [5, 3, 6, 3], [2, 7, 3, 4]);
    box(x, "#99a1a5", [4, 5, 5, 3], [6, 4, 3, 1]);
    box(x, "#33373a", [8, 9, 1, 4], [9, 12, 3, 1], [6, 8, 2, 1]);
  },
  pillar: (x) => {
    box(x, "#4a5053", [2, 13, 12, 3], [3, 0, 10, 3]);
    box(x, "#70777b", [3, 13, 10, 1], [4, 3, 8, 10], [4, 0, 8, 1]);
    box(x, "#8a9296", [5, 3, 2, 10]);
    box(x, "#33373a", [7, 5, 3, 6]);
  },
  gate: (x) => {
    box(x, "#4a4f52", [0, 0, 16, 16]);
    box(x, "#70777b", [1, 1, 6, 6], [9, 1, 6, 6], [1, 9, 6, 6], [9, 9, 6, 6]);
    box(x, "#8a9296", [1, 1, 6, 1], [9, 1, 6, 1], [1, 9, 6, 1], [9, 9, 6, 1]);
    box(x, "#c9a23a", [7, 7, 2, 2]);
  },
};

/** The obstacle as it stands: 16 typed pixels wide, taller for pillar and gate. */
export function standInBarrier(kind: keyof typeof SHUT): HTMLCanvasElement {
  return once(kind, () => chunky(16, 16, SHUT[kind]));
}

/** What is left of it once it has given way; null for nothing at all. */
export function standInCleared(kind: BarrierKind): HTMLCanvasElement | null {
  if (kind === "thorns") {
    return once("ash", () => chunky(16, 16, (x) => box(x, "rgba(40,32,28,.55)", [3, 11, 10, 3], [5, 9, 6, 6], [2, 13, 3, 1])));
  }
  if (kind === "boulder") {
    return once("gravel", () => chunky(16, 16, (x) => {
      box(x, "#4a4f52", [2, 11, 4, 3], [8, 12, 5, 2], [6, 8, 2, 2], [12, 8, 2, 2]);
      box(x, "#8a9296", [2, 11, 3, 1], [8, 12, 4, 1], [6, 8, 1, 1], [12, 8, 1, 1]);
    }));
  }
  if (kind === "ford") {
    return once("ice", () => painted(32, 32, (x) => {
      box(x, "#bfe3f0", [0, 0, 32, 32]);
      box(x, "#dff3fa", [2, 3, 18, 2], [10, 14, 20, 2], [4, 24, 14, 2]);
      box(x, "#93c4d8", [6, 9, 1, 9], [7, 17, 6, 1], [24, 5, 1, 7], [18, 22, 9, 1], [26, 23, 1, 6]);
    }));
  }
  return null;
}
