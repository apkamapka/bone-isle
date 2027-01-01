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

/** Somebody with one thing to say. */
const only = (says: TextKey): Talk => ({ says, answers: [{ text: "talk.thanks" }] });

const TABLE = {
  sailor: {
    says: "talk.sailor",
    answers: [{ text: "talk.sailor.who", to: "sailorXebeka" }, { text: "talk.bye" }],
  },
  sailorXebeka: {
    says: "talk.sailor.xebeka",
    answers: [{ text: "talk.sailor.piece", to: "sailorPiece", gives: "isle" }, { text: "talk.bye" }],
  },
  sailorPiece: only("talk.sailor.take"),
  harbourMaster: only("talk.harbourMaster"),
  deckhand: {
    says: "talk.deckhand",
    answers: [{ text: "talk.deckhand.things", to: "deckhandCabin" }, { text: "talk.bye" }],
  },
  deckhandCabin: only("talk.deckhand.cabin"),
  fisherman: only("talk.fisherman"),

  guardNorth: only("talk.guardNorth"),
  guardEast: only("talk.guardEast"),
  guardSouth: only("talk.guardSouth"),
  guardWest: only("talk.guardWest"),
  priest: only("talk.priest"),
  bard: only("talk.bard"),
  baker: only("talk.baker"),
  sewerKeeper: {
    says: "talk.sewerKeeper",
    answers: [{ text: "talk.sewerKeeper.how", to: "sewerKeeperWays" }, { text: "talk.sewerKeeper.below", to: "sewerKeeperKing" }, { text: "talk.bye" }],
  },
  sewerKeeperWays: only("talk.sewerKeeper.ways"),
  sewerKeeperKing: only("talk.sewerKeeper.king"),

  farmer: only("talk.farmer"),
  lumberjack: only("talk.lumberjack"),
  miner: only("talk.miner"),
  cartographer: only("talk.cartographer"),
} satisfies Record<string, Talk>;

export type TalkKey = keyof typeof TABLE;
export const TALKS: Readonly<Record<string, Talk>> = TABLE;
