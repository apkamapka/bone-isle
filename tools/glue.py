"""
Glue a folder of small pictures into one sheet for the game.

    python3 tools/glue.py <folder> <sheet> [--prefix item] [--frame 64 | --frame 64x96]

Icons, effects, parts of windows: everything that is not a character or a map.
The sheet goes to public/sheets/<sheet>.png and its index to
src/content/sheets/<sheet>.json; one line in src/content/sheets.ts puts it in the
game. A file's name is the picture's name (see README), so fire_sword_2.png with
--prefix item is item-fire-sword-2.

--frame says how big one frame of an animation is: frames stand side by side,
one row for each direction. Without it every file is one still picture. To mix
sizes, glue each folder into its own sheet, or write down what is wanted in
sheets.py, which glues all the sheets the game has.
"""
import argparse
import json
from pathlib import Path

from PIL import Image

from names import dashed

ROOT = Path(__file__).resolve().parent.parent
WIDTH = 1024
#: Some phones cannot take a taller picture than this.
HEIGHT = 4096


def lay_out(sheet_name: str, pictures: dict[str, tuple[Image.Image, tuple[int, int]]]) -> None:
    """Write a sheet and its index. Every picture comes with the size of one frame."""
    # Shelves, tallest first; wide enough for a sheet not much taller than broad.
    widest = max(i.width for i, _ in pictures.values())
    width = max(WIDTH, widest)
    while sum(i.width * i.height for i, _ in pictures.values()) > 2 * width * width:
        width += widest
    pieces: dict[str, dict[str, int]] = {}
    x = y = shelf = 0
    for name, (img, (w, h)) in sorted(pictures.items(), key=lambda p: (-p[1][0].height, p[0])):
        if img.width % w or img.height % h:
            raise SystemExit(f"{name} is {img.width}x{img.height}, which is no whole number of {w}x{h} frames")
        if x + img.width > width:
            x, y, shelf = 0, y + shelf, 0
        pieces[name] = {"x": x, "y": y, "w": w, "h": h}
        if img.width > w:
            pieces[name]["frames"] = img.width // w
        if img.height > h:
            pieces[name]["rows"] = img.height // h
        x += img.width
        shelf = max(shelf, img.height)
    if y + shelf > HEIGHT:
        raise SystemExit(f"{sheet_name} would be {y + shelf} px tall, too much for one sheet")
    used = max(p["x"] + p["w"] * p.get("frames", 1) for p in pieces.values())
    sheet = Image.new("RGBA", (used, y + shelf))
    for name, p in pieces.items():
        sheet.paste(pictures[name][0], (p["x"], p["y"]))

    name = dashed(sheet_name)
    png = ROOT / "public" / "sheets" / f"{name}.png"
    index = ROOT / "src" / "content" / "sheets" / f"{name}.json"
    for p in (png, index):
        p.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(png, optimize=True)
    lines = ",\n".join(f"    {json.dumps(n)}: {json.dumps(pieces[n])}" for n in sorted(pieces))
    index.write_text(f'{{\n  "file": "{name}",\n  "pieces": {{\n{lines}\n  }}\n}}\n')
    print(f"{len(pieces)} pictures on {png.relative_to(ROOT)}, {sheet.width}x{sheet.height}, index in {index.relative_to(ROOT)}")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("folder", type=Path)
    ap.add_argument("sheet")
    ap.add_argument("--prefix", default="")
    ap.add_argument("--frame", default="")
    a = ap.parse_args()
    frame = tuple(int(v) for v in (a.frame.split("x") * 2)[:2]) if a.frame else None

    pictures: dict[str, tuple[Image.Image, tuple[int, int]]] = {}
    for f in sorted(a.folder.rglob("*.png")):
        name = dashed(f.stem)
        if a.prefix and not name.startswith(f"{a.prefix}-"):
            name = f"{a.prefix}-{name}"
        if name in pictures:
            raise SystemExit(f"two files are called {name}")
        img = Image.open(f).convert("RGBA")
        pictures[name] = (img, frame or img.size)
    if not pictures:
        raise SystemExit(f"no pictures in {a.folder}")
    lay_out(a.sheet, pictures)


if __name__ == "__main__":
    main()
