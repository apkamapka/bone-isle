"""Shapes on the grid: coasts, forests, rivers and roads that do not look ruled."""
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter


class Paint:
    def __init__(self, w: int, h: int, seed: int):
        self.w, self.h, self.seed = w, h, seed
        self.yy, self.xx = np.mgrid[0:h, 0:w].astype(float)

    def rng(self, n: int) -> np.random.Generator:
        return np.random.default_rng([self.seed, n])

    def noise(self, size: float, n: int) -> np.ndarray:
        """Soft hills between about -1 and 1, `size` squares across."""
        a = gaussian_filter(self.rng(n).standard_normal((self.h + 80, self.w + 80)), size)[40:-40, 40:-40]
        return a / (2.2 * a.std())

    def blob(self, x: float, y: float, rx: float, ry: float, n: int, rough: float = 0.25, size: float = 3.0, power: float = 2.0) -> np.ndarray:
        """An ellipse with a wavering edge."""
        d = (np.abs((self.xx - x) / rx) ** power + np.abs((self.yy - y) / ry) ** power) ** (1 / power)
        return d + rough * self.noise(size, n) < 1

    def poly(self, points, n: int | None = None, rough: float = 1.5, size: float = 3.0) -> np.ndarray:
        """A polygon by its corners; with `n` its sides waver by `rough` squares."""
        k = 4
        img = Image.new("1", (self.w * k, self.h * k))
        ImageDraw.Draw(img).polygon([((x + 0.5) * k, (y + 0.5) * k) for x, y in points], fill=1)
        big = np.asarray(img)
        if n is None:
            return big[k // 2::k, k // 2::k].copy()
        dx, dy = rough * self.noise(size, n), rough * self.noise(size, n + 1)
        ys = np.clip(((self.yy + dy + 0.5) * k).astype(int), 0, self.h * k - 1)
        xs = np.clip(((self.xx + dx + 0.5) * k).astype(int), 0, self.w * k - 1)
        return big[ys, xs]

    def none(self) -> np.ndarray:
        return np.zeros((self.h, self.w), bool)

    def box(self, x0: int, y0: int, x1: int, y1: int) -> np.ndarray:
        a = np.zeros((self.h, self.w), bool)
        a[max(0, y0):y1 + 1, max(0, x0):x1 + 1] = True
        return a

    @staticmethod
    def curve(points, step: float = 0.25) -> list[tuple[float, float]]:
        """A soft line through these points."""
        p = [points[0], *points, points[-1]]
        out = []
        for i in range(1, len(p) - 2):
            a, b, c, d = (np.array(q[:2], float) for q in p[i - 1:i + 3])
            steps = max(2, int(np.hypot(*(c - b)) / step))
            for t in np.linspace(0, 1, steps, endpoint=False):
                out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3)))
        out.append(tuple(points[-1][:2]))
        return out

    def way(self, points, width: float, straight: bool = False) -> np.ndarray:
        """A road or a river: every square with its middle within half of `width`."""
        line = [tuple(p[:2]) for p in points] if straight else self.curve(points)
        if straight:
            line = [
                (ax + (bx - ax) * t, ay + (by - ay) * t)
                for (ax, ay), (bx, by) in zip(line, line[1:]) for t in np.linspace(0, 1, max(2, int(4 * np.hypot(bx - ax, by - ay))))
            ]
        out = np.zeros((self.h, self.w), bool)
        r = width / 2
        for x, y in line:
            x0, x1 = max(0, int(x - r - 1)), min(self.w, int(x + r + 2))
            y0, y1 = max(0, int(y - r - 1)), min(self.h, int(y + r + 2))
            out[y0:y1, x0:x1] |= (self.xx[y0:y1, x0:x1] - x) ** 2 + (self.yy[y0:y1, x0:x1] - y) ** 2 <= r * r
        return out

    def scatter(self, where: np.ndarray, apart: float | np.ndarray, n: int, tries: int = 12) -> list[tuple[int, int]]:
        """Squares strewn over `where`, none nearer to another than `apart`."""
        rng = self.rng(n)
        far = np.broadcast_to(np.asarray(apart, float), where.shape)
        spots = [(int(x), int(y)) for y, x in zip(*np.nonzero(where))]
        rng.shuffle(spots)
        reach = max(1, int(np.ceil(far.max())))
        near: dict[tuple[int, int], list[tuple[int, int]]] = {}
        out = []
        for x, y in spots:
            r = far[y, x]
            cx, cy = x // reach, y // reach
            if any((x - a) ** 2 + (y - b) ** 2 < r * r
                   for j in (-1, 0, 1) for i in (-1, 0, 1) for a, b in near.get((cx + i, cy + j), ())):
                continue
            near.setdefault((cx, cy), []).append((x, y))
            out.append((x, y))
        return out
