"""
The old mine under the highland, a way from one cave mouth to the other.

    python3 tools/isle/mine.py <folder with the unpacked packs> [--look picture.png]

Writes public/maps/mine.* and src/content/maps/mine.json.
"""
import argparse
from pathlib import Path

import numpy as np
from scipy.ndimage import label

from land import FREE, HIDES, STOPS, Land
from mapdraw import TILE
from nature import WW, cliff
from packs import Packs
from paint import Paint
from shapes import grow, tidy

W, H = 80, 50
LAYERS = ("ground", "moss", "path", "chasm", "river", "top", "face 1", "edge 1")
#: The two ways out, the upper left square of each.
WEST, EAST = (11, 48), (68, 48)


def hollow(p: Paint) -> np.ndarray:
    """Where there is no rock, the front of the rock above it included."""
    a = p.blob(13, 35, 11, 9, 1, 0.3, 3) | p.blob(66, 34, 11, 8.6, 2, 0.3, 3)               # behind each way in
    for x, _ in (WEST, EAST):
        a |= p.box(x - 2, 38, x + 3, H - 5) | p.box(x, 38, x + 1, H - 1)
    a |= p.box(14, 23, 66, 29) | p.way([(20, 28), (34, 26), (48, 27), (62, 28)], 8)         # the gallery with the rails
    a |= p.blob(24, 12, 14, 8, 3, 0.3, 3) | p.way([(24, 14), (27, 24)], 6)                  # crystals
    a |= p.blob(57, 12, 15, 8.4, 4, 0.28, 3) | p.way([(54, 14), (51, 24)], 6)               # the lake
    a |= p.way([(34, 12), (46, 13)], 6.4)                                                   # high above the gallery
    a |= p.blob(39, 39, 13, 7, 5, 0.3, 3) | p.way([(38, 30), (39, 36)], 5)                  # the hole
    a |= p.way([(20, 38), (30, 39)], 6) | p.way([(48, 38), (60, 36)], 6)
    a &= p.box(2, 3, W - 3, H - 1)
    # A front is two rows high and there has to be room to stand before it.
    for _ in range(6):
        a = tidy(a)
        n = np.zeros(a.shape, int)
        for y in range(1, H):
            n[y] = np.where(a[y], n[y - 1] + 1, 0)
        long = np.zeros(a.shape, bool)
        for y in range(H - 2, -1, -1):
            n[y] = np.where(a[y] & a[y + 1], np.maximum(n[y], n[y + 1]), n[y])
        long = a & (n >= 5)
        if (long == a).all():
            break
        a = long
    parts, _ = label(a)
    return parts == parts[26, 40]


def build(packs: Packs) -> Land:
    m = Land(packs, W, H, LAYERS, dark=True)
    p = Paint(W, H, 31)
    open_ = hollow(p)
    rock = ~open_
    front = m.none()
    for d in (1, 2):
        front[d:] |= rock[:-d]
    front &= open_
    floor = open_ & ~front
    m.patch("ground", "wc", WW % "ground", open_)
    lake = tidy(p.blob(59, 14, 8.6, 3.6, 11, 0.25, 2.5) | p.box(60, 3, 61, 13)) & open_
    hole = tidy(p.blob(39, 41, 6, 2.6, 12, 0.2, 2)) & floor
    moss = tidy(p.blob(13, 34, 5.4, 3.4, 13, 0.3, 2.5)) & floor
    rails = p.box(17, 26, 62, 26)
    road = tidy(p.way([(15, 26), (64, 26)], 3.2) | p.way([(WEST[0] + 0.5, H - 1), (13, 38), (17, 28)], 2.4) | p.way([(EAST[0] + 0.5, H - 1), (67, 38), (63, 28)], 2.4)) & floor & ~lake & ~hole
    m.shapes("moss", "wc", WW % "moss", moss)
    m.shapes("path", "wc", WW % "path", road)
    m.shapes("chasm", "wc", WW % "chasm", hole)
    m.shapes("river", "wc", WW % "river", lake, lake | rock | front)
    m.ground[:] = "#"
    m.ground[open_] = "="
    m.shapes("top", "wc", WW % "rock_top", rock)
    m.d.beyond(packs.sheet("wc", WW % "rock_top").crop((4 * TILE, 4 * TILE, 5 * TILE, 5 * TILE)))
    cliff(m, rock, 1, lake, pack="wc", foot="=")
    m.solid[rock] = HIDES
    m.ground[lake] = "~"
    m.ground[hole] = "v"
    m.taken |= ~floor | lake | hole
    put = lambda n, x, y, v=0, **k: m.put(f"wc:{n}", x, y, v, **k)
    # ---- the water comes down in the north
    top = int(np.nonzero(front[:, 60] | open_[:, 60])[0][0])
    put("waterfall", 61, top + 92 / TILE, solid=None, flat=True)
    # ---- rails, carts and what holds up the roof
    for x in range(17, 63):
        if (x, 26) != (40, 26):
            m.put("wc:rails", x + 0.5, 27, 0, solid=None, flat=True)
    put("minecart", 24.5, 27.2, 0); put("minecart", 45.6, 27.2, 2); put("minecart", 58.6, 27.2, 1)
    for x in (20, 30, 38, 48, 57):
        put("timber_frame_3", x + 0.5, 28.4, solid=None)
        m.put("wc:lantern", x + 0.5, 28.41, solid=None)
        for px in (x - 1, x + 2):
            if floor[28, px]:
                m.solid[28, px] = STOPS
    m.keep(17, 25, 62, 28)
    # ---- where it is worth looking
    m.chest(39, 44, [["platinumCoin", 4], ["healCrystal", 8]])
    m.chest(17, 11, [["platinumCoin", 2], ["hpPotion", 10]])
    for x, y, v, n in ((36.4, 45, 0, 90), (42.4, 44.6, 1, 110)):
        m.find("wc:hoard", x, y, [["goldCoin", n]], v)
    put("campfire", 71.5, 33); put("bones", 62.6, 32, 1); put("bones", 34, 14, 2)
    # ---- daylight at both ends
    for x, y in (WEST, EAST):
        m.daylight(x, H - 1, 2)
        m.keep(x - 2, y - 4, x + 3, H - 1)
    strew(m, p, floor & ~lake & ~hole, front, moss, road)
    for (x, y), link in ((WEST, "west mouth"), (EAST, "east mouth")):
        m.open(x, y, x + 1, y + 1)
        m.thing(x, y, **{"is": "portal", "to": "town", "label": "out into the open", "look": "none", "link": link, "span": 2})
    creatures(m, p, floor)
    return m


def strew(m: Land, p: Paint, floor: np.ndarray, front: np.ndarray, moss: np.ndarray, road: np.ndarray) -> None:
    """Stones everywhere, light only from crystals and mushrooms."""
    rng = p.rng(20)
    names = {
        "crystals_violet_large": 1.4, "crystals_violet_medium": 2, "crystals_violet_small": 2, "mushrooms_glow_violet_1": 1, "mushrooms_glow_violet_2": 1, "mushrooms_glow_violet_3": 1,
        "stalagmites": 7, "boulders": 6, "boulders_small": 3, "pebbles": 5, "bones": 1.4,
    }
    blue = {k.replace("violet", "blue"): v for k, v in names.items()}
    by_wall = grow(~floor, 2.4)
    for where, kinds, apart, n in ((floor & by_wall & ~road, None, 2.7, 21), (floor & ~by_wall & ~road, None, 5.0, 22)):
        for x, y in p.scatter(where & ~m.taken & (m.solid == FREE), apart, n):
            these = blue if x > 42 and y < 24 else names
            keys = list(these)
            odds = np.array([these[k] for k in keys])
            name = keys[int(rng.choice(len(keys), p=odds / odds.sum()))]
            q = m.packs.pic(f"wc:{name}")
            v = int(rng.integers(len(q.day))) if q.is_set else 0
            around = m.walkable()[y - 1:y + 2, x - 1:x + 2].copy()
            around[1, 1] = False
            if q.solid and label(around)[1] > 1:
                continue
            if name == "boulders":
                m.rock("wc:boulders", x, y, v, ("wc:pebbles", 0))
            elif name.startswith("crystals"):
                m.rock(f"wc:{name}", x, y, v, ("wc:pebbles", 0), "quartz")
            else:
                m.put(f"wc:{name}", x + 0.5, y + 1, v)
            m.taken[y, x] = True
    for i, (x, y) in enumerate(p.scatter(moss & ~m.taken, 2.0, 23)):
        m.put(f"wc:{('fern', 'daisies_1', 'fern', 'daisies_2')[i % 4]}", x + 0.5, y + 1, 0, solid=None)
    # ---- ore in the rock and webs in its corners
    for y in range(2, m.h - 3):
        for x in range(2, m.w - 2):
            foot = front[y + 1, x] and front[y + 2, x] and floor[y + 3, x]
            if foot and rng.random() < 0.09:
                m.put("wc:ore", x + 0.5, y + 2.4, int(rng.integers(12)), solid=None, flat=True)
            elif foot and rng.random() < 0.1:
                m.put("wc:webs", x + 0.5, y + 2, int(rng.integers(2)), solid=None, flat=True)


def creatures(m: Land, p: Paint, floor: np.ndarray) -> None:
    free = floor & m.walkable()
    for t in m.things:
        free[t["y"], t["x"]] = False
        if t["is"] == "portal":
            free &= ~p.box(t["x"] - 6, t["y"] - 6, t["x"] + 6, t["y"] + 6)
    parts, _ = label(free)
    free = parts == np.bincount(parts[parts > 0]).argmax()
    for kind, where, how_many, apart, n in (
        ("bat", p.box(2, 20, W, 31) | p.box(2, 31, 30, H), 13, 5.0, 31), ("bat", p.box(2, 2, 45, 20), 8, 4.6, 32),
        ("spider", p.box(45, 2, W, 20), 8, 4.6, 33), ("spider", p.box(27, 31, 53, H), 6, 4.2, 34), ("snake", p.box(54, 31, W, H), 5, 5.0, 35),
    ):
        spots = p.scatter(free & where, apart, n)[:how_many]
        if len(spots) < how_many:
            print(f"only {len(spots)} of {how_many} {kind} fit (number {n})")
        for x, y in spots:
            m.thing(x, y, **{"is": "monster", "kind": kind})
            free[y, x] = False


def main() -> None:
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("packs", type=Path)
    a.add_argument("--look", type=Path, help="only draw it into this picture")
    a = a.parse_args()
    m = build(Packs(a.packs))
    if a.look:
        m.look().convert("RGB").save(a.look)
        return
    m.save("mine")


if __name__ == "__main__":
    main()
