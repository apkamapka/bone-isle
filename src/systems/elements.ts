/** Elements — the third damage channel. */

export type Element = "fire" | "ice" | "earth" | "storm" | "shadow";

export const ELEMENTS: readonly Element[] = ["fire", "ice", "earth", "storm", "shadow"];

/** What standing in a fire costs, and how often: a bite a second. Flat, so it is
 *  a real cost to a beginner and a nuisance to a veteran. */
export const BURN_TICK_S = 1.0;
export const BURN_DMG: readonly [number, number] = [6, 12];

/** What the player reads. Three of these differ from their id: `ice`, `storm` and `shadow` are
 *  frozen, because they build item ids, saves and icon names, while the player reads Water,
 *  Lightning and Wind. */
export const ELEMENT_LABEL: Readonly<Record<Element, string>> = {
  fire: "Fire",
  ice: "Water",
  earth: "Earth",
  storm: "Lightning",
  shadow: "Wind",
};

/** Float-text and projectile colours, on the game's existing ramp. */
export const ELEMENT_COLOR: Readonly<Record<Element, string>> = {
  fire: "#ff8a3a",
  ice: "#7cd4ff",
  earth: "#8ab661",
  storm: "#ffce4a",
  shadow: "#b58aff",
};

/** The words that build item ids: `shadow` + `Gloom` + `Shard` is the key `shadowGloomShard`, in
 *  saves and in picture names. Never rename them; what the player reads is the item's `name`. */
export const TIER_CODE: Readonly<Record<Element, readonly [string, string, string]>> = {
  fire: ["Ember", "Flame", "Pyre"],
  ice: ["Frost", "Rime", "Glacier"],
  earth: ["Loam", "Stone", "Bedrock"],
  storm: ["Spark", "Bolt", "Tempest"],
  shadow: ["Gloom", "Umbra", "Eclipse"],
};

/** Tier of a crystal. Roman numerals in the fiction, 0..2 in the code. */
export type Tier = 0 | 1 | 2;

/** Damage multiplier per tier. Each step slightly more than doubles, which is what makes a tower
 *  upgrade feel like an upgrade rather than a percentage. */
export const TIER_MULT: readonly number[] = [1.15, 2.53, 5.52];

/** Resistance, as a multiplier on incoming elemental damage. < 1 the creature shrugs it off = 1
 *  ordinary flesh > 1 a weakness worth exploiting Anything absent is 1 — resistances are the
 *  exception, not the rule, or the player ends up carrying five pouches and consulting a table
 *  before a fight. */
export type Resistances = Partial<Record<Element, number>>;

export function resistanceOf(res: Resistances | undefined, el: Element): number {
  return res?.[el] ?? 1;
}

/** One crystal's damage: roll(base) * tierMult * (1 + level / LEVEL_SCALE) * resistance. */
export const CRYSTAL_LEVEL_SCALE = 50;

export function crystalDamage(
  base: readonly [number, number],
  tier: Tier,
  level: number,
  res: Resistances | undefined,
  el: Element,
): number {
  const roll = base[0] + Math.random() * (base[1] - base[0]);
  const dmg = roll * TIER_MULT[tier] * (1 + level / CRYSTAL_LEVEL_SCALE) * resistanceOf(res, el);
  return Math.max(1, Math.round(dmg));
}

/** One ring across all five elements, for every hit that carries an element and meets something
 *  that has one: each beats the next and loses to the one before. */
export const ELEMENT_RING: readonly Element[] = ["fire", "shadow", "storm", "earth", "ice"];

const ELEMENT_EDGE_PCT = 0.1;

function buildElementEdge(ring: readonly Element[]): Readonly<Record<Element, Resistances>> {
  const table = {} as Record<Element, Resistances>;
  ring.forEach((el, i) => {
    const beats = ring[(i + 1) % ring.length];
    const losesTo = ring[(i - 1 + ring.length) % ring.length];
    const row: Resistances = {};
    row[beats] = 1 + ELEMENT_EDGE_PCT;
    row[losesTo] = 1 - ELEMENT_EDGE_PCT;
    row[el] = 1 - ELEMENT_EDGE_PCT; // mirror match: same element resists itself too
    table[el] = row;
  });
  return table;
}

/** el → its one +10% matchup, its one -10% matchup, and -10% against itself (a mirror match). The
 *  other two elements are absent from the row, which `resistanceOf` reads as 1 — neutral.
 *  Attacker-indexed. */
export const ELEMENT_EDGE: Readonly<Record<Element, Resistances>> = buildElementEdge(ELEMENT_RING);

/** Outgoing damage multiplier for one hit of element `attacker` landing on something whose own
 *  element is `defender` — a player's crystal on another player, a monster's spell on a player, a
 *  field under a player's feet. */
export function elementEdgeMultiplier(
  attacker: Element | undefined, defender: Element | undefined,
): number {
  if (!attacker || !defender) return 1;
  return resistanceOf(ELEMENT_EDGE[attacker], defender);
}

/** The flip side of ELEMENT_EDGE: not "what does X do when attacking" but "what does X suffer,
 *  across every possible incoming element" — the shape `MonsterDef.resist` already expects. */
export function elementDefenseProfile(identity: Element): Resistances {
  const profile: Resistances = {};
  for (const el of ELEMENTS) {
    const m = elementEdgeMultiplier(el, identity);
    if (m !== 1) profile[el] = m;
  }
  return profile;
}
