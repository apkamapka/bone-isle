"""
Glue every sheet the game has out of the packs.

    python3 tools/sheets.py <folder with the unpacked packs> [sheet ...]

Which picture of a pack goes where is written down below, under the names the game
looks for (README). Without a sheet's name all of them are made anew.
"""
import argparse
import json
from pathlib import Path

from PIL import Image

from glue import lay_out
from names import dashed
from packs import Packs, Pic

Pictures = dict[str, tuple[Image.Image, tuple[int, int]]]


def strip(frames: list[Image.Image]) -> tuple[Image.Image, tuple[int, int]]:
    """Frames side by side."""
    w, h = frames[0].size
    out = Image.new("RGBA", (w * len(frames), h))
    for i, f in enumerate(frames):
        out.paste(f, (i * w, 0))
    return out, (w, h)


def both(name: str, p: Pic) -> Pictures:
    """The same thing by day and, as <name>-night, by night."""
    return {name: strip(p.day), f"{name}-night": strip(p.night)}


def deck(packs: Packs, file: str, night: bool = False) -> Image.Image:
    return packs.sheet("sh", f"deck/sh_{file}.png", night)


def book(packs: Packs, file: str, pack: str) -> tuple[Path, dict]:
    """A pack that lists its pictures in a file of its own, by the name inside it."""
    for f in sorted(packs.root.rglob(file)):
        known = json.loads(f.read_text())
        if known.get("pack") == pack:
            return f.parent, known
    raise SystemExit(f"{pack} is not in {packs.root}")


#: What the interface pack calls the empty slots.
EMPTY = {"helmet": "head", "armor": "body", "legs": "legs", "boots": "boots", "weapon": "weapon", "shield": "shield",
         "ring": "ring", "amulet": "amulet", "backpack": "pack", "arrows": "ammo"}


def ui(packs: Packs) -> Pictures:
    """Windows, buttons, slots, bars, icons, cursors and the picture behind the list of
    characters, every one under its own name."""
    root, known = book(packs, "ui.json", "Seafarer UI Pack")
    out: Pictures = {}
    for item in known["items"]:
        name = item["name"]
        if name.startswith("ui_empty_"):
            name = f"slot_{EMPTY[name[9:]]}"
        out[dashed(name)] = Image.open(root / item["file"]).convert("RGBA"), tuple(item["size"])
    return out


def harbour(packs: Packs) -> Pictures:
    """Ships at the pier, what the player builds on deck, how a better ship looks."""
    pic = lambda n: packs.pic(f"sh:{n}")
    out: Pictures = {}
    for level, size in enumerate(("small", "medium", "large"), 1):
        out |= both(f"ship-{level}", pic(f"ship_{size}_furled"))
        for part in ("sails", "hold", "hull"):
            icon = packs.sheet("sh", f"sh_icon_{part}_{level}.png", folder="icons")
            out[f"ship-{part}-{level}"] = icon, icon.size
    out |= both("ferry", pic("ferry"))
    out |= both("drift-crate", pic("drift_crate")) | both("drift-barrel", pic("drift_barrel"))
    plank = deck(packs, "gangplank_horizontal").crop((0, 0, 32, 32))
    out["gangway"] = plank, plank.size
    chest = pic("deck_chest")
    out["build-chest"] = out["build-treasure-1"] = strip(chest.day[:1])
    out["build-treasure-2"] = strip(chest.day[-1:])
    out["build-dummy"] = strip(pic("deck_training_dummy").day)
    out["build-range"] = strip(pic("deck_archery_target").day)
    return out


def voyage(packs: Packs) -> Pictures:
    """The open sea round a ship under way."""
    pic = lambda n: packs.pic(f"sh:{n}")
    out = both("sea-run", pic("sea")) | both("sea-storm", pic("storm_sea"))
    out["sky-fog"] = strip(pic("fog").day)
    out["xebeka-shadow"] = strip(pic("xebeka_shadow").day)
    return out


SHEETS = {"harbour": harbour, "voyage": voyage, "ui": ui}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("packs", type=Path)
    ap.add_argument("sheets", nargs="*", choices=[[], *SHEETS])
    a = ap.parse_args()
    packs = Packs(a.packs)
    for name in a.sheets or SHEETS:
        lay_out(name, SHEETS[name](packs))


if __name__ == "__main__":
    main()
