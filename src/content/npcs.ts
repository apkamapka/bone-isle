/**
 * The townsfolk. One entry is the whole person: what they do for a player
 * (`role`), what they trade, what they call out and which pictures they wear.
 * Where they stand is the map's business (maps.ts, tools/isle/rules.py), and
 * what they say at length is in talks.ts.
 */
import { ITEMS, type ItemKind } from "./items.ts";
import type { NpcDef } from "../entities/npcs.ts";

const sold = (Object.keys(ITEMS) as ItemKind[]).filter((k) => ITEMS[k].value > 0);
const JEWELS = sold.filter((k) => ITEMS[k].slot === "ring" || ITEMS[k].slot === "amulet");
const GEAR = sold.filter((k) => ITEMS[k].slot && !JEWELS.includes(k));
const TROPHIES = sold.filter((k) => ITEMS[k].trophy);

const TABLE = {
  /* ---------------- the harbour ---------------- */
  oldSailor: {
    name: "Old Sailor", title: "Sailor", look: "oldSailor",
    role: "talk", talk: "sailor",
    voice: ["Fog's thick tonight.", "Big as an island, she is."],
  },
  shipwright: {
    name: "Shipwright", title: "Shipwright", look: "shipwright",
    role: "ship",
    voice: ["Oak for the hull. Always oak.", "She creaks, but she floats."],
  },
  harbourMaster: {
    name: "Harbour Master", title: "Ferry captain", look: "harbourMaster",
    role: "talk", talk: "harbourMaster",
    voice: ["Ferry's ready when you are!"],
  },
  deckhand: {
    name: "Deckhand", title: "Deckhand", look: "deckhand",
    role: "talk", talk: "deckhand",
    voice: ["Mind the rope!", "Heave... ho!"],
  },
  fisherman: {
    name: "Fisherman", title: "Fisherman", look: "fisherman",
    role: "talk", talk: "fisherman",
    voice: ["Shh.", "They're not biting today."],
  },

  /* ---------------- the town ---------------- */
  mayor: {
    name: "Mayor", title: "Taskmaster", look: "mayor",
    role: "tasks",
    voice: ["The town pays for every tail!", "Work for idle hands!"],
  },
  armourer: {
    name: "Armourer", title: "Armourer", look: "armourer",
    role: "shop", greeting: "Good steel, fair price. What'll it be?",
    sells: ["testSword1", "testHelm1", "testBody1", "testLegs1", "testBoots1", "testShield1", "testBow1", "arrow", "trainingArrow"],
    buys: GEAR,
    voice: ["Steel! Fresh steel!"],
  },
  blacksmith: {
    name: "Blacksmith", title: "Blacksmith", look: "blacksmith",
    role: "forge",
    voice: ["Bring me scrap, I'll give you iron.", "Mind the sparks!"],
  },
  runeSeller: {
    name: "Rune Seller", title: "Rune seller", look: "runeSeller",
    role: "tower",
    voice: ["Careful. That one bites.", "Fire, water, or something louder?"],
  },
  herbalist: {
    name: "Herbalist", title: "Herbalist", look: "herbalist",
    role: "shop", greeting: "Potions and remedies, all freshly made.",
    sells: ["hpPotion", "healCrystal", "mushroom"],
    buys: ["mushroom", "slimeJelly", "toadstone", "snakeSkin", "spiderVenom"],
    voice: ["Something for the pain?"],
  },
  merchant: {
    name: "Merchant", title: "Merchant", look: "merchant",
    role: "shop", greeting: "I buy what others throw away. And I sell it again.",
    sells: ["backpack", "arrow", "amulet", "aolAmulet"],
    buys: ["wood", "stone", "bones", "coal", "quartz", ...TROPHIES, ...JEWELS],
    voice: ["Tails, tusks, skins! I buy it all!", "Best price on the island!"],
  },
  innkeeper: {
    name: "Innkeeper", title: "Innkeeper", look: "innkeeper",
    role: "shop", greeting: "Sit down, you look hungry.",
    sells: ["meat", "mushroom"],
    buys: ["meat", "mushroom", "crabClaw"],
    voice: ["Stew's on!", "Wipe your boots."],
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
  priest: {
    name: "Priest", title: "Priest", look: "priest",
    role: "talk", talk: "priest",
    voice: ["Up you get. Again."],
  },
  bard: {
    name: "Bard", title: "Bard", look: "bard",
    role: "talk", talk: "bard",
    voice: ["He has a crown, he has a tail...", "La, la, la-la..."],
  },
  baker: {
    name: "Baker", title: "Baker", look: "baker",
    role: "talk", talk: "baker",
    voice: ["Fresh bread! Mostly fresh!"],
  },
  sewerKeeper: {
    name: "Sewer Keeper", title: "Sewer keeper", look: "sewerKeeper",
    role: "talk", talk: "sewerKeeper",
    voice: ["Hear that? Down there?", "Mind the hole.", "Any grate will do. Down you go."],
  },
  guardNorth: {
    name: "Guard", title: "Guard of the north gate", look: "guard",
    role: "talk", talk: "guardNorth",
    voice: ["Mind the summit. Wolves."],
  },
  guardEast: {
    name: "Guard", title: "Guard of the east gate", look: "guard",
    role: "talk", talk: "guardEast",
    voice: ["New here? Try the rats."],
  },
  guardSouth: {
    name: "Guard", title: "Guard of the south gate", look: "guard",
    role: "talk", talk: "guardSouth",
    voice: ["Harbour's that way."],
  },
  guardWest: {
    name: "Guard", title: "Guard of the west gate", look: "guard",
    role: "talk", talk: "guardWest",
    voice: ["Don't wander off after dark."],
  },

  /* ---------------- outside the walls ---------------- */
  farmer: {
    name: "Farmer", title: "Farmer", look: "farmer",
    role: "talk", talk: "farmer",
    voice: ["Get out of my corn!", "Shoo! SHOO!"],
  },
  hunter: {
    name: "Hunter", title: "Hunter", look: "hunter",
    role: "shop", greeting: "Quiet. What do you need?",
    sells: ["testBow1", "arrow", "steelArrow", "meat"],
    buys: ["wolfSkin", "boarTusk", "snakeSkin", "batWing", "hornetSting", "spiderVenom", "meat", "bones"],
    voice: ["Fresh tracks. An hour old.", "Upwind. Always upwind."],
  },
  lumberjack: {
    name: "Lumberjack", title: "Lumberjack", look: "lumberjack",
    role: "talk", talk: "lumberjack",
    voice: ["Timber!"],
  },
  miner: {
    name: "Miner", title: "Miner", look: "miner",
    role: "talk", talk: "miner",
    voice: ["I'm not going back in there."],
  },
  cartographer: {
    name: "Cartographer", title: "Cartographer", look: "cartographer",
    role: "talk", talk: "cartographer",
    voice: ["Forty paces, then the rock...", "Who moved this beach?"],
  },
} satisfies Record<string, NpcDef>;

export type NpcKey = keyof typeof TABLE;
export const NPC_DEFS: Readonly<Record<NpcKey, NpcDef>> = TABLE;
export const NPC_KEYS = Object.keys(TABLE) as NpcKey[];
