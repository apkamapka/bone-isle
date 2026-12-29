import { ok, section } from "../kit.ts";
import { createGame, buildWorlds } from "../../src/game.ts";
import * as ps from "../../src/systems/playerState.ts";
import * as tw from "../../src/systems/tower.ts";
import * as pvp from "../../src/systems/pvp.ts";
import { isSafeTile } from "../../src/world/collision.ts";
import { saveGame, loadGame, deleteSave } from "../../src/save.ts";
import * as art from "../../src/gfx/sceneryArt.ts";

section("the two skulls", () => {
  ps.resetPlayerState();
  ok(pvp.skull() === "none" && pvp.frags() === 0, "a new character has no skull and no frags");
  ok(
    pvp.pvpArmed() === false,
    "…and the switch starts OFF, so nobody kills a stranger by accident on their first login",
  );
  ok(pvp.pvpArmed() === !ps.safeMode(), "the switch IS secure mode, read the way a player thinks about it");
  pvp.setPvpArmed(true);
  ok(ps.safeMode() === false, "arming the skull clears secure mode");
  ps.setSafeMode(true);
  ok(pvp.pvpArmed() === false, "…and setting secure mode disarms the skull");
  ok(
    pvp.togglePvpArmed() === true && pvp.pvpArmed() === true,
    "the toggle flips and reports the new setting, like chase does",
  );
  const arena = { pvp: true };
  ok(pvp.mayHit(30, 30, arena) === true, "armed, two grown characters may fight");
  pvp.setPvpArmed(false);
  ok(pvp.mayHit(30, 30, arena) === false, "disarmed, the blow does not land at all");
  pvp.setPvpArmed(true);
  ok(pvp.PVP_MIN_LEVEL === 10, "PvP opens at level 10 — the number settled early");
  ok(pvp.mayHit(9, 30, arena) === false, "a level 9 is not a threat…");
  ok(pvp.mayHit(30, 9, arena) === false, "…and is not a target either");
  ok(pvp.mayHit(30, 30, { pvp: true, haven: true }) === false, "…and nobody may fight inside a protection zone");
  ok(pvp.mayHit(30, 30, { pvp: true, party: true }) === false, "…or within a party");
  {
    const { port, isle, hidden } = buildWorlds();
    ok(hidden.pvp && !port.pvp && !isle.pvp, "players may fight only on an island marked for it");
    ok(pvp.mayHit(30, 30, isle) === false, "…and on any other the blow does not land");
    const mob = hidden.mobPosts[0];
    ok(pvp.mayHit(30, 30, { pvp: hidden.pvp, haven: isSafeTile(hidden, mob.tx, mob.ty) }), "…with no sanctuary where the monsters live");
  }
  ps.resetPlayerState();
  pvp.setPvpArmed(true);
  ok(pvp.resolvePlayerHit(30, 30, arena) === true, "an unprovoked blow lands…");
  ok(pvp.skull() === "white", "…and the attacker takes the white skull for starting it");
  ok(Math.abs(pvp.skullLeft() - pvp.WHITE_SKULL_S) < 1e-9, "…for fifteen minutes");
  ps.resetPlayerState();
  pvp.setPvpArmed(true);
  ok(pvp.resolvePlayerHit(30, 30, arena, true) === true, "answering a blow lands too…");
  ok(pvp.skull() === "none", "…and earns NOTHING: the white skull names who started it, not who is fighting");
  ps.resetPlayerState();
  pvp.setPvpArmed(false);
  ok(pvp.resolvePlayerHit(30, 30, arena) === false, "a refused blow…");
  ok(pvp.skull() === "none", "…leaves no mark, because nothing happened");
  ps.resetPlayerState();
  pvp.markAggressor();
  pvp.tickSkull(pvp.WHITE_SKULL_S - 10);
  ok(pvp.skull() === "white", "the white skull is still there ten seconds out");
  pvp.markAggressor();
  ok(
    Math.abs(pvp.skullLeft() - pvp.WHITE_SKULL_S) < 1e-9,
    "…hitting a second person refreshes it rather than shortening it",
  );
  pvp.tickSkull(pvp.WHITE_SKULL_S + 1);
  ok(pvp.skull() === "none" && pvp.skullLeft() === 0, "…and it runs out");
  ps.resetPlayerState();
  pvp.markKiller();
  ok(pvp.skull() === "red" && pvp.frags() === 1, "a kill takes the red skull and counts");
  pvp.markAggressor();
  ok(pvp.skull() === "red", "…and white cannot overwrite red: red already says everything white would");
  pvp.markKiller();
  ok(pvp.frags() === 2, "frags accumulate");
  pvp.tickSkull(pvp.RED_SKULL_S + 1);
  ok(pvp.skull() === "none", "red expires eventually…");
  ok(pvp.frags() === 2, "…but the frags do not: a frag is a fact, not a timer");
  ok(
    pvp.RED_SKULL_S > pvp.WHITE_SKULL_S * 10,
    "…and it lasts far longer than the warning, which is the whole difference",
  );
  ok(pvp.skullIcon("white") === "skullWhite" && pvp.skullIcon("red") === "skullRed", "each skull names its own art");
  ok(pvp.skullIcon("none") === null, "…and a clean character draws nothing at all");
  ps.resetPlayerState();
});

section("the skull is saved", () => {
  ps.resetPlayerState();
  ok(
    ps.active().pvp.skull === "none" && ps.active().pvp.t === 0,
    "a character with no stored standing is clean, which is true of every save ever written",
  );
  deleteSave();
  const g = createGame();
  ok(pvp.pvpArmed() === false, "a brand-new game starts with the skull unlit");
  pvp.markKiller();
  pvp.tickSkull(60);
  pvp.setPvpArmed(true);
  const leftBefore = pvp.skullLeft();
  saveGame(g);
  ps.resetPlayerState();
  ok(pvp.skull() === "none", "…state cleared, so the reload has something to prove");
  loadGame();
  ok(pvp.skull() === "red" && pvp.frags() === 1, "a red skull and its frag survive a reload");
  ok(Math.abs(pvp.skullLeft() - leftBefore) < 1e-6, "…with the clock where it was left, not reset to full");
  ok(pvp.pvpArmed() === true, "…and a switch the player actually pressed is obeyed");
  deleteSave();
  ps.resetPlayerState();
});
