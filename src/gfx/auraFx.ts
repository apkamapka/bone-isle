/**
 * What the utility runes look like on a character: a flare as one goes off, and
 * an aura for as long as protection or fury lasts.
 *
 * The pictures are `fx-aura-guard` and so on (64x64, a loop); rings in each one's
 * colour while they load.
 */
import type { Buffs } from "../systems/buffs.ts";
import type { AuraName } from "../systems/fxEvents.ts";
import type { World } from "../world/types.ts";
import { piece, pieceInfo } from "./sheets.ts";

const FPS = 10;
/** The auras that stay on for a while, and stand on the ground around the feet. The
 *  rest pass once, higher up. */
const LASTING: ReadonlySet<AuraName> = new Set(["guard", "fury"]);
/** How long a flare without a picture lasts. */
const BARE_FLARE_S = 0.8;
/** An aura fades over its last seconds, so its end is no surprise. */
const FADE_S = 1.5;

const COLOR: Readonly<Record<AuraName, string>> = {
  guard: "#dfe6f2", fury: "#e01e5a", mend: "#3ee07a", speed: "#ffd23a", slow: "#3a8fe0", recall: "#c9a6ff",
};

interface Flare {
  world: World;
  x: number;
  y: number;
  name: AuraName;
  t: number;
  scale: number;
}

const flares: Flare[] = [];

/** One pass of an aura, centred on a spot. */
export function addFlare(world: World, x: number, y: number, name: AuraName, scale = 1): void {
  flares.push({ world, x, y, name, t: 0, scale });
}

function flareLife(name: AuraName): number {
  const at = pieceInfo(`fx-aura-${name}`);
  return at ? (at.frames ?? 1) / FPS : BARE_FLARE_S;
}

export function tickAuraFx(dt: number): void {
  for (let i = flares.length - 1; i >= 0; i--) {
    flares[i].t += dt;
    if (flares[i].t > flareLife(flares[i].name)) flares.splice(i, 1);
  }
}

function blit(ctx: CanvasRenderingContext2D, name: AuraName, frame: number, cx: number, cy: number, alpha: number): boolean {
  const f = piece(`fx-aura-${name}`, frame);
  if (!f) return false;
  ctx.globalAlpha = alpha;
  ctx.drawImage(f, Math.round(cx - f.width / 2), Math.round(cy - f.height / 2));
  ctx.globalAlpha = 1;
  return true;
}

function ring(ctx: CanvasRenderingContext2D, name: AuraName, cx: number, cy: number, r: number, alpha: number): void {
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = COLOR[name];
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, r, r * 1.25, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** The auras that are on, and how strongly. */
export function activeAuras(b: Buffs): { name: AuraName; alpha: number }[] {
  const out: { name: AuraName; alpha: number }[] = [];
  if (b.aegis > 0) out.push({ name: "guard", alpha: Math.min(1, b.aegis / FADE_S) });
  if (b.fury > 0) out.push({ name: "fury", alpha: Math.min(1, b.fury / FADE_S) });
  return out;
}

export function drawAuras(ctx: CanvasRenderingContext2D, b: Buffs, cx: number, cy: number, now: number): void {
  for (const a of activeAuras(b)) {
    const frames = pieceInfo(`fx-aura-${a.name}`)?.frames ?? 1;
    if (!blit(ctx, a.name, Math.floor(now * FPS) % frames, cx, cy, a.alpha)) {
      ring(ctx, a.name, cx, cy, 19 + Math.sin(now * 5) * 1.5, a.alpha * 0.6);
    }
  }
}

export function drawFlares(ctx: CanvasRenderingContext2D, world: World, camX: number, camY: number): void {
  for (const f of flares) {
    if (f.world !== world) continue;
    // Its aura is on already, and that is picture enough.
    if (LASTING.has(f.name) && pieceInfo(`fx-aura-${f.name}`)) continue;
    const p = f.t / flareLife(f.name);
    const x = f.x - camX;
    const y = f.y - camY;
    if (!blit(ctx, f.name, Math.floor(f.t * FPS), x, y, Math.min(1, (1 - p) * 4))) {
      ring(ctx, f.name, x, y, (8 + p * 22) * f.scale, (1 - p) * 0.9);
    }
  }
}

/** The golden ring under an elite: `fx-elite`, a loop; drawn by code while it loads. */
export function drawEliteAura(ctx: CanvasRenderingContext2D, sx: number, sy: number, t: number): void {
  const art = pieceInfo("fx-elite");
  if (art) {
    const f = piece("fx-elite", Math.floor(t * FPS) % (art.frames ?? 1))!;
    ctx.drawImage(f, Math.round(sx - f.width / 2), Math.round(sy - f.height + 16));
    return;
  }
  const pulse = 0.5 + 0.5 * Math.sin(t * 3);
  ctx.globalAlpha = 0.3 + 0.35 * pulse;
  ctx.strokeStyle = "#ffd23a";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(sx, sy + 12, 15 + pulse * 2, 6 + pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#ffe98a";
  for (let i = 0; i < 3; i++) {
    const ph = (t * 0.6 + i / 3) % 1;
    ctx.globalAlpha = 0.8 * (1 - ph);
    ctx.fillRect(Math.round(sx + Math.sin(i * 2.1 + t * 1.7) * 10) - 1, Math.round(sy + 8 - ph * 26) - 1, 2, 2);
  }
  ctx.globalAlpha = 1;
}
