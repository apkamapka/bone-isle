/**
 * The rules, run the way a server will run them: bare Node, no browser at all,
 * twenty ticks a second. A bot plays: it hunts, shoots, casts, loots, trades,
 * takes errands, travels and dies. Whatever in the rules still reaches for a
 * screen is caught here, and so is anything that stops being a number.
 *
 *   npx tsx tests/bot.ts [seed] [game minutes]
 *
 * The dice are seeded and time is the game's own, so the same seed plays the
 * same session to the same hash. Prints a report; exits 1 if anything is wrong.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SEED = Number(process.argv[2] ?? 1) || 1;
const MINUTES = Number(process.argv[3] ?? 6);
const DT = 0.05;

/* ---- traps where the browser would be: undefined, and it is written down who asked ---- */
const BROWSER = ["window", "document", "navigator", "location", "localStorage", "sessionStorage", "Image",
  "HTMLCanvasElement", "AudioContext", "requestAnimationFrame", "matchMedia", "devicePixelRatio", "innerWidth",
  "screen", "addEventListener", "fetch", "WebSocket", "XMLHttpRequest"];
const wrong = new Set<string>();
for (const name of BROWSER) {
  Object.defineProperty(globalThis, name, {
    configurable: true,
    get() {
      const who = (new Error().stack ?? "").split("\n").find((l) => l.includes("/src/"));
      if (who) wrong.add(`${name} is used by ${who.trim()}`);
      return undefined;
    },
  });
}

let seed = SEED >>> 0;
Math.random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
let clock = 0;
performance.now = () => clock;

/* ---- the rules may lean on nothing but the rules ---- */
const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src");
const RULES = /^(systems|entities|world|content|intents|tick)\/|^(game|config|util|items|text)\.ts$/;
const rel = (f: string): string => path.relative(SRC, f).split(path.sep).join("/");
const all = fs.readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts")).map((f) => path.join(SRC, f));
const rules = all.filter((f) => RULES.test(rel(f))).sort();
for (const f of rules) {
  const code = fs.readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
  for (const [, type, spec] of code.matchAll(/^\s*(?:import|export)\s+(type\s+)?[^;]*?\bfrom\s+"([^"]+)"/gm)) {
    if (type) continue; // gone by the time it runs
    const to = spec.startsWith(".") ? rel(path.resolve(path.dirname(f), spec)) : spec;
    if (!RULES.test(to)) wrong.add(`${rel(f)} imports ${to}`);
  }
  if (/\bimport\.meta\.(env|glob|hot)\b/.test(code)) wrong.add(`${rel(f)} asks Vite for something`);
  if (/\b(setTimeout|setInterval)\s*\(/.test(code)) wrong.add(`${rel(f)} keeps a clock of its own`);
}
for (const f of rules) await import(pathToFileURL(f).href);

/* ---- the session ---- */
const from = (p: string): Promise<any> => import(pathToFileURL(path.join(SRC, p)).href);
const [GM, TK, FX, TG, CAST, USE, CT, GRD, TR, NP, TREAS, TSK, IT, PL, NPCS, ENT, GRID, CFG, TW, CB, MAPS] = await Promise.all([
  "game.ts", "tick/tick.ts", "systems/fxEvents.ts", "intents/target.ts", "intents/cast.ts", "intents/use.ts",
  "intents/containers.ts", "intents/ground.ts", "intents/trade.ts", "intents/npcs.ts", "intents/treasure.ts",
  "systems/tasks.ts", "items.ts", "entities/player.ts", "entities/npcs.ts", "world/entities.ts", "world/grid.ts",
  "config.ts", "systems/tower.ts", "systems/combat.ts", "content/maps.ts",
].map(from));

const T = CFG.TILE;
const g = GM.createGame();
const p = g.player;
const worlds = new Set(Object.values(g.worlds));
Object.assign(p, { level: 45, exp: 0, expNext: CFG.expNeeded(45), fedS: 600 });
Object.assign(p.eq, { weapon: "testSword3", shield: "testShield3", body: "testBody2", legs: "testLegs2" });
for (const [k, n] of [["meat", 40], ["healCrystal", 60], ["fireEmberShard", 25], ["fireEmberBurst", 10], ["testBow2", 1], ["arrow", 400]]) {
  IT.addItem(p.bag, k, n);
}
IT.giveGold(p.bag, 3000);
TW.markAttuned("fire");
PL.refreshDerived(p);
p.hp = p.maxhp;

const events: Record<string, number> = {};
const arrived: Record<string, number> = {};
let kills = 0;
FX.onFx((e: any) => {
  events[e.fx] = (events[e.fx] ?? 0) + 1;
  if (e.fx === "sound" && e.id === "kill") kills++;
  if (e.world !== undefined && !worlds.has(e.world)) wrong.add(`a ${e.fx} on a map that is not one`);
  if (e.x !== undefined && !(Number.isFinite(e.x) && Number.isFinite(e.y))) wrong.add(`a ${e.fx} nowhere`);
});

let axis = { dx: 0, dy: 0 };
let steer = 0;
const near = (list: any[], tiles: number): any[] => list.filter((e) => GRID.chebTiles(GRID.toTile(e.x), GRID.toTile(e.y), p.tx, p.ty) <= tiles);
const pick = (list: readonly any[]): any => list[Math.floor(Math.random() * list.length)];
const has = (k: string): boolean => IT.bagCount(p.bag, k) > 0;

const controls = {
  axis: () => axis,
  reading: () => false,
  arrive(t: any): void {
    arrived[t.kind] = (arrived[t.kind] ?? 0) + 1;
    if (t.kind === "corpse") CT.takeAllFrom(g, { c: "corpse", id: t.id });
    if (t.kind === "ground") {
      const gi = ENT.groundById(g.current, t.id);
      if (gi && !IT.isContainer(gi.kind)) GRD.pickupGround(g, gi);
    }
    if (t.kind === "structure") {
      const s = ENT.structureById(g.current, t.id, GM.homeWorld(g));
      if (s) TREAS.openTreasure(g, s);
    }
    if (t.kind === "npc") {
      const n = ENT.npcById(g.current, t.id);
      const shop = NPCS.SHOPS[n.key];
      if (shop) {
        const s = pick(shop.entries.filter((e: any) => e.sell > 0 && has(e.kind)));
        if (s) TR.sell(g, n, s.kind);
        TR.buy(g, n, pick(shop.entries).kind);
      } else {
        const d = pick(TSK.TASKS);
        NP.turnInTask(g, d.id);
        NP.takeTask(g, d.id);
      }
    }
  },
};

/** One decision, the way a player clicks: mostly hunting, now and then the rest. */
function think(): void {
  const w = g.current;
  if (p.dead) return;
  if (p.hp < p.maxhp * 0.45 && has("healCrystal")) CAST.castCrystal(g, "healCrystal");
  if (p.fedS < 60 && has("meat")) USE.useItem(g, "meat");
  if (steer > 0) return;
  const r = Math.random();
  const foe = p.target?.kind === "mob" ? ENT.monsterById(w, p.target.id) : null;
  if (foe) {
    if (r < 0.08 && has("fireEmberShard")) CAST.castCrystal(g, "fireEmberShard");
    else if (r < 0.1 && has("fireEmberBurst")) CAST.castCrystal(g, "fireEmberBurst", { x: foe.x, y: foe.y });
    else if (r < 0.13) USE.swapWeapon(g);
    return;
  }
  // On the way to somebody in town: hardly anything is worth turning back for.
  if (p.target?.kind === "npc" && r > 0.04) return;
  const mark = (kind: string, e: any): void => { if (e) TG.setTarget(g, { kind, id: e.id }, false); };
  if (r < 0.3) mark("corpse", near(w.corpses, 6)[0]);
  else if (r < 0.4) mark("ground", near(w.ground, 6)[0]);
  else if (r < 0.5) mark("npc", pick(near(w.npcs, 50)));
  else if (r < 0.53) mark("structure", w.structures.find((s: any) => s.key === "treasure"));
  else if (r < 0.57) { axis = pick([{ dx: 1, dy: 0 }, { dx: -1, dy: 1 }, { dx: 0, dy: -1 }]); steer = 1; }
  else if (r < 0.59) USE.swapWeapon(g);
  else if (TG.targetNearest(g) !== "marked" && w.monsters.length) {
    const m = [...w.monsters].sort((a: any, b: any) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    p.dest = { x: m.x, y: m.y };
  }
}

function check(): void {
  const w = g.current;
  if (![p.x, p.y, p.hp].every(Number.isFinite)) wrong.add("the player stopped being a number");
  if (!p.dead && !GRID.walkable(w, p.tx, p.ty)) wrong.add(`the player stands in a wall of ${w.key}`);
  for (const m of w.monsters) {
    if (![m.x, m.y, m.hp].every(Number.isFinite)) wrong.add(`a ${m.kind} stopped being a number`);
    if (!GRID.walkable(w, m.tx, m.ty)) wrong.add(`a ${m.kind} stands in a wall of ${w.key}`);
  }
  for (const s of p.bag) if (s && !(s.n >= 1 && s.n <= IT.ITEMS[s.kind].stack)) wrong.add(`${s.n} ${s.kind} in one stack`);
}

let ticks = 0;
let deaths = 0;
let down = false;
const step = (brain: boolean): void => {
  if (brain && ticks % 10 === 0) think();
  if (steer > 0 && (steer -= DT) <= 0) axis = { dx: 0, dy: 0 };
  clock += DT * 1000;
  TK.tickGame(g, DT, controls);
  ticks++;
  if (p.dead && !down) deaths++;
  down = p.dead;
  check();
};
const maps = Object.keys(MAPS.MAPS);
for (let left = (MINUTES * 60) / DT; left > 0; left--) {
  if (ticks % 900 === 0 && !p.dead) {
    const next = maps[(ticks / 900) % maps.length];
    if (g.current.key !== next) GM.travelTo(g, next);
  }
  step(true);
}
if (!p.dead) CB.hurtPlayer(g.current, p, 1e6, true);
for (let i = 0; i < 5 / DT; i++) step(false);
if (p.dead || g.current.key !== MAPS.TOWN) wrong.add("the dead did not wake up in town");

const end = JSON.stringify([g.current.key, p.x, p.y, p.level, p.exp, p.eq, p.bag, events, kills, deaths, arrived,
  [...worlds].map((w: any) => [w.key, w.monsters.map((m: any) => [m.kind, m.tx, m.ty, m.hp]), w.corpses.length, w.ground.length])]);
let h = 0x811c9dc5;
for (let i = 0; i < end.length; i++) h = Math.imul(h ^ end.charCodeAt(i), 0x01000193);
console.log(JSON.stringify({ rules: rules.length, ticks, kills, deaths, level: p.level, events, arrived, hash: (h >>> 0).toString(16), wrong: [...wrong] }));
process.exit(wrong.size ? 1 : 0);
