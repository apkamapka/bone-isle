"""
Buildings put together from pieces: half-timbered houses out of the kit of Timbered
Town, the town wall, and bridges wider than the packs have them.
"""
import numpy as np
from PIL import Image

from land import HIDES, Land
from mapdraw import TILE
from packs import Packs, Pic

COLOURS = ("plaster", "ochre", "sage")
#: The signs over a door, by trade; the first five have a shop window as well.
TRADES = {"bread": 2, "cloth": 5, "potion": 6, "arms": 4, "crystal": 7, "mug": 0, "bed": 1, "anvil": 3, "coin": 8}
WINDOWS = ("bread", "cloth", "potion", "arms", "crystal")


def _over(dst: Image.Image, src: Image.Image, x: int, y: int) -> None:
    """Lay one picture on another, also when it hangs over the edge."""
    sx, sy = max(0, -x), max(0, -y)
    if sx < src.width and sy < src.height and x < dst.width and y < dst.height:
        dst.alpha_composite(src, (max(0, x), max(0, y)), (sx, sy))


def house(packs: Packs, q: dict) -> Pic:
    """`q`: n squares wide, floors, low (what the ground floor is of), colour, mat
    (tile or slate), roof (long or gable), walls: for every upper floor the pieces
    between its corners, on: parts (name, square, floor, variant), top: parts on
    the roof (name, square, variant)."""
    kit = packs.books["tt"]["house_kit"]
    files = {n: m["file"] for part in ("ground", "upper", "roofs", "gables", "parts") for n, m in kit[part].items()}
    n, w, h = q["n"], q["n"] * TILE, 64 * q["floors"] + 128
    end = lambda i, last, middle: 0 if i == 0 else last if i == n - 1 else middle

    def draw(night: bool, t: int) -> Image.Image:
        img = Image.new("RGBA", (w, h))
        lay = lambda p, x, y: _over(img, p, x, h - y - p.height)
        col = lambda name, i, tall: packs.sheet("tt", files[name], night).crop((32 * i, 0, 32 * i + 32, tall))

        def part(name: str, v: int) -> Image.Image:
            p = packs.pic(f"tt:{name}")
            frames, fps = (p.night, p.night_fps) if night else (p.day, p.fps)
            m = kit["parts"].get(name) or kit["gables"][name]
            kind = (m.get("night") if night else m.get("day")) or m["night"]
            i = v % len(frames) if kind["kind"] == "set" else 0 if kind["kind"] == "once" else int(t * fps / 4 + v) % len(frames)
            return frames[i]

        for i in range(n):
            lay(col("ground_" + q["low"], end(i, 4, 1 + (i + q.get("s", 0)) % 3), 64), 32 * i, 0)
        for f in range(1, q["floors"]):
            wall = q["walls"][(f - 1) % len(q["walls"])]
            for i in range(n):
                lay(col("upper_" + q["colour"], end(i, 6, wall[i - 1] if 0 < i < n - 1 else 0), 64), 32 * i, 64 * f)
        y = 64 * q["floors"]
        if q["roof"] == "gable":
            lay(part(f"gable_{n}", COLOURS.index(q["colour"]) + (3 if q["mat"] == "slate" else 0)), 0, y)
        else:
            for i in range(n):
                lay(col("roof_" + q["mat"], end(i, 4, 1 + i % 3), 96), 32 * i, y)
        for name, i, v in q.get("top", ()):
            lay(part(name, v), round(32 * i), y)
        for name, i, f, v in q.get("on", ()):
            lay(part(name, v), round(32 * i), 64 * f)
        return img

    lamps = []
    for name, i, f, v in q.get("on", ()):
        x, up = 32 * i, h - 64 * f
        if name.startswith("window"):
            lamps.append([round(x + 16), up - 32, 16])
        elif name.startswith("shop"):
            lamps.append([round(x + 32), up - 28, 28])
        elif name == "wall_lantern":
            lamps.append([round(x + 16), up - 34, 26])
    smoke = [
        (round(32 * i) + 19, h - 64 * q["floors"] - (98 if v < 2 else 104)) for name, i, v in q.get("top", ()) if name == "chimneys"
    ]
    p = Pic("", (w, h), (w // 2, h - 8), [draw(False, 0)], 4, [draw(True, t) for t in range(12)], 4,
            solid=[[11, h - 44, w - 22, 40]], lamps=lamps)
    p.smoke = smoke
    return p


def some_house(rng: np.random.Generator, n: int, floors: int | None = None, roof: str | None = None, trade: str | None = None) -> dict:
    """A house nobody has drawn before."""
    pick = lambda *a: a[int(rng.integers(len(a)))]
    roof = roof or ("long" if n > 5 else pick("gable", "gable", "gable", "long"))
    floors = floors or (pick(2, 2, 3) if roof == "gable" else 2)
    colour = pick(*COLOURS)
    low = pick("stone", "stone", "brick", f"timber_{colour}")
    q = dict(n=n, floors=floors, low=low, colour=colour, mat=pick("tile", "slate"), roof=roof, s=int(rng.integers(3)), walls=[], on=[], top=[])
    windows = ("window_plain", "window_curtains", "window_figure", "window_shutters", "window_arched")
    door = 1 + int(rng.integers(n - 2))
    room = [i for i in range(1, n - 1) if i != door]
    shop = None
    if trade and (n < 5 or trade not in WINDOWS):
        # No shop window, or no room for one: a sign over the door has to do.
        q["on"].append(("signs", door, 1, TRADES[trade]))
    elif trade:
        pairs = [i for i in room if i + 1 in room] or [i for i in range(1, n - 2)]
        shop = pairs[int(rng.integers(len(pairs)))]
        if door in (shop, shop + 1):
            door = shop + 2 if shop + 2 < n - 1 else shop - 1
        room = [i for i in range(1, n - 1) if i not in (door, shop, shop + 1)]
        q["on"].append((f"shop_{trade}", shop, 0, int(rng.integers(12))))
        if rng.random() < 0.7:
            q["on"].append(("awnings", shop, 0, int(rng.integers(4))))
    q["on"].insert(0, (pick("door_plank", "door_green", "door_square", "door_red"), door, 0, 0))
    for i in room:
        if rng.random() < 0.85:
            q["on"].append((pick(*windows), i, 0, int(rng.integers(12))))
    if low != "timber_" + colour:
        q["on"].append(("wall_lantern", door + (0.95 if door < n - 2 else -0.95), 0, int(rng.integers(8))))
    for f in range(1, floors):
        wall = []
        i = 1
        while i < n - 1:
            r = rng.random()
            if r < 0.14 and i + 1 < n - 1:
                q["on"].append((f"oriel_{colour}", i, f, int(rng.integers(12))))
                wall += [2, 2]
                i += 2
                continue
            if r < 0.78:
                q["on"].append((pick(*windows), i, f, int(rng.integers(12))))
                if rng.random() < 0.35:
                    q["on"].append(("flower_boxes", i, f, int(rng.integers(3))))
                wall.append(1)
            else:
                wall.append(pick(3, 4, 5))
            i += 1
        q["walls"].append(wall)
    if shop is not None:
        q["on"].append(("signs", shop, 1, TRADES[trade]))
    if roof == "gable":
        q["top"].append(("chimneys", *pick(((4 * n + 8) / 32, 2), ((28 * n - 40) / 32, 3))))
        q["top"].append(("window_small", n / 2 - 0.5, int(rng.integers(12))))
    else:
        stack = 1 + int(rng.integers(n - 2))
        q["top"].append(("chimneys", stack, int(rng.integers(2))))
        q["top"] += [(f"dormer_{q['mat']}", i, int(rng.integers(12))) for i in range(1, n - 1) if i != stack and rng.random() < 0.5]
    if rng.random() < 0.25:
        q["on"].append(("ivy", n - 1, 0, int(rng.integers(3))))
    return q


class Builder:
    """Puts buildings on the land, with the smoke over their chimneys."""

    def __init__(self, m: Land, seed: int):
        self.m = m
        self.rng = np.random.default_rng(seed)
        self.count = 0
        self.gone = 0

    def smoke(self, x: float, y: float) -> None:
        """`x`, `y`: the mouth of a chimney, in px."""
        p = self.m.packs.pic("tt:smoke")
        n = "smoke" if self.gone % 3 == 0 else f"smoke {self.gone % 3}"
        if n not in self.m.d.things:
            k = 5 * (self.gone % 3)
            self.m.d.thing(n, p.day[k:] + p.day[:k], p.foot, p.fps, p.night[k:] + p.night[:k], p.night_fps)
        self.gone += 1
        self.m.d.place(n, x, y, over=True)

    def put(self, name: str, x: float, y: float, deep: int, v: int = 0, smoke: tuple[int, ...] = (0,)) -> None:
        """A finished building of a pack."""
        m = self.m
        _, px, py = m.put(name, x, y, v, HIDES, deep)
        p = m.packs.pic(name)
        for i, (sx, sy) in enumerate(m.packs.things[name[:2]][name[3:]].get("smoke", ())):
            if i in smoke:
                self.smoke(px - p.foot[0] + sx, py - p.foot[1] + sy)

    def house(self, x: float, y: float, q: dict, deep: int | None = None) -> None:
        """A house of the kit; `x` is its left square and `y` its lower edge."""
        m = self.m
        p = house(m.packs, q)
        self.count += 1
        name = m.own(f"house {self.count}", p)
        tall = p.size[1] // TILE
        _, px, py = m.put(name, x + q["n"] / 2, y, solid=HIDES, deep=deep or tall - 2)
        for sx, sy in p.smoke:
            self.smoke(px - p.foot[0] + sx, py - p.foot[1] + sy)

    def wall(self, cells: dict[tuple[int, int], str | None], joins: set[tuple[int, int]] = frozenset(), deep: int = 3) -> None:
        """Town wall: every square picks its shape by its neighbours, or is one of
        slit, door, broken and ivy. `joins`: squares of a gate, which count as wall."""
        m = self.m
        book = m.packs.books["tt"]["town_wall"]
        extra = {"slit": 16, "door": 17, "broken": 18, "ivy": 19}
        for (x, y), kind in sorted(cells.items(), key=lambda c: (c[0][1], c[0][0])):
            shape = sum(b for b, dx, dy in ((1, 0, -1), (2, 1, 0), (4, 0, 1), (8, -1, 0))
                        if (x + dx, y + dy) in cells or (x + dx, y + dy) in joins)
            i = extra[kind] if kind else shape
            name = f"wall {i}"
            if name not in m.made:
                cut = lambda n: m.packs.sheet("tt", book["file"], n).crop((32 * i, 0, 32 * i + 32, 128))
                m.own(name, Pic(name, (32, 128), tuple(book["anchor"]), [cut(False)], 8, [cut(True)], 8))
            m.put(f"own:{name}", x + 0.5, y + 1)
            # From the south one looks at its face: nobody stands behind that.
            rows = deep if shape & 10 and not shape & 1 else 1
            m.solid[y - rows + 1:y + 1, x] = HIDES
            m.taken[y - 3:y + 1, x] = True


def widened(p: Pic, name: str, across: str, at: tuple[int, int], times: int, walk: None = None) -> Pic:
    """The same bridge wider: its pixels from at[0] to at[1] once more, `times`
    over. `across`: "y" for one that runs west to east, "x" for north to south."""
    a, b = at
    more = (b - a) * times

    def wide(img: Image.Image) -> Image.Image:
        w, h = img.size
        out = Image.new("RGBA", (w, h + more) if across == "y" else (w + more, h))
        if across == "y":
            out.paste(img.crop((0, 0, w, b)), (0, 0))
            for i in range(times):
                out.paste(img.crop((0, a, w, b)), (0, b + i * (b - a)))
            out.paste(img.crop((0, b, w, h)), (0, b + more))
        else:
            out.paste(img.crop((0, 0, b, h)), (0, 0))
            for i in range(times):
                out.paste(img.crop((a, 0, b, h)), (b + i * (b - a), 0))
            out.paste(img.crop((b, 0, w, h)), (b + more, 0))
        return out

    size = wide(p.day[0]).size
    foot = (p.foot[0], p.foot[1] + more) if across == "y" else (p.foot[0] + more // 2, p.foot[1])
    return Pic(name, size, foot, [wide(f) for f in p.day], p.fps, [wide(f) for f in p.night], p.night_fps, lies=p.lies)
