"""
The harbour under the southern wall: a quay with its houses, a mole with the
lighthouse, piers, ships and whatever lies about in such places.
"""
import numpy as np
from PIL import Image

import shape_of_isle as where
from houses import Builder, some_house, widened
from land import FREE, HIDES, STOPS, Land
from mapdraw import TILE
from packs import Pic
from shapes import beside

G = where.GATE_X
C0, C1 = where.CANAL
SEA = where.QUAY_Y
box = where.P.box

#: Where the player's ship lies: the end of the pier, and the first square of water
#: beside it that the ship floats on, counted from there.
BERTH = (106, 147)
BERTH_SHIP = (1, 1)
#: The way into the sewers in the wall of the quay, one goes in from the jetty.
OUTLET = (125, SEA - 1)


def stone() -> np.ndarray:
    """The quay and the mole. The last row to the south is its wall."""
    a = box(66, 131, 134, SEA - 1) | box(G - 3, SEA, G + 4, 152) | box(G - 7, 152, G + 8, 161)
    return a & ~box(C0, 131, C1, SEA - 1)


#: The piers that begin on the quay: their left and right square.
PIERS = ((73, 74), (105, 106), (119, 120))


def wood() -> np.ndarray:
    """The piers. They lie on the wall of the quay, so the paving goes over into planks."""
    a = box(73, SEA - 1, 74, 149) | box(70, 148, 77, 149)
    a |= box(105, SEA - 1, 106, 149)
    a |= box(119, SEA - 1, 120, 150) | box(116, 149, 123, 150)
    a |= box(123, SEA, 129, SEA)
    return a


def ground(m: Land, land: np.ndarray) -> dict[str, np.ndarray]:
    quay, pier = stone(), wood()
    canal = box(C0, 121, C1, SEA - 1)
    m.shapes("quay", "sh", "terrain/sh_quay.png", quay, quay | (land & ~box(G - 3, SEA, G + 4, 161)) | canal)
    # Planks go on into planks, and to the north into the paving they begin at.
    n = sum(np.where(beside(same, dx, dy), bit, 0) for bit, dx, dy, same in ((1, 0, -1, pier | quay), (2, 1, 0, pier), (4, 0, 1, pier), (8, -1, 0, pier)))
    for y, x in zip(*np.nonzero(pier)):
        m.d.lay("pier", x, y, m.piece("sh", "terrain/sh_pier.png", int(n[y, x]), 16 * TILE, TILE))
    under = beside(pier, 0, -1) & ~pier & ~quay
    for y, x in zip(*np.nonzero(under)):
        n = int(pier[y - 1, min(x + 1, m.w - 1)]) + 2 * int(pier[y - 1, x - 1])
        m.d.lay("piles", x, y, m.piece("sh", "terrain/sh_pier_piles.png", n, 128, 32))
    wall = quay & ~beside(quay, 0, 1) & ~beside(land, 0, 1)
    return {"quay": quay, "pier": pier, "canal": canal, "wall": wall}


def houses(b: Builder) -> None:
    put, kit = b.put, b.house
    one = lambda n, **k: some_house(b.rng, n, **k)
    put("sh:shipyard", 70.5, 131, 4)
    kit(75, 131, one(6, floors=2, trade="mug", roof="long"))
    put("sh:harbour_master", 83.5, 131, 3)
    kit(86, 131, one(4, floors=2, roof="gable"))
    put("sh:warehouse", 102, 131, 5)
    kit(106, 131, one(4, floors=2, roof="gable", trade="bed"))
    put("sh:warehouse", 120, 131, 5)
    kit(124, 131, one(4, floors=2, roof="gable")); kit(128, 131, one(5, floors=2, trade="cloth"))


def furniture(m: Land) -> None:
    put = m.put
    # ---- under the wall, behind the houses
    for x, y, v in ((68.5, 124, 0), (75.5, 124, 2), (87.5, 124, 1), (100.5, 124, 0), (108.5, 124, 2), (117.5, 124, 1), (122.5, 125, 0), (132.5, 125, 2)):
        put("tt:trees", x, y, v)
    put("tt:cart", 82, 124.4); put("tt:crates", 85.5, 124, 2); put("tt:barrels", 71.5, 123.6, 1); put("tt:sacks", 105.5, 124); put("tt:crates", 103.5, 123.6, 1)
    put("tt:barrels", 126.5, 123.6, 0); put("tt:bench", 90.5, 124); put("tt:bench", 98.5, 124); put("tt:well", 110, 128.6); put("tt:cart", 129, 124)
    put("sh:plank_stack", 79, 123.6); put("sh:barrels", 97.8, 131.4, 0); put("sh:crates", 81.6, 128, 1)
    for x, y, c in ((91.5, 124, "red"), (97.5, 124, "red"), (91.5, 128, "blue"), (97.5, 128, "blue")):
        put(f"tt:flag_{c}", x, y)
    for x, y in ((73.5, 126), (89.5, 128.6), (99.5, 127), (111.5, 123.4), (116.5, 128), (123.5, 128.8)):
        put("tt:lamp", x, y)
    # ---- along the quay, from west to east
    put("sh:plank_stack", 69, 133.4); put("sh:plank_stack", 72.4, 134.4); put("sh:nets", 69.5, 137.6, 0); put("sh:nets", 79.5, 134.6, 1)
    put("sh:fish_stall", 83, 137); put("sh:fish_baskets", 79.5, 137.2, 0); put("sh:fish_baskets", 87, 136.4, 2); put("sh:fish_baskets", 86.4, 137.4, 1)
    put("sh:anchor", 89.4, 134.6); put("sh:notice_board", 89, 131.8)
    put("sh:barrels", 100.5, 134, 1); put("sh:barrels", 103.6, 133.6, 2); put("sh:sacks", 107, 134.4, 0); put("sh:crates", 100.5, 137.4, 1)
    put("sh:rope_coils", 108.5, 137.4, 0); put("sh:crates", 109.4, 133.4, 0)
    put("sh:crane", 117.5, 137.6); put("sh:crates", 120.6, 134.6, 1); put("sh:crates", 122.6, 137.2, 2); put("sh:barrels", 125.6, 134, 0); put("sh:sacks", 122.5, 133, 1)
    put("sh:boat_ashore", 131.5, 135.4); put("sh:rope_coils", 129.4, 137.2, 1)
    for x, v in ((71.5, 0), (77.5, 1), (89.5, 2), (101.5, 1), (109.5, 0), (118.4, 2), (132.5, 3)):
        put("sh:bollards", x, 138, v)
    for x in (74.5, 81.5, 90.5, 98.5, 105.5, 110.5, 116.5, 123.5, 132.5):
        put("tt:lamp", x, 132.2)
    # ---- the mole
    for y in (143, 149):
        put("tt:lamp", G - 2.5, y); put("tt:lamp", G + 4.5, y - 2)
    put("sh:lighthouse", G + 0.5, 158.6, deep=2)
    put("sh:barrels", G + 6, 156, 0); put("sh:crates", G - 5, 160, 0); put("sh:rope_coils", G + 5.6, 160, 2); put("sh:warning_board", G - 5.5, 155)
    put("tt:bench", G - 1.5, 160); put("tt:bench", G + 2.5, 160); put("tt:planters", G + 3.5, 154, 0); put("tt:planters", G - 2.5, 154, 1)
    for x, y in ((G - 2.5, 146), (G + 4.5, 150.4), (G - 6.5, 157), (G + 8, 158)):
        put("sh:bollards", x, y, 1)
    # ---- on the piers
    put("sh:barrels", 71.2, 149.2, 0); put("sh:rope_coils", 77, 149.4, 2); put("sh:bollards", 73.2, 144, 1)
    put("sh:crates", 117, 150.2, 0); put("sh:bollards", 123, 150.6, 2)
    # ---- afloat
    afloat = lambda name, x, y: m.put(f"sh:{name}", x, y, solid=None)
    afloat("ship_large_furled", 82, 150); afloat("ship_medium", 126.6, 156.4); afloat("ship_small_furled", 71, 156)
    afloat("ferry", 124.4, 147); m.put("tt:boat_wood", 109.6, 141.6, solid=None); m.put("tt:boat_green", 131, 143, solid=None); m.put("tt:boat_wood", 76.4, 154, solid=None)
    for x, y, lamp in ((87, 171, True), (107, 171, True), (84, 163, False), (111, 163, False)):
        m.put("sh:buoy_lamp" if lamp else "sh:buoy", x, y, solid=None)


def port(m: Land, b: Builder, parts: dict[str, np.ndarray]) -> None:
    floor = widened(m.packs.pic("tt:bridge_west_east_floor"), "", "y", (60, 92), 1)
    if "stone bridge" not in m.made:
        m.own("stone bridge", floor)
    m.put("own:stone bridge", C0 + 1.5, 138.4, solid=None, flat=True)
    m.put("tt:bridge_west_east_front", C0 + 1.5, 138.4, solid=None, low=6)
    m.ground[parts["quay"]] = ":"
    m.ground[parts["pier"]] = "_"
    m.ground[parts["canal"]] = "~"
    m.solid[parts["wall"]] = STOPS
    m.ground[135:138, C0:C1 + 1] = ":"
    m.solid[138, C0 - 1:C1 + 2] = STOPS
    m.keep(C0 - 1, 134, C1 + 1, 138)
    for x0, x1 in PIERS:
        m.open(x0, SEA - 1, x1, SEA - 1)
    # The stairs down to the jetty end on its planks, so without the pack's foam and
    # the steps under water.
    def stairs(night: bool) -> Image.Image:
        img = m.packs.sheet("sh", "terrain/sh_quay_stairs.png", night).crop((0, 0, 64, 41))
        img.paste((24, 16, 20, 110), (1, 36, 63, 41))
        img.paste((24, 16, 20, 255), (1, 36, 63, 37))
        return img

    m.own("quay stairs", Pic("", (64, 41), (32, 41), [stairs(False)], 4, [stairs(True)], 4, lies=True))
    m.put("own:quay stairs", 129, SEA + 9 / TILE, solid=None)
    m.open(128, SEA - 1, 129, SEA - 1)
    m.ground[SEA - 1:SEA + 1, 128:130] = ":"
    m.put("sw:outlet_quay_open", OUTLET[0] + 0.5, SEA + 14 / TILE, solid=None)
    m.open(OUTLET[0], OUTLET[1], OUTLET[0], OUTLET[1])
    houses(b)
    furniture(m)
    m.keep(BERTH[0], BERTH[1], BERTH[0], BERTH[1])
