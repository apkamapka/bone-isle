"""
Glue a pack's characters into sheets for the game.

    python3 tools/pack_actors.py <folder with the pack's files> [name ...]

Every character comes as one file per animation: rat_idle.png, rat_walk.png,
rat_attack.png, rat_shoot.png or rat_cast.png, rat_super.png, rat_death.png. A
file is a strip of square frames, with a row for each direction: up, right, down,
left. Death has one row. The frames of one animation can be bigger than those of
another: a boss needs room to swing. What is empty all round is cut away, and a
strip too long for a phone goes on in the next line (src/gfx/sheetLayout.ts).

A creature that comes in two colours, rat_light and rat_dark, is rat and dark-rat
in the game.

Each one ends up as public/actors/<name>.png, everything under one another, and
the line it needs in src/content/looks.ts is printed.
"""
import re
import sys
from pathlib import Path

from PIL import Image

from names import camel, dashed

OUT = Path(__file__).resolve().parent.parent / "public" / "actors"
#: As in src/gfx/sheetLayout.ts: no sheet is wider, and none may be taller.
WIDEST, TALLEST = 2048, 4096
# The order and the usual number of frames: SHEET_ORDER and ANIMS in src/systems/anims.ts.
FRAMES = {"idle": 6, "walk": 6, "attack": 5, "shoot": 6, "cast": 6, "super": 8, "death": 7}
CALLED = {
    "idle": "idle", "walk": "walk", "attack": "attack", "melee": "attack", "sword": "attack", "bite": "attack",
    "shoot": "shoot", "shot": "shoot", "bow": "shoot", "throw": "shoot",
    "cast": "cast", "spell": "cast", "crystal": "cast", "decree": "cast",
    "super": "super", "special": "super", "tide": "super", "death": "death", "die": "death",
}


def find(folder: Path) -> dict[str, dict[str, Path]]:
    found: dict[str, dict[str, Path]] = {}
    for f in sorted(folder.rglob("*.png")):
        m = re.fullmatch(r"(.+?)[ _-]([a-zA-Z]+)", f.stem)
        anim = CALLED.get(m[2].lower()) if m else None
        if anim:
            found.setdefault(in_game(dashed(m[1])), {})[anim] = f
    return found


def in_game(name: str) -> str:
    """rat-light is the usual rat, rat-dark another one."""
    if name.endswith("-light"):
        return name[:-6]
    return f"dark-{name[:-5]}" if name.endswith("-dark") else name


def trimmed(img: Image.Image, size: int, rows: int) -> tuple[Image.Image, int]:
    """The same strip in the smallest frames that hold all of it, with the same middle."""
    cut = lambda f, r: img.crop((f * size, r * size, (f + 1) * size, (r + 1) * size))
    n = img.width // size
    boxes = [b for r in range(rows) for f in range(n) if (b := cut(f, r).getbbox())]
    half = max(max(size // 2 - min(b[i] for b in boxes), max(b[i + 2] for b in boxes) - size // 2) for i in (0, 1))
    if half >= size // 2:
        return img, size
    out = Image.new("RGBA", (n * 2 * half, rows * 2 * half))
    for r in range(rows):
        for f in range(n):
            out.paste(cut(f, r).crop((size // 2 - half, size // 2 - half, size // 2 + half, size // 2 + half)), (f * 2 * half, r * 2 * half))
    return out, 2 * half


def wrapped(img: Image.Image, size: int, rows: int) -> Image.Image:
    """A strip too long for one line goes on in the next, every direction by itself."""
    n = img.width // size
    per = min(n, WIDEST // size)
    lines = -(-n // per)
    if lines == 1:
        return img
    out = Image.new("RGBA", (per * size, rows * lines * size))
    for r in range(rows):
        for f in range(n):
            out.paste(img.crop((f * size, r * size, (f + 1) * size, (r + 1) * size)), (f % per * size, (r * lines + f // per) * size))
    return out


def glue(name: str, files: dict[str, Path]) -> bool:
    if "idle" not in files:
        print(f"{name}: skipped, it has no idle")
        return False
    strips = {a: Image.open(files[a]).convert("RGBA") for a in FRAMES if a in files}
    size = strips["idle"].height // 4
    # How tall the figure is, standing and facing the player: its feet are 32 px under the middle.
    down = strips["idle"].crop((0, 2 * size, size, 3 * size)).getbbox()
    odd: dict[str, int] = {}
    sizes: dict[str, int] = {}
    for anim, img in strips.items():
        rows = 1 if anim == "death" else 4
        own = img.height // rows
        if img.height % rows or img.width % own or own % 32:
            print(f"{name}: skipped, {files[anim].name} is {img.width}x{img.height}, not {rows} rows of square frames")
            return False
        if img.width // own != FRAMES[anim]:
            odd[anim] = img.width // own
        if own != size:
            img, own = trimmed(img, own, rows)
            sizes[anim] = own
        strips[anim] = wrapped(img, own, rows)

    sheet = Image.new("RGBA", (max(i.width for i in strips.values()), sum(i.height for i in strips.values())))
    y = 0
    for img in strips.values():
        sheet.paste(img, (0, y))
        y += img.height
    if y > TALLEST:
        print(f"{name}: skipped, its sheet would be {y} px tall")
        return False
    OUT.mkdir(parents=True, exist_ok=True)
    sheet.save(OUT / f"{name}.png", optimize=True)

    parts = [f'file: "{name}"']
    if size != 64:
        parts.append(f"frame: {size}")
    parts.append(f"tall: {size // 2 + 32 - down[1] if down else size}")
    parts.append(f"anims: [{', '.join(chr(34) + a + chr(34) for a in strips)}]")
    for what, those in (("frames", odd), ("sizes", sizes)):
        if those:
            parts.append(f"{what}: {{ " + ", ".join(f"{a}: {n}" for a, n in those.items()) + " }")
    print(f"  {camel(name)}: {{ {', '.join(parts)} }},")
    return True


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    found = find(Path(sys.argv[1]))
    wanted = {dashed(n) for n in sys.argv[2:]} or set(found)
    for n in sorted(wanted - set(found)):
        print(f"{n}: no such character here")
    done = [glue(n, found[n]) for n in sorted(wanted & set(found))]
    print(f"{sum(done)} of {len(done)} characters glued into {OUT}")


if __name__ == "__main__":
    main()
