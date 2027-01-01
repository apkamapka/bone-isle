"""
What the rules know about the first island: who stands where, what lives where,
the chests, the safe ground and what each part is called.
"""
import numpy as np
from scipy.ndimage import label

import farms
import port as harbour
import shape_of_isle as where
from land import Land
from shapes import grow

box, P = where.P.box, where.P

#: Nobody fights here: the town with its walls, and the harbour with the bay.
HAVENS = [[68, 68, 132, 120], [66, 121, 134, 138], [69, 139, 131, 161]]

#: What the parts are called. Where two overlap, the first one counts.
PLACES = [
    ["Old Town", 68, 68, 132, 120],
    ["Harbour", 66, 121, 134, 161],
    ["The Old Drain", 56, 112, 67, 123],
    ["Wolf Wood", 14, 26, 58, 80],
    ["Boar Oaks", 10, 81, 40, 119],
    ["Drowned Marsh", 14, 117, 66, 163],
    ["Watchtower Ruins", 46, 164, 84, 192],
    ["Old Stones", 66, 17, 84, 32],
    ["Heather Heights", 58, 14, 148, 45],
    ["Mirror Lake", 98, 46, 124, 64],
    ["Spider Wood", 144, 24, 192, 58],
    ["Rat Fields", 140, 97, 162, 116],
    ["Hornet Orchard", 163, 107, 187, 127],
    ["Farmland", 134, 64, 190, 134],
    ["Old Battery", 114, 169, 131, 188],
    ["Wreck Beach", 138, 156, 194, 188],
]

#: Who stands where and looks which way, and how far they stroll. They are in
#: src/content/npcs.ts.
FOLK = (
    # ---- the harbour
    ("oldSailor", 104, 136, "down", dict(left=1, right=1)), ("shipwright", 108, 135, "down", dict(left=1)),
    ("deckhand", 99, 136, "down", dict(left=1, up=1)), ("harbourMaster", 119, 150, "right", dict(left=1, right=1)), ("fisherman", 102, 154, "right", {}),
    # ---- the market and the streets round it
    ("mayor", 98, 94, "down", dict(left=1, down=1)), ("merchant", 85, 96, "down", dict(right=1)), ("baker", 102, 102, "down", dict(right=1)),
    ("priest", 105, 93, "down", dict(left=1, right=1)), ("armourer", 72, 92, "down", dict(left=1, right=1)), ("tailor", 82, 92, "down", dict(right=1)),
    ("blacksmith", 73, 104, "down", dict(left=1)), ("runeSeller", 78, 104, "down", dict(right=1)), ("herbalist", 83, 115, "down", dict(left=1)),
    ("sewerKeeper", 81, 83, "left", {}),
    # ---- over the canal
    ("innkeeper", 120, 92, "down", dict(right=1)), ("bard", 123, 93, "down", dict(left=1)), ("banker", 118, 105, "down", dict(left=1, right=1)),
    # ---- the gates
    ("guardNorth", 97, 73, "down", {}), ("guardEast", 130, 91, "down", {}), ("guardSouth", 93, 113, "down", {}), ("guardWest", 70, 91, "down", {}),
    # ---- outside the walls
    ("lumberjack", 64, 104, "down", dict(left=1, right=1)), ("hunter", 63, 58, "right", dict(right=1)), ("miner", 95, 53, "right", dict(down=1)),
    ("farmer", 147, 86, "down", dict(left=1, right=1, down=1)), ("cartographer", 163, 177, "down", dict(left=1, right=1)),
)


def townsfolk(m: Land) -> None:
    walk = m.walkable()
    for t in m.things:
        walk[t["y"], t["x"]] = False
    for who, x, y, faces, beat in FOLK:
        if not walk[y, x]:
            raise ValueError(f"{who} cannot stand at {x},{y}")
        m.thing(x, y, **{"is": "npc", "who": who, "beat": {"up": 0, "right": 0, "down": 0, "left": 0, **beat}, "faces": faces})


def town(m: Land) -> None:
    # The dead wake up on the square before the church.
    m.thing(102, 92, **{"is": "wake"})
    # The smith's fire and the crystals behind their window are drawn already.
    m.thing(71, 102, **{"is": "structure", "key": "forge", "look": "none"})
    m.thing(77, 102, **{"is": "structure", "key": "tower", "look": "none"})
    x, y = harbour.BERTH
    m.thing(x, y, **{"is": "pier", "ship": list(harbour.BERTH_SHIP)})


#: One time for every character: a little coin and something for the road, more of
#: it the further one has to go.
CHESTS = (
    (3, 87, ["hpPotion", 3], ["goldCoin", 60]),                 # on the sand bank in the west
    (40, 129, ["hpPotion", 5], ["platinumCoin", 1]),            # by the stone in the marsh
    (66, 181, ["healCrystal", 5], ["platinumCoin", 1]),         # behind the watchtower
    (118, 21, ["healCrystal", 10], ["platinumCoin", 2]),        # on the summit
    (95, 12, ["hasteRune", 1], ["platinumCoin", 2]),            # in the cove nobody looks into
    (122, 181, ["arrow", 50], ["platinumCoin", 1]),             # in the old battery
    (174, 173, ["hpPotion", 10], ["platinumCoin", 3]),          # thrown up with the wreck
    (183, 41, ["healRune", 1], ["platinumCoin", 5]),            # where the webs are thickest
)


#: The ways down. Every grate and manhole in the streets is one: none is only drawn.
#: What is drawn there and where its middle and its lower edge are,
#: the square one goes in by (of two by two the upper left one), and where it leads.
#: The squares of the outlets are drawn with the harbour and the marsh.
WAYS = (
    ("sw:manhole_open", 0, 79.5, 84, (79, 83, 1), "sewers", "down into the sewers", "manhole"),
    ("sw:street_grate", 1, 119, 82, (118, 81, 1), "sewers", "down into the sewers", "grate"),
    ("sw:cellar_hatch", 1, 126.5, 83, (126, 82, 1), "sewers", "down to the cellar", "cellar"),
    ("sw:manhole_open", 0, 87.5, 82, (87, 81, 1), "sewers", "down into the sewers", "north street"),
    ("sw:manhole_open", 0, 75.5, 97, (75, 96, 1), "sewers", "down into the sewers", "west street"),
    ("sw:manhole_open", 0, 106.5, 98, (106, 97, 1), "sewers", "down into the sewers", "market"),
    ("sw:manhole_open", 0, 118.5, 97, (118, 96, 1), "sewers", "down into the sewers", "canal"),
    ("sw:manhole_open", 0, 127.5, 92, (127, 91, 1), "sewers", "down into the sewers", "east gate"),
    ("sw:street_grate", 1, 101, 117, (100, 116, 1), "sewers", "down into the sewers", "south street"),
    (None, 0, 0, 0, (*harbour.OUTLET, 1), "sewers", "into the sewers", "quay"),
    (None, 0, 0, 0, (62, 116, 1), "depths", "into the drain", "slope"),
    ("ww:cave_mouth", 0, 89, 44.25, (88, 42, 2), "mine", "into the old mine", "west mouth"),
    ("ww:cave_mouth", 0, 128, 42.25, (127, 40, 2), "mine", "into the old mine", "east mouth"),
)


def keep_free(m: Land) -> None:
    """Before anything is strewn about."""
    for x, y, *_ in CHESTS:
        m.keep(x - 1, y - 1, x + 1, y + 1)
    for name, v, px, py, (x, y, n), *_ in WAYS:
        if name:
            m.put(name, px, py, v, flat=name != "sw:cellar_hatch")
        m.open(x, y, x + n - 1, y + n - 1)
        m.keep(x - 2, y - 1, x + n + 1, y + n + 3)


def ways(m: Land) -> None:
    for *_, (x, y, n), to, label, link in WAYS:
        m.open(x, y, x + n - 1, y + n - 1)
        m.thing(x, y, **{"is": "portal", "to": to, "label": label, "look": "none", "link": link, **({"span": n} if n > 1 else {})})


def reached(m: Land) -> np.ndarray:
    """Every square one can walk to from the church."""
    parts, _ = label(m.walkable())
    return parts == parts[92, 102]


def creatures(m: Land, g: dict[str, np.ndarray]) -> None:
    walk = reached(m)
    for t in m.things:
        walk[t["y"], t["x"]] = False
    for x0, y0, x1, y1 in HAVENS:
        walk &= ~box(x0 - 2, y0 - 2, x1 + 2, y1 + 2)
    free = walk & ~m.taken
    off_road = free & ~grow(g["path"], 1.5)

    def live(kind: str, there: np.ndarray, how_many: int, apart: float, n: int) -> None:
        spots = P.scatter(there, apart, n)[:how_many]
        if len(spots) < how_many:
            print(f"only {len(spots)} of {how_many} {kind} fit (number {n})")
        for x, y in spots:
            m.thing(x, y, **{"is": "monster", "kind": kind})

    corn = grow(farms.grounds()["field"], 1.5)
    marsh = P.poly([(18, 122), (30, 117), (46, 116), (60, 122), (60, 142), (58, 158), (50, 163), (34, 164), (24, 156), (18, 142)])
    woods = where.forests()
    sand = g["sand"]
    high, top = where.highland(), where.summit()
    live("rat", walk & corn & box(142, 98, 159, 116), 11, 3.4, 601)
    live("rat", walk & corn & box(164, 71, 183, 90), 8, 4.0, 602)
    live("slime", free & box(56, 113, 67, 124), 6, 1.9, 603)
    live("hornet", free & box(166, 110, 183, 126), 9, 3.4, 604)
    live("crab", free & sand & box(2, 72, 26, 104), 8, 3.4, 605)
    live("crab", free & sand & box(140, 150, 194, 188), 15, 4.4, 606)
    live("boar", off_road & woods["oak"], 13, 4.0, 607)
    live("toad", free & marsh & grow(g["bog"], 3), 12, 4.0, 608)
    live("snake", off_road & marsh & ~grow(g["bog"], 2), 6, 5.0, 609)
    live("snake", off_road & box(48, 166, 82, 188), 11, 4.4, 610)
    dens = np.zeros_like(free)
    for x, y in ((49, 47), (31, 62), (40, 37)):
        dens |= P.blob(x, y + 1, 7, 6, 0, 0)
    live("wolf", off_road & dens, 12, 3.2, 611)
    live("wolf", off_road & woods["spruce"] & ~dens, 7, 6.0, 612)
    live("snake", off_road & high & ~top & box(60, 17, 90, 42), 7, 5.0, 613)
    live("wolf", off_road & top, 6, 5.0, 614)
    live("boar", off_road & high & ~top & box(112, 17, 146, 40), 6, 5.0, 615)
    live("bat", free & (P.blob(89, 46, 5, 3.4, 0, 0) | P.blob(131, 41, 5, 3.4, 0, 0)), 5, 2.2, 616)
    live("spider", off_road & woods["spider"] & box(144, 24, 164, 58), 7, 4.4, 617)
    live("spider", off_road & woods["spider"] & box(165, 24, 192, 58), 11, 3.6, 618)


def rules(m: Land, g: dict[str, np.ndarray]) -> None:
    town(m)
    ways(m)
    townsfolk(m)
    for x, y, *prize in CHESTS:
        m.chest(x, y, prize)
    creatures(m, g)
