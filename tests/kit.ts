/** What every test file uses: `section`, `ok`, and stand-ins for the screen. */
import { drawPanels } from "../src/ui/panels.ts";

interface Section {
  name: string;
  run: () => void | Promise<void>;
}

const sections: Section[] = [];
let passed = 0;
const failures: string[] = [];
let current = "";

/** One subject. Sections run in the order the files are listed in run.ts. */
export function section(name: string, run: Section["run"]): void {
  sections.push({ name, run });
}

export function ok(cond: unknown, what: string): void {
  if (cond) passed++;
  else failures.push(`${current}: ${what}`);
}

/** Run everything and say what failed. True when nothing did. */
export async function runAll(only: string | undefined): Promise<boolean> {
  for (const s of sections) {
    if (only && !s.name.toLowerCase().includes(only.toLowerCase())) continue;
    current = s.name;
    try {
      await s.run();
    } catch (e) {
      failures.push(`${s.name}: threw ${e instanceof Error ? e.stack?.split("\n").slice(0, 3).join(" | ") : e}`);
    }
  }
  for (const f of failures) console.log(`  FAIL ${f}`);
  console.log(`${passed} passed, ${failures.length} failed`);
  return failures.length === 0;
}

/** A 2D context that accepts everything and draws nothing. */
export function ctx2d(): CanvasRenderingContext2D {
  return document.createElement("canvas").getContext("2d")!;
}

/** The state of the windows, with only what a test cares about filled in. */
export function uiState(part: Record<string, unknown>): never {
  return {
    windows: [], placing: null, moving: null, selSlot: null, loot: null, npc: null, stash: null, floor: null,
    shopTab: "buy", taskTab: "tasks", forgeTab: "craft", testPage: 0, towerTab: "fire",
    chartPick: null, petPick: { kind: "dog", color: 0 },
    upgrading: null, dragging: false, lookMode: false, inspect: null, split: null, ...part,
  } as never;
}

/** Draw the windows once. */
export function drawWindows(input: { game: { player: unknown } } & Record<string, unknown>): void {
  drawPanels({
    player: input.game.player, mouse: { sx: 0, sy: 0 }, act: {}, hotspots: [], itemSlots: [], ...input,
  } as never);
}
