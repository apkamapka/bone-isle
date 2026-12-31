"""
The town inside the wall. Rows of houses look south, a street before each: their
lower edges are at 77, 91, 104 and 114.
"""
import numpy as np
from PIL import Image

import shape_of_isle as where
from houses import Builder, some_house, widened
from land import FREE, HIDES, STOPS, Land
from mapdraw import TILE
from packs import Pic
from shapes import grow

X0, Y0, X1, Y1 = where.WALL
G = where.GATE_X
C0, C1 = where.CANAL
SG0, SG1 = where.SIDE_GATES
#: The market.
MARKET = (81, 92, 107, 105)


def ground(m: Land) -> dict[str, np.ndarray]:
    """Flagstones on the market and the way from gate to gate, lawns, the canal."""
    box = where.P.box
    town = box(X0, Y0, X1, Y1)
    canal = box(C0, Y0 + 1, C1, Y1)
    flags = box(*MARKET) | box(G - 1, Y0 + 2, G + 1, 79) | box(G - 2, 105, G + 2, 130)
    flags |= box(X0 + 3, 92, MARKET[0], 93) | box(C1 + 1, 92, X1 - 3, 93) | box(MARKET[2], 92, C0 - 1, 94)
    lawns = m.none()
    for a in (
        (X0 + 1, 95, X0 + 1, 97), (X0 + 1, 105, X0 + 3, 106), (108, 97, 109, 103), (116, 105, 125, 112), (X0 + 1, Y0 + 1, X0 + 1, 88),
        (X1 - 2, 97, X1 - 1, 103), (X1 - 1, Y0 + 1, X1 - 1, 88), (109, 80, 110, 88), (116, 80, 117, 88), (109, 106, 110, 112), (X0 + 1, 115, X0 + 6, 119),
        (X1 - 7, 116, X1 - 1, 119), (90, 70, 90, 76), (98, 70, 98, 76), (128, 98, 131, 102), (79, 116, 86, 119), (101, 117, 108, 119), (117, 117, 122, 119),
    ):
        lawns |= box(*a)
    lawns &= ~flags & ~canal
    m.shapes("flags", "tt", "terrain/tt_flagstones.png", flags, flags | box(66, 131, 134, 138))
    m.shapes("grass", "tt", "terrain/tt_grass.png", lawns, lawns | (~town))
    return {"town": town, "canal": canal, "flags": flags, "lawns": lawns}


def water_gate(m: Land) -> str:
    """Where the canal runs under the wall: three squares of wall, an arch in the
    middle and the portcullis of the town's gate shut in it."""
    book = m.packs.books["tt"]["town_wall"]
    shut = m.packs.pic("tt:gate_closed")

    def draw(night: bool) -> Image.Image:
        wall = m.packs.sheet("tt", book["file"], night).crop((32 * 10, 0, 32 * 11, 128))
        out = Image.new("RGBA", (96, 128))
        for i in range(3):
            out.paste(wall, (32 * i, 0))
        arch = (shut.night if night else shut.day)[0].crop((66, 180, 126, 249))
        # Wide enough for a boat: the middle of the arch once more.
        out.alpha_composite(arch.crop((0, 0, 30, 69)), (10, 53))
        for x in range(40, 56, 8):
            out.alpha_composite(arch.crop((26, 0, 34, 69)), (x, 53))
        out.alpha_composite(arch.crop((30, 0, 60, 69)), (56, 53))
        return out

    return m.own("water gate", Pic("", (96, 128), tuple([48, 120]), [draw(False)], 8, [draw(True)], 8, solid=[[0, 96, 96, 32]]))


def walls(b: Builder) -> None:
    m = b.m
    gate = {(x, y) for x in range(G - 2, G + 3) for y in (Y0, Y1)}
    wet = {(x, y) for x in range(C0, C1 + 1) for y in (Y0, Y1)}
    cells: dict[tuple[int, int], str | None] = {}
    for x in range(X0, X1 + 1):
        for y in (Y0, Y1):
            if (x, y) not in gate | wet:
                cells[x, y] = None
    for y in range(Y0, Y1 + 1):
        if not SG0 <= y <= SG1:
            cells[X0, y] = cells[X1, y] = None
    for x, y, kind in (
        (72, Y1, "slit"), (76, Y1, "ivy"), (84, Y1, "slit"), (88, Y1, "broken"), (101, Y1, "ivy"), (104, Y1, "slit"), (118, Y1, "slit"),
        (122, Y1, "door"), (127, Y1, "ivy"), (130, Y1, "slit"), (73, Y0, "slit"), (79, Y0, "ivy"), (84, Y0, "slit"), (101, Y0, "slit"),
        (105, Y0, "ivy"), (109, Y0, "slit"), (118, Y0, "broken"), (122, Y0, "slit"), (128, Y0, "ivy"),
    ):
        cells[x, y] = kind
    b.wall(cells, gate | wet)
    name = water_gate(m)
    for y in (Y0, Y1):
        m.put(name, C0 + 1.5, y + 1, solid=HIDES, deep=3)
        m.solid[y - 2:y + 1, C0:C1 + 1] = HIDES
        m.put("tt:gate", G + 0.5, y + 1, solid=HIDES, deep=1, low=1)
        for x in range(G - 3, G + 4):
            m.solid[y - 2:y + 1, x] = HIDES
        m.solid[y - 2:y + 1, G] = FREE
        m.taken[y - 7:y + 1, G - 3:G + 4] = True
    for x, y in ((X0, Y0), (X1, Y0), (X0, Y1), (X1, Y1), (82, Y0), (107, Y0), (124, Y0), (80, Y1), (107, Y1), (119, Y1),
                 (X0, SG0 - 1), (X1, SG0 - 1), (X0, 108), (X1, 108), (X0, 78), (X1, 78)):
        m.put("tt:wall_tower", x + 0.5, y + 1 + 2 / TILE, solid=HIDES, deep=3, low=2)


def bridges(m: Land) -> None:
    """Three stone bridges, one for every street over the canal."""
    floor = widened(m.packs.pic("tt:bridge_west_east_floor"), "", "y", (60, 92), 1)
    name = m.own("stone bridge", floor)
    for row in (77, 92, 114):
        y = row + 3 + 0.4
        m.put(name, C0 + 1.5, y, solid=None, flat=True)
        m.put("tt:bridge_west_east_front", C0 + 1.5, y, solid=None, low=6)
        m.ground[row:row + 3, C0:C1 + 1] = ":"
        for x in (C0 - 1, C1 + 1):
            m.solid[row - 1, x] = m.solid[row + 3, x] = STOPS
        m.keep(C0 - 1, row - 1, C1 + 1, row + 3)


def houses(b: Builder) -> None:
    put, kit, rng = b.put, b.house, b.rng
    one = lambda n, **k: some_house(rng, n, **k)
    # the first row, under the northern wall
    kit(70, 77, one(4, floors=2)); kit(74, 77, one(4, floors=2, roof="long"))
    put("tt:house_home_c", 83, 77, 5, smoke=(0,)); kit(85, 77, one(5, floors=2))
    put("tt:house_home_b", 101, 77, 5, smoke=(0,)); kit(103, 77, one(4, floors=2, roof="gable")); kit(107, 77, one(3, floors=2, roof="gable"))
    kit(116, 77, one(5, floors=2, roof="long")); put("tt:house_home_a", 124, 77, 5, smoke=(0,)); kit(127, 77, one(4, floors=2, roof="gable"))
    # the northern side of the market
    put("tt:house_armourer", 72, 91, 6); kit(74, 91, one(4, floors=3, roof="gable"))
    put("tt:house_tailor", 83, 91, 6); put("tt:house_baker", 87, 91, 6)
    put("tt:townhall_bell", G + 0.5, 92, 8); put("tt:church", 103.5, 92, 8)
    # over the canal: the inn
    put("tt:inn", 121, 91, 5, smoke=(0, 1)); kit(126, 91, one(4, floors=2, roof="gable"))
    # west and east of the market
    put("tt:smithy", 73, 104, 5); put("tt:house_crystals", 78, 104, 5)
    put("tt:house_money_changer", 119, 104, 5); kit(122, 104, one(5, floors=2, trade="bread"))
    # the southern row
    kit(70, 114, one(5, floors=2, trade="cloth")); kit(75, 114, one(4, floors=2, roof="gable"))
    put("tt:house_herbalist", 83, 114, 5, smoke=(0,)); kit(85, 114, one(5, floors=2, trade="mug"))
    kit(98, 114, one(4, floors=2, roof="gable")); kit(102, 114, one(5, floors=2, trade="arms"))
    kit(126, 114, one(5, floors=2, roof="long"))


def furniture(m: Land) -> None:
    put = m.put
    q = MARKET
    # ---- the market
    put("tt:fountain", G + 0.5, 101)
    for name, x, y, v in (("stall_fruit", 86, 98, 0), ("stall_cloth", 86, 104, 0), ("stall_potion", 103, 98, 0), ("stall_bread", 103, 104, 0)):
        put(f"tt:{name}", x, y, v)
    for x, y, v in ((90.5, 97, 0), (99.5, 97, 1), (90.5, 105, 2), (99.5, 105, 0)):
        put("tt:trees", x, y, v)
    for x, y in ((92.5, 102.5), (97.5, 102.5), (92.5, 98.5), (97.5, 98.5)):
        put("tt:bench", x, y)
    put("tt:notice_board", 99.5, 93.4)
    for x, y in ((81.5, 94), (89.5, 94), (108.5, 95), (81.5, 106), (89.5, 107), (98.5, 107), (107.5, 106)):
        put("tt:lamp", x, y)
    for x, y, c in ((91.5, 109, "red"), (97.5, 109, "red"), (91.5, 112, "blue"), (97.5, 112, "blue"), (91.5, 116, "green"), (97.5, 116, "green"),
                    (92.5, 75, "blue"), (96.5, 75, "blue")):
        put(f"tt:flag_{c}", x, y)
    for x, y, v in ((82.5, 97, 0), (82.5, 103, 2), (106.5, 100, 1)):
        put("tt:barrels", x, y, v) if v < 2 else put("tt:crates", x, y, v)
    put("tt:sacks", 106.5, 103); put("tt:crates", 82.5, 101, 1); put("tt:cart", 83.5, 107.4)
    for x, y, v in ((89.5, 91.6, 0), (98.5, 92, 1), (99.5, 91.6, 2)):
        put("tt:planters", x, y, v)
    # ---- the smith's yard and the west street
    put("tt:crates", 70.5, 106, 0); put("tt:barrels", 76.5, 105.2, 1); put("tt:well", 79.5, 98)
    for x, y in ((71.5, 96), (79.5, 90), (76.5, 107)):
        put("tt:lamp", x, y)
    put("tt:planters", 74.5, 92, 1); put("tt:bench", 77.5, 92)
    # ---- the northern street
    for x, y in ((79.5, 77), (90.5, 80), (98.5, 80), (109.5, 80), (116.5, 80), (126.5, 80)):
        put("tt:lamp", x, y)
    put("tt:barrels", 73.5, 80.4, 0); put("tt:sacks", 84.5, 80); put("tt:crates", 104.5, 80.3, 2); put("tt:cart", 121.5, 80.6); put("tt:barrels", 130.5, 79, 1)
    for x, y, v in ((89.5, 70.6, 1), (99.5, 70.6, 0)):
        put("tt:trees", x, y + 1, v)
    # ---- along the canal
    for x, y, v in ((109.5, 85, 0), (109.5, 90, 1), (116.5, 84, 2), (109.5, 101, 2), (109.5, 110, 1), (116.5, 90, 1)):
        put("tt:trees", x, y, v)
    for x, y in ((110.5, 88), (116.5, 87), (110.5, 98), (110.5, 105)):
        put("tt:bench", x, y)
    for x, y in ((110.5, 82), (116.5, 96), (110.5, 113), (116.5, 113)):
        put("tt:lamp", x, y)
    put("tt:boat_wood", 113.6, 85.4, solid=None); put("tt:boat_green", 113.2, 104.6, solid=None); put("tt:boat_wood", 113.7, 109.2, solid=None)
    # ---- over the canal
    put("tt:statue", 121.5, 109); put("tt:well", 117.5, 109)
    for x, y, v in ((118.5, 113, 0), (124.5, 112, 1), (124.5, 107, 2), (130.5, 101, 0), (130.5, 87, 2)):
        put("tt:trees", x, y, v)
    for x, y in ((119.5, 110.5), (123.5, 110.5)):
        put("tt:bench", x, y)
    for x, y in ((125.5, 96), (130.5, 96), (125.5, 105.4), (131.5, 90), (125.5, 115.6)):
        put("tt:lamp", x, y)
    put("tt:planters", 121.5, 112.4, 0); put("tt:stall_empty", 129, 96.6, 3); put("tt:barrels", 124.5, 91.4, 0); put("tt:sacks", 117.5, 91.4)
    put("tt:crates", 130.5, 105.6, 1)
    # ---- the southern street
    for x, y in ((74.5, 116), (84.5, 116), (103.5, 116)):
        put("tt:lamp", x, y)
    put("tt:cart", 77.5, 117.4); put("tt:barrels", 79.5, 114.6, 1); put("tt:crates", 90.5, 114.4, 0); put("tt:sacks", 106.5, 115)
    for x, y, v in ((71.5, 118, 1), (130.5, 118, 2)):
        put("tt:trees", x, y, v)
    for x in (91.5, 97.5):
        put("tt:brazier", x, 118.6); put("tt:brazier", x, 71)
    for x, y in ((X0 + 2.5, 90.6), (X0 + 2.5, 96), (X1 - 1.5, 89), (X1 - 1.5, 96.6)):
        put("tt:brazier", x, y)
    # ---- birds
    for name, x, y in (("pigeon_idle", 93.2, 104.2), ("pigeon_idle", 95.6, 104.6), ("pigeon_idle", 96.4, 97.6), ("raven_idle", 101.4, 94), ("raven_idle", 121.6, 113.4),
                       ("raven_idle", 76, 119.2), ("pigeon_idle", 78.4, 95.6)):
        put(f"tt:{name}", x, y)
    # ---- on the paving
    rng = where.P.rng(500)
    sheet = "terrain/tt_%s.png"
    paved = where.P.box(X0 + 1, Y0 + 1, X1 - 1, Y1 - 1)
    lay = lambda kind, w, v: _paving(m, sheet % kind, w, v)
    for x, y, v in ((80, 81, 0), (105.5, 94.6, 1), (75, 95.4, 0), (100, 115.4, 1), (118, 94.8, 0), (87, 79.4, 1), (128, 92.6, 1), (72, 78.6, 0)):
        m.d.place(lay("drains", 32, v), round(x * TILE), round(y * TILE), True)
    for x, y, v in ((77, 78.4, 0), (101, 79, 1), (79, 105.6, 2), (104, 115.8, 3), (128, 79.4, 0), (123, 94.6, 2), (90, 116, 0), (72.6, 94.6, 3)):
        m.d.place(lay("puddles", 64, v), round(x * TILE), round(y * TILE), True)
    for x, y, v in ((74, 105.4, 0), (83, 106.4, 1), (120.6, 81, 2), (78, 117.6, 0), (105, 104.6, 1)):
        m.d.place(lay("straw", 48, v), round(x * TILE), round(y * TILE), True)
    for y, x in zip(*np.nonzero(paved & (m.solid == FREE) & (m.ground == ":"))):
        r = rng.random()
        on_flags = m.d.layers["flags"][y * m.w + x] > 0
        if r < (0.05 if on_flags else 0.16):
            v = rng.choice([4, 6, 7, 10] if on_flags else [0, 1, 2, 3, 2, 3, 4, 6, 8, 11])
            m.d.place(lay("details", 32, int(v)), x * TILE + 16, y * TILE + 16, True)


def _paving(m: Land, file: str, wide: int, v: int) -> str:
    name = f"{file[11:-4]} {v}"
    if name not in m.d.things:
        cut = lambda n: m.packs.sheet("tt", file, n).crop((wide * v, 0, wide * v + wide, 32))
        m.d.thing(name, [cut(False)], (wide // 2, 16), 8, [cut(True)], 8)
    return name


def town(m: Land, b: Builder) -> None:
    walls(b)
    bridges(m)
    houses(b)
    furniture(m)
