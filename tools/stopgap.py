"""
Icons of things no pack has, for sheets.py: small things off the maps, some of them
in other colours, and a few drawn here. The arrows, the amulets and the rings are
here to stay; pack 5 and the equipment packs replace the rest.
"""
from collections.abc import Callable
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import label

from packs import Packs

INK = "#1c1020"
#: dark, middle, light
WOOD, FEATHER, IRON = ("#5a3020", "#96603a", "#d8a468"), ("#8a8ca0", "#c8ccd8", "#f8fafc"), ("#4c5668", "#8c9cb4", "#e4eef8")
#: The heads of the arrows, in the colours of the runes of their element and tier.
HEADS = {
    "arrow": IRON, "steelArrow": ("#30508c", "#6ca0dc", "#f0faff"), "trainingArrow": ("#8c3020", "#d8583c", "#f8a888"),
    "fireEmberArrow": ("#a8341a", "#f8862c", "#ffe690"), "fireFlameArrow": ("#2042b4", "#4c9cf8", "#d8f4ff"), "firePyreArrow": ("#701420", "#e8402c", "#ffb068"),
    "iceFrostArrow": ("#6ca4c8", "#bce4f4", "#ffffff"), "iceRimeArrow": ("#2460c0", "#58b8f8", "#e0f8ff"), "iceGlacierArrow": ("#28289c", "#5c60f0", "#d0d8ff"),
    "earthLoamArrow": ("#6c4c2c", "#a08440", "#d8e078"), "earthStoneArrow": ("#50545c", "#909890", "#d0f08c"), "earthBedrockArrow": ("#26282e", "#50584c", "#a8f040"),
    "stormSparkArrow": ("#b0701c", "#f8c03c", "#fff8c0"), "stormBoltArrow": ("#5c289c", "#a458f0", "#f0d8ff"), "stormTempestArrow": ("#2c2c44", "#6c6c94", "#dcdcff"),
    "shadowGloomArrow": ("#5c48a0", "#a48ce0", "#e8dcff"), "shadowUmbraArrow": ("#202028", "#4c4c5c", "#a8a8bc"), "shadowEclipseArrow": ("#7c90b0", "#c4d4e8", "#ffffff"),
}
#: Sparks round the head of an arrow, more of them with every tier.
SPARKS = ((29, 9), (22, 2), (17, 4), (28, 14), (14, 9), (24, 17))

RED, BLUE, GREEN, GOLD, VIOLET = (
    ("#4c0c1c", "#96182c", "#dc3c3c", "#ffa08c"), ("#10205c", "#2850a8", "#58a0f0", "#d4f0ff"), ("#0c3c28", "#1c7c44", "#50c86c", "#d0ffc8"),
    ("#6c4010", "#b87c20", "#f0c040", "#fff4a8"), ("#2c1058", "#6430a8", "#a868f0", "#ecd0ff"),
)
PLATINUM, COAL, STEEL, GILT = ("#3c4870", "#8898bc", "#c8d8ec", "#ffffff"), ("#0c0c14", "#1c1e2a", "#34384c", "#6c7490"), ("#2c3c5c", "#5c7ca4", "#a4c8e8", "#f4fcff"), ("#5c3410", "#a86c20", "#e8b440", "#fff0a0")


def rgb(colour: str) -> tuple[int, int, int]:
    return tuple(int(colour[i:i + 2], 16) for i in (1, 3, 5))


def repainted(img: Image.Image, ramp: tuple[str, ...], which: Callable = lambda r, g, b: r > -1) -> Image.Image:
    """The pixels `which` picks, dark to light, in the colours of a ramp; outlines stay."""
    a = np.array(img).astype(int)
    r, g, b, alpha = (a[..., i] for i in range(4))
    light = 0.3 * r + 0.59 * g + 0.11 * b
    on = (alpha > 0) & (light > 34) & which(r, g, b)
    lo, hi = light[on].min(), light[on].max()
    step = np.clip(((light - lo) / max(1, hi - lo) * len(ramp)).astype(int), 0, len(ramp) - 1)
    a[on, :3] = np.array([rgb(c) for c in ramp])[step[on]]
    return Image.fromarray(a.astype("uint8"), "RGBA")


def lone(img: Image.Image, box: tuple[int, int, int, int] | None = None) -> Image.Image:
    """Only the thing itself: without its shadow, and nothing beside it."""
    a = np.array(img.crop(box) if box else img)
    a[a[..., 3] < 255] = 0
    out = Image.fromarray(a, "RGBA")
    return out.crop(out.getbbox())


def largest(img: Image.Image, n: int = 0) -> Image.Image:
    """One of the separate things in a picture, the biggest first."""
    parts, _ = label(np.array(img)[..., 3] > 0, np.ones((3, 3)))
    order = np.argsort(-np.bincount(parts.ravel())[1:]) + 1
    a = np.array(img)
    a[parts != order[n]] = 0
    out = Image.fromarray(a, "RGBA")
    return out.crop(out.getbbox())


def icon(img: Image.Image) -> Image.Image:
    """In the middle of its 32x32."""
    out = Image.new("RGBA", (32, 32))
    img = img.crop(((img.width - 32) // 2, 0, (img.width + 32) // 2, img.height)) if img.width > 32 else img
    out.alpha_composite(img, ((32 - img.width) // 2, (32 - img.height) // 2))
    return out


def outlined(img: Image.Image) -> Image.Image:
    solid = img.getchannel("A").load()
    line = Image.new("RGBA", img.size)
    pen = ImageDraw.Draw(line)
    w, h = img.size
    for y in range(h):
        for x in range(w):
            if not solid[x, y] and any(0 <= x + a < w and 0 <= y + b < h and solid[x + a, y + b] for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                pen.point((x, y), INK)
    line.alpha_composite(img)
    return line


def arrow(head: tuple[str, str, str], feather: tuple[str, str, str], sparks: int) -> Image.Image:
    """From the lower left to the upper right."""
    img = Image.new("RGBA", (32, 32))
    d = ImageDraw.Draw(img)
    # Two vanes, swept back, with the quill's ribs showing.
    d.polygon([(8, 23), (14, 17), (9, 15), (3, 21)], feather[2])
    d.polygon([(8, 24), (14, 18), (16, 23), (10, 29)], feather[1])
    for i in (0, 3):
        d.line([(8 + i, 23 - i), (4 + i, 21 - i)], feather[1])
        d.line([(9 + i, 24 - i), (11 + i, 28 - i)], feather[0])
    for i in range(19):
        d.point((4 + i, 27 - i), WOOD[1])
        d.point((5 + i, 27 - i), WOOD[0])
        d.point((4 + i, 26 - i), WOOD[2])
    # The head: a kite, its upper half in the light.
    d.polygon([(27, 4), (18, 6), (22, 9)], head[2])
    d.polygon([(27, 4), (25, 13), (22, 9)], head[0])
    d.line([(27, 4), (21, 10)], head[1])
    d.line([(19, 6), (22, 9)], head[1])
    img = outlined(img)
    d = ImageDraw.Draw(img)
    for x, y in SPARKS[:sparks]:
        d.point([(x, y - 1), (x - 1, y), (x + 1, y), (x, y + 1)], head[1])
        d.point((x, y), head[2])
    return img


def ingot(ramp: tuple[str, ...]) -> Image.Image:
    """Two bars and a third across them."""
    img = Image.new("RGBA", (32, 32))

    def bar(x: int, y: int) -> None:
        one = Image.new("RGBA", (32, 32))
        d = ImageDraw.Draw(one)
        d.polygon([(x + 3, y), (x + 14, y), (x + 16, y + 4), (x + 1, y + 4)], ramp[3])
        d.polygon([(x + 1, y + 5), (x + 16, y + 5), (x + 17, y + 9), (x, y + 9)], ramp[2])
        d.line([(x, y + 9), (x + 17, y + 9)], ramp[1])
        d.line([(x + 1, y + 8), (x + 16, y + 8)], ramp[1])
        d.line([(x + 5, y + 2), (x + 11, y + 2)], ramp[2])
        img.alpha_composite(outlined(one))

    bar(1, 18)
    bar(13, 18)
    bar(7, 8)
    return img


PAPER = ("#7c5830", "#b88c50", "#e4c888", "#fcf0c4")


def scroll() -> Image.Image:
    img = Image.new("RGBA", (32, 32))
    d = ImageDraw.Draw(img)
    d.rectangle((7, 7, 24, 24), PAPER[2])
    d.rectangle((7, 7, 24, 9), PAPER[3])
    for y, x1 in ((12, 21), (15, 19), (18, 21), (21, 16)):
        d.line([(10, y), (x1, y)], PAPER[0])
    for y in (4, 25):
        d.rectangle((5, y, 26, y + 3), PAPER[3])
        d.line([(5, y + 3), (26, y + 3)], PAPER[1])
        d.line([(5, y + 2), (26, y + 2)], PAPER[2])
        d.rectangle((3, y, 4, y + 3), PAPER[0])
        d.rectangle((27, y, 28, y + 3), PAPER[0])
    img = outlined(img)
    d = ImageDraw.Draw(img)
    d.ellipse((17, 18, 23, 24), RED[1], INK)
    d.point([(19, 20), (20, 20), (19, 21)], RED[3])
    return img


def scrap() -> Image.Image:
    """A torn corner of a sea map."""
    img = Image.new("RGBA", (32, 32))
    d = ImageDraw.Draw(img)
    d.polygon([(4, 6), (9, 4), (14, 6), (20, 3), (27, 5), (25, 11), (28, 15), (24, 19), (26, 26), (19, 24), (14, 28), (9, 25), (5, 27), (6, 20), (3, 15), (6, 11)], PAPER[2])
    d.line([(4, 7), (9, 5), (14, 7), (20, 4), (26, 6)], PAPER[3])
    d.line([(5, 26), (9, 24), (14, 27), (19, 23), (25, 25)], PAPER[1])
    d.polygon([(8, 10), (13, 9), (15, 13), (11, 16), (7, 14)], "#8cb068")
    d.line([(8, 14), (11, 16), (15, 13)], "#5c7c44")
    d.point([(14, 17), (16, 18), (18, 18), (20, 17)], RED[1])
    for a, b in (((20, 18), (23, 21)), ((23, 18), (20, 21))):
        d.line([a, b], RED[2])
    d.line([(9, 21), (11, 20), (13, 21), (15, 20)], BLUE[2])
    return outlined(img)


def amulet(chain: tuple[str, ...], gem: tuple[str, ...]) -> Image.Image:
    img = Image.new("RGBA", (32, 32))
    d = ImageDraw.Draw(img)
    for i, (x, y) in enumerate(((7, 3), (6, 6), (7, 9), (9, 12), (11, 15), (13, 17))):
        for a in (x, 30 - x):
            d.rectangle((a, y, a + 1, y + 1), chain[3 if i % 2 else 2])
            d.point((a + 1, y + 1), chain[1])
            d.point((a + (0 if a < 16 else 1), y + 2), chain[1])
    d.ellipse((9, 16, 22, 29), chain[2])
    d.arc((9, 16, 22, 29), 20, 160, chain[1], 2)
    d.arc((9, 16, 22, 29), 200, 300, chain[3])
    d.ellipse((12, 19, 19, 26), gem[1])
    d.ellipse((12, 19, 18, 25), gem[2])
    d.point([(14, 21), (15, 21), (14, 22)], gem[3])
    return outlined(img)


def key(ramp: tuple[str, ...]) -> Image.Image:
    img = Image.new("RGBA", (32, 32))
    d = ImageDraw.Draw(img)
    for i in range(15):
        d.point((18 - i, 13 + i), ramp[2])
        d.point((19 - i, 13 + i), ramp[1])
        d.point((18 - i, 12 + i), ramp[3])
    for x, y in ((9, 22), (6, 25)):
        d.line([(x, y), (x + 3, y + 3)], ramp[2])
        d.line([(x + 1, y), (x + 4, y + 3)], ramp[1])
    d.ellipse((16, 3, 27, 14), ramp[2])
    d.arc((16, 3, 27, 14), 180, 300, ramp[3], 2)
    d.arc((16, 3, 27, 14), 20, 130, ramp[1], 2)
    hole = Image.new("L", (32, 32), 255)
    ImageDraw.Draw(hole).ellipse((20, 7, 23, 10), 0)
    img.putalpha(Image.composite(img.getchannel("A"), Image.new("L", (32, 32)), hole))
    return outlined(img)


LEATHER = ("#3c2018", "#6c3c24", "#a0643c", "#d09c64")
CLOTH = {1: ("#4a2f22", "#7c5236", "#a87a50", "#d4ac7c"), 2: BLUE, 3: RED}


def shaded(shapes: list[tuple[list[tuple[int, int]], str]], lines: list[tuple[list[tuple[int, int]], str]] = ()) -> Image.Image:
    """Flat pieces of colour and a few lines on them, with an outline round it all."""
    img = Image.new("RGBA", (32, 32))
    d = ImageDraw.Draw(img)
    for points, colour in shapes:
        d.polygon(points, colour)
    for points, colour in lines:
        d.line(points, colour) if len(points) > 1 else d.point(points, colour)
    return outlined(img)


def sword(m: tuple[str, ...]) -> Image.Image:
    """From the lower left to the upper right, broad in the blade."""
    blade = [([(10, 18), (24, 4), (27, 4), (27, 7), (13, 21)], m[2]), ([(10, 18), (24, 4), (26, 4), (11, 19)], m[3]), ([(13, 21), (27, 7), (27, 6), (12, 20)], m[1])]
    grip = [([(4, 25), (9, 20), (11, 22), (6, 27)], LEATHER[1])]
    guard = [([(7, 15), (9, 15), (16, 22), (16, 24), (14, 24), (7, 17)], m[2])]
    img = shaded(grip + blade + guard, [([(8, 16), (15, 23)], m[3]), ([(8, 17), (14, 23)], m[1]), ([(5, 25), (9, 21)], LEATHER[2]), ([(13, 17), (24, 6)], m[1])])
    d = ImageDraw.Draw(img)
    d.ellipse((2, 25, 6, 29), m[2], INK)
    d.point((3, 26), m[3])
    return img


def helmet(m: tuple[str, ...], tier: int) -> Image.Image:
    dome = [(6, 17), (6, 12), (8, 8), (12, 5), (19, 5), (23, 8), (25, 12), (25, 17)]
    face = [([(6, 16), (25, 16), (25, 22), (22, 26), (19, 27), (12, 27), (9, 26), (6, 22)], m[1]), (dome, m[2]), ([(8, 15), (8, 11), (11, 7), (15, 6), (12, 10), (11, 15)], m[3])]
    lines = [([(22, 9), (24, 13), (24, 22)], m[0]), ([(12, 27), (12, 21)], INK), ([(19, 27), (19, 21)], INK), ([(7, 17), (7, 22)], m[2])]
    img = shaded(face, lines)
    d = ImageDraw.Draw(img)
    d.rectangle((8, 17, 23, 20), INK)                              # the slit for the eyes
    d.rectangle((14, 15, 17, 24), m[2])
    d.line([(14, 15), (14, 23)], m[3])
    d.line([(6, 15), (25, 15)], m[3])
    d.line([(6, 16), (25, 16)], m[1])
    if tier > 1:
        d.polygon([(14, 1), (17, 1), (18, 6), (13, 6)], (BLUE, RED)[tier - 2][2], INK)
        d.line([(15, 2), (15, 5)], (BLUE, RED)[tier - 2][3])
    return img


def armour(m: tuple[str, ...], tier: int) -> Image.Image:
    shoulders = [([(3, 9), (9, 5), (12, 8), (9, 15), (4, 14)], m[2]), ([(28, 9), (22, 5), (19, 8), (22, 15), (27, 14)], m[1])]
    chest = [([(9, 6), (12, 8), (19, 8), (22, 6), (24, 15), (22, 21), (9, 21), (7, 15)], m[2]), ([(9, 7), (12, 9), (15, 9), (15, 20), (9, 20), (8, 15)], m[3])]
    skirt = [([(9, 22), (22, 22), (24, 28), (7, 28)], CLOTH[tier][1])]
    lines = [([(15, 9), (15, 20)], m[1]), ([(16, 9), (16, 20)], m[2]), ([(10, 15), (14, 17)], m[2]), ([(21, 15), (17, 17)], m[1]), ([(4, 10), (8, 7)], m[3]),
             ([(12, 23), (11, 27)], CLOTH[tier][2]), ([(16, 23), (16, 27)], CLOTH[tier][2]), ([(20, 23), (21, 27)], CLOTH[tier][2])]
    img = shaded(shoulders + chest + skirt, lines)
    d = ImageDraw.Draw(img)
    d.rectangle((9, 21, 22, 22), LEATHER[1])
    d.rectangle((14, 20, 17, 23), GILT[2], INK)
    d.line([(12, 7), (19, 7)], INK)
    return img


def greaves(m: tuple[str, ...], tier: int) -> Image.Image:
    c = CLOTH[tier]
    legs = [([(8, 4), (23, 4), (25, 14), (23, 28), (17, 28), (16, 12), (15, 12), (14, 28), (8, 28), (6, 14)], c[1]), ([(9, 7), (13, 7), (12, 27), (9, 27), (7, 14)], c[2])]
    plates = [([(7, 15), (14, 15), (13, 20), (8, 20)], m[2]), ([(17, 15), (24, 15), (23, 20), (18, 20)], m[1]), ([(8, 21), (14, 21), (14, 27), (8, 27)], m[2]), ([(17, 21), (23, 21), (23, 27), (17, 27)], m[1])]
    lines = [([(8, 16), (12, 16)], m[3]), ([(9, 22), (9, 26)], m[3]), ([(18, 16), (22, 16)], m[2]), ([(18, 22), (18, 26)], m[2]), ([(8, 20), (13, 20)], INK), ([(18, 20), (23, 20)], INK)]
    img = shaded(legs + plates, lines)
    d = ImageDraw.Draw(img)
    d.rectangle((8, 4, 23, 7), LEATHER[1])
    d.line([(8, 4), (23, 4)], LEATHER[2])
    d.rectangle((14, 3, 17, 8), GILT[2], INK)
    return img


def shield(m: tuple[str, ...], tier: int) -> Image.Image:
    c = CLOTH[tier]
    rim = [([(4, 5), (15, 3), (16, 3), (27, 5), (27, 15), (23, 23), (16, 29), (15, 29), (8, 23), (4, 15)], m[2])]
    field = [([(7, 7), (15, 6), (15, 25), (10, 21), (7, 14)], c[2]), ([(16, 6), (24, 7), (24, 14), (21, 21), (16, 25)], c[1])]
    lines = [([(5, 6), (15, 4)], m[3]), ([(5, 6), (5, 15)], m[3]), ([(26, 6), (26, 15), (22, 23), (16, 28)], m[1])]
    img = shaded(rim + field, lines)
    d = ImageDraw.Draw(img)
    if tier == 1:                                                  # boards
        for x in (11, 20):
            d.line([(x, 7), (x, 21)], c[0])
        d.ellipse((12, 11, 19, 18), m[2], INK)
        d.point([(14, 13), (15, 13), (14, 14)], m[3])
    elif tier == 2:                                                # a cross
        d.rectangle((14, 8, 17, 23), m[3])
        d.rectangle((9, 12, 22, 15), m[3])
        d.line([(17, 8), (17, 23)], m[2])
        d.line([(9, 15), (22, 15)], m[2])
    else:                                                          # a sun
        for a, b in (((15, 7), (15, 23)), ((8, 14), (23, 14)), ((10, 9), (20, 19)), ((20, 9), (10, 19))):
            d.line([a, b], GOLD[2])
        d.ellipse((11, 10, 20, 19), GOLD[2], GOLD[0])
        d.ellipse((13, 12, 16, 15), GOLD[3])
    return img


def bow(tier: int) -> Image.Image:
    """Bent to the upper right, its string from corner to corner."""
    wood = (LEATHER, ("#30201c", "#5c3a30", "#8c5c44", "#c49468"))[tier - 1]
    fitted = GILT if tier > 1 else (wood[0], wood[0], wood[1], wood[2])
    img = Image.new("RGBA", (32, 32))
    d = ImageDraw.Draw(img)
    d.line([(6, 6), (26, 26)], "#e8dcc4")
    for r, colour in ((13, wood[1]), (14, wood[2]), (15, wood[3])):
        d.arc((12 - r, 20 - r, 12 + r, 20 + r), 250, 380, colour, 2)
    for x, y in ((5, 5), (25, 25)):
        d.rectangle((x, y, x + 1, y + 2), fitted[2])
    d.line([(20, 7), (25, 12)], fitted[1], 3)
    d.line([(21, 7), (25, 11)], fitted[2])
    return outlined(img)


def stopgap(packs: Packs) -> dict[str, Image.Image]:
    """Every icon by the name of its item."""
    pic = lambda name, v=0: packs.pic(name).day[v]
    out: dict[str, Image.Image] = {}
    for n, (name, head) in enumerate(HEADS.items()):
        tier = 0 if n < 3 else (n - 3) % 3
        out[name] = arrow(head, FEATHER if tier < 2 else head, 0 if n < 3 else (0, 3, 6)[tier])
    out["iron"], out["steel"] = ingot(("#3c3a40", "#6a6870", "#9a98a0", "#d0ced4")), ingot(STEEL)
    out["blessingScroll"], out["hiddenScrap"] = scroll(), scrap()

    coins = lone(pic("sw:coins", 2))
    out["goldCoin"], out["platinumCoin"] = icon(coins), icon(repainted(coins, PLATINUM))
    pebbles = lone(pic("ww:pebbles", 1))
    out["stone"], out["coal"] = icon(pebbles), icon(repainted(pebbles, COAL))
    out["bones"] = icon(lone(pic("sw:bones", 1)))
    out["mushroom"] = icon(lone(pic("fh:mushrooms_brown", 1)))
    out["meat"] = icon(lone(lone(pic("sw:food", 1)), (0, 0, 27, 32)))
    out["essentialGem"] = icon(lone(pic("wc:crystals_violet_small")))
    out["levelStone"] = icon(repainted(lone(pic("wc:crystals_blue_small")), GOLD))
    out["skillStone"] = icon(lone(pic("wc:crystals_blue_small")))
    out["quartz"] = icon(repainted(lone(pic("wc:crystals_blue_small")), ("#8c7cb4", "#c8b8e4", "#ecdcf8", "#ffffff")))
    # Two short logs lie before the stack of firewood: a pile of them.
    logs = largest(lone(pic("fh:firewood"), (20, 50, 39, 64)))
    pile = Image.new("RGBA", (32, 32))
    for x, y in ((8, 5), (0, 14), (15, 14)):
        pile.alpha_composite(logs, (x, y))
    out["wood"] = icon(pile.crop(pile.getbbox()))
    # Without the book that lies beside it.
    pack = pic("sw:books").copy()
    pack.paste((0, 0, 0, 0), (28, 18, 48, 32))
    out["backpack"] = icon(largest(lone(pack)))

    green = lambda r, g, b: (g > r + 8) & (g > b)
    flask = Image.open(next(packs.root.rglob("spider_venom.png"))).convert("RGBA")
    out["hpPotion"], out["magicEssence"] = repainted(flask, RED, green), repainted(flask, VIOLET, green)

    ring = lone(pic("sw:lost_things", 1))
    ring = ring.resize((ring.width * 2, ring.height * 2), Image.NEAREST)
    for name, gem in (("ring", RED), ("guardRing", BLUE), ("healthRing", GREEN), ("archerRing", VIOLET)):
        a = np.array(ring)
        for was, now in (("#8e1a2a", gem[1]), ("#ff7e50", gem[2]), ("#ffce82", gem[3])):
            a[(a[..., :3] == rgb(was)).all(-1), :3] = rgb(now)
        out[name] = icon(Image.fromarray(a, "RGBA"))
    out["oldKey"], out["amulet"], out["aolAmulet"] = key(GILT), amulet(GILT, GREEN), amulet(PLATINUM, VIOLET)
    for tier, m in ((1, ("#3c3a40", "#6a6870", "#9a98a0", "#d0ced4")), (2, STEEL), (3, GILT)):
        out[f"testSword{tier}"], out[f"testHelm{tier}"], out[f"testBody{tier}"] = sword(m), helmet(m, tier), armour(m, tier)
        out[f"testLegs{tier}"], out[f"testShield{tier}"] = greaves(m, tier), shield(m, tier)
    out["testBow1"], out["testBow2"] = bow(1), bow(2)
    boots = lone(pic("sw:boots"))
    out["testBoots1"], out["testBoots2"], out["testBoots3"] = icon(boots), icon(repainted(boots, STEEL)), icon(repainted(boots, GILT))
    return out
