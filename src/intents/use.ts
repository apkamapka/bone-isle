/** Using, wearing and taking off what the player carries. */
import type { Game } from "../game.ts";
import type { EqSlot, ItemKind } from "../items.ts";
import { ITEMS, addItem, removeItem, cycleArrow, exchangeCoins } from "../items.ts";
import { FED_MAX_S, totalExpFor } from "../config.ts";
import { rndi } from "../util.ts";
import { refreshDerived, freeCap } from "../entities/player.ts";
import { hasRole } from "../entities/npcs.ts";
import { grantExp } from "../systems/combat.ts";
import { skills, type SkillKey } from "../systems/skills.ts";
import { isReady, startCooldown } from "../systems/cooldowns.ts";
import { freeSlots, planSwap, refused } from "../systems/loadout.ts";
import { rootOf, type ContainerRef } from "../systems/containers.ts";
import { sound, tone, floatAt, floatSelf } from "../systems/fxEvents.ts";
import { tell, nearNpc } from "./actor.ts";
import { refSlots, refUsable, closeIfEmpty } from "./containers.ts";
import { dropToGround } from "./ground.ts";
import { useScrap } from "./sea.ts";

/** What became of a request to use something. */
export type UseOutcome = "handled" | "move" | "crystal";

/** Use one `kind` — out of the player's own pack, or, for food and drink, out of the body, chest or
 *  floor bag `from` it is lying in. */
export function useItem(g: Game, kind: ItemKind, from?: ContainerRef): UseOutcome {
  const P = g.player;
  const def = ITEMS[kind];
  /* Lying somewhere that is not yours (a body, a chest, the floor) it is eaten in place; out of
   * your own pack, or a pack inside it, it is spent the ordinary way. */
  const outside = !!from && rootOf(from) !== "player";
  const inPlace = outside && !!(def.food || def.heal);
  const spend = (): boolean => {
    if (!inPlace) return removeItem(P.bag, kind, 1);
    const slots = refSlots(g, from);
    if (!slots) return false;
    if (!removeItem(slots, kind, 1)) return false;
    closeIfEmpty(g, from);
    return true;
  };
  if (outside && !inPlace) return "move";
  /* Eaten where it lies, so it has to be within reach where it lies — the
   * same reach every move out of that body or bag is held to. */
  if (inPlace && from && !refUsable(g, from)) { tell(g, "too far away", "#d96a5a"); return "handled"; }

  if (def.crystal) return "crystal";
  if (def.scrap) { useScrap(g, kind); return "handled"; }
  if (def.blessing) {
    /* A blessing. One at a time: a second scroll on a
     * blessed character is refused, and kept, which is also how a player
     * finds out that the first one still holds. */
    if (P.blessed) { tell(g, "you are already blessed", "#c9a6ff"); return "handled"; }
    if (!spend()) return "handled";
    P.blessed = true;
    floatSelf(g.current, P.x, P.y - 44, "blessed", "#c9a6ff");
    sound("reward");
    return "handled";
  }
  if (def.food) {
    // Tibia rule: you can bank at most 20 minutes of fed time — eating past
    // it is refused (and the food is NOT consumed)
    /* Say why: a click refused in silence reads as broken. */
    if (P.fedS + def.food > FED_MAX_S) {
      tell(g, `too full — wait ${Math.ceil((P.fedS + def.food - FED_MAX_S) / 60)} min`, "#e0a06a");
      return "handled";
    }
    if (!spend()) return "handled";
    P.fedS += def.food;
    tell(g, ["Munch.", "Gulp.", "Mmmh."][rndi(0, 2)], "#e8dcc0");
    sound("eat");
    return "handled";
  }
  if (def.testLevel) {
    // TEST item (Level Stone): one level per stone, granted as the exact
    // experience still missing — so the level-up path, its effects and its
    // derived stats all run exactly as they do off a kill.
    if (!removeItem(P.bag, kind, 1)) return "handled";
    const targetLv = P.level + def.testLevel;
    const missing = totalExpFor(targetLv) - (totalExpFor(P.level) + P.exp);
    if (missing > 0) grantExp(g.current, P, missing);
    refreshDerived(P);
    P.hp = P.maxhp;
    tell(g, `TEST +${def.testLevel} level${def.testLevel > 1 ? "s" : ""}`, "#e3b341");
    tone(700, 0.2, "square", 0.06, 160);
    return "handled";
  }
  if (def.testSkill) {
    // TEST item (Skill Stone): three points on every skill already started.
    // A skill you have never used stays at zero — the stone is a shortcut
    // through the grind, not a way to own skills you never trained.
    if (!removeItem(P.bag, kind, 1)) return "handled";
    for (const k of Object.keys(skills) as SkillKey[]) {
      const sk = skills[k];
      if (!sk.active) continue;
      sk.lv += def.testSkill;
      sk.pts = 0;
    }
    refreshDerived(P);
    tell(g, `TEST +${def.testSkill} to every skill`, "#4fb6e0");
    tone(520, 0.2, "square", 0.06, 160);
    return "handled";
  }
  // don't waste a potion charge when already at full health
  if (def.heal && P.hp >= P.maxhp) { tell(g, "full hp", "#7dff9e"); return "handled"; }
  /* Potions run on the healing clock too. */
  if (def.heal && !isReady(kind)) { floatSelf(g.current, P.x, P.y - 44, "still cooling", "#8ab6ff"); return "handled"; }
  if (!spend()) return "handled";
  if (def.heal) {
    startCooldown(kind);
    P.hp = Math.min(P.maxhp, P.hp + def.heal);
    floatAt(g.current, P.x, P.y - 40, `+${def.heal}`, "#7dff9e");
  }
  tone(500, 0.12, "sine", 0.05, 180);
  return "handled";
}

/** Put `kind` on, out of the pack. Whatever it displaces goes back into the pack — a bow takes the
 *  shield off with it, a shield the bow — and the whole thing is refused, with nothing moved, when
 *  there is no room for that. */
export function equipItem(g: Game, kind: ItemKind): void {
  const P = g.player;
  const def = ITEMS[kind];
  const slot = def.slot;
  if (!slot) return;
  /* What comes off, decided before anything moves. */
  const displaced: ItemKind[] = [];
  const prev = P.eq[slot];
  if (prev) displaced.push(prev);
  if (def.bow && P.eq.shield) displaced.push(P.eq.shield);
  if (slot === "shield" && P.eq.weapon && ITEMS[P.eq.weapon].bow) displaced.push(P.eq.weapon);
  if (displaced.length > 1 && freeSlots(P.bag) < displaced.length - 1) {
    tell(g, "no room to stow what comes off", "#d96a5a");
    return;
  }
  if (!removeItem(P.bag, kind, 1)) return;
  // stow a displaced piece into the bag; the room for it was checked above,
  // and the floor stays a last resort for the impossible case
  const stowOrDrop = (k: ItemKind): void => {
    if (addItem(P.bag, k, 1) > 0) dropToGround(g, k, 1);
  };
  P.eq[slot] = kind;
  if (prev) stowOrDrop(prev);
  // Two-handed rule: a bow occupies both hands, so it can't share with a shield.
  if (def.bow && P.eq.shield) { stowOrDrop(P.eq.shield); P.eq.shield = null; }
  if (slot === "shield" && P.eq.weapon && ITEMS[P.eq.weapon].bow) {
    stowOrDrop(P.eq.weapon); P.eq.weapon = null;
  }
  refreshDerived(P);
  tone(420, 0.1, "triangle", 0.05);
}

/** Take off whatever is worn in `slot`, into the pack. */
export function unequip(g: Game, slot: EqSlot): void {
  const P = g.player;
  const cur = P.eq[slot];
  if (!cur) return;
  // worn gear is carried weight already, so moving it into the
  // pack changes nothing on the scales — only room can refuse it
  if (addItem(P.bag, cur, 1) > 0) { tell(g, "bag full"); return; }
  P.eq[slot] = null;
  refreshDerived(P);
  tone(300, 0.08, "triangle", 0.05);
}

/** Load the next kind of arrow the pack holds. */
export function cycleAmmo(g: Game): void {
  const P = g.player;
  const next = cycleArrow(P.bag, P.ammo);
  if (!next) { tell(g, "no ammo to load", "#cfa86a"); return; }
  P.ammo = next;
  tell(g, `ammo: ${ITEMS[next].name}`, "#ffe9a8");
  tone(520, 0.05, "sine", 0.04, 60);
}

/** The one place gold and platinum change into each other: the money changer's counter. */
export function changeCoins(g: Game, to: "goldCoin" | "platinumCoin", n: number): void {
  const P = g.player;
  // only over the money changer's counter, to whoever is standing at it
  if (!nearNpc(g, (q) => hasRole(q, "exchange"))) { tell(g, "too far away", "#d96a5a"); return; }
  if (to === "goldCoin") {
    const added = (ITEMS.goldCoin.weight * 100 - ITEMS.platinumCoin.weight) * n;
    if (added > freeCap(P)) { tell(g, "too heavy", "#d96a5a"); return; }
  }
  if (!exchangeCoins(P.bag, to, n)) { tell(g, "no room in bag", "#d96a5a"); return; }
  tell(g, to === "platinumCoin" ? `+${n} platinum` : `+${n * 100} gold`, "#ffe9a8");
  sound("coins");
}

/** Quick weapon swap: toggles the equipped weapon between a bow and a melee weapon, pulling the
 *  best matching spare from the pack. Reuses the normal equip path so the two-handed bow↔shield
 *  rule and bag stow-away still apply. */
export function swapWeapon(g: Game): void {
  const P = g.player;
  if (P.dead) return;
  const plan = planSwap(P.bag, P.eq.weapon, P.eq.shield);
  if (refused(plan)) {
    if (plan.no === "room") {
      tell(g, "no room to stow the shield", "#e0a06a");
    } else {
      tell(g, plan.toBow ? "no bow in your pack" : "no melee weapon in your pack", "#e0a06a");
    }
    return;
  }
  equipItem(g, plan.weapon); // removes from the tree, equips, stows the previous
  if (plan.shield) equipItem(g, plan.shield);
  tell(g, `equipped ${ITEMS[plan.weapon].name}`, "#b9e07f");
}
