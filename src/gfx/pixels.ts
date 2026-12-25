/**
 * Pictures typed as text, for the stand-ins, and how big an icon is.
 *
 * Every icon in the interface is measured in units of a twelfth of an item
 * icon, whatever it is made of: a typed one is magnified by a whole number, a
 * pack's 32 px one is not magnified at all. `iconW` and `iconH` hide which.
 */

export const PAL: Readonly<Record<string, string>> = {
  k: "#2b2017", e: "#1c1410",
  s: "#eab984", h: "#6e4a2a", H: "#4a3320",
  r: "#a8432f", R: "#7d2f20",
  p: "#46604a", P: "#33483a",
  m: "#cfd8da", M: "#8a989e",
  w: "#efe9d6", W: "#bdb59c",
  g: "#6f9c3f", G: "#4c702a",
  c: "#e3b341", C: "#9a7424",
  b: "#5b3b22", t: "#7a4a28",
  y: "#d8b75a",
  u: "#8a6cff", U: "#5a3fd0", x: "#4a4a52",
};

/** An item icon is this many units across. */
export const ICON_UNITS = 12;
/** Screen pixels per typed pixel. */
const TYPED_SCALE = 2;

const units = new WeakMap<HTMLCanvasElement, number>();

/** Say how many of its own pixels one unit of this picture takes. */
export function sized(c: HTMLCanvasElement, pxPerUnit: number): HTMLCanvasElement {
  units.set(c, pxPerUnit);
  return c;
}

export function iconW(spr: HTMLCanvasElement, zoom: number): number {
  return (spr.width * zoom) / (units.get(spr) ?? 1);
}

export function iconH(spr: HTMLCanvasElement, zoom: number): number {
  return (spr.height * zoom) / (units.get(spr) ?? 1);
}

/** A canvas of this size, drawn on once. */
export function painted(
  w: number, h: number, draw: (x: CanvasRenderingContext2D) => void,
): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d")!;
  x.imageSmoothingEnabled = false;
  draw(x);
  return c;
}

/** Draw small, show big: `draw` works in typed pixels. */
export function chunky(
  w: number, h: number, draw: (x: CanvasRenderingContext2D) => void, scale = TYPED_SCALE,
): HTMLCanvasElement {
  const small = painted(w, h, draw);
  return sized(painted(w * scale, h * scale, (x) => x.drawImage(small, 0, 0, w * scale, h * scale)), scale);
}

/** One letter, one pixel; `.` is nothing. `over` renames colours. */
export function bake(
  map: readonly string[], over?: Readonly<Record<string, string>>, scale = TYPED_SCALE,
): HTMLCanvasElement {
  return chunky(map[0].length, map.length, (x) => {
    map.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const ch = row[i];
        if (ch === "." || ch === " ") continue;
        x.fillStyle = over?.[ch] ?? PAL[ch] ?? ch;
        x.fillRect(i, j, 1, 1);
      }
    });
  }, scale);
}
