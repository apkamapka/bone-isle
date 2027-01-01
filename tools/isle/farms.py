"""
The farms in the east: a homestead by the road, fields where the rats are, a
pasture, a windmill and an orchard the hornets have taken.
"""
import numpy as np

import shape_of_isle as where
from land import FREE, HIDES, STOPS, Land
from mapdraw import TILE
from nature import WW
from shapes import grow, shapes16, tidy

box, P = where.P.box, where.P
FH = "terrain/fh_%s.png"


def fence(m: Land, kind: str, cells: np.ndarray, gates: dict[tuple[int, int], int] | None = None, broken: tuple[tuple[int, int], ...] = ()) -> None:
    """`kind`: wood or stone. `gates`: a square of the fence and 0 for shut, 1 for open."""
    gates = gates or {}
    same = cells.copy()
    n = shapes16(same)
    piece = {"wood": "fence_wood", "stone": "wall_stone"}[kind]
    for y, x in zip(*np.nonzero(cells)):
        if (x, y) in gates:
            way = "west_east" if same[y, x - 1] and same[y, x + 1] else "north_south"
            m.put(f"fh:gate_{kind}_{way}", x + 0.5, y + 1, gates[x, y], solid=None if gates[x, y] else STOPS)
        else:
            v = int(n[y, x])
            if (x, y) in broken:
                v = 16 if v == 10 else 17 if v == 5 else v
            m.put(f"fh:{piece}", x + 0.5, y + 1, v)
            m.solid[y, x] = STOPS
        m.taken[y, x] = True


def ring(x0: int, y0: int, x1: int, y1: int) -> np.ndarray:
    return box(x0, y0, x1, y1) & ~box(x0 + 1, y0 + 1, x1 - 1, y1 - 1)


#: The farmyard and the ways to it, as further paths.
def yard() -> np.ndarray:
    a = box(141, 84, 156, 88) | box(147, 88, 149, 94) | P.way([(158, 86), (163, 85), (168, 86)], 2.2) | box(156, 85, 160, 86)
    a |= P.way([(166, 114), (170, 116), (172, 122)], 2.2)
    return tidy(a)


def grounds() -> dict[str, np.ndarray]:
    wheat = P.poly([(143, 99), (150, 98), (158, 99), (158, 113), (150, 114), (147, 112), (143, 110)], 201, 0.9, 2.5)
    second = P.poly([(164, 72), (178, 71), (182, 78), (180, 88), (173, 89), (170, 80), (164, 79)], 203, 0.9, 2.5)
    stubble = P.poly([(143, 110), (149, 109), (151, 115), (142, 115)], 205, 0.6, 2.5) | P.poly([(172, 83), (181, 82), (181, 89), (172, 90)], 206, 0.6, 2.5)
    wheat, second, stubble = tidy(wheat), tidy(second), tidy(stubble)
    # where the rats have been at the corn
    down = m_or(P.blob(152, 104, 4.2, 2.4, 207, 0.3, 2), P.blob(147, 107, 2.6, 2, 208, 0.3, 2), P.blob(156, 110, 2.6, 2.4, 209, 0.3, 2), P.blob(176, 78, 3, 2.4, 210, 0.3, 2))
    fields = wheat | second
    stubble &= ~fields | (P.blob(145, 112, 3, 3, 211) & fields)
    corn = tidy(fields & ~stubble & ~down)
    return {
        "field": fields | stubble, "corn": corn, "down": tidy(down & fields & ~stubble),
        "garden": box(166, 99, 175, 104), "ploughed": box(178, 99, 184, 104) | box(139, 76, 143, 80),
        "meadow": tidy(P.blob(168, 81, 6, 5, 212, 0.3, 2.5) | P.blob(150, 121, 7, 4, 213, 0.3, 2.5) | P.blob(178, 108, 5, 2.4, 214, 0.3, 2)),
    }


def m_or(*a: np.ndarray) -> np.ndarray:
    return np.logical_or.reduce(a)


def farms(m: Land, free: np.ndarray) -> None:
    g = grounds()
    roads = m.ground == ":"
    for k in g:
        g[k] &= free & ~roads
    # ---- the fields
    m.shapes("ploughed", "fh", FH % "ploughed", g["garden"] | g["ploughed"])
    meadow = g["meadow"] & ~g["field"]
    m.shapes("meadow", "ww", WW % "meadow", meadow)
    m.shapes("stubble", "fh", FH % "wheat_cut", g["field"])
    m.shapes("trampled", "fh", FH % "wheat_trampled", g["down"] | (g["corn"] & grow(g["down"], 1.5)))
    m.shapes("wheat", "fh", FH % "wheat", g["corn"], fps=6)
    m.taken |= g["field"] | g["garden"] | g["ploughed"]
    homestead(m)
    garden(m)
    pasture(m)
    orchard(m)
    rats(m)
    wayside(m)


def homestead(m: Land) -> None:
    put = m.put
    put("fh:cottage", 144, 84, solid=HIDES, deep=4)
    put("fh:barn", 152, 84, solid=HIDES, deep=5)
    put("fh:shed", 157.5, 84, solid=HIDES, deep=2)
    put("fh:coop", 140.5, 86.4, solid=STOPS, deep=1)
    put("fh:firewood", 147.5, 83.6)
    put("fh:well", 142.6, 90.6); put("fh:wagon", 152.4, 87.4, 0); put("fh:haystack", 156.4, 88.4); put("fh:wheelbarrow", 145.4, 89.6, 1)
    put("fh:trough", 150.6, 89.6, 1); put("fh:straw_bales", 157.5, 90.6, 3); put("fh:straw_bales", 154.5, 90.4, 1)
    for x, name in ((136.5, "beehive_box"), (138.5, "beehive_yellow"), (137.5, "beehive_log")):
        put(f"fh:{name}", x, 83 if name != "beehive_log" else 85)
    for name, x, y in (("hen_idle_right", 143, 87), ("hen_idle_left", 145, 88), ("hen_idle_right", 147.4, 86.4), ("hen_idle_left", 141.4, 88), ("hen_idle_left", 149, 87.6)):
        put(f"fh:{name}", x, y)
    f = box(138, 91, 158, 91) & ~box(146, 91, 150, 91) | box(158, 88, 158, 91) | box(138, 87, 138, 91)
    fence(m, "wood", f, broken=((154, 91), (138, 89)))
    put("fh:windmill", 170, 85, solid=HIDES, deep=2); put("fh:straw_bales", 166.6, 86, 0); put("fh:wagon", 174.4, 88.4, 1)
    put("fh:milestone", 158.5, 80)


def garden(m: Land) -> None:
    fence(m, "wood", ring(165, 98, 176, 105), {(170, 98): 1}, broken=((174, 105), (165, 102)))
    rows = ("cabbage", "cabbage", "carrot", "carrot", "pumpkin", "pumpkin")
    rng = P.rng(230)
    for j, kind in enumerate(rows):
        for x in range(166, 176):
            if (x, 99 + j) != (170, 101) and rng.random() < 0.93:
                m.put(f"fh:{kind}", x + 0.5, 100 + j + 0.1, int(2 - (rng.random() < 0.3) - (x > 173)), solid=None)
    m.put("fh:scarecrow", 170.5, 102.2)
    fence(m, "wood", ring(177, 98, 185, 105), {(181, 98): 1}, broken=((185, 101), (179, 105)))
    for j in range(6):
        for x in range(178, 185):
            if rng.random() < 0.55:
                m.put("fh:cabbage", x + 0.5, 100 + j + 0.1, int(rng.random() < 0.3), solid=None)


def pasture(m: Land) -> None:
    fence(m, "stone", ring(143, 117, 157, 127), {(150, 117): 1}, broken=((146, 117), (153, 127), (157, 122)))
    put = m.put
    put("fh:trough", 154.4, 119.4, 0); put("fh:straw_bales", 145.5, 120, 2)
    for name, x, y in (("cow_idle_right", 147.6, 122), ("cow_idle_left", 153.6, 125), ("sheep_idle_left", 149.4, 124.6), ("sheep_idle_right", 151, 121.4),
                       ("sheep_idle_left", 146, 125.4), ("sheep_idle_right", 155, 122.6)):
        put(f"fh:{name}", x, y)
        m.block(x * TILE - 14, y * TILE - 24, 28, 16)


def orchard(m: Land) -> None:
    """Apple trees in rows, and nobody picks the apples any more."""
    put = m.put
    for j, y in enumerate((112, 116, 120, 124)):
        for i, x in enumerate((168, 172, 176, 180)):
            if (x, y) in ((172, 120), (180, 116)):
                put("fh:hornet_nest_tree", x + 0.5, y + 1, solid=STOPS)
            elif m.ground[y, x] == "." and not m.taken[y, x]:
                m.tree("ww:apple_tree", x, y, ((i * 5 + j * 3) % 9 - 4, 0))
    for x, y in ((170.5, 118.4), (178.5, 122.4), (175, 114)):
        put("fh:hornet_nest_ground", x, y)
    put("fh:broken_cart", 166, 121); put("fh:beehive_skep", 183.4, 113); put("fh:beehive_box", 183, 118)
    f = box(165, 109, 184, 109) | box(165, 109, 165, 113) | box(184, 109, 184, 121)
    fence(m, "wood", f & ~box(171, 109, 173, 109), broken=((176, 109), (180, 109), (184, 116)))


def rats(m: Land) -> None:
    """What shows who lives in the corn."""
    put = m.put
    for x, y, v in ((151.4, 104.6, 0), (147, 108, 2), (156.4, 111, 1), (176, 79, 0), (142.4, 104, 1), (160, 111, 2)):
        put("fh:rat_holes", x, y, v)
    for x, y, v in ((153.6, 105.4, 0), (148.4, 106.4, 1), (155, 109.4, 2), (177.6, 77.4, 1), (141.6, 107, 2)):
        put("fh:rat_mounds", x, y, v)
    for x, y, v in ((150, 105.6, 0), (154.6, 103.6, 1), (146.4, 109.6, 2), (174.6, 78.6, 3)):
        put("fh:food_scraps", x, y, v)
    for x, y, v in ((145, 114, 0), (149.4, 113.6, 1), (171.4, 88.6, 2)):
        put("fh:straw_bales", x, y, v)


def wayside(m: Land) -> None:
    """Along the eastern road."""
    put = m.put
    put("fh:signpost", 141.5, 99, 2); put("fh:signpost", 163.5, 91.4, 3); put("fh:shrine", 166.5, 92); put("fh:log_bench", 168.6, 92)
    for x, y in ((136.5, 92), (146.5, 98), (155.5, 98), (173.5, 93), (164.5, 106), (137.5, 111)):
        put("fh:road_lantern", x, y)
    put("fh:broken_cart", 180, 94)
