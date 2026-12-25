/** The kill ledger: how many of each creature this character has ever killed. */
import { active as activeState } from "./playerState.ts";
import { MONSTER_DEFS, type MonsterKind } from "../content/monsters.ts";

/** Every kill this character has made, keyed by creature. Sparse: a creature
 *  never met costs nothing. */
export type KillSave = Partial<Record<MonsterKind, number>>;

function ledger(): KillSave {
  return activeState().kills;
}

/** How many of this creature the character has killed, ever. */
export function killCount(kind: MonsterKind): number {
  return ledger()[kind] ?? 0;
}

/** Count one kill. Called from combat on every creature the player puts down. */
export function recordKill(kind: MonsterKind): void {
  const l = ledger();
  l[kind] = (l[kind] ?? 0) + 1;
}

/* ---------------- save / load ---------------- */

export function killState(): KillSave {
  return { ...ledger() };
}

/** Restore the ledger. Anything that is not a positive whole number is dropped. */
export function loadKillState(s: KillSave | undefined): void {
  const l = ledger();
  for (const k of Object.keys(l) as MonsterKind[]) delete l[k];
  if (!s) return;
  for (const [k, v] of Object.entries(s)) {
    if (k in MONSTER_DEFS && typeof v === "number" && Number.isFinite(v) && v > 0) {
      l[k as MonsterKind] = Math.floor(v);
    }
  }
}

export function resetKills(): void {
  const l = ledger();
  for (const k of Object.keys(l) as MonsterKind[]) delete l[k];
}
