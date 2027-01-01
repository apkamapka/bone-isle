/** What is ready for more than one player. Two of them share the maps here, each
 *  with a game and a state of their own, the way a server will hold them. */
import { ok, section } from "../kit.ts";
import { chestOn, mob, withDice } from "../arena.ts";
import { CABIN, HOME, TOWN } from "../../src/content/maps.ts";
import { createPlayer } from "../../src/entities/player.ts";
import { MONSTER_DEFS } from "../../src/entities/monsters.ts";
import { createGame, onHome, travelTo, type Game } from "../../src/game.ts";
import { askToOpen, moveItems, refUsable } from "../../src/intents/containers.ts";
import { setSail } from "../../src/intents/sea.ts";
import { addItem } from "../../src/items.ts";
import { loadGame, saveGame } from "../../src/save.ts";
import { applyDeathPenalty, landMelee } from "../../src/systems/combat.ts";
import { newCompanion } from "../../src/systems/playerState.ts";
import * as ps from "../../src/systems/playerState.ts";
import { FRIENDS_MAX, addFriend, friends, isFriend, removeFriend } from "../../src/systems/friends.ts";
import { killCount } from "../../src/systems/kills.ts";
import { PARTY_MAX, copyOf, invite, join, leave, newParty, together } from "../../src/systems/party.ts";
import { gainPiece, leadsTo, mayBoard, placeOf, sea } from "../../src/systems/sea.ts";
import { RIGHT_S, mayOpen, rightLeft, sharesOf } from "../../src/systems/spoils.ts";
import type { TickControls } from "../../src/tick/controls.ts";
import { tickGame } from "../../src/tick/tick.ts";
import { buildWorld } from "../../src/world/build.ts";
import { worldSpawn } from "../../src/world/collision.ts";
import { placeWalker, tileCenter } from "../../src/world/grid.ts";

const still: TickControls = { axis: () => ({ dx: 0, dy: 0 }), reading: () => false, arrive: () => {} };
const go = (g: Game, tx: number, ty: number): void => placeWalker(g.player, tileCenter(tx), tileCenter(ty));

/** Two players, 3 and 7. `as` acts for one of them. */
function pair() {
  const a = createGame();
  a.player.id = 3;
  const states = { a: ps.active(), b: ps.newPlayerState() };
  const deck = buildWorld(HOME);
  const b: Game = {
    ...a, worlds: { ...a.worlds, [HOME]: deck }, current: deck, player: createPlayer(worldSpawn(deck)), opened: [],
    zoneFlash: { text: "", t: 0 },
  };
  b.player.id = 7;
  const as = <T>(who: "a" | "b", f: (g: Game) => T): T => {
    ps.setActive(states[who]);
    return f(who === "a" ? a : b);
  };
  return { a, b, states, as };
}

section("a party", () => {
  const p = newParty(3);
  ok(!join(p, 7), "nobody joins unasked");
  ok(invite(p, 3, 7) && !invite(p, 3, 7) && join(p, 7), "the leader asks, once, and they say yes");
  ok(together(p, 3, 7) && !together(p, 3, 9) && together(null, 3, 3) && !together(null, 3, 7), "then they hunt together");
  ok(!invite(p, 7, 9), "only the leader asks people in");
  for (const id of [9, 11, 12]) invite(p, 3, id);
  ok(join(p, 9) && join(p, 11) && !join(p, 12) && p.members.length === PARTY_MAX, "there is room for four");
  ok(!leave(p, 9, 7) && leave(p, 9, 3), "only the leader sends people away");
  ok(leave(p, 3) && p.members[0] === 7, "when the leader goes, the next one leads");
});

section("whose copy of a map", () => {
  const p = newParty(3);
  invite(p, 3, 7);
  join(p, 7);
  ok(copyOf("isle", 3) === copyOf("isle", 7), "an island is one place for everybody");
  ok(copyOf("cave", 3) !== copyOf("cave", 7), "a dungeon is each their own");
  ok(copyOf("cave", 3, p) === copyOf("cave", 7, p), "or one for a party");
  ok(copyOf("cave", 3) === copyOf("cave", 7, p), "the same the leader was in before they had one");
  ok(copyOf(HOME, 3, p) !== copyOf(HOME, 7, p), "and a deck is always its owner's");
  ok(copyOf(CABIN, 3, p) !== copyOf(CABIN, 7, p), "the cabin even more so");
});

section("whom a kill belongs to", () => {
  const { a, b, states, as } = pair();
  const isle = a.worlds.isle;
  a.current = b.current = isle;
  isle.monsters.length = 0;
  go(a, 28, 28);
  go(b, 28, 26);
  const kill = (): (typeof isle.corpses)[number] => {
    const m = mob(isle, "rat", 28, 27);
    m.hp = m.maxhp = 100;
    m.hurtBy = { 3: 30, 7: 60 };
    m.hp = 1;
    withDice(0.5, () => as("b", (g) => { while (m.hp > 0) landMelee(isle, g.player, m); }));
    return isle.corpses[isle.corpses.length - 1];
  };
  const exp = { a: a.player.exp, b: b.player.exp };
  const body = kill();
  const rat = MONSTER_DEFS.rat.exp;
  ok(b.player.exp - exp.b === Math.round((rat * 61) / 91), "whoever hurt it gets that share of the experience");
  ok(a.player.exp === exp.a && isle.dues.length === 1, "the other is owed theirs");
  as("a", (g) => tickGame(g, 0.01, still));
  ok(a.player.exp - exp.a === Math.round((rat * 30) / 91) && !isle.dues.length, "and takes it on their own turn");
  ok(as("a", () => killCount("rat")) === 1 && as("b", () => killCount("rat")) === 1, "it counts as a kill for both");

  addItem(body.items, "goldCoin", 1);
  ok(body.owner === 7 && rightLeft(body) > RIGHT_S - 0.1, "its body belongs to the one who hurt it most");
  ok(as("b", (g) => askToOpen(g, body)) && !as("a", (g) => askToOpen(g, body)), "nobody else may open it");
  const from = { c: "corpse", id: body.id } as const;
  go(a, 28, 28);
  ok(!as("a", (g) => refUsable(g, from) || moveItems(g, from, 0, { c: "bag" }, null, 1)), "or take anything out of it");
  const p = newParty(7);
  invite(p, 7, 3);
  join(p, 3);
  states.a.party = states.b.party = p;
  ok(as("a", (g) => askToOpen(g, body)), "except their party");
  states.a.party = states.b.party = null;
  body.t -= RIGHT_S;
  ok(as("a", (g) => askToOpen(g, body) && refUsable(g, from)), "and after ten seconds everybody");

  const lone = mob(isle, "rat", 28, 25);
  ok(sharesOf(lone, 3)[0].share === 1, "a kill nobody else helped with is all of it theirs");
});

section("whose body a player leaves", () => {
  const { a, as } = pair();
  as("a", (g) => {
    g.current = g.worlds.isle;
    g.player.level = 30;
    applyDeathPenalty(g.current, g.player);
  });
  const own = a.worlds.isle.corpses[0];
  own.t = own.life / 2;
  ok(mayOpen(own, 3, null) && !mayOpen(own, 7, null), "killed by a creature, they alone can open it, for as long as it lies there");
  as("a", (g) => {
    addItem(g.player.bag, "goldCoin", 1);
    g.player.pack ??= { kind: "backpack", n: 1, items: [{ kind: "goldCoin", n: 1 }] };
    applyDeathPenalty(g.current, g.player, true);
  });
  ok(mayOpen(a.worlds.isle.corpses[1], 7, null), "killed by a player, anybody can");
});

section("friends", () => {
  const g = createGame();
  ok(addFriend({ id: "x1", name: "Ada" }) && !addFriend({ id: "x1", name: "Ada" }), "somebody is on the list once");
  addFriend({ id: "x2", name: "Olek" });
  removeFriend("x1");
  ok(!isFriend("x1") && isFriend("x2"), "and off it when you say so");
  saveGame(g);
  loadGame();
  ok(friends().length === 1 && friends()[0].name === "Olek", "the list is part of the character");
  for (let i = 0; i < FRIENDS_MAX + 5; i++) addFriend({ id: `n${i}`, name: "Nobody" });
  ok(friends().length === FRIENDS_MAX, "and has an end");
});

section("who comes aboard", () => {
  const who = { stranger: {}, party: { party: true }, friend: { friend: true } };
  const lets = (a: Parameters<typeof mayBoard>[0]): string =>
    Object.entries(who).filter(([, v]) => mayBoard(a, v)).map(([k]) => k).join();
  ok(lets("nobody") === "", "nobody means nobody");
  ok(lets("party") === "party" && lets("friends") === "party,friend" && lets("all") === "stranger,party,friend",
    "and every setting after it lets in more people");
});

section("a guest aboard", () => {
  const { a, b, states, as } = pair();
  // Player a lies at the dark isle and has taken b along.
  as("a", () => { gainPiece("dark"); sea().moored = "dark"; });
  b.current = a.worlds[HOME];
  states.b.aboard = states.a.sea;
  as("b", (g) => {
    gainPiece("isle");
    ok(!onHome(g), "a friend's deck is not home");
    const chest = chestOn(g.current);
    go(g, chest.tx, chest.ty + 2);
    ok(!refUsable(g, { c: "stash", id: chest.id }), "and the chests on it stay shut");
    ok(!setSail(g, "isle") && !sea().voyage, "nobody weighs anchor on somebody else's ship");
    ok(leadsTo({ dest: "shore" }, HOME) === "dark" && placeOf(HOME) === "dark", "the gangway leads where that ship lies");
    travelTo(g, "dark");
    states.b.aboard = null;
    withDice(0.99, () => { tickGame(g, 0.01, still); tickGame(g, 0.01, still); });
    ok(!sea().landed.includes("dark") && !sea().pieces.includes("dark"), "a passenger sees the island and does not discover it");
    ok(leadsTo({ dest: HOME }, "dark") === TOWN, "and left behind there, finds a ferry to town");
  });
  as("a", () => {
    sea().voyage = { from: "dark", to: "town", left: 30, of: 60 };
    states.b.aboard = states.a.sea;
  });
  const door = a.worlds[HOME].portals.find((p) => p.dest === CABIN)!;
  b.current = a.worlds[HOME];
  as("b", (g) => {
    ok(leadsTo(door, HOME) === null, "the cabin is not for guests");
    placeWalker(g.player, door.x, door.y);
    g.player.tpCd = 0;
    tickGame(g, 0.01, still);
    ok(g.current.key === HOME, "whoever tries the door stays on deck");
  });
  as("a", (g) => {
    g.current = g.worlds[HOME];
    placeWalker(g.player, door.x, door.y);
    g.player.tpCd = 0;
    tickGame(g, 0.01, still);
    ok(g.current.key === CABIN, "and the captain walks in, at sea as well");
  });
  ok(as("b", () => leadsTo({ dest: "shore" }, HOME) === null && placeOf(HOME) === "sea"), "nobody steps off a friend's ship at sea");
});

section("the companions of a party", () => {
  const { a, states, as } = pair();
  const ally = { ...newCompanion(), kind: "cat" as const, hp: 50, diamonds: ["green" as const], set: ["green" as const] };
  states.a.allies = [ally];
  as("a", (g) => {
    g.player.hp = 10;
    tickGame(g, 0.01, still);
  });
  ok(a.player.hp === 10 + Math.round(a.player.maxhp * 0.02), "a friend's green diamond heals whoever is near");
});
