/**
 * What every pack is checked for: a map with no way back, a monster nobody can
 * reach, a sheet of the wrong size, a sentence missing in one language. The
 * messages say what to look at.
 */
import { existsSync, readFileSync } from "node:fs";
import { ok, section } from "./kit.ts";
import { ITEMS, type ItemKind } from "../src/content/items.ts";
import { LOOKS, type LookDef } from "../src/content/looks.ts";
import { HOME, MAPS, TOWN, type WorldKey } from "../src/content/maps.ts";
import { MONSTER_DEFS } from "../src/content/monsters.ts";
import { NPC_DEFS } from "../src/content/npcs.ts";
import { RECIPES } from "../src/content/recipes.ts";
import { SHEETS } from "../src/content/sheets.ts";
import { RANKS, SHELF, TASKS } from "../src/content/tasks.ts";
import { TALKS } from "../src/content/talks.ts";
import { TEXT } from "../src/content/text.ts";
import { bestArmorSet, bestShieldDef, bestWeaponAtk, MELEE_FIST_ATK, MONSTER_AGGRO_RANGE, TILE } from "../src/config.ts";
import { dashed } from "../src/gfx/icons.ts";
import { sheetLayout } from "../src/gfx/sheetLayout.ts";
import { monsterArmorBudget, monsterDpsBudget, monsterExpBudget, monsterTierOf } from "../src/entities/monsters.ts";
import { SHOPS } from "../src/entities/npcs.ts";
import { LANGS } from "../src/text.ts";
import { MAX_LINE } from "../src/systems/voices.ts";
import { buildWorld } from "../src/world/build.ts";
import { isSafeTile, portalSpawn, portalTiles, worldSpawn } from "../src/world/collision.ts";
import { STEPS8, toTile, walkable } from "../src/world/grid.ts";
import type { World } from "../src/world/types.ts";

const KEYS = Object.keys(MAPS) as WorldKey[];
const WORLDS = Object.fromEntries(KEYS.map((k) => [k, buildWorld(k)])) as Record<WorldKey, World>;
const PUBLIC = new URL("../public/", import.meta.url);
const PIECES = new Set(SHEETS.flatMap((s) => Object.keys(s.pieces)));

/** Width and height from a PNG's header. */
function pngSize(path: string): { w: number; h: number } | null {
  const url = new URL(path, PUBLIC);
  if (!existsSync(url)) return null;
  const b = readFileSync(url);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

/** Every square that can be walked to from where a player may arrive. */
function reachable(w: World): Uint8Array {
  const seen = new Uint8Array(w.w * w.h);
  const starts = [worldSpawn(w), ...(w.wake ? [w.wake] : []), ...w.portals.map((p) => portalSpawn(w, p))];
  const queue = starts.map((s) => toTile(s.y) * w.w + toTile(s.x)).filter((k) => walkable(w, k % w.w, Math.floor(k / w.w)));
  for (const k of queue) seen[k] = 1;
  while (queue.length) {
    const k = queue.pop()!;
    for (const [ox, oy] of STEPS8) {
      const x = (k % w.w) + ox;
      const y = Math.floor(k / w.w) + oy;
      const n = y * w.w + x;
      if (!walkable(w, x, y) || seen[n]) continue;
      seen[n] = 1;
      queue.push(n);
    }
  }
  return seen;
}

section("every map can be walked", () => {
  for (const key of KEYS) {
    const w = WORLDS[key];
    const seen = reachable(w);
    const at = (x: number, y: number): boolean => seen[y * w.w + x] === 1;
    const beside = (x: number, y: number): boolean => STEPS8.some(([ox, oy]) => at(x + ox, y + oy)) || at(x, y);
    const s = worldSpawn(w);
    ok(walkable(w, toTile(s.x), toTile(s.y)), `${key}: a player can stand where the map begins`);
    for (const p of w.portals) {
      ok(p.dest in MAPS && p.dest !== key, `${key}: the way at ${toTile(p.x)},${toTile(p.y)} leads somewhere`);
      ok(WORLDS[p.dest]?.portals.some((q) => q.dest === key) || p.dest === HOME, `${key}: and there is a way back from ${p.dest}`);
      ok(portalTiles(p).some((t) => at(t.tx, t.ty)), `${key}: and it can be reached`);
    }
    for (const m of w.mobPosts) {
      // An archer may shoot from an islet. Anything else out there is a mistake.
      ok(at(m.tx, m.ty) || !!MONSTER_DEFS[m.kind].ranged, `${key}: ${m.kind} at ${m.tx},${m.ty} can be reached`);
      ok(!w.safe && !isSafeTile(w, m.tx, m.ty), `${key}: ${m.kind} at ${m.tx},${m.ty} is not in a safe place`);
    }
    for (const n of w.npcs) ok(at(n.tx, n.ty), `${key}: ${n.name} at ${n.tx},${n.ty} can be reached`);
    for (const a of w.altars) ok(beside(a.tx, a.ty), `${key}: the ${a.el} altar can be reached`);
    for (const st of w.structures) ok(beside(st.tx, st.ty) || beside(st.tx + 1, st.ty + 1), `${key}: the ${st.key} at ${st.tx},${st.ty} can be reached`);
    for (const b of w.burns) ok(!isSafeTile(w, b.tx, b.ty), `${key}: no fire burns in a safe place`);
  }
  ok(WORLDS[TOWN].safe && !!WORLDS[TOWN].wake, "the dead wake up on a square of the town that is marked for it");
  ok(WORLDS[HOME].safe, "home is safe");
  const from = new Set<WorldKey>([HOME]);
  for (const k of from) for (const p of WORLDS[k].portals) from.add(p.dest);
  for (const k of KEYS) ok(from.has(k), `${k} can be travelled to`);
});

section("every map drawing fits its map", () => {
  for (const key of KEYS) {
    const name = MAPS[key].picture;
    if (!name) continue;
    const json = new URL(`maps/${name}.json`, PUBLIC);
    ok(existsSync(json) && !!pngSize(`maps/${name}.png`), `${key}: maps/${name}.json and .png are there`);
    if (!existsSync(json)) continue;
    const d = JSON.parse(readFileSync(json, "utf8"));
    ok(d.w === WORLDS[key].w && d.h === WORLDS[key].h, `${key}: the drawing is ${d.w}x${d.h}, the map ${WORLDS[key].w}x${WORLDS[key].h}`);
    const png = pngSize(`maps/${name}.png`);
    ok(png?.w === d.cols * TILE && png.h % TILE === 0, `${key}: its tiles are ${TILE} px and ${d.cols} in a row`);
  }
});

section("every sheet is what its line says", () => {
  for (const [key, def] of Object.entries(LOOKS) as [string, LookDef][]) {
    ok(!!def.file || !!def.stand, `${key} has a picture or a stand-in`);
    ok(def.anims.includes("idle"), `${key} can stand still`);
    if (!def.file) continue;
    const png = pngSize(`actors/${def.file}.png`);
    const want = sheetLayout(def);
    ok(!!png, `${key}: actors/${def.file}.png is there`);
    if (png) ok(png.w === want.w && png.h === want.h, `${key}: its sheet is ${png.w}x${png.h}, its animations need ${want.w}x${want.h}`);
  }
  const names = new Set<string>();
  for (const s of SHEETS) {
    const png = pngSize(`sheets/${s.file}.png`);
    ok(!!png, `sheets/${s.file}.png is there`);
    for (const [name, p] of Object.entries(s.pieces)) {
      ok(!names.has(name), `${name} is on one sheet only`);
      names.add(name);
      if (png) ok(p.x + p.w * (p.frames ?? 1) <= png.w && p.y + p.h * (p.rows ?? 1) <= png.h, `${name} lies within sheets/${s.file}.png`);
    }
  }
});

section("every creature is complete", () => {
  const placed = new Set(KEYS.flatMap((k) => WORLDS[k].mobPosts.map((m) => m.kind)));
  for (const [key, d] of Object.entries(MONSTER_DEFS)) {
    ok(placed.has(key as never), `${key} lives somewhere`);
    const anims: readonly string[] = LOOKS[d.look].anims;
    ok(["idle", "walk", "attack", "death"].every((a) => anims.includes(a)), `${key} stands, walks, strikes and dies`);
    ok(!d.ranged || anims.includes("shoot") || anims.includes("cast"), `${key} has a picture for what it throws`);
    ok(d.hp > 0 && d.dmg[0] <= d.dmg[1] && d.atkRate > 0 && d.speed > 0 && d.exp > 0, `${key}'s numbers make sense`);
    // Wide bands: creatures may differ, but one that is off by half is a slip.
    const level = monsterTierOf(d.hp);
    const pays = d.exp / monsterExpBudget(level);
    const hurts = (d.dmg[0] + d.dmg[1]) / 2 / d.atkRate / monsterDpsBudget(level);
    ok(d.boss || (pays >= 0.5 && pays <= 1.6), `${key} pays ${pays.toFixed(2)} of the experience its health is worth (level ${level})`);
    ok(hurts >= 0.35 && hurts <= 2, `${key} deals ${hurts.toFixed(2)} of the damage its health is worth (level ${level})`);
    ok((d.armor ?? 0) <= monsterArmorBudget(level) + 6, `${key} wears ${d.armor} armor, too much for level ${level}`);
    const shot = d.ranged?.shot;
    ok(!shot || PIECES.has(`shot-${dashed(shot)}`), `${key} throws "${shot}", which is on no sheet`);
    ok(d.loot.every((e) => e.chance > 0 && e.chance <= 1 && e.n[0] > 0 && e.n[0] <= e.n[1]), `${key}'s loot makes sense`);
    ok(d.ranged === undefined || d.ranged.brute || d.ranged.range <= MONSTER_AGGRO_RANGE + 2 * TILE, `${key} sees whom it shoots`);
    ok((d.spells ?? []).every((s) => s.cooldownS > 1 && (s.shape !== "field" || !!s.fieldS)), `${key}'s spells make sense`);
    const lines = [...(d.voice?.calm ?? []), ...(d.voice?.hostile ?? []), ...(d.voice?.flee ?? [])];
    ok(lines.every((l) => l.length <= MAX_LINE), `${key} speaks in short lines`);
  }
});

section("every townsperson has a place and a use", () => {
  const home = new Set(KEYS.flatMap((k) => WORLDS[k].npcs.map((n) => n.key)));
  for (const [key, d] of Object.entries(NPC_DEFS)) {
    ok(home.has(key as never), `${key} stands somewhere`);
    ok(d.role !== "talk" || d.talk in TALKS, `${key} has something to say`);
    ok(d.role !== "shop" || (SHOPS[key as keyof typeof SHOPS]?.entries.length ?? 0) > 0, `${key} has something to sell`);
    ok((d.voice ?? []).every((l) => l.length <= MAX_LINE + 6), `${key} speaks in short lines`);
  }
});

section("every item can be told apart and got", () => {
  const kinds = Object.keys(ITEMS) as ItemKind[];
  const names = kinds.map((k) => ITEMS[k].name);
  ok(new Set(names).size === names.length, `no two share a name (${names.filter((n, i) => names.indexOf(n) !== i).join()})`);
  ok(kinds.every((k) => ITEMS[k].weight > 0 && ITEMS[k].stack > 0), "all weigh something");
  const top = (slot: string, of: (k: ItemKind) => number): number =>
    Math.max(0, ...kinds.filter((k) => ITEMS[k].slot === slot).map(of));
  const def = (k: ItemKind): number => ITEMS[k].gear?.def ?? 0;
  const atk = top("weapon", (k) => (ITEMS[k].gear?.atk ?? 0) + MELEE_FIST_ATK);
  ok(atk <= bestWeaponAtk(99), `no weapon is stronger than the game is built for (${atk})`);
  ok(top("shield", def) <= bestShieldDef(99), `no shield either (${top("shield", def)})`);
  const suit = (["head", "body", "legs", "boots"] as const).reduce((n, s) => n + top(s, def), 0);
  ok(suit <= bestArmorSet(99), `nor the best armor put together (${suit})`);
  for (const r of RECIPES) ok(r.outN > 0 && !(r.out in r.cost), `the recipe for ${r.out} makes sense`);
});

section("the task board makes sense", () => {
  const seen = new Set<string>();
  for (const t of TASKS) {
    ok(t.goal.need > 0 && t.goal.kinds.length > 0 && t.reward.points > 0, `${t.id} asks for something and pays for it`);
    for (const k of t.goal.kinds) {
      ok(!seen.has(k), `${k} is on one errand only`);
      seen.add(k);
    }
  }
  ok(TASKS.every((t, i) => !i || TASKS[i - 1].reqLevel <= t.reqLevel), "easiest first");
  ok(SHELF.every((e) => e.rank in RANKS && e.price > 0), "everything on the shelf has a rank and a price");
  ok(RANKS.every((r, i) => !i || RANKS[i - 1].at < r.at), "ranks climb");
});

section("every text is there in every language", () => {
  const holes = (s: string): string => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
  for (const [key, b] of Object.entries(TEXT) as [string, Record<string, string>][]) {
    ok(LANGS.every((l) => b[l]?.trim()), `${key} is in ${LANGS.join(", ")}`);
    ok(LANGS.every((l) => holes(b[l] ?? "") === holes(b.en)), `${key} fills in the same things everywhere`);
  }
});
