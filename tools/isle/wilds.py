"""
Everything outside the wall that is not a farm: forests, the highland, the swamp,
beaches and ruins, and the places creatures have made their own.
"""
import numpy as np
from scipy.ndimage import binary_dilation, binary_opening

import shape_of_isle as where
from farms import fence, m_or
from houses import Builder, widened
from land import FREE, HIDES, STOPS, Land
from mapdraw import TILE
from nature import WW
from shapes import beside, big, grow, tidy, wavy

box, P = where.P.box, where.P

#: Trees stand on the squares, but not all in the middle of theirs.
SHIFTS = ((0, 0), (-7, -4), (7, -2), (3, -8))
TREES = {
    "oak_1", "oak_2", "oak_3", "old_oak", "maple_1", "maple_2", "maple_3", "birch_1", "birch_2", "birch_pair", "willow_1", "willow_2",
    "spruce_1", "spruce_2", "spruce_3", "spruce_4", "spruce_5", "pine_1", "pine_2", "pine_3", "dead_tree_1", "dead_tree_2", "dead_tree_3",
    "swamp_tree_1", "swamp_tree_2", "swamp_tree_3", "swamp_tree_4", "swamp_tree_5", "apple_tree",
}


def strew(m: Land, cells: np.ndarray, kinds: dict[str, float], apart, n: int) -> None:
    """Things here and there: `kinds` with how many of each for one another."""
    rng = P.rng(n)
    names = list(kinds)
    odds = np.array([kinds[k] for k in names], float)
    odds /= odds.sum()
    for x, y in P.scatter(cells & ~m.taken & (m.solid == FREE), apart, n):
        kind = names[int(rng.choice(len(names), p=odds))]
        pack, thing = kind.split(":") if ":" in kind else ("ww", kind)
        if thing in TREES:
            m.tree(f"{pack}:{thing}", x, y, SHIFTS[int(rng.integers(len(SHIFTS)))], ("ww:stump", int(rng.integers(2))))
            continue
        p = m.packs.pic(f"{pack}:{thing}")
        v = int(rng.integers(len(p.day))) if p.is_set else 0
        if thing == "boulders":
            m.rock(f"{pack}:{thing}", x, y, v)
        elif p.solid:
            # Something long needs its neighbours' squares as well.
            half = max(a + w - p.foot[0] for a, _, w, _ in p.solid) / TILE
            if half <= 0.5 or not (m.taken | (m.solid != FREE))[y, max(0, int(x + 0.5 - half)):int(x + 0.5 + half) + 1].any():
                m.put(f"{pack}:{thing}", x + 0.5, y + 1, v)
        else:
            m.put(f"{pack}:{thing}", x + 0.5 + rng.uniform(-0.3, 0.3), y + 1 - rng.uniform(0, 0.4), v)


def crossing(m: Land, x: int, y: int, way: str, river: np.ndarray) -> None:
    """A wooden bridge three squares wide. `way`: "we" for a road that runs west to
    east over a river between x - 2 and x + 2, "ns" for one from north to south."""
    if "wide bridge" not in m.made:
        m.own("wide bridge", widened(m.packs.pic("ww:bridge_long_west_east_floor"), "", "y", (44, 68), 2))
        m.own("wide bridge ns", widened(m.packs.pic("ww:bridge_long_north_south"), "", "x", (20, 44), 2))
    if way == "we":
        m.put("own:wide bridge", x + 0.5, y + 2.25, solid=None)
        m.put("ww:bridge_long_west_east_front", x + 0.5, y + 2.25, solid=None, low=6)
        x0, x1, y0, y1 = x - 2, x + 2, y - 1, y + 1
        m.solid[y0 - 1, x0:x1 + 1] = np.maximum(m.solid[y0 - 1, x0:x1 + 1], np.where(river[y0 - 1, x0:x1 + 1], STOPS, m.solid[y0 - 1, x0:x1 + 1]))
    else:
        m.put("own:wide bridge ns", x + 0.5, y + 3.25, solid=None)
        x0, x1, y0, y1 = x - 1, x + 1, y - 2, y + 2
    if (river[y0:y1 + 1, x0 - 1] if way == "we" else river[y0 - 1, x0:x1 + 1]).any() or (river[y0:y1 + 1, x1 + 1] if way == "we" else river[y1 + 1, x0:x1 + 1]).any():
        raise ValueError(f"the river at {x},{y} is wider than the bridge")
    m.open(x0, y0, x1, y1)
    m.ground[y0:y1 + 1, x0:x1 + 1] = "_"
    # Further to the south than elsewhere: no crown may hang over the railing.
    m.keep(x0 - 2, y0 - 1, x1 + 2, y1 + 5)


def small_crossing(m: Land, x: int, y: int) -> None:
    """The small bridge over a brook at x and x + 1. The pack has it one square wide,
    here it is two, like the road: y and y + 1."""
    m.own("small bridge", widened(m.packs.pic("ww:bridge_west_east_floor"), "", "y", (44, 68), 1))
    m.put("own:small bridge", x + 1, y + 2 + 12 / TILE, solid=None)
    m.put("ww:bridge_west_east_front", x + 1, y + 2 + 12 / TILE, solid=None, low=6)
    m.open(x - 1, y, x + 2, y + 1)
    m.ground[y:y + 2, x:x + 2] = "_"
    m.solid[y - 1, x - 1:x + 3] = np.maximum(m.solid[y - 1, x - 1:x + 3], STOPS)
    m.keep(x - 2, y - 1, x + 3, y + 6)


def boardwalk(m: Land, x: int, y: int, way: str, long: bool = True) -> None:
    """Old planks over the bog, one square wide: from x, y on to the east (we) or to
    the south (ns), six squares or three."""
    n = 6 if long else 3
    name = f"ww:boardwalk_{'long' if long else 'short'}_{'west_east' if way == 'we' else 'north_south'}"
    if way == "we":
        m.put(name, x + n / 2, y + 1.25, solid=None)
        x1, y1 = x + n - 1, y
    else:
        m.put(name, x + 0.5, y + n + 0.25, solid=None)
        x1, y1 = x, y + n - 1
    m.open(x, y, x1, y1)
    m.ground[y:y1 + 1, x:x1 + 1] = "_"
    # Nothing right before either end, or the planks lead into the reeds.
    on = 3 if way == "we" else 1
    m.keep(x - on, y - 4 + on, x1 + on, y1 + 4 - on)


def narrow(bog: np.ndarray, n: int, how_many: int) -> list[tuple[int, int]]:
    """Where the bog is `n` squares from north to south, with room to step off on
    both sides: up to so many places, none near another."""
    h, w = bog.shape
    dry = lambda y, x: not bog[y, x - 1:x + 2].any() and not bog[y - 1 if y < h // 2 else y, x]
    out: list[tuple[int, int]] = []
    for x in range(20, 64):
        for y in range(118, 162):
            if bog[y:y + n, x].all() and dry(y - 1, x) and dry(y + n, x) and all(abs(x - a) + abs(y - b) > 8 for a, b in out):
                out.append((x, y))
    return out[:how_many]


def marsh() -> np.ndarray:
    return P.poly([(18, 122), (30, 117), (46, 116), (60, 120), (67, 127), (66, 142), (64, 156), (50, 163), (34, 164), (24, 156), (18, 142)], 301, 2.5, 4)


class Wilds:
    def __init__(self, m: Land, b: Builder, g: dict[str, np.ndarray]):
        self.m, self.b, self.g = m, b, g
        road = g["path"] | g["built"]
        # Roads stay in sight: no tree right beside one, nor so near to the south
        # of one that its crown would hang over it.
        self.clear = binary_dilation(road, np.ones((3, 3))) | m_or(*(np.roll(road, d, 0) for d in (1, 2, 3)))
        # Nor one that hides a farmer's fence.
        fences = (m.solid > 0) & box(134, 66, 188, 130)
        self.clear |= binary_dilation(fences, np.ones((3, 3))) | m_or(*(np.roll(fences, d, 0) for d in (2, 3)))
        self.land = g["ground"] & ~g["built"] & ~g["river"] & ~g["bog"]
        self.woods = where.forests()

    def by_road(self, name: str, x: int, y: int, v: int = 0) -> None:
        """Beside the road, on the square nearest to this one."""
        path, m = self.g["path"], self.m
        near = binary_dilation(path, np.ones((3, 3))) & ~path & self.land & ~m.taken
        ys, xs = np.nonzero(near)
        i = int(np.argmin((xs - x) ** 2 + (ys - y) ** 2 + 0.01 * ys))
        m.put(name, xs[i] + 0.5, ys[i] + 1, v)
        m.keep(xs[i] - 1, ys[i] - 1, xs[i] + 1, ys[i] + 2)      # in sight, with no tree before it

    def dry(self, x: float, y: float) -> tuple[float, float]:
        """The nearest place to this one that is out of the bog, with a square to spare."""
        ys, xs = np.nonzero(~grow(~self.land, 1.5) & ~self.g["path"] & ~self.m.taken)
        i = int(np.argmin((xs + 0.5 - x) ** 2 + (ys + 1 - y) ** 2))
        return (x, y) if (int(y - 0.01), int(x)) == (ys[i], xs[i]) else (xs[i] + 0.5, ys[i] + 1)

    # ---- before anything is scattered: the places

    def places(self) -> None:
        m, put = self.m, self.m.put
        r = self.g["river"]
        for name, way in (("west", "we"), ("north west", "we"), ("east", "ns")):
            crossing(m, *where.CROSSINGS[name], way, r)
        small_crossing(m, *where.CROSSINGS["highland"])
        self.lake()
        self.highland()
        self.wolves()
        self.boars()
        self.woodcutter()
        self.swamp()
        self.ruins()
        self.fort()
        self.beach()
        self.spiders()
        self.roadside()

    def lake(self) -> None:
        put = self.m.put
        for name, x, y in (("duck_drake_right", 107, 53), ("duck_hen_right", 108.6, 54), ("duck_hen_left", 115, 52), ("duck_drake_left", 118, 54.4)):
            put(f"ww:{name}", x, y, solid=None)
        for x, y, v in ((104.5, 55, 0), (112, 57.4, 1), (119, 51, 2), (106, 50.6, 3), (116.6, 56, 0), (110.4, 55.8, 2)):
            put("ww:lilies", x, y, v)
        put("ww:heron_idle_left", 120.6, 49.4, solid=None)
        boardwalk(self.m, 105, 56, "ns", False)
        put("ww:boat_wood", 103.6, 57.4, solid=None); put("sh:fish_baskets", 103, 60.6, 0); put("ww:log", 100.5, 59)
        self.by_road("fh:signpost", 99, 58, 3); self.by_road("fh:road_lantern", 91, 63); self.by_road("fh:road_lantern", 100, 48); put("fh:shrine", 91, 52)

    def highland(self) -> None:
        """Heather and wind, and a circle of stones older than the town."""
        put = self.m.put
        cx, cy = 76, 25
        put("ww:dolmen", cx, cy - 1.2)
        for i, (dx, dy) in enumerate(((-4.5, -1), (-5, 1.8), (-2.5, 3.4), (1, 3.8), (4, 2.6), (5.2, 0), (3.6, -2.4))):
            put("ww:standing_stones", cx + dx + 0.0, cy + dy, i)
        self.m.keep(cx - 6, cy - 3, cx + 6, cy + 7)
        put("ww:campfire_out", 91.5, 24.4); put("ww:log", 93.6, 23.6, 1); put("ww:bones", 90, 23.4, 1)
        put("ww:standing_stones", 105.5, 20.6, 2); put("ww:standing_stones", 101.5, 21.4, 0)
        put("ww:heron_idle_right", 115.4, 26, solid=None)
        self.m.keep(106, 20, 115, 21)                       # the only way past the tarn
        self.by_road("fh:signpost", 95, 39, 2); self.by_road("fh:signpost", 99, 33, 0)

    def wolves(self) -> None:
        """Three dens, the last one far in the corner."""
        put = self.m.put
        for x, y in ((49, 47), (31, 62), (40, 37)):
            put("fh:wolf_den", x, y, solid=HIDES, deep=2)
            self.m.keep(x - 4, y - 2, x + 3, y + 3)
            for i, (dx, dy) in enumerate(((-3.2, 0.6), (2.8, 1.4), (-1.4, 2.4), (3.6, -0.6))):
                put("fh:bones", x + dx, y + dy, i, solid=None)
            for i, (dx, dy) in enumerate(((0.5, 1.5), (-1.5, 1.7), (1.6, 2.7))):
                put("fh:wolf_tracks", x + dx, y + dy, (i * 2 + x) % 4)
        # the hunter's camp on the near side of the river
        put("fh:tent", 63.5, 56, solid=STOPS, deep=2); put("fh:hide_rack", 67.6, 55.4); put("fh:campfire_kettle", 65.6, 58, solid=STOPS)
        put("fh:logs", 61, 58.4, 0); put("fh:stumps", 68.6, 58, 0)
        self.m.keep(60, 53, 70, 58)

    def boars(self) -> None:
        """Ground they have been digging up."""
        m, put = self.m, self.m.put
        rooted = m_or(P.blob(26, 100, 4.5, 3.2, 311, 0.35, 2), P.blob(31, 88, 3.4, 2.4, 312, 0.35, 2), P.blob(23, 113, 4, 2.8, 313, 0.35, 2), P.blob(33, 111, 3, 2.2, 314, 0.35, 2))
        rooted = tidy(rooted & self.land & ~self.g["path"] & ~m.taken)
        m.shapes_16("rooted", "fh", "terrain/fh_rooted_ground.png", rooted)
        m.taken |= rooted
        for x, y, v in ((27, 101, 0), (31.4, 88.4, 1), (22.6, 113.4, 0), (33.4, 111.6, 1), (24.4, 99, 1)):
            put("fh:mud_wallow", x, y + 1, v)
        put("ww:old_oak", 26.5, 96); put("ww:old_oak", 24.5, 108.6)
        put("ww:log", 29.5, 104, 0); put("ww:log", 21.5, 91, 1)

    def woodcutter(self) -> None:
        put = self.m.put
        put("fh:woodcutter_hut", 63, 102, solid=HIDES, deep=4)
        for name, x, y, v in (("logs", 59.4, 104.6, 1), ("logs", 66, 105, 2), ("planks", 62.4, 106.6, 0), ("planks", 59.6, 101, 1), ("stumps", 66.6, 102.4, 1),
                              ("stumps", 61.4, 109, 0), ("stumps", 65.4, 108.6, 2), ("stumps", 60.4, 98.8, 0), ("firewood", 66, 99.6, 0)):
            put(f"fh:{name}", x, y, v)
        self.m.keep(58, 97, 67, 109)

    def swamp(self) -> None:
        m, put = self.m, self.m.put
        bog = self.g["bog"]
        # From the southern shore to the islet with the stone, and further planks
        # wherever the bog is narrow.
        boardwalk(m, 38, 132, "ns")
        boardwalk(m, 38, 138, "ns", False)
        for x, y in narrow(bog & ~grow(m.ground == "_", 6), 3, 4):
            boardwalk(m, x, y, "ns", False)
        put("ww:standing_stones", 38.5, 130.8, 1)
        for x, y in ((36.6, 131.6), (40.4, 131.4)):
            put("ww:mushrooms_glow_green_2", x, y)
        put("ww:boat_wood", 47.4, 139, solid=None); put("ww:bones", *self.dry(55.6, 143.6), 1); put("ww:log", *self.dry(57, 135.6), 1)
        put("fh:broken_cart", 57.4, 128); self.by_road("fh:signpost", 60, 119, 3)
        for x, y in ((31, 137), (44, 144), (55, 146.6), (27, 149)):
            x, y = self.dry(x, y)
            put("fh:snake_nest", x, y); put("fh:snake_skin", *self.dry(x + 2.4, y + 0.6), int(x // 3) % 2)
        # the mouth of the flooded sewers
        put("sw:outlet_slope_open", 62.5, 117, solid=HIDES, deep=2)
        for name, x, y in (("slime_puddle_1", 57.4, 121), ("slime_puddle_2", 64.6, 118.8), ("slime_puddle_3", 62, 120.6), ("slime_puddle_3", 58.6, 117), ("slime_puddle_1", 65.4, 121.6)):
            put(f"fh:{name}", x, y)
        m.keep(58, 114, 67, 122)

    def ruins(self) -> None:
        """What is left of a watchtower on the headland, and who lives there now."""
        put = self.m.put
        put("fh:watchtower", 64, 172, solid=HIDES, deep=4)
        for x, y, v in ((59, 170.4, 1), (69.6, 172.6, 2), (60, 176.4, 3), (68.6, 178, 0), (72, 168.4, 3), (56.6, 178.4, 0)):
            put("fh:wall_ruins", x, y, v, solid=HIDES)
        for x, y in ((66.6, 175.4), (73.4, 177.6), (62, 181.4), (57, 173.6)):
            put("fh:snake_nest", x, y); put("fh:snake_skin", x - 2, y + 0.8, x > 63)
        put("ww:campfire_out", 65.4, 180.4); put("fh:bones", 70.4, 175, 2); self.by_road("fh:signpost", 62, 160, 0)
        self.m.keep(62, 170, 66, 175)

    def fort(self) -> None:
        """The old battery over the mouth of the bay."""
        m, b = self.m, self.b
        cells = {(x, 173): None for x in range(118, 129) if x not in (122, 123, 124)}
        cells |= {(x, 183): None for x in range(118, 129) if x != 126}
        cells |= {(118, y): None for y in range(173, 184)} | {(128, y): None for y in range(173, 184) if not 177 <= y <= 180}
        cells[120, 183] = cells[127, 173] = "broken"
        cells[124, 183], cells[120, 173] = "ivy", "ivy"
        b.wall({c: k for c, k in cells.items() if self.g["ground"][c[1], c[0]]})
        for x, y in ((118, 173), (118, 183), (128, 183)):
            m.put("tt:wall_tower", x + 0.5, y + 1 + 2 / TILE, solid=HIDES, deep=3, low=2)
        put = m.put
        put("sh:deck_cannon", 121.5, 179, 1); put("sh:deck_cannon", 124.5, 179, 1); put("tt:brazier_out", 123, 176.6); put("tt:crates", 126.4, 175.4, 1)
        put("tt:barrels", 120.4, 175.6, 0); put("fh:bones", 126, 178.4, 0, solid=None)
        m.keep(118, 170, 128, 183)

    def beach(self) -> None:
        """The ship that did not find the harbour."""
        put = self.m.put
        put("ww:wreck", 171, 168, solid=HIDES, deep=2)
        for name, x, y in (("drift_crate", 178, 180), ("drift_planks", 186.4, 171), ("drift_barrel", 183.6, 176.4)):
            put(f"sh:{name}", x, y, solid=None)
        put("sh:barrels", 166.4, 170.4, 0); put("sh:crates", 174.6, 171.4, 1); put("sh:plank_stack", 168, 173.4); put("ww:bones", 164.6, 166.6, 2)
        put("tt:boat_green", 160.6, 178, solid=STOPS); put("sh:nets", 143, 180.4, 0); put("sh:boat_ashore", 139.6, 182.2); put("ww:campfire_out", 146.6, 179.6)
        self.m.keep(141, 178, 145, 181); self.m.keep(137, 180, 142, 185)
        put("sh:boat_ashore", 17, 92.6); put("sh:nets", 16.6, 97, 1); put("ww:log", 18, 80.6)
        self.m.keep(13, 90, 19, 99)
        self.jetty()
        self.m.keep(164, 162, 178, 171)
        # somebody has been living off it
        put("fh:tent", 162, 176, solid=STOPS, deep=2); put("ww:campfire", 165.5, 178, solid=STOPS); put("tt:crates", 159.4, 177, 2)
        put("sh:rope_coils", 158.6, 174, 1); put("sh:barrels", 164.6, 174.4, 2); put("sh:warning_board", 156, 168.6); put("ww:log", 166.4, 180, 0)
        self.m.keep(157, 172, 170, 181)
        # the cove behind the mountains, where nobody looks
        put("ww:boat_green", 92.6, 9.4, solid=None); put("sh:crates", 88.5, 12.4, 1); put("ww:campfire_out", 91.4, 13); put("ww:bones", 95.6, 14.4, 2)

    def jetty(self) -> None:
        """Planks out to the sand bank in the west, where somebody used to fish."""
        m = self.m
        planks = box(6, 87, 15, 87)
        m.shapes_16("pier", "sh", "terrain/sh_pier.png", planks)
        for x in range(8, 14):
            m.d.lay("piles", x, 88, m.piece("sh", "terrain/sh_pier_piles.png", 3, 128, 32))
        m.ground[87, 6:16] = "_"
        m.open(5, 87, 14, 87)
        m.put("sh:barrels", 3.4, 86.4, 0); m.put("sh:bollards", 6.5, 86.6, 1); m.put("sh:fish_baskets", 5.6, 85.9, 1)
        m.keep(2, 84, 16, 88)

    def spiders(self) -> None:
        """Webs from tree to tree, thicker the further one goes."""
        m, put = self.m, self.m.put
        # the sawmill they have driven the people from
        put("fh:sawmill", 153, 59, solid=HIDES, deep=5)
        for name, x, y, v in (("logs", 148.5, 54.6, 1), ("logs", 157.6, 56.4, 0), ("planks", 146.4, 53, 2), ("planks", 157.4, 54, 1), ("stumps", 149, 52, 0)):
            put(f"fh:{name}", x, y, v)
        m.keep(145, 51, 158, 58)
        for x, y in ((168, 40), (176, 44), (170, 48), (178, 36), (164, 34), (154, 42)):
            put("fh:webbed_tree", x + 0.5, y + 1)
        rng = P.rng(341)
        for i, (x, y) in enumerate(((166, 42.4), (170.6, 41.4), (173.4, 45.4), (178.4, 46), (167.6, 50), (172.4, 50.4), (180.4, 38), (175.6, 37.4), (162.4, 36.4), (156.4, 44), (166.4, 35.4))):
            put("fh:cocoons", x, y, i)
            m.keep(x - 1, y - 1, x + 1, y)
        for i in range(34):
            x, y = rng.uniform(150, 184), rng.uniform(30, 52)
            if self.woods["spider"][int(y), int(x)] and self.land[int(y), int(x)] and not self.g["path"][int(y), int(x)]:
                kind = ("web_1_tile", "web_1_tile", "web_2_tiles_west_east", "web_2_tiles_north_south")[i % 4]
                put(f"fh:{kind}", x, y, int(rng.integers(4)))
        m.keep(166, 38, 174, 46)

    def roadside(self) -> None:
        put = self.m.put
        for x, y, v in ((60, 91, 2), (48, 92, 0), (53, 57, 3), (36, 92, 3), (142, 129, 3), (153, 145, 2), (163, 63, 0)):
            self.by_road("fh:signpost", x, y, v)
        for x, y in ((64, 91), (52, 97), (68, 58), (78, 56), (88, 53), (59, 84), (141, 121), (148, 137), (144, 160), (162, 80), (60, 140), (30, 90)):
            self.by_road("fh:road_lantern", x, y)
        self.by_road("fh:milestone", 47, 97); self.by_road("fh:milestone", 162, 72); self.by_road("fh:log_bench", 72, 61); self.by_road("fh:shrine", 158, 65)

    # ---- what grows

    def soil(self) -> None:
        """Mud and moss in the swamp, tall grass on the meadows."""
        m = self.m
        wet = marsh() & self.land & ~self.g["sand"] & ~self.g["path"]
        mud = wet & ((P.noise(3, 351) > 0.25) | (grow(self.g["bog"], 1.6) & (P.noise(3, 353) > -0.25)))
        # No strips between a road and a wall: only where it is three squares wide.
        mud = big(wavy(tidy(binary_opening(mud, np.ones((3, 3)))), 3) & wet)
        moss = big(wavy(tidy(wet & (P.noise(3.4, 352) > 0.3) & ~mud), 4) & wet & ~mud)
        m.shapes("mud", "ww", WW % "mud", mud)
        m.shapes("moss", "ww", WW % "moss", moss)
        weed = big(wavy(tidy(self.g["bog"] & (P.noise(2.6, 354) > 0.05)), 5) & self.g["bog"])
        river, bog = self.g["river"], self.g["bog"]
        weed |= bog & ~big(bog & ~weed, 26)
        # Duckweed over the line where the river runs into the bog and out of it.
        weed = tidy(weed | (grow(river & grow(bog, 1), 1.5) & (bog | (river & grow(bog, 2.3)))), 1) & (river | bog)
        m.shapes("weed", "ww", WW % "duckweed", weed)
        open_land = self.land & ~marsh() & ~self.g["sand"] & ~self.g["floor"] & ~self.clear & ~m.taken & ~grow(self.g["river"], 1.5)
        rims = [a & grow(~a, 2) for a in (self.g["high"], self.g["top"])]
        tall = big(wavy(tidy(open_land & (P.noise(3.2, 355) > 0.72) & ~where.summit()), 6) & open_land & ~m_or(*(grow(a, 1) for a in rims)), 9)
        m.shapes("meadow", "ww", WW % "meadow", tall)
        self.tall = tall
        self.mud = mud

    def growth(self) -> None:
        m, land, clear, woods = self.m, self.land, self.clear, self.woods
        sand, floor = self.g["sand"], self.g["floor"]
        dry = land & ~sand
        # Thickets and glades: how far apart things stand swings between the two.
        thick = lambda n, lo, hi: np.clip(lo + (hi - lo) * (0.5 + 0.9 * P.noise(4, n)), lo, hi)
        # Nothing big has its foot in the water.
        shore = grow(self.g["river"] | self.g["bog"] | ~self.g["ground"], 1.5)
        inner = lambda a: a & dry & ~clear & ~shore
        # ---- trees
        strew(m, inner(woods["spruce"]), dict(spruce_1=5, spruce_2=5, spruce_3=5, spruce_4=2, spruce_5=1, birch_1=0.5, dead_tree_2=0.2), thick(401, 1.7, 5.6), 402)
        strew(m, inner(woods["oak"]), dict(oak_1=4, oak_2=4, oak_3=3, maple_1=2, maple_3=2, birch_pair=0.6), thick(403, 2.3, 6.4), 404)
        strew(m, inner(woods["spider"]), dict(dead_tree_1=3, dead_tree_2=3, dead_tree_3=2, spruce_1=3, spruce_3=3, oak_2=1), thick(405, 2.2, 5.4), 406)
        strew(m, inner(woods["pine"]), dict(pine_1=3, pine_2=3, pine_3=3), thick(407, 2.2, 5.4), 408)
        strew(m, inner(woods["birch"]), dict(birch_1=3, birch_2=3, birch_pair=3, maple_2=1, oak_1=0.6), thick(409, 2.6, 7.0), 410)
        strew(m, inner(woods["ruins"]), dict(pine_1=2, pine_3=2, dead_tree_1=1.5, dead_tree_2=1.5, oak_2=0.6), thick(411, 4.4, 7.0), 412)
        swamp = marsh() & land & ~sand & ~clear
        strew(m, swamp & ~shore, dict(swamp_tree_1=3, swamp_tree_2=3, swamp_tree_3=2, swamp_tree_4=3, swamp_tree_5=3, willow_1=1.6, willow_2=1.6, birch_2=0.6), thick(413, 2.6, 6.4), 414)
        high = where.highland() & dry & ~clear
        strew(m, high & ~shore, dict(pine_1=2, pine_2=3, pine_3=2, spruce_2=1.4, spruce_4=1.6, birch_1=0.4), thick(415, 4.0, 8.0), 416)
        banks = grow(self.g["river"], 3.2) & dry & ~clear & ~marsh() & ~shore
        strew(m, banks, dict(willow_1=3, willow_2=3, birch_2=1, maple_3=0.6), 6.5, 418)
        farmland = box(134, 66, 188, 128)
        rest = dry & ~clear & ~shore & ~marsh() & ~m_or(*(woods[k] for k in ("spruce", "oak", "spider", "pine", "birch", "ruins"))) & ~where.highland()
        strew(m, rest & ~farmland, dict(oak_1=2, oak_2=2, oak_3=1.4, maple_1=2, maple_2=2, maple_3=2, birch_1=1.4, birch_2=1.4, birch_pair=1.4, apple_tree=0.5, spruce_1=0.8, pine_1=0.7), thick(419, 3.6, 8.0), 420)
        strew(m, rest & farmland, dict(oak_1=2, oak_3=1.6, maple_1=2, maple_2=1, birch_1=1.4, birch_pair=1.4, apple_tree=1.4), thick(421, 6.0, 11.0), 422)
        strew(m, sand & ~clear & ~shore & grow(dry, 2.2), dict(pine_1=1, pine_2=1.4, pine_3=1), 8.0, 424)
        # ---- under them
        strew(m, dry & floor & ~clear, dict(fern=6, bush=2, bush_blue=2, mushrooms_red=1.6, mushrooms_brown=2, boulders=1, boulders_small=1, stump=0.6, log=0.4, pebbles=0.8), 3.2, 430)
        strew(m, swamp, dict(fern=2, mushrooms_glow_green_1=1.4, mushrooms_glow_green_3=1.6, mushrooms_red=1.6, boulders=1, pebbles=1.4, bush=1, stump=0.4, bones=0.3), 3.6, 432)
        wet_side = grow(self.g["bog"], 1.6) & land & ~clear & marsh()
        strew(m, wet_side, dict(reeds_1=2, reeds_2=3, reeds_3=3), 2.4, 434)
        strew(m, grow(self.g["river"], 1.6) & dry & ~clear & ~marsh(), dict(reeds_1=2, reeds_2=3, reeds_3=3, boulders=1.6, boulders_small=1), 3.4, 436)
        strew(m, high, dict(heather=9, boulders=2.4, boulders_small=1.4, pebbles=1.4, fern=0.6, bush_blue=1.2, foxgloves_1=0.6), 2.7, 438)
        flowers = dict(poppies_1=1, poppies_2=1, cornflowers_1=1, cornflowers_2=1, daisies_1=1, daisies_2=1, buttercups_1=1, buttercups_2=1, foxgloves_1=0.6, foxgloves_2=0.6)
        grass = (rest | (woods["birch"] & dry) | (woods["ruins"] & dry)) & ~self.g["path"]
        strew(m, grass, {**flowers, "bush": 3, "bush_red": 2, "bush_blue": 1.6, "fern": 1.6, "boulders": 0.9, "boulders_small": 1, "heather": 1, "mushrooms_brown": 0.4}, thick(439, 3.2, 5.0), 440)
        # Out of the surf: right at the water half of it would hang over the foam.
        beach = sand & ~self.g["path"] & ~grow(~self.g["ground"], 1)
        strew(m, beach, dict(dune_grass_1=3, dune_grass_2=3, dune_grass_3=2, boulders=0.8, boulders_small=0.8, pebbles=1, driftwood=0.8), 3.3, 442)
        strew(m, beach, dict(shells=1), 4.2, 444)
        small = dry & ~shore & ~floor & ~self.g["path"] & ~marsh() & ~m.taken & ~self.g["field"]
        strew(m, small, dict(wildflowers=1), 2.6, 446)
        strew(m, self.tall, dict(wildflowers=1), 1.6, 448)

    def water(self) -> None:
        """Lilies on the bog, rocks and birds at sea."""
        m = self.m
        rng = P.rng(460)
        on = self.g["bog"] & ~grow(~self.g["bog"], 1.0) & (m.ground == "~")
        for x, y in P.scatter(on, 3.4, 461):
            m.put("ww:lilies", x + rng.uniform(0.3, 0.7), y + 1, int(rng.integers(4)))
        coast = ~self.g["ground"] & grow(self.g["ground"], 6) & ~grow(self.g["ground"], 2.2) & ~box(66, 121, 136, 200)
        for x, y in P.scatter(coast, 7.5, 462):
            m.put(f"ww:skerry_{1 + int(rng.integers(3))}", x + 0.5, y + 1, solid=None)
        for name, x, y in (("gull_idle_right", 160, 174), ("gull_idle_left", 152, 178), ("gull_idle_right", 15, 100), ("gull_idle_left", 186, 120), ("crab_idle", 168, 176),
                           ("rabbit_idle_right", 150, 67), ("rabbit_idle_left", 174, 66), ("fox_idle_left", 82, 47.6), ("doe_graze_right", 88, 48.6), ("stag_idle_left", 128, 50.6),
                           ("doe_graze_left", 131, 52), ("frog_idle_right", 48, 146), ("frog_idle_left", 34, 139.4), ("heron_idle_right", 57, 137), ("rabbit_idle_right", 84, 22)):
            m.put(f"ww:{name}", x, y, solid=None)


def wilds(m: Land, b: Builder, g: dict[str, np.ndarray]) -> None:
    w = Wilds(m, b, g)
    w.places()
    w.soil()
    w.growth()
    w.water()
