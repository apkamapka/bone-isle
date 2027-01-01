"""
The cabin on the deck of the player's own ship: a small room with a bunk, a table
for the maps and the chest that never gets full.

    python3 tools/isle/cabin.py <folder with the unpacked packs> [--look picture.png]

Writes public/maps/cabin.* and src/content/maps/cabin.json. No pack has a room of
wood, so its walls are made here out of the front of the pack's deck cabin: the same
boards, posts, green stripe and portholes, seen from inside.
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image

from land import HIDES, STOPS, Land
from mapdraw import TILE
from packs import Packs, Pic

W, H = 19, 15
#: The floor: its first and last square across and down.
X0, X1, Y0, Y1 = 4, 14, 5, 10
#: The way out on deck, in the southern wall.
DOOR = 9

INK, DARK, SHADE, WOOD, LIGHT = (26, 16, 20), (44, 27, 30), (84, 52, 42), (112, 71, 49), (146, 98, 66)
BEAM, BEAM_LIGHT, GREEN, GREEN_DARK, GOLD = (133, 91, 62), (176, 131, 88), (63, 124, 112), (40, 88, 84), (206, 150, 52)


def wall(wide: int, rng: np.random.Generator, window: Image.Image, windows: tuple[int, ...], posts: tuple[int, ...]) -> Image.Image:
    """The back wall, 64 px high, seen from the front."""
    a = np.zeros((64, wide, 3), np.uint8)
    a[:] = DARK
    a[0], a[1:3], a[3:6], a[6] = INK, BEAM_LIGHT, BEAM, SHADE
    a[7:16], a[7], a[14:16], a[16], a[17] = GREEN, GREEN_DARK, GREEN_DARK, GOLD, INK
    for y in range(18, 58, 5):
        x = -int(rng.integers(0, 14))
        while x < wide:
            n = int(rng.integers(13, 30))
            tone = (WOOD, WOOD, LIGHT, SHADE)[int(rng.integers(4))]
            lit = {WOOD: LIGHT, LIGHT: BEAM_LIGHT, SHADE: WOOD}[tone]
            l, r = max(0, x), min(wide, x + n - 1)
            a[y:y + 4, l:r] = tone
            a[y, l:r] = lit
            if r - l > 9:                                     # the grain
                k = l + 2 + int(rng.integers(r - l - 8))
                a[y + 2, k:k + 5] = {WOOD: SHADE, LIGHT: WOOD, SHADE: DARK}[tone]
            x += n
    for x in posts:
        a[17:59, max(0, x - 5):x + 5] = SHADE
        a[17:59, max(0, x - 4):x - 2] = WOOD
        a[17:59, max(0, x - 5)], a[17:59, min(wide - 1, x + 4)] = INK, INK
    a[58], a[59:61], a[61:63], a[63] = INK, BEAM, SHADE, INK
    img = Image.fromarray(a).convert("RGBA")
    for x in windows:
        img.alpha_composite(window, (x - window.width // 2, 25))
    return img


def beam(w: int, h: int) -> Image.Image:
    """The top of a wall seen from above."""
    a = np.zeros((h, w, 3), np.uint8)
    a[:] = BEAM
    if w > h:
        a[1:3], a[h - 3:h - 1] = BEAM_LIGHT, SHADE
    else:
        a[:, 1:3], a[:, w - 3:w - 1] = BEAM_LIGHT, SHADE
    a[0], a[-1], a[:, 0], a[:, -1] = INK, INK, INK, INK
    return Image.fromarray(a).convert("RGBA")


def room(packs: Packs) -> Image.Image:
    """Walls and floor in one picture, its upper left corner 10 px outside the floor."""
    rng = np.random.default_rng(5)
    cols, rows, side = X1 - X0 + 1, Y1 - Y0 + 1, 10
    wide = cols * TILE
    img = Image.new("RGBA", (wide + 2 * side, 64 + rows * TILE + TILE))
    # ---- the floor
    planks = packs.sheet("sh", "deck/sh_deck_planks.png")
    lay = lambda x, y: img.paste(planks.crop((v := int(rng.integers(8)) * TILE, 0, v + TILE, TILE)), (side + x * TILE, 64 + y * TILE))
    for y in range(rows):
        for x in range(cols):
            lay(x, y)
    lay(DOOR - X0, rows)
    # ---- the walls
    front = packs.pic("sh:deck_cabin").day[0]
    window = front.crop((44, 78, 62, 96))
    clear = np.array(window)
    yy, xx = np.mgrid[0:18, 0:18]
    clear[(yy - 8.5) ** 2 + (xx - 8.5) ** 2 > 8.7 ** 2] = 0
    window = Image.fromarray(clear).resize((27, 27), Image.NEAREST)
    img.paste(wall(wide, rng, window, (54, wide - 54), (4, 142, 210, wide - 5)), (side, 0))
    shade = Image.new("RGBA", (wide, 7), (24, 14, 18, 90))
    img.alpha_composite(shade, (side, 64))
    deep = 64 + rows * TILE
    for x in (0, side + wide):
        img.paste(beam(side, deep + side), (x, 0))
    door = side + (DOOR - X0) * TILE
    img.paste(beam(door, side), (0, deep))
    img.paste(beam(img.width - door - TILE, side), (door + TILE, deep))
    for x in (door - side, door + TILE):                       # the posts of the door
        img.paste(beam(side, TILE), (x, deep))
    return img


def build(packs: Packs) -> Land:
    m = Land(packs, W, H, ("floor", "rug"), dark=True)
    m.ground[:] = "#"
    m.solid[:] = HIDES
    m.ground[Y0:Y1 + 1, X0:X1 + 1] = "_"
    m.ground[Y1 + 1, DOOR] = "_"
    m.solid[Y0:Y1 + 1, X0:X1 + 1] = 0
    m.solid[Y1 + 1, DOOR] = 0
    black = Image.new("RGBA", (TILE, TILE), (10, 7, 12, 255))
    for y in range(H):
        for x in range(W):
            m.d.tile("floor", x, y, black)
    m.d.beyond(black)
    img = room(packs)
    m.own("room", Pic("", img.size, (0, 0), [img], 8, [img], 8))
    m.d.place("room", X0 * TILE - 10, (Y0 - 2) * TILE, flat=True)
    rug = np.zeros((H, W), bool)
    rug[7:10, 7:12] = True
    # The carpet of the Rat King's hall. It lies on the floor, so it is a thing too.
    from shapes import shapes47
    n = shapes47(rug)
    sheet = packs.sheet("sw", "terrain/sw_carpet.png", folder="kingdom")
    carpet = Image.new("RGBA", (5 * TILE, 3 * TILE))
    for y, x in zip(*np.nonzero(rug)):
        i = int(n[y, x])
        carpet.paste(sheet.crop((i % 8 * TILE, i // 8 * TILE, i % 8 * TILE + TILE, i // 8 * TILE + TILE)), ((x - 7) * TILE, (y - 7) * TILE))
    m.own("rug", Pic("", carpet.size, (0, 0), [carpet], 8, [carpet], 8))
    m.d.place("rug", 7 * TILE, 7 * TILE, flat=True)

    put = m.put
    hang = lambda name, x, v=0: put(name, x, Y0 + 8 / TILE, v, solid=None, flat=True)
    hang("sw:oil_lamp", 4.6); hang("sw:shelf", 7.5); hang("sw:paintings_wall", 9.5); hang("sw:coat_rack", 12.6, 0); hang("sw:oil_lamp", 14.5)
    put("sw:clock", 11.3, 6.1)
    put("sw:bunk", 13.9, 7.2)
    put("sh:deck_map_table", 5.4, 8.6); put("sw:chair", 6.6, 8.5); put("sw:books", 4.7, 6.5)
    put("sw:table", 13.6, 10); put("sw:stool", 12.2, 10)
    put("sw:travelling_trunk", 4.8, 10.9); put("sw:candelabrum", 6.4, 6.2)

    # ---- the chest that never gets full
    for name, pic in (("depot", "sw:chest_closed"), ("depot-off", "sw:chest_open")):
        p = packs.pic(pic)
        m.own(name, Pic("", p.size, (p.foot[0], p.foot[1] + 5), p.day, 8, p.night, 8, lamps=p.lamps))
    m.thing(9, 6, **{"is": "structure", "key": "depot", "look": "depot"})
    m.solid[6, 9] = STOPS
    m.daylight(DOOR, Y1 + 1, 1, reach=3, glow=70)
    m.thing(DOOR, Y1 + 1, **{"is": "portal", "to": "ship", "label": "out on deck", "look": "none"})
    return m


def main() -> None:
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("packs", type=Path)
    a.add_argument("--look", type=Path, help="only draw it into this picture")
    a = a.parse_args()
    m = build(Packs(a.packs))
    if a.look:
        img = m.d.picture(False, 0, [("depot", 9.5 * TILE, 7 * TILE)])
        img.convert("RGB").save(a.look)
        return
    m.save("cabin")


if __name__ == "__main__":
    main()
