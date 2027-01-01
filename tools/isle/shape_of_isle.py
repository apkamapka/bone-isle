"""
The first island, before anything stands on it: its coast, heights, waters, roads
and what grows where. Every function gives a grid of True and False.

Where things are (x to the right, y down, in squares):

    town        68..132, 68..120, its market round 94,98
    harbour     66..134, 121..150, the bay opens to the south
    lake        in front of the north gate; the river from it runs through the town
    highland    62..146, 16..42, with a summit in its middle
    wolves      the spruce forest in the north west, over the river
    boars       the oaks in the west
    swamp       the south west
    ruins       the headland west of the bay
    beach       the headland east of the bay
    farms       the east
    spiders     the forest in the north east, over the eastern river
"""
import numpy as np
from scipy.ndimage import binary_fill_holes

from paint import Paint
from shapes import big, grow, tidy, wavy

W = H = 200
P = Paint(W, H, 7)

#: The town wall runs along these squares.
WALL = (68, 68, 132, 120)
#: The canal through the town, its left and right square.
CANAL = (112, 114)
#: The gates: the middle of the northern and southern one, and the rows the ways
#: to the west and east are open.
GATE_X = 94
SIDE_GATES = (90, 97)
#: The first row of water in the harbour.
QUAY_Y = 139


def land() -> np.ndarray:
    d = (np.abs((P.xx - 100) / 90) ** 2.35 + np.abs((P.yy - 99) / 88) ** 2.35) ** (1 / 2.35)
    a = d + 0.055 * P.noise(9, 1) + 0.035 * P.noise(3.6, 2) < 1
    for x, y, rx, ry, n in (
        (6, 108, 14, 8, 3), (197, 63, 13, 5, 4), (190, 148, 15, 9, 5), (14, 180, 18, 14, 6), (148, 7, 9, 7, 7),
        (60, 5, 10, 8, 8), (22, 40, 9, 5, 9), (150, 192, 10, 6, 11),
    ):
        a &= ~P.blob(x, y, rx, ry, n, 0.3)
    for x, y, rx, ry, n in ((172, 172, 12, 8, 12), (22, 60, 10, 14, 13), (60, 178, 12, 9, 14), (128, 180, 13, 7, 15), (171, 42, 15, 15, 10)):
        a |= P.blob(x, y, rx, ry, n, 0.25)
    a &= ~P.poly([(70, 139), (130, 139), (134, 148), (131, 160), (121, 169), (113, 177), (110, 187), (116, 200), (80, 200),
                  (86, 188), (84, 177), (77, 168), (69, 160), (65, 149)], 16, 1.4)
    # Room between the mountains and the sea in the north.
    a |= P.blob(135, 21, 19, 12, 17, 0.42, 2.2) | P.blob(112, 16, 14, 7, 18, 0.3, 2.4)
    a[121:QUAY_Y, 66:135] = True
    a[QUAY_Y:151, 69:132] = False
    # Left as they are: the harbour, the river's mouths, and where boats and a jetty lie.
    keep = P.none()
    for x0, y0, x1, y1 in ((60, 116, 142, 162), (0, 78, 22, 94), (84, 4, 100, 16), (14, 156, 38, 172), (170, 54, 199, 68), (155, 160, 163, 184), (164, 160, 178, 170), (136, 176, 148, 186)):
        keep |= P.box(x0, y0, x1, y1)
    return big(binary_fill_holes(wavy(tidy(a), 8, keep)), 60)


def islets() -> np.ndarray:
    a = np.zeros((H, W), bool)
    for x, y, rx, ry, n in (
        (190, 186, 5.4, 4, 21), (180, 192, 4, 3, 22), (15, 191, 5.4, 3.8, 23), (4, 86, 2.6, 2.2, 24), (119, 4.6, 4.6, 2.8, 25),
        (193.6, 73, 3.4, 4, 26), (34, 191, 4.2, 3, 27), (11, 24, 4.4, 3.6, 28),
    ):
        a |= P.blob(x, y, rx, ry, n, 0.2, 2)
    # Water all round, or the two coasts grow together.
    return tidy(a & ~grow(land(), 3))


def highland() -> np.ndarray:
    """The first step up. Its southern side is the rock the player looks at."""
    a = P.poly([(60, 24), (68, 18), (92, 16), (120, 15), (142, 18), (149, 26), (147, 33), (136, 35), (128, 39), (118, 39), (113, 41),
                (100, 42), (88, 42), (84, 38), (74, 38), (64, 35)], 31, 1.2, 2.5)
    a[40:43, 92:115] = True
    a[43:, 90:117] = False
    return tidy(a)


def summit() -> np.ndarray:
    a = P.poly([(86, 22), (92, 20), (104, 19), (114, 19), (123, 20), (127, 24), (122, 27), (110, 28), (96, 28), (88, 26)], 33, 1.0, 2.5)
    a[26:29, 92:115] = True
    a[29:, 86:128] = False
    return tidy(a) & highland()


#: Where the water falls over an edge: the left square of the two it is wide, and
#: the last row of the high ground.
FALLS = ((109, 28), (109, 42), (72, 37), (139, 33))
#: The same for the stairs.
STEPS = ((97, 42), (95, 28))


def rivers() -> np.ndarray:
    a = P.blob(110, 24, 4.6, 2, 41, 0.15, 2)                                # the tarn on the summit
    a |= P.box(109, 24, 110, 28)
    a |= P.box(109, 31, 110, 42) | P.blob(110, 33, 3.4, 2, 42, 0.15, 2)     # between the two falls
    a |= P.blob(112, 52, 10, 5.6, 43, 0.22, 2.5) | P.box(108, 45, 111, 50)  # the lake
    a |= P.box(CANAL[0], 55, CANAL[1], 68)
    # the western river, from the highland through the forests into the swamp
    a |= P.blob(72.5, 31, 3.4, 2.4, 44, 0.15, 2) | P.box(72, 31, 73, 37)
    a |= P.blob(72.5, 42, 3.6, 2.4, 45, 0.15, 2)
    a |= P.way([(72, 42), (67, 47), (60, 52), (57, 60), (52, 67), (47, 74), (46, 84), (43, 92), (44, 101), (40, 109), (41, 116), (38, 122), (33, 127)], 3.1)
    # out of the swamp to the sea
    a |= P.way([(33, 149), (31, 153), (28, 158), (25, 163), (20, 168)], 3.2)
    # the eastern river
    a |= P.blob(140, 28, 3.6, 2.2, 46, 0.15, 2) | P.box(139, 28, 140, 33)
    a |= P.blob(140, 40, 4, 3, 47, 0.15, 2) | P.box(139, 36, 140, 40)
    a |= P.way([(140, 41), (143, 48), (145, 55), (151, 59)], 3.1)
    a |= P.box(150, 58, 178, 60)
    a |= P.way([(177, 59), (184, 61), (192, 63), (199, 63)], 3.2)
    return tidy(a, 1)


def mouths() -> np.ndarray:
    """Where the river runs into the swamp and out of it: only here the two touch."""
    return P.blob(33, 127.6, 5.4, 4.4, 0, 0) | P.blob(33, 148.6, 4.4, 3.4, 0, 0)


def bog() -> np.ndarray:
    a = np.zeros((H, W), bool)
    for x, y, rx, ry, n in (
        (37, 131, 10, 6.4, 51), (51, 139, 7, 4.6, 52), (31, 146, 7.4, 5, 53), (47, 152, 7, 4.4, 54),
        (23, 134, 4.4, 4.4, 57), (37, 159, 4.4, 2.6, 58), (49, 126, 3.4, 2.4, 59),
    ):
        a |= P.blob(x, y, rx, ry, n, 0.3, 2.5)
    a &= ~P.blob(38.5, 130.4, 3.4, 1.9, 60, 0.1)                            # the islet with the stone
    return tidy(a)


#: Bridges over the rivers: where the road crosses, and which way it runs there.
CROSSINGS = {"west": (43, 95), "north west": (57, 60), "east": (160, 59), "swamp": (41, 113), "highland": (109, 37)}


def roads() -> dict[str, np.ndarray]:
    """The wide ones leave the gates, the narrow ones lead on into the wild."""
    wide = P.way([(94, 66), (94, 60), (97, 53), (97.5, 45)], 3.1)
    wide |= P.way([(66, 94), (58, 95), (50, 95), (43, 95), (36, 95)], 3.1)
    wide |= P.way([(134, 94), (142, 94), (150, 95), (160, 93), (170, 95), (178, 96)], 3.1)
    thin = P.way([(98, 40), (97, 36), (92, 33), (84, 31), (78, 27)], 2.2)                                 # to the stone circle
    thin |= P.way([(97, 36), (96, 32)], 2.2) | P.way([(96, 26), (100, 23), (104, 22)], 2.2)               # to the summit
    thin |= P.way([(97, 36), (108, 37.5), (120, 36), (128, 33), (133, 27)], 2.2)
    thin |= P.way([(96, 55), (88, 56), (76, 58), (66, 60), (57, 60), (48, 58), (40, 55), (32, 51)], 2.4)  # to the wolves
    thin |= P.way([(58, 95), (60, 84), (62, 72), (66, 60)], 2.4)                                          # along the wall
    thin |= P.way([(36, 95), (28, 92), (22, 86), (17, 84)], 2.4)                                          # to the western beach
    thin |= P.way([(36, 95), (32, 103), (27, 110)], 2.2)
    thin |= P.way([(54, 95), (55, 104), (57, 112), (57, 119), (54, 126), (53, 131)], 2.4)                            # to the swamp
    thin |= P.way([(62, 123), (61, 134), (63, 145), (61, 157), (60, 166), (66, 176)], 2.4)                # to the ruins
    thin |= P.way([(57, 118), (62, 123), (68, 125)], 2.4)
    thin |= P.way([(160, 93), (160, 80), (160, 66), (160, 52), (161, 44), (166, 38)], 2.4)                # to the spiders
    thin |= P.way([(142, 94), (143, 106), (139, 116), (139, 126), (134, 130)], 2.4)                       # from the farms to the harbour
    thin |= P.way([(139, 126), (146, 134), (150, 146), (146, 158), (136, 168), (124, 176)], 2.4)          # to the lighthouse
    thin |= P.way([(150, 146), (160, 152), (168, 160)], 2.4)                                              # to the wreck
    thin |= P.way([(160, 93), (161, 104), (166, 114), (172, 120)], 2.2)                                   # to the orchard
    return {"wide": tidy(wide), "thin": tidy(thin | wide)}


def forests() -> dict[str, np.ndarray]:
    """What stands thickest where."""
    return {
        "spruce": P.poly([(20, 50), (32, 38), (44, 30), (58, 27), (64, 36), (66, 44), (58, 49), (53, 60), (46, 70), (40, 80), (24, 78), (16, 66)], 61, 3, 4),
        "oak": P.poly([(16, 88), (28, 82), (40, 84), (39, 96), (37, 108), (33, 118), (20, 120), (14, 112)], 63, 2.5, 4),
        "spider": P.poly([(146, 46), (150, 34), (160, 26), (174, 28), (184, 40), (187, 52), (176, 55), (160, 54), (150, 53)], 65, 2.5, 4),
        "pine": P.poly([(120, 156), (134, 146), (146, 142), (150, 152), (140, 166), (126, 172)], 67, 2.5, 4),
        "heath": highland(),
        "ruins": P.poly([(50, 164), (66, 154), (78, 172), (82, 186), (64, 188), (48, 176)], 69, 2.5, 4),
        "birch": P.poly([(122, 62), (128, 46), (138, 44), (140, 56), (150, 64), (148, 76), (136, 74), (134, 66)], 71, 2.5, 4)
        | P.poly([(74, 50), (90, 46), (94, 54), (84, 64), (72, 66), (64, 72), (62, 62)], 73, 2.5, 4),
    }


def beaches(ground: np.ndarray, inland: np.ndarray) -> np.ndarray:
    """Sand along the sea: narrow in most places, wide in the south east."""
    from scipy.ndimage import distance_transform_edt
    away = distance_transform_edt(ground)
    width = 1.6 + 1.3 * P.noise(6, 81) + 0.7 * P.noise(2.2, 82)
    for x, y, rx, ry, more in ((160, 164, 30, 22, 9), (178, 176, 14, 10, 9), (14, 86, 10, 12, 4), (104, 12, 20, 6, 2.5), (188, 124, 8, 16, 3), (18, 122, 8, 10, 2)):
        width = width + more * np.clip(1.25 - np.hypot((P.xx - x) / rx, (P.yy - y) / ry), 0, 1)
    sand = tidy((away <= width) & ground & ~inland)
    # Only the side towards the grass: the other one is the coast itself.
    return wavy(sand, 9, away <= 1.5) & ground & ~inland
