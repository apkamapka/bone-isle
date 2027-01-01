"""
Land as Windswept Wilds draws it: sea and coast, rivers and bogs, cliffs with
their stairs and waterfalls, and what grows on it.
"""
import numpy as np

from land import FREE, HIDES, STOPS, Land
from mapdraw import TILE
from shapes import beside, grow

#: What still water, sand and grass lie over one another. Whatever moves is kept
#: together: the game needs one more canvas each time the two change.
LAYERS = (
    "sea", "shelf", "shallows",
    "ground", "paving", "grass", "sand", "forest", "mud", "moss", "ploughed", "path", "flags", "stubble", "trampled", "rooted",
    "meadow", "wheat", "river", "bog", "canal", "shore", "quay", "piles",
    "weed", "pier", "shade 1", "face 1", "edge 1", "shade 2", "face 2", "edge 2",
)
WW = "terrain/ww_%s.png"


def sea(m: Land, ground: np.ndarray, still: np.ndarray) -> None:
    """The sea, lighter towards the land. `still`: quays and such, no beach there."""
    wet = ~ground
    m.patch("sea", "ww", WW % "sea", wet | grow(wet, 1.5))
    beach = ground & ~still
    near = grow(beach, 6.5) & wet
    m.shapes("shelf", "ww", WW % "shelf", near, near | ground)
    near = grow(beach, 2.9) & wet & ~grow(still, 1.5)
    m.shapes("shallows", "ww", WW % "shallows", near, near | beach)
    m.forever("ww", WW % "sea")


def coast(m: Land, ground: np.ndarray, river: np.ndarray, still: np.ndarray) -> None:
    """Foam where the land meets the sea."""
    edge = ground & grow(~ground, 1.5) & ~still
    m.shapes("shore", "ww", WW % "shore", edge & ~river, ground)
    m.shapes("shore", "ww", WW % "river_mouth", edge & river, ground)


def cliff(m: Land, high: np.ndarray, level: int, wet: np.ndarray, steps=(), falls=(), pack: str = "ww", foot: str = ".") -> None:
    """High ground: its shadow to the east, the rock under its southern side and
    its edge. `steps` and `falls` are (left square, last row of high ground). With
    the pack's caves ("wc") the high ground is the rock itself, and dark; `foot` is
    the ground before it."""
    cave = pack == "wc"
    h, w = high.shape
    for x, y in (*steps, *falls):
        if not high[y, x:x + 2].all() or high[y + 1, x:x + 2].any():
            raise ValueError(f"the high ground does not end at {x},{y}, where stairs or a waterfall are to be")
    at = lambda y, x: bool(high[min(max(y, 0), h - 1), min(max(x, 0), w - 1)])
    shade, face, edge = (f"{n} {level}" for n in ("shade", "face", "edge"))
    file = "cliffs/ww_%s.png"
    for y in range(0 if not cave else h, h):
        for x in range(w - 1):
            if at(y, x + 1):
                continue
            up = next((j for j in (0, 1, 2) if y >= j and at(y - j, x) and not at(y - j, x + 1)), None)
            if up is not None:
                first = not up and not (y > 0 and at(y - 1, x) and not at(y - 1, x + 1))
                m.d.lay(shade, x + 1, y, m.piece("ww", file % "cliff_shadow", 0 if first else 2 if up == 2 else 1, 96, 32))
    day, night = (m.packs.sheet(pack, file % "cliff_face", n) for n in (False, True))
    known: dict[tuple[int, int, int], int] = {}
    for y in range(h - 1):
        for x in range(w):
            if not at(y, x) or at(y + 1, x):
                continue
            left = x > 0 and not at(y, x - 1) and not at(y + 1, x - 1)
            right = x + 1 < w and not at(y, x + 1) and not at(y + 1, x + 1)
            col = x % 4 + (4 if wet[min(y + 3, h - 1), x] else 0)
            row = left + 2 * right
            for part in range(3):
                key = (col, row, part)
                if key not in known:
                    box = (col * 32, row * 72 + part * 32, col * 32 + 32, min(row * 72 + 72, row * 72 + part * 32 + 32))
                    known[key] = m.d.piece([_square(day.crop(box))], 4, None if m.d.dark else [_square(night.crop(box))])
                m.d.lay(face, x, y + 1 + part, known[key])
            m.solid[y + 1:y + 3, x] = HIDES
            m.ground[y + 1:y + 3, x] = foot
            m.taken[y + 1:y + 4, x] = True
    m.shapes(edge, pack, file % "cliff_edge", high)
    if cave:
        return
    rim = high & ~(beside(high, 0, -1) & beside(high, 1, -1) & beside(high, -1, -1) & beside(high, 1, 0) & beside(high, -1, 0))
    m.solid[rim] = np.maximum(m.solid[rim], STOPS)
    m.taken |= rim
    for x, y in steps:
        m.put("ww:steps", x + 1, y + 3 + 8 / TILE, flat=True)
        m.open(x, y + 1, x + 1, y + 2)
        m.solid[y, x:x + 2] = FREE
        m.ground[y + 1:y + 3, x:x + 2] = ":"
        m.keep(x - 1, y - 1, x + 2, y + 4)
    for x, y in falls:
        m.put("ww:waterfall", x + 1, y + 1 + 92 / TILE, flat=True)
        m.ground[y + 1:y + 3, x:x + 2] = "~"


def _square(img):
    from PIL import Image
    out = Image.new("RGBA", (TILE, TILE))
    out.paste(img, (0, 0))
    return out


def fall_ways(shape, falls) -> np.ndarray:
    """The squares a river falls through: for its shape it goes on there."""
    a = np.zeros(shape, bool)
    for x, y in falls:
        a[y + 1:y + 4, x:x + 2] = True
    return a

