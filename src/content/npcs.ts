/**
 * The townsfolk. One entry is the whole person: what they do for a player
 * (`role`), what they trade, what they call out and which pictures they wear.
 * Where they stand is the map's business (maps.ts).
 *
 * All of them are STAND-INS until pack 8, one for every window a townsperson
 * can open.
 */
import { ITEMS, type ItemKind } from "./items.ts";
import type { NpcDef } from "../entities/npcs.ts";

const GEAR = (Object.keys(ITEMS) as ItemKind[]).filter((k) => ITEMS[k].slot && ITEMS[k].value > 0);

const TABLE = {
  sailor: {
    name: "Old Sailor", title: "Sailor", look: "sailor",
    role: "talk", talk: "sailor",
    voice: ["Fog's thick tonight.", "She drew every one of them, you know."],
  },
  armourer: {
    name: "Armourer", title: "Armourer", look: "armourer",
    role: "shop", greeting: "Good steel, fair price. What'll it be?",
    sells: ["testSword1", "testHelm1", "testBody1", "testLegs1", "testBoots1", "testShield1",
      "testBow1", "trainingArrow", "backpack"],
    buys: ["wood", "stone", "bones", "coal", ...GEAR.filter((k) => ITEMS[k].slot !== "ring" && ITEMS[k].slot !== "amulet")],
    voice: ["Steel! Fresh steel!"],
  },
  herbalist: {
    name: "Herbalist", title: "Herbalist", look: "herbalist",
    role: "shop", greeting: "Potions and remedies, all freshly made.",
    sells: ["hpPotion", "healCrystal", "meat", "mushroom", "amulet", "aolAmulet"],
    buys: ["mushroom", "meat", "ratTail", "wolfSkin", "spiderVenom",
      ...GEAR.filter((k) => ITEMS[k].slot === "ring" || ITEMS[k].slot === "amulet")],
    voice: ["Something for the pain?"],
  },
  clerk: {
    name: "Clerk", title: "Taskmaster", look: "clerk",
    role: "tasks",
    voice: ["Work for idle hands!"],
  },
  tailor: {
    name: "Tailor", title: "Tailor", look: "tailor",
    role: "wardrobe",
    voice: ["That colour? On you? Never."],
  },
  banker: {
    name: "Banker", title: "Money changer", look: "banker",
    role: "exchange",
    voice: ["A hundred gold makes one platinum."],
  },
} satisfies Record<string, NpcDef>;

export type NpcKey = keyof typeof TABLE;
export const NPC_DEFS: Readonly<Record<NpcKey, NpcDef>> = TABLE;
export const NPC_KEYS = Object.keys(TABLE) as NpcKey[];
