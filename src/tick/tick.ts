/**
 * The game moving on by one frame: everything that happens because time passed
 * rather than because the player asked. It runs without a screen, because the
 * server will run exactly this for every player.
 *
 * The screen's share of the frame (floating numbers, animations, the minimap,
 * windows that close when you walk away, the autosave) is main.ts, which calls
 * `tickGame` once a frame.
 *
 * The order matters: creatures move after the player has, the fed clock runs
 * after the debts, and the portals come last, so a player who is carried away
 * is carried once the frame is done.
 */
import { respawnInTown, type Game } from "../game.ts";
import { MONSTERS_ENABLED, RESPAWN_RETRY_S, FED_HP_PER_S, MELEE_REACH_PX, MIN_ELEMENTAL_DAMAGE } from "../config.ts";
import { dist, rndi } from "../util.ts";
import { playerSpeed } from "../entities/player.ts";
import { updateMonsters, MONSTER_DEFS, spawnAtPost, tickMonsterSlows } from "../entities/monsters.ts";
import { updateNpcs } from "../entities/npcs.ts";
import { toTile, glideWalker, tryStep, stepDir, atCenter } from "../world/grid.ts";
import { lineOfSight, isSafeTile } from "../world/collision.ts";
import { hurtPlayer, takeDues } from "../systems/combat.ts";
import { gatherTick, tickRegrowth } from "../systems/gather.ts";
import { markBattle } from "../systems/battle.ts";
import { tickCrystalCooldown } from "../systems/crystals.ts";
import { tickSkull } from "../systems/pvp.ts";
import { tickBuffs, debtBite } from "../systems/buffs.ts";
import { ELEMENT_COLOR, elementEdgeMultiplier } from "../systems/elements.ts";
import { playerElement } from "../systems/tower.ts";
import { chasing } from "../systems/playerState.ts";
import { groundDecays } from "../systems/containers.ts";
import { updateMonsterSpells } from "../systems/monsterSpells.ts";
import { tickBlows } from "../systems/blows.ts";
import { tickFields } from "../systems/fields.ts";
import { dirToward } from "../systems/anims.ts";
import { tickVoices } from "../systems/voices.ts";
import { mobDamageMult } from "../systems/elite.ts";
import { floatAt } from "../systems/fxEvents.ts";
import { tell, withinReach, structInReach } from "../intents/actor.ts";
import type { TickControls, TickReport } from "./controls.ts";
import { targetPoint, targetStruct, gatherPoint, attackMode } from "./targets.ts";
import { walkGrid, playerOcc, coolRoute, forgetRoute } from "./walk.ts";
import { strike, tickRangedFire, tickMeleeFire, coolArrowWarning, tickPlayerBurn, tickMonsterBurn } from "./fight.ts";
import { checkAltars, checkLanding, checkPortals } from "./places.ts";
import { tickVoyage } from "./voyage.ts";
import { besidePlayer, takesBlow, tickCompanion } from "./companion.ts";
import { tickBarriers } from "../world/barriers.ts";

export function tickGame(g: Game, dt: number, c: TickControls): TickReport {
  const P = g.player;
  const world = g.current;
  P.tpCd = Math.max(0, P.tpCd - dt);
  P.atkCd = Math.max(0, P.atkCd - dt);
  coolRoute(P, dt);
  tickCrystalCooldown(dt);
  /* The skull's clock runs whatever the player is doing: neither dying nor standing still launders
   * a kill. */
  tickSkull(dt);

  // Bodies lie their time out wherever they are, also on maps nobody is on.
  for (const w of Object.values(g.worlds)) {
    for (let i = w.corpses.length - 1; i >= 0; i--) {
      w.corpses[i].t -= dt;
      if (w.corpses[i].t <= 0) w.corpses.splice(i, 1);
    }
  }

  // What was swung or shot a moment ago arrives now, and what others finished
  // off pays its share to whoever helped.
  tickBlows(world, dt);
  takeDues(world, P);

  // death → waking up in town
  if (P.dead) {
    P.deadT -= dt;
    if (P.deadT <= 0) respawnInTown(g);
    tickCompanion(g, dt);
    tickFields(dt);     // the ground the spell set alight still burns out on time
    // The long locks keep counting while you are face down.
    tickBuffs(P.buffs, dt);
    // …and so does the cast behind it: a creature rooted in its windup when
    // you died would still be rooted when you walked back in.
    updateMonsterSpells(g.current, dt, { tx: P.tx, ty: P.ty, dead: true }, () => {}, besidePlayer(g));
    return { dead: true, steered: false };
  }

  let steered = false;

  // With a bow equipped (and arrows), an attack target is a "kite" target:
  // it survives manual movement so you can shoot and run (Tibia-style).
  const mode = attackMode(g);
  const kiting = !!P.target
    && (P.target.kind === "mob" || P.target.kind === "dummy")
    && mode.ranged;
  // A MELEE attack on a monster is just as sticky now: the marked target
  // survives manual movement, and tickMeleeFire below swings whenever the
  // monster is in reach — so you can step around, loot, and keep fighting.
  const holdMelee = !!P.target && P.target.kind === "mob" && !mode.ranged;

  // movement: WASD/joystick overrides auto-actions.
  /* A box on screen stops the feet. */
  if (c.reading()) { P.dest = null; P.gather = null; }
  const ax = c.reading() ? { dx: 0, dy: 0 } : c.axis();
  // Tibia-style grid walking: whatever state we're in, ALWAYS finish the in-flight glide toward the
  // current tile centre FIRST.
  let budget = playerSpeed(P) * dt;
  budget = glideWalker(P, budget);
  if (ax.dx || ax.dy) {
    P.dest = null; P.gather = null;
    steered = true; // the client forgets a body it was walking the player to
    if (!kiting && !holdMelee) P.target = null; // non-combat targets still drop
    const occ = playerOcc(world);
    for (;;) {
      if (budget <= 0) break;
      const { sx, sy } = stepDir(ax.dx, ax.dy);
      if (!sx && !sy) break;
      // diagonal blocked → slide along whichever axis is free (wall hugging)
      if (!tryStep(world, P, sx, sy, occ)
        && !(sx && sy && (tryStep(world, P, sx, 0, occ) || tryStep(world, P, 0, sy, occ)))) break;
      budget = glideWalker(P, budget); // glide onto the freshly-claimed tile
    }
    forgetRoute(P); // manual steps invalidate any cached auto-route
    P.dir = dirToward(ax.dx, ax.dy, P.dir);
  } else if (P.dest) {
    const gx = toTile(P.dest.x);
    const gy = toTile(P.dest.y);
    const there = P.tx === gx && P.ty === gy && atCenter(P);
    if (there) P.dest = null;
    else {
      const moved = walkGrid(g, world, gx, gy, budget);
      if (P.tx === gx && P.ty === gy && atCenter(P)) P.dest = null;
      // unreachable click (water, rock): the best-effort route ended — stop
      else if (!moved && atCenter(P)) P.dest = null;
    }
  } else if (P.target && !kiting) {
    // melee / walk-up targets: approach along the grid, then act.
    const chaseBlocked = !chasing()
      && (P.target.kind === "mob" || P.target.kind === "dummy");
    const tp = targetPoint(g);
    if (tp) {
      // Anything that OPENS A PANEL is measured with the very rule the panel closes on.
      const t = P.target;
      const inReach = t.kind === "corpse" || t.kind === "ground" || t.kind === "barrier" ? withinReach(g, tp.x, tp.y)
        : t.kind === "structure" ? (() => { const st = targetStruct(g, t); return !!st && structInReach(g, st); })()
        : dist(P.x, P.y, tp.x, tp.y) <= (t.kind === "dummy" || t.kind === "mob" ? mode.reach : MELEE_REACH_PX);
      if (inReach) resolveTarget(g, c);
      else if (chaseBlocked) {
        // standing our ground: keep the mark, take no step. tickMeleeFire
        // below still swings the moment the creature walks into reach.
      } else {
        const moved = walkGrid(g, world, toTile(tp.x), toTile(tp.y), budget, t.kind === "mob" || t.kind === "npc");
        // the route ran out without arriving (walled-in chest, corpse across
        // water): let go rather than shuffle against the obstacle forever
        if (!moved && atCenter(P) && (t.kind === "corpse" || t.kind === "structure" || t.kind === "ground" || t.kind === "barrier")) {
          P.target = null;
          tell(g, "too far away", "#e0a06a");
        }
      }
    }
  } else if (kiting) {
    // idle bowman: close the gap when the target drifted out of range OR a
    // wall blocks the shot (walk around the corner instead of standing dumb)
    const tp = targetPoint(g);
    if (tp) {
      const d = dist(P.x, P.y, tp.x, tp.y);
      const blocked = P.target?.kind === "mob" && !lineOfSight(world, P.x, P.y, tp.x, tp.y);
      // Standing archer: hold the spot and let the shot lapse rather than
      // walking into the pack. This is the case the switch was asked for.
      if (chasing() && (d > mode.reach || blocked)) walkGrid(g, world, toTile(tp.x), toTile(tp.y), budget, true);
    }
  } else if (P.gather) {
    const gp = gatherPoint(g);
    if (gp) {
      const d = dist(P.x, P.y, gp.x, gp.y);
      if (d > MELEE_REACH_PX) walkGrid(g, world, toTile(gp.x), toTile(gp.y), budget);
      else if (P.atkCd <= 0 && P.gather) {
        gatherTick(world, P, P.gather);
      }
    }
  }

  // Ranged fire pass: with a bow, keep shooting the kept target whenever it's in
  // range and off cooldown — whether we're standing still or kiting on the move.
  if (kiting) tickRangedFire(g, mode);
  // Melee fire pass — the sword-arm mirror of the above: the marked monster
  // eats a swing whenever it's within reach and the attack is off cooldown,
  // even while the player is walking or has a loot window open.
  else if (holdMelee) tickMeleeFire(g);

  // monsters attack the player (only on dangerous islands)
  if (!world.safe) {
    updateMonsters(world, dt, P, (m, ranged) => {
      /* Nobody is hurt on a protected square: a creature cannot walk in, but it could still shoot
       * in. Asked where the player stands right now, so stepping in cuts a bolt already loosed. */
      if (isSafeTile(world, P.tx, P.ty)) return;
      markBattle();
      const d = MONSTER_DEFS[m.kind];
      const roll = ranged && d.ranged ? d.ranged.dmg : d.dmg;
      const dmg = Math.round(rndi(roll[0], roll[1]) * mobDamageMult(m));
      if (!takesBlow(g, m, dmg)) hurtPlayer(world, P, dmg);
    });
    // respawns — never on top of the player (Tibia: nothing spawns on screen);
    // if the whole area is camped, the respawn retries a few seconds later.
    if (MONSTERS_ENABLED) {
      for (let i = world.respawns.length - 1; i >= 0; i--) {
        const r = world.respawns[i];
        r.t -= dt;
        if (r.t <= 0) {
          // Every creature in the game is posted, so this is the only path left: it goes back to
          // the square the map's author drew it on, or — if the player is standing there — to the
          // nearest free ring around it.
          const done = r.guard
            ? spawnAtPost(world, r.kind, r.guard.tx, r.guard.ty, P)
            : false;
          if (done) world.respawns.splice(i, 1);
          else r.t = RESPAWN_RETRY_S;
        }
      }
    }
  }

  /* Dropped items fade from the ground after their lifetime (1h) — except CONTAINERS, which never
   * do. */
  for (let i = world.ground.length - 1; i >= 0; i--) {
    if (!groundDecays(world.ground[i])) continue;
    world.ground[i].t -= dt;
    if (world.ground[i].t > 0) continue;
    // a loot bag rotting out from under an open window takes the window with
    // it, or the player is left dragging things into nowhere — the client sees
    // it is gone (main.ts, `sweepVanished`)
    world.ground.splice(i, 1);
  }

  /* Rune effects, and Fury's bill. */
  tickMonsterSlows(world, dt);
  const bites = tickBuffs(P.buffs, dt);
  if (bites > 0 && !P.dead) {
    for (let i = 0; i < bites && !P.dead; i++) {
      hurtPlayer(world, P, debtBite(P.maxhp), true);
    }
  }

  // fed regeneration (Tibia-style): HP trickles back only while fed. The fed
  // clock ticks down regardless of HP, exactly like the original.
  if (P.fedS > 0) {
    P.fedS = Math.max(0, P.fedS - dt);
    if (!P.dead && P.hp < P.maxhp) P.hp = Math.min(P.maxhp, P.hp + FED_HP_PER_S * dt);
  }

  // "no arrows" may be said again once its clock runs out
  coolArrowWarning(P, dt);

  // the burning ground is NOT cosmetic — it hurts — so it ages on the game's
  // beat; the spell art around it is the client's
  tickFields(dt);
  // monster casts: windups landing, and the ground they left on fire.
  updateMonsterSpells(world, dt, { tx: P.tx, ty: P.ty, dead: P.dead }, (dmg, el, name) => {
    markBattle();
    const adjusted = Math.max(MIN_ELEMENTAL_DAMAGE,
      Math.round(dmg * elementEdgeMultiplier(el, playerElement())));
    hurtPlayer(world, P, adjusted, true);
    // Only the discrete hits announce themselves.
    if (name) floatAt(world, P.x, P.y - 26, name, ELEMENT_COLOR[el]);
  }, besidePlayer(g));

  tickPlayerBurn(g, world, dt);
  tickMonsterBurn(g, world);
  checkAltars(g, world);
  checkLanding(g, world);

  tickRegrowth(world, dt, P.x, P.y, true);
  tickBarriers(world, dt, P);
  tickCompanion(g, dt);
  tickVoices(world, dt, P.x, P.y);
  updateNpcs(world, dt, P.x, P.y);
  tickVoyage(g, dt);
  checkPortals(g, c);
  return { dead: false, steered };
}

/** The mark is in reach: fight it, or hand it over to be used. */
function resolveTarget(g: Game, c: TickControls): void {
  const P = g.player;
  const t = P.target;
  if (!t) return;
  if (t.kind === "mob" || t.kind === "dummy") {
    strike(g, t);
    return;
  }
  c.arrive(t);
  P.target = null;
}
