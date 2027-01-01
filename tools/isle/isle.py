"""
The first island: town, harbour and all the land round them.

    python3 tools/isle/isle.py <folder with the unpacked packs> [--look picture.png] [--night]

Writes public/maps/town.* and src/content/maps/town.json. Where things are is in
shape_of_isle.py, the town and the harbour in town.py and port.py, who lives there
and what there is to find in rules.py.
"""
import argparse
from pathlib import Path

import numpy as np

import shape_of_isle as where
from land import HIDES, Land
from houses import Builder
from nature import LAYERS, WW, cliff, coast, fall_ways, sea
from packs import Packs
from shapes import big, grow, tidy, wavy
import farms
import port as harbour
import rules
import town as inside
import wilds

W, H = where.W, where.H


def build(packs: Packs) -> Land:
    m = Land(packs, W, H, LAYERS)
    isle, islets = where.land(), where.islets()
    ground = isle | islets
    # A strip of low ground all along the sea: where the edge of the high ground and
    # the coast share a square, foam and rocks run into one another.
    high = tidy(where.highland() & ~grow(~ground, 4))
    top = tidy(where.summit() & ~grow(~high, 2))
    river = where.rivers() & ground
    x0, y0, x1, y1 = where.WALL
    town = np.zeros((H, W), bool)
    town[y0:y1 + 1, x0:x1 + 1] = True
    quay = np.zeros((H, W), bool)
    quay[y1 + 1:where.QUAY_Y, 66:135] = True
    quay |= harbour.stone()
    ground |= quay
    built = town | quay
    river &= ~built
    joined = where.mouths()
    bog = wavy(where.bog() & ~built & ~river & ~grow(river & ~joined, 1.5) & ~grow(~ground, 3), 1, grow(joined, 1)) & ~river
    sand = where.beaches(ground, grow(high, 2) | built)
    roads = where.roads()
    path = roads["thin"] & ground & ~built & ~river & ~bog & ~grow(high & ~roads["thin"], 0)
    woods = where.forests()

    # ---- what lies there
    sea(m, ground, quay)
    m.patch("ground", "ww", WW % "ground", ground & ~built)
    m.patch("paving", "tt", "terrain/tt_setts.png", town, 4)
    m.patch("paving", "tt", "terrain/tt_setts.png", quay, 4)
    m.shapes("sand", "ww", WW % "sand", sand, sand | ~ground)
    floor = (woods["spruce"] | woods["oak"] | woods["spider"] | woods["pine"]) & ground & ~sand & ~built
    floor = big(wavy(tidy(floor & (where.P.noise(3.2, 90) < 0.85)), 2) & ground & ~sand & ~built, 20)
    m.shapes("forest", "ww", WW % "forest_floor", floor)
    # A road out of a gate comes in over the paving for a little.
    lanes = where.P.box(x0 - 3, 92, x0 + 1, 94) | where.P.box(x1 - 1, 92, x1 + 3, 94) | where.P.box(where.GATE_X - 1, y0 - 3, where.GATE_X + 1, y0 + 1)
    lanes |= where.P.box(63, 123, 67, 125) | where.P.box(133, 129, 136, 130)
    path |= lanes | (farms.yard() & ground & ~built)
    m.shapes("path", "ww", WW % "path", path)
    falls = fall_ways((H, W), where.FALLS)
    m.shapes("river", "ww", WW % "river", river, river | ~ground | falls | (bog & joined) | (town & where.P.box(where.CANAL[0], y0, where.CANAL[1], y1)))
    m.shapes("bog", "ww", WW % "bog", bog, bog | river)
    coast(m, ground, river, quay)

    outside = ground & ~built & grow(built, 1.5) & ~river
    m.patch("paving", "tt", "terrain/tt_setts.png", outside, 4)
    m.verge("grass", ("tt", "terrain/tt_grass.png"), ("ww", WW % "ground"), outside, ground & ~built)
    streets = inside.ground(m)
    docks = harbour.ground(m, ground)
    canal = streets["canal"] | docks["canal"]
    m.shapes("canal", "tt", "terrain/tt_canal.png", canal, canal | where.P.box(where.CANAL[0], y0 - 2, where.CANAL[1], y0) | ~ground)

    # ---- for the rules
    m.ground[ground] = "."
    m.ground[sand] = ","
    m.ground[path | built] = ":"
    m.ground[streets["lawns"]] = "."
    m.ground[river | bog | canal] = "~"

    cliff(m, high, 1, river, [where.STEPS[0]], [where.FALLS[1], where.FALLS[2], where.FALLS[3]])
    cliff(m, top, 2, river, [where.STEPS[1]], [where.FALLS[0]])
    b = Builder(m, 11)
    inside.town(m, b)
    harbour.port(m, b, docks)
    m.taken |= path
    farms.farms(m, ground & ~built & ~river & ~sand)
    fields = farms.grounds()
    rules.keep_free(m)
    g = {
        "ground": ground, "built": built, "river": river, "bog": bog, "sand": sand, "path": path, "floor": floor,
        "high": high, "top": top, "field": fields["field"] | fields["garden"] | fields["ploughed"],
    }
    wilds.wilds(m, b, g)
    rules.rules(m, g)
    return m


def main() -> None:
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("packs", type=Path)
    a.add_argument("--look", type=Path, help="only draw the whole map into this picture")
    a.add_argument("--night", action="store_true")
    a = a.parse_args()
    m = build(Packs(a.packs))
    if a.look:
        m.look(a.night).convert("RGB").save(a.look)
        return
    m.save("town", havens=rules.HAVENS, places=rules.PLACES)


if __name__ == "__main__":
    main()
