/** Things that show for a moment and are gone: words drifting up, sparks where
 *  a blow told. Each belongs to a map, so none of them follows the player. */
import { worldText } from "./ui/font.ts";
import { rnd } from "./util.ts";
import type { World } from "./world/types.ts";
import { piece, pieceInfo } from "./gfx/sheets.ts";

interface FloatText {
  world: World;
  x: number;
  y: number;
  text: string;
  color: string;
  t: number;
}

interface Spark {
  world: World;
  x: number;
  y: number;
  t: number;
  art: string;
}

const floats: FloatText[] = [];
const sparks: Spark[] = [];
const SPARK_S = 0.3;
const SPARK_FPS = 15;

export function addFloat(world: World, x: number, y: number, text: string, color: string): void {
  floats.push({ world, x: x + rnd(-6, 6), y, text, color, t: 1.1 });
}

/** `x`, `y`: the middle of the tile of whoever was hit. */
export function addSpark(world: World, x: number, y: number, art?: string): void {
  sparks.push(art
    ? { world, x, y: y - 16, t: 0, art: `fx-${art}` }
    : { world, x: x + rnd(-4, 4), y: y - 10 + rnd(-5, 5), t: 0, art: "fx-hit" });
}

export function updateFx(dt: number): void {
  for (let i = floats.length - 1; i >= 0; i--) {
    floats[i].t -= dt;
    floats[i].y -= 28 * dt;
    if (floats[i].t <= 0) floats.splice(i, 1);
  }
  for (let i = sparks.length - 1; i >= 0; i--) {
    sparks[i].t += dt;
    const life = (pieceInfo(sparks[i].art)?.frames ?? SPARK_S * SPARK_FPS) / SPARK_FPS;
    if (sparks[i].t >= life) sparks.splice(i, 1);
  }
}

/** The flash of a hit; a small burst of light while its picture loads. */
export function drawSparks(ctx: CanvasRenderingContext2D, world: World, camX: number, camY: number): void {
  for (const s of sparks) {
    if (s.world !== world) continue;
    const x = Math.round(s.x - camX);
    const y = Math.round(s.y - camY);
    const f = piece(s.art, Math.floor(s.t * SPARK_FPS));
    if (f) {
      ctx.drawImage(f, x - f.width / 2, y - f.height / 2);
      continue;
    }
    const p = s.t / SPARK_S;
    ctx.globalAlpha = 1 - p;
    ctx.fillStyle = "#fff2c8";
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3;
      const r = 3 + p * (i % 2 ? 13 : 8);
      ctx.fillRect(Math.round(x + Math.cos(a) * r) - 1, Math.round(y + Math.sin(a) * r) - 1, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
}

export function drawFloats(ctx: CanvasRenderingContext2D, world: World, camX: number, camY: number): void {
  for (const f of floats) {
    if (f.world !== world) continue;
    ctx.globalAlpha = Math.min(1, f.t * 2);
    worldText(ctx, f.text, f.x - camX, f.y - camY, f.color);
  }
  ctx.globalAlpha = 1;
}
