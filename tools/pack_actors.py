"""
Glue a pack's characters into sheets for the game.

    python3 tools/pack_actors.py <folder with the pack's files> [name ...]

Every character comes as one file per animation: rat_idle.png, rat_walk.png,
rat_attack.png, rat_shoot.png or rat_cast.png, rat_super.png, rat_death.png. A
file is a strip of frames, with a row for each direction: up, right, down, left.
Death has one row.

Each one ends up as public/actors/<name>.png, everything under one another, and
the line it needs in src/content/looks.ts is printed.
"""
import re
import sys
from pathlib import Path

from PIL import Image

from names import camel, dashed

OUT = Path(__file__).resolve().parent.parent / "public" / "actors"
# The order and the usual number of frames: SHEET_ORDER and ANIMS in src/systems/anims.ts.
FRAMES = {"idle": 6, "walk": 6, "attack": 5, "shoot": 6, "cast": 6, "super": 8, "death": 7}
CALLED = {
    "idle": "idle", "walk": "walk", "attack": "attack", "melee": "attack", "sword": "attack",
    "shoot": "shoot", "shot": "shoot", "bow": "shoot", "cast": "cast", "throw": "cast", "spell": "cast",
    "super": "super", "special": "super", "death": "death", "die": "death",
}


def find(folder: Path) -> dict[str, dict[str, Path]]:
    found: dict[str, dict[str, Path]] = {}
    for f in sorted(folder.rglob("*.png")):
        m = re.fullmatch(r"(.+?)[ _-]([a-zA-Z]+)", f.stem)
        anim = CALLED.get(m[2].lower()) if m else None
        if anim:
            found.setdefault(dashed(m[1]), {})[anim] = f
    return found


def glue(name: str, files: dict[str, Path]) -> bool:
    if "idle" not in files:
        print(f"{name}: skipped, it has no idle")
        return False
    strips = {a: Image.open(files[a]).convert("RGBA") for a in FRAMES if a in files}
    size = strips["idle"].height // 4
    odd: dict[str, int] = {}
    for anim, img in strips.items():
        rows = 1 if anim == "death" else 4
        if img.height != rows * size or img.width % size:
            print(f"{name}: skipped, {files[anim].name} is {img.width}x{img.height}, not {rows} rows of {size}x{size} frames")
            return False
        if img.width // size != FRAMES[anim]:
            odd[anim] = img.width // size

    sheet = Image.new("RGBA", (max(i.width for i in strips.values()), sum(i.height for i in strips.values())))
    y = 0
    for img in strips.values():
        sheet.paste(img, (0, y))
        y += img.height
    OUT.mkdir(parents=True, exist_ok=True)
    sheet.save(OUT / f"{name}.png", optimize=True)

    # How tall the figure is, standing and facing the player.
    down = strips["idle"].crop((0, 2 * size, size, 3 * size)).getbbox()
    parts = [f'file: "{name}"']
    if size != 64:
        parts.append(f"frame: {size}")
    parts.append(f"tall: {size - down[1] if down else size}")
    parts.append(f"anims: [{', '.join(chr(34) + a + chr(34) for a in strips)}]")
    if odd:
        parts.append("frames: { " + ", ".join(f"{a}: {n}" for a, n in odd.items()) + " }")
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
