import { ok, section } from "../kit.ts";
import { CASTER, HEALER, arena, fighter, mob, pass, room } from "../arena.ts";
import { MONSTER_AGGRO_RANGE, TILE } from "../../src/config.ts";
import { MONSTER_DEFS, type MonsterKind } from "../../src/content/monsters.ts";
import { ITEMS } from "../../src/content/items.ts";
import { mobLabel, mobName, rollLoot, spawnAtPost } from "../../src/entities/monsters.ts";
import { bubbleFor, resetChat } from "../../src/systems/chat.ts";
import * as EL from "../../src/systems/elite.ts";
import * as KL from "../../src/systems/kills.ts";
import * as MS from "../../src/systems/monsterSpells.ts";
import * as MT from "../../src/systems/mobTactics.ts";
import { tickVoices } from "../../src/systems/voices.ts";
import { clearFields, burningTiles, tickFields } from "../../src/systems/fields.ts";
import { clearSpellFx, spellFxCounts } from "../../src/gfx/spellFx.ts";
import { chebTiles, tileCenter } from "../../src/world/grid.ts";

const at = (tx: number, ty: number) => ({ x: tileCenter(tx), y: tileCenter(ty), tx, ty, dead: false });

section("a creature comes back to its post", () => {
  const w = arena(["#######", "#:::::#", "#::T::#", "#:::::#", "#######"], { T: { is: "tree" } });
  ok(spawnAtPost(w, "rat", 1, 1) && w.monsters[0].tx === 1 && w.monsters[0].ty === 1, "on the very square the map marks");
  ok(spawnAtPost(w, "rat", 1, 1) && (w.monsters[1].tx !== 1 || w.monsters[1].ty !== 1), "or right beside it when that is taken");
  ok(w.monsters[1].guard?.tx === 1, "and either way it remembers the post itself");
  const me = at(3, 1);
  ok(!spawnAtPost(room(5, 5), "rat", 2, 2, me) , "never on top of the player");
});

section("sight", () => {
  const longest = Math.max(...Object.values(ITEMS).map((d) => ("bow" in d && d.bow ? d.bow.range : 0)));
  ok(MONSTER_AGGRO_RANGE >= longest + TILE, "monsters see further than any bow shoots");
});

section("a coward runs when it is badly hurt", () => {
  const w = room(20, 9);
  const m = mob(w, "rat", 8, 4);
  const me = at(6, 4);
  m.hp = Math.ceil(m.maxhp * MT.FLEE_HP_FRAC) - 1;
  ok(MT.isFleeing(m), "under fifteen percent it breaks");
  pass(w, 2, me);
  ok(chebTiles(m.tx, m.ty, 6, 4) > 3, "and puts ground between you");
  const brave = mob(w, "wolf", 3, 2);
  brave.hp = 1;
  ok(!MT.isFleeing(brave), "the others fight to the end");
});

section("a healer mends its own", () => {
  const w = room(20, 9);
  const healer = mob(w, HEALER, 10, 4);
  const hurt = mob(w, "wolf", 11, 4);
  hurt.hp = 10;
  const same = mob(w, "wolf", 9, 2);
  same.hp = Math.round(same.maxhp * 0.95);
  ok(MT.pickPatient(w, healer) === hurt, "it picks the worst off");
  let healed = 0;
  for (let t = 0; t < 3; t += 0.1) healed += MT.tickHealer(w, healer, 0.1, true);
  ok(healed === Math.round(hurt.maxhp * MT.HEAL_FRAC) && hurt.hp === 10 + healed, "a fifth of a life, every so often");
  ok(MT.tickHealer(w, healer, 20, false) === 0, "and only while there is a fight on");
});

section("elites", () => {
  ok(EL.rollElite("wolf", () => 0) && !EL.rollElite("wolf", () => 0.5), "one creature in four hundred");
  const w = room(9, 9);
  const m = mob(w, "wolf", 3, 3);
  const hp = m.maxhp;
  EL.makeElite(m);
  EL.makeElite(m);
  ok(m.maxhp === hp * EL.ELITE_HP_MULT && m.hp === m.maxhp, "twice the life, once");
  ok(mobLabel(m) === `Elite ${mobName("wolf")}` && EL.mobDamageMult(m) > 1 && EL.mobExpMult(m) === 3, "a name to match, harder blows, three times the experience");
});

section("loot follows its table", () => {
  for (const k of Object.keys(MONSTER_DEFS) as MonsterKind[]) {
    const allowed = new Set(MONSTER_DEFS[k].loot.map((e) => e.kind));
    let fine = true;
    for (let i = 0; i < 200; i++) {
      const r = rollLoot(k);
      fine &&= r.items.every((s) => allowed.has(s.kind) && s.n > 0);
      fine &&= r.gold >= MONSTER_DEFS[k].gold[0] && r.gold <= MONSTER_DEFS[k].gold[1];
    }
    ok(fine, `${k} drops only what its table says`);
  }
});

section("the ledger of kills", () => {
  KL.resetKills();
  for (let i = 0; i < 7; i++) KL.recordKill("rat");
  KL.recordKill("wolf");
  const kept = JSON.parse(JSON.stringify(KL.killState()));
  KL.resetKills();
  KL.loadKillState(kept);
  ok(KL.killCount("rat") === 7 && KL.killCount("wolf") === 1 && KL.killCount("bat") === 0, "it survives a save");
  KL.loadKillState({ rat: -4, wolf: 3.7, dodo: 5 } as never);
  ok(KL.killCount("rat") === 0 && KL.killCount("wolf") === 3, "nonsense in a save becomes sense");
  KL.resetKills();
});

section("creatures talk", () => {
  resetChat();
  const w = room(20, 9);
  const m = mob(w, "rat", 5, 4);
  for (let t = 0; t < 90 && !bubbleFor(m.id); t += 0.5) tickVoices(w, 0.5, m.x + 32, m.y);
  ok(bubbleFor(m.id)?.text === "Squeak.", "now and then, when somebody is near");
  resetChat();
  m.hp = 1;
  tickVoices(w, 0.1, m.x + 32, m.y);
  ok(bubbleFor(m.id)?.text === "Eeek! Eeek!", "and once as it breaks and runs");
  resetChat();
});

/* ---------------- spells ---------------- */

const [NOVA, CONE, FIELD] = ["nova", "cone", "field"].map((s) => MONSTER_DEFS[CASTER].spells!.find((x) => x.shape === s)!);
const key = (f: readonly { tx: number; ty: number }[]) => f.map((t) => `${t.tx}|${t.ty}`).sort().join();

section("what a spell covers", () => {
  const w = room(21, 21);
  const east = MS.spellFootprint(w, CONE, 10, 10, 14, 10);
  ok(east.length === 10 && east.every((t) => t.tx > 10), "a breath four deep: ten squares, all in front");
  ok([11, 12, 14].map((x) => east.filter((t) => t.tx === x).length).join() === "1,3,3", "it opens to three and stops opening");
  ok(east.find((t) => t.tx === 14)!.delay > east.find((t) => t.tx === 11)!.delay, "and travels outwards");
  ok(MS.spellFootprint(w, CONE, 10, 10, 10, 6).every((t) => t.ty < 10), "aimed north it goes north");
  const diag = MS.spellFootprint(w, CONE, 10, 10, 14, 14);
  ok(diag.every((t) => t.tx > 10 && t.ty > 10) && key(MS.spellFootprint(w, CONE, 10, 10, 14, 13)) === key(diag), "a slant snaps to the diagonal");
  const ring = MS.spellFootprint(w, NOVA, 10, 10, 16, 10);
  ok(ring.length === 8 && ring.every((t) => chebTiles(t.tx, t.ty, 10, 10) === 1), "a roar: the eight squares around the caster");
  const plus = MS.spellFootprint(w, FIELD, 10, 10, 13, 10);
  ok(plus.length === 5 && plus.some((t) => t.tx === 13 && t.ty === 10), "a field: a plus where it was aimed");
  ok(!MS.spellFootprint(w, FIELD, 10, 10, 1, 1).some((t) => t.tx === 0 || t.ty === 0), "walls are never painted");
  const walled = arena(["#######", "#::#::#", "#######"]);
  const line = { ...CONE, shape: "line" as const, depth: 5 };
  ok(key(MS.spellFootprint(walled, line, 1, 1, 5, 1)) === "2|1", "a line stops at the first wall");
});

section("a cast gives a warning, then lands", () => {
  MS.clearMonsterSpells();
  MS.resetMonsterSpellClock();
  clearSpellFx();
  const w = room(21, 21);
  const m = mob(w, CASTER, 10, 10);
  let hits = 0;
  const hurt = () => { hits++; };
  const inIt = { tx: 11, ty: 10, dead: false };
  const wind = MS.windupOf(m, CONE);
  ok(MS.beginCast(w, m, CONE, 13, 10) && MS.isCasting(m), "the caster stands rooted");
  MS.updateMonsterSpells(w, wind * 0.5, inIt, hurt);
  ok(hits === 0 && MS.telegraphTiles(w).length === 10 && spellFxCounts().blasts === 0, "nothing lands yet");
  MS.updateMonsterSpells(w, wind * 0.51, inIt, hurt);
  ok(hits === 1 && !MS.isCasting(m) && spellFxCounts().blasts === 10, "then it does, once, on every square at once");
  MS.beginCast(w, m, CONE, 13, 10);
  MS.updateMonsterSpells(w, wind + 0.01, { tx: 7, ty: 10, dead: false }, hurt);
  ok(hits === 1, "who has stepped out of it takes nothing");
  MS.beginCast(w, m, CONE, 13, 10);
  m.hp = 0;
  MS.updateMonsterSpells(w, wind + 0.01, inIt, hurt);
  ok(hits === 1 && MS.pendingCastCount() === 0, "and a dead caster finishes no spell");
  clearSpellFx();
  MS.clearMonsterSpells();
});

section("a burning field", () => {
  MS.clearMonsterSpells();
  MS.resetMonsterSpellClock();
  clearFields();
  const w = room(21, 21);
  const m = mob(w, CASTER, 10, 10);
  let hits = 0;
  const hurt = () => { hits++; };
  const inIt = { tx: 13, ty: 10, dead: false };
  MS.beginCast(w, m, FIELD, 13, 10);
  MS.updateMonsterSpells(w, MS.windupOf(m, FIELD) + 0.01, inIt, hurt);
  ok(hits === 1 && burningTiles(w).length === 5 && burningTiles(room(5, 5)).length === 0, "it bites at once, on this map only");
  MS.updateMonsterSpells(w, 0.1, inIt, hurt);
  ok(hits === 1, "not again on the next frame");
  MS.updateMonsterSpells(w, 1.1, inIt, hurt);
  ok(hits === 2, "but a second later");
  MS.updateMonsterSpells(w, 1.1, { ...inIt, tx: 5 }, hurt);
  ok(hits === 2, "stepping out of it is enough");
  tickFields(FIELD.fieldS! + 0.1);
  ok(burningTiles(w).length === 0, "and it burns out");
  MS.clearMonsterSpells();
});

section("a caster does not only bite", () => {
  MS.clearMonsterSpells();
  const w = room(21, 21);
  const m = mob(w, CASTER, 10, 10);
  let bites = 0;
  pass(w, 0.05, at(11, 10), () => { bites++; });
  ok(MS.isCasting(m) && key(MS.telegraphTiles(w)) === key(MS.spellFootprint(w, NOVA, 10, 10, 11, 10)), "hugged, it roars first");
  ok(bites === 0 && MS.pendingCastCount() === 1, "and does one thing at a time");
  MS.clearMonsterSpells();
  const lonely = mob(room(21, 21), "spider", 4, 4);
  ok(MONSTER_DEFS[lonely.kind].ranged!.range > 0, "others shoot from afar");
});

section("the Rat King", () => {
  MS.clearMonsterSpells();
  clearSpellFx();
  const king = MONSTER_DEFS.ratKing;
  const [TIDE, DECREE] = king.spells!;
  const w = room(21, 21);
  const m = mob(w, "ratKing", 10, 10);
  ok(!EL.rollElite("ratKing", () => 0), "there is only one of him");
  const swarm = MS.spellFootprint(w, TIDE, 10, 10, 11, 10);
  ok(swarm.length === 24 && swarm.every((t) => chebTiles(t.tx, t.ty, 10, 10) <= 2), "his tide runs two squares out");
  let hits = 0;
  const hurt = () => { hits++; };
  const near = { tx: 12, ty: 10, dead: false };
  MS.beginCast(w, m, TIDE, 12, 10);
  MS.updateMonsterSpells(w, MS.windupOf(m, TIDE) - 0.05, near, hurt);
  ok(hits === 0 && MS.telegraphTiles(w).length === 24, "it is seen coming");
  MS.updateMonsterSpells(w, 0.06, near, hurt);
  ok(hits === 1, "it bites on the eighth frame");
  MS.updateMonsterSpells(w, 0.4, near, hurt);
  ok(hits === 3 && MS.isCasting(m), "and goes on biting whoever stays");
  MS.updateMonsterSpells(w, 0.3, { ...near, tx: 13 }, hurt);
  ok(hits === 3 && MS.isCasting(m) && !MS.telegraphTiles(w).length, "who has left it is safe while he pulls himself together");
  MS.updateMonsterSpells(w, TIDE.restS!, near, hurt);
  ok(hits === 3 && !MS.isCasting(m) && spellFxCounts().blasts === 0, "then he is back, and nothing but his own picture was drawn");
  MS.clearMonsterSpells();
  let first = "";
  const me = at(11, 10);
  for (let t = 0; t < TIDE.firstS! - 0.5; t += 0.1) {
    pass(w, 0.1, me);
    if (MS.isCasting(m) && !first) first = MS.telegraphTiles(w).length === 8 ? "decree" : "tide";
    MS.updateMonsterSpells(w, 0.1, me, () => {});
  }
  ok(first === "decree" && DECREE.firstS! < TIDE.firstS!, "he does not open with the worst he has");
  MS.clearMonsterSpells();
});

section("an archer keeps its distance", () => {
  const w = room(24, 12);
  const m = mob(w, "spider", 10, 6);
  let shots = 0;
  const me = at(8, 6);
  pass(w, 3, me, (_m, ranged) => { if (ranged) shots++; });
  ok(chebTiles(m.tx, m.ty, 8, 6) >= 3 && shots > 0, "it backs off and shoots");
  const p = fighter(8, 6, 30);
  ok(p.hp === p.maxhp, "what a hit does is up to whoever listens");
});
