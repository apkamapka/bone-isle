/** The inventory: what an item is, and everything a bag of them can do.
 *  The items themselves are content (content/items.ts). */
import { BAG_SIZE, CORPSE_SLOTS, STASH_SIZE } from "./config.ts";
import { ITEMS, SETS, type ItemKind, type SetKey, type Recipe } from "./content/items.ts";
import type { Element } from "./systems/elements.ts";

export { ITEMS, SETS };
export { RECIPES } from "./content/recipes.ts";
export type { ItemKind, SetKey, Recipe };

export type EqSlot = "head" | "body" | "legs" | "boots" | "weapon" | "shield" | "ring" | "amulet";

export interface GearStats {
  /** Attack value. */
  atk?: number;
  /** Armor on worn pieces, the block value on a shield or a weapon. */
  def?: number;
  /** Extra guard, added to the block. */
  defBonus?: number;
  speed?: number;
  maxhp?: number;
  /** Extra points of Distance Fighting. */
  dist?: number;
}

export interface ItemDef {
  name: string;
  stack: number;
  /** Base worth in gold; shops buy at half of it and sell at double. */
  value: number;
  /** Weight of one, in oz. */
  weight: number;
  slot?: EqSlot;
  gear?: GearStats;
  /** The matched set it belongs to. */
  set?: string;
  /** Seconds of regeneration it feeds you. */
  food?: number;
  /** HP it restores at once. */
  heal?: number;
  crystal?: true;
  element?: Element;
  bow?: { range: number; power: number };
  ammo?: { dmg: number };
  /** Practice ammo: the archery range only. */
  practice?: true;
  /** The Amulet of Loss: saves worn gear from a player's hands, once. */
  deathProtect?: true;
  /** The next death costs half as much. */
  blessing?: true;
  pack?: { slots: number };
  /** Worth of one, in gold pieces. */
  coin?: number;
  /** A part of a creature the forge cuts gems from. */
  trophy?: true;
  /** What the furnace makes of it: tier and line (systems/smelt.ts). */
  smelt?: readonly [tier: number, line: "human" | "beast"];
  /** It stays with the character: never dropped, stored away or lost on death. */
  bound?: true;
  /** A scrap of the sea map; which piece it belongs to is in content/sea.ts. */
  scrap?: true;
  testLevel?: number;
  testSkill?: number;
}

/** Does a click on it use it up? */
export function isUsable(kind: ItemKind): boolean {
  const d: ItemDef = ITEMS[kind];
  return !!(d.heal || d.food || d.crystal || d.blessing || d.scrap || d.testLevel || d.testSkill);
}

/** The four pieces a set is made of. */
export const SET_SLOTS = ["head", "body", "legs", "boots"] as const;

const setOf = (kind: ItemKind | null): SetKey | undefined =>
  (kind ? ITEMS[kind].set as SetKey | undefined : undefined);

/** The set worn complete, if one is. */
export function completeSet(eq: Equipment): SetKey | undefined {
  const first = setOf(eq.head);
  return first && SET_SLOTS.every((slot) => setOf(eq[slot]) === first) ? first : undefined;
}

/** Armor a complete set adds. */
export function setArmorBonus(eq: Equipment): number {
  const s = completeSet(eq);
  return s ? SETS[s].armor : 0;
}

/** Speed a complete set adds. */
export function setSpeedBonus(eq: Equipment): number {
  const s = completeSet(eq);
  return s ? (SETS[s] as { speed?: number }).speed ?? 0 : 0;
}

/** Weight of `n` of a given item kind, in oz. */
export function itemWeight(kind: ItemKind, n = 1): number {
  return ITEMS[kind].weight * n;
}

/** Total weight of everything in a bag, in oz — nested packs included. */
export function bagWeight(bag: Bag): number {
  let w = 0;
  for (const s of bag) {
    if (!s) continue;
    w += ITEMS[s.kind].weight * s.n;
    if (s.items) w += bagWeight(s.items);
  }
  return w;
}

/** Weight of one stack, counting whatever it is carrying inside. */
export function stackWeight(st: ItemStack): number {
  return ITEMS[st.kind].weight * st.n + (st.items ? bagWeight(st.items) : 0);
}

/** One bag slot: an item kind and how many are stacked there. */
export interface ItemStack {
  kind: ItemKind;
  n: number;
  /** Container items only: the slots inside. Created on demand. */
  items?: Bag;
}

export type Bag = (ItemStack | null)[];

/** The bag of someone wearing no backpack. Frozen, so every `addItem` against it reports that
 *  nothing fitted instead of silently growing a phantom inventory — being bagless has to actually
 *  cost you something. */
export const NO_BAG: Bag = Object.freeze([] as (ItemStack | null)[]) as Bag;
export type Equipment = Record<EqSlot, ItemKind | null>;

export const EQ_SLOT_KEYS: readonly EqSlot[] = [
  "amulet", "head", "ring", "weapon", "body", "shield", "legs", "boots",
];

export function emptyBag(): Bag {
  return new Array<ItemStack | null>(BAG_SIZE).fill(null);
}

/** A container of its own, empty, or null if this kind isn't one. Sizing lives with the item, so a
 *  smaller sack is one catalog entry away. */
export function newContainer(kind: ItemKind): ItemStack | null {
  const slots = ITEMS[kind].pack?.slots;
  if (!slots) return null;
  return { kind, n: 1, items: new Array<ItemStack | null>(slots).fill(null) };
}

/** True when this kind opens as a window rather than just sitting in a slot. */
export function isContainer(kind: ItemKind): boolean {
  return !!ITEMS[kind].pack;
}

/** A container stack's slots, created at the right size on first touch. */
export function contentsOf(st: ItemStack): Bag | null {
  const slots = ITEMS[st.kind].pack?.slots;
  if (!slots) return null;
  if (!st.items) st.items = new Array<ItemStack | null>(slots).fill(null);
  // an older save (or a hand-built stack) may carry the wrong length
  while (st.items.length < slots) st.items.push(null);
  return st.items;
}

/** Every occupied slot in a bag and everything nested inside it. */
export function bagSlotsUsed(bag: Bag): number {
  let n = 0;
  for (const s of bag) {
    if (!s) continue;
    n++;
    if (s.items) n += bagSlotsUsed(s.items);
  }
  return n;
}

/** What one stack costs a container budget: itself plus anything inside it. */
export function stackSlotCost(st: ItemStack): number {
  return 1 + (st.items ? bagSlotsUsed(st.items) : 0);
}
export function emptyStash(size: number = STASH_SIZE): Bag {
  return new Array<ItemStack | null>(size).fill(null);
}

/** A corpse's slots. Same size as a backpack — a body IS a container now. */
export function emptyCorpseBag(): Bag {
  return new Array<ItemStack | null>(CORPSE_SLOTS).fill(null);
}

/** A corpse pre-filled with a roll of loot and its purse. */
export function corpseBag(loot: readonly { kind: ItemKind; n: number }[], gold = 0): Bag {
  const bag = emptyCorpseBag();
  if (gold > 0) giveGold(bag, gold);
  for (const it of loot) addItem(bag, it.kind, it.n);
  return bag;
}
export function emptyEquipment(): Equipment {
  return { head: null, body: null, legs: null, boots: null, weapon: null, shield: null, ring: null, amulet: null };
}

/** Whether the bag has room for `n` more of `kind`, without changing anything. Asked before a
 *  reward is paid, so that it is never lost to a full backpack. */
export function bagRoomFor(bag: Bag, kind: ItemKind, n: number): boolean {
  const def = ITEMS[kind];
  let room = 0;
  for (const s of bag) {
    if (s === null) room += def.stack;
    else if (s.kind === kind && def.stack > 1) room += def.stack - s.n;
    // a pack inside this one is real room too — that is what makes carrying a
    // spare backpack worth the 18 oz
    else if (s.items && bagRoomFor(s.items, kind, n - room)) return true;
    if (room >= n) return true;
  }
  return room >= n;
}

/** Total count of `kind` in the bag AND every pack nested inside it. */
export function bagCount(bag: Bag, kind: ItemKind): number {
  let n = 0;
  for (const s of bag) {
    if (!s) continue;
    if (s.kind === kind) n += s.n;
    if (s.items) n += bagCount(s.items, kind);
  }
  return n;
}

/** Add `n` of `kind` to the bag (fills stacks first, then empty slots). Returns how many did NOT
 *  fit (0 = full success). */
export function addItem(bag: Bag, kind: ItemKind, n: number): number {
  const def = ITEMS[kind];
  let left = n;
  // 1. top up partial stacks here…
  if (def.stack > 1) {
    for (const s of bag) {
      if (left <= 0) break;
      if (s && s.kind === kind && s.n < def.stack) {
        const take = Math.min(def.stack - s.n, left);
        s.n += take;
        left -= take;
      }
    }
  }
  // 2. …then free cells here…
  for (let i = 0; i < bag.length && left > 0; i++) {
    if (bag[i] === null) {
      const take = Math.min(def.stack, left);
      // a container arriving as loose loot still needs slots of its own
      bag[i] = newContainer(kind) ?? { kind, n: take };
      left -= take;
    }
  }
  // 3. …and only then cascade into nested packs. Depth-last is what makes
  // pickup predictable: things land in the bag you are looking at, and only
  // overflow disappears into a sub-pack.
  for (const s of bag) {
    if (left <= 0) break;
    if (s?.items) left = addItem(s.items, kind, left);
  }
  return left;
}

/** Put an existing stack — contents and all — into the first cell that fits. Returns false and
 *  changes nothing when there is no room. */
export function addStack(bag: Bag, st: ItemStack): boolean {
  const def = ITEMS[st.kind];
  // a plain stackable merges the usual way
  if (def.stack > 1 && !st.items) return addItem(bag, st.kind, st.n) === 0;
  for (let i = 0; i < bag.length; i++) {
    if (bag[i] === null) { bag[i] = st; return true; }
  }
  for (const s of bag) {
    if (s?.items && s !== st && addStack(s.items, st)) return true;
  }
  return false;
}

/** Remove `n` of `kind`, but never a container that still has something in it. */
export function removeItemUnpacked(bag: Bag, kind: ItemKind, n: number): boolean {
  if (!ITEMS[kind].pack) return removeItem(bag, kind, n);
  const empties: { arr: Bag; i: number }[] = [];
  const walk = (b: Bag): void => {
    for (let i = 0; i < b.length; i++) {
      const s = b[i];
      if (!s) continue;
      if (s.kind === kind && !(s.items ?? []).some((q) => q !== null)) empties.push({ arr: b, i });
      if (s.items) walk(s.items);
    }
  };
  walk(bag);
  if (empties.length < n) return false;
  for (let k = 0; k < n; k++) empties[k].arr[empties[k].i] = null;
  return true;
}

/** Remove `n` of `kind` from the bag or any pack inside it. */
export function removeItem(bag: Bag, kind: ItemKind, n: number): boolean {
  if (ITEMS[kind].pack) return removeItemUnpacked(bag, kind, n);
  if (bagCount(bag, kind) < n) return false;
  let left = n;
  for (let i = 0; i < bag.length && left > 0; i++) {
    const s = bag[i];
    if (s && s.kind === kind) {
      const take = Math.min(s.n, left);
      s.n -= take;
      left -= take;
      if (s.n <= 0) bag[i] = null;
    }
  }
  // shallow first, then dig — a crafting cost should empty the bag you can
  // see before it starts rummaging through the pack inside it
  for (const s of bag) {
    if (left <= 0) break;
    if (s?.items) {
      const have = bagCount(s.items, kind);
      const take = Math.min(have, left);
      if (take > 0 && removeItem(s.items, kind, take)) left -= take;
    }
  }
  return left === 0;
}

/* ---------------- money ---------------- */

/** The coin kinds, biggest denomination first. Derived from the catalog so a crystal coin is one
 *  entry away from working everywhere. */
export const COIN_KINDS: readonly ItemKind[] = (Object.keys(ITEMS) as ItemKind[])
  .filter((k) => ITEMS[k].coin)
  .sort((a, b) => (ITEMS[b].coin ?? 0) - (ITEMS[a].coin ?? 0));

/** What everything in this bag (and every pack inside it) is worth in gp. */
export function walletValue(bag: Bag): number {
  let gp = 0;
  for (const k of COIN_KINDS) gp += bagCount(bag, k) * (ITEMS[k].coin ?? 0);
  return gp;
}

/** Change coins by hand, anywhere in the bag: `n` platinum minted out of `n` hundred gold, or `n`
 *  platinum broken back into `n` hundred gold. */
export function exchangeCoins(bag: Bag, to: "goldCoin" | "platinumCoin", n: number): boolean {
  if (!Number.isFinite(n) || n <= 0) return false;
  const from: ItemKind = to === "platinumCoin" ? "goldCoin" : "platinumCoin";
  const take = to === "platinumCoin" ? n * 100 : n;
  const give = to === "platinumCoin" ? n : n * 100;
  if (bagCount(bag, from) < take) return false;
  // spend BEFORE receiving, on the copy as well as for real: the hundred gold
  // going out frees the very cell the platinum coming back needs
  const probe = cloneBag(bag);
  if (!removeItem(probe, from, take)) return false;
  if (addItem(probe, to, give) !== 0) return false;
  removeItem(bag, from, take);
  addItem(bag, to, give);
  return true;
}

/** The largest exchange this bag can actually take right now. */
export function maxExchange(bag: Bag, to: "goldCoin" | "platinumCoin", freeOz = Infinity): number {
  const from: ItemKind = to === "platinumCoin" ? "goldCoin" : "platinumCoin";
  const per = to === "platinumCoin" ? 100 : 1;
  let hi = Math.floor(bagCount(bag, from) / per);
  if (to === "goldCoin") {
    const added = ITEMS.goldCoin.weight * 100 - ITEMS.platinumCoin.weight;
    hi = Math.min(hi, added > 0 ? Math.floor(freeOz / added) : hi);
  }
  if (hi <= 0) return 0;
  let lo = 0;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (exchangeCoins(cloneBag(bag), to, mid)) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Room enough to receive `gp` worth of coin, once it is folded up? */
export function walletRoomFor(bag: Bag, gp: number): boolean {
  // measured on a copy, because "can I afford to be paid" must not pay anyone
  const probe = cloneBag(bag);
  return giveGold(probe, gp) === 0;
}

/** Pay coins into a bag, largest denomination first. Returns what would not fit, in gp — normally
 *  zero. */
export function giveGold(bag: Bag, gp: number): number {
  let left = Math.max(0, Math.floor(gp));
  for (const k of COIN_KINDS) {
    if (left <= 0) break;
    const worth = ITEMS[k].coin ?? 1;
    const want = Math.floor(left / worth);
    if (want <= 0) continue;
    const unplaced = addItem(bag, k, want);
    left -= (want - unplaced) * worth;
  }
  return left;
}

/** Take `gp` out of a bag, making change: a platinum coin is broken back into a hundred gold pieces
 *  when the exact coins are not there. Returns false and touches nothing when the bag is not worth
 *  that much. */
export function takeGold(bag: Bag, gp: number): boolean {
  const want = Math.max(0, Math.floor(gp));
  if (want === 0) return true;
  if (walletValue(bag) < want) return false;
  let left = want;
  // spend the small coins first, so change is only made when it must be
  for (let i = COIN_KINDS.length - 1; i >= 0 && left > 0; i--) {
    const k = COIN_KINDS[i];
    const worth = ITEMS[k].coin ?? 1;
    const spend = Math.min(bagCount(bag, k), Math.floor(left / worth));
    if (spend > 0) { removeItem(bag, k, spend); left -= spend * worth; }
  }
  // whatever is left needs a big coin broken open
  for (let i = 0; i < COIN_KINDS.length && left > 0; i++) {
    const k = COIN_KINDS[i];
    const worth = ITEMS[k].coin ?? 1;
    if (worth <= left || bagCount(bag, k) === 0) continue;
    removeItem(bag, k, 1);
    left = giveGold(bag, worth - left) === 0 ? 0 : left;
  }
  return left === 0;
}

/** A deep copy — used to ask "would this fit?" without moving anything. */
export function cloneBag(bag: Bag): Bag {
  return bag.map((s) => (s ? { kind: s.kind, n: s.n, ...(s.items ? { items: cloneBag(s.items) } : {}) } : null));
}

/** Total gp across several bags (backpack + every storage chest). */
export function walletAcross(bags: readonly Bag[]): number {
  let gp = 0;
  for (const b of bags) gp += walletValue(b);
  return gp;
}

/** Spend `gp` across several bags in order. All-or-nothing. */
export function takeGoldAcross(bags: readonly Bag[], gp: number): boolean {
  if (walletAcross(bags) < gp) return false;
  let left = gp;
  for (const b of bags) {
    if (left <= 0) break;
    const have = Math.min(walletValue(b), left);
    if (have > 0 && takeGold(b, have)) left -= have;
  }
  return left === 0;
}

/** Total count of `kind` across several bags (e.g. backpack + storage chest). */
export function countAcross(bags: readonly Bag[], kind: ItemKind): number {
  let n = 0;
  for (const b of bags) n += bagCount(b, kind);
  return n;
}

/** Remove `n` of `kind` spread across several bags, in order (backpack first, then stash). Returns
 *  true only if the combined total was enough. */
export function removeAcross(bags: readonly Bag[], kind: ItemKind, n: number): boolean {
  if (countAcross(bags, kind) < n) return false;
  let left = n;
  for (const b of bags) {
    if (left <= 0) break;
    const have = bagCount(b, kind);
    const take = Math.min(have, left);
    if (take > 0 && removeItem(b, kind, take)) left -= take;
  }
  // a container kind can be counted but refused (a full pack is not spendable),
  // so report what actually happened rather than what the count promised
  return left === 0;
}

/** The bow stats of the equipped weapon, or null if it isn't a bow. */
export function equippedBow(eq: Equipment): { range: number; power: number } | null {
  const w = eq.weapon;
  return w ? ITEMS[w].bow ?? null : null;
}

/** Every kind that can be loaded into the Ammo slot, in a stable display order: the two plain
 *  shafts first, then the elemental arrows in registry order. Practice arrows are deliberately
 *  excluded — they never fire at monsters. */
export const AMMO_KINDS: readonly ItemKind[] = (Object.keys(ITEMS) as ItemKind[])
  .filter((k) => ITEMS[k].ammo && !ITEMS[k].practice);

/** Pick the best COMBAT arrow kind present in the bag, or null if none. "Best" = highest ammo
 *  damage among kinds you actually carry. */
export function bestArrow(bag: Bag): ItemKind | null {
  let best: ItemKind | null = null;
  let bestDmg = -1;
  for (const kind of AMMO_KINDS) {
    const def = ITEMS[kind].ammo;
    if (def && bagCount(bag, kind) > 0 && def.dmg > bestDmg) { best = kind; bestDmg = def.dmg; }
  }
  return best;
}

/** The arrow a bow actually fires: the player's chosen kind while they still carry it, otherwise
 *  the best thing left in the bag. */
export function activeArrow(bag: Bag, pick: ItemKind | null): ItemKind | null {
  if (pick && bagCount(bag, pick) > 0) return pick;
  return bestArrow(bag);
}

/** Next ammo kind to select when the Ammo slot is clicked: cycles through the kinds actually
 *  carried, so the list is short even though the registry is long. Returns null when the bag holds
 *  no ammo at all. */
export function cycleArrow(bag: Bag, pick: ItemKind | null): ItemKind | null {
  const carried = AMMO_KINDS.filter((k) => bagCount(bag, k) > 0);
  if (!carried.length) return null;
  const i = pick ? carried.indexOf(pick) : -1;
  return carried[(i + 1) % carried.length];
}

/** Arrow pick when shooting the Archery Range: training arrows first (that's what they're for —
 *  save the real ammo), falling back to combat arrows so a hunter without practice shafts can still
 *  use the butt. */
export function bestPracticeArrow(bag: Bag, pick: ItemKind | null = null): ItemKind | null {
  if (bagCount(bag, "trainingArrow") > 0) return "trainingArrow";
  return activeArrow(bag, pick);
}

/** Sum a gear stat across all equipped items. */
export function gearStat(eq: Equipment, key: keyof GearStats): number {
  let v = 0;
  for (const slot of Object.keys(eq) as EqSlot[]) {
    const k = eq[slot];
    if (k) v += ITEMS[k].gear?.[key] ?? 0;
  }
  return v;
}

/** Like gearStat, but summed over the given slots only. Lets combat split
 *  defense into its shield part (blockable) and its armor part (always on). */
export function gearStatOf(eq: Equipment, key: keyof GearStats, slots: readonly EqSlot[]): number {
  let v = 0;
  for (const slot of slots) {
    const k = eq[slot];
    if (k) v += ITEMS[k].gear?.[key] ?? 0;
  }
  return v;
}


export function canCraft(bag: Bag, r: Recipe): boolean {
  return (Object.entries(r.cost) as [ItemKind, number][]).every(([k, v]) => bagCount(bag, k) >= v);
}
export function craft(bag: Bag, r: Recipe): boolean {
  if (!canCraft(bag, r)) return false;
  if (addItem(bag, r.out, r.outN ?? 1) > 0) return false; // bag full — don't consume
  for (const [k, v] of Object.entries(r.cost) as [ItemKind, number][]) removeItem(bag, k, v);
  return true;
}

/** Can this recipe be paid for using several bags combined (backpack + chest)? */
export function canCraftAcross(bags: readonly Bag[], r: Recipe): boolean {
  return (Object.entries(r.cost) as [ItemKind, number][]).every(([k, v]) => countAcross(bags, k) >= v);
}
/** Craft drawing materials from several bags (backpack first, then chest). The output always lands
 *  in bags[0] (the backpack). Returns false without spending anything if the materials are short or
 *  the backpack can't hold the result. */
export function craftAcross(bags: readonly Bag[], r: Recipe): boolean {
  if (!canCraftAcross(bags, r)) return false;
  if (addItem(bags[0], r.out, r.outN ?? 1) > 0) return false;
  for (const [k, v] of Object.entries(r.cost) as [ItemKind, number][]) removeAcross(bags, k, v);
  return true;
}

/** Merge duplicate partial stacks of the same kind into as few slots as possible (up to each item's
 *  stack limit), leaving freed slots null. */
export function compactBag(bag: Bag): void {
  // Containers are not merged: they are objects with contents.
  const total = new Map<ItemKind, number>();
  const order: ItemKind[] = [];
  const kept: ItemStack[] = [];
  for (const s of bag) {
    if (!s) continue;
    if (s.items || ITEMS[s.kind].stack === 1) { kept.push(s); continue; }
    if (!total.has(s.kind)) order.push(s.kind);
    total.set(s.kind, (total.get(s.kind) ?? 0) + s.n);
  }
  bag.fill(null);
  for (const kind of order) addItem(bag, kind, total.get(kind) ?? 0);
  for (const st of kept) {
    const i = bag.indexOf(null);
    if (i >= 0) bag[i] = st;
  }
  for (const s of bag) if (s?.items) compactBag(s.items);
}

/** Human-readable stat lines for the Look / inspect popup. */
export function itemInfoLines(kind: ItemKind, st?: ItemStack | null): string[] {
  const d = ITEMS[kind];
  const lines: string[] = [];
  if (d.slot) lines.push(`Slot: ${d.slot}`);
  if (d.bow) lines.push(`Ranged weapon (two-handed)`, `Attack ${d.bow.power} · Range ${d.bow.range}`);
  if (d.ammo && d.practice) lines.push(`Practice ammo — Archery Range only`);
  else if (d.ammo) lines.push(`Ammo · Attack ${d.ammo.dmg}`);
  if (d.food) lines.push(`Feeds you for ${d.food}s`);
  if (d.gear?.atk) lines.push(`Attack +${d.gear.atk}`);
  if (d.gear?.def) {
    // The same number means two different things depending on where it sits, and hiding that would
    // make gear choices unreadable: worn pieces stack into armor, while a shield and a weapon
    // compete for one guard pool and only the larger of the two is ever consulted.
    const handHeld = d.slot === "shield" || d.slot === "weapon";
    // A weapon can carry BOTH numbers at once (its own hand-held Defense, and the small always-on
    // defBonus that stacks even behind a shield).
    if (handHeld && d.gear.defBonus) lines.push(`Defense ${d.gear.def} +${d.gear.defBonus}`);
    else lines.push(handHeld ? `Defense ${d.gear.def}` : `Armor +${d.gear.def}`);
  } else if (d.gear?.defBonus) {
    lines.push(`Defense +${d.gear.defBonus}`);
  }
  if (d.gear?.speed) lines.push(`Speed +${d.gear.speed}`);
  if (d.gear?.dist) lines.push(`Distance +${d.gear.dist}`);
  if (d.gear?.maxhp) lines.push(`Max HP +${d.gear.maxhp}`);
  if (d.crystal) lines.push(`Charge item (1 use per unit)`);
  if (d.deathProtect) lines.push(`Saves worn gear when a player kills you`, `(one use — the amulet shatters)`);
  if (d.blessing) lines.push(`Use it: your next death costs`, `half the experience (one at a time)`);
  if (d.pack) {
    const held = st?.items ?? null;
    const used = held ? held.filter((q) => q !== null).length : null;
    lines.push(`Container — ${used !== null ? `${used}/` : ""}${d.pack.slots} slots`);
    lines.push(held && used ? `Open it to see inside` : `Empty — open it to fill it`);
  }
  if (d.scrap) lines.push(`Use it: it goes onto your sea map`);
  if (d.testLevel) lines.push(`TEST: +${d.testLevel} level${d.testLevel > 1 ? "s" : ""}`);
  if (d.testSkill) lines.push(`TEST: +${d.testSkill} to every skill`);
  if (d.heal) lines.push(`Restores ${d.heal} HP`);
  const inside = st?.items ? bagWeight(st.items) : 0;
  if (inside > 0) {
    lines.push(`Weight ${Math.round(d.weight + inside)} oz (${d.weight} empty + ${Math.round(inside)} inside)`);
  } else {
    lines.push(`Weight ${d.weight} oz`);
  }
  return lines;
}
/** "90 Gold Coins", and "Gold Coin" for a single one. Wood, bones and the like stay as they are. */
export function amount(kind: ItemKind, n: number): string {
  const { name } = ITEMS[kind];
  const many = /(Coin|Crystal|Shard|Burst|Wave|Nova|Knell|Arrow|Potion|Scroll|Ring|Gem|Key|Mushroom|Toadstone|Wing|Tusk|Claw|Tail|Sting|Skin|Backpack)$/;
  return n > 1 ? `${n} ${name}${many.test(name) ? "s" : ""}` : name;
}

export function recipeCostText(r: Recipe): string {
  const parts = (Object.entries(r.cost) as [ItemKind, number][])
    .map(([k, v]) => (v > 1 ? amount(k, v) : `1 ${ITEMS[k].name}`));
  if (r.gold) parts.push(`${r.gold} gold`);
  const out = parts.join(" + ");
  return (r.outN ?? 1) > 1 ? `${out}  →  x${r.outN}` : out;
}

/* ---------------- things that stay with their owner ---------------- */

/** Is this, or anything packed inside it, bound to the character? */
export function carriesBound(st: ItemStack): boolean {
  return ITEMS[st.kind].bound === true || (st.items?.some((s) => s !== null && carriesBound(s)) ?? false);
}

/** Take every bound thing out of a pack, however deep, and hand it back. */
export function extractBound(pack: ItemStack): ItemStack[] {
  const out: ItemStack[] = [];
  pack.items?.forEach((s, i, slots) => {
    if (!s) return;
    if (ITEMS[s.kind].bound) {
      out.push(s);
      slots[i] = null;
    } else {
      out.push(...extractBound(s));
    }
  });
  return out;
}
