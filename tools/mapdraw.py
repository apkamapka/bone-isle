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
    d.picture().save("look.png")                      # the whole map, to look at

Layers lie in the order they were first painted, or in the order `layers` names
them. A thing stands among the characters unless it is placed flat. Things the
rules know (a tree to cut, an altar) are not placed here: give them `look` in
src/content/maps.ts, and paint their other state as `oak-off` (`alias` when it
looks like something else).

By night the game lays darkness over the map and burns holes in it where the
lamps are. A pack that has its things drawn for the dark as well gives them with
`night`, and then there is a second sheet, <name>-night.png:

    d.tile("grass", x, y, grass, night=grass_night)
    d.thing("house", [house], foot=(64, 248), night=lit_frames, night_fps=4,
            lamps=[[90, 218, 28]])                # from objects.json, as it is
    d = Drawing(60, 44, dark=True)                # drawn only for the dark

What a sheet holds is made small by itself: empty borders are cut off, and of a
thing that moves in a few places only (a house with a light in its window) one
whole picture is kept and the moving places apart.

The same map goes into src/content/maps.ts as rows of letters, for the rules.
"""
import base64
import json
from array import array
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "public" / "maps"
TILE = 32
#: Side of the squares in which the game asks whether a thing hides somebody.
COVER = 8
#: Widest sheet every phone can hold.
WIDEST = 4096


def by_night(img: Image.Image) -> Image.Image:
    """What has no picture of its own for the dark, in moonlight."""
    r, g, b, a = img.convert("RGBA").split()
    dim = lambda c, k: c.point(lambda v: round(v * k))
    return Image.merge("RGBA", (dim(r, 0.36), dim(g, 0.44), dim(b, 0.66), a))


def bits(flags) -> str:
    return base64.b64encode(np.packbits(np.asarray(flags, bool).ravel()).tobytes()).decode()


class Shelves:
    """Where each rectangle goes on a sheet, the tall ones first."""

    def __init__(self, width: int, top: int):
        self.width, self.bottom = width, top
        self.rows: list[list[int]] = []  # y, height, how far it is full

    def put(self, w: int, h: int) -> tuple[int, int]:
        for row in self.rows:
            if row[1] >= h and row[2] + w <= self.width:
                row[2] += w
                return row[2] - w, row[0]
        self.rows.append([self.bottom, h, w])
        self.bottom += h
        return 0, self.rows[-1][0]


class Strip:
    """The frames of a thing, cut down to what is worth keeping."""

    def __init__(self, frames: list[Image.Image], fps: float, trim: tuple[int, int, int, int]):
        self.fps = fps
        self.trim = trim
        cut = [np.asarray(f.crop(trim)) for f in frames]
        n = len(cut)
        # A loop that is the same thing twice over is shown once.
        for k in range(1, n):
            if n % k == 0 and all((cut[i] == cut[i % k]).all() for i in range(n)):
                cut = cut[:k]
                break
        self.whole = cut
        self.parts: list[tuple[int, int, list[np.ndarray]]] = []
        if len(cut) == 1:
            return
        moves = np.any([(c != cut[0]).any(-1) for c in cut[1:]], 0)
        boxes = self._boxes(moves)
        area = cut[0].shape[0] * cut[0].shape[1]
        if area + sum((x1 - x0) * (y1 - y0) for x0, y0, x1, y1 in boxes) * len(cut) > 0.7 * area * len(cut):
            return
        rest = cut[0].copy()
        for x0, y0, x1, y1 in boxes:
            self.parts.append((x0, y0, [c[y0:y1, x0:x1] for c in cut]))
            rest[y0:y1, x0:x1] = 0
        self.whole = [rest]

    @staticmethod
    def _boxes(moves: np.ndarray) -> list[tuple[int, int, int, int]]:
        """Rectangles round everything that moves, none over another."""
        from scipy.ndimage import binary_dilation, find_objects, label
        spots, _ = label(binary_dilation(moves, iterations=4), np.ones((3, 3)))
        boxes = [[s[1].start, s[0].start, s[1].stop, s[0].stop] for s in find_objects(spots)]
        merged = True
        while merged:
            merged = False
            for i, a in enumerate(boxes):
                for j in range(i + 1, len(boxes)):
                    b = boxes[j]
                    if a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]:
                        boxes[i] = [min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3])]
                        del boxes[j]
                        merged = True
                        break
                if merged:
                    break
        out = []
        for x0, y0, x1, y1 in boxes:
            ys, xs = np.nonzero(moves[y0:y1, x0:x1])
            out.append((x0 + int(xs.min()), y0 + int(ys.min()), x0 + int(xs.max()) + 1, y0 + int(ys.max()) + 1))
        return out

    @property
    def frames(self) -> int:
        return len(self.parts[0][2]) if self.parts else len(self.whole)

    def pictures(self) -> list[np.ndarray]:
        """Everything that needs a place on the sheet: the whole, then the parts."""
        return [np.concatenate(self.whole, 1), *(np.concatenate(p[2], 1) for p in self.parts)]

    def entry(self, spots: list[tuple[int, int]], foot: tuple[int, int]) -> dict:
        h, w = self.whole[0].shape[:2]
        e = {"x": spots[0][0], "y": spots[0][1], "w": w, "h": h, "ax": foot[0] - self.trim[0], "ay": foot[1] - self.trim[1]}
        if self.frames > 1:
            e |= {"frames": self.frames, "fps": self.fps}
        if self.parts:
            e["parts"] = [
                [dx, dy, p[0].shape[1], p[0].shape[0], *at] for (dx, dy, p), at in zip(self.parts, spots[1:])
            ]
        return e


class Drawing:
    def __init__(self, w: int, h: int, dark: bool = False, layers: tuple[str, ...] = ()):
        self.w, self.h, self.dark = w, h, dark
        self.order = layers
        self.layers: dict[str, array] = {}
        self.tiles: list[Image.Image] = []
        self.nights: list[Image.Image | None] = []
        self.known: dict[bytes, int] = {}
        self.anims: dict[int, dict] = {}
        self.moving: dict[tuple, int] = {}
        self.things: dict[str, dict] = {}
        self.other_names: dict[str, tuple[str, tuple[int, int]]] = {}
        self.standing: list = []
        self.flat: list = []
        self.over: list = []
        self.edge: list[int] | None = None

    # ---- tiles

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

    def piece(self, picture, fps: float = 6, night=None) -> int:
        """The number of a tile, for laying the same one many times over."""
        frames = picture if isinstance(picture, (list, tuple)) else [picture]
        nights = night if isinstance(night, (list, tuple)) else [night] * len(frames)
        if len(nights) != len(frames):
            raise ValueError(f"{len(frames)} frames by day and {len(nights)} by night")
        if len(frames) == 1:
            return self._still(frames[0], nights[0])
        ids = tuple(self._still(f, n) for f, n in zip(frames, nights))
        if len(set(ids)) == 1:
            return ids[0]
        if (ids, fps) not in self.moving:
            # Its own place on the sheet, so its first frame can also lie still elsewhere.
            self.moving[ids, fps] = len(self.tiles)
            self.anims[len(self.tiles)] = {"fps": fps, "tiles": list(ids)}
            self.tiles.append(frames[0].convert("RGBA"))
            self.nights.append(nights[0] and nights[0].convert("RGBA"))
        return self.moving[ids, fps]

    def lay(self, layer: str, x: int, y: int, piece: int) -> None:
        if not (0 <= x < self.w and 0 <= y < self.h):
            return
        cells = self.layers.setdefault(layer, array("H", bytes(2 * self.w * self.h)))
        cells[y * self.w + x] = piece + 1

    def tile(self, layer: str, x: int, y: int, picture, fps: float = 6, night=None) -> None:
        self.lay(layer, x, y, self.piece(picture, fps, night))

    def beyond(self, picture, fps: float = 6, night=None) -> None:
        """What goes on for ever past the edge of the map: a picture, or the numbers of
        pieces that make a square one, row by row."""
        many = isinstance(picture, (list, tuple)) and isinstance(picture[0], int)
        self.edge = list(picture) if many else [self.piece(picture, fps, night)]

    # ---- things

    def thing(self, name: str, frames: list[Image.Image], foot: tuple[int, int], fps: float = 8,
              night: list[Image.Image] | None = None, night_fps: float | None = None, lamps=()) -> None:
        """`lamps` are [x, y, radius] in the frame, the way objects.json has them, with
        a colour after it for a light that is no flame."""
        size = {f.size for f in [*frames, *(night or [])]}
        if len(size) != 1:
            raise ValueError(f"the frames of {name} are not all one size")
        self.things[name] = {
            "frames": [f.convert("RGBA") for f in frames], "foot": foot, "fps": fps,
            "night": night and [f.convert("RGBA") for f in night], "night_fps": night_fps or fps, "lamps": lamps,
        }

    def alias(self, name: str, of: str, shift: tuple[int, int] = (0, 0)) -> None:
        """One more name for the same thing, drawn so many px to the right and down."""
        of, (dx, dy) = self.other_names.get(of, (of, (0, 0)))
        self.other_names[name] = (of, (shift[0] + dx, shift[1] + dy))

    def place(self, name: str, x: float, y: float, flat: bool = False, over: bool = False, when: str | None = None) -> None:
        """`flat` lies under everybody, `over` is above them all: smoke, a beam of
        light. `when` is for a ship: only under way ("sail") or only at a pier ("moor")."""
        if name not in self.things and name not in self.other_names:
            raise ValueError(f"no thing is called {name}")
        (self.over if over else self.flat if flat else self.standing).append([name, round(x), round(y), *([when] if when else [])])

    # ---- out

    def _in_order(self) -> list[array]:
        names = sorted(self.layers, key=lambda n: self.order.index(n) if n in self.order else len(self.order))
        return [self.layers[n] for n in names]

    def save(self, name: str) -> None:
        two = any(self.nights) or any(t["night"] for t in self.things.values())
        strips: dict[str, list[Strip]] = {}
        for n, t in self.things.items():
            nights = t["night"] or [by_night(f) for f in t["frames"]]
            seen = [f.getchannel("A").getbbox() for f in [*t["frames"], *(nights if two else [])]]
            seen = [b for b in seen if b]
            trim = tuple(f(b[i] for b in seen) for i, f in enumerate((min, min, max, max)))
            strips[n] = [Strip(t["frames"], t["fps"], trim)]
            if two:
                strips[n].append(Strip(nights, t["night_fps"], trim))

        def layout(which: int, cols: int) -> tuple[int, dict[str, list[tuple[int, int]]]]:
            shelves = Shelves(cols * TILE, -(-len(self.tiles) // cols) * TILE)
            todo = [(n, i, p.shape[1], p.shape[0]) for n, s in strips.items() for i, p in enumerate(s[which].pictures())]
            spots: dict[str, list] = {n: [None] * (1 + len(s[which].parts)) for n, s in strips.items()}
            for n, i, w, h in sorted(todo, key=lambda q: (-q[3], -q[2])):
                spots[n][i] = shelves.put(w, h)
            return -(-shelves.bottom // TILE) * TILE, spots

        widest = max([p.shape[1] for s in strips.values() for q in s for p in q.pictures()] + [16 * TILE])
        area = len(self.tiles) * TILE * TILE + sum(p.shape[0] * p.shape[1] for s in strips.values() for p in s[0].pictures())
        cols = min(WIDEST, max(widest, int((area * 1.05) ** 0.5))) // TILE + (1 if widest % TILE else 0)
        if widest > WIDEST:
            raise ValueError(f"something is {widest} px wide, a sheet may be {WIDEST}")
        cols = min(cols, WIDEST // TILE)

        def paint(which: int, height: int, spots: dict) -> Image.Image:
            sheet = Image.new("RGBA", (cols * TILE, height))
            for i, img in enumerate(self.tiles):
                sheet.paste((self.nights[i] or by_night(img)) if which else img, (i % cols * TILE, i // cols * TILE))
            for n, s in strips.items():
                for p, at in zip(s[which].pictures(), spots[n]):
                    sheet.paste(Image.fromarray(p, "RGBA"), at)
            return sheet

        OUT.mkdir(parents=True, exist_ok=True)
        height, spots = layout(0, cols)
        sheet = paint(0, height, spots)
        sheet.save(OUT / f"{name}.png", optimize=True)
        files = [f"{name}.png", f"{name}.json"]
        sprites = {n: s[0].entry(spots[n], self.things[n]["foot"]) for n, s in strips.items()}
        if two:
            files.append(f"{name}-night.png")
            height, spots = layout(1, cols)
            paint(1, height, spots).save(OUT / files[-1], optimize=True)
            for n, s in strips.items():
                sprites[n]["night"] = s[1].entry(spots[n], self.things[n]["foot"])
        for n, t in self.things.items():
            if t["lamps"]:
                sprites[n]["lamps"] = [[lx - t["foot"][0], ly - t["foot"][1], *r] for lx, ly, *r in t["lamps"]]
            if sprites[n]["h"] > 1.5 * TILE:
                sprites[n]["cover"] = self._cover(t["frames"][0].crop(strips[n][0].trim))
        for other, (of, (dx, dy)) in self.other_names.items():
            moved = lambda e: {**e, "ax": e["ax"] - dx, "ay": e["ay"] - dy}
            sprites[other] = moved(sprites[of])
            if two:
                sprites[other]["night"] = moved(sprites[of]["night"])
            if "lamps" in sprites[of]:
                sprites[other]["lamps"] = [[x + dx, y + dy, *r] for x, y, *r in sprites[of]["lamps"]]
        data = {
            "w": self.w, "h": self.h, "cols": cols,
            "layers": [base64.b64encode(cells.tobytes()).decode() for cells in self._in_order()],
            "opaque": bits([min(f.getextrema()[3]) == 255 for f in self.tiles]),
            "anims": self.anims, "sprites": sprites, "flat": self.flat, "standing": self.standing,
        }
        if self.over:
            data["over"] = self.over
        if self.edge is not None:
            data["beyond"] = self.edge
        if two:
            data["night"] = True
        if self.dark:
            data["dark"] = True
        (OUT / f"{name}.json").write_text(json.dumps(data, separators=(",", ":")))
        size = sum((OUT / f).stat().st_size for f in files) / 1024
        print(f"{name}: {len(self.tiles)} tiles and {len(self.things)} things on {sheet.width}x{sheet.height}, {size:.0f} KB")

    @staticmethod
    def _cover(img: Image.Image) -> str:
        """Where it would hide somebody, in squares of COVER px, row by row."""
        a = np.asarray(img.getchannel("A")) > 128
        h, w = (-(-n // COVER) for n in a.shape)
        full = np.zeros((h * COVER, w * COVER), bool)
        full[:a.shape[0], :a.shape[1]] = a
        return bits(full.reshape(h, COVER, w, COVER).mean((1, 3)) >= 0.5)

    def picture(self, night: bool = False, frame: int = 0, more=()) -> Image.Image:
        """The whole map as the game would show it. `more` are further things that
        stand, the way `place` takes them: what the rules put there."""
        out = Image.new("RGBA", (self.w * TILE, self.h * TILE))
        for cells in self._in_order():
            for i, n in enumerate(cells):
                if not n:
                    continue
                a = self.anims.get(n - 1)
                t = a["tiles"][frame % len(a["tiles"])] if a else n - 1
                img = (self.nights[t] or by_night(self.tiles[t])) if night else self.tiles[t]
                out.alpha_composite(img, (i % self.w * TILE, i // self.w * TILE))
        for name, x, y, *when in [*self.flat, *sorted([*self.standing, *more], key=lambda p: p[2]), *self.over]:
            if when == ["sail"]:
                continue
            of, (dx, dy) = self.other_names.get(name, (name, (0, 0)))
            t = self.things[of]
            frames = t["frames"] if not night else t["night"] or [by_night(f) for f in t["frames"]]
            img = frames[frame % len(frames)]
            px, py = round(x) - t["foot"][0] + dx, round(y) - t["foot"][1] + dy
            sx, sy = max(0, -px), max(0, -py)
            if sx < img.width and sy < img.height and px < out.width and py < out.height:
                out.alpha_composite(img, (max(0, px), max(0, py)), (sx, sy))
        return out
