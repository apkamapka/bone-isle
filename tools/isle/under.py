"""
A floor under the town, before anybody decides what is on it: rooms are cut out of
one solid block, and the walls, their fronts, the water and what hangs on the walls
come from Old Town Sewers.

`wall` is the mass of the walls as seen from above. Under its lowest square come two
rows of its front, so what one can walk on begins three rows below it: a room needs
two rows more at its top than one would think.
"""
import numpy as np
from scipy.ndimage import label

from land import FREE, HIDES, STOPS, Land
from mapdraw import TILE
from packs import Packs, Pic
from paint import Paint
from shapes import beside, grow, tidy

LAYERS = ("floor", "cracked", "walkway", "carpet", "chasm", "shallow", "channel", "top", "front")
SW = "terrain/sw_%s.png"
#: Which filling of a wall comes next, so that none stands beside itself.
FILL = (0, 1, 0, 3, 0, 0, 3, 0, 1, 0, 2, 0, 3)
SMALL = 8 / TILE
#: Pictures of a set that are not strewn about, because one would try to pick them up:
#: blue glass, something like nuggets, golden forks.
TEMPTING = {"litter": (0, 5), "stolen_things": (0,)}


class Under:
    def __init__(self, packs: Packs, w: int, h: int, seed: int):
        self.m = Land(packs, w, h, LAYERS, dark=True)
        self.p = Paint(w, h, seed)
        self.w, self.h = w, h
        self.wall = np.ones((h, w), bool)
        none = self.m.none
        self.channel, self.walkway, self.shallow, self.chasm, self.cracked, self.carpet = (none() for _ in range(6))
        #: kind, left column, row of the wall it goes through, squares wide
        self.gates: list[tuple[str, int, int, int]] = []
        self.hung = none()
        self.rng = self.p.rng(1)

    # ---- cutting it out

    def cut(self, *rects: tuple[int, int, int, int]) -> None:
        """Rooms and passages, both ends included, the fronts of the walls among them."""
        for r in rects:
            self.wall &= ~self.p.box(*r)

    def fill(self, *rects: tuple[int, int, int, int]) -> None:
        for r in rects:
            self.wall |= self.p.box(*r)

    def lay(self, what: str, *rects: tuple[int, int, int, int]) -> None:
        a = getattr(self, what)
        for r in rects:
            a |= self.p.box(*r)

    def gate(self, kind: str, x: int, y: int, wide: int = 1) -> None:
        """An opening in a wall one square thick, its row `y`."""
        self.gates.append((kind, x, y, wide))

    def build(self) -> None:
        """Lay it all down. After this things can be put on it."""
        m, wall = self.m, self.wall
        through = m.none()
        for kind, x, y, wide in self.gates:
            if not wall[y, x:x + wide].all() or wall[y + 1:y + 4, x:x + wide].any():
                raise ValueError(f"the wall at {x},{y} is not one square thick with room below it")
            through[y, x:x + wide] = True
        front = m.none()
        for d in (1, 2):
            front[d:] |= wall[:-d]
        front &= ~wall
        self.front, self.through = front, through
        open_ = ~wall | through
        look = m.packs.sewers
        m.patch("floor", "sw", SW % "floor", open_, 4, folder=look)
        m.patch("cracked", "sw", SW % "floor_cracked", self.cracked & open_, 4, folder=look)
        # Water, paths and holes run on under the front they meet: no bank shows there.
        under = wall | front
        for kind in ("walkway", "carpet", "chasm", "shallow", "channel"):
            a = getattr(self, kind) & open_
            a &= ~self.channel if kind != "channel" else True
            if a.any():
                sheet = "shallow_water" if kind == "shallow" else kind
                m.shapes(kind, "sw", SW % sheet, a, a | (under if kind in ("channel", "chasm") else False), 8 if kind == "channel" else 6, look)
        solid_top = wall & ~through
        # The dark in the middle of a wall goes on for ever past the edge of the map.
        m.d.beyond(m.packs.sheet("sw", SW % "wall_top", folder=look).crop((4 * TILE, 4 * TILE, 5 * TILE, 5 * TILE)))
        m.shapes("top", "sw", SW % "wall_top", solid_top, wall, folder=look)
        self._fronts(solid_top)
        # ---- for the rules
        m.ground[:] = "#"
        m.ground[open_] = "="
        m.ground[self.chasm & open_] = "v"
        m.ground[self.channel & open_] = "~"
        m.solid[wall | front] = HIDES
        self.floor = ~wall & ~front & ~self.channel & ~self.chasm
        for kind, x, y, wide in self.gates:
            shut = kind.endswith("closed")
            m.put(f"sw:{kind}" if "_" in kind else f"sw:{kind}_{wide}", x + wide / 2, y + 3 + SMALL, 2 if kind == "arch" else 0, solid=None)
            if not shut:
                m.open(x, y, x + wide - 1, y + 2)
                m.ground[y:y + 3, x:x + wide][m.ground[y:y + 3, x:x + wide] == "#"] = "="
            self.hung[y + 3, max(0, x - 1):x + wide + 1] = True
            m.keep(x - 1, y, x + wide, y + 4)
        m.taken |= ~self.floor

    def _fronts(self, top: np.ndarray) -> None:
        m, wall = self.m, self.wall
        img = m.packs.sheet("sw", SW % "wall_face", folder=m.packs.sewers)
        known: dict[tuple[int, int, int], int] = {}
        at = lambda y, x: bool(wall[min(max(y, 0), self.h - 1), min(max(x, 0), self.w - 1)])
        for y in range(self.h - 1):
            for x in range(self.w):
                if not top[y, x] or at(y + 1, x):
                    continue
                left = not at(y, x - 1) and not at(y + 1, x - 1)
                right = not at(y, x + 1) and not at(y + 1, x + 1)
                wet = y + 3 < self.h and self.channel[y + 3, x]
                col = FILL[(x + 7 * y) % len(FILL)] + (4 if wet else 0) + 8 * (left + 2 * right)
                for part in range(3):
                    key = (col, part)
                    if key not in known:
                        from PIL import Image
                        q = Image.new("RGBA", (TILE, TILE))
                        q.paste(img.crop((col * 32, part * 32, col * 32 + 32, min(72, part * 32 + 32))), (0, 0))
                        known[key] = m.d.piece([q])
                    m.d.lay("front", x, y + 1 + part, known[key])

    # ---- putting things on it

    def on_wall(self, name: str, x: float, y: float, v: int = 0, wide: int = 1) -> None:
        """On the front of a wall, `y` being the row where the floor begins."""
        self.m.put(f"sw:{name}", x, y + SMALL, v, solid=None, flat=True)
        self.hung[int(y), int(x - wide / 2):int(x + wide / 2 + 0.99)] = True

    def stand(self, name: str, x: float, y: float, v: int = 0, **how) -> None:
        self.m.put(f"sw:{name}", x, y, v, **how)

    def over(self, name: str, x: float, y: float) -> None:
        self.m.put(f"sw:{name}", x, y, solid=None, over=True, flat=False)

    def bridge(self, kind: str, x0: int, y0: int, x1: int, y1: int) -> None:
        """Over the channel from one square to another: footbridge, grating or
        stone_bridge."""
        m, ns = self.m, x0 == x1
        way = "north_south" if ns else "west_east"
        cells = [(x0, y) for y in range(y0, y1 + 1)] if ns else [(x, y0) for x in range(x0, x1 + 1)]
        for i, (x, y) in enumerate(cells):
            v = 3 if len(cells) == 1 else 0 if i == 0 else 2 if i == len(cells) - 1 else 1
            if kind == "stone_bridge" and not ns:
                m.put(f"sw:{kind}_{way}_floor", x + 0.5, y + 1.25, v, solid=None, flat=True)
                m.put(f"sw:{kind}_{way}_front", x + 0.5, y + 1.25, v, solid=None, low=8)
            else:
                m.put(f"sw:{kind}_{way}", x + 0.5, y + 1, v, solid=None, flat=True)
            m.ground[y, x] = "_"
            m.solid[y, x] = FREE
            m.taken[y, x] = True
        m.keep(x0 - 1, y0 - 1, x1 + 1, y1 + 1)

    def feet(self) -> list[list[tuple[int, int]]]:
        """Where something can hang: the runs of wall with floor or water at its foot,
        as squares of the first row below it."""
        runs: list[list[tuple[int, int]]] = []
        for y in range(3, self.h):
            run: list[tuple[int, int]] = []
            for x in range(self.w + 1):
                ok = x < self.w and self.wall[y - 3, x] and not self.wall[y - 2, x] and not self.through[y - 3, x] \
                    and not self.wall[y, x] and not self.hung[y, x]
                if ok:
                    run.append((x, y))
                elif run:
                    runs.append(run)
                    run = []
        return runs

    def lights(self, every: int = 6, lamps=("torch", "oil_lamp")) -> None:
        for run in self.feet():
            n = max(1, round(len(run) / every)) if len(run) >= 3 else 0
            for i in range(n):
                x, y = run[int((i + 0.5) * len(run) / n)]
                self.on_wall(lamps[int(self.rng.integers(len(lamps)))], x + 0.5, y)

    def dress(self, kinds: dict[str, float], share: float) -> None:
        """Hang these on that share of what is left of the walls. "outlet_water" and the
        like stand in water only."""
        names = list(kinds)
        odds = np.array([kinds[k] for k in names], float)
        odds /= odds.sum()
        wide = {"banner_wall": 2, "garland_3": 3, "garland_2": 2}
        for run in self.feet():
            x = 0
            while x < len(run):
                name = names[int(self.rng.choice(len(names), p=odds))]
                n = wide.get(name, 1)
                if self.rng.random() < share and x + n <= len(run) and not self.channel[run[x][1], run[x][0]]:
                    p = self.m.packs.pic(f"sw:{name}")
                    self.on_wall(name, run[x][0] + n / 2, run[x][1], int(self.rng.integers(len(p.day))) if p.is_set else 0, n)
                    x += n
                x += 1

    def strew(self, where: np.ndarray, kinds: dict[str, float], apart, n: int) -> None:
        """Things here and there on the floor, never so that they close a way."""
        names = list(kinds)
        odds = np.array([kinds[k] for k in names], float)
        odds /= odds.sum()
        m, rng = self.m, self.p.rng(n)
        for x, y in self.p.scatter(where & self.floor & ~m.taken & (m.solid == FREE), apart, n):
            name = names[int(rng.choice(len(names), p=odds))]
            p = m.packs.pic(f"sw:{name}")
            v = int(rng.choice([i for i in range(len(p.day)) if i not in TEMPTING.get(name, ())])) if p.is_set else 0
            if p.solid and not self._leaves_room(x, y, p, v):
                continue
            m.put(f"sw:{name}", x + 0.5, y + 1, v)
            m.taken[y, x] = True

    def _leaves_room(self, x: int, y: int, p: Pic, v: int) -> bool:
        """Would the squares round it still hang together?"""
        m = self.m
        q = p.variant(v)
        left, top = (x + 0.5) * TILE - p.size[0] / 2, (y + 1) * TILE - p.size[1]
        boxes = [b for b in q.solid]
        x0 = min(int((left + b[0] + 6) // TILE) for b in boxes) - 1
        x1 = max(int((left + b[0] + b[2] - 7) // TILE) for b in boxes) + 1
        y0 = min(int((top + b[1] + 6) // TILE) for b in boxes) - 1
        y1 = max(int((top + b[1] + b[3] - 7) // TILE) for b in boxes) + 1
        if x0 < 0 or y0 < 0 or x1 >= self.w or y1 >= self.h:
            return False
        free = m.walkable()[y0:y1 + 1, x0:x1 + 1].copy()
        free[1:-1, 1:-1] = False
        return label(free)[1] <= 1

    def corners(self, share: float = 0.6) -> None:
        """Knock small blocks into the corners of the rooms, so that none is a plain
        box. Before `build`."""
        wall = self.wall
        spots = []
        for y in range(1, self.h - 1):
            for x in range(1, self.w - 1):
                if wall[y, x]:
                    continue
                for dx in (-1, 1):
                    for dy in (-1, 1):
                        if wall[y, x + dx] and wall[y + dy, x] and wall[y + dy, x + dx]:
                            spots.append((x, y, dx, dy))
        busy = self.channel | self.walkway | self.chasm | self.carpet
        for kind, gx, gy, wide in self.gates:
            busy |= self.p.box(gx - 2, gy - 5, gx + wide + 1, gy + 6)
        for x, y, dx, dy in spots:
            if self.rng.random() > share:
                continue
            w, h = int(self.rng.integers(1, 4)), int(self.rng.integers(1, 3))
            x0, x1 = sorted((x, x - dx * (w - 1)))
            y0, y1 = sorted((y, y - dy * (h - 1)))
            block = self.p.box(x0, y0, x1, y1)
            around = self.p.box(x0 - 3, y0 - 5, x1 + 3, y1 + 6) & ~wall
            # Only where there is a real corner of a big room.
            if (block & busy).any() or around.sum() < 60 or (block & wall).any():
                continue
            wall |= block
