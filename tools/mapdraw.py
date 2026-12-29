"""
Write a map's drawing for the game: public/maps/<name>.png and .json.

A script that builds a map paints with whole pictures out of the packs, and this
puts every tile it used on one sheet, each of them once:

    from mapdraw import Drawing
    d = Drawing(60, 44)
    d.tile("water", x, y, [frame1, frame2], fps=4)   # an animated tile
    d.tile("grass", x, y, grass)                      # on top of it
    d.thing("oak", [oak], foot=(48, 120))             # bigger than a tile
    d.place("oak", x_px, y_px)                        # its foot stands here
    d.beyond([frame1, frame2], fps=4)                 # the sea that never ends
    d.save("green-isle")

Layers lie in the order they were first painted. A thing stands among the
characters unless it is placed flat. Things the rules know (a tree to cut, an
altar) are not placed here: give them `look` in src/content/maps.ts, and paint
their other state as `oak-off`.

By night the game lays darkness over the map and burns holes in it where the
lamps are. A pack that has its things drawn for the dark as well gives them with
`night`, and then there is a second sheet, <name>-night.png:

    d.tile("grass", x, y, grass, night=grass_night)
    d.thing("house", [house], foot=(64, 248), night=lit_frames, night_fps=4,
            lamps=[[90, 218, 28]])                # from objects.json, as it is
    d = Drawing(60, 44, dark=True)                # drawn only for the dark

The same map goes into src/content/maps.ts as rows of letters, for the rules.
"""
import base64
import json
from array import array
from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "public" / "maps"
TILE = 32


def by_night(img: Image.Image) -> Image.Image:
    """What has no picture of its own for the dark, in moonlight."""
    r, g, b, a = img.convert("RGBA").split()
    dim = lambda c, k: c.point(lambda v: round(v * k))
    return Image.merge("RGBA", (dim(r, 0.36), dim(g, 0.44), dim(b, 0.66), a))


class Drawing:
    def __init__(self, w: int, h: int, dark: bool = False):
        self.w, self.h, self.dark = w, h, dark
        self.layers: dict[str, array] = {}
        self.tiles: list[Image.Image] = []
        self.nights: list[Image.Image | None] = []
        self.known: dict[bytes, int] = {}
        self.anims: dict[int, dict] = {}
        self.moving: dict[tuple, int] = {}
        self.things: dict[str, dict] = {}
        self.standing: list = []
        self.flat: list = []
        self.edge: int | None = None

    def _still(self, img: Image.Image, night: Image.Image | None) -> int:
        img = img.convert("RGBA")
        night = night and night.convert("RGBA")
        for i in (img, night):
            if i and i.size != (TILE, TILE):
                raise ValueError(f"a tile is {TILE}x{TILE}, this one is {i.width}x{i.height}")
        key = img.tobytes() + (night.tobytes() if night else b"")
        if key not in self.known:
            self.known[key] = len(self.tiles)
            self.tiles.append(img)
            self.nights.append(night)
        return self.known[key]

    def _tile(self, picture, fps: float, night) -> int:
        frames = picture if isinstance(picture, (list, tuple)) else [picture]
        nights = night if isinstance(night, (list, tuple)) else [night] * len(frames)
        if len(nights) != len(frames):
            raise ValueError(f"{len(frames)} frames by day and {len(nights)} by night")
        if len(frames) == 1:
            return self._still(frames[0], nights[0])
        ids = tuple(self._still(f, n) for f, n in zip(frames, nights))
        if (ids, fps) not in self.moving:
            # Its own place on the sheet, so its first frame can also lie still elsewhere.
            self.moving[ids, fps] = len(self.tiles)
            self.anims[len(self.tiles)] = {"fps": fps, "tiles": list(ids)}
            self.tiles.append(frames[0].convert("RGBA"))
            self.nights.append(nights[0] and nights[0].convert("RGBA"))
        return self.moving[ids, fps]

    def tile(self, layer: str, x: int, y: int, picture, fps: float = 6, night=None) -> None:
        if not (0 <= x < self.w and 0 <= y < self.h):
            return
        cells = self.layers.setdefault(layer, array("H", bytes(2 * self.w * self.h)))
        cells[y * self.w + x] = self._tile(picture, fps, night) + 1

    def beyond(self, picture, fps: float = 6, night=None) -> None:
        self.edge = self._tile(picture, fps, night)

    def thing(self, name: str, frames: list[Image.Image], foot: tuple[int, int], fps: float = 8,
              night: list[Image.Image] | None = None, night_fps: float | None = None, lamps=()) -> None:
        """`lamps` are [x, y, radius] in the frame, the way objects.json has them."""
        size = {f.size for f in [*frames, *(night or [])]}
        if len(size) != 1:
            raise ValueError(f"the frames of {name} are not all one size")
        self.things[name] = {
            "frames": [f.convert("RGBA") for f in frames], "foot": foot, "fps": fps,
            "night": night and [f.convert("RGBA") for f in night], "night_fps": night_fps or fps, "lamps": lamps,
        }

    def place(self, name: str, x: float, y: float, flat: bool = False) -> None:
        if name not in self.things:
            raise ValueError(f"no thing is called {name}")
        (self.flat if flat else self.standing).append([name, round(x), round(y)])

    def save(self, name: str) -> None:
        def many(t: dict) -> int:
            return max(len(t["frames"]), len(t["night"] or []))

        widest = max([t["frames"][0].width * many(t) for t in self.things.values()] + [16 * TILE])
        cols = -(-widest // TILE)
        rows = -(-len(self.tiles) // cols)
        # Things under the tiles, on shelves.
        y = rows * TILE
        x = shelf = 0
        sprites = {}
        spots = []
        for n, t in sorted(self.things.items(), key=lambda p: -p[1]["frames"][0].height):
            fw, fh = t["frames"][0].size
            if x + fw * many(t) > cols * TILE:
                x, y, shelf = 0, y + shelf, 0
            s = {"x": x, "y": y, "w": fw, "h": fh, "ax": t["foot"][0], "ay": t["foot"][1]}
            if len(t["frames"]) > 1:
                s |= {"frames": len(t["frames"]), "fps": t["fps"]}
            if t["night"] and (len(t["night"]), t["night_fps"]) != (len(t["frames"]), t["fps"]):
                s["night"] = {"frames": len(t["night"]), "fps": t["night_fps"]}
            if t["lamps"]:
                s["lamps"] = [[lx - t["foot"][0], ly - t["foot"][1], r] for lx, ly, r in t["lamps"]]
            sprites[n] = s
            spots.append((t, x, y))
            x += fw * many(t)
            shelf = max(shelf, fh)
        height = -(-(y + shelf) // TILE) * TILE

        def paint(night: bool) -> Image.Image:
            sheet = Image.new("RGBA", (cols * TILE, height))
            for i, img in enumerate(self.tiles):
                sheet.paste((self.nights[i] or by_night(img)) if night else img, (i % cols * TILE, i // cols * TILE))
            for t, sx, sy in spots:
                frames = t["frames"] if not night else t["night"] or [by_night(f) for f in t["frames"]]
                for i, f in enumerate(frames):
                    sheet.paste(f, (sx + i * f.width, sy))
            return sheet

        OUT.mkdir(parents=True, exist_ok=True)
        sheet = paint(False)
        sheet.save(OUT / f"{name}.png", optimize=True)
        files = [f"{name}.png", f"{name}.json"]
        two = any(self.nights) or any(t["night"] for t in self.things.values())
        if two:
            files.append(f"{name}-night.png")
            paint(True).save(OUT / files[-1], optimize=True)
        data = {
            "w": self.w, "h": self.h, "cols": cols,
            "layers": [base64.b64encode(cells.tobytes()).decode() for cells in self.layers.values()],
            "anims": self.anims, "sprites": sprites, "flat": self.flat, "standing": self.standing,
        }
        if self.edge is not None:
            data["beyond"] = self.edge
        if two:
            data["night"] = True
        if self.dark:
            data["dark"] = True
        (OUT / f"{name}.json").write_text(json.dumps(data, separators=(",", ":")))
        size = sum((OUT / f).stat().st_size for f in files) / 1024
        print(f"{name}: {len(self.tiles)} tiles and {len(self.things)} things on {sheet.width}x{sheet.height}, {size:.0f} KB")
