/**
 * Conversations. Each entry is one thing a townsperson says and what the player
 * may answer; an answer leads to another entry, or ends the talk. The words are
 * in text.ts.
 */
import type { TextKey } from "./text.ts";

export interface Talk {
  says: TextKey;
  answers: readonly { text: TextKey; to?: string }[];
}

const TABLE = {
  sailor: {
    says: "talk.sailor",
    answers: [{ text: "talk.sailor.who", to: "sailorXebeka" }, { text: "talk.bye" }],
  },
  sailorXebeka: { says: "talk.sailor.xebeka", answers: [{ text: "talk.bye" }] },
} satisfies Record<string, Talk>;

export type TalkKey = keyof typeof TABLE;
export const TALKS: Readonly<Record<string, Talk>> = TABLE;
