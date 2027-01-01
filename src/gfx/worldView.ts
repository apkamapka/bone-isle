/**
 * The world on screen: the ground, everything standing on it sorted by depth,
 * and what flies above. The windows and buttons over it are main.ts's.
 */
import { TILE } from "../config.ts";
import { LOOKS, type LookKey } from "../content/looks.ts";
import { HOME, MAPS, type WorldKey } from "../content/maps.ts";
import { MONSTER_DEFS } from "../content/monsters.ts";
import { NPC_DEFS } from "../content/npcs.ts";
import { homeWorld, type Game } from "../game.ts";
import { drawFloats, drawSparks } from "../fx.ts";
import { treasureOpened } from "../intents/treasure.ts";
import { mobLabel } from "../entities/monsters.ts";
import type { ItemKind } from "../items.ts";
import { STRUCTS, canMoveTo, canPlaceAt, footprint, structCenter, tierOf, type StructKey } from "../systems/building.ts";
import { characterName } from "../systems/character.ts";
import { bubbleFor } from "../systems/chat.ts";
import { companion, companionLook, companionMaxHp, diamondWorks } from "../systems/companion.ts";
import { BURST_TILES, CRYSTAL_SPECS } from "../systems/crystals.ts";
import { ELEMENT_COLOR } from "../systems/elements.ts";
import { telegraphTiles } from "../systems/monsterSpells.ts";
import { DIRS, dirToward } from "../systems/anims.ts";
import { PLAYER_ID } from "../systems/fxEvents.ts";
import { playerDyes, playerLook } from "../systems/outfit.ts";
import { skull, skullIcon } from "../systems/pvp.ts";
import { fogSight, leadsTo, placeOf, shipAboard } from "../systems/sea.ts";
import { sinceLightning, skyOver } from "../systems/sky.ts";
import { isAttuned } from "../systems/tower.ts";
import { gatherPoint, targetPoint } from "../tick/targets.ts";
import { worldText } from "../ui/font.ts";
import { drawControlIcon, ICON_SRC } from "../ui/icons.ts";
import { clamp, dist } from "../util.ts";
import { groundBlocked, lineOfSight } from "../world/collision.ts";
import { toTile } from "../world/grid.ts";
import { PLAYER_BODY, type Altar, type Corpse, type Pet, type Portal, type Structure, type Vec, type World } from "../world/types.ts";
import { drawFlatBarriers, drawBarriers } from "./barrierView.ts";
import { drawActor, drawBody, headRoom, poseOf, sweepPoses, wantLooks } from "./actors.ts";
import { drawAuras, drawEliteAura, drawFlares } from "./auraFx.ts";
import { drawGround, drawMapSprite, drawStood, hidesSomeone, inSight, pictureOf, type MapPicture } from "./ground.ts";
import { buildingSprite, dashed, hasBuilding, itemSprite } from "./icons.ts";
import { drawDrift, drawGangway, drawMoored, drawPassage, shipGlows } from "./seaView.ts";
import { drawLifeBar, drawNameTag, drawNpcTag, drawWayTag, lifePercent, lifeTrail, sweepLifeTrails, NAME_GAP } from "./lifeBar.ts";
import { piece, pieceInfo } from "./sheets.ts";
import { drawDark, drawWeather, isDark, type Glow } from "./skyView.ts";
import { drawSpellBolts, flame, spellBlastDrawables, spellGlows } from "./spellFx.ts";
import { standInProp, standInTree, type PropName } from "./standIns/props.ts";

/** What the player's own hands add to the picture. */
export interface Marks {
  /** The building being placed, or carried from where it stands, and where the
   *  cursor or the last tap puts it. */
  placing: { key: StructKey; moving?: Structure | null; tx: number; ty: number } | null;
  /** The chest whose window is open. */
  open?: Structure | null;
  /** An aimed crystal waiting for its square. */
  aiming: { kind: ItemKind; x: number; y: number } | null;
  /** Where a click told the player to walk, fading out. */
  walk: { x: number; y: number; t: number } | null;
}

export interface View {
  ctx: CanvasRenderingContext2D;
  cam: Vec;
  w: number;
  h: number;
  /** Seconds, for everything that moves by itself. */
  now: number;
}

/** What the player is called over their head. */
const PLAYER_NAME = (): string => characterName() ?? "Player";
/** Things further than this off screen are not drawn. */
const CULL = 128;
/** What stands before the player lets them show through, this much of it left,
 *  and takes so many seconds to clear. */
const SHEER = 0.42;
const CLEAR_S = 0.18;
/** Frames a second of a missile with a picture. */
const SHOT_FPS = 15;
/** An altar's crystal floats this far above its tile. */
const ALTAR_H = 44;
/** How far the player sees around them in the dark, in px, and how much further
 *  with a white diamond in their companion. It also shows chests nobody has
 *  opened yet, this far off. */
const OWN_LIGHT = 5.5 * TILE;
const WHITE_LIGHT = 4 * TILE;
const SECRET_TILES = 14;
const LAMP_TINT = "#ffb45a";
/** A pack says how big a lamp's own glow is; what it lights around it reaches
 *  this much further. */
const LAMP_SPREAD = 60;

/** Have everyone who lives on this map ready to be drawn. */
export function prepareWorld(w: World): void {
  const looks = new Set<LookKey>([playerLook()]);
  for (const p of w.mobPosts) looks.add(MONSTER_DEFS[p.kind].look);
  for (const n of w.npcs) looks.add(NPC_DEFS[n.key].look);
  const c = companion();
  if (c.kind) looks.add(companionLook(c.kind, c.color));
  wantLooks(looks);
}

let prepared: World | null = null;

/** How much of a thing shows, while it is clearing or closing again. */
const sheer = new WeakMap<object, { a: number; at: number }>();
function clearing(thing: object, hides: boolean, now: number): number {
  const was = sheer.get(thing);
  if (!was && !hides) return 1;
  const step = ((now - (was?.at ?? now)) / CLEAR_S) * (1 - SHEER);
  const a = hides ? Math.max(SHEER, (was?.a ?? 1) - Math.max(0, step)) : Math.min(1, was!.a + Math.max(0, step));
  if (a >= 1 && !hides) sheer.delete(thing);
  else sheer.set(thing, { a, at: now });
  return a;
}

export function drawWorld(v: View, g: Game, marks: Marks): void {
  const { ctx, cam, now } = v;
  const world = g.current;
  const P = g.player;
  if (prepared !== world) {
    prepared = world;
    prepareWorld(world);
  }
  ctx.imageSmoothingEnabled = false;
  const place = placeOf(world.key);
  const sky = skyOver(place);
  const underWay = world.key === HOME && !!shipAboard().voyage;
  drawGround(ctx, world, cam.x, cam.y, v.w, v.h, now, sky.cave ? 0 : 1 - sky.light, underWay, (p) => {
    // A deck drawn as a whole covers the sea by itself; one of tiles is kept clear.
    if (underWay) drawPassage(v, world, sky.weather === "storm", !p.flat.length);
  });
  const pic = pictureOf(world);
  drawFlatBarriers(v, world);
  drawWarnings(v, world);
  if (marks.placing) drawPlacing(v, g, marks.placing);
  for (const pt of world.portals) drawPortal(v, pic, pt, leadsTo(pt, world.key) === null);

  // Everything that can stand in front of something else, by where it stands.
  const list: { y: number; fn: () => void }[] = [];
  const inView = (x: number, y: number): boolean =>
    x >= cam.x - CULL && x <= cam.x + v.w + CULL && y >= cam.y - CULL && y <= cam.y + v.h + CULL * 2;
  const stand = (x: number, y: number, fn: () => void): void => {
    if (inView(x, y)) list.push({ y, fn });
  };
  // Names, life bars and speech: never dimmed by the night, never hidden.
  const above: (() => void)[] = [];

  if (!P.dead) for (const pt of world.portals) above.push(() => wayTag(v, world.key, pt, P));

  // Nothing hides the player, nor whom they are fighting.
  const watched: Vec[] = P.dead ? [] : [P];
  const foe = P.target?.kind === "mob" ? targetPoint(g) : null;
  if (foe) watched.push(foe);
  const before = (thing: object, look: MapPicture["sprites"][string] | undefined, x: number, y: number): number =>
    clearing(thing, !!look?.cover && watched.some((p) => y > p.y + TILE / 2 && hidesSomeone(look, x, y, p.x, p.y)), now);
  for (const t of pic?.standing ?? []) {
    if (!inSight(t, cam.x, cam.y, v.w, v.h)) continue;
    list.push({ y: t.y, fn: () => {
      ctx.globalAlpha = before(t, t.sprite, t.x, t.y);
      drawStood(ctx, pic!, t, cam.x, cam.y, now);
      ctx.globalAlpha = 1;
    } });
  }
  for (const t of world.trees) {
    const x = t.tx * TILE + TILE / 2;
    const y = (t.ty + 1) * TILE;
    stand(x, y, () => {
      const shake = t.hurtT > 0 ? Math.round(Math.sin(t.hurtT * 40) * 3) : 0;
      ctx.globalAlpha = before(t, t.stump ? undefined : pic?.sprites[t.look ?? ""], x, y);
      if (!own(v, pic, t.look, t.stump, x + shake, y)) {
        shadow(v, x, y, t.stump ? 12 : 16);
        put(v, t.stump ? standInProp("stump") : standInTree(t.tx, t.ty), x + shake, y);
      }
      ctx.globalAlpha = 1;
      if (!t.stump && t.hp < t.maxhp) workBar(v, x, t.ty * TILE - 8, t.hp / t.maxhp);
    });
  }
  for (const r of world.rocks) {
    const x = r.tx * TILE + TILE / 2;
    const y = (r.ty + 1) * TILE;
    stand(x, y, () => {
      const shake = r.hurtT > 0 ? Math.round(Math.sin(r.hurtT * 40) * 3) : 0;
      if (!own(v, pic, r.look, r.depleted, x + shake, y)) {
        shadow(v, x, y - 6, 14);
        put(v, standInProp(r.depleted ? "rubble" : "rock"), x + shake, y - 5);
      }
      if (!r.depleted && r.hp < r.maxhp) workBar(v, x, r.ty * TILE - 4, r.hp / r.maxhp);
    });
  }
  for (const b of world.burns) {
    const x = b.tx * TILE + TILE / 2;
    const y = (b.ty + 1) * TILE;
    stand(x, y - 1, () => {
      if (own(v, pic, b.look, false, x, y)) return;
      if (b.el === "fire") put(v, standInProp("campfire"), x, y - 2);
      flame(ctx, b.el, 0, x - cam.x, y - TILE / 2 - cam.y, now + b.phase * 4);
    });
  }
  for (const a of world.altars) {
    const x = a.tx * TILE + TILE / 2;
    const y = (a.ty + 1) * TILE;
    stand(x, y, () => { if (!own(v, pic, a.look, isAttuned(a.el), x, y)) altar(v, a, x, y); });
  }
  drawBarriers(v, world, stand, (look, off, x, y) => own(v, pic, look, off, x, y));
  for (const s of world.structures) drawStructure(v, g, pic, s, stand, marks);
  drawMoored(v, world, stand);
  drawDrift(v, world, stand);
  for (const s of spellBlastDrawables(world)) stand(s.x, s.y, () => s.fn(ctx, cam.x, cam.y));
  drawBodies(v, g, stand);
  drawLoot(v, world, stand);

  for (const n of world.npcs) {
    stand(n.x, n.y + TILE / 2, () => {
      const look = NPC_DEFS[n.key].look;
      const x = n.x - cam.x;
      const y = n.y - cam.y;
      drawActor(ctx, look, poseOf(n.id, look, n.x, n.y, now), n.dir, x, y);
      above.push(() => {
        drawNpcTag(ctx, x, y - headRoom(look), n.name);
        bubble(v, n.id, n.x, n.y - headRoom(look) - 30);
      });
    });
  }
  for (const m of world.monsters) {
    stand(m.x, m.y + TILE / 2, () => {
      const look = MONSTER_DEFS[m.kind].look;
      const x = m.x - cam.x;
      const y = m.y - cam.y;
      if (m.elite) drawEliteAura(ctx, x, y, now);
      ctx.globalAlpha = m.hurtT > 0 && Math.sin(m.hurtT * 60) > 0 ? 0.5 : 1;
      drawActor(ctx, look, poseOf(m.id, look, m.x, m.y, now), m.dir, x, y);
      ctx.globalAlpha = 1;
      const top = m.y - headRoom(look) - 9;
      above.push(() => {
        nameplate(v, m.id, mobLabel(m), m.x, top, m.hp, m.maxhp);
        if (P.target?.kind === "mob" && P.target.id === m.id) targetBox(v, m.x, m.y);
        bubble(v, m.id, m.x, top - 17);
      });
    });
  }
  for (const p of world.pets) {
    stand(p.x, p.y + TILE / 2 + 0.2, () => {
      drawPet(v, p);
      if (p.fallenS === undefined) above.push(() => petBar(v, g, p));
    });
  }
  stand(P.x, P.y + TILE / 2 + 0.5, () => {
    const x = P.x - cam.x;
    const y = P.y - cam.y;
    const look = playerLook();
    if (P.dead) {
      drawBody(ctx, look, DEAD_S - P.deadT, x, y, playerDyes());
      return;
    }
    drawActor(ctx, look, poseOf(PLAYER_ID, look, P.x, P.y, now), P.dir, x, y, playerDyes());
    drawAuras(ctx, P.buffs, x, y - 6, now);
    const top = P.y - headRoom(look) - 9;
    above.push(() => {
      nameplate(v, PLAYER_ID, PLAYER_NAME(), P.x, top, P.hp, P.maxhp);
      const mark = skullIcon(skull());
      if (mark) drawControlIcon(ctx, mark, Math.round(x + 12), Math.round(top + 8 - cam.y), ICON_SRC, false);
      bubble(v, PLAYER_ID, P.x, top - 17);
    });
  });

  list.sort((a, b) => a.y - b.y);
  for (const d of list) d.fn();
  for (const t of pic?.over ?? []) if (inSight(t, cam.x, cam.y, v.w, v.h)) drawStood(ctx, pic!, t, cam.x, cam.y, now);
  sweepLifeTrails(now);
  sweepPoses(now);

  if (isDark(sky)) {
    drawDark(ctx, sky, cam, v.w, v.h, glows(v, g, pic), !!pic && (pic.dark || typeof pic.night !== "string"));
  }
  drawWeather(ctx, sky, cam, v.w, v.h, now, P, fogSight(), sinceLightning(place));
  if (diamondWorks("white")) drawSecrets(v, g);
  for (const fn of above) fn();

  drawShots(v, world);
  drawSpellBolts(ctx, world, cam.x, cam.y);
  drawFlares(ctx, world, cam.x, cam.y);
  drawSparks(ctx, world, cam.x, cam.y);
  if (marks.aiming) drawAim(v, g, marks.aiming);
  drawTargetMarks(v, g);
  if (marks.walk && pieceInfo("ui-click")) {
    const frame = Math.floor((0.5 - marks.walk.t) * 12);
    if (frame < 5) mark(v, "ui-click", marks.walk.x - cam.x - 16, marks.walk.y - cam.y - 16, frame);
  } else if (marks.walk) {
    const a = marks.walk.t / 0.5;
    ctx.strokeStyle = `rgba(255,255,255,${a})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(marks.walk.x - cam.x, marks.walk.y - cam.y, (1 - a) * 12 + 4, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawFloats(ctx, world, cam.x, cam.y);
  if (g.tpFlash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${g.tpFlash})`;
    ctx.fillRect(0, 0, v.w, v.h);
  }
}

/** Everything around here that gives light. */
function glows(v: View, g: Game, pic: MapPicture | null): Glow[] {
  const { cam, now } = v;
  const w = g.current;
  const out: Glow[] = [
    { x: g.player.x, y: g.player.y, r: OWN_LIGHT + (diamondWorks("white") ? WHITE_LIGHT : 0) }, ...shipGlows(w),
  ];
  const flicker = (seed: number): number => 1 + 0.05 * Math.sin(now * 9 + seed * 7) + 0.03 * Math.sin(now * 23 + seed);
  /** The lamps of a thing on the map's own drawing; false when it has none. */
  const lamps = (look: string | undefined, off: boolean, x: number, y: number): boolean => {
    const of = pic?.sprites[off && `${look}-off` in pic.sprites ? `${look}-off` : look ?? ""]?.lamps;
    for (const [lx, ly, r, tint = LAMP_TINT] of of ?? []) out.push({ x: x + lx, y: y + ly, r: (r + LAMP_SPREAD) * flicker(x + lx), tint });
    return !!of;
  };
  for (const { x, y, r, tint = LAMP_TINT } of pic?.lights ?? []) {
    const far = r + 2 * LAMP_SPREAD;
    if (x < cam.x - far || x > cam.x + v.w + far || y < cam.y - far || y > cam.y + v.h + far) continue;
    out.push({ x, y, r: (r + LAMP_SPREAD) * flicker(x), tint });
  }
  const middle = (t: number): number => t * TILE + TILE / 2;
  for (const t of w.trees) lamps(t.look, t.stump, middle(t.tx), (t.ty + 1) * TILE);
  for (const r of w.rocks) lamps(r.look, r.depleted, middle(r.tx), (r.ty + 1) * TILE);
  for (const b of w.burns) {
    if (!lamps(b.look, false, middle(b.tx), (b.ty + 1) * TILE)) {
      out.push({ x: middle(b.tx), y: middle(b.ty), r: 3.5 * TILE * flicker(b.tx), tint: ELEMENT_COLOR[b.el] });
    }
  }
  for (const a of w.altars) {
    const awake = isAttuned(a.el);
    if (!lamps(a.look, awake, middle(a.tx), (a.ty + 1) * TILE) && awake) {
      out.push({ x: middle(a.tx), y: (a.ty + 1) * TILE - ALTAR_H, r: 3 * TILE, tint: ELEMENT_COLOR[a.el] });
    }
  }
  for (const s of w.structures) {
    const c = structCenter(s);
    if (s.loose && treasureOpened(g, s)) continue;
    if (!lamps(s.look, s.key === "treasure" && treasureOpened(g, s), c.x, c.baseY) && s.key in FIRES) {
      out.push({ x: c.x, y: c.baseY - 14, r: 3 * TILE * flicker(s.tx), tint: FIRES[s.key] });
    }
  }
  for (const p of w.portals) {
    if (p.look === "pad") out.push({ x: p.x, y: p.y, r: 2 * TILE, tint: leadsTo(p, w.key) ? "#966ee6" : "#d6423a" });
  }
  out.push(...spellGlows(w));
  return out;
}

/** Buildings with a light of their own, and its colour. */
const FIRES: Readonly<Record<string, string>> = { forge: "#ff8a32", tower: "#58d0c0" };

/** How long the player lies there before waking up in town (combat.ts). */
const DEAD_S = 3;

type Stand = (x: number, y: number, fn: () => void) => void;

/* ---------------------------------------------------------------- *
 *  Pieces
 * ---------------------------------------------------------------- */

/** A picture with its bottom middle at a point of the world. */
function put(v: View, spr: HTMLCanvasElement, x: number, y: number): void {
  v.ctx.drawImage(spr, Math.round(x - v.cam.x - spr.width / 2), Math.round(y - v.cam.y - spr.height));
}

/** The map's own drawing of a thing, when its author named one: `oak`, and
 *  `oak-off` once it is felled, spent or opened. "none" means the map already
 *  shows it. True when there is nothing left to draw. */
function own(v: View, pic: MapPicture | null, look: string | undefined, off: boolean, x: number, y: number): boolean {
  if (!look || !pic) return false;
  if (look === "none") return true;
  const draw = (name: string): boolean => drawMapSprite(v.ctx, pic, name, x, y, v.cam.x, v.cam.y, v.now);
  return (off && draw(`${look}-off`)) || draw(look);
}

function shadow(v: View, x: number, y: number, w: number): void {
  v.ctx.fillStyle = "rgba(0,0,0,.22)";
  v.ctx.beginPath();
  v.ctx.ellipse(x - v.cam.x, y - v.cam.y - 2, w, w * 0.4, 0, 0, Math.PI * 2);
  v.ctx.fill();
}

/** How much chopping or mining is left. */
function workBar(v: View, x: number, y: number, frac: number): void {
  const w = 28;
  const left = Math.round(x - v.cam.x - w / 2);
  const top = Math.round(y - v.cam.y);
  v.ctx.fillStyle = "#000";
  v.ctx.fillRect(left - 2, top - 2, w + 4, 8);
  v.ctx.fillStyle = "#5d1a14";
  v.ctx.fillRect(left, top, w, 4);
  v.ctx.fillStyle = "#e1483b";
  v.ctx.fillRect(left, top, Math.round(w * clamp(frac, 0, 1)), 4);
}

function nameplate(v: View, id: number, name: string, x: number, top: number, hp: number, maxhp: number): void {
  const pct = lifePercent(hp, maxhp);
  const sx = x - v.cam.x;
  const sy = top - v.cam.y;
  drawLifeBar(v.ctx, sx, sy, pct, lifeTrail(id, pct, v.now));
  drawNameTag(v.ctx, sx, sy - NAME_GAP, name, pct);
}

function bubble(v: View, id: number, x: number, y: number): void {
  const b = bubbleFor(id);
  if (!b) return;
  const { ctx } = v;
  const sx = Math.round(x - v.cam.x);
  const sy = Math.round(y - v.cam.y);
  ctx.globalAlpha = Math.min(1, b.t / 0.5);
  worldText(ctx, b.text, sx, sy, b.color);
  ctx.globalAlpha = 1;
}

/** One of the painted marks on a square; false when no pack has brought them. */
function mark(v: View, name: string, x: number, y: number, frame = 0): boolean {
  const at = pieceInfo(name);
  if (!at) return false;
  v.ctx.drawImage(piece(name, frame % (at.frames ?? 1))!, Math.round(x), Math.round(y));
  return true;
}

/** Brackets around the tile of whoever is being fought. */
function targetBox(v: View, x: number, y: number): void {
  const left = Math.round(x - v.cam.x - TILE / 2);
  const top = Math.round(y - v.cam.y - TILE / 2);
  if (mark(v, "ui-target", left, top, Math.floor(v.now * 6))) return;
  const brackets = (pad: number, t: number, color: string): void => {
    v.ctx.fillStyle = color;
    const l = left - pad;
    const tp = top - pad;
    const r = left + TILE + pad - t;
    const b = top + TILE + pad - t;
    const len = Math.round(TILE * 0.3) + pad;
    for (const [bx, by, w, h] of [
      [l, tp, len, t], [l, tp, t, len], [r - len + t, tp, len, t], [r, tp, t, len],
      [l, b, len, t], [l, b - len + t, t, len], [r - len + t, b, len, t], [r, b - len + t, t, len],
    ] as const) v.ctx.fillRect(bx, by, w, h);
  };
  brackets(1, 4, "#000");
  brackets(0, 2, "#e1483b");
}

function altar(v: View, a: Altar, x: number, y: number): void {
  const { ctx } = v;
  const awake = isAttuned(a.el);
  const sx = Math.round(x - v.cam.x);
  const sy = Math.round(y - v.cam.y);
  const c = ELEMENT_COLOR[a.el];
  shadow(v, x, y, 16);
  for (const [bx, by, w, h, col] of [
    [-14, -8, 28, 8, "#5c6266"], [-14, -8, 28, 2, "#868d91"], [-10, -22, 20, 14, "#70777b"],
    [-10, -22, 3, 14, "#8a9296"], [-12, -26, 24, 5, "#868d91"], [-12, -22, 24, 1, "#4a5053"],
  ] as const) {
    ctx.fillStyle = col;
    ctx.fillRect(sx + bx, sy + by, w, h);
  }
  const lift = Math.round(Math.sin(v.now * (awake ? 3 : 1.2)) * (awake ? 3 : 1));
  if (awake) {
    ctx.globalAlpha = 0.25 + 0.12 * Math.sin(v.now * 4);
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(sx, sy - ALTAR_H + 6 + lift, 13, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = awake ? 1 : 0.55;
  ctx.fillStyle = c;
  for (const [w, dy] of [[2, 0], [6, 2], [10, 4], [10, 6], [6, 8], [2, 10]] as const) {
    ctx.fillRect(sx - w / 2, sy - ALTAR_H + lift + dy, w, 2);
  }
  ctx.globalAlpha = 1;
}

/* ---------------------------------------------------------------- *
 *  Ways in and out
 * ---------------------------------------------------------------- */

const STAND_IN_WAY: Readonly<Record<string, PropName>> = {
  ladderDown: "ladder", ladderUp: "ladder", caveMouth: "caveMouth",
};

function drawPortal(v: View, pic: MapPicture | null, pt: Portal, shut: boolean): void {
  const { ctx, now } = v;
  const sx = pt.x - v.cam.x;
  const sy = pt.y - v.cam.y;
  if (own(v, pic, pt.look, shut, pt.x, pt.y + (pt.span * TILE) / 2)) return;
  if (pt.look === "pier") { drawGangway(v, pt); return; }
  const way = STAND_IN_WAY[pt.look];
  if (way === "caveMouth") {
    const glow = 0.5 + 0.5 * Math.sin(now * 3);
    ctx.strokeStyle = `rgba(230,178,90,${0.25 + 0.35 * glow})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(sx, sy + 4, 26 + glow * 6, 18 + glow * 4, 0, 0, Math.PI * 2);
    ctx.stroke();
    const m = standInProp(way);
    ctx.drawImage(m, Math.round(sx - m.width / 2), Math.round(sy - m.height + 12));
    return;
  }
  if (way) {
    const l = standInProp(way);
    ctx.drawImage(l, Math.round(sx - l.width / 2), Math.round(sy - l.height / 2));
    const down = pt.look === "ladderDown";
    const s = down ? 1 : -1;
    const ay = sy + s * (l.height / 2 + 6);
    ctx.fillStyle = down ? "#e6b25a" : "#a6e6c4";
    ctx.beginPath();
    ctx.moveTo(sx - 6, ay);
    ctx.lineTo(sx + 6, ay);
    ctx.lineTo(sx, ay + s * 6);
    ctx.closePath();
    ctx.fill();
    return;
  }
  // A swirl: violet and breathing when it is open, a slow red when it is shut.
  const halo = shut ? "214,66,58" : "150,110,230";
  for (let r = 16 * pt.span; r > 0; r -= 4 * pt.span) {
    const a = shut ? 0.12 + 0.06 * Math.sin(now * 1.5 + r) : 0.15 + 0.12 * Math.sin(now * 4 + r);
    ctx.fillStyle = `rgba(${halo},${a})`;
    ctx.beginPath();
    ctx.ellipse(sx, sy, r, r * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = shut ? "#e0574c" : "#c9a6ff";
  const w = 4 * pt.span;
  const h = 16 * pt.span;
  ctx.fillRect(Math.round(sx) - w / 2, Math.round(sy - h / 2 + (shut ? 0 : Math.sin(now * 5) * 4)), w, h);
}

/** How near a way has to be to say where it leads, in px, and over how many it fades. */
export const WAY_NEAR = 9 * TILE;
const WAY_FADE = 2 * TILE;

/** Down into the rock, up out of it, or neither. */
export function wayGoes({ label }: Portal, from: WorldKey, to: WorldKey): "down" | "up" | "in" {
  const deeper = Number(!!MAPS[to].underground) - Number(!!MAPS[from].underground);
  if (deeper) return deeper > 0 ? "down" : "up";
  return !MAPS[to].underground ? "in" : /\bback\b|\bup\b/.test(label) ? "up" : "down";
}

/** Every way says where it leads, so that nobody takes a manhole for a decoration. */
function wayTag(v: View, from: WorldKey, pt: Portal, p: Vec): void {
  const to = leadsTo(pt, from);
  const a = Math.min(1, (WAY_NEAR - dist(p.x, p.y, pt.x, pt.y)) / WAY_FADE);
  if (!to || a <= 0) return;
  // Clear of the name of whoever has just come out and stands right before it.
  const below = p.y - pt.y - (pt.span * TILE) / 2;
  const lift = Math.abs(p.x - pt.x) < 1.5 * TILE && below > -4 && below < TILE ? 14 : 0;
  v.ctx.globalAlpha = a;
  drawWayTag(v.ctx, pt.x - v.cam.x, pt.y - (pt.span * TILE) / 2 - lift - v.cam.y, MAPS[to].name, wayGoes(pt, from, to), Math.sin(v.now * 4) * 2);
  v.ctx.globalAlpha = 1;
}

/* ---------------------------------------------------------------- *
 *  The companion
 * ---------------------------------------------------------------- */

function drawPet(v: View, p: Pet): void {
  const { ctx, now } = v;
  const look = companionLook(p.kind, p.color);
  const x = p.x - v.cam.x;
  const y = p.y - v.cam.y;
  if (p.fallenS !== undefined) { drawBody(ctx, look, p.fallenS, x, y); return; }
  ctx.globalAlpha = p.hurtT > 0 && Math.sin(p.hurtT * 60) > 0 ? 0.5 : 1;
  drawActor(ctx, look, poseOf(p.id, look, p.x, p.y, now), p.dir, x, y);
  ctx.globalAlpha = 1;
}

/** Its life shows only while it has lost some. */
function petBar(v: View, g: Game, p: Pet): void {
  const max = companionMaxHp(g.player.level);
  const { hp } = companion();
  if (hp >= max) return;
  const pct = lifePercent(hp, max);
  drawLifeBar(v.ctx, p.x - v.cam.x, p.y - headRoom(companionLook(p.kind, p.color)) - 9 - v.cam.y, pct, lifeTrail(p.id, pct, v.now));
}

/** A white diamond finds chests nobody has opened: a glint over each. */
function drawSecrets(v: View, g: Game): void {
  const P = g.player;
  for (const s of g.current.structures) {
    if (s.key !== "treasure" || s.loose || treasureOpened(g, s)) continue;
    const c = structCenter(s);
    if (dist(P.x, P.y, c.x, c.y) > SECRET_TILES * TILE) continue;
    const p = (v.now * 0.6 + s.tx * 0.37) % 1;
    const r = Math.round(9 * Math.sin(p * Math.PI));
    const x = Math.round(c.x - v.cam.x);
    const y = Math.round(c.baseY - 30 - v.cam.y);
    v.ctx.fillStyle = "#ffffff";
    v.ctx.fillRect(x - r, y - 1, 2 * r, 2);
    v.ctx.fillRect(x - 1, y - r, 2, 2 * r);
  }
}

/* ---------------------------------------------------------------- *
 *  Buildings, bodies, loot
 * ---------------------------------------------------------------- */

function drawStructure(v: View, g: Game, pic: MapPicture | null, s: Structure, stand: Stand, marks: Marks): void {
  const c = structCenter(s);
  stand(c.x, c.baseY, () => {
    const open = s.key === "treasure" ? treasureOpened(g, s) : marks.open === s;
    if (open && s.loose) return;
    if (own(v, pic, s.look, open, c.x, c.baseY)) return;
    // Being carried away: it is still there, but only just.
    if (marks.placing?.moving === s) v.ctx.globalAlpha = 0.35;
    const shake = s.hurtT ? Math.round(Math.sin(s.hurtT * 40) * 3) : 0;
    const tier = s.key === "treasure" ? (open ? 2 : 1) : tierOf(s);
    // A pack's picture has its shadow in it, and shows itself what is open.
    if (!hasBuilding(s.key, tier)) {
      shadow(v, c.x, c.baseY, footprint(s.key) * TILE * 0.42);
      if (open && s.key === "treasure") v.ctx.globalAlpha = 0.6;
    }
    put(v, buildingSprite(s.key, tier), c.x + shake, c.baseY);
    v.ctx.globalAlpha = 1;
  });
}

/** Who a body was. */
function bodyLook(c: Corpse): LookKey {
  const def = (MONSTER_DEFS as Record<string, { look: LookKey } | undefined>)[c.name];
  return def?.look ?? playerLook();
}

function drawBodies(v: View, g: Game, stand: Stand): void {
  const P = g.player;
  for (const c of g.current.corpses) {
    // While you lie there yourself, your body is you.
    if (P.dead && c.name === PLAYER_BODY && toTile(c.x) === P.tx && toTile(c.y) === P.ty) continue;
    const look = bodyLook(c);
    if (!LOOKS[look].anims.includes("death")) continue;
    // Drawn as lying behind whoever stands on the same square.
    stand(c.x, c.y, () => {
      v.ctx.globalAlpha = c.t < 10 && Math.sin(v.now * 8) <= 0 ? 0.4 : 1;
      drawBody(v.ctx, look, c.life - c.t, c.x - v.cam.x, c.y - v.cam.y, c.name === PLAYER_BODY ? playerDyes() : undefined);
      v.ctx.globalAlpha = 1;
    });
  }
}

function drawLoot(v: View, world: World, stand: Stand): void {
  const { ctx } = v;
  // Only the lowest of a pile casts a shadow, or a pile sits in a black hole.
  const shadowed = new Set<number>();
  for (const gi of world.ground) {
    const square = toTile(gi.y) * world.w + toTile(gi.x);
    const lowest = !shadowed.has(square);
    shadowed.add(square);
    stand(gi.x, gi.y + 1, () => {
      ctx.globalAlpha = gi.t < 30 && Math.sin(v.now * 8) <= 0 ? 0.45 : 1;
      if (lowest) shadow(v, gi.x, gi.y + 4, 12);
      const spr = itemSprite(gi.kind);
      const x = Math.round(gi.x - v.cam.x - spr.width / 2);
      const y = Math.round(gi.y - v.cam.y - spr.height + 4);
      ctx.drawImage(spr, x, y);
      if (gi.n > 1) worldText(ctx, `${gi.n}`, x + spr.width, y + spr.height, "#ffe9a8", "right");
      ctx.globalAlpha = 1;
    });
  }
}

/* ---------------------------------------------------------------- *
 *  Above everyone
 * ---------------------------------------------------------------- */

function drawShots(v: View, world: World): void {
  const { ctx } = v;
  for (const s of world.shots) {
    const p = Math.min(1, s.p);
    const x = Math.round(s.fromX + (s.toX - s.fromX) * p - v.cam.x);
    const y = Math.round(s.fromY + (s.toY - s.fromY) * p - Math.sin(p * Math.PI) * 12 - v.cam.y);
    const art = `shot-${dashed(s.look ?? "")}`;
    const at = pieceInfo(art);
    if (at) {
      const row = DIRS.indexOf(dirToward(s.toX - s.fromX, s.toY - s.fromY, "down"));
      const f = piece(art, Math.floor(p * s.dur * SHOT_FPS) % (at.frames ?? 1), row)!;
      ctx.drawImage(f, x - (f.width >> 1), y - (f.height >> 1));
      continue;
    }
    const a = Math.atan2(s.toY - s.fromY, s.toX - s.fromX);
    const dx = Math.cos(a) * 6;
    const dy = Math.sin(a) * 6;
    ctx.strokeStyle = s.color ?? "#cfd8da";
    ctx.lineWidth = s.wide ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(x - dx, y - dy);
    ctx.lineTo(x + dx, y + dy);
    ctx.stroke();
  }
}

/** The squares a creature's spell is about to land on, plainer the nearer it is. */
function drawWarnings(v: View, world: World): void {
  const { ctx } = v;
  for (const { tx, ty, heat, color } of telegraphTiles(world)) {
    const x = Math.round(tx * TILE - v.cam.x);
    const y = Math.round(ty * TILE - v.cam.y);
    ctx.globalAlpha = 0.12 + 0.2 * heat;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, TILE, TILE);
    ctx.globalAlpha = 0.35 + 0.65 * heat;
    if (!mark(v, "ui-range-bad", x, y)) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
    }
    ctx.globalAlpha = 1;
  }
}

/** The squares an aimed crystal would catch, in red where it cannot go. */
function drawAim(v: View, g: Game, aim: NonNullable<Marks["aiming"]>): void {
  const { ctx } = v;
  const P = g.player;
  const spec = CRYSTAL_SPECS[aim.kind];
  const legal = dist(P.x, P.y, aim.x, aim.y) <= spec.range && lineOfSight(g.current, P.x, P.y, aim.x, aim.y);
  const ox = Math.floor(aim.x / TILE);
  const oy = Math.floor(aim.y / TILE);
  ctx.strokeStyle = legal ? ELEMENT_COLOR[spec.element] : "#ff5a4a";
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.75;
  for (const [dx, dy] of BURST_TILES) {
    if (groundBlocked(g.current, ox + dx, oy + dy)) continue;
    if (mark(v, legal ? "ui-range-good" : "ui-range-bad", (ox + dx) * TILE - v.cam.x, (oy + dy) * TILE - v.cam.y)) continue;
    ctx.strokeRect((ox + dx) * TILE - v.cam.x + 0.5, (oy + dy) * TILE - v.cam.y + 0.5, TILE - 1, TILE - 1);
  }
  ctx.lineWidth = 2;
  ctx.globalAlpha = 1;
  ctx.strokeRect(ox * TILE - v.cam.x + 1, oy * TILE - v.cam.y + 1, TILE - 2, TILE - 2);
}

/** The corners around a marked opponent, the frame around a tree being cut. */
function drawTargetMarks(v: View, g: Game): void {
  const { ctx } = v;
  const P = g.player;
  // a creature has its mark at its feet already
  const painted = !!pieceInfo("ui-target");
  const tp = (P.target?.kind === "mob" && !painted) || P.target?.kind === "dummy" ? targetPoint(g) : null;
  if (tp && painted) targetBox(v, tp.x, tp.y - TILE / 2);
  else if (tp) {
    const sx = Math.round(tp.x - v.cam.x);
    const sy = Math.round(tp.y - v.cam.y);
    ctx.strokeStyle = "#ff5a4a";
    ctx.lineWidth = 2;
    for (const mx of [-1, 1]) {
      for (const my of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sx + mx * 12, sy + my * 18);
        ctx.lineTo(sx + mx * 18, sy + my * 18);
        ctx.lineTo(sx + mx * 18, sy + my * 12);
        ctx.stroke();
      }
    }
  }
  const gp = P.gather ? gatherPoint(g) : null;
  if (gp && !mark(v, "ui-selected", gp.x - v.cam.x - 16, gp.y - v.cam.y - 16)) {
    ctx.strokeStyle = "#8ce06a";
    ctx.lineWidth = 2;
    ctx.strokeRect(Math.round(gp.x - v.cam.x) - 16, Math.round(gp.y - v.cam.y) - 16, TILE, TILE);
  }
}

/** A building about to be put down: green where it fits, red where it does not. */
function drawPlacing(v: View, g: Game, at: NonNullable<Marks["placing"]>): void {
  const home = homeWorld(g);
  if (g.current !== home) return;
  const { ctx } = v;
  const n = STRUCTS[at.key].single ? 1 : 2;
  const ok = at.moving ? canMoveTo(home, at.moving, at.tx, at.ty) : canPlaceAt(home, at.key, at.tx, at.ty);
  const x = at.tx * TILE - v.cam.x;
  const y = at.ty * TILE - v.cam.y;
  if (pieceInfo("ui-range-good")) {
    for (let i = 0; i < n * n; i++) mark(v, ok ? "ui-range-good" : "ui-range-bad", x + (i % n) * TILE, y + Math.floor(i / n) * TILE);
  } else {
    const a = 0.3 + 0.15 * Math.sin(v.now * 4);
    ctx.fillStyle = ok ? `rgba(120,230,140,${a})` : `rgba(230,90,70,${a})`;
    ctx.fillRect(x, y, TILE * n, TILE * n);
    ctx.strokeStyle = ok ? "rgba(180,255,190,.9)" : "rgba(255,140,120,.9)";
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, TILE * n - 2, TILE * n - 2);
  }
  const spr = buildingSprite(at.key, at.moving ? tierOf(at.moving) : 1);
  ctx.globalAlpha = 0.6;
  ctx.drawImage(spr, Math.round(x + (TILE * n - spr.width) / 2), Math.round(y + TILE * n - spr.height));
  ctx.globalAlpha = 1;
}
