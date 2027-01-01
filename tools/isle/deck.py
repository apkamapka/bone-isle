"""
The deck of the player's own ship, out on the open sea.

    python3 tools/isle/deck.py <folder with the unpacked packs> [--look picture.png] [--night]

Writes public/maps/ship.* and src/content/maps/ship.json. The deck is the middle
one of the pack; what stands on it leaves room for the player's own things, which
they put where they like. The cabin's inside is cabin.py.
"""
import argparse
from pathlib import Path


from land import HIDES, Land
from mapdraw import TILE
from packs import Packs, Pic

W, H = 26, 18
#: The upper left square of the deck.
X, Y = 4, 6
#: The gap in the rail, counted from there, and the square beyond it one leaves by.
GAP = 9
#: The cabin's door, in the row 2.
CABIN = 4


def build(packs: Packs) -> Land:
    m = Land(packs, W, H, ("sea",))
    m.patch("sea", "ww", "terrain/ww_sea.png", ~m.none())
    m.forever("ww", "terrain/ww_sea.png")
    book = packs.books["sh"]["decks"]
    plan = book["sizes"]["medium"]

    def cut(piece: str) -> Pic:
        d = book["tiles"][piece]
        w, h = d["frame"]
        day, night = ([img.crop((x, 0, x + w, h)) for x in range(0, img.width, w)] for img in (packs.sheet("sh", d["file"], n) for n in (False, True)))
        return Pic("", (w, h), (0, 0), day, d.get("fps", 8), night, d.get("fps", 8), is_set=d["kind"] == "set")

    def lay(piece: str, x: int, y: int, over: bool, v: int = 0) -> None:
        name = f"{piece}.{v}"
        if name not in m.made:
            m.own(name, cut(piece).variant(v))
        m.d.place(name, (X + x) * TILE, (Y + y) * TILE, flat=not over, over=over)

    m.put("sh:wake_medium", X, Y, solid=None, flat=True, when="sail")
    for part, over in (("back", False), ("front", True)):
        for p in plan[part]:
            if "at" in p:
                lay(p["piece"], *p["at"], over)
                continue
            for x in range(p["columns"][0], p["columns"][1] + 1):
                for y in range(p["rows"][0], p["rows"][1] + 1) if "rows" in p else (p["row"],):
                    gap = p["piece"] == "deck_rail_top" and x == GAP
                    lay("deck_rail_top_gap" if gap else p["piece"], x, y, over, (x * 5 + y * 3 + x * y) % 8 if "rows" in p else 0)
    for y, row in enumerate(plan["walk"]):
        for x, c in enumerate(row):
            if c == "1":
                m.ground[Y + y, X + x] = "_"

    put = lambda n, x, y, v=0, **k: m.put(f"sh:{n}", X + x, Y + y, v, **k)
    # Nobody walks or builds behind the cabin, where its roof would hide them.
    put("deck_cabin", CABIN + 0.5, 3.1, solid=HIDES, deep=3)
    # The hatch is shut: open, it would look like a way down.
    put("deck_lantern", 0.95, 2.3); put("deck_wheel", 2.5, 5); put("deck_hatch", 10.5, 5, 0)
    put("deck_cannon", 8.5, 6.95, 1); put("deck_cannon", 11.5, 6.95, 1); put("deck_barrels", 13.6, 2.2, 1); put("deck_ropes", 6.6, 6.7, 0, solid=None)
    put("deck_anchor", 15, 4.4)
    for i, x in enumerate((7.5, 12.5)):
        put("deck_mast", x, 4)
        if i:
            put("deck_crows_nest", x, 4, solid=None)
        # Right after the mast, so before it: the two stand on the same spot.
        put("deck_sail_furled", x, 4, solid=None, when="moor"); put("deck_sail", x, 4, solid=None, when="sail")

    # ---- the way ashore, taken in under way
    planks = packs.sheet("sh", "deck/sh_gangplank_vertical.png"), packs.sheet("sh", "deck/sh_gangplank_vertical.png", True)
    from PIL import Image

    def gangplank(img: Image.Image) -> Image.Image:
        out = Image.new("RGBA", (TILE, 2 * TILE))
        out.paste(img.crop((TILE, 0, 2 * TILE, TILE)), (0, 0))
        out.paste(img.crop((3 * TILE, 0, 4 * TILE, TILE)), (0, TILE))
        return out

    m.own("gangplank", Pic("", (TILE, 2 * TILE), (16, 2 * TILE), [gangplank(planks[0])], 8, [gangplank(planks[1])], 8))
    blank = Image.new("RGBA", (TILE, TILE))
    blank.putpixel((0, 0), (0, 0, 0, 1))
    m.own("gangplank-off", Pic("", (TILE, TILE), (16, TILE), [blank], 8, [blank], 8))
    m.ground[Y - 1, X + GAP] = "_"

    at = lambda x, y, **what: m.thing(X + x, Y + y, **what)
    at(8, 3, **{"is": "spawn"})
    at(GAP, -1, **{"is": "portal", "to": "shore", "label": "ashore", "look": "gangplank"})
    m.open(X + CABIN, Y + 2, X + CABIN, Y + 2)
    m.ground[Y + 2, X + CABIN] = "_"
    at(CABIN, 2, **{"is": "portal", "to": "cabin", "label": "into your cabin", "look": "none"})
    return m


def main() -> None:
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("packs", type=Path)
    a.add_argument("--look", type=Path, help="only draw it into this picture")
    a.add_argument("--night", action="store_true")
    a = a.parse_args()
    m = build(Packs(a.packs))
    if a.look:
        m.look(a.night).convert("RGB").save(a.look)
        return
    m.save("ship")


if __name__ == "__main__":
    main()
