"""
Everything under the town: three floors of sewers, each older and worse than the one
above it, and the hall of the Rat King.

    python3 tools/isle/sewers.py <folder with the unpacked packs> [map ...] [--look folder]

    sewers    old brick, under the streets. Rats, bats, slime
    depths    half drowned and overgrown. Toads, snakes, spiders
    kingdom   what the rats have made of the lowest floor
    throne    the hall of their king, a copy of its own for every party

Writes public/maps/<map>.* and src/content/maps/<map>.json. Two ways with the same
`link` lead to one another; those up to the streets are in rules.py.
"""
import argparse
from pathlib import Path

import numpy as np

from land import Land
from packs import Packs
from shapes import big, grow
from under import SMALL, Under

WALLS = {
    "brick": dict(niche=2, vent=1.6, signs=1.2, chalk_marks=1.6, chains=1.2, wall_hole=1.4, outlet_dry=0.7, valve=0.8, pipe_leaking=0.8, lever=0.5, buttress=1.4, wall_moss=1),
    "flooded": dict(wall_moss=5, roots=3.4, lime_wall=2, niche=0.8, vent=0.8, outlet_slime=0.7, mushrooms_wall=1.4, wall_hole=1, pipe_leaking=0.8, buttress=0.8, chains=0.5),
    "kingdom": dict(burrow_wall=2.4, banner_wall_small=2, banner_wall=1.6, garland_3=1.2, garland_2=1.2, paintings_wall=1.2, chalk_marks=1.6, niche=0.8, wall_hole=1.2, chains=0.8),
}
FLOORS = {
    "brick": dict(barrels=2, crates=2, sacks=1.4, trash_heaps=1.4, bones=1.2, puddles=2.4, litter=5, rat_trap=1, tools=0.8, wheelbarrow=0.5, cobwebs_floor=1,
                  rubble_1=0.8, boots=0.5, books=0.4, cart_wheel=0.4, umbrella=0.3, statue_head=0.3, mushrooms_two=0.6, rolled_mattress=0.3),
    "flooded": dict(puddles=4, slime_round=1.4, slime_large=1, slime_small=1.4, mushrooms_five=1.4, mushrooms_three=1.6, mushrooms_two=1.6, mushrooms_green=1.6, bones=1.6, lime_floor=1.6, rubble_1=1, rubble_2=0.6,
                    trash_heaps=0.8, litter=1.6, barrels=0.7, cobwebs_floor=1, lost_adventurers=0.12, travelling_trunk=0.3, boots=0.4, statue_head=0.4),
    "kingdom": dict(rat_beds=2.4, stolen_things=2.4, food=1.6, nest=1, bones=1.4, litter=2.4, burrow_floor=1.2, trash_heaps=1, candles_three=1, candlesticks=0.8, barricade_1=0.6, bombs=0.5, crates=0.8, barrels=0.8, sacks=0.8),
}


def finish(u: Under, look: str, wall_share: float, apart: float) -> None:
    """Lamps, what hangs between them and what lies about."""
    u.lights()
    u.dress(WALLS[look], wall_share)
    u.strew(~u.m.none(), FLOORS[look], apart, 40)


def live(u: Under, kind: str, where: np.ndarray, how_many: int, apart: float, n: int) -> None:
    m = u.m
    free = where & u.floor & m.walkable()
    for t in m.things:
        free[t["y"], t["x"]] = False
        if t["is"] == "portal":
            # Nothing waits right where somebody climbs in.
            free &= ~u.p.box(t["x"] - 4, t["y"] - 4, t["x"] + 4, t["y"] + 4)
    spots = u.p.scatter(free, apart, n)[:how_many]
    if len(spots) < how_many:
        print(f"only {len(spots)} of {how_many} {kind} fit (number {n})")
    for x, y in spots:
        m.thing(x, y, **{"is": "monster", "kind": kind})


def way(u: Under, x: int, y: int, to: str, label: str, link: str, span: int = 1) -> None:
    m = u.m
    m.open(x, y, x + span - 1, y + span - 1)
    m.ground[y:y + span, x:x + span] = "="
    m.thing(x, y, **{"is": "portal", "to": to, "label": label, "look": "none", "link": link, **({"span": span} if span > 1 else {})})
    m.keep(x - 1, y - 1, x + span, y + span + 1)


def ladder(u: Under, x: int, y: int, to: str, label: str, link: str) -> None:
    """Up to the street, in the light that falls through from there."""
    u.stand("ladder_up", x + 0.5, y + 1, solid=None)
    u.over("light_shaft", x + 0.5, y + 1 + 10 / 32)
    way(u, x, y, to, label, link)


def stairs_up(u: Under, x: int, y: int, to: str, label: str, link: str) -> None:
    """In a wall, over the squares x and x + 1; `y` is the row where the floor begins."""
    u.on_wall("stairs_up", x + 1, y, 0, 2)
    way(u, x, y - 2, to, label, link, 2)


def stairs_down(u: Under, x: int, y: int, to: str, label: str, link: str) -> None:
    """A hole in the floor two squares each way, its upper left one at x, y."""
    u.stand("stairs_down", x + 1, y + 2 + 4 / 32, flat=True, solid=None)
    way(u, x, y, to, label, link, 2)
    for a in (x - 1, x + 2):
        u.m.solid[y:y + 2, a] = np.maximum(u.m.solid[y:y + 2, a], 1)
    u.m.solid[y - 1, x - 1:x + 3] = np.maximum(u.m.solid[y - 1, x - 1:x + 3], 1)
    u.m.keep(x - 2, y - 2, x + 3, y + 3)


# ---------------------------------------------------------------- the first floor

def sewers(packs: Packs) -> Land:
    u = Under(packs, 92, 68, 21)
    m = u.m
    u.cut((2, 24, 89, 37), (54, 3, 66, 67))                                             # the two great channels
    u.cut((2, 3, 16, 22), (17, 9, 19, 13), (20, 3, 34, 15), (20, 17, 34, 22), (35, 8, 37, 12), (38, 3, 51, 22), (52, 14, 53, 19))
    u.cut((67, 5, 68, 10), (69, 3, 89, 13), (69, 15, 78, 22), (81, 15, 89, 22))
    u.cut((2, 39, 17, 50), (18, 43, 19, 47), (20, 39, 50, 53), (17, 55, 51, 65), (15, 58, 16, 62), (2, 53, 14, 64), (52, 58, 53, 63))
    u.fill((54, 65, 58, 67), (62, 65, 63, 67), (66, 65, 66, 67))                         # the way out to the harbour, water beside it
    u.cut((67, 43, 68, 48), (69, 39, 89, 53), (69, 55, 89, 65))
    u.lay("channel", (0, 31, 91, 33), (59, 3, 61, 67), (73, 44, 85, 50), (78, 41, 80, 43), (17, 26, 20, 27))
    u.lay("walkway", (0, 29, 57, 29), (63, 29, 91, 29), (0, 35, 57, 35), (63, 35, 91, 35), (57, 5, 57, 28), (63, 5, 63, 28), (57, 36, 57, 64), (63, 36, 63, 64))
    u.lay("chasm", (42, 9, 47, 14), (43, 8, 46, 15))
    u.lay("shallow", (28, 45, 36, 49), (30, 43, 34, 51), (6, 14, 9, 17), (72, 59, 77, 62), (45, 60, 49, 63), (38, 26, 42, 27))
    u.lay("cracked", (5, 6, 12, 9), (24, 6, 29, 9), (39, 17, 48, 20), (72, 7, 79, 11), (4, 43, 11, 48), (38, 44, 47, 49), (22, 59, 34, 63), (76, 58, 86, 63), (8, 26, 14, 28), (68, 36, 76, 37), (4, 57, 11, 62))
    for g in (("arch", 8, 23, 1), ("bars_1_open", 26, 23, 1), ("arch", 43, 23, 3), ("arch", 27, 16, 1), ("arch", 73, 14, 1), ("bars_1_open", 88, 14, 1), ("arch", 73, 23, 1), ("arch", 85, 23, 1),
              ("bars_2_open", 8, 38, 2), ("arch", 27, 38, 1), ("arch", 42, 38, 3), ("bars_1_open", 24, 54, 1), ("arch", 44, 54, 1), ("arch", 81, 38, 3), ("arch", 76, 54, 1)):
        u.gate(*g)
    u.corners()
    u.build()
    for b in (("footbridge", 9, 31, 9, 33), ("grating", 27, 31, 27, 33), ("stone_bridge", 44, 31, 44, 33), ("footbridge", 74, 31, 74, 33), ("grating", 86, 31, 86, 33),
              ("footbridge", 59, 8, 61, 8), ("footbridge", 59, 19, 61, 19), ("stone_bridge", 59, 28, 61, 28), ("stone_bridge", 59, 36, 61, 36), ("grating", 59, 46, 61, 46), ("footbridge", 59, 60, 61, 60),
              ("footbridge", 77, 44, 77, 50), ("footbridge", 78, 47, 85, 47), ("grating", 78, 43, 80, 43)):
        u.bridge(*b)
    # ---- ways
    ladder(u, 6, 12, "town", "up into the alley", "manhole")
    ladder(u, 82, 9, "town", "up into the street", "grate")
    # Along the great channel they lean on its wall.
    for x, y, where, link in ((12, 26, "to the west gate", "west street"), (52, 26, "to the market", "market"), (76, 26, "to the canal", "canal"),
                              (88, 26, "to the east gate", "east gate"), (29, 20, "into the northern street", "north street"), (41, 51, "into the southern street", "south street")):
        u.hung[y, x - 1:x + 2] = True
        ladder(u, x, y, "town", f"up {where}", link)
    stairs_up(u, 84, 17, "town", "up to the inn", "cellar")
    m.daylight(64, 67, 2); m.daylight(59, 67, 3)
    for i in range(3):
        u.stand("trash_rack", 59.5 + i, 66.4, i, solid=None)
    way(u, 64, 66, "town", "out to the harbour", "quay", 2)
    stairs_down(u, 32, 47, "depths", "down, where the water stands", "old stairs")
    stairs_down(u, 83, 60, "depths", "down, where the water stands", "far stairs")
    # ---- the great channel
    u.on_wall("outlet_water", 19, 26); u.on_wall("outlet_water", 79.5, 41); u.on_wall("arch_2", 60.5, 5, 1, 2)
    for x in (17.5, 21.5, 38.5, 48.5, 70.5, 78.5):
        u.on_wall("buttress", x, 26)
    on = lambda n, x, y: u.stand(n, x, y, solid=None, flat=True)
    for n, x, y in (("floating_bottle", 6.4, 33), ("floating_crate", 16, 32.6), ("floating_paper_boat", 36.6, 32.8), ("floating_barrel", 50.4, 33.2), ("floating_plank", 66.6, 33), ("floating_apple_and_corks", 81.4, 32.4),
                    ("floating_boot", 60.4, 13.4), ("floating_crate", 60.6, 42.6), ("bubbles", 13.5, 33.4), ("bubbles", 60.4, 24.4), ("bubbles", 71.6, 32.6), ("crocodile", 82, 50.4), ("floating_bottle", 74.4, 49.6)):
        on(n, x, y)
    u.stand("punt", 52, 33.4, solid=None); u.stand("fishing_rod", 48.4, 31.2); u.stand("trash_rack", 59.5, 23.6, 0, solid=None); u.stand("trash_rack", 60.5, 23.6, 1, solid=None); u.stand("trash_rack", 61.5, 23.6, 2, solid=None)
    # ---- the keeper's den
    u.on_wall("coat_rack", 23, 5, 0, 2); u.on_wall("shelf", 28, 5, 0, 2); u.on_wall("oil_lamp", 25.5, 5)
    u.stand("table", 25.6, 9); u.stand("stool", 23.6, 9.2); u.stand("stool", 27.6, 9.4, 1); u.stand("bunk", 32.4, 8.4); u.stand("books", 30, 8); u.stand("candles_three", 21.4, 13.4, solid=None)
    u.m.keep(21, 5, 33, 11)
    # ---- people who came down before
    u.stand("campfire", 40.6, 19.4); u.stand("bedroll", 39.8, 21.6); u.stand("lost_adventurers", 48.6, 18, 1, solid=None); u.stand("pillar", 40, 10, 0); u.stand("pillar", 49.6, 13.4, 1)
    # ---- smugglers under the inn, and what they are hiding
    u.stand("smugglers_stash", 87, 20.6); u.stand("barrels", 82.4, 21.6, 2); u.stand("crates", 87.6, 22.6, 1)
    u.on_wall("secret_wall", 8, 55, 5, 2)
    m.chest(5, 60, [["healRune", 1], ["platinumCoin", 3]]); m.chest(49, 6, [["hpPotion", 8], ["platinumCoin", 1]])
    u.stand("candles_six", 8, 60.6, solid=None); m.find("sw:coins", 10.4, 62, [["goldCoin", 45]], 1); u.stand("travelling_trunk", 11.6, 58.4)
    # Purses that slipped through a grate.
    for x, y, n in ((13.4, 29.4, 18), (54.6, 36.4, 25), (86.5, 36.6, 20), (30.4, 21.6, 15), (27.4, 51.4, 22), (72.6, 20.4, 30)):
        m.find("sw:lost_things", x, y, [["goldCoin", n]], 3)
    # ---- the pipe hall
    for x, y, v in ((21, 39, 1), (21, 40, 2), (22, 40, 0), (23, 40, 0), (24, 40, 3), (24, 39, 1), (47, 39, 1), (47, 40, 2), (48, 40, 0), (49, 40, 3), (49, 39, 1)):
        m.put("sw:pipes", x + 0.5, y + 1, v, solid=None, flat=True)
        u.hung[41, x] = True
    u.on_wall("valve", 32.5, 41); u.on_wall("pipe_leaking", 35.5, 41); u.on_wall("lever", 30.5, 41); u.on_wall("water_gauge", 38.5, 41)
    u.stand("toxic_barrel", 47, 51.6); u.stand("boat_overturned", 74.6, 42.8); u.stand("wheelbarrow", 12.6, 47.6, 1); u.stand("barrels", 4.4, 46, 2); u.stand("crates", 14.4, 44, 1)
    # ---- where the spiders are
    for x, y in ((22, 58), (30, 58), (38, 58)):
        u.on_wall("cobwebs_wall", x + 0.5, y, 2)
    for x, y, v in ((25, 61, 0), (33, 63.4, 1), (40, 61, 0), (28.4, 64.4, 0), (36.6, 59.6, 1)):
        u.stand("cobwebs_floor", x, y, v)
    finish(u, "brick", 0.42, 3.6)
    all_ = ~m.none()
    live(u, "rat", u.p.box(0, 24, 91, 37), 14, 5.0, 60)
    live(u, "rat", u.p.box(0, 0, 53, 23) | u.p.box(0, 38, 53, 53), 14, 5.0, 61)
    live(u, "bat", u.p.box(54, 3, 91, 23) | u.p.box(38, 3, 51, 22), 10, 4.6, 62)
    live(u, "slime", grow(u.channel | u.shallow, 2.4) & u.p.box(54, 38, 91, 67), 10, 4.0, 63)
    live(u, "spider", u.p.box(17, 55, 51, 65), 8, 4.0, 64)
    return m


# ---------------------------------------------------------------- the second

def depths(packs: Packs) -> Land:
    u = Under(packs, 92, 68, 22)
    m = u.m
    u.cut((22, 14, 68, 49))                                                              # the great basin
    u.cut((2, 3, 19, 18), (24, 2, 43, 12), (48, 2, 68, 12), (72, 4, 89, 24), (74, 27, 89, 44), (70, 49, 89, 64), (34, 52, 62, 65), (2, 51, 29, 65), (2, 24, 17, 46))
    u.cut((20, 8, 23, 12), (44, 5, 47, 9), (69, 7, 71, 12), (69, 18, 71, 23), (69, 31, 73, 36), (63, 56, 69, 61), (30, 56, 33, 61), (18, 30, 21, 35), (18, 40, 21, 44), (0, 42, 1, 45))
    u.lay("channel", (28, 20, 61, 43), (43, 14, 46, 19), (29, 4, 38, 9), (6, 29, 12, 40), (74, 10, 84, 18), (7, 57, 21, 61), (45, 44, 47, 65), (62, 31, 67, 33))
    dry = m.none()
    for r in ((33, 25, 40, 31), (46, 24, 55, 29), (36, 35, 43, 40), (49, 33, 57, 39), (12, 58, 15, 60), (77, 13, 80, 16)):
        dry |= u.p.box(*r)
    u.channel &= ~dry
    edge = u.channel & ~(u.channel & beside_all(u.channel))
    u.channel &= ~(edge & (u.p.noise(1.6, 9) > 0.62) & u.p.box(29, 21, 60, 42))
    u.channel |= u.p.box(28, 20, 61, 43) & ~big(~u.channel, 12)
    u.lay("shallow", (22, 17, 27, 26), (62, 16, 68, 26), (24, 44, 40, 48), (52, 44, 66, 48), (4, 8, 12, 14), (52, 6, 63, 10), (75, 30, 84, 38), (73, 53, 82, 60), (36, 56, 42, 63), (50, 56, 58, 62), (22, 54, 27, 59))
    u.shallow &= u.p.noise(2.2, 11) > -0.55
    u.lay("chasm", (84, 40, 87, 42))
    u.lay("cracked", (24, 18, 27, 30), (62, 36, 67, 44), (5, 5, 15, 9), (50, 5, 60, 11), (76, 20, 87, 23), (77, 32, 86, 41), (74, 55, 86, 62), (37, 57, 58, 63), (4, 54, 26, 63), (3, 27, 16, 44))
    for g in (("arch", 31, 13, 1), ("bars_1_open", 40, 13, 1), ("arch", 52, 13, 3), ("bars_1_open", 64, 13, 1)):
        u.gate(*g)
    u.corners(0.7)
    u.build()
    for b in (("footbridge", 28, 28, 32, 28), ("footbridge", 41, 27, 45, 27), ("footbridge", 37, 32, 37, 34), ("grating", 44, 37, 48, 37), ("footbridge", 52, 30, 52, 32), ("footbridge", 56, 27, 61, 27), ("grating", 58, 36, 61, 36),
              ("footbridge", 39, 41, 39, 43), ("footbridge", 50, 20, 50, 23), ("stone_bridge", 43, 17, 46, 17), ("stone_bridge", 45, 47, 47, 47), ("footbridge", 45, 60, 47, 60), ("grating", 66, 31, 66, 33),
              ("footbridge", 33, 4, 33, 9), ("footbridge", 6, 34, 12, 34), ("footbridge", 74, 14, 76, 14), ("footbridge", 81, 15, 84, 15), ("footbridge", 14, 57, 14, 57), ("footbridge", 13, 61, 13, 61)):
        if all(u.channel[y, x] for x in range(b[1], b[3] + 1) for y in range(b[2], b[4] + 1)):
            u.bridge(*b)
        else:
            cells = [(x, y) for x in range(b[1], b[3] + 1) for y in range(b[2], b[4] + 1) if u.channel[y, x]]
            if cells:
                u.bridge(b[0], min(c[0] for c in cells), min(c[1] for c in cells), max(c[0] for c in cells), max(c[1] for c in cells))
    # ---- ways
    stairs_up(u, 34, 54, "sewers", "back up", "old stairs")
    stairs_up(u, 80, 29, "sewers", "back up", "far stairs")
    m.daylight(0, 44, 2, "w")
    way(u, 0, 44, "town", "out under the wall", "slope", 2)
    u.on_wall("secret_wall", 57, 54, 5, 2)
    way(u, 56, 52, "kingdom", "through the hole in the wall", "breach", 2)
    # ---- the basin
    on = lambda n, x, y: u.stand(n, x, y, solid=None, flat=True)
    for n, x, y in (("crocodile", 31.4, 38.6), ("crocodile", 58, 22.6), ("grease_large", 33, 22.6), ("grease_small", 46.4, 42.6), ("bubbles", 30.4, 25.4), ("bubbles", 47.4, 32), ("bubbles", 60.4, 40), ("floating_barrel", 43.6, 22.4),
                    ("floating_plank", 30.4, 42.4), ("floating_boot", 9.6, 31), ("floating_crate", 79.4, 12.4), ("floating_bottle", 34.6, 7), ("bubbles", 46.4, 54)):
        on(n, x, y)
    u.on_wall("outlet_water", 45, 16); u.on_wall("outlet_slime", 26.5, 16); u.on_wall("outlet_slime", 66.5, 16)
    for x, y, v in ((35.4, 27.4, 0), (52, 26.6, 2), (39.6, 38, 1), (55, 37.6, 2), (26, 34, 1), (65, 40, 2), (28, 47, 1)):
        u.stand("pillar", x, y + 0.0, v)
    u.stand("lost_adventurers", 48.4, 28.6, 0, solid=None); u.stand("campfire", 50.6, 28.4); u.stand("mushrooms_five", 41.6, 36.6, solid=None); u.stand("mushrooms_three", 34.4, 30.6, solid=None)
    m.chest(53, 35, [["healCrystal", 15], ["platinumCoin", 4]]); m.chest(78, 14, [["healRune", 2], ["platinumCoin", 4]]); m.chest(87, 62, [["hasteRune", 1], ["platinumCoin", 5]])
    finish(u, "flooded", 0.6, 3.3)
    live(u, "darkToad", grow(u.channel, 3) & u.p.box(20, 14, 68, 49), 15, 5.0, 60)
    live(u, "darkSlime", u.p.box(24, 0, 68, 12) | u.p.box(70, 0, 91, 25), 13, 4.6, 61)
    live(u, "darkSnake", u.p.box(0, 0, 21, 50) | u.p.box(0, 51, 30, 67), 14, 5.0, 62)
    live(u, "bat", u.p.box(70, 26, 91, 45), 7, 4.0, 63)
    live(u, "spider", u.p.box(32, 51, 69, 67) | u.p.box(70, 48, 91, 67), 15, 4.4, 64)
    return m


def beside_all(a: np.ndarray) -> np.ndarray:
    from scipy.ndimage import binary_erosion
    return binary_erosion(a, np.ones((3, 3)))


# ---------------------------------------------------------------- the third

def kingdom(packs: Packs) -> Land:
    u = Under(packs, 88, 64, 23)
    m = u.m
    u.cut((3, 46, 22, 60), (23, 50, 34, 56), (35, 38, 64, 60))                           # the breach, the road, the village
    u.cut((30, 14, 57, 34), (41, 35, 46, 37))                                            # before the gate
    u.cut((3, 24, 24, 42), (25, 28, 29, 33), (3, 3, 26, 20), (12, 21, 16, 23), (12, 43, 16, 45))
    u.cut((62, 3, 85, 20), (58, 14, 61, 19), (63, 24, 85, 40), (72, 21, 76, 23), (58, 28, 62, 33), (68, 44, 85, 60), (65, 50, 67, 55), (74, 41, 78, 43))
    u.lay("carpet", (42, 16, 44, 38), (36, 26, 50, 28), (42, 39, 44, 44))
    u.lay("chasm", (66, 28, 71, 32), (67, 27, 70, 33))
    u.lay("channel", (48, 47, 60, 50))
    u.lay("shallow", (73, 50, 79, 55), (8, 12, 13, 16))
    u.lay("cracked", (5, 49, 18, 57), (24, 52, 33, 55), (37, 41, 46, 58), (32, 18, 40, 24), (46, 18, 56, 24), (5, 28, 20, 38), (5, 7, 22, 18), (65, 7, 80, 17), (73, 29, 84, 38), (70, 48, 83, 58))
    u.gate("king_gate_open", 42, 13, 3)
    u.corners(0.7)
    u.build()
    u.bridge("footbridge", 54, 47, 54, 50); u.bridge("grating", 55, 47, 55, 50)
    # ---- ways
    stairs_up_breach(u)
    way(u, 42, 13, "throne", "to the King", "throne", 3)
    m.taken |= u.carpet
    # ---- the road is closed, or was meant to be
    u.stand("barricade_2", 26, 54); u.stand("barricade_3", 31, 56.8); u.stand("watchtower", 21, 52); u.stand("watchtower", 37.4, 50); u.stand("banner_pole", 24, 57, 0); u.stand("barricade_2", 32.4, 53.4)
    u.stand("weapon_rack", 6, 50); u.stand("war_drum", 10.6, 50.4)
    # ---- the village
    for n, x, y, v in (("cheese_stall", 41, 43.4, 0), ("cheese_stall", 47.6, 43.2, 0), ("house_barrel", 38, 46.4, 0), ("house_crate", 61.4, 45, 0), ("house_boot", 38.4, 55, 0), ("house_barrel", 61, 55.6, 0), ("house_crate", 44.4, 58.6, 0),
                       ("house_boot", 56.4, 58.4, 0), ("running_wheel", 50.6, 56, 0), ("giant_cheese", 49, 54.4, 0), ("banner_pole", 46.8, 47, 0), ("banner_pole", 52, 43, 1), ("candelabrum", 45.4, 41.6, 0), ("nest", 41.4, 56.4, 0), ("nest", 59, 53, 0)):
        u.stand(n, x, y, v)
    # ---- the hall before the gate
    for x in (40.8, 46.2):
        u.stand("candelabrum", x, 18.2); u.stand("candelabrum", x, 24.6); u.stand("candelabrum", x, 33)
    for x, y in ((39.4, 17.6), (47.6, 17.6), (34, 27), (53, 27)):
        u.stand("banner_pole", x, y)
    for x in (39, 48):
        u.on_wall("banner_wall", x, 16, 0, 2)
    u.stand("weapon_rack", 33, 20); u.stand("weapon_rack", 54, 20); u.stand("war_drum", 36, 20.6); u.stand("cage", 32.4, 32.6, 1); u.stand("bombs", 55.4, 30.6, 0)
    # ---- barracks, kitchen and workshop
    u.stand("weapon_rack", 6.4, 28.6); u.stand("weapon_rack", 12.4, 28.6); u.stand("war_drum", 17, 29); u.stand("watchtower", 20.6, 33)
    for x, y, v in ((6, 33, 0), (9, 33.4, 1), (6.4, 36.4, 2), (9.6, 36.6, 3), (13, 35, 0), (16.4, 37, 1), (13.4, 38.6, 2)):
        u.stand("rat_beds", x, y, v, solid=None)
    u.stand("kitchen", 8, 8); u.stand("bomb_workshop", 17.6, 7.4); u.stand("shaman_corner", 22.6, 15); u.stand("bomb_lit", 20.6, 9.4, solid=None); u.stand("bombs", 14, 8, 0); u.stand("food", 5, 11, 0); u.stand("food", 10.6, 10.4, 1)
    # ---- the treasury
    for n, x, y, v, prize in (("gold_large", 80.6, 9, 0, ["platinumCoin", 3]), ("gold_medium", 76, 8, 0, ["platinumCoin", 1]), ("gold_medium", 83.4, 13, 0, ["platinumCoin", 1]), ("gold_small", 73.4, 9, 0, ["goldCoin", 60]),
                              ("gold_small", 78.6, 12.4, 0, ["goldCoin", 60]), ("coins", 66.4, 15.4, 2, ["goldCoin", 40]), ("coins", 74.6, 16.4, 1, ["goldCoin", 35]), ("coins", 48.4, 58.4, 0, ["goldCoin", 25]), ("coins", 15.4, 18.4, 2, ["goldCoin", 40])):
        m.find(f"sw:{n}", x, y, [prize], v)
    u.stand("clock", 70, 7.4); u.stand("clock", 72, 7.6); u.stand("paintings", 66, 6.4, 0)
    u.stand("paintings", 68, 6.4, 2); u.stand("candelabrum", 78, 7); u.stand("travelling_trunk", 65, 11); u.stand("stolen_things", 68, 13, 3); u.stand("stolen_things", 71.4, 15, 2)
    m.chest(82, 17, [["healRune", 3], ["platinumCoin", 10]]); m.chest(83, 58, [["aegisRune", 1], ["platinumCoin", 6]])
    # ---- the cages
    for x, y, v in ((74.4, 28.6, 1), (78.4, 28.6, 0), (82.4, 28.6, 2), (74.4, 38, 0), (82.4, 38.4, 1)):
        u.stand("cage", x, y, v)
    # ---- the nursery
    for x, y in ((71, 49), (75, 48.4), (81, 49), (82.4, 54), (71.4, 57), (76.4, 58.6)):
        u.stand("nest", x, y)
    finish(u, "kingdom", 0.5, 3.8)
    live(u, "darkRat", u.p.box(3, 46, 34, 60) | u.p.box(35, 38, 64, 60), 15, 4.6, 60)
    live(u, "darkRat", u.p.box(3, 24, 29, 42) | u.p.box(30, 14, 57, 37), 17, 4.6, 61)
    live(u, "darkBat", u.p.box(62, 24, 85, 40), 8, 4.2, 62)
    live(u, "darkSpider", u.p.box(3, 3, 26, 20), 8, 4.4, 63)
    live(u, "darkRat", u.p.box(62, 3, 85, 20) | u.p.box(65, 44, 85, 60), 14, 4.4, 64)
    return m


def stairs_up_breach(u: Under) -> None:
    """Out of the lowest floor: the hole one came in by."""
    u.on_wall("secret_wall", 9, 48, 5, 2)
    way(u, 8, 46, "depths", "back through the hole", "breach", 2)


# ---------------------------------------------------------------- the hall

def throne(packs: Packs) -> Land:
    """As the pack shows it."""
    u = Under(packs, 32, 34, 24)
    m = u.m
    u.cut((3, 3, 28, 24), (8, 26, 23, 31), (15, 32, 17, 33))
    u.lay("carpet", (15, 7, 17, 24), (12, 7, 20, 9), (15, 25, 17, 33))
    u.lay("cracked", (5, 18, 9, 22), (21, 16, 25, 20))
    u.gate("king_gate_open", 15, 25, 3)
    u.build()
    for n, x, wide, v in (("banner_wall", 11.5, 2, 0), ("banner_wall", 21.5, 2, 0), ("banner_wall", 7, 2, 0), ("banner_wall", 26, 2, 0), ("torch", 9.25, 1, 0), ("torch", 23.75, 1, 0), ("torch", 4.5, 1, 0), ("torch", 28.5, 1, 0)):
        u.on_wall(n, x, 5, v, wide)
    for n, x, wide in (("banner_wall_small", 13.5, 1), ("banner_wall_small", 19.5, 1), ("torch", 12.4, 1), ("torch", 20.6, 1), ("garland_3", 10, 3), ("burrow_wall", 22.5, 1)):
        u.on_wall(n, x, 28, 0, wide)
    for n, x, y, v in (("throne", 16.5, 7.9, 0), ("giant_cheese", 26.2, 9.3, 0), ("candelabrum", 13.4, 7.2, 0),
                       ("candelabrum", 19.6, 7.2, 0), ("candelabrum", 13.9, 10.5, 0), ("candelabrum", 19.1, 10.5, 0), ("clock", 4, 6.9, 0), ("paintings", 5.55, 5.35, 0), ("paintings", 8.35, 5.3, 1), ("paintings", 24.6, 5.35, 2), ("cage", 4.6, 12.4, 1),
                       ("cage", 4.6, 15.4, 0), ("food", 27.4, 12.4, 0), ("food", 27.8, 14, 1), ("food", 26.6, 13.6, 2), ("stolen_things", 6.6, 9, 1), ("stolen_things", 4.4, 9.4, 3),
                       ("banner_pole", 3.9, 18.6, 0), ("banner_pole", 28.1, 18.6, 0), ("weapon_rack", 27.2, 21.6, 0), ("war_drum", 5, 21.4, 0), ("barricade_2", 5, 24.6, 0), ("barricade_2", 27, 24.6, 0), ("candles_six", 12.9, 24.4, 0),
                       ("candles_six", 20.1, 24.4, 0), ("nest", 27.3, 19.7, 0), ("weapon_rack", 10.4, 30.1, 0), ("candelabrum", 14.2, 29.6, 0), ("candelabrum", 18.8, 29.6, 0), ("banner_pole", 9.6, 31.6, 0), ("banner_pole", 22.4, 31.6, 0),
                       ("bombs", 21.9, 30.2, 0), ("stolen_things", 12, 31.4, 2)):
        u.stand(n, x, y + SMALL, v)
    for x in (9.5, 23.5):
        u.over("chandelier", x, 16.9 + SMALL)
    way(u, 15, 31, "kingdom", "back to the village", "throne", 3)
    m.thing(16, 10, **{"is": "monster", "kind": "ratKing"})
    # His gold, for whoever has beaten him.
    for n, x, y, v, prize in (("gold_large", 10.8, 8.6, 0, ["platinumCoin", 4]), ("gold_medium", 20.9, 8.3, 0, ["platinumCoin", 2]), ("gold_small", 22.6, 9.4, 0, ["goldCoin", 80]), ("gold_small", 12.6, 9.6, 0, ["goldCoin", 80]),
                              ("coins", 7.6, 9.8, 2, ["goldCoin", 40]), ("coins", 24.2, 10.8, 1, ["goldCoin", 40])):
        m.find(f"sw:{n}", x, y + SMALL, [prize], v, guarded="ratKing")
    # What the first island gives everybody once.
    m.chest(13, 8, [{"companion": True}, ["healRune", 1], ["platinumCoin", 5]], guarded="ratKing")
    live(u, "darkRat", u.p.box(5, 10, 27, 22), 6, 5.0, 60)
    return m


FLOORS_OF = {"sewers": (sewers, "brick"), "depths": (depths, "flooded"), "kingdom": (kingdom, "kingdom"), "throne": (throne, "kingdom")}


def main() -> None:
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("packs", type=Path)
    a.add_argument("maps", nargs="*", choices=[[], *FLOORS_OF])
    a.add_argument("--look", type=Path, help="only draw them, into this folder")
    a = a.parse_args()
    for name in a.maps or FLOORS_OF:
        make, look = FLOORS_OF[name]
        m = make(Packs(a.packs, look))
        if a.look:
            m.look().convert("RGB").save(a.look / f"{name}.png")
        else:
            m.save(name)


if __name__ == "__main__":
    main()
