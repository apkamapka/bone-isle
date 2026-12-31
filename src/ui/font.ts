/**
 * The letters of the interface: Jersey 10, and Tiny5 for the smallest writing.
 *
 * Both are drawn on a grid of dots. A size is therefore rounded until a dot is a
 * whole number of screen pixels, or half a pixel more: anything between those
 * smears. Arrows and signs the two do not have come from the font after them.
 */
const REST = "'Courier New',monospace";
/** The size at which a dot is one pixel, and how many dots high a capital is. */
const BIG = { name: "'Jersey 10'", px: 1400 / 75, tall: 10 };
const SMALL = { name: "Tiny5", px: 8, tall: 5 };
/** How much of the size asked for a capital is high. */
const CAPITAL = 0.72;

export interface Letters {
  /** For `ctx.font`. */
  font: string;
  /** Screen pixels to one dot. */
  dot: number;
  /** Height of a capital, in screen pixels. */
  tall: number;
}

const known = new Map<number, Letters>();

const WORLD_FONT = `${BIG.px.toFixed(3)}px ${BIG.name},${REST}`;
const RIM = [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]] as const;

/** The letters for writing this big. */
export function letters(size: number): Letters {
  // On a phone's dense screen five pixels are a speck.
  const least = (globalThis.devicePixelRatio ?? 1) >= 1.5 ? 2 : 1;
  const steps = Math.max(least, Math.round((size * CAPITAL) / 5));
  let l = known.get(steps);
  if (!l) {
    const face = steps === 1 ? SMALL : BIG;
    const dot = (steps * 5) / face.tall;
    l = { font: `${+(face.px * dot).toFixed(3)}px ${face.name},${REST}`, dot, tall: steps * 5 };
    known.set(steps, l);
  }
  return l;
}

/** Writing in the world itself, a dot to a pixel of the map: with a dark rim, so it can
 *  be read on any ground. `y` is the line it stands on. */
export function worldText(
  ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, align: "left" | "center" | "right" = "center",
): void {
  ctx.font = WORLD_FONT;
  const wide = align === "left" ? 0 : ctx.measureText(text).width;
  const left = Math.round(align === "center" ? x - wide / 2 : x - wide);
  const base = Math.round(y);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#000";
  for (const [dx, dy] of RIM) ctx.fillText(text, left + dx, base + dy);
  ctx.fillStyle = color;
  ctx.fillText(text, left, base);
}

/** Fetch both. What is written before they are here is written in the font after them. */
export async function loadFonts(): Promise<void> {
  if (typeof FontFace === "undefined") return;
  await Promise.all([["Jersey 10", "jersey-10"], ["Tiny5", "tiny5"]].map(async ([name, file]) => {
    const face = new FontFace(name, `url(./fonts/${file}.woff2)`);
    document.fonts.add(face);
    await face.load().catch(() => { console.warn(`the font ${name} did not load`); });
  }));
}
