/** The character's sex: picked once, on the website, and never changed. It decides which body is
 *  drawn and how the texts address the player (Polish past tense, some Spanish and Portuguese
 *  adjectives). It comes from the account and is not part of the save. */

export type Sex = "male" | "female";

/** Exactly the two values the website stores. */
export function isSex(v: unknown): v is Sex {
  return v === "male" || v === "female";
}

let current: Sex = "male";

/** The sex of the character being played. Male where nobody logged in. */
export function playerSex(): Sex {
  return current;
}

export function setPlayerSex(s: Sex): void {
  current = s;
}
