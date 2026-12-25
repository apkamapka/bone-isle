import { ok, section } from "../kit.ts";
import * as cont from "../../src/systems/containers.ts";
import * as items from "../../src/items.ts";
import { createGame } from "../../src/game.ts";
import { HOME, TOWN } from "../../src/content/maps.ts";
import * as st from "../../src/systems/stance.ts";
import * as ent from "../../src/world/entities.ts";

section("everything in the world has an id", () => {
  const g = createGame();
  const seen = new Set();
  let total = 0;
  let unstamped = 0;
  for (const key of Object.keys(g.worlds)) {
    const w = g.worlds[key];
    for (const list of [w.monsters, w.corpses, w.ground, w.npcs, w.structures]) {
      for (const e of list) {
        total++;
        if (!e.id) unstamped++;
        seen.add(e.id);
      }
    }
  }
  ok(total > 20, `a fresh game is full of things (${total})`);
  ok(unstamped === 0, "…and every single one is stamped");
  ok(seen.size === total, "…with an id that is unique across ALL worlds, not just its own");
  const homeIds = new Set(g.worlds[HOME].structures.map((e) => e.id));
  const townIds = new Set(g.worlds[TOWN].npcs.map((e) => e.id));
  ok(
    [...homeIds].every((id) => !townIds.has(id)),
    "two worlds never hand out the same id",
  );
  const wild = g.worlds.isle;
  const victim = wild.monsters[0];
  ok(!!victim, "the isle has creatures to look up");
  ok(ent.monsterById(wild, victim.id) === victim, "an id resolves back to its creature");
  wild.monsters.splice(wild.monsters.indexOf(victim), 1);
  ok(ent.monsterById(wild, victim.id) === undefined, "…and once it is spliced out, the SAME id resolves to nothing");
  ok(ent.monsterById(wild, 0) === undefined, "id 0 is never a real entity");
  ok(ent.monsterById(wild, 999999999) === undefined, "nor is an id that was never issued");
  const chestish = g.worlds[HOME].structures[0];
  if (chestish) {
    ok(
      ent.structureById(g.worlds.isle, chestish.id, g.worlds[HOME]) === chestish,
      "a home structure resolves even while the character is elsewhere",
    );
    ok(
      ent.structureById(g.worlds.cave, chestish.id) === undefined,
      "…but only when home is actually offered as the fallback",
    );
  }
});

section("a container is addressed by id", () => {
  const g = createGame();
  const ctx = { bag: g.player.bag, world: g.current, home: g.worlds[HOME] };
  const w = g.current;
  w.corpses.length = 0;
  const body = {
    id: 777001,
    name: "test",
    x: g.player.x,
    y: g.player.y,
    t: 60,
    items: [{ kind: "bones", n: 3 }, null, null, null],
  };
  w.corpses.push(body);
  const cref = { c: "corpse", id: 777001 };
  ok(cont.slotsOf(cref, ctx)?.length === 4, "a corpse address resolves to that corpse's slots");
  w.corpses.length = 0;
  ok(
    cont.slotsOf(cref, ctx) === null,
    "…and once the body is gone the SAME address resolves to null, not to empty slots",
  );
  ok(
    cont.slotsOf({ c: "ground", id: 424242 }, ctx) === null,
    "a ground address for a stack nobody ever dropped resolves to null",
  );
  ok(cont.slotsOf({ c: "stash", id: 424242 }, ctx) === null, "…likewise a chest that does not exist");
  const chest = g.worlds[HOME].structures.find((st) => st.key === "chest");
  if (chest) {
    const away = { bag: g.player.bag, world: g.worlds.cave, home: g.worlds[HOME] };
    ok(
      cont.slotsOf({ c: "stash", id: chest.id }, away) !== null,
      "a chest address resolves from another island, since its contents are still spendable",
    );
  }
  ok(
    cont.sameRef({ c: "corpse", id: 5 }, { c: "corpse", id: 5 }),
    "two separately-built addresses for one corpse are the same address",
  );
  ok(
    !cont.sameRef({ c: "corpse", id: 5 }, { c: "ground", id: 5 }),
    "…but the same id in a different list is a different address",
  );
  ok(
    cont.sameRef(
      { c: "nested", via: { c: "stash", id: 9 }, i: 2 },
      { c: "nested", via: { c: "stash", id: 9 }, i: 2 },
    ),
    "…and nesting compares all the way down",
  );
  const loose = [{ kind: "wood", n: 2 }, null];
  ok(cont.slotsOf({ c: "loose", slots: loose }, ctx) === loose, "…which resolves to the bag it names");
});
