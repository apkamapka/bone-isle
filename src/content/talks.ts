/**
 * Conversations. Each entry is one thing a townsperson says and what the player
 * may answer; an answer leads to another entry, or ends the talk. The words are
 * in text.ts.
 */
import type { PieceKey } from "./sea.ts";
import type { TextKey } from "./text.ts";

export interface Talk {
  says: TextKey;
  answers: readonly {
    text: TextKey;
    to?: string;
    /** Picking it hands over this piece of the sea map. It is offered only to
     *  someone who does not have it. */
    gives?: PieceKey;
  }[];
}

const TABLE = {
  sailor: {
    says: "talk.sailor",
    answers: [{ text: "talk.sailor.who", to: "sailorXebeka" }, { text: "talk.bye" }],
  },
  sailorXebeka: {
    says: "talk.sailor.xebeka",
    answers: [{ text: "talk.sailor.piece", to: "sailorPiece", gives: "isle" }, { text: "talk.bye" }],
  },
  sailorPiece: { says: "talk.sailor.take", answers: [{ text: "talk.thanks" }] },
} satisfies Record<string, Talk>;

export type TalkKey = keyof typeof TABLE;
export const TALKS: Readonly<Record<string, Talk>> = TABLE;
