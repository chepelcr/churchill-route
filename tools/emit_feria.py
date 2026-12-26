#!/usr/bin/env python3
"""LA FERIA, LLEVADA AL MUNDO SIN RECONSTRUIRLO.

Corre `place_attractions` —el servicio de verdad— sobre los tiles emitidos (`preview_feria.py`), y escribe sólo lo que cambió:
las celdas nuevas del tablado, y `feria` y `attractions` del manifest. Es repetible.

    python3 tools/emit_feria.py          # sólo dice qué cambiaría
    python3 tools/emit_feria.py --emit   # lo escribe (después, `python3 tools/world_snapshot.py save`)
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from emit_streets import encode  # noqa: E402
from preview_feria import WORLD, EmittedRaster, _Ctx  # noqa: E402

from churchill.world.config import CLS_BEACH, CLS_BRIDGE, CLS_LAND, CLS_MALECON, CLS_WATER  # noqa: E402
from churchill.world.content import FERIA_DEF  # noqa: E402
from churchill.world.service import attraction  # noqa: E402
from churchill.world.service.street import StreetIndex  # noqa: E402
from churchill.world.util.geometry import point_in_poly  # noqa: E402


def swap(text, key, value):
    """El arreglo `key` del manifest, cambiado en su sitio: el resto del archivo no se toca."""
    mark = f'"{key}":'
    at = text.index(mark) + len(mark)
    at += len(text[at:]) - len(text[at:].lstrip())
    old, end = json.JSONDecoder().raw_decode(text[at:])
    return text[:at] + json.dumps(value, ensure_ascii=False, separators=(",", ":")) + text[at + end:], old


def main():
    raster = EmittedRaster()
    geo = raster.manifest["meta"]["geo"]
    old = raster.manifest["feria"][0]
    box = (old["cx"] - 2500, old["cy"] - 2500, old["cx"] + 2500, old["cy"] + 2500)
    project = lambda lat, lon: (geo["ax"] * lon + geo["bx"], geo["ay"] * lat + geo["by"])  # noqa: E731
    # lo ya entablado vuelve a ser paseo mientras se mide: el servicio sólo toma paseo, arena y agua
    rings = [[project(*ll) for ll in FERIA_DEF.get(key) or []] for key in ("outlineLL", "entranceLL")]
    flat = lambda ring: list(zip(ring[::2], ring[1::2]))  # noqa: E731
    land = [flat(r) for r in old["polys"] + (old.get("islet") or [])]
    for pts in rings + land:
        c0, r0 = raster.cell_of(min(p[0] for p in pts), min(p[1] for p in pts))
        c1, r1 = raster.cell_of(max(p[0] for p in pts), max(p[1] for p in pts))
        for r in range(r0, r1 + 1):
            for c in range(c0, c1 + 1):
                if raster.at(c, r) == CLS_BRIDGE and point_in_poly(((c + 0.5) * raster.cell, (r + 0.5) * raster.cell), pts):
                    raster._over[(c, r)] = CLS_MALECON
    ctx = _Ctx(raster)
    rides = attraction.place_attractions(
        ctx, project, raster.features("buildings", *box), StreetIndex(raster.features("roads", *box)))
    if ctx.failures:
        sys.exit("[feria] " + "; ".join(ctx.failures))
    over, changed = raster._over, {}
    front = raster.manifest["punta"]
    shore = [(CLS_MALECON, [flat(q) for b in raster.manifest["malecon"] for q in b["polys"]]),
             (CLS_LAND, [flat(g["pts"]) for g in front["greens"]]), (CLS_BEACH, [flat(g["pts"]) for g in front["sands"]])]
    # lo que era tablado o islote mar adentro y ya no lo es, vuelve a ser lo que era
    for (c, r), cls in over.items():
        at = ((c + 0.5) * raster.cell, (r + 0.5) * raster.cell)
        if cls == CLS_MALECON and not any(point_in_poly(at, pts) for pts in rings):
            # (del lado de la calle, lo que deja lo toma lo que tiene al lado: las franjas, el verde o la arena)
            over[(c, r)] = next((k for k, polys in shore if any(point_in_poly(at, q) for q in polys)), CLS_WATER)
    raster._over = {}
    for (c, r), cls in over.items():
        if raster.at(c, r) != cls:
            changed.setdefault((c // raster.tc, r // raster.tc), []).append((c, r, cls))
    path = os.path.join(WORLD, "manifest.json")
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    text, was = swap(text, "feria", ctx.feria)
    text, had = swap(text, "attractions", rides)
    before = {a["id"]: a for a in had}
    for a in rides:
        if before.get(a["id"]) != a:
            print(f"[feria] {'cambia' if a['id'] in before else 'nuevo'}: {a}")
    print(f"[feria] {sum(map(len, changed.values()))} celdas nuevas en {sorted(changed)}; "
          f"lote {was[0]['cells']} -> {ctx.feria[0]['cells']} celdas, contorno {ctx.feria[0]['polys']}")
    if "--emit" not in sys.argv:
        return
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(text)
    for (tc, tr), cells in changed.items():
        grid, raw = raster.tile(tc, tr)
        file = os.path.join(WORLD, "tiles", f"{tc}_{tr}.json")
        with open(file, encoding="utf-8") as fh:
            tile = fh.read()
        rle = json.dumps(raw["rle"])
        assert tile.count(rle) == 1, file
        for c, r, cls in cells:
            grid[(r % raster.tc) * raw.get("cols", raster.tc) + c % raster.tc] = cls
        with open(file, "w", encoding="utf-8") as fh:
            fh.write(tile.replace(rle, json.dumps(encode(grid))))
        print(f"[feria] escrito {os.path.basename(file)}")


if __name__ == "__main__":
    main()
