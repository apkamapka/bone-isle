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
from stopgap import stopgap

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


def with_book(packs: Packs, file: str) -> tuple[Path, dict]:
    """The folder of the pack that has this description in it, and what it says."""
    for f in sorted(packs.root.rglob(file)):
        return f.parent, json.loads(f.read_text())
    raise SystemExit(f"no pack with a {file} in {packs.root}")


def opened(f: Path) -> Image.Image:
    return Image.open(f).convert("RGBA")


def tinted(img: Image.Image, colour: str) -> Image.Image:
    """A white picture in a colour."""
    r, g, b = (int(colour[i:i + 2], 16) / 255 for i in (1, 3, 5))
    bands = img.split()
    return Image.merge("RGBA", [bands[i].point(lambda v, k=k: round(v * k)) for i, k in enumerate((r, g, b))] + [bands[3]])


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


#: What the pack of spells calls an element, what the game does, and the words its
#: runes are named by there, one for each tier (TIER_CODE in src/systems/elements.ts).
ELEMENTS = {
    "fire": ("fire", ("Ember", "Flame", "Pyre")),
    "ice": ("ice", ("Frost", "Rime", "Glacier")),
    "earth": ("earth", ("Loam", "Stone", "Bedrock")),
    "storm": ("storm", ("Spark", "Bolt", "Tempest")),
    "wind": ("shadow", ("Gloom", "Umbra", "Eclipse")),
}
FORMS = {"shard": "Shard", "burst": "Burst", "nova": "Nova", "wave": "Wave", "knell": "Rune"}
UTILITY = {"life": "healCrystal", "grand_life": "healRune", "recall": "recallCrystal", "haste": "hasteRune", "slow": "mireRune",
           "protection": "aegisRune", "fury": "furyRune"}
AURAS = {"life": "mend", "haste": "speed", "slow": "slow", "protection": "guard", "fury": "fury", "recall": "recall"}


def items(packs: Packs) -> Pictures:
    """The runes, what creatures leave behind, the outfits on the shelf, and for the rest
    what will do until a pack has it."""
    out: Pictures = {}
    icon = lambda name, f: out.__setitem__(dashed(name), (opened(f), (32, 32)))
    root, known = with_book(packs, "spells.json")
    for theirs, (ours, words) in ELEMENTS.items():
        for tier, word in enumerate(words, 1):
            for form, last in FORMS.items():
                icon(f"item-{ours}{word}{last}", root / known["runes"]["file"].format(element=theirs, tier=tier, form=form))
    for theirs, ours in UTILITY.items():
        icon(f"item-{ours}", root / known["runes"]["utility"][theirs])
    root, known = with_book(packs, "monsters.json")
    for f in known["loot"]["files"]:
        icon(f"item-{Path(f).stem}", root / f)
    root, known = with_book(packs, "heroes.json")
    for f in sorted((root / "icons").glob("outfit_*.png")):
        icon(f.stem, f)
    for name, img in stopgap(packs).items():
        out[dashed(f"item-{name}")] = img, img.size
    return out


def fx(packs: Packs) -> Pictures:
    """Spells, auras, whatever flies, and the puff where a blow tells."""
    out: Pictures = {}
    root, known = with_book(packs, "spells.json")
    for theirs, (ours, _) in ELEMENTS.items():
        for tier in known["tiers"]:
            for part, last in (("bolt", "bolt"), ("burst", "burst"), ("field", "field"), ("knell", "rune")):
                m = known["spells"][part]
                out[f"fx-{ours}-{tier}-{last}"] = opened(root / m["file"].format(element=theirs, tier=tier)), (m["frame"], m["frame"])
    for theirs, ours in AURAS.items():
        m = known["auras"][theirs]
        out[f"fx-aura-{ours}"] = opened(root / m["file"]), (m["frame"], m["frame"])
    out["fx-hit"] = opened(root / known["hit"]["file"]), (known["hit"]["frame"],) * 2
    root, known = with_book(packs, "monsters.json")
    m = known["elite_aura"]
    out["fx-elite"] = tinted(opened(root / m["file"]), "#ffd23a"), (m["frame"], m["frame"])
    out["shot-web"] = opened(root / known["web"]["file"]), (known["web"]["frame"],) * 2
    root, known = with_book(packs, "heroes.json")
    out["shot-arrow"] = opened(root / known["projectiles"]["arrow"]["file"]), (known["projectiles"]["arrow"]["frame"],) * 2
    # What the Rat King throws, and the jaws where it lands.
    out["shot-rat"] = opened(next(packs.root.rglob("ratking_rat.png"))), (32, 32)
    out["fx-chomp"] = opened(next(packs.root.rglob("ratking_chomp.png"))), (64, 64)
    return out


def portraits(packs: Packs) -> Pictures:
    """The faces of the townsfolk, for when they talk."""
    root, known = with_book(packs, "folk.json")
    size = known["portrait"]["size"]
    return {dashed(f"portrait_{who}"): (opened(root / known["portrait"]["file"].format(person=who)), (size, size)) for who in known["folk"]}


SHEETS = {"harbour": harbour, "voyage": voyage, "ui": ui, "items": items, "fx": fx, "portraits": portraits}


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
