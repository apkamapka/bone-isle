import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ok, section } from "./kit.ts";

const play = (seed: number): Record<string, any> => {
  const r = spawnSync(process.execPath, ["--import", "tsx", fileURLToPath(new URL("bot.ts", import.meta.url)), String(seed), "8"], { encoding: "utf8" });
  try {
    return JSON.parse(r.stdout.trim().split("\n").pop()!);
  } catch {
    return { wrong: [r.stderr.trim().split("\n").slice(0, 8).join(" | ") || "it printed nothing"] };
  }
};

section("the rules run without a browser", () => {
  const a = play(1);
  const b = play(2);
  for (const r of [a, b]) ok(r.wrong.length === 0, `a bot plays eight minutes and nothing breaks: ${r.wrong.join("; ")}`);
  ok(a.kills > 0 && a.deaths > 0 && a.arrived?.npc > 0, "it kills, dies and talks to people");
  ok(play(1).hash === a.hash && a.hash !== b.hash, "the same dice play the same game");
});
