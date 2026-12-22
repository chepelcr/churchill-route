#!/usr/bin/env python3
"""LAS CUADRAS DE ESTADIO SIN ALUMBRADO PÚBLICO, AL MUNDO SIN RECONSTRUIR.

    python3 tools/emit_streetlights.py          # cuenta lo que saldría
    python3 tools/emit_streetlights.py --emit   # lo saca de los tiles

La regla es la del build (`service/streetlights.py → off_stadium_blocks`), corrida sobre los tiles ya emitidos. Se puede
repetir: la segunda vez no encuentra nada. Después va `python3 tools/world_snapshot.py save`.
"""
import glob
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from churchill.world.config import WORLD2D_DIR  # noqa: E402
from churchill.world.service.streetlights import lit_by_towers, off_stadium_blocks  # noqa: E402


def main():
    with open(os.path.join(WORLD2D_DIR, "manifest.json"), encoding="utf-8") as f:
        world = json.load(f)
    outlines = lit_by_towers(world["stadiums"], world["landmarks"])
    gone = 0
    for path in sorted(glob.glob(os.path.join(WORLD2D_DIR, "tiles", "*.json"))):
        with open(path, encoding="utf-8") as f:
            text = f.read()
        tile = json.loads(text)
        lamps = tile.get("lamps") or []
        kept = off_stadium_blocks(lamps, outlines)
        if len(kept) == len(lamps):
            continue
        for lamp in lamps:
            if lamp not in kept:
                print(f"  {os.path.basename(path)}: {lamp['x']}, {lamp['y']}")
        gone += len(lamps) - len(kept)
        if "--emit" in sys.argv:
            # el tile se reescribe con el formato que ya tenía
            old = json.dumps(lamps, ensure_ascii=False, separators=(",", ":"))
            assert text.count(old) == 1, path
            with open(path, "w", encoding="utf-8") as f:
                f.write(text.replace(old, json.dumps(kept, ensure_ascii=False, separators=(",", ":"))))
    print(f"[luz] {len(outlines)} cuadra(s) con torres de luz, {gone} poste(s)")


if __name__ == "__main__":
    main()
