/** Game-wide constants. One place to tune the whole game. */

/** Side of one tile in world pixels, the size every pack is drawn for. */
export const TILE = 32;

/* ---------------------------------------------------------------- *
 *  Screen
 * ---------------------------------------------------------------- */

/**
 * CSS pixels per internal world pixel: the zoom. Larger means closer in and
 * chunkier, and directly sets how much of the island is on screen:
 * visible tiles = viewport / (f * TILE).
 *
 * Desktop stays near 23 x 11 tiles. Phones round in half steps, so a small
 * change of screen never lands on a visibly different amount of world.
 */
export const DESKTOP_ZOOM_DIV = 360;
export const MOBILE_ZOOM_DIV = 440;

export function worldZoom(cw: number, ch: number, mobile: boolean): number {
  const lo = Math.min(cw, ch);
  const cl = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
  return mobile
    ? cl(Math.round((lo / MOBILE_ZOOM_DIV) * 2) / 2, 1, 3)
    : cl(lo / DESKTOP_ZOOM_DIV, 2, 3.2);
}

/** Floor on the internal render buffer (world px): ten by seven and a half
 *  tiles, whatever the window. */
export const MIN_VIEW_W = 10 * TILE;
export const MIN_VIEW_H = 7.5 * TILE;

export const VIEW_W = 30 * TILE;
export const VIEW_H = 20 * TILE;

/* ---------------------------------------------------------------- *
 *  The player
 * ---------------------------------------------------------------- */

/** Walking speed in px/s, and what every level adds. There is no speed skill:
 *  levels are what make a character quick, as in Tibia 8.6. */
export const PLAYER_BASE_SPEED = 93;
export const SPEED_PER_LEVEL = 0.8;

/** Eating banks "fed" seconds, and health only comes back while fed. Past the
 *  cap food is refused with "You are full". */
export const FED_MAX_S = 1200;
export const FED_HP_PER_S = 1;

/** One swing or shot every two seconds. Creatures keep the same beat, so a
 *  duel is blow for blow. */
export const PLAYER_ATTACK_RATE = 2.0;

/** Every shot rolls to hit first: BASE + (Distance - 10) * PER, up to MAX. A
 *  miss still spends the arrow and trains the skill, a hit trains it double. */
export const DIST_HITCHANCE_BASE = 0.60;
export const DIST_HITCHANCE_PER = 0.005;
export const DIST_HITCHANCE_MAX = 0.90;

/**
 * Health: HP_BASE + HP_PER_LEVEL * level, so 95 at level 1 and 455 at 25.
 * HP_PER_LEVEL is the dial for how long fights run. Raise it too far and
 * defense stops mattering, because you survive either way.
 */
export const HP_BASE = 80;
export const HP_PER_LEVEL = 15;
export const PLAYER_BASE_HP = HP_BASE + HP_PER_LEVEL; // level 1

/** Slots in every backpack. A 4x4 grid reads well on a phone. */
export const BAG_SIZE = 16;

/** Slots in a body: a creature's loot lands in it, or a dead player's whole
 *  backpack as one item. */
export const CORPSE_SLOTS = 16;

/* ---------------------------------------------------------------- *
 *  Creatures and bodies
 * ---------------------------------------------------------------- */

/** Seconds until a creature comes back, unless it says otherwise itself. */
export const MONSTER_RESPAWN_S = 90;

/** Master switch: false leaves every map empty, for walking around in peace. */
export const MONSTERS_ENABLED = true;

/** Reach of a blow or a hand, in px: the 8 tiles around you (a diagonal is
 *  about 45) and never one two squares away (64). */
export const MELEE_REACH_PX = 48;

/** A shield blocks at most this many attackers per window; hits from any others
 *  meet worn armor only. It is what makes a swarm dangerous at any skill. */
export const SHIELD_BLOCK_MAX = 2;
export const SHIELD_BLOCK_WINDOW_S = 2;

/** Nothing comes back within this radius of the player; it tries again later. */
export const SPAWN_AVOID_PLAYER_PX = 240;
export const RESPAWN_RETRY_S = 3;

/** How long a creature's body stays on the ground, in seconds. */
export const CORPSE_DECAY_S = 75;

/** How far you may walk from a townsperson before their window closes. Loose,
 *  because they pace: one step of theirs must not shut the shop. */
export const USE_RANGE_PX = 112;

/** The same for things that stand still (chest, forge, tower, a body, a bag on
 *  the floor), in squares: the eight around you and your own. */
export const PANEL_REACH_TILES = 1;

/** Townsfolk shuffle: one square at about a third of a new player's speed, then
 *  a long random pause, so no two of them fall into step. */
export const NPC_WALK_SPEED = 27;
export const NPC_REST_MIN_S = 1.4;
export const NPC_REST_MAX_S = 4.2;

/** How long one stands still after the talk ends. */
export const NPC_TALK_HOLD_S = 2.5;

/** Seconds until a felled tree or a spent rock is back. */
export const TREE_REGROW_S = 90;
export const ROCK_REGROW_S = 120;
/** A crystal in a cave takes its time. */
export const CRYSTAL_REGROW_S = 600;

/* ---------------------------------------------------------------- *
 *  Crystals (used up one charge at a time; there is no mana)
 * ---------------------------------------------------------------- */

/** Life Crystal: HP = BASE + level * PER_LEVEL. */
export const HEAL_CRYSTAL_BASE = 30;
export const HEAL_CRYSTAL_PER_LEVEL = 3;

/** How long an attack crystal waits before it can be cast again, by tier. The
 *  rules around these clocks are in systems/cooldowns.ts. */
export const CRYSTAL_CD_TIER: readonly number[] = [3.0, 3.5, 4.0];

/** Between two different attack crystals. A varied set is what lets a caster
 *  keep up with a sword. */
export const CRYSTAL_GCD_S = 1.0;

/** Healing has a clock of its own, so a heal never costs an attack. Two seconds,
 *  because without mana nothing else holds it back. */
export const HEAL_CRYSTAL_CD_S = 2.0;

/** Mending rune: HP = BASE + level * PER_LEVEL, about two thirds of a bar. */
export const HEAL_RUNE_BASE = 120;
export const HEAL_RUNE_PER_LEVEL = 8;

/** Swiftness: movement speed times MULT. */
export const HASTE_RUNE_S = 20;
export const HASTE_RUNE_MULT = 1.35;

/** Mire: everything within TILES moves at MULT of its speed. Short, so it is a
 *  way out and not a way to kite a pack to death. */
export const MIRE_RUNE_S = 5;
export const MIRE_RUNE_TILES = 5;
export const MIRE_RUNE_MULT = 0.5;

/** Aegis: takes CUT off whatever gets through shield and armor. The lock keeps it
 *  a decision instead of something always on. */
export const AEGIS_RUNE_S = 15;
export const AEGIS_RUNE_CUT = 0.4;
export const AEGIS_LOCK_S = 300;

/**
 * Fury: MULT times weapon damage, then a debt that takes FRAC of the full bar on
 * every tick. Nobody survives that debt standing still; it has to be healed
 * through, which costs about thirty Mending runes. FURY_DEBT_FRAC is the dial:
 * lower it and Fury is free, raise it and no healing keeps up.
 */
export const FURY_RUNE_S = 20;
export const FURY_RUNE_MULT = 3;
export const FURY_DEBT_S = 300;
export const FURY_DEBT_TICK_S = 5;
export const FURY_DEBT_FRAC = 0.30;
/** Between two Furies, in seconds of play. */
export const FURY_LOCK_S = 1800;

/** How long one utility rune locks the others. Mending is not among them: it
 *  runs on the healing clock. */
export const UTILITY_RUNE_CD_S = 4.0;

/* ---------------------------------------------------------------- *
 *  The fight
 *
 *  max hit = attack * skillTerm * levelFactor * mastery * stance
 *  min hit = MIN_HIT_RATIO * max hit
 *
 *  skillTerm   = SKILL_TERM_PER * skill + SKILL_TERM_FLAT
 *  levelFactor = 1 + level / LEVEL_DIVISOR
 *  mastery     = 1 + (this skill - best OTHER weapon skill) / MASTERY_DIVISOR
 *
 *  To tune, touch these first, safest first: MASTERY_DIVISOR,
 *  SHIELD_SKILL_FACTOR, HP_PER_LEVEL, the attack rate.
 * ---------------------------------------------------------------- */

/** Attack of bare fists. A weapon's own attack is added to it. */
export const MELEE_FIST_ATK = 7;

/** A bow takes both hands and eats an arrow per shot. */
export const ARROW_MISS_WARN_S = 1.2;   // between two "no arrows" warnings
export const SHOT_SPEED = 1040;          // px/s the drawn arrow travels

export const MIN_HIT_RATIO = 0.40;

/** About 1.2 at skill 10 and 8.8 at 100: training is worth twice what gear is. */
export const SKILL_TERM_PER = 0.085;    // melee, per point of Sword Fighting
export const SKILL_TERM_PER_DIST = 0.09; // distance runs slightly hotter
export const SKILL_TERM_FLAT = 1 / 3;

/** One level is about 1% more damage. As a multiplier it guarantees that a
 *  low level with a trained-up skill cannot out-damage a high one. */
export const LEVEL_DIVISOR = 100;

/** Rewards sticking to one weapon skill: +8% for 60/10, nothing for 50/50.
 *  Shielding does not count, or defense would be a trap. */
export const MASTERY_DIVISOR = 600;

/** Offensive, balanced, defensive: what you give up in damage comes back in
 *  blocking. */
export const STANCE_ATK = { offensive: 1.0, balanced: 5 / 6, defensive: 0.5 } as const;
export const STANCE_DEF = { offensive: 1.0, balanced: 1.2, defensive: 2.0 } as const;

/** Armor takes off a roll between this share of its rating and all of it. A flat
 *  cut shreds many small hits and barely dents one big one. */
export const ARMOR_MIN_RATIO = 0.5;

/** Shield block: (SKILL_FACTOR * Shielding + FLAT_FACTOR) * the defense in your
 *  hands * stance, rolled from half of that to all of it. */
export const SHIELD_SKILL_FACTOR = 0.015;
export const SHIELD_FLAT_FACTOR = 0.1;

/** Physical damage may end at zero: first the shield, then armor, no floor. A
 *  creature far below your gear cannot scratch you. Elements always get this
 *  much through. */
export const MIN_ELEMENTAL_DAMAGE = 1;

/** A creature always loses at least this, or one with more armor than your
 *  weapon has attack could not be killed at all. */
export const MIN_DAMAGE_TO_MONSTER = 1;

/** How long a blow you landed keeps you "in combat" for training. */
export const BLOOD_HIT_WINDOW_S = 60;

/* ---------------------------------------------------------------- *
 *  What the best gear of a level should carry. Gear multiplies training and
 *  never replaces it, so all three stop at about level 60. The game does not
 *  read these: they are where a new item's numbers come from, and the tests
 *  hold the item table to where they stop.
 * ---------------------------------------------------------------- */

/** Attack with the best weapon, MELEE_FIST_ATK included. */
export function bestWeaponAtk(level: number): number {
  return Math.min(35, 10.5 + 0.41 * level);
}

/** Defense of the best shield. */
export function bestShieldDef(level: number): number {
  return Math.min(20, 1.1 + 0.32 * level);
}

/** Armor of the best full set: head, body, legs and boots together. */
export function bestArmorSet(level: number): number {
  return Math.min(26, 0.4 + 0.43 * level);
}

/* ---------------------------------------------------------------- *
 *  Things on the ground
 * ---------------------------------------------------------------- */

/** How long a dropped item lies there, in seconds. */
export const GROUND_DESPAWN_S = 3600;

/** How far an item can be thrown, in px. It needs a line of sight and a square to
 *  land on, and slides back towards the thrower until it has both. */
export const THROW_RANGE_PX = 240;

/* ---------------------------------------------------------------- *
 *  How creatures hunt
 * ---------------------------------------------------------------- */

/** How far a creature sees. One tile more than the longest bow shoots, so nobody
 *  can shoot at something that never notices. Raise it with a longer bow. */
export const MONSTER_AGGRO_RANGE = 6 * TILE;

/** How far it follows once it has noticed you. The gap keeps one at the edge of
 *  sight from turning back and forth. */
export const MONSTER_AGGRO_HOLD_RANGE = 8 * TILE;

/** How far "attack nearest" looks: at least as far as anything can be chasing
 *  you from, and never off the screen. */
export const TARGET_SEEK_PX = 8 * TILE;

/** How far an idle creature drifts from its post. Wider than it sees, so the
 *  leash never cuts a chase short. */
export const POST_LEASH_PX = 10 * TILE;

/**
 * A creature this many tiles away does nothing at all: nobody can see it and it
 * can see nobody. Well past the edge of any screen, so nobody catches it
 * standing still either.
 */
export const MONSTER_SLEEP_TILES = 24;

/**
 * How long a walker who found no way to where they are going waits before
 * looking again. A creature behind water or behind its own pack has no way to
 * it at all, and searching the whole map for one every frame is what used to
 * make those fights stutter.
 */
export const PATH_RETRY_S = 0.5;

/** After a hit it comes for you this long even from beyond its sight, as long as
 *  nothing stands between you. */
export const MONSTER_AGGRO_HIT_S = 6;

/* ---------------------------------------------------------------- *
 *  Storage, weight, levels, death
 * ---------------------------------------------------------------- */

/** Slots in one Storage Chest. Every chest has its own. */
export const STASH_SIZE = 50;

/** How much a character can carry, in oz. */
export const CAP_BASE = 500;
export const CAP_PER_LEVEL = 12;

/** Experience from `level` to the next one, on Tibia's curve: 100 for 1 to 2,
 *  1600 for 7 to 8. */
export function expNeeded(level: number): number {
  const x = level + 1;
  return 50 * (x * x - 5 * x + 8);
}

/** All the experience it takes to reach `level`. */
export function totalExpFor(level: number): number {
  return Math.round((50 / 3) * (level ** 3 - 6 * level ** 2 + 17 * level - 12));
}

/**
 * What a death costs. Under DEATH_PENALTY_LEVEL only a sliver of the current
 * level. From there on: a share of all experience (which can cost a level) and
 * of every skill, and the backpack stays with the body where you fell, waiting
 * for PLAYER_CORPSE_DECAY_S. Worn gear is safe from monsters: only a death at
 * another player's hands can take it, and the Amulet of Loss saves it even
 * then. You wake up in town.
 */
export const DEATH_PENALTY_LEVEL = 10;
/** Fraction of all experience lost; a blessing halves it. */
export const DEATH_EXP_LOSS = 0.05;
/** Fraction of each skill's current step lost. */
export const DEATH_SKILL_LOSS = 0.05;
/** Chance for each worn piece to drop, in a death to another player. */
export const PVP_EQ_DROP_CHANCE = 0.10;
/** How long your body lies there, in seconds. */
export const PLAYER_CORPSE_DECAY_S = 30 * 60;
