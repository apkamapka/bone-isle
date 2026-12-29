/** Tiny shared helpers used across the game. */

/** A number in [a, b). */
export const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
/** A whole number from a to b, both included. */
export const rndi = (a: number, b: number): number => Math.floor(rnd(a, b + 1));

export const clamp = (v: number, a: number, b: number): number =>
  v < a ? a : v > b ? b : v;

export const dist = (ax: number, ay: number, bx: number, by: number): number =>
  Math.hypot(ax - bx, ay - by);

/** 72 seconds as 1:12. */
export function clockText(s: number): string {
  const v = Math.max(0, Math.ceil(s));
  const h = Math.floor(v / 3600);
  const m = Math.floor(v / 60) % 60;
  return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(v % 60).padStart(2, "0")}`;
}
