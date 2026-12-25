/** The character being played: picked before anything of the world loads (boot.ts) and the same for
 *  the whole visit. Where nobody picked (`npm run dev`, the tests) there is none, and the stand-ins
 *  stay: "Player" over the head, "You" in the chat, the male body. */
import { setPlayerSex, type Sex } from "./sex.ts";

let name: string | null = null;
let id: string | null = null;

/** Enter as this character: its name and its sex, together. */
export function enterAs(c: { readonly id: string; readonly name: string; readonly sex: Sex }): void {
  id = c.id;
  name = c.name;
  setPlayerSex(c.sex);
}

/** The played character's name, or null where nobody logged in. */
export function characterName(): string | null {
  return name;
}

/** Its id in the database, or null where nobody logged in. */
export function characterId(): string | null {
  return id;
}
