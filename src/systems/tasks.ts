/**
 * The task board. You take up to three errands at a time, hunt, and hand them
 * in for gold, experience and Task Points. The errands are content
 * (content/tasks.ts).
 *
 * An errand counts from the moment it is TAKEN, and it is kills only. Dropping
 * one costs nothing: the tally stays and is found again when it is taken back.
 * Errands repeat for ever, and what is left over after a hand-in carries into
 * the next round.
 *
 * Task Points are spent on the shelf (shelf.ts). An errand far below the
 * character's level pays its gold and experience but no points, or a veteran
 * would earn them fastest on the first isle.
 */
import { giveGold, walletRoomFor } from "../items.ts";
import { active as activeState } from "./playerState.ts";
import { TASKS, type TaskDef, type TaskReward } from "../content/tasks.ts";
import type { MonsterKind } from "../content/monsters.ts";
import type { Player } from "../entities/player.ts";

export { TASKS };
export type { TaskDef, TaskReward };

/** Errands in hand at once. Three, as in the game this board comes from; the
 *  shelf sells a fourth (`maxActive`). */
export const MAX_ACTIVE = 3;

/** An errand more than this many levels below the character pays no Task
 *  Points. Its gold and experience are paid as ever. */
export const TP_LEVEL_GAP = 15;

/* ---------------- runtime state (persisted via save.ts) ---------------- */

/** This character's board. Lives on PlayerState, not in a module `let`, so a process can run more
 *  than one character at a time. */
const rt = {
  get active() { return activeState().tasks.active; },
  set active(v: string[]) { activeState().tasks.active = v; },
  get progress() { return activeState().tasks.progress; },
  set progress(v: Record<string, number>) { activeState().tasks.progress = v; },
  get claims() { return activeState().tasks.claims; },
  set claims(v: Record<string, number>) { activeState().tasks.claims = v; },
  get earned() { return activeState().tasks.earned; },
  set earned(v: number) { activeState().tasks.earned = v; },
  /** Slots bought at the shelf on top of MAX_ACTIVE: 0 or 1. Kept off the
   *  state entirely while it is 0, so a board nobody bought from is the same
   *  object it always was. */
  get extra() { return activeState().tasks.extra ?? 0; },
  set extra(v: number) {
    const t = activeState().tasks;
    if (v > 0) t.extra = v;
    else delete t.extra;
  },
};

export function taskById(id: string): TaskDef | undefined {
  return TASKS.find((t) => t.id === id);
}

/** The errands in hand, in the order they were taken. */
export function activeTasks(): TaskDef[] {
  return rt.active.map((id) => taskById(id)).filter((t): t is TaskDef => !!t);
}

export function isActive(id: string): boolean {
  return rt.active.includes(id);
}

/** Errands this character may hold at once. */
export function maxActive(): number {
  return MAX_ACTIVE + extraSlots();
}

/** How many slots the shelf has added. */
export function extraSlots(): number {
  return rt.extra;
}

/** The shelf's fourth slot. One is sold; a second grant does nothing. */
export function grantExtraSlot(): boolean {
  if (rt.extra >= 1) return false;
  rt.extra = 1;
  return true;
}

/** Task Points this errand pays a character of this level: none when the
 *  errand is more than TP_LEVEL_GAP levels below him. */
export function pointsFor(def: TaskDef, level: number): number {
  return level - def.reqLevel > TP_LEVEL_GAP ? 0 : def.reward.points;
}

export function hasRoomForTask(): boolean {
  return rt.active.length < maxActive();
}

export function pointsEarned(): number {
  return rt.earned;
}

/** How many times this entry has been handed in. */
export function claimsOf(id: string): number {
  return rt.claims[id] ?? 0;
}

/** Whether the board offers this entry. One gate, at the bottom: an errand
 *  the character has outgrown stays on the board, because they repeat and
 *  nothing says a veteran cannot go and cull snakes for an afternoon. */
export function isTaskUnlocked(def: TaskDef, level: number): boolean {
  if (isActive(def.id)) return true;
  return level >= def.reqLevel;
}

/** Everything the board shows this character, easiest first. */
export function offeredTasks(level: number): TaskDef[] {
  return TASKS.filter((t) => isTaskUnlocked(t, level))
    .sort((a, b) => a.reqLevel - b.reqLevel || a.goal.need - b.goal.need);
}

/** Kills banked toward the next hand-in of this entry. */
export function progressOf(def: TaskDef): number {
  return Math.max(0, Math.min(rt.progress[def.id] ?? 0, def.goal.need));
}

/** Count one kill against every errand in hand that wants it. */
export function onTaskKill(kind: MonsterKind): void {
  let next: Record<string, number> | null = null;
  for (const id of rt.active) {
    const def = taskById(id);
    if (!def || !def.goal.kinds.includes(kind)) continue;
    next ??= { ...rt.progress };
    next[id] = (next[id] ?? 0) + 1;
  }
  if (next) rt.progress = next;
}

export function isComplete(def: TaskDef): boolean {
  return progressOf(def) >= def.goal.need;
}

/** Take an errand. Fails if it is already in hand, the three slots are full, or the board does not
 *  offer it at this level. */
export function acceptTask(id: string, level: number): boolean {
  const def = taskById(id);
  if (!def || isActive(id) || !hasRoomForTask()) return false;
  if (!isTaskUnlocked(def, level)) return false;
  rt.active = [...rt.active, id];
  return true;
}

/** Drop an errand to free a slot. Costs nothing — see the note on `rt`. */
export function abandonTask(id: string): boolean {
  if (!isActive(id)) return false;
  rt.active = rt.active.filter((x) => x !== id);
  return true;
}

/** Whether the hand-in's coin has somewhere to go. The purse needs a cell like anything else, and a
 *  reward that vanishes into a full pack is worse than one the board refuses to pay until there is
 *  room. */
export function rewardFits(p: Player, def: TaskDef): boolean {
  return walletRoomFor(p.bag, def.reward.gold);
}

export interface HandInResult {
  title: string;
  reward: TaskReward;
  /** Which hand-in this was for that entry — 1 the first time, 2 the next. */
  time: number;
  /** Task Points actually paid: `reward.points`, or none far below the level. */
  points: number;
}

/** Hand in an errand. Grants gold and points directly and defers experience to `giveExp` (so
 *  level-ups run through combat's normal path). Returns null if the errand is not in hand, not
 *  finished, or the purse has nowhere to go. */
export function handInTask(p: Player, id: string, giveExp: (n: number) => void): HandInResult | null {
  const def = taskById(id);
  if (!def || !isActive(id) || !isComplete(def)) return null;
  if (!rewardFits(p, def)) return null;
  const time = claimsOf(def.id) + 1;
  rt.claims = { ...rt.claims, [def.id]: time };
  rt.progress = { ...rt.progress, [def.id]: Math.max(0, (rt.progress[def.id] ?? 0) - def.goal.need) };
  rt.active = rt.active.filter((x) => x !== def.id);
  const r = def.reward;
  /* The level that counts is the one the character hands in at, before the
   * hand-in's own experience can lift it. */
  const points = pointsFor(def, p.level);
  p.taskPoints += points;
  rt.earned += points;
  if (r.gold) giveGold(p.bag, r.gold);
  if (r.exp) giveExp(r.exp);
  return { title: def.title, reward: r, time, points };
}

/* ---------------- save / load ---------------- */

export interface TaskSave {
  /** Errand ids in hand, at most MAX_ACTIVE of them. */
  active: string[];
  /** Kills banked per entry id. Survives abandoning, which is the point. */
  progress: Record<string, number>;
  /** Hand-ins per entry id. Absent means never handed in. */
  claims: Record<string, number>;
  /** Lifetime Task Points earned, which no spending ever reduces. */
  earned: number;
  /** Task slots bought at the shelf: 1, or absent for none. */
  extra?: number;
}

export function taskState(): TaskSave {
  return {
    active: [...rt.active], progress: { ...rt.progress },
    claims: { ...rt.claims }, earned: rt.earned,
    ...(rt.extra > 0 ? { extra: rt.extra } : {}),
  };
}

/** Shared by `progress` and `claims`: ids the catalogue still carries, whole
 *  positive numbers only. A save naming an errand that has been retired, or
 *  carrying a fraction or a negative, loses that entry rather than the file. */
function sanitizeCounts(src: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!src || typeof src !== "object") return out;
  for (const [id, n] of Object.entries(src as Record<string, unknown>)) {
    if (taskById(id) && typeof n === "number" && Number.isFinite(n) && n > 0) {
      out[id] = Math.floor(n);
    }
  }
  return out;
}

/** Restore the board. Errands that are no longer on it are dropped. */
export function loadTaskState(s: Partial<TaskSave> | undefined): void {
  resetTasks();
  if (!s) return;
  if (typeof s.earned === "number" && s.earned > 0) rt.earned = Math.floor(s.earned);
  rt.extra = s.extra === 1 ? 1 : 0;
  const ids = Array.isArray(s.active) ? s.active.filter((id) => typeof id === "string" && taskById(id)) : [];
  rt.active = [...new Set(ids)].slice(0, maxActive());
  rt.claims = sanitizeCounts(s.claims);
  rt.progress = sanitizeCounts(s.progress);
}

export function resetTasks(): void {
  rt.active = [];
  rt.progress = {};
  rt.claims = {};
  rt.earned = 0;
  rt.extra = 0;
}
