"""
Which piece of a terrain sheet goes on which square.

The sheets of all the packs have the same 47 shapes in the same places, chosen by
the neighbours of the same terrain. `same` is a grid of True and False; what lies
past its edge is whatever lies on the edge.
"""
import numpy as np

MASKS = [
    [0, 4, 92, 124, 116, 80, 0], [16, 20, 87, 223, 241, 21, 64], [29, 117, 85, 71, 221, 125, 112],
    [31, 253, 113, 28, 127, 247, 209], [23, 199, 213, 95, 255, 245, 81], [5, 84, 93, 119, 215, 193, 17],
    [0, 1, 7, 197, 69, 68, 65],
]
PLACE = {m: y * 8 + x for y, row in enumerate(MASKS) for x, m in enumerate(row)}
#: A square with the same all round: the eighth column has more pictures for it.
FULL = [PLACE[255], 7, 15, 23, 31, 39, 47, 55]
AROUND = ((1, 0, -1), (2, 1, -1), (4, 1, 0), (8, 1, 1), (16, 0, 1), (32, -1, 1), (64, -1, 0), (128, -1, -1))
CORNERS = ((2, 1, 4), (8, 4, 16), (32, 16, 64), (128, 64, 1))


def dice(x: int, y: int) -> int:
    """The same number from 0 to 7 for the same square, every time."""
    return ((x * 73856093) & 0xFFFFFFFF ^ (y * 19349663) & 0xFFFFFFFF) >> 5 & 7


def beside(same: np.ndarray, dx: int, dy: int) -> np.ndarray:
    """Is it the same terrain one step over there?"""
    h, w = same.shape
    ys = np.clip(np.arange(h) + dy, 0, h - 1)
    xs = np.clip(np.arange(w) + dx, 0, w - 1)
    return same[np.ix_(ys, xs)]


def shapes47(same: np.ndarray) -> np.ndarray:
    """For every square its place on a sheet of 8 by 7 pieces."""
    m = np.zeros(same.shape, int)
    for bit, dx, dy in AROUND:
        m |= np.where(beside(same, dx, dy), bit, 0)
    for corner, a, b in CORNERS:
        m &= np.where((m & a > 0) & (m & b > 0), 255, 255 - corner)
    out = np.vectorize(PLACE.__getitem__, otypes=[int])(m)
    for y, x in zip(*np.nonzero(m == 255)):
        out[y, x] = FULL[dice(int(x), int(y))]
    return out


def shapes16(same: np.ndarray) -> np.ndarray:
    """North 1, east 2, south 4, west 8."""
    return sum(np.where(beside(same, dx, dy), bit, 0) for bit, dx, dy in ((1, 0, -1), (2, 1, 0), (4, 0, 1), (8, -1, 0)))


def grow(a: np.ndarray, r: float) -> np.ndarray:
    """Everything within r squares of it."""
    from scipy.ndimage import distance_transform_edt
    return distance_transform_edt(~a) <= r


def tidy(a: np.ndarray, rounds: int = 2) -> np.ndarray:
    """No holes and no spikes one square wide: the pieces can draw those, but they
    look like mistakes."""
    a = a.copy()
    for _ in range(rounds):
        n, e, s, w = (beside(a, *d) for d in ((0, -1), (1, 0), (0, 1), (-1, 0)))
        a |= (n & s) | (e & w)
        n, e, s, w = (beside(a, *d) for d in ((0, -1), (1, 0), (0, 1), (-1, 0)))
        a &= (n | s) & (e | w)
    return a


def big(a: np.ndarray, least: int = 7) -> np.ndarray:
    """Without its specks: only patches of at least so many squares."""
    from scipy.ndimage import label
    n, _ = label(a)
    size = np.bincount(n.ravel())
    size[0] = 0
    return size[n] >= least
