/**
 * The companion on the map: it walks in its owner's footsteps, helps, gets hurt
 * and falls, and one day comes back. It takes up no room and blocks nobody, so
 * no rule about squares knows it.
 */
import type { Game } from "../game.ts";
import { STEPS8, chebTiles, glideWalker, placeWalker, tileCenter, walkable } from "../world/grid.ts";
import { monsterById, nextEntityId } from "../world/entities.ts";
import type { Monster, Pet, World } from "../world/types.ts";
import { playerSpeed, type Player } from "../entities/player.ts";
import { dirToward } from "../systems/anims.ts";
import {
  companion, companionFell, companionHelp, companionMaxHp, companionReturns, companionUp, diamondWorks,
} from "../systems/companion.ts";
import { act, flare, floatAt, logLine, sound } from "../systems/fxEvents.ts";
import type { Bystander } from "../systems/monsterSpells.ts";
import { tell } from "../intents/actor.ts";

/** It is carried to its owner rather than left further behind than this. */
const TRAIL_MAX = 10;
/** The share of the blows struck beside it that go astray and hit it. */
const STRAY = 0.15;
/** How near a creature must be to be drawn to it, in tiles. */
const DRAW_TILES = 5;
/** How often the wounded are healed. */
const HEAL_EVERY_S = 5;
/** Its own wounds close once nothing has touched it for a while. */
const REST_S = 8;
const REST_SHARE = 0.03;
/** How long it lies where it fell. */
const FALLEN_S = 5;

const petOf = (w: World, P: Player): Pet | undefined => w.pets.find((p) => p.owner === P.id && p.fallenS === undefined);

/** Put it on a free square beside its owner. */
function toHeel(w: World, pet: Pet, P: Player): void {
  const [ox, oy] = STEPS8.find(([sx, sy]) => walkable(w, P.tx + sx, P.ty + sy)) ?? [0, 0];
  placeWalker(pet, tileCenter(P.tx + ox), tileCenter(P.ty + oy));
  pet.trail = [{ tx: P.tx, ty: P.ty }];
}

function appear(w: World, P: Player): Pet {
  const pet: Pet = {
    id: nextEntityId(), owner: P.id, kind: "dog", color: 0,
    x: 0, y: 0, tx: 0, ty: 0, dir: P.dir, trail: [], hurtT: 0, restIn: 0,
  };
  toHeel(w, pet, P);
  w.pets.push(pet);
  return pet;
}

/** Walk where the owner walked, one square behind. */
function follow(w: World, pet: Pet, P: Player, dt: number): void {
  const last = pet.trail[pet.trail.length - 1];
  if (last.tx !== P.tx || last.ty !== P.ty) {
    // Further than a step: they were carried, and so is it.
    if (chebTiles(last.tx, last.ty, P.tx, P.ty) > 1 || pet.trail.length > TRAIL_MAX) toHeel(w, pet, P);
    else pet.trail.push({ tx: P.tx, ty: P.ty });
  }
  let budget = playerSpeed(P) * dt * (1 + 0.15 * (pet.trail.length - 1));
  for (;;) {
    budget = glideWalker(pet, budget);
    if (budget <= 0) return;
    const next = pet.trail.length > 1 ? pet.trail.shift()! : null;
    if (!next) return;
    if (next.tx === pet.tx && next.ty === pet.ty) continue;
    // What it was following has closed behind its owner.
    if (chebTiles(next.tx, next.ty, pet.tx, pet.ty) > 1 || !walkable(w, next.tx, next.ty)) {
      toHeel(w, pet, P);
      return;
    }
    pet.dir = dirToward(next.tx - pet.tx, next.ty - pet.ty, pet.dir);
    pet.tx = next.tx;
    pet.ty = next.ty;
  }
}

/** Let its own wounds close. */
function rest(pet: Pet, P: Player, dt: number): void {
  const c = companion();
  pet.restIn = Math.max(0, pet.restIn - dt);
  const max = companionMaxHp(P.level);
  if (pet.restIn <= 0 && c.hp < max) c.hp = Math.min(max, c.hp + max * REST_SHARE * dt);
}

/** What the player's own companion and those of the party give back to them. */
function healed(w: World, P: Player, dt: number): void {
  P.healIn = Math.max(0, P.healIn - dt);
  const { heal } = companionHelp();
  if (!heal || P.healIn > 0 || P.dead || P.hp >= P.maxhp) return;
  P.healIn = HEAL_EVERY_S;
  const n = Math.max(1, Math.round(P.maxhp * heal));
  P.hp = Math.min(P.maxhp, P.hp + n);
  const pet = petOf(w, P);
  if (pet) act(w, pet.id, "cast");
  floatAt(w, P.x, P.y - 40, `+${n}`, "#7dff9e");
}

/** The creature a violet diamond holds: the nearest, until it is dead or gone. */
function drawOne(w: World, pet: Pet): void {
  if (!diamondWorks("violet")) { pet.drawn = undefined; return; }
  const near = (m: Monster): number => chebTiles(m.tx, m.ty, pet.tx, pet.ty);
  const held = pet.drawn === undefined ? undefined : monsterById(w, pet.drawn);
  if (held && held.hp > 0 && near(held) <= DRAW_TILES) return;
  pet.drawn = w.monsters.filter((m) => m.engaged && near(m) <= DRAW_TILES).sort((a, b) => near(a) - near(b))[0]?.id;
}

export function tickCompanion(g: Game, dt: number): void {
  const P = g.player;
  const w = g.current;
  const back = companionReturns(P.level);
  for (const o of Object.values(g.worlds)) {
    if (!o.pets.length) continue;
    for (const p of o.pets) if (p.fallenS !== undefined) p.fallenS += dt;
    o.pets = o.pets.filter((p) => (p.fallenS === undefined ? p.owner !== P.id || o === w : p.fallenS < FALLEN_S));
  }
  healed(w, P, dt);
  if (!companionUp()) return;
  const c = companion();
  const pet = petOf(w, P) ?? appear(w, P);
  pet.kind = c.kind!;
  pet.color = c.color;
  if (back) {
    flare(w, pet.x, pet.y - 24, "recall");
    sound("heal", { world: w, x: pet.x, y: pet.y });
    tell(g, "your companion is back!", "#9fe8a8");
  }
  pet.hurtT = Math.max(0, pet.hurtT - dt);
  if (!P.dead) follow(w, pet, P, dt);
  rest(pet, P, dt);
  drawOne(w, pet);
}

/** Hurt it. It has no armor, only its owner to be careful with it. */
function hurt(g: Game, pet: Pet, dmg: number): void {
  const w = g.current;
  const c = companion();
  if (dmg <= 0 || pet.fallenS !== undefined || !w.pets.includes(pet)) return;
  c.hp -= dmg;
  pet.hurtT = 0.15;
  pet.restIn = REST_S;
  floatAt(w, pet.x, pet.y - 30, `-${dmg}`, "#ff9e3a");
  if (c.hp > 0) return;
  companionFell();
  pet.fallenS = 0;
  tell(g, "your companion has fallen", "#ff6a5e");
  logLine("It will find its way back to you.", "#b9a6d8");
  sound("death", { world: w, x: pet.x, y: pet.y });
}

/** Does this blow, meant for the owner, land on the companion? It does what it
 *  would have done to them, and they feel nothing. */
export function takesBlow(g: Game, m: Monster, dmg: number): boolean {
  const pet = petOf(g.current, g.player);
  if (!pet) return false;
  const beside = chebTiles(m.tx, m.ty, pet.tx, pet.ty) <= 1;
  if (pet.drawn !== m.id && !(beside && Math.random() < STRAY)) return false;
  hurt(g, pet, dmg);
  return true;
}

/** The companion as somebody a spell may catch. */
export function besidePlayer(g: Game): Bystander | undefined {
  const pet = petOf(g.current, g.player);
  return pet && { tx: pet.tx, ty: pet.ty, hurt: (dmg) => hurt(g, pet, dmg) };
}
