/**
 * Who stands where, as a grid.
 *
 * "Is this square taken?" is asked thousands of times by one search for a way
 * and by one step of a pack, and asking every creature on the map each time is
 * what used to make big groups stutter. A Crowd is read off the world once and
 * then answers in one look.
 */
import type { World } from "./types.ts";

export class Crowd {
  private marks = new Uint32Array(0);
  private stamp = 0;
  private w = 0;

  /** Take the positions of everyone on this map as they are now. */
  read(world: World): this {
    const size = world.w * world.h;
    if (this.marks.length < size) {
      this.marks = new Uint32Array(size);
      this.stamp = 0;
    }
    this.stamp++;
    this.w = world.w;
    for (const m of world.monsters) this.marks[m.ty * this.w + m.tx] = this.stamp;
    for (const n of world.npcs) this.marks[n.ty * this.w + n.tx] = this.stamp;
    return this;
  }

  has(tx: number, ty: number): boolean {
    return this.marks[ty * this.w + tx] === this.stamp;
  }

  /** Someone stepped: their old square is free, the new one is not. */
  move(fromTx: number, fromTy: number, toTx: number, toTy: number): void {
    this.marks[fromTy * this.w + fromTx] = 0;
    this.marks[toTy * this.w + toTx] = this.stamp;
  }
}
