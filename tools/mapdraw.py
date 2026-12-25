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

The same map goes into src/content/maps.ts as rows of letters, for the rules.
"""
import base64
import json
from array import array
from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "public" / "maps"
TILE = 32


class Drawing:
    def __init__(self, w: int, h: int):
        self.w, self.h = w, h
        self.layers: dict[str, array] = {}
        self.tiles: list[Image.Image] = []
        self.known: dict[bytes, int] = {}
        self.anims: dict[int, dict] = {}
        self.moving: dict[tuple, int] = {}
        self.things: dict[str, dict] = {}
        self.standing: list = []
        self.flat: list = []
        self.edge: int | None = None

    def _still(self, img: Image.Image) -> int:
        img = img.convert("RGBA")
        if img.size != (TILE, TILE):
            raise ValueError(f"a tile is {TILE}x{TILE}, this one is {img.width}x{img.height}")
        key = img.tobytes()
        if key not in self.known:
            self.known[key] = len(self.tiles)
            self.tiles.append(img)
        return self.known[key]

    def _tile(self, picture, fps: float) -> int:
        frames = picture if isinstance(picture, (list, tuple)) else [picture]
        if len(frames) == 1:
            return self._still(frames[0])
        ids = tuple(self._still(f) for f in frames)
        if (ids, fps) not in self.moving:
            # Its own place on the sheet, so its first frame can also lie still elsewhere.
            self.moving[ids, fps] = len(self.tiles)
            self.anims[len(self.tiles)] = {"fps": fps, "tiles": list(ids)}
            self.tiles.append(frames[0].convert("RGBA"))
        return self.moving[ids, fps]

    def tile(self, layer: str, x: int, y: int, picture, fps: float = 6) -> None:
        if not (0 <= x < self.w and 0 <= y < self.h):
            return
        cells = self.layers.setdefault(layer, array("H", bytes(2 * self.w * self.h)))
        cells[y * self.w + x] = self._tile(picture, fps) + 1

    def beyond(self, picture, fps: float = 6) -> None:
        self.edge = self._tile(picture, fps)

    def thing(self, name: str, frames: list[Image.Image], foot: tuple[int, int], fps: float = 8) -> None:
        self.things[name] = {"frames": [f.convert("RGBA") for f in frames], "foot": foot, "fps": fps}

    def place(self, name: str, x: float, y: float, flat: bool = False) -> None:
        if name not in self.things:
            raise ValueError(f"no thing is called {name}")
        (self.flat if flat else self.standing).append([name, round(x), round(y)])

    def save(self, name: str) -> None:
        widest = max([t["frames"][0].width * len(t["frames"]) for t in self.things.values()] + [16 * TILE])
        cols = -(-widest // TILE)
        rows = -(-len(self.tiles) // cols)
        # Things under the tiles, on shelves.
        y = rows * TILE
        x = shelf = 0
        sprites = {}
        spots = []
        for n, t in sorted(self.things.items(), key=lambda p: -p[1]["frames"][0].height):
            fw, fh = t["frames"][0].size
            if x + fw * len(t["frames"]) > cols * TILE:
                x, y, shelf = 0, y + shelf, 0
            s = {"x": x, "y": y, "w": fw, "h": fh, "ax": t["foot"][0], "ay": t["foot"][1]}
            if len(t["frames"]) > 1:
                s |= {"frames": len(t["frames"]), "fps": t["fps"]}
            sprites[n] = s
            spots.append((t["frames"], x, y))
            x += fw * len(t["frames"])
            shelf = max(shelf, fh)
        height = -(-(y + shelf) // TILE) * TILE
        sheet = Image.new("RGBA", (cols * TILE, height))
        for i, img in enumerate(self.tiles):
            sheet.paste(img, (i % cols * TILE, i // cols * TILE))
        for frames, sx, sy in spots:
            for i, f in enumerate(frames):
                sheet.paste(f, (sx + i * f.width, sy))

        OUT.mkdir(parents=True, exist_ok=True)
        sheet.save(OUT / f"{name}.png", optimize=True)
        data = {
            "w": self.w, "h": self.h, "cols": cols,
            "layers": [base64.b64encode(cells.tobytes()).decode() for cells in self.layers.values()],
            "anims": self.anims, "sprites": sprites, "flat": self.flat, "standing": self.standing,
        }
        if self.edge is not None:
            data["beyond"] = self.edge
        (OUT / f"{name}.json").write_text(json.dumps(data, separators=(",", ":")))
        size = ((OUT / f"{name}.png").stat().st_size + (OUT / f"{name}.json").stat().st_size) / 1024
        print(f"{name}: {len(self.tiles)} tiles and {len(self.things)} things on {sheet.width}x{sheet.height}, {size:.0f} KB")
