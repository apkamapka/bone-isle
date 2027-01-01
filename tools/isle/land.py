"""
A map while it is being made: what lies on every square, what stands on it and
where one can walk. It is drawn through mapdraw.py and written down for the rules
as rows of letters, so the two can never say different things.

Squares count from 0 in the upper left corner. Things are placed the way the packs
ask for it: `x` is the middle of the picture and `y` its lower edge, both in
squares, so put("tt:well", 10, 7) stands on the row 6.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from mapdraw import TILE, Drawing  # noqa: E402
from packs import Packs, Pic  # noqa: E402
from shapes import FULL, shapes16, shapes47  # noqa: E402

RULES = Path(__file__).resolve().parent.parent.parent / "src" / "content" / "maps"

#: What the ground is, for the rules (world/build.ts), and the same with something
#: low standing on it.
LOW = {".": "x", ",": ";", ":": "%", "_": "+", "=": "*"}
#: Letters for trees and rocks, the only things there are hundreds of.
LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuyz" + "".join(map(chr, [*range(0x391, 0x3A2), *range(0x3A3, 0x3AA), *range(0x3B1, 0x3CA), *range(0x410, 0x450)]))

FREE, STOPS, HIDES = 0, 1, 2


class Land:
    def __init__(self, packs: Packs, w: int, h: int, layers: tuple[str, ...], dark: bool = False):
        self.packs = packs
        self.w, self.h = w, h
        self.d = Drawing(w, h, dark=dark, layers=layers)
        self.ground = np.full((h, w), "~")
        self.solid = np.zeros((h, w), int)
        #: Nothing is scattered here: a road, a doorstep, a place for something.
        self.taken = np.zeros((h, w), bool)
        self.growing: dict[tuple[int, int], tuple[str, str]] = {}
        self.things: list[dict] = []
        self.made: dict[str, Pic] = {}
        #: Which pack a name on the sheet is from: two of them may use the same one.
        self.whose: dict[str, str] = {}
        self.pieces: dict[tuple, dict[int, int]] = {}

    def none(self) -> np.ndarray:
        return np.zeros((self.h, self.w), bool)

    # ---- the ground

    def piece(self, pack: str, file: str, n: int, wide: int = 256, tall: int = 224, fps: float = 4,
              folder: str | None = None) -> int:
        """Number n of a terrain sheet, counted row by row in its first frame."""
        known = self.pieces.setdefault((pack, file, folder), {})
        if n not in known:
            day = self.packs.sheet(pack, file, False, folder)
            dark = day if self.d.dark else self.packs.sheet(pack, file, True, folder)
            cols = wide // TILE
            x, y = n % cols * TILE, n // cols * TILE
            cut = lambda img: [img.crop((f + x, y, f + x + TILE, y + TILE)) for f in range(0, img.width, wide)]
            a, b = cut(day), cut(dark)
            if len(a) != len(b):
                a, b = (q * (max(len(a), len(b)) // len(q)) for q in (a, b))
            known[n] = self.d.piece(a, fps, None if self.d.dark else b)
        return known[n]

    def patch(self, layer: str, pack: str, file: str, cells: np.ndarray, side: int = 8, frames: int = 1, fps: float = 4,
              folder: str | None = None) -> None:
        """A seamless picture, `side` squares each way, laid side by side."""
        for y, x in zip(*np.nonzero(cells)):
            self.d.lay(layer, x, y, self.piece(pack, file, (y % side) * side + x % side, side * TILE, side * TILE, fps, folder))

    def forever(self, pack: str, file: str, side: int = 8, fps: float = 4, folder: str | None = None) -> None:
        """The same past the edge of the map, on and on."""
        self.d.beyond([self.piece(pack, file, n, side * TILE, side * TILE, fps, folder) for n in range(side * side)])

    def shapes(self, layer: str, pack: str, file: str, cells: np.ndarray, same: np.ndarray | None = None, fps: float = 4,
               folder: str | None = None) -> None:
        """A terrain with its 47 shapes. `same`: what counts as the same terrain."""
        n = shapes47(cells if same is None else same | cells)
        for y, x in zip(*np.nonzero(cells)):
            self.d.lay(layer, x, y, self.piece(pack, file, int(n[y, x]), fps=fps, folder=folder))

    def verge(self, layer: str, edge: tuple[str, str], fill: tuple[str, str], cells: np.ndarray, same: np.ndarray, rim: int = 4, side: int = 8) -> None:
        """One terrain with the edge of another, both as (pack, file): the grass of the
        wild ending at the paving the way the town's own grass does. Laid as it is, the
        town's grass would show as a strip of another green all round the walls."""
        n = shapes47(same | cells)
        cut = lambda sheet, i, cols: sheet.crop((i % cols * TILE, i // cols * TILE, (i % cols + 1) * TILE, (i // cols + 1) * TILE))
        for y, x in zip(*np.nonzero(cells)):
            shape, spot = int(n[y, x]), int(y % side) * side + int(x % side)
            if shape in FULL:
                self.d.lay(layer, x, y, self.piece(*fill, spot, side * TILE, side * TILE))
                continue
            known = self.pieces.setdefault(("verge", *edge, *fill), {})
            key = shape * side * side + spot
            if key not in known:
                looks = []
                for night in (False, True):
                    a = np.asarray(cut(self.packs.sheet(*edge, night), shape, 8).convert("RGBA"))
                    b = np.asarray(cut(self.packs.sheet(*fill, night), spot, side).convert("RGBA"))
                    inner = distance_transform_edt(a[..., 3] > 0) > rim
                    looks.append(Image.fromarray(np.where(inner[..., None], b, a), "RGBA"))
                known[key] = self.d.piece(looks[:1], 4, looks[1:])
            self.d.lay(layer, x, y, known[key])

    def shapes_16(self, layer: str, pack: str, file: str, cells: np.ndarray, same: np.ndarray | None = None) -> None:
        n = shapes16(cells if same is None else same | cells)
        for y, x in zip(*np.nonzero(cells)):
            self.d.lay(layer, x, y, self.piece(pack, file, int(n[y, x]), 16 * TILE, TILE))

    # ---- what stands on it

    def _known(self, name: str, v: int, tree: bool = False, shift: tuple[int, int] = (0, 0)) -> tuple[str, Pic]:
        if name.startswith("own:"):
            return name[4:], self.made[name[4:]]
        p = self.packs.pic(name).variant(v)
        pack, _, n = p.name.partition(":")
        if self.whose.setdefault(n, pack) != pack:
            n = f"{pack} {n}"
        base = n
        if n not in self.d.things:
            self.d.thing(n, p.day, p.foot, p.fps, None if self.d.dark else p.night, p.night_fps, p.lamps)
        if tree:
            # The rules stand a tree on the lower edge of its square.
            n += "@" if shift == (0, 0) else f"@{shift[0]},{shift[1]}"
            if n not in self.d.other_names:
                self.d.alias(n, base, (shift[0], shift[1] - (p.size[1] - p.foot[1])))
        return n, p

    def own(self, name: str, pic: Pic) -> str:
        """A picture made here out of pieces: put("own:name")."""
        self.d.thing(name, pic.day, pic.foot, pic.fps, None if self.d.dark else pic.night, pic.night_fps, pic.lamps)
        self.made[name] = pic
        return f"own:{name}"

    def put(self, name: str, x: float, y: float, v: int = 0, solid: int | None = STOPS, deep: int = 0,
            flat: bool | None = None, low: int = 0, over: bool = False, when: str | None = None) -> tuple[str, float, float]:
        """`solid` is how much its solid boxes stop, None for nothing; `deep` rows of
        squares counted from its foot are solid over its whole width. `low` lets it
        stand in front of whoever is up to so many px further down. `over` and `when`
        are mapdraw's."""
        n, p = self._known(name, v)
        px = x * TILE
        py = y * TILE - (p.size[1] - p.foot[1])
        shown = n
        if low:
            shown = f"{n}+{low}"
            if shown not in self.d.other_names:
                self.d.alias(shown, n, (0, -low))
        self.d.place(shown, px, py + low, p.lies if flat is None else flat, over, when)
        left, top = px - p.foot[0], py - p.foot[1]
        if solid is not None:
            for a, b, c, e in p.solid:
                self.block(left + a, top + b, c, e, solid, deep)
        return n, px, py

    def block(self, x: float, y: float, w: float, h: float, how: int = STOPS, deep: int = 0) -> None:
        """The squares a box of pixels covers, its middle one always among them."""
        cells = {(int((x + w / 2) // TILE), int((y + h / 2) // TILE))}
        for tx in range(int(x // TILE), int((x + w - 1) // TILE) + 1):
            for ty in range(int(y // TILE), int((y + h - 1) // TILE) + 1):
                if min(x + w, (tx + 1) * TILE) - max(x, tx * TILE) >= 13 and min(y + h, (ty + 1) * TILE) - max(y, ty * TILE) >= 8:
                    cells.add((tx, ty))
        if deep:
            low = max(ty for _, ty in cells)
            cells |= {(tx, ty) for tx, _ in cells for ty in range(low - deep + 1, low + 1)}
        for tx, ty in cells:
            if 0 <= tx < self.w and 0 <= ty < self.h:
                self.solid[ty, tx] = max(self.solid[ty, tx], how)
                self.taken[ty, tx] = True

    def open(self, x0: int, y0: int, x1: int, y1: int) -> None:
        """These squares can be walked after all, both ends included."""
        self.solid[y0:y1 + 1, x0:x1 + 1] = FREE

    def keep(self, x0: float, y0: float, x1: float, y1: float) -> None:
        """Nothing gets scattered here, both ends included."""
        self.taken[max(0, int(y0)):int(y1) + 1, max(0, int(x0)):int(x1) + 1] = True

    def tree(self, name: str, x: int, y: int, shift: tuple[int, int] = (0, 0), stump: tuple[str, int] = ("ww:stump", 0)) -> None:
        """A tree for the axe. Cut down it is a stump, until it has grown again."""
        n, _ = self._known(name, 0, True, shift)
        s, _ = self._known(*stump, True, shift)
        self.d.alias(f"{n}-off", s)
        self.growing[x, y] = ("tree", n)
        self.taken[y, x] = True

    def rock(self, name: str, x: int, y: int, v: int = 0, spent: tuple[str, int] = ("ww:pebbles", 0), gives: str = "") -> None:
        """A rock for the pickaxe. It gives stone, or this item."""
        n, _ = self._known(name, v, True)
        s, _ = self._known(*spent, True)
        self.d.alias(f"{n}-off", s)
        self.growing[x, y] = (f"rock {gives}".strip(), n)
        self.taken[y, x] = True

    def chest(self, x: int, y: int, prize: list, **more) -> None:
        """A chest that opens once for every character."""
        if "chest" not in self.made:
            p = self.packs.pic("sh:deck_chest")
            for name, i in (("chest", 0), ("chest-off", -1)):
                self.own(name, Pic("", p.size, (p.foot[0], p.size[1]), [p.day[i]], 8, [p.night[i]], 8))
        self.thing(x, y, **{"is": "treasure", "prize": prize, "look": "chest", **more})

    def nothing(self) -> str:
        """A picture of nothing: what is left of a thing that is gone."""
        if "nothing" not in self.made:
            blank = Image.new("RGBA", (TILE, TILE))
            blank.putpixel((0, 0), (0, 0, 0, 1))
            self.own("nothing", Pic("", (TILE, TILE), (TILE // 2, TILE), [blank], 8, [blank], 8))
        return "nothing"

    def find(self, name: str, x: float, y: float, prize: list, v: int = 0, **more) -> None:
        """Gold, a purse, anything that looks as if one could take it: one can, once,
        and it is gone. `x`, `y` as for `put`. Nothing that glitters is put any other way."""
        tx, ty = int(x), int(np.ceil(y)) - 1
        n, _ = self._known(name, v, True, (round((x - tx - 0.5) * TILE), round((y - ty - 1) * TILE)))
        if f"{n}-off" not in self.d.other_names:
            self.d.alias(f"{n}-off", self.nothing())
        self.thing(tx, ty, **{"is": "treasure", "prize": prize, "look": n, "loose": True, **more})

    def daylight(self, x: int, y: int, wide: int, side: str = "s", reach: int = 5, glow: int = 150) -> None:
        """Light that falls in through a way out, along the edge of the map: `wide` squares
        from x, y on, coming from the south ("s") or from the west ("w")."""
        n, spread = wide * TILE, 44
        w, h = n + 2 * spread, reach * TILE
        yy, xx = np.mgrid[0:h:2, 0:w:2]
        far = (h - yy) / h                                            # 0 at the edge, 1 where it ends
        off = np.abs(xx - w / 2) - (n / 2 - 4 + (spread - 6) * far)     # past the side of the beam
        a = np.clip(1 - far, 0, 1) ** 1.35 * np.clip(1 - off / 9, 0, 1)
        order = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16
        a = np.floor(a * 7 + order[(yy // 2) % 4, (xx // 2) % 4]) / 7
        out = np.zeros((*a.shape, 4), np.uint8)
        out[..., :3] = np.where(a[..., None] > 0.6, (252, 247, 214), (214, 226, 196))
        out[..., 3] = (a * 205).astype(np.uint8)
        img = Image.fromarray(out).resize((w, h), Image.NEAREST)
        middle, lamp = (x + wide / 2, y + 1), [w // 2, h - 20, glow, "#e6ecc8"]
        if side == "w":
            img, w, h = img.transpose(Image.ROTATE_270), h, w
            middle, lamp = (x + reach / 2, y + wide / 2 + h / 2 / TILE), [20, h // 2, glow, "#e6ecc8"]
        # It falls on what is open, never on the mass of a wall.
        px, py = np.arange(w) + int(middle[0] * TILE - w / 2), np.arange(h) + int(middle[1] * TILE - h)
        rows, cols = np.clip(py // TILE, 0, self.h - 1), np.clip(px // TILE, 0, self.w - 1)
        lit = np.array(img)
        lit[self.ground[rows][:, cols] == "#"] = 0
        img = Image.fromarray(lit)
        name = self.own(f"daylight-{x}-{y}", Pic("", (w, h), (w // 2, h), [img], 8, [img], 8, lamps=[lamp]))
        self.put(name, *middle, solid=None, flat=True)

    def thing(self, x: int, y: int, **what) -> None:
        """Something the rules know: a way, a townsperson, a creature, a chest."""
        self.things.append({"x": int(x), "y": int(y), **what})
        self.taken[y, x] = True

    # ---- out

    def walkable(self) -> np.ndarray:
        free = (self.solid == FREE) & ~np.isin(self.ground, ["~", "#", "v"])
        for x, y in self.growing:
            free[y, x] = False
        for t in self.things:
            if t["is"] == "treasure" and not t.get("loose"):
                free[t["y"], t["x"]] = False
        return free

    def rows(self) -> tuple[list[str], dict[str, dict]]:
        legend: dict[tuple[str, str], str] = {}
        out = []
        for y in range(self.h):
            row = ""
            for x in range(self.w):
                g = str(self.ground[y, x])
                s = self.solid[y, x]
                grown = self.growing.get((x, y))
                if grown and not s:
                    if grown not in legend:
                        legend[grown] = LETTERS[len(legend)]
                    row += legend[grown]
                elif g in "~v" or not s:
                    row += g
                else:
                    row += "#" if s == HIDES else LOW[g]
            out.append(row)
        said = lambda kind: dict(zip(("is", "gives"), kind.split()))
        return out, {c: {**said(kind), "look": look} for (kind, look), c in legend.items()}

    def save(self, name: str, **more) -> None:
        """`more` goes into the map's entry as it is: its name, its havens."""
        self.d.save(name)
        rows, legend = self.rows()
        RULES.mkdir(parents=True, exist_ok=True)
        lines = ",\n".join(f"    {json.dumps(r, ensure_ascii=False)}" for r in rows)
        rest = "".join(f",\n  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}" for k, v in more.items())
        things = ",\n".join(f"    {json.dumps(t, ensure_ascii=False)}" for t in self.things)
        (RULES / f"{name}.json").write_text(
            f'{{\n  "picture": "{name}"{rest},\n  "legend": {json.dumps(legend, ensure_ascii=False)},\n'
            f'  "things": [\n{things}\n  ],\n  "rows": [\n{lines}\n  ]\n}}\n', encoding="utf-8")

    def look(self, night: bool = False):
        """The whole map as a picture, trees and all."""
        more = [(n, (x + 0.5) * TILE, (y + 1) * TILE) for (x, y), (_, n) in self.growing.items()]
        more += [(t["look"], (t["x"] + 0.5) * TILE, (t["y"] + 1) * TILE) for t in self.things if t["is"] == "treasure"]
        return self.d.picture(night, 0, more)
