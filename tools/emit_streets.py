#!/usr/bin/env python3
"""LAS CALLES DE BARRO Y DE LASTRE, LIBRES DE BORDILLO A BORDILLO — sin reconstruir el mundo.

Lo que se estampa DESPUÉS del build (La Punta, el Paseo, su malecon) puede caer sobre una calle sin asfaltar: se dibuja
entera —la calle se pinta encima— pero el ráster dice malecon, que es pared, y el carro se traba con algo que no se ve.
Pasó a la entrada de El Cocal. Esto mide cada calle emitida contra el ráster y devuelve a la calle las celdas de su
calzada que quedaron en malecon, arena o solar.

    python3 tools/emit_streets.py          # sólo mide: qué calles están tapadas
    python3 tools/emit_streets.py --emit   # las repara (despues, `python3 tools/world_snapshot.py save`)
"""
import base64
import glob
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from churchill.world.config import (CLS_BARRO, CLS_BEACH, CLS_GRAVEL, CLS_LAND, CLS_MALECON,  # noqa: E402
                                    WORLD2D_DIR)

#: lo que nunca debería quedar sobre una calzada
COVERS = (CLS_MALECON, CLS_BEACH, CLS_LAND)


def decode(rle):
    raw, out = base64.b64decode(rle), bytearray()
    for i in range(0, len(raw), 2):
        out += bytes([raw[i + 1]]) * raw[i]
    return out


def encode(grid):
    out, i = bytearray(), 0
    while i < len(grid):
        n = 1
        while i + n < len(grid) and n < 255 and grid[i + n] == grid[i]:
            n += 1
        out += bytes([n, grid[i]])
        i += n
    return base64.b64encode(bytes(out)).decode()


def load(world=WORLD2D_DIR):
    """([{path, tile, grid}], {puntos: calle}) del mundo emitido."""
    tiles, roads = [], {}
    for path in sorted(glob.glob(os.path.join(world, "tiles", "*.json"))):
        with open(path, encoding="utf-8") as fh:
            tile = json.load(fh)
        tiles.append({"path": path, "tile": tile, "grid": decode(tile["rle"])})
        for road in tile.get("roads", []):
            roads[tuple(road["pts"])] = road
    return tiles, roads


def covered(tiles, roads, cell):
    """Las celdas tapadas de cada calle sin asfaltar: [(calle, tile, índice, clase que le toca)]."""
    out = []
    for pts, road in roads.items():
        if not (road.get("barro") or road.get("gravel")) or road.get("bridge"):
            continue
        cls, hw = (CLS_BARRO if road.get("barro") else CLS_GRAVEL), road["w"] / 2
        for i in range(0, len(pts) - 2, 2):
            ax, ay, bx, by = pts[i:i + 4]
            dx, dy = bx - ax, by - ay
            l2 = dx * dx + dy * dy
            if not l2:
                continue
            for t in tiles:
                T = t["tile"]
                c0 = max(0, math.floor((min(ax, bx) - hw - T["x"]) / cell))
                c1 = min(T["cols"] - 1, math.floor((max(ax, bx) + hw - T["x"]) / cell))
                r0 = max(0, math.floor((min(ay, by) - hw - T["y"]) / cell))
                r1 = min(T["rows"] - 1, math.floor((max(ay, by) + hw - T["y"]) / cell))
                for r in range(r0, r1 + 1):
                    y = T["y"] + (r + 0.5) * cell
                    for c in range(c0, c1 + 1):
                        at = r * T["cols"] + c
                        if t["grid"][at] not in COVERS:
                            continue
                        x = T["x"] + (c + 0.5) * cell
                        k = max(0.0, min(1.0, ((x - ax) * dx + (y - ay) * dy) / l2))
                        if math.hypot(x - ax - dx * k, y - ay - dy * k) <= hw:
                            out.append((road, t, at, cls))
    return out


def main():
    with open(os.path.join(WORLD2D_DIR, "manifest.json"), encoding="utf-8") as fh:
        cell = json.load(fh)["meta"]["cell"]
    tiles, roads = load()
    cells = covered(tiles, roads, cell)
    by = {}
    for road, _t, _at, _cls in cells:
        key = (road.get("name") or "(sin nombre)", tuple(round(v) for v in road["pts"][:2]))
        by[key] = by.get(key, 0) + 1
    for (name, at), n in sorted(by.items(), key=lambda q: -q[1]):
        print(f"[streets] {name} desde {at}: {n} celdas tapadas")
    print(f"[streets] {len(roads)} calles medidas, {len(by)} tapadas")
    if "--emit" not in sys.argv:
        return
    touched = {}
    for _road, t, at, cls in cells:
        t["grid"][at] = cls
        touched[t["path"]] = t
    for path, t in touched.items():
        with open(path, encoding="utf-8") as fh:
            text = fh.read()
        old = json.dumps(t["tile"]["rle"])
        assert text.count(old) == 1, path
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(text.replace(old, json.dumps(encode(t["grid"]))))
        print(f"[streets] escrito {os.path.basename(path)}")


if __name__ == "__main__":
    main()
