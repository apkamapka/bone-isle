/**
 * The full game snapshot: built and read here, stored in one of two places.
 *
 * A character entered from the list keeps its own save in the database:
 * `saveGame` hands it to net/cloudSave.ts and `loadGame` reads the one the
 * database gave on entry. Where nobody logged in (`npm run dev`, the tests) it
 * is a single localStorage slot.
 *
 * Reading is forgiving on purpose. Maps, items and creatures come and go with
 * every pack, so whatever a save mentions that no longer exists is dropped, and
 * a player whose square is gone stands where that map begins.
 */
import { buildWorlds, depot, populateAll, respawnInTown, zoneText, type Game } from "./game.ts";
import { BAG_SIZE, CORPSE_DECAY_S, GROUND_DESPAWN_S, expNeeded } from "./config.ts";
import { CABIN, HOME, type WorldKey } from "./content/maps.ts";
import { MONSTER_DEFS } from "./content/monsters.ts";
import { createPlayer, refreshDerived } from "./entities/player.ts";
import { feetBlocked, worldSpawn } from "./world/collision.ts";
import { placeWalker } from "./world/grid.ts";
import { nextEntityId } from "./world/entities.ts";
import { pileSpot } from "./world/ground.ts";
import { PLAYER_BODY, type Corpse, type GroundItem, type Structure, type World } from "./world/types.ts";
import {
  canPlaceAt, depotRoom, replaceStructures, STRUCTS, STRUCT_KEYS, CHEST_SLOTS, DEPOT_MAX, type StructKey,
} from "./systems/building.ts";
import { loadCompanion, type CompanionState } from "./systems/companion.ts";
import { loadSea, type SeaState } from "./systems/sea.ts";
import { loadFriends, type Friend } from "./systems/friends.ts";
import { loadBuffs, type Buffs } from "./systems/buffs.ts";
import { researchState, loadResearchState, attunedState, loadAttunedState } from "./systems/tower.ts";
import { taskState, loadTaskState, type TaskSave } from "./systems/tasks.ts";
import { killState, loadKillState, type KillSave } from "./systems/kills.ts";
import { serializeSlots, loadSlots, actionSlotCount, setActionSlotCount, type SlotAction } from "./systems/actions.ts";
import { outfitSave, loadOutfitSave, type OutfitSave } from "./systems/outfit.ts";
import { setActiveBonus } from "./systems/derived.ts";
import { skills, type SkillKey } from "./systems/skills.ts";
import { stance, setStance, STANCES, type Stance } from "./systems/stance.ts";
import { chasing, setChase, safeMode, setSafeMode, active, resetPlayerState } from "./systems/playerState.ts";
import type { Skull } from "./systems/pvp.ts";
import {
  emptyStash, emptyCorpseBag, emptyEquipment, ITEMS, AMMO_KINDS,
  type Bag, type Equipment, type ItemKind, type ItemStack,
} from "./items.ts";
import { online as cloudOnline, record as cloudRecord, enteredSave, SAVE_UNREADABLE } from "./net/cloudSave.ts";

const KEY = "bone-isle-save-v2";
/** What is written today. 21 has the depot in it. */
export const SAVE_V = 21;
/** The oldest that can still be read. Everything before 20 is from the old game
 *  (Bone Isle), whose maps and gear are gone: such a character starts anew. */
export const SAVE_V_FIRST = 20;

interface SaveData {
  v: number;
  current: WorldKey;
  player: {
    x: number; y: number; hp: number;
    level: number; exp: number;
    taskPoints: number; fedS: number; blessed?: boolean;
    buffs: Partial<Buffs>;
    ammo?: string;
    /** The worn backpack, contents nested inside. */
    pack: ItemStack | null;
    eq: Equipment;
  };
  skills: Record<SkillKey, { lv: number; pts: number }>;
  modes: { stance: Stance; chase: boolean; safeMode: boolean };
  pvp: { skull: Skull; t: number; frags: number };
  /** Everything built on the ship, chests with what is in them. */
  home: Structure[];
  /** What is in the depot, up to the last thing in it. */
  depot?: Bag;
  ground: Partial<Record<WorldKey, GroundItem[]>>;
  corpses: Partial<Record<WorldKey, Corpse[]>>;
  /** Fog of war per map: its size, then run lengths starting with "unseen". */
  explored: Partial<Record<WorldKey, string>>;
  research: string[];
  attuned: string[];
  tasks: TaskSave;
  kills: KillSave;
  slots: (SlotAction | null)[];
  slotCount: number;
  outfit: OutfitSave;
  /** One-time chests already emptied. */
  opened: string[];
  /** The sea map, the islands discovered, the ship and its voyage. */
  sea: SeaState;
  companion: CompanionState;
  friends: Friend[];
}

/* ---------------------------------------------------------------- *
 *  Writing
 * ---------------------------------------------------------------- */

function encodeExplored(w: World): string {
  const runs: number[] = [];
  let cur = 0;
  let run = 0;
  for (const seen of w.explored) {
    const v = seen ? 1 : 0;
    if (v === cur) { run++; continue; }
    runs.push(run);
    cur = v;
    run = 1;
  }
  runs.push(run);
  return `${w.w}x${w.h}:${runs.join(",")}`;
}

/** Null when the map has changed its size since: that fog is another place's. */
function decodeExplored(s: string, w: World): Uint8Array | null {
  const [size, runs] = s.split(":");
  if (size !== `${w.w}x${w.h}` || !runs) return null;
  const out = new Uint8Array(w.w * w.h);
  let i = 0;
  let v = 0;
  for (const part of runs.split(",")) {
    const run = Number(part);
    if (!Number.isFinite(run) || run < 0) break;
    if (v) out.fill(1, i, i + run);
    i += run;
    v = v ? 0 : 1;
  }
  return out;
}

/** Whether a stored game exists: an entered character's database save, or the
 *  local slot where nobody logged in. */
export function hasSave(): boolean {
  if (cloudOnline()) return enteredSave() !== null;
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

/** Without the empty places after the last thing in it. */
function kept(bag: Bag): Bag {
  let n = bag.length;
  while (n > 0 && bag[n - 1] === null) n--;
  return bag.slice(0, n);
}

function snapshot(g: Game): SaveData {
  const p = g.player;
  const data: SaveData = {
    v: SAVE_V,
    current: g.current.key,
    player: {
      x: p.x, y: p.y, hp: p.hp,
      level: p.level, exp: p.exp,
      taskPoints: p.taskPoints, fedS: p.fedS, blessed: p.blessed || undefined,
      buffs: { ...p.buffs },
      ammo: p.ammo ?? undefined,
      pack: p.pack, eq: p.eq,
    },
    skills: {} as SaveData["skills"],
    modes: { stance: stance(), chase: chasing(), safeMode: safeMode() },
    pvp: { ...active().pvp },
    home: g.worlds[HOME].structures.filter((s) => s.key in STRUCTS),
    depot: kept(depot(g)),
    ground: {},
    corpses: {},
    explored: {},
    research: researchState(),
    attuned: attunedState(),
    tasks: taskState(),
    kills: killState(),
    slots: serializeSlots(),
    slotCount: actionSlotCount(),
    outfit: outfitSave(),
    opened: g.opened,
    sea: active().sea,
    companion: active().companion,
    friends: active().friends,
  };
  for (const k of Object.keys(skills) as SkillKey[]) data.skills[k] = { lv: skills[k].lv, pts: skills[k].pts };
  for (const w of Object.values(g.worlds)) {
    if (w.ground.length) data.ground[w.key] = w.ground;
    if (w.corpses.length) data.corpses[w.key] = w.corpses;
    if (w.explored.includes(1)) data.explored[w.key] = encodeExplored(w);
  }
  return data;
}

/** Serialize the full game snapshot: to the database for an entered character,
 *  to localStorage otherwise. */
export function saveGame(g: Game): void {
  const data = snapshot(g);
  if (cloudOnline()) {
    cloudRecord(data);
    return;
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Storage full or blocked: the game goes on, this save does not.
  }
}

export function deleteSave(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nothing to do
  }
}

/* ---------------------------------------------------------------- *
 *  Reading
 * ---------------------------------------------------------------- */

/** The stored game, or null to start a new one. */
export function loadGame(): Game | null {
  let raw: string | null;
  if (cloudOnline()) {
    raw = enteredSave();
  } else {
    try {
      raw = localStorage.getItem(KEY);
    } catch {
      return null;
    }
  }
  if (!raw) return null;
  let data: SaveData;
  try {
    data = JSON.parse(raw) as SaveData;
  } catch {
    return unreadable();
  }
  if (typeof data.v === "number" && data.v < SAVE_V_FIRST) return null;
  // Written by a newer version of the game than this browser has loaded.
  if (typeof data.v !== "number" || data.v > SAVE_V) return unreadable();
  return restore(data);
}

/** A save nobody here can read. A character's is never written over: the game
 *  refuses to start instead. The local slot is only a developer's. */
function unreadable(): null {
  if (cloudOnline()) throw new Error(SAVE_UNREADABLE);
  return null;
}

function restore(data: SaveData): Game {
  resetPlayerState();
  const worlds = buildWorlds();
  populateAll(worlds);
  for (const w of Object.values(worlds)) {
    w.ground = list(data.ground?.[w.key]).flatMap(readGroundItem);
    w.corpses = list(data.corpses?.[w.key]).flatMap(readCorpse);
    const seen = data.explored?.[w.key];
    const fog = typeof seen === "string" ? decodeExplored(seen, w) : null;
    if (fog) w.explored = fog;
  }
  const home = worlds[HOME];
  restoreHome(home, list(data.home).flatMap(readStructure));
  const store = worlds[CABIN].structures.find((s) => s.key === "depot");
  if (store) store.inv = depotRoom(list(data.depot).slice(0, DEPOT_MAX).map(readStack));

  const sp = data.player;
  const player = createPlayer(worldSpawn(home));
  player.level = sp.level;
  player.exp = sp.exp;
  player.expNext = expNeeded(sp.level);
  player.taskPoints = sp.taskPoints ?? 0;
  player.fedS = sp.fedS ?? 0;
  player.blessed = sp.blessed === true;
  player.buffs = loadBuffs(sp.buffs);
  const worn = readStack(sp.pack);
  player.pack = worn && ITEMS[worn.kind].pack ? worn : null;
  player.eq = readEquipment(sp.eq);
  player.ammo = AMMO_KINDS.includes(sp.ammo as ItemKind) ? (sp.ammo as ItemKind) : null;

  for (const k of Object.keys(skills) as SkillKey[]) {
    const s = data.skills?.[k];
    if (s) { skills[k].lv = s.lv; skills[k].pts = s.pts; }
  }
  if (STANCES.includes(data.modes?.stance)) setStance(data.modes.stance);
  setChase(data.modes?.chase ?? true);
  // Peace unless the save says otherwise.
  setSafeMode(data.modes?.safeMode ?? true);
  const pv = active().pvp;
  const sk = data.pvp?.skull;
  pv.skull = sk === "white" || sk === "red" ? sk : "none";
  pv.t = pv.skull === "none" ? 0 : Math.max(0, data.pvp.t ?? 0);
  pv.frags = Math.max(0, Math.floor(data.pvp?.frags ?? 0));
  loadResearchState(data.research);
  loadAttunedState(data.attuned);
  loadKillState(data.kills);
  loadTaskState(data.tasks);
  loadSlots(data.slots);
  setActionSlotCount(data.slotCount ?? 6);
  loadOutfitSave(data.outfit);
  loadSea(data.sea);
  loadCompanion(data.companion);
  loadFriends(data.friends);
  setActiveBonus({ maxhp: 0 });
  refreshDerived(player);

  const current = worlds[data.current] ?? home;
  const at = data.current in worlds && !feetBlocked(current, sp.x, sp.y) ? sp : worldSpawn(current);
  placeWalker(player, at.x, at.y);
  const g: Game = {
    worlds,
    current,
    player,
    zoneFlash: { text: zoneText(current, at), t: 2 },
    tpFlash: 0,
    opened: list(data.opened).filter((x): x is string => typeof x === "string"),
  };
  // Saved face down: they wake where the dead wake.
  if (!(sp.hp > 0)) respawnInTown(g);
  else player.hp = Math.min(sp.hp, player.maxhp);
  return g;
}

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown, fallback: number): number =>
  (typeof v === "number" && Number.isFinite(v) ? v : fallback);

/** A stack, with whatever is packed inside it, or null when the item is gone. */
function readStack(v: unknown): ItemStack | null {
  const s = v as Partial<ItemStack> | null;
  if (!s || typeof s !== "object" || typeof s.kind !== "string" || !(s.kind in ITEMS)) return null;
  const n = num(s.n, 0);
  if (n <= 0) return null;
  const slots = ITEMS[s.kind].pack?.slots;
  return slots ? { kind: s.kind, n, items: readBag(s.items, slots) } : { kind: s.kind, n };
}

function readBag(v: unknown, size: number = BAG_SIZE): Bag {
  const out = new Array<ItemStack | null>(size).fill(null);
  list(v).slice(0, size).forEach((s, i) => { out[i] = readStack(s); });
  return out;
}

function readEquipment(v: unknown): Equipment {
  const out = emptyEquipment();
  const eq = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  for (const slot of Object.keys(out) as (keyof Equipment)[]) {
    const kind = eq[slot];
    if (typeof kind === "string" && kind in ITEMS && ITEMS[kind as ItemKind].slot === slot) {
      out[slot] = kind as ItemKind;
    }
  }
  return out;
}

function readGroundItem(v: unknown): GroundItem[] {
  const gi = v as Partial<GroundItem>;
  const st = readStack(gi);
  if (!st) return [];
  const at = pileSpot(num(gi.x, 0), num(gi.y, 0));
  return [{ id: nextEntityId(), ...st, x: at.x, y: at.y, t: num(gi.t, GROUND_DESPAWN_S) }];
}

function readCorpse(v: unknown): Corpse[] {
  const c = v as Partial<Corpse> | null;
  if (!c || typeof c.name !== "string" || (c.name !== PLAYER_BODY && !(c.name in MONSTER_DEFS))) return [];
  const t = num(c.t, CORPSE_DECAY_S);
  return [{
    id: nextEntityId(), name: c.name, x: num(c.x, 0), y: num(c.y, 0),
    items: readBag(c.items, emptyCorpseBag().length), t, life: Math.max(t, num(c.life, t)),
  }];
}

function readStructure(v: unknown): Structure[] {
  const s = v as Partial<Structure> | null;
  if (!s || typeof s.key !== "string" || !STRUCT_KEYS.includes(s.key as StructKey)) return [];
  const tier = Math.max(1, Math.min(STRUCTS[s.key as StructKey].tiers.length, Math.round(num(s.tier, 1))));
  return [{
    id: nextEntityId(), key: s.key, tx: num(s.tx, 0), ty: num(s.ty, 0), tier, anim: 0, hurtT: 0,
    ...(s.key === "chest" ? { inv: readChest(s.inv, tier) } : {}),
  }];
}

function readChest(v: unknown, tier: number): Bag {
  const out = emptyStash(CHEST_SLOTS[tier - 1]);
  list(v).slice(0, out.length).forEach((s, i) => { out[i] = readStack(s); });
  return out;
}

/** Stand the saved buildings where they were, or as near as today's map lets
 *  them: a pack that redraws the ship must not sink anybody's chest. */
function restoreHome(home: World, saved: Structure[]): void {
  replaceStructures(home, []);
  const placed: Structure[] = [];
  for (const s of saved) {
    const key = s.key as StructKey;
    const spot = freeSpot(home, key, s.tx, s.ty);
    if (spot) [s.tx, s.ty] = spot;
    placed.push(s);
    replaceStructures(home, placed);
  }
}

function freeSpot(home: World, key: StructKey, tx: number, ty: number): [number, number] | null {
  for (let r = 0; r < Math.max(home.w, home.h); r++) {
    for (let oy = -r; oy <= r; oy++) {
      for (let ox = -r; ox <= r; ox++) {
        if (Math.max(Math.abs(ox), Math.abs(oy)) !== r) continue;
        if (canPlaceAt(home, key, tx + ox, ty + oy)) return [tx + ox, ty + oy];
      }
    }
  }
  return null;
}
