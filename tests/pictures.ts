/** The pictures: which frame, which place on a sheet, and that nothing is ever
 *  without something to draw. */
import { ctx2d, ok, section } from "./kit.ts";
import { fighter, mob, room, withDice } from "./arena.ts";
import { ITEMS, type ItemKind } from "../src/content/items.ts";
import { LOOKS, type LookDef, type LookKey } from "../src/content/looks.ts";
import { MAPS, type WorldKey } from "../src/content/maps.ts";
import { createGame, travelTo } from "../src/game.ts";
import {
  drawActor, drawBody, hitBox, playAct, poseOf, portrait, resetPoses, wantLooks,
} from "../src/gfx/actors.ts";
import { drawGround, pictureOf } from "../src/gfx/ground.ts";
import { buildingSprite, dashed, iconH, iconW, itemSprite, slotSprite } from "../src/gfx/icons.ts";
import { cellOf, framesOf, sheetLayout } from "../src/gfx/sheetLayout.ts";
import { standInTiles } from "../src/gfx/standIns/tiles.ts";
import { drawWorld } from "../src/gfx/worldView.ts";
import { ANIMS, DIRS, WALK_CYCLE_PX, dirToward, hitDelay } from "../src/systems/anims.ts";
import { STRUCTS, type StructKey } from "../src/systems/building.ts";
import { EQ_SLOT_KEYS } from "../src/items.ts";
import { hurtPlayer } from "../src/systems/combat.ts";
import { chooseCompanion, gainDiamond, offerCompanion } from "../src/systems/companion.ts";
import { gainPiece, sea } from "../src/systems/sea.ts";
import { setSail } from "../src/intents/sea.ts";
import { VOYAGE } from "../src/content/sea.ts";
import { tickGame } from "../src/tick/tick.ts";
import { openBarrier } from "../src/world/barriers.ts";
import { placeOnGround } from "../src/world/ground.ts";

const LOOK_KEYS = Object.keys(LOOKS) as LookKey[];
/** Long enough for the pictures asked for to arrive. */
const loaded = (): Promise<void> => new Promise((done) => { setTimeout(done, 5); });

section("animations are the ones the packs come in", () => {
  ok(DIRS.join() === "up,right,down,left", "rows: up, right, down, left");
  ok([ANIMS.idle, ANIMS.walk, ANIMS.attack, ANIMS.shoot, ANIMS.cast, ANIMS.death].map((a) => a.frames).join() === "6,6,5,6,6,7", "frames as in the pack list");
  ok(ANIMS.attack.hit === 3 && ANIMS.shoot.hit === 5 && ANIMS.cast.hit === 5, "a hit on the third, a release on the fifth");
  ok(Math.abs(hitDelay("attack") - 2 / ANIMS.attack.fps) < 1e-9, "the rules wait for that very frame");
  ok(dirToward(1, 0, "up") === "right" && dirToward(0, -1, "right") === "up" && dirToward(0, 0, "left") === "left", "a step turns you, standing does not");
  ok(dirToward(1, 1, "up") === "right" && dirToward(-1, 1, "up") === "left", "a slant shows the side");
});

section("where things are on a character's sheet", () => {
  const hero = sheetLayout({ anims: ["idle", "walk", "attack", "shoot", "cast", "death"] });
  ok(hero.w === 7 * 64 && hero.h === (5 * 4 + 1) * 64, "every animation has four rows, death has one");
  ok(hero.top.idle === 0 && hero.top.walk === 256 && hero.top.death === 20 * 64, "one under another, in order");
  const boss = sheetLayout({ frame: 128, anims: ["idle", "super", "death"], frames: { super: 10 } });
  ok(boss.w === 1280 && boss.top.super === 512 && boss.h === 9 * 128, "a boss may be bigger, with frames of its own");
  const wide: LookDef = { anims: ["idle", "super", "death"], frames: { super: 25 }, sizes: { super: 160 } };
  const long = sheetLayout(wide);
  ok(long.w === 12 * 160 && long.top.super === 256 && long.h === 256 + 4 * 3 * 160 + 64, "a strip too long for a phone goes on in the next line");
  const at = cellOf(wide, "super", 1, 13);
  ok(at.x === 160 && at.y === 4 * 160, "every direction by itself");
  ok(Object.values(LOOKS).every((d) => sheetLayout(d).w <= 2048 && sheetLayout(d).h <= 4096), "no sheet is too big for one");
});

section("which frame a character shows", () => {
  resetPoses();
  const look: LookKey = "sailorMan";
  ok(poseOf(1, look, 100, 100, 0).anim === "idle", "standing still, it breathes");
  const seen = new Set<number>();
  let x = 100;
  let anim = "";
  for (let i = 1; i <= 60; i++) {
    x += WALK_CYCLE_PX / 60;
    const p = poseOf(1, look, x, 100, i / 60);
    anim = p.anim;
    seen.add(p.frame);
  }
  ok(anim === "walk" && seen.size === framesOf(LOOKS[look], "walk"), "one stride goes through every frame");
  ok(poseOf(1, look, x, 100, 1.02).anim === "walk" && poseOf(1, look, x, 100, 1.3).anim === "idle", "a stop is a stop, a hitch between two steps is not");
  ok(poseOf(1, look, x + 500, 100, 1.4).anim === "idle", "being carried far off is not walking");
  playAct(1, "attack", 2);
  ok(poseOf(1, look, x, 100, 2.01).anim === "attack" && poseOf(1, look, x, 100, 2.01).frame === 0, "a swing starts at its first frame");
  ok(poseOf(1, look, x, 100, 2 + hitDelay("attack") + 0.001).frame === 2, "and is on its third as it lands");
  ok(poseOf(1, look, x, 100, 2.6).anim === "idle", "then it is over");
  playAct(2, "cast", 0);
  ok(poseOf(2, "spider", 0, 0, 0.1).anim === "shoot", "without a cast of its own it shoots");
  playAct(3, "shoot", 0);
  ok(poseOf(3, "rat", 0, 0, 0.1).anim === "attack", "and without that it strikes");
  resetPoses();
});

section("everyone and everything has a picture", async () => {
  wantLooks(LOOK_KEYS);
  await loaded();
  const ctx = ctx2d();
  for (const look of LOOK_KEYS) {
    for (const anim of LOOKS[look].anims) {
      for (const dir of DIRS) drawActor(ctx, look, { anim, frame: 0 }, dir, 0, 0);
    }
    drawBody(ctx, look, 99, 0, 0);
    const p = portrait(look);
    ok(!!p && p.width > 0, `${look} is drawn, and has a portrait`);
    const b = hitBox(look);
    ok(b.half >= 16 && b.up >= 16, `${look} is big enough to click`);
  }
  for (const k of Object.keys(ITEMS) as ItemKind[]) {
    const s = itemSprite(k);
    ok(s.width > 0 && iconW(s, 1) <= 16 && iconH(s, 1) <= 16, `${k} has an icon`);
  }
  ok(EQ_SLOT_KEYS.every((s) => slotSprite(s).width > 0), "so does every empty slot");
  for (const k of Object.keys(STRUCTS) as StructKey[]) {
    STRUCTS[k].tiers.forEach((_, i) => ok(buildingSprite(k, i + 1).width > 0, `${k} ${i + 1} has a picture`));
  }
  ok(dashed("fireEmberShard") === "fire-ember-shard" && dashed("testSword1") === "test-sword-1", "names on a sheet are written with dashes");
});

section("every square of every map is painted", () => {
  const g = createGame();
  for (const key of Object.keys(MAPS) as WorldKey[]) {
    const w = g.worlds[key];
    const p = standInTiles(w);
    const bare = Array.from({ length: w.w * w.h }, (_, i) => p.layers.every((l) => l[i] === 0)).filter(Boolean).length;
    // Deep inside rock there is nothing to see, and nothing is what is there.
    ok(w.underground || bare === 0, `${key} has no holes (${bare})`);
    ok(p.layers.every((l) => l.length === w.w * w.h), `${key}'s layers are the size of the map`);
  }
});

section("a whole map draws", async () => {
  const g = createGame();
  const ctx = ctx2d();
  const none = { placing: null, aiming: null, walk: null };
  for (const key of Object.keys(MAPS) as WorldKey[]) {
    if (g.current.key !== key) travelTo(g, key);
    pictureOf(g.current);
    await loaded();
    for (let y = 0; y < g.current.h * 32; y += 400) {
      drawWorld({ ctx, cam: { x: 200, y }, w: 1200, h: 700, now: y / 100 }, g, none);
    }
    ok(!!pictureOf(g.current), `${key} was drawn from corner to corner`);
  }
  travelTo(g, "isle");
  const P = g.player;
  mob(g.current, "rat", P.tx + 12, P.ty);
  placeOnGround(g.current, "wood", 5, P.x + 32, P.y);
  hurtPlayer(g.current, P, 1e6);
  drawWorld({ ctx, cam: { x: P.x - 300, y: P.y - 300 }, w: 600, h: 600, now: 1 }, g, {
    placing: { key: "forge", tx: 5, ty: 5 }, aiming: { kind: "fireEmberBurst", x: P.x + 64, y: P.y }, walk: { x: P.x, y: P.y, t: 0.3 },
  });
  ok(P.dead, "also with everything on it at once");
  drawGround(ctx, room(3, 3), -500, -500, 1000, 1000, 0);
  ok(fighter(1, 1).hp > 0, "and a map smaller than the screen");
});

section("the ship under way, the companions and the obstacles draw", async () => {
  const g = createGame();
  const ctx = ctx2d();
  const see = (now: number): void => drawWorld({ ctx, cam: { x: 0, y: 0 }, w: 1700, h: 1700, now }, g, { placing: null, aiming: null, walk: null });
  gainPiece("isle");
  offerCompanion();
  chooseCompanion("bird", 1, 1);
  gainDiamond("white");
  withDice(0, () => {
    setSail(g, "isle");
    tickGame(g, 0.1, { axis: () => ({ dx: 0, dy: 0 }), reading: () => false, arrive: () => {} });
  });
  const p = g.current.passage!;
  p.drift = VOYAGE.flotsam.map((f, i) => ({ id: i + 1, look: f.look, x: 200 + i * 60, y: 170, items: [] }));
  p.shadowAt = sea().voyage!.left + 1;
  for (let t = 0; t < 4; t++) see(t);
  ok(g.current.pets.length === 1 && p.shadowNear > 0, "at sea, with flotsam, a companion and a shadow in the fog");

  sea().voyage = null;
  sea().moored = "isle";
  travelTo(g, "isle");
  see(5);
  for (const b of g.current.barriers) openBarrier(g.current, b);
  g.current.pets.push({ ...g.current.pets[0], id: 99, kind: "dog", fallenS: 1 });
  for (let t = 6; t < 9; t += 0.5) see(t);
  ok(g.current.barriers.some((b) => b.openS > 0), "on an island, with every obstacle shut and then open, and one companion fallen");
});
