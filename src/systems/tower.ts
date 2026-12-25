/**
 * The Alchemy Tower: where crystals are bought.
 *
 * The everyday ones (heals, recall, the utility runes) are open to anyone who
 * has the level and, for the first heal, has paid for the recipe once. The
 * elemental line sells only the elements this character has awakened at an
 * altar, and only the tier the tower itself is at.
 */
import type { Cost } from "./building.ts";
import type { ItemKind } from "../items.ts";
import { ELEMENTS, TIER_CODE } from "./elements.ts";
import { active as activeState } from "./playerState.ts";
import type { Element, Tier } from "./elements.ts";

export interface Research {
  id: string;
  name: string;
  desc: string;
  /** One-time material cost to unlock. Empty on the elemental line, which
   *  is paid for in gold — see researchGold. */
  researchCost: Cost;
  /** One-time GOLD cost to unlock, on top of researchCost. */
  researchGold?: number;
  /** The crystal this unlocks for purchase. */
  crystal: ItemKind;
  /** Material cost of one purchase once researched. */
  buyCost: Cost;
  /** Gold cost of one purchase, on top of buyCost. */
  buyGold?: number;
  /** Charges granted per purchase. */
  buyN: number;
  /** Sold without a research step. Recall is the only project like this: the shelf shows it stocked
   *  from the first visit and the price does the gatekeeping. */
  openFromStart?: boolean;
  /** Character level required to BUY this, independent of research. */
  minLevel?: number;
  /** Tier 0..2 for the elemental line; absent on the original crystals. */
  tier?: Tier;
  /** Element, for grouping the tower's project list by colour. */
  element?: Element;
}

/** The lanes THIS character has opened. On PlayerState, not a module Set:
 *  attunement is progress, and progress belongs to a character. */
const attuned = { has: (e: Element) => activeState().attuned.has(e),
                  add: (e: Element) => activeState().attuned.add(e),
                  clear: () => activeState().attuned.clear(),
                  get size() { return activeState().attuned.size; },
                  [Symbol.iterator]: () => activeState().attuned[Symbol.iterator]() };

export function isAttuned(el: Element): boolean {
  return attuned.has(el);
}

export function markAttuned(el: Element): void {
  attuned.add(el);
}

/** Forget every awakened element (tests). */
export function clearAttuned(): void {
  attuned.clear();
}

/** Snapshot for saving. */
export function attunedState(): Element[] {
  return [...attuned];
}

/**
 * This character's own element: the FIRST one they ever awakened. It is what
 * meets an incoming spell, and it stays the same for as long as they live, even
 * after every other one is awake too. Undefined before the first altar.
 */
export function playerElement(): Element | undefined {
  return attunedState()[0];
}

/** Restore from a save (clears any current state first). */
export function loadAttunedState(els: readonly string[] | undefined): void {
  attuned.clear();
  if (els) for (const el of els) if ((ELEMENTS as readonly string[]).includes(el)) attuned.add(el as Element);
}

/** Can this project be researched at all yet? The four originals have no element and are never
 *  gated; everything else waits on its stone. */
export function attunementOk(r: Research): boolean {
  return r.element === undefined || isAttuned(r.element);
}

/** Which tier of the tower a project needs. */
export function towerTierFor(r: Research): 1 | 2 | 3 {
  return r.tier === undefined ? 1 : ((r.tier + 1) as 1 | 2 | 3);
}

/** Is this project buildable given the best tower the player owns? */
export function towerTierOk(r: Research, towerTier: number): boolean {
  return towerTier >= towerTierFor(r);
}

export const RESEARCH: readonly Research[] = [
  {
    id: "life",
    name: "Life Crystals",
    desc: "Restores HP on use.",
    researchCost: {},
    researchGold: 150,
    crystal: "healCrystal",
    buyCost: {},
    buyGold: 80,
    buyN: 10,
  },
  {
    // Recall skips research entirely.
    id: "recall",
    name: "Recall Crystals",
    desc: "Takes you back to your ship.",
    researchCost: {},
    openFromStart: true,
    crystal: "recallCrystal",
    buyCost: {},
    buyGold: 800,
    buyN: 1,
  },
  /* ---------------- The utility crystals ---------------- */
  {
    id: "mending",
    name: "Grand Life Crystals",
    desc: "Heals far more than a Life Crystal. Same cooldown.",
    researchCost: {},
    openFromStart: true,
    minLevel: 35,
    crystal: "healRune",
    buyCost: {},
    buyGold: 400,
    buyN: 5,
  },
  {
    id: "swiftness",
    name: "Acceleration Crystals",
    desc: "Move 35% faster for 20 seconds.",
    researchCost: {},
    openFromStart: true,
    minLevel: 20,
    crystal: "hasteRune",
    buyCost: {},
    buyGold: 500,
    buyN: 3,
  },
  {
    id: "mire",
    name: "Slowdown Crystals",
    desc: "Halves everything within 5 tiles for 5 seconds.",
    researchCost: {},
    openFromStart: true,
    minLevel: 25,
    crystal: "mireRune",
    buyCost: {},
    buyGold: 700,
    buyN: 3,
  },
  {
    id: "aegis",
    name: "Protective Crystals",
    desc: "Cuts damage 40% for 15s, elemental too. 1 per 5 min.",
    researchCost: {},
    openFromStart: true,
    minLevel: 30,
    crystal: "aegisRune",
    buyCost: { essentialGem: 2 },
    buyGold: 900,
    buyN: 3,
  },
  {
    // Gems ration it: gold is something a player eventually has piles of.
    id: "fury",
    name: "Fury Crystals",
    // Short enough to fit the shelf row. The full arithmetic lives in
    // config.ts, which is where somebody retuning it will be looking anyway.
    desc: "3x damage for 20s, then a 5 min burn. 1 per 30 min.",
    researchCost: {},
    openFromStart: true,
    minLevel: 40,
    crystal: "furyRune",
    buyCost: { magicEssence: 3 },
    buyGold: 2500,
    buyN: 1,
  },
];

/** Is the character high enough level to buy this project's charges? */
export function levelOk(r: Research, level: number): boolean {
  return level >= (r.minLevel ?? 1);
}

/* ---------------- The elemental SHELF ---------------- */

export interface Offer {
  id: string;
  element: Element;
  tier: Tier;
  /** The item bought. Its name carries the tier, so no label is needed. */
  crystal: ItemKind;
  desc: string;
  gold: number;
  /** Materials, on top of the gold. Empty for everything but the top shelf. */
  cost: Cost;
  buyN: number;
}

const FORMS = ["Shard", "Burst", "Nova", "Wave", "Arrow", "Rune"] as const;

const FORM_DESC: Readonly<Record<(typeof FORMS)[number], string>> = {
  Shard: "One creature, longest reach.",
  Burst: "Aimed. Select it, then click the square: 25 tiles, everything on them.",
  Nova: "Every tile touching you at once. No aiming, and no safe distance.",
  Wave: "Sixteen tiles the way you are facing, four deep, widening as it goes.",
  Arrow: "Arrowheads that carry the element. They meet resistance, never armour.",
  Rune: "One creature, two Shards and a half, one tile shorter. Cools on the Shard's clock.",
};


/** Gold per batch, by tier and form. Arrows are cheap and bought by the score. */
const PRICE: Readonly<Record<(typeof FORMS)[number], readonly [number, number, number]>> = {
  Shard: [60, 135, 340],
  Burst: [75, 165, 430],
  Nova: [70, 155, 400],
  Wave: [85, 185, 485],
  Arrow: [60, 150, 400],
  Rune: [175, 365, 915],
};

const BATCH: Readonly<Record<(typeof FORMS)[number], readonly [number, number, number]>> = {
  Shard: [10, 8, 6], Burst: [10, 8, 6], Nova: [10, 8, 6], Wave: [10, 8, 6], Arrow: [25, 25, 25],
  // Five, four, three. A Knell is meant to be counted on one hand: the moment
  // you have ten of them it stops being the hit you save for something and
  // becomes the hit you open with, and the Shard has nothing left to do.
  Rune: [5, 4, 3],
};

/** The materials a batch wants on top of its gold. */
function materialsFor(form: (typeof FORMS)[number], tier: Tier): Cost {
  if (form === "Rune") return tier === 0 ? {} : { magicEssence: tier === 1 ? 1 : 2 };
  if (tier === 2 && form === "Wave") return { magicEssence: 1 };
  return {};
}

export const OFFERS: readonly Offer[] = (() => {
  const out: Offer[] = [];
  for (const el of ELEMENTS) {
    for (let t = 0 as Tier; t < 3; t = (t + 1) as Tier) {
      const n = TIER_CODE[el][t];
      for (const f of FORMS) {
        out.push({
          id: `${el}${n}${f}`,
          element: el,
          tier: t,
          crystal: `${el}${n}${f}` as ItemKind,
          desc: FORM_DESC[f],
          gold: PRICE[f][t],
          cost: materialsFor(f, t),
          buyN: BATCH[f][t],
        });
      }
    }
  }
  return out;
})();

export function offerById(id: string): Offer | undefined {
  return OFFERS.find((o) => o.id === id);
}

/** What the shelf shows: nothing at all until the element is attuned, then the five crystals
 *  matching the tower's own tier. */
export function offersFor(el: Element, towerTier: number): readonly Offer[] {
  if (!isAttuned(el)) return [];
  return OFFERS.filter((o) => o.element === el && o.tier === Math.max(1, towerTier) - 1);
}

/** Projects this character has finished. */
const done = { has: (id: string) => activeState().research.has(id),
               add: (id: string) => activeState().research.add(id),
               delete: (id: string) => activeState().research.delete(id),
               clear: () => activeState().research.clear(),
               get size() { return activeState().research.size; },
               [Symbol.iterator]: () => activeState().research[Symbol.iterator]() };

export function isResearched(id: string): boolean {
  if (done.has(id)) return true;
  return RESEARCH.some((r) => r.id === id && r.openFromStart === true);
}

export function markResearched(id: string): void {
  done.add(id);
}

/** Snapshot for saving. */
export function researchState(): string[] {
  return [...done];
}

/** Restore from a save (clears any current state first). */
export function loadResearchState(ids: readonly string[] | undefined): void {
  done.clear();
  if (ids) for (const id of ids) done.add(id);
}

export function researchById(id: string): Research | undefined {
  return RESEARCH.find((r) => r.id === id);
}
