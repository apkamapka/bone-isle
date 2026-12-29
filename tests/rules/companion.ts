import { ok, section } from "../kit.ts";
import { mob, withDice } from "../arena.ts";
import { BACK_AFTER_S } from "../../src/content/companions.ts";
import { createGame, travelTo, type Game } from "../../src/game.ts";
import { playerSpeed } from "../../src/entities/player.ts";
import { orderIt, pickCompanion, recolor, setGem } from "../../src/intents/companion.ts";
import { loadGame, saveGame } from "../../src/save.ts";
import { hitMult, hurtPlayer } from "../../src/systems/combat.ts";
import {
  backIn, companion, companionMaxHp, companionUp, gainDiamond, gainSocket, helpOf, offerCompanion,
} from "../../src/systems/companion.ts";
import { newCompanion } from "../../src/systems/playerState.ts";
import { setSkyClock } from "../../src/systems/sky.ts";
import { besidePlayer, takesBlow } from "../../src/tick/companion.ts";
import { tickGame } from "../../src/tick/tick.ts";
import type { TickControls } from "../../src/tick/controls.ts";
import { chebTiles, placeWalker, tileCenter } from "../../src/world/grid.ts";
import type { Pet } from "../../src/world/types.ts";

const controls = (dx = 0, dy = 0): TickControls => ({ axis: () => ({ dx, dy }), reading: () => false, arrive: () => {} });
const run = (g: Game, s: number, c = controls()): void => { for (let t = 0; t < s; t += 0.05) tickGame(g, 0.05, c); };
const pet = (g: Game): Pet | undefined => g.current.pets.find((p) => p.fallenS === undefined);
/** Somebody with a companion, on a map with nothing on it that bites. */
function withPet(): Game {
  const g = createGame();
  travelTo(g, "isle");
  g.current.monsters.length = 0;
  placeWalker(g.player, tileCenter(26), tileCenter(28));
  offerCompanion();
  pickCompanion(g, "dog", 1);
  run(g, 0.1);
  return g;
}

section("choosing a companion", () => {
  const g = createGame();
  pickCompanion(g, "cat", 0);
  ok(!companionUp(), "nobody has one before it is earned");
  ok(offerCompanion() && !offerCompanion(), "it is offered once");
  pickCompanion(g, "cat", 2);
  ok(companion().kind === "cat" && companion().color === 2 && companion().hp === companionMaxHp(1), "and then it is yours, whole");
  pickCompanion(g, "dog", 0);
  ok(companion().kind === "cat", "for good");
  recolor(g, 1);
  ok(companion().color === 2, "its colour is changed in the harbour");
  travelTo(g, "port");
  recolor(g, 1);
  ok(companion().color === 1, "and nowhere else");
});

section("it walks with its owner", () => {
  const g = withPet();
  const p = pet(g)!;
  ok(!!p && chebTiles(p.tx, p.ty, g.player.tx, g.player.ty) <= 1, "it is there beside them");
  run(g, 2, controls(1, 0));
  ok(pet(g) === p && chebTiles(p.tx, p.ty, g.player.tx, g.player.ty) === 1 && p.tx < g.player.tx, "a square behind");
  run(g, 1);
  placeWalker(g.player, tileCenter(40), tileCenter(25));
  run(g, 0.1);
  ok(chebTiles(p.tx, p.ty, 40, 25) <= 1, "it is carried where they are carried");
  travelTo(g, "cave");
  run(g, 0.1);
  ok(!!pet(g) && g.worlds.isle.pets.length === 0, "and goes with them to another map");
});

section("what it is worth", () => {
  const g = withPet();
  const plain = helpOf(newCompanion());
  ok(plain.hit === 1 && plain.hurt === 1 && plain.speed === 1, "nothing without one");
  orderIt("attack");
  ok(Math.abs(hitMult(g.player) - 1.1) < 1e-9, "told to attack, a tenth more damage");
  orderIt("guard");
  ok(hitMult(g.player) === 1 && Math.abs(helpOf(companion()).hurt - 0.9) < 1e-9, "told to guard, a tenth less taken");
  orderIt("heal");
  g.player.hp = 10;
  run(g, 5.2);
  ok(g.player.hp > 10, "told to heal, it closes wounds");

  const speed = playerSpeed(g.player);
  gainDiamond("yellow");
  ok(companion().set.join() === "yellow" && playerSpeed(g.player) > speed, "a first diamond goes straight in");
  gainDiamond("red");
  setGem(g, "red");
  ok(!companion().set.includes("red"), "one socket holds one");
  gainSocket();
  setGem(g, "red");
  ok(!companion().set.includes("red"), "and diamonds are set on the ship");
  travelTo(g, "ship");
  setGem(g, "red");
  ok(companion().set.length === 2 && helpOf(companion()).hit > 1, "where there is room for another");
  const friend = { ...companion(), set: ["red" as const] };
  ok(helpOf(companion(), [friend]).hit === helpOf(companion()).hit, "two of a colour in one party count once");
  ok(helpOf({ ...newCompanion() }, [friend]).hit > 1, "but one helps everybody near");
});

section("it gets hurt, falls and comes back", () => {
  let now = 1_000_000;
  setSkyClock(() => now);
  const g = withPet();
  const p = pet(g)!;
  const rat = mob(g.current, "rat", p.tx, p.ty + 1);
  ok(withDice(0.9, () => !takesBlow(g, rat, 5)), "most blows find their mark");
  ok(withDice(0.05, () => takesBlow(g, rat, 5)) && companion().hp === companionMaxHp(1) - 5, "some go astray");
  gainDiamond("violet");
  rat.engaged = true;
  withDice(0.9, () => tickGame(g, 0.01, controls()));
  ok(withDice(0.9, () => takesBlow(g, rat, 5)), "a violet diamond draws one creature to it");
  besidePlayer(g)!.hurt(9999);
  ok(!companionUp() && !pet(g) && g.current.pets.length === 1, "it falls, and lies there");
  ok(backIn() === BACK_AFTER_S, "for two hours");
  ok(Math.abs(hitMult(g.player) - 1) < 1e-9 && !besidePlayer(g), "of no help to anybody");
  run(g, 6);
  ok(g.current.pets.length === 0, "its body does not");
  saveGame(g);
  now += BACK_AFTER_S + 1;
  const back = loadGame()!;
  run(back, 0.1);
  ok(companionUp() && !!pet(back) && companion().hp === companionMaxHp(1), "the clock runs also while you are away");

  gainDiamond("black");
  companion().set = ["black"];
  besidePlayer(back)!.hurt(9999);
  ok(backIn() === BACK_AFTER_S / 2, "a black diamond halves it");
  setSkyClock(null);
});

section("it outlives its owner", () => {
  const g = withPet();
  hurtPlayer(g.current, g.player, 99999, true);
  run(g, 4);
  ok(g.current.key === "port" && !!pet(g) && companionUp(), "and is there when they wake up");
});

section("a saved companion", () => {
  const g = withPet();
  gainDiamond("white");
  orderIt("guard");
  saveGame(g);
  createGame();
  loadGame();
  ok(companion().kind === "dog" && companion().color === 1 && companion().order === "guard" && companion().set.join() === "white", "comes back as it was");
  const data = JSON.parse(localStorage.getItem("bone-isle-save-v2")!);
  data.companion = { kind: "whale", color: 9, order: "sing", sockets: 50, diamonds: ["red", "glass", "red"], set: ["blue", "red"] };
  localStorage.setItem("bone-isle-save-v2", JSON.stringify(data));
  loadGame();
  const c = companion();
  ok(c.kind === null && c.color === 0 && c.order === "attack" && c.sockets === 3 && c.diamonds.join() === "red" && c.set.join() === "red", "and what no longer exists is forgotten");
});
