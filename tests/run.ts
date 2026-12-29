/**
 * Every test: `npm test`, or `npm test -- word` for the sections named so.
 *
 * content.ts is the one to read after adding a pack: it goes through every map,
 * creature, item, sheet and sentence there is and says what is wrong with them.
 */
import "./dom.ts";
import { installFxClient } from "../src/fxClient.ts";
import { runAll } from "./kit.ts";

installFxClient(); // what is checked is what reaches the screen

const FILES = [
  "content", "pictures", "server", "net", "site",
  "rules/walking", "rules/fighting", "rules/dying", "rules/monsters", "rules/elements", "rules/crystals",
  "rules/bags", "rules/town", "rules/sky", "rules/sea", "rules/barriers", "rules/companion", "rules/together", "rules/ids", "rules/state", "rules/pvp", "rules/save",
  "ui/windows", "ui/parts", "ui/frame", "ui/phone", "ui/hud", "ui/hotbar", "ui/chat", "ui/pointing", "ui/lifeBar",
];
for (const f of FILES) await import(`./${f}.ts`);
process.exit((await runAll(process.argv[2])) ? 0 : 1);
