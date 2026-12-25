/** Things that show for a moment and are gone: words drifting up, sparks where
 *  a blow told. Each belongs to a map, so none of them follows the player. */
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
}

const floats: FloatText[] = [];
const sparks: Spark[] = [];
const SPARK_S = 0.3;
const SPARK_FPS = 15;

export function addFloat(world: World, x: number, y: number, text: string, color: string): void {
  floats.push({ world, x: x + rnd(-6, 6), y, text, color, t: 1.1 });
}

export function addSpark(world: World, x: number, y: number): void {
  sparks.push({ world, x: x + rnd(-4, 4), y: y - 10 + rnd(-5, 5), t: 0 });
}

export function updateFx(dt: number): void {
  for (let i = floats.length - 1; i >= 0; i--) {
    floats[i].t -= dt;
    floats[i].y -= 28 * dt;
    if (floats[i].t <= 0) floats.splice(i, 1);
  }
  const life = (pieceInfo("fx-hit")?.frames ?? SPARK_S * SPARK_FPS) / SPARK_FPS;
  for (let i = sparks.length - 1; i >= 0; i--) {
    sparks[i].t += dt;
    if (sparks[i].t >= life) sparks.splice(i, 1);
  }
}

/** Pack 2 brings `fx-hit`; until then a small burst of light. */
export function drawSparks(ctx: CanvasRenderingContext2D, world: World, camX: number, camY: number): void {
  for (const s of sparks) {
    if (s.world !== world) continue;
    const x = Math.round(s.x - camX);
    const y = Math.round(s.y - camY);
    const f = piece("fx-hit", Math.floor(s.t * SPARK_FPS));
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
  ctx.font = "bold 14px monospace";
  ctx.textAlign = "center";
  for (const f of floats) {
    if (f.world !== world) continue;
    const x = Math.floor(f.x - camX);
    const y = Math.floor(f.y - camY);
    ctx.globalAlpha = Math.min(1, f.t * 2);
    ctx.fillStyle = "#000";
    ctx.fillText(f.text, x + 2, y + 2);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, x, y);
  }
  ctx.globalAlpha = 1;
}
