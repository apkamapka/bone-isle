"""
Pictures out of the packs, by the name their objects.json gives them.

    packs = Packs(Path("folder with the unpacked packs"))
    packs.pic("ww:oak_1")            one thing: its frames by day and by night,
                                     its ground point, lamps and solid boxes
    packs.sheet("ww", "terrain/ww_path.png", night=False)

Short names: ww Windswept Wilds (summer), wc its caves, tt Timbered Town, fh
Farmland & Hunting Grounds, sh Sailing Ship & Harbour, sw Old Town Sewers. The
sewers have three looks for the same things: brick, flooded and kingdom.
"""
import json
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

from PIL import Image

KNOWN = {
    "Windswept Wilds": ("ww", "summer_day", "summer_night"),
    "Timbered Town": ("tt", "day", "night"),
    "Farmland & Hunting Grounds": ("fh", "day", "night"),
    "Sailing Ship & Harbour": ("sh", "day", "night"),
    "Old Town Sewers": ("sw", "day", "night"),
}


#: What colour a light is, when it is not a flame.
TINTS = {"green": "#7ee06c", "blue": "#66c8f2", "violet": "#b37cf4"}


def together(lamps: list) -> list[list[int]]:
    """Candles side by side are one light: each by itself, they would add up to a blaze."""
    out: list[list[int]] = []
    for x, y, r in (lamp[:3] for lamp in lamps):
        near = next((o for o in out if (o[0] - x) ** 2 + (o[1] - y) ** 2 < 64 ** 2), None)
        if near:
            near[:] = [(near[0] + x) // 2, (near[1] + y) // 2, max(near[2], r)]
        else:
            out.append([x, y, r])
    return out


@dataclass
class Pic:
    """One thing: a strip of frames for the day and one for the night."""
    name: str
    size: tuple[int, int]
    foot: tuple[int, int]
    day: list[Image.Image]
    fps: float
    night: list[Image.Image]
    night_fps: float
    #: A set holds variants, not frames of a movement.
    is_set: bool = False
    #: Solid boxes in the frame. For fences and walls one list per variant.
    solid: list = field(default_factory=list)
    lamps: list = field(default_factory=list)
    lies: bool = False

    def variant(self, i: int) -> "Pic":
        if not self.is_set:
            return self
        i %= len(self.day)
        solid = self.solid
        if solid and solid[0] and isinstance(solid[0][0], (list, tuple)):
            solid = solid[i]
        return Pic(f"{self.name}.{i}", self.size, self.foot, [self.day[i]], self.fps, [self.night[i % len(self.night)]],
                   self.night_fps, False, solid, self.lamps, self.lies)


class Packs:
    def __init__(self, root: Path, sewers: str = "brick"):
        self.root = root
        self.sewers = sewers
        self.at: dict[str, tuple[Path, str, str]] = {}
        self.books: dict[str, dict] = {}
        for f in sorted(root.rglob("objects.json")):
            book = json.loads(f.read_text())
            if book.get("pack") in KNOWN and "ref" not in f.parts:
                key, day, night = KNOWN[book["pack"]]
                self.at[key] = (f.parent, day, night)
                self.books[key] = book
        missing = [n for n, (k, *_) in KNOWN.items() if k not in self.at]
        if missing:
            raise SystemExit(f"these packs are not in {root}: {', '.join(missing)}")
        self.at["wc"] = (self.at["ww"][0], "caves", "caves")
        self.books["wc"] = self.books["ww"]
        self.things: dict[str, dict[str, dict]] = {
            k: {n: m for group in b["objects"].values() for n, m in group.items()} for k, b in self.books.items()
        }
        for k in ("ww", "wc"):
            self.things[k] |= {n: m for n, m in self.books["ww"]["cliffs"]["sheets"].items() if "frames" in m}
        self.things["tt"] |= {
            n: m for part in ("parts", "gables") for n, m in self.books["tt"]["house_kit"][part].items()
        }

    @lru_cache(None)
    def sheet(self, pack: str, file: str, night: bool = False, folder: str | None = None) -> Image.Image:
        root, day, dark = self.at[pack]
        return Image.open(root / (folder or (dark if night else day)) / file).convert("RGBA")

    def _strip(self, pack: str, m: dict, night: bool, folder: str | None) -> list[Image.Image]:
        img = self.sheet(pack, m["file"], night, folder)
        w, h = m["frame"]
        return [img.crop((x, 0, x + w, h)) for x in range(0, img.width - w + 1, w)]

    @lru_cache(None)
    def pic(self, name: str, folder: str | None = None) -> Pic:
        pack, _, thing = name.partition(":")
        m = self.things[pack][thing]
        root, day, dark = self.at[pack]
        if pack == "sw" and folder is None and "day" not in m["folders"]:
            folder = self.sewers if self.sewers in m["folders"] else m["folders"][0]
        d, n = m.get("day", m), m.get("night", m)
        w, h = m["frame"]
        foot = tuple(m.get("anchor") or (w // 2, h))
        solid = m.get("solid_open") or m.get("solid") or []
        shines = " ".join([thing, *(g[0] for g in m.get("glows", []))])
        tint = next((c for word, c in TINTS.items() if word in shines), None)
        lamps = [[*lamp, tint] if tint else lamp for lamp in together(m.get("lamps", []))]
        if solid and not isinstance(solid[0], (list, tuple)):
            solid = [solid]
        return Pic(
            name, (w, h), foot,
            self._strip(pack, m, False, folder), d.get("fps", 8), self._strip(pack, m, True, folder), n.get("fps", 8),
            d.get("kind") in ("set", "16 shapes"), solid, lamps, "lies" in m,
        )
