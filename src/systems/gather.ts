/** Resource gathering: chop trees, mine rocks. */
import { CRYSTAL_REGROW_S, TREE_REGROW_S, ROCK_REGROW_S, TILE } from "../config.ts";
import { dist } from "../util.ts";
import { sound, floatSelf } from "./fxEvents.ts";
import { ITEMS, addItem } from "../items.ts";
import { canCarry } from "../entities/player.ts";
import type { Player, GatherTask } from "../entities/player.ts";
import type { ItemKind } from "../items.ts";
import type { World } from "../world/types.ts";

/** Perform one chop/mine/pick tick on the player's current gather target. */
export function gatherTick(world: World, p: Player, g: GatherTask): void {
  p.atkCd = p.atkRate;
  // Stop if the backpack is too full to hold what this node yields.
  const gives: ItemKind = g.kind === "tree" ? "wood" : g.obj.gives ?? "stone";
  if (!canCarry(p, gives)) {
    floatSelf(world, p.x, p.y - 26, "too heavy!", "#ff9a5e");
    p.gather = null;
    return;
  }
  if (g.kind === "tree") {
    const tr = g.obj;
    tr.hp--;
    tr.hurtT = 0.15;
    addItem(p.bag, "wood", 1);
    floatSelf(world, tr.tx * TILE + TILE / 2, tr.ty * TILE - 16, "+1 wood", "#b9e07f");
    sound("chop", { world, x: tr.tx * TILE + TILE / 2, y: tr.ty * TILE + TILE / 2 });
    if (tr.hp <= 0) {
      addItem(p.bag, "wood", 2);
      floatSelf(world, tr.tx * TILE + TILE / 2, tr.ty * TILE - 4, "+2 wood", "#b9e07f");
      tr.stump = true;
      tr.respawnT = TREE_REGROW_S;
      world.solid[tr.ty][tr.tx] = false;
      p.gather = null;
    }
  } else {
    const rk = g.obj;
    const name = ITEMS[gives].name.toLowerCase();
    rk.hp--;
    rk.hurtT = 0.15;
    addItem(p.bag, gives, 1);
    floatSelf(world, rk.tx * TILE + TILE / 2, rk.ty * TILE - 4, `+1 ${name}`, "#c8d3d8");
    sound("mine", { world, x: rk.tx * TILE + TILE / 2, y: rk.ty * TILE + TILE / 2 });
    if (rk.hp <= 0) {
      addItem(p.bag, gives, 2);
      floatSelf(world, rk.tx * TILE + TILE / 2, rk.ty * TILE + 8, `+2 ${name}`, "#c8d3d8");
      rk.depleted = true;
      rk.respawnT = rk.gives ? CRYSTAL_REGROW_S : ROCK_REGROW_S;
      world.solid[rk.ty][rk.tx] = false;
      p.gather = null;
    }
  }
}

/** Tick regrowth for trees/rocks. A node won't pop back while the player stands on its tile (avoids
 *  trapping them inside a solid). */
export function tickRegrowth(world: World, dt: number, px: number, py: number, playerHere: boolean): void {
  for (const tr of world.trees) {
    if (!tr.stump) continue;
    tr.respawnT -= dt;
    if (tr.respawnT <= 0 && !(playerHere && dist(px, py, tr.tx * TILE + TILE / 2, tr.ty * TILE + TILE / 2) < 36)) {
      tr.stump = false;
      tr.hp = tr.maxhp;
      world.solid[tr.ty][tr.tx] = true;
    }
  }
  for (const rk of world.rocks) {
    if (!rk.depleted) continue;
    rk.respawnT -= dt;
    if (rk.respawnT <= 0 && !(playerHere && dist(px, py, rk.tx * TILE + TILE / 2, rk.ty * TILE + TILE / 2) < 36)) {
      rk.depleted = false;
      rk.hp = rk.maxhp;
      world.solid[rk.ty][rk.tx] = true;
    }
  }
}
