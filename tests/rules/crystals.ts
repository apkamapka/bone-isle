import { ok, section } from "../kit.ts";
import * as CF from "../../src/config.ts";
import * as PL from "../../src/entities/player.ts";
import * as AF from "../../src/gfx/auraFx.ts";
import * as IT from "../../src/items.ts";
import * as BF from "../../src/systems/buffs.ts";
import * as CD from "../../src/systems/cooldowns.ts";
import * as CS from "../../src/systems/crystals.ts";
import * as EL from "../../src/systems/elements.ts";
import * as TW from "../../src/systems/tower.ts";

section("a crystal has its own clock, and its group's", () => {
  const shardAt = (t) =>
    Object.keys(CS.CRYSTAL_SPECS).find((k) => CS.CRYSTAL_SPECS[k].role === "shard" && CS.CRYSTAL_SPECS[k].tier === t);
  const t1Shard = shardAt(0);
  const t3Shard = shardAt(2);
  const t1Burst = Object.keys(CS.CRYSTAL_SPECS).find(
    (k) => CS.CRYSTAL_SPECS[k].role === "burst" && CS.CRYSTAL_SPECS[k].tier === 0,
  );
  ok(!!t1Shard && !!t3Shard && !!t1Burst, "the crystal table names a shard and a burst to test with");
  CD.resetCooldowns();
  ok(CD.isReady(t1Shard), "a fresh crystal is ready");
  CD.startCooldown(t1Shard);
  ok(!CD.isReady(t1Shard), "…casting it locks IT out");
  ok(!CD.isReady(t1Burst), "…and briefly locks the other roles — the one-second wheel");
  CD.tickCooldowns(CF.CRYSTAL_GCD_S + 0.01);
  ok(CD.isReady(t1Burst), "…which a DIFFERENT ROLE clears after one second");
  ok(!CD.isReady(t1Shard), "…while the role just cast is still on its own, longer clock");
  const shardsOfEveryElement = Object.keys(CS.CRYSTAL_SPECS).filter(
    (k) => CS.CRYSTAL_SPECS[k].role === "shard" && CS.CRYSTAL_SPECS[k].tier === 0,
  );
  ok(shardsOfEveryElement.length >= 3, `there really are several shards to stack (${shardsOfEveryElement.length})`);
  CD.resetCooldowns();
  CD.startCooldown(shardsOfEveryElement[0]);
  CD.tickCooldowns(CF.CRYSTAL_GCD_S + 0.01);
  ok(
    shardsOfEveryElement.every((k) => !CD.isReady(k)),
    "…so casting ONE shard cools every shard, whoever gave it to you",
  );
  ok(
    CD.groupOf(shardsOfEveryElement[0]) === CD.groupOf(shardsOfEveryElement[1]),
    "…because the element is decoration and the role is the weapon",
  );
  ok(
    CD.groupOf(t1Shard) !== CD.groupOf(t1Burst),
    "…while a different SHAPE is a different clock, which is the chain worth having",
  );
  ok(CD.groupOf(t3Shard) === CD.groupOf(t1Shard), "…and tier does not split it");
  CD.resetCooldowns();
  CD.startCooldown(t1Shard);
  ok(CD.blockedBy(t1Shard) === "own", "your own clock says: press something else");
  CD.tickCooldowns(0.01);
  ok(CD.blockedBy(t1Burst) === "group", "…the wheel's says: wait a beat");
  ok(
    CF.CRYSTAL_CD_TIER[0] < CF.CRYSTAL_CD_TIER[1] && CF.CRYSTAL_CD_TIER[1] < CF.CRYSTAL_CD_TIER[2],
    `a bigger crystal costs a longer wait (${CF.CRYSTAL_CD_TIER.join("/")}s)`,
  );
  CD.resetCooldowns();
  ok(CD.ownCooldown(t3Shard) > CD.ownCooldown(t1Shard), "…so a t3 is not simply strictly better than a t1");
  CD.resetCooldowns();
  ok(CD.groupOf("healCrystal") !== CD.groupOf(t1Shard), "the Life Crystal is not in the attack group");
  CD.startCooldown(t1Shard);
  ok(CD.isReady("healCrystal"), "…so attacking never blocks a heal");
  CD.resetCooldowns();
  CD.startCooldown("healCrystal");
  ok(CD.isReady(t1Shard), "…and healing never blocks an attack");
  ok(
    CD.cooldownLeft("healCrystal") === CF.HEAL_CRYSTAL_CD_S,
    `…the heal runs on its own ${CF.HEAL_CRYSTAL_CD_S}s clock`,
  );
  ok(CF.HEAL_CRYSTAL_CD_S > CF.CRYSTAL_GCD_S, "…which is slower than the attack wheel, so healing is still a decision");
  CD.resetCooldowns();
  ok(CD.cooldownFrac(t1Shard) === 0, "a ready slot draws no shade");
  CD.startCooldown(t1Shard);
  ok(CD.cooldownFrac(t1Shard) > 0.9, "…a just-cast one is nearly full");
  CD.tickCooldowns(CD.ownCooldown(t1Shard) / 2);
  const half = CD.cooldownFrac(t1Shard);
  ok(half > 0.35 && half < 0.65, `…and drains as it runs (${half.toFixed(2)})`);
  CD.tickCooldowns(99);
  ok(CD.isReady(t1Shard) && CD.cooldownFrac(t1Shard) === 0, "…and clears completely");
  CD.resetCooldowns();
});

section("utility crystals are no weapon", () => {
  ok(
    CS.CRYSTAL_SPECS.healCrystal === undefined && CS.CRYSTAL_SPECS.recallCrystal === undefined,
    "Life and Recall are not in the damage table",
  );
  ok(
    CS.CRYSTAL_KINDS.includes("healCrystal") && CS.CRYSTAL_KINDS.includes("recallCrystal"),
    "…they are the two utility crystals, and still are",
  );
  for (const el of EL.ELEMENTS) {
    const k = `${el}${EL.TIER_CODE[el][0]}Shard`;
    ok(CS.CRYSTAL_SPECS[k] !== undefined, `${k} is still gated by the zone`);
  }
});

section("the tower sells up to its own tier", () => {
  for (const el of EL.ELEMENTS) TW.markAttuned(el);
  for (const tower of [1, 2, 3]) {
    const shelf = TW.offersFor(EL.ELEMENTS[0], tower);
    ok(
      shelf.length > 0 && shelf.every((o) => o.tier <= tower - 1),
      `an Alchemy Tower ${"I".repeat(tower)} sells nothing above tier ${tower}`,
    );
  }
  ok(
    Object.keys(CS.CRYSTAL_SPECS).some((k) => CS.CRYSTAL_SPECS[k].tier === 2),
    "there is a tier above the starting tower to be gated",
  );
});

section("the player's own element is the first one awakened", () => {
  TW.clearAttuned();
  ok(TW.playerElement() === undefined, "nothing attuned yet means no element");
  TW.markAttuned("storm");
  ok(TW.playerElement() === "storm", "the first stone spent sets it");
  TW.markAttuned("fire");
  TW.markAttuned("ice");
  ok(TW.playerElement() === "storm", "…and later stones don't move it — first, not latest");
  TW.clearAttuned();
});

section("the Knell", () => {
  const runes = Object.keys(CS.CRYSTAL_SPECS).filter((k) => CS.CRYSTAL_SPECS[k].role === "rune");
  ok(runes.length === 15, "one Knell per element per tier");
  ok(
    runes.every((k) => !!IT.ITEMS[k]?.crystal),
    "…each one exists as a crystal item",
  );
  ok(
    runes.every((k) => IT.ITEMS[k].name.endsWith(" Knell")),
    "…and reads as a Knell to the player, whatever the id says",
  );
  const shardBase = CS.CRYSTAL_SPECS.fireEmberShard.base;
  const runeBase = CS.CRYSTAL_SPECS.fireEmberRune.base;
  ok(
    runeBase[0] === Math.round(shardBase[0] * 2.4) && runeBase[1] === Math.round(shardBase[1] * 2.4),
    "a Knell is two Shards and a half at both ends of the roll",
  );
  for (const el of EL.ELEMENTS) {
    for (let t = 0; t < 3; t = t + 1) {
      const n = EL.TIER_CODE[el][t];
      const sh = CS.CRYSTAL_SPECS[`${el}${n}Shard`];
      const rn = CS.CRYSTAL_SPECS[`${el}${n}Rune`];
      ok(rn.range === sh.range - 32, `${el} ${n}: the Knell reaches one tile less than the Shard`);
      ok(rn.element === el && rn.tier === t, `${el} ${n}: the Knell carries its own element and tier`);
    }
  }
  ok(CD.groupOf("fireEmberRune") === "shard", "a Knell cools on the Shard's clock, not its own");
  ok(
    CD.groupOf("fireEmberRune") === CD.groupOf("stormTempestShard"),
    "…and shares it across every element, the same way Shards already do",
  );
  CD.resetCooldowns();
  CD.startCooldown("firePyreRune");
  ok(CD.cooldownLeft("iceFrostShard") > 0, "throwing a Knell puts every Shard on cooldown");
  ok(
    CD.cooldownLeft("fireEmberBurst") < CD.cooldownLeft("iceFrostShard"),
    "…while a Burst only waits out the shared wheel",
  );
  CD.resetCooldowns();
  ok(!CS.isAimedCrystal("fireEmberRune"), "a Knell is not aimed at ground — it takes a target");
  const offers = TW.OFFERS.filter((o) => o.id.endsWith("Rune"));
  ok(offers.length === 15, "all fifteen Knells are on the shelf");
  ok(
    offers.every((o) => (o.cost.magicEssence ?? 0) === o.tier),
    "a Knell costs no Essence at tier I, one at tier II and two at tier III",
  );
  ok(
    offers.every((o) => !("essentialGem" in o.cost)),
    "…and none of them costs a Gem any more — the brake is the material, not the gold",
  );
  ok(
    offers.filter((o) => o.tier === 0).every((o) => o.buyN === 5) &&
      offers.filter((o) => o.tier === 1).every((o) => o.buyN === 4) &&
      offers.filter((o) => o.tier === 2).every((o) => o.buyN === 3),
    "five, four, three — a Knell is counted on one hand",
  );
  for (const el of EL.ELEMENTS) {
    const n = EL.TIER_CODE[el][2];
    const rune = TW.offerById(`${el}${n}Rune`);
    const shard = TW.offerById(`${el}${n}Shard`);
    ok(
      rune.gold / rune.buyN > (shard.gold / shard.buyN) * 4,
      `${el}: a Knell costs several times a Shard per charge, before the gems`,
    );
  }
  const essence = TW.OFFERS.filter((o) => o.id.endsWith("Wave") && "magicEssence" in o.cost);
  ok(
    essence.length === 5 && essence.every((o) => o.tier === 2),
    "the Essence still gates exactly the five top-tier Waves among the shaped crystals",
  );
});

section("the utility runes, and Fury's bill", () => {
  const KINDS = ["healRune", "hasteRune", "mireRune", "aegisRune", "furyRune"];
  ok(
    KINDS.every((k) => !!IT.ITEMS[k]?.crystal),
    "all five utility runes exist and are bindable to the hotbar",
  );
  ok(
    KINDS.every((k) => CS.isCrystal(k)),
    "…and all five count as crystals",
  );
  ok(
    KINDS.every((k) => CS.CRYSTAL_SPECS[k] === undefined),
    "…and none of them is in the elemental table, so none is 'offensive'",
  );
  ok(
    CD.groupOf("healRune") === "heal" && CD.familyOf("healRune") === "heal",
    "Mending runs on the Life Crystal's clock",
  );
  CD.resetCooldowns();
  CD.startCooldown("healRune");
  ok(CD.cooldownLeft("healCrystal") > 0, "…so a Mending puts Life on cooldown too");
  ok(CD.cooldownLeft("fireEmberShard") <= 0, "…and costs no attack");
  CD.resetCooldowns();
  ok(
    ["hasteRune", "mireRune", "aegisRune", "furyRune"].every(
      (k) => CD.groupOf(k) === "utility" && CD.familyOf(k) === "utility",
    ),
    "the other four share one utility group of their own",
  );
  CD.startCooldown("hasteRune");
  ok(CD.cooldownLeft("aegisRune") > 0, "…so Swiftness locks out Aegis — no stacking three buffs at once");
  ok(
    CD.cooldownLeft("healRune") <= 0 && CD.cooldownLeft("fireEmberShard") <= 0,
    "…while leaving both the heal and the attack lines alone",
  );
  CD.resetCooldowns();
  const lvl = 40;
  const runeHeal = CF.HEAL_RUNE_BASE + lvl * CF.HEAL_RUNE_PER_LEVEL;
  const crystalHeal = CF.HEAL_CRYSTAL_BASE + lvl * 3;
  ok(runeHeal > crystalHeal * 2.5, "Mending heals far more than a Life Crystal, not a little more");
  const p = PL.createPlayer({ x: 0, y: 0 });
  p.level = 20;
  const plain = PL.playerSpeed(p);
  p.buffs.haste = CF.HASTE_RUNE_S;
  ok(Math.abs(PL.playerSpeed(p) - plain * CF.HASTE_RUNE_MULT) < 0.001, "Swiftness scales the whole speed figure");
  p.buffs.haste = 0;
  ok(PL.playerSpeed(p) === plain, "…and stops the moment it runs out");
  const b = BF.newBuffs();
  ok(BF.furyReady(b), "a fresh character may use a Fury");
  ok(BF.furyMult(b) === 1, "…and is not raging before they do");
  BF.startFury(b, CF.FURY_RUNE_S, CF.FURY_DEBT_S);
  ok(BF.furyMult(b) === CF.FURY_RUNE_MULT, "a Fury triples weapon damage");
  ok(!BF.furyReady(b), "…and cannot be used again while it runs");
  ok(b.furyLock >= CF.FURY_LOCK_S - 0.001, "…and locks the next one out for half an hour");
  let bitesInBurst = 0;
  for (let t = 0; t < CF.FURY_RUNE_S; t += 0.5) bitesInBurst += BF.tickBuffs(b, 0.5);
  ok(bitesInBurst === 0, "nothing burns during the twenty seconds themselves");
  ok(BF.furyMult(b) === 1, "…and the burst ends on time");
  let bites = 0;
  for (let t = 0; t < CF.FURY_DEBT_S + 30; t += 0.5) bites += BF.tickBuffs(b, 0.5);
  ok(
    bites === CF.FURY_DEBT_S / CF.FURY_DEBT_TICK_S,
    `the debt bites exactly ${CF.FURY_DEBT_S / CF.FURY_DEBT_TICK_S} times and then stops`,
  );
  ok(b.debt === 0 && BF.furyMult(b) === 1, "…and leaves nothing running behind it");
  ok(!BF.furyReady(b), "…but the half-hour lock is still counting");
  const b2 = BF.newBuffs();
  BF.startFury(b2, CF.FURY_RUNE_S, CF.FURY_DEBT_S);
  let coarse = 0;
  for (let t = 0; t < CF.FURY_RUNE_S + CF.FURY_DEBT_S + 30; t += 11) coarse += BF.tickBuffs(b2, 11);
  ok(coarse === CF.FURY_DEBT_S / CF.FURY_DEBT_TICK_S, "a backgrounded tab does not make the debt cheaper");
  const maxhp = CF.HP_BASE + CF.HP_PER_LEVEL * lvl;
  const bite = BF.debtBite(maxhp);
  const ticks = CF.FURY_DEBT_S / CF.FURY_DEBT_TICK_S;
  ok(bite * 4 > maxhp, "four bites kill you outright — Fury with an empty bag is suicide");
  const healPerSec = runeHeal / CF.HEAL_CRYSTAL_CD_S;
  ok(healPerSec > (bite / CF.FURY_DEBT_TICK_S) * 2, "…while Mending on its own clock outpaces the drain twice over");
  ok(
    Math.ceil((bite * ticks) / runeHeal) < 40,
    "…so the debt costs under forty Mending Runes to heal off, not hundreds",
  );
  ok(
    KINDS.every((k) => IT.ITEMS[k].name.endsWith(" Crystal")),
    "every one of them reads as a Crystal to the player",
  );
  ok(
    IT.ITEMS.healRune.name === "Grand Life Crystal",
    "…and the big heal names itself after the Life Crystal it outgrows",
  );
  const duel = BF.newBuffs();
  ok(BF.applySlow(duel, CF.MIRE_RUNE_S), "a Slowdown lands on an unhasted player");
  ok(BF.hasteMult(duel) === CF.MIRE_RUNE_MULT, "…and halves their speed");
  BF.startHaste(duel, CF.HASTE_RUNE_S);
  ok(
    duel.slow === 0 && BF.hasteMult(duel) === CF.HASTE_RUNE_MULT,
    "…and an Acceleration BREAKS it outright rather than averaging with it",
  );
  ok(!BF.applySlow(duel, CF.MIRE_RUNE_S), "…and a second Slowdown cannot land while the Acceleration runs");
  duel.haste = 0;
  ok(BF.applySlow(duel, CF.MIRE_RUNE_S), "…but lands again once it lapses");
  BF.clearBuffsOnDeath(duel);
  ok(duel.slow === 0, "death clears a Slowdown like anything else");
  for (const r of TW.RESEARCH) {
    ok(r.desc.length <= 56, `"${r.name}" description fits its row (${r.desc.length} chars)`);
  }
  const showing = BF.newBuffs();
  ok(AF.activeAuras(showing).length === 0, "no effect, no aura");
  showing.aegis = CF.AEGIS_RUNE_S;
  showing.fury = CF.FURY_RUNE_S;
  const both = AF.activeAuras(showing);
  ok(
    both.length === 2 && both.every((a) => a.alpha === 1),
    "Protective and Fury each draw their own aura at full strength",
  );
  showing.aegis = 0.5;
  ok(
    AF.activeAuras(showing).find((a) => a.name === "guard").alpha < 1,
    "…and an aura about to lapse fades rather than cutting out",
  );
  const elemental = Object.keys(IT.ITEMS).filter((k) => IT.ITEMS[k].ammo && IT.ITEMS[k].element);
  ok(elemental.length === 15, "fifteen elemental arrowheads exist");
  ok(
    elemental.every((k) => !!EL.ELEMENT_COLOR[IT.ITEMS[k].element]),
    "…and every one of them has a colour to fly in",
  );
  const b3 = BF.newBuffs();
  ok(BF.aegisCut(b3) === 0, "no Aegis, no cut");
  ok(BF.aegisReady(b3), "…and a fresh character may raise one");
  BF.startAegis(b3, CF.AEGIS_RUNE_S);
  ok(BF.aegisCut(b3) === CF.AEGIS_RUNE_CUT, "Aegis cuts by its constant while it is up");
  ok(!BF.aegisReady(b3), "…and cannot be re-raised on top of itself");
  for (let t = 0; t < CF.AEGIS_RUNE_S + 1; t++) BF.tickBuffs(b3, 1);
  ok(BF.aegisCut(b3) === 0, "it lapses on time");
  ok(!BF.aegisReady(b3), "…and is still locked out well after it lapses");
  for (let t = 0; t < CF.AEGIS_LOCK_S; t++) BF.tickBuffs(b3, 1);
  ok(BF.aegisReady(b3), "…until the five minutes are up");
  ok(
    CF.AEGIS_LOCK_S > CF.AEGIS_RUNE_S * 10,
    "the gap between Aegises dwarfs the Aegis — a defence that is always up is not a decision",
  );
  const b4 = BF.newBuffs();
  BF.startFury(b4, CF.FURY_RUNE_S, CF.FURY_DEBT_S);
  b4.haste = 10;
  b4.aegis = 10;
  BF.clearBuffsOnDeath(b4);
  ok(b4.fury === 0 && b4.debt === 0 && b4.haste === 0 && b4.aegis === 0, "death clears every running effect");
  ok(b4.furyLock > 0, "…but NOT the Fury lock — dying is not the cheap way out of a Fury");
  const b5 = BF.newBuffs();
  BF.startAegis(b5, CF.AEGIS_RUNE_S);
  BF.clearBuffsOnDeath(b5);
  ok(b5.aegis === 0 && b5.aegisLock > 0, "…and the same for Aegis: the ward goes, the lock stays");
  const restored = BF.loadBuffs({ debt: 120, debtTick: 3, furyLock: 900 });
  ok(
    restored.debt === 120 && restored.debtTick === 3 && restored.furyLock === 900,
    "a reload comes back owing the same debt",
  );
  ok(BF.loadBuffs(undefined).debt === 0, "…and an older save comes back with nothing up");
  ok(
    BF.loadBuffs({ debt: -5, haste: NaN }).debt === 0,
    "…and junk in a save file loads as zero rather than as a negative clock",
  );
  const utility = TW.RESEARCH.filter((r) => r.minLevel !== undefined);
  ok(utility.length === 5, "all five are on the OTHER shelf");
  ok(
    utility.every((r) => r.openFromStart === true && TW.isResearched(r.id)),
    "…stocked from the first visit, with no research step",
  );
  ok(
    utility.every((r) => r.element === undefined),
    "…and none of them is in an elemental lane",
  );
  const levels = utility.map((r) => r.minLevel);
  ok(
    new Set(levels).size === 5 && levels.every((l) => l >= 20 && l <= 40),
    "…each behind a different level, spread between 20 and 40",
  );
  const mending = TW.RESEARCH.find((r) => r.id === "mending");
  const furyR = TW.RESEARCH.find((r) => r.id === "fury");
  ok(mending.minLevel < furyR.minLevel, "Mending unlocks before Fury — the antidote first, then the poison");
  const fury = TW.RESEARCH.find((r) => r.id === "fury");
  ok(
    fury.minLevel === 40 && fury.buyCost.magicEssence === 3 && (fury.buyGold ?? 0) >= 2000,
    "Fury is the level-40 one, and it wants three Essences as well as the gold",
  );
  ok(TW.levelOk(fury, 40) && !TW.levelOk(fury, 39), "…and the level gate is exact, not approximate");
  ok(
    utility.every((r) => !TW.levelOk(r, 1)),
    "a level-1 character can buy none of them",
  );
  ok(
    TW.levelOk(
      TW.RESEARCH.find((r) => r.id === "recall"),
      1,
    ),
    "…while Recall, which has no gate, is still open at level 1",
  );
});
