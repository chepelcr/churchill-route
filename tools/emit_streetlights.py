#!/usr/bin/env python3
"""EL ALUMBRADO PÚBLICO, AL MUNDO SIN RECONSTRUIR.

    python3 tools/emit_streetlights.py          # cuenta lo que saldría
    python3 tools/emit_streetlights.py --emit   # lo saca de los tiles

Las reglas son las del build (`service/streetlights.py`), corridas sobre los tiles ya emitidos: los postes de las cuadras
con torres de luz salen (`off_stadium_blocks`), los de esquina se corren del caño a la acera (`settled`) y los
puestos a mano (`blocks.json → lamps`) van donde dice su registro. Se puede repetir: la segunda vez no encuentra nada. Después va `python3 tools/world_snapshot.py save`.
"""
import glob
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from churchill.world.config import WORLD2D_DIR  # noqa: E402
from churchill.world.content import CONTENT_DIR  # noqa: E402
from churchill.world.service.streetlights import lit_by_towers, near_roads, off_stadium_blocks, settled  # noqa: E402


def main():
    with open(os.path.join(WORLD2D_DIR, "manifest.json"), encoding="utf-8") as f:
        world = json.load(f)
    outlines = lit_by_towers(world["stadiums"], world["landmarks"])
    geo = world["meta"]["geo"]
    with open(os.path.join(CONTENT_DIR, "blocks.json"), encoding="utf-8") as f:
        authored = {lamp["id"]: lamp["ll"] for b in json.load(f)["blocks"] for lamp in b.get("lamps", [])}
    paths = sorted(glob.glob(os.path.join(WORLD2D_DIR, "tiles", "*.json")))
    roads = {}
    for path in paths:
        with open(path, encoding="utf-8") as f:
            for r in json.load(f).get("roads") or []:
                roads[(tuple(r["pts"]), r["w"])] = r
    near = near_roads(roads.values())
    gone = moved = 0
    for path in paths:
        with open(path, encoding="utf-8") as f:
            text = f.read()
        tile = json.loads(text)
        lamps = tile.get("lamps") or []
        if not lamps:
            continue
        street = [lamp for lamp in lamps if lamp.get("id") not in authored and lamp["type"] == "warm"]
        ok = {id(lamp) for lamp in off_stadium_blocks(street, outlines)}
        kept = []
        for lamp in lamps:
            if lamp.get("id") in authored:
                lat, lon = authored[lamp["id"]]
                kept.append({**lamp, "x": round(geo["ax"] * lon + geo["bx"]), "y": round(geo["ay"] * lat + geo["by"])})
            elif lamp["type"] != "warm":
                kept.append(lamp)
            elif id(lamp) in ok:
                kept += filter(None, [settled(lamp, near)])
        if kept == lamps:
            continue
        gone += len(lamps) - len(kept)
        moved += sum(lamp not in lamps for lamp in kept)
        if "--emit" in sys.argv:
            # el tile se reescribe con el formato que ya tenía
            old = json.dumps(lamps, ensure_ascii=False, separators=(",", ":"))
            assert text.count(old) == 1, path
            with open(path, "w", encoding="utf-8") as f:
                f.write(text.replace(old, json.dumps(kept, ensure_ascii=False, separators=(",", ":"))))
    print(f"[luz] {len(outlines)} cuadra(s) con torres de luz, {gone} poste(s) fuera, {moved} corrido(s)")


if __name__ == "__main__":
    main()
