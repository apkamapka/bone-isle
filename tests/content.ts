/**
 * What every pack is checked for: a map with no way back, a monster nobody can
 * reach, a sheet of the wrong size, a sentence missing in one language. The
 * messages say what to look at.
 */
import { existsSync, readFileSync } from "node:fs";
import { ok, section } from "./kit.ts";
import { BARRIERS } from "../src/content/barriers.ts";
import { COMPANIONS } from "../src/content/companions.ts";
import { ITEMS, type ItemKind } from "../src/content/items.ts";
import { LOOKS, type LookDef } from "../src/content/looks.ts";
import { HOME, MAPS, TOWN, type WayTo, type WorldKey } from "../src/content/maps.ts";
import { MONSTER_DEFS } from "../src/content/monsters.ts";
import { NPC_DEFS } from "../src/content/npcs.ts";
import { RECIPES } from "../src/content/recipes.ts";
import { HOME_PIECE, RAIDERS, SEA, SHIP, SHIP_PARTS, VOYAGE, type PieceKey } from "../src/content/sea.ts";
import { SHEETS } from "../src/content/sheets.ts";
import { RANKS, SHELF, TASKS } from "../src/content/tasks.ts";
import { TALKS } from "../src/content/talks.ts";
import { TEXT } from "../src/content/text.ts";
import { bestArmorSet, bestShieldDef, bestWeaponAtk, MELEE_FIST_ATK, MONSTER_AGGRO_RANGE, TILE } from "../src/config.ts";
import { dashed } from "../src/gfx/icons.ts";
import { sheetLayout } from "../src/gfx/sheetLayout.ts";
import { monsterArmorBudget, monsterDpsBudget, monsterExpBudget, monsterTierOf } from "../src/entities/monsters.ts";
import { SHOPS } from "../src/entities/npcs.ts";
import { ELEMENTS, type Element } from "../src/systems/elements.ts";
import { LANGS } from "../src/text.ts";
import { MAX_LINE } from "../src/systems/voices.ts";
import { buildWorld } from "../src/world/build.ts";
import { isSafeTile, portalSpawn, portalTiles, worldSpawn } from "../src/world/collision.ts";
import { STEPS8, toTile, walkable } from "../src/world/grid.ts";
import { Tile, type World } from "../src/world/types.ts";

const KEYS = Object.keys(MAPS) as WorldKey[];
const WORLDS = Object.fromEntries(KEYS.map((k) => [k, buildWorld(k)])) as Record<WorldKey, World>;
const PUBLIC = new URL("../public/", import.meta.url);
const PIECES = new Set(SHEETS.flatMap((s) => Object.keys(s.pieces)));
/** Ways that code draws (gfx/worldView.ts). */
const PORTAL_LOOKS = new Set(["pad", "pier", "ladderDown", "ladderUp", "caveMouth"]);

/** Width and height from a PNG's header. */
function pngSize(path: string): { w: number; h: number } | null {
  const url = new URL(path, PUBLIC);
  if (!existsSync(url)) return null;
  const b = readFileSync(url);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

/** A map cut into the parts its obstacles divide it into while they all stand:
 *  the number of the part each square is in, 0 for a square nobody stands on. */
function parts(w: World): Uint16Array {
  const part = new Uint16Array(w.w * w.h);
  let n = 0;
  for (let start = 0; start < part.length; start++) {
    if (part[start] || !walkable(w, start % w.w, Math.floor(start / w.w))) continue;
    part[start] = ++n;
    const queue = [start];
    while (queue.length) {
      const k = queue.pop()!;
      for (const [ox, oy] of STEPS8) {
        const x = (k % w.w) + ox;
        const y = Math.floor(k / w.w) + oy;
        const to = y * w.w + x;
        if (!walkable(w, x, y) || part[to]) continue;
        part[to] = n;
        queue.push(to);
      }
    }
  }
  return part;
}

/** The parts of the map touching this square, its own included. */
function touching(w: World, part: Uint16Array, tx: number, ty: number): number[] {
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w.w || y >= w.h ? 0 : part[y * w.w + x]);
  return [...new Set([at(tx, ty), ...STEPS8.map(([ox, oy]) => at(tx + ox, ty + oy))])].filter((p) => p > 0);
}

/** Every part that can be got to from these, by someone with these elements
 *  awake: to work an obstacle one stands beside it, at a gate beside its pillar. */
function spread(w: World, part: Uint16Array, from: readonly number[], awake: ReadonlySet<Element>): Set<number> {
  const got = new Set(from);
  const groups = [...new Set(w.barriers.map((b) => b.group))].map((g) => w.barriers.filter((b) => b.group === g));
  for (let grew = true; grew;) {
    grew = false;
    for (const group of groups) {
      const worked = group.filter((b) => { const el = BARRIERS[b.kind].el; return el !== undefined && awake.has(el); });
      if (!worked.some((b) => touching(w, part, b.tx, b.ty).some((p) => got.has(p)))) continue;
      for (const b of group) {
        for (const p of touching(w, part, b.tx, b.ty)) if (!got.has(p)) { got.add(p); grew = true; }
      }
    }
  }
  return got;
}

/** The parts a player may arrive in. */
function arrivals(w: World, part: Uint16Array): number[] {
  const spots = [worldSpawn(w), ...(w.wake ? [w.wake] : []), ...w.portals.map((p) => portalSpawn(w, p))];
  return [...new Set(spots.map((s) => part[toTile(s.y) * w.w + toTile(s.x)]))].filter((p) => p > 0);
}

const PARTS = Object.fromEntries(KEYS.map((k) => [k, parts(WORLDS[k])])) as Record<WorldKey, Uint16Array>;
/** Where the ship can lie. */
const SHORES = Object.values(SEA).flatMap((p) => (p.map ? [p.map] : []));
/** Every map a way leads to. */
const leads = (dest: WayTo): readonly WorldKey[] => (dest === "shore" ? SHORES : [dest]);

/** The elements a player can have awakened by the time they have been everywhere:
 *  each altar has to be got to with the ones before it. */
function awakened(): Set<Element> {
  const awake = new Set<Element>();
  for (let n = -1; n < awake.size;) {
    n = awake.size;
    for (const k of KEYS) {
      const w = WORLDS[k];
      const got = spread(w, PARTS[k], arrivals(w, PARTS[k]), awake);
      for (const a of w.altars) if (touching(w, PARTS[k], a.tx, a.ty).some((p) => got.has(p))) awake.add(a.el);
    }
  }
  return awake;
}

section("every map can be walked", () => {
  const awake = awakened();
  ok(ELEMENTS.every((el) => awake.has(el)), `every element can be awakened (${[...awake].join()})`);
  for (const key of KEYS) {
    const w = WORLDS[key];
    const part = PARTS[key];
    const got = spread(w, part, arrivals(w, part), awake);
    const at = (x: number, y: number): boolean => got.has(part[y * w.w + x]);
    const beside = (x: number, y: number): boolean => touching(w, part, x, y).some((p) => got.has(p));
    const s = worldSpawn(w);
    ok(walkable(w, toTile(s.x), toTile(s.y)), `${key}: a player can stand where the map begins`);
    for (const p of w.portals) {
      const where = `${toTile(p.x)},${toTile(p.y)}`;
      for (const to of leads(p.dest)) {
        ok(to in MAPS && to !== key, `${key}: the way at ${where} leads somewhere`);
        const back = WORLDS[to]?.portals.filter((q) => leads(q.dest).includes(key)) ?? [];
        ok(back.length > 0, `${key}: and there is a way back from ${to}`);
        ok(back.length === 1 || back.filter((q) => q.link !== undefined && q.link === p.link).length === 1,
          `${key}: and one of the ${back.length} ways back belongs to it (${p.link ?? "it has no link"})`);
      }
      ok(portalTiles(p).some((t) => at(t.tx, t.ty)), `${key}: and it can be reached`);
      ok(!p.ship || WORLDS[key].tile[toTile(p.y) + p.ship[1]]?.[toTile(p.x) + p.ship[0]] === Tile.Water, `${key}: a ship at the pier at ${where} floats`);
    }
    for (const m of w.mobPosts) {
      // An archer may shoot from an islet. Anything else out there is a mistake.
      ok(at(m.tx, m.ty) || !!MONSTER_DEFS[m.kind].ranged, `${key}: ${m.kind} at ${m.tx},${m.ty} can be reached`);
      ok(!w.safe && !isSafeTile(w, m.tx, m.ty), `${key}: ${m.kind} at ${m.tx},${m.ty} is not in a safe place`);
    }
    for (const n of w.npcs) ok(at(n.tx, n.ty), `${key}: ${n.name} at ${n.tx},${n.ty} can be reached`);
    for (const a of w.altars) ok(beside(a.tx, a.ty), `${key}: the ${a.el} altar can be reached`);
    for (const st of w.structures) ok(beside(st.tx, st.ty) || beside(st.tx + 1, st.ty + 1), `${key}: the ${st.key} at ${st.tx},${st.ty} can be reached`);
    for (const st of w.structures) ok(!st.guarded || w.mobPosts.some((m) => m.kind === st.guarded), `${key}: the ${st.guarded} that guards a chest is there`);
    for (const b of w.burns) ok(!isSafeTile(w, b.tx, b.ty), `${key}: no fire burns in a safe place`);
    for (const p of got) {
      const out = spread(w, part, [p], awake);
      ok(arrivals(w, part).some((a) => out.has(a)), `${key}: nobody is shut in when the obstacles come back (part ${p})`);
    }
  }
  const { wake } = WORLDS[TOWN];
  ok(!!wake && isSafeTile(WORLDS[TOWN], toTile(wake.x), toTile(wake.y)), "the dead wake up in the town, on a safe square that is marked for it");
  ok(WORLDS[HOME].safe, "home is safe");
  ok(WORLDS[HOME].portals.some((p) => p.dest === "shore"), "the ship has a gangway");
  const from = new Set<WorldKey>([HOME]);
  for (const k of from) for (const p of WORLDS[k].portals) for (const to of leads(p.dest)) from.add(to);
  for (const k of KEYS) ok(from.has(k), `${k} can be travelled to`);
});

section("every obstacle works", () => {
  for (const key of KEYS) {
    const w = WORLDS[key];
    for (const g of new Set(w.barriers.map((b) => b.group))) {
      const kinds = w.barriers.filter((b) => b.group === g).map((b) => b.kind);
      const where = w.barriers.filter((b) => b.group === g).map((b) => `${b.kind} at ${b.tx},${b.ty}`).join(", ");
      const linked = kinds.includes("gate") || kinds.includes("pillar");
      ok(!linked || (kinds.includes("gate") && kinds.includes("pillar")), `${key}: a gate has a pillar and a pillar a gate (${where})`);
      ok(!kinds.includes("gust") || kinds.length === 2, `${key}: a wind has two ends (${where})`);
    }
  }
});

section("the sea makes sense", () => {
  const keys = Object.keys(SEA) as PieceKey[];
  const spots = keys.map((k) => SEA[k].at.join());
  ok(SEA[HOME_PIECE].map === TOWN && SEA[HOME_PIECE].at.join() === "0,0", "the town is in the very middle of the map");
  ok(new Set(spots).size === keys.length, "no two pieces lie on one another");
  /** Pieces somebody hands over, or a chest holds. */
  const given = new Set<PieceKey>([
    HOME_PIECE,
    ...Object.values(TALKS).flatMap((t) => t.answers.flatMap((a) => (a.gives ? [a.gives] : []))),
    ...KEYS.flatMap((k) => WORLDS[k].structures.flatMap((s) =>
      (s.prize ?? []).flatMap((p) => (typeof p === "object" && "chart" in p ? [p.chart] : [])))),
  ]);
  const found = new Set<ItemKind>([
    ...KEYS.flatMap((k) => WORLDS[k].mobPosts.flatMap((m) => MONSTER_DEFS[m.kind].loot.map((l) => l.kind))),
    ...KEYS.flatMap((k) => WORLDS[k].structures.flatMap((s) =>
      (s.prize ?? []).flatMap((p) => (typeof p === "string" ? [p] : "length" in p ? [p[0]] : [])))),
    ...VOYAGE.flotsam.flatMap((f) => f.items.map(([kind]) => kind)),
  ]);
  for (const k of keys) {
    const d = SEA[k];
    if (k !== HOME_PIECE) {
      const [x, y] = d.at;
      ok(keys.some((o) => Math.abs(SEA[o].at[0] - x) + Math.abs(SEA[o].at[1] - y) === 1), `${k} can be glued on beside another piece`);
    }
    if (d.map) {
      ok(WORLDS[d.map].portals.some((p) => p.dest === HOME && p.ship), `${k}: ships have a pier there`);
      ok(!!d.name, `${k} has a name`);
      ok(d.scraps ? found.has(d.scraps.item) : given.has(k), `${k}: somebody has the way there`);
      ok(k === HOME_PIECE || (!!d.levels && d.levels[0] < d.levels[1] && !!d.exp), `${k} says whom it is for and what finding it is worth`);
    }
    if (d.scraps) ok(ITEMS[d.scraps.item].scrap && d.scraps.of > 1 && d.scraps.of <= 9, `${k}: its scraps are scraps`);
  }
  for (const k of Object.keys(ITEMS) as ItemKind[]) {
    if (ITEMS[k].scrap) ok(keys.filter((p) => SEA[p].scraps?.item === k).length === 1, `${k} belongs to one piece`);
  }
  ok(RAIDERS[0].from <= 1 && RAIDERS.every((r, i) => !i || RAIDERS[i - 1].from < r.from), "what climbs aboard is listed easiest first");
  ok(VOYAGE.flotsam.every((f) => f.odds > 0 && f.items.some(([, , to]) => to > 0) && f.items.every(([, a, b]) => a <= b)), "everything afloat holds something");
  for (const p of SHIP_PARTS) {
    ok(SHIP[p].cost.every((c) => Object.keys(c).length > 0), `better ${p} cost something`);
  }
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
    const night = pngSize(`maps/${name}-night.png`);
    ok(!!d.night === !!night && (!night || night.w === png?.w), `${key}: the sheet for the dark is there when it should be, and as wide`);
    const known = (list: [string, number, number][] = []): boolean => list.every(([n]) => n in d.sprites);
    ok(known(d.flat) && known(d.standing) && known(d.over), `${key}: everything placed on it has a picture`);
    const looks = [...Object.values(MAPS[key].legend ?? {}), ...(MAPS[key].things ?? [])]
      .flatMap((t) => ("look" in t && t.look && t.look !== "none" ? [t.look] : []))
      .filter((l) => !PORTAL_LOOKS.has(l) && !(l in d.sprites));
    ok(!looks.length, `${key}: the drawing has no ${[...new Set(looks)].join(", ")}`);
    const inside = (s: { x: number; y: number; w: number; h: number; frames?: number; parts?: number[][] }, sheet: { w: number; h: number }): boolean =>
      s.x + s.w * (s.parts ? 1 : s.frames ?? 1) <= sheet.w && s.y + s.h <= sheet.h
      && (s.parts ?? []).every(([, , w, h, x, y]) => x + w * (s.frames ?? 1) <= sheet.w && y + h <= sheet.h);
    ok(Object.values(d.sprites as Record<string, any>).every((s) => inside(s, png!) && (!s.night || inside(s.night, night!))), `${key}: every picture lies within its sheet`);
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
    ok((d.boss || hurts >= 0.35) && hurts <= 2, `${key} deals ${hurts.toFixed(2)} of the damage its health is worth (level ${level})`);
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

section("every companion is complete", () => {
  for (const [key, d] of Object.entries(COMPANIONS)) {
    for (const look of d.looks) {
      const anims: readonly string[] = LOOKS[look].anims;
      ok(["idle", "walk", "cast", "death"].every((a) => anims.includes(a)), `${key}: ${look} stands, walks, helps and falls`);
    }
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
