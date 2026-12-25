"""How a picture is called in the game: the same rule as dashed() in src/gfx/icons.ts."""
import re


def dashed(name: str) -> str:
    """fire_sword_2, fireSword2 and "Fire Sword 2" are all fire-sword-2."""
    name = re.sub(r"[\s_]+", "-", name.strip())
    name = re.sub(r"([a-z0-9])([A-Z])", r"\1-\2", name)
    name = re.sub(r"([a-zA-Z])(\d)", r"\1-\2", name)
    return re.sub(r"-+", "-", name).lower()


def camel(name: str) -> str:
    """fire-sword-2 -> fireSword2, the way the code spells it."""
    first, *rest = dashed(name).split("-")
    return first + "".join(p[:1].upper() + p[1:] for p in rest)
