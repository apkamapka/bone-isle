import { ok, section } from "../kit.ts";
import { fighter, mob, pass, room, withDice } from "../arena.ts";
import * as cfg from "../../src/config.ts";
import { MONSTER_DEFS } from "../../src/content/monsters.ts";
import { refreshDerived } from "../../src/entities/player.ts";
import * as items from "../../src/items.ts";
import { hitDelay } from "../../src/systems/anims.ts";
import { clearBlows, pendingBlows, tickBlows } from "../../src/systems/blows.ts";
import {
  applyMonsterArmor, hurtPlayer, landMelee, playerAttack, playerShoot, resetShieldWindow,
} from "../../src/systems/combat.ts";
import * as sk from "../../src/systems/skills.ts";
import { resetSkills, skills } from "../../src/systems/skills.ts";
import * as st from "../../src/systems/stance.ts";

section("a blow lands when the blade gets there", () => {
  resetSkills();
  clearBlows();
  const w = room(12, 9);
  const p = fighter(3, 4, 20, { weapon: "testSword2" });
  const m = mob(w, "wolf", 4, 4);
  withDice(0.99, () => {
    playerAttack(w, p, m);
    ok(m.hp === m.maxhp && pendingBlows() === 1, "nothing happens as the arm goes up");
    tickBlows(w, hitDelay("attack") - 0.01);
    ok(m.hp === m.maxhp, "nor a moment before the third frame");
    tickBlows(w, 0.02);
    ok(m.hp < m.maxhp && m.aggroT > 0, "then it is felt, and it provokes");
  });
  playerAttack(w, p, m);
  p.dead = true;
  const hp = m.hp;
  tickBlows(w, 1);
  ok(m.hp === hp, "the dead do not finish a swing");
  p.dead = false;
  playerAttack(w, p, m);
  tickBlows(room(5, 5), 1);
  ok(m.hp === hp && pendingBlows() === 0, "and a blow on a map the player has left is forgotten");
});

section("an arrow flies", () => {
  resetSkills();
  clearBlows();
  const w = room(20, 9);
  const p = fighter(3, 4, 20, { weapon: "testBow2" });
  const had = items.bagCount(p.bag, "arrow");
  const m = mob(w, "wolf", 8, 4);
  withDice(0, () => {
    ok(playerShoot(w, p, m, "arrow") && items.bagCount(p.bag, "arrow") === had - 1, "it leaves the quiver at once");
    tickBlows(w, hitDelay("shoot") - 0.01);
    ok(w.shots.length === 0, "it leaves the bow on the fifth frame");
    tickBlows(w, 0.02);
    ok(w.shots.length === 1 && m.aggroT === 0, "then it is in the air");
    tickBlows(w, 2);
    ok(m.aggroT === cfg.MONSTER_AGGRO_HIT_S, "and provokes when it arrives, hit or miss");
  });
  ok(!playerShoot(w, fighter(3, 4, 20, { weapon: "testBow2" }), m, "steelArrow"), "no arrow, no shot");
});

section("what a weapon does", () => {
  const mk = (lv: number, weapon?: "testSword2" | "testSword3") => fighter(1, 1, lv, weapon ? { weapon } : {});
  resetSkills();
  st.resetStance();
  ok(Math.abs(sk.levelFactor(0) - 1) < 1e-9 && Math.abs(sk.levelFactor(100) - 2) < 1e-9, "a hundred levels double it");
  skills.sword.lv = 10;
  const green = sk.attackPower(25, mk(25, "testSword2").eq);
  skills.sword.lv = 100;
  const trained = sk.attackPower(25, mk(25, "testSword2").eq);
  ok(trained / green > 6, `skill 10 to 100 multiplies damage ${(trained / green).toFixed(1)} times`);
  resetSkills();
  ok(sk.attackPower(25, mk(25).eq) >= 1, "bare fists still hit");
  skills.sword.lv = 60;
  const one = sk.mastery("sword");
  ok(Math.abs(one - (1 + 50 / cfg.MASTERY_DIVISOR)) < 1e-9, "a specialist earns the mastery bonus");
  skills.dist.lv = 60;
  ok(sk.mastery("sword") === 1, "a jack of both trades does not");
  skills.dist.lv = 10;
  skills.shield.lv = 100;
  ok(Math.abs(sk.mastery("sword") - one) < 1e-9, "and shielding is not taxed");
  resetSkills();
  const eq = mk(60, "testSword3").eq;
  st.setStance("offensive");
  const off = [sk.attackPower(60, eq), sk.shieldBlockMax({ ...eq, shield: "testShield2" })];
  st.setStance("defensive");
  const def = [sk.attackPower(60, eq), sk.shieldBlockMax({ ...eq, shield: "testShield2" })];
  ok(off[0] > def[0] && def[1] > off[1], "the stance trades damage for blocking");
  st.resetStance();
  ok(st.stance() === "balanced", "a fresh character starts balanced");
});

section("armor and shield", () => {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < 5000; i++) {
    const r = sk.rollArmorReduction(20);
    min = Math.min(min, r);
    max = Math.max(max, r);
  }
  ok(min === 10 && max === 19, `armor 20 takes 10 to 19 off a hit (${min}-${max})`);
  ok(sk.rollArmorReduction(0) === 0 && sk.rollArmorReduction(3) === 1, "none takes nothing");
  resetSkills();
  st.resetStance();
  skills.shield.lv = 60;
  const eq = fighter(1, 1, 1, { shield: "testShield3" }).eq;
  const top = sk.shieldBlockMax(eq);
  let sum = 0;
  let over = false;
  for (let i = 0; i < 5000; i++) {
    const b = sk.rollShieldBlock(eq);
    over ||= b > top + 1e-9 || b < 0;
    sum += b;
  }
  ok(!over && Math.abs(sum / 5000 / top - 0.75) < 0.04, "a shield stops half to all of what it can");
  ok(sk.shieldBlockMax(fighter(1, 1).eq) === 0, "empty hands stop nothing");
  resetSkills();
});

section("a shield answers two attackers a round", () => {
  const w = room(9, 9);
  resetSkills();
  sk.resetBloodHit();
  const p = fighter(4, 4, 1, { shield: "testShield1" });
  p.maxhp = p.hp = 1e6;
  resetShieldWindow();
  for (let i = 0; i < 3; i++) hurtPlayer(w, p, 5);
  ok(skills.shield.pts === 0, "blocking trains nothing until you fight back");
  sk.markBloodHit();
  resetShieldWindow();
  for (let i = 0; i < 3; i++) hurtPlayer(w, p, 200);
  ok(skills.shield.pts === cfg.SHIELD_BLOCK_MAX, "then only the blows it answered count");
  skills.shield.lv = 80;
  p.eq.shield = "testShield3";
  const taken = (engaged: boolean): number => {
    let total = 0;
    for (let i = 0; i < 300; i++) {
      resetShieldWindow();
      if (!engaged) for (let j = 0; j < cfg.SHIELD_BLOCK_MAX; j++) hurtPlayer(w, p, 1);
      const before = p.hp;
      hurtPlayer(w, p, 200);
      total += before - p.hp;
    }
    return total / 300;
  };
  const free = taken(true);
  const third = taken(false);
  ok(third > free + 5, `the third attacker goes past it (${free.toFixed(0)} against ${third.toFixed(0)})`);
  const before = p.hp;
  resetShieldWindow();
  hurtPlayer(w, p, 100, true);
  ok(before - p.hp === 100, "and elements go past everything worn");
  resetSkills();
  resetShieldWindow();
});

section("how much life a level is worth", () => {
  const p = fighter(1, 1);
  for (const [lv, want] of [[1, 95], [8, 200], [25, 455], [50, 830], [100, 1580]]) {
    p.level = lv;
    refreshDerived(p, { maxhp: 0 });
    ok(p.maxhp === want, `level ${lv}: ${want} hp`);
  }
});

section("creatures wear armor too", () => {
  const w = room(9, 9);
  const wolf = mob(w, "wolf", 3, 3);
  const rat = mob(w, "rat", 5, 5);
  ok(applyMonsterArmor(rat, 50) === 50, "a bare one takes the hit whole");
  let low = Infinity;
  for (let i = 0; i < 200; i++) low = Math.min(low, applyMonsterArmor(wolf, 2));
  ok(low === cfg.MIN_DAMAGE_TO_MONSTER, "and armor never eats a hit entirely");
});

section("a creature's blow and its body", () => {
  clearBlows();
  resetSkills();
  const w = room(12, 9);
  const m = mob(w, "wolf", 5, 4);
  const prey = { x: 6 * 32 + 16, y: 4 * 32 + 16, tx: 6, ty: 4, dead: false };
  let hits = 0;
  pass(w, hitDelay("attack") - 0.05, prey, () => { hits++; });
  ok(hits === 0 && m.dir === "right", "it turns to you and its bite takes a moment");
  pass(w, 0.2, prey, () => { hits++; });
  ok(hits === 1, "then it lands, once");
  pass(w, MONSTER_DEFS.wolf.atkRate + 0.1, prey, () => { hits++; });
  ok(hits === 2, "and again at its own pace");

  const p = fighter(6, 4, 50, { weapon: "testSword3" });
  m.hp = 1;
  const before = p.exp;
  withDice(0.5, () => landMelee(w, p, m));
  ok(!w.monsters.includes(m) && p.exp === before + MONSTER_DEFS.wolf.exp, "a kill pays experience");
  const body = w.corpses[0];
  ok(body?.name === "wolf" && body.life === cfg.CORPSE_DECAY_S && body.t === body.life, "and leaves a body");
  ok(w.respawns[0]?.kind === "wolf" && w.respawns[0].guard?.tx === 5, "that comes back to its post");
});

section("the training curve", () => {
  resetSkills();
  ok(skills.sword.lv === 10 && !("speed" in skills), "three skills, all starting at 10");
  const need = [10, 11, 12].map((lv) => sk.skillNeed({ ...skills.sword, lv }));
  ok(need[0] < need[1] && need[1] < need[2], "each level asks for more than the last");
  sk.addSkillXp("sword", need[0], () => {});
  ok(skills.sword.lv === 11, "enough blows raise it");
  resetSkills();
});
