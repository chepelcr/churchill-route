#!/usr/bin/env python3
"""LAS BANCAS DEL FRENTE DE MAR, sin reconstruir el mundo.

En la explanada del Faro no queda ninguna suelta: ahí sólo van las de cemento de las mantarrayas (`materials.json → punta.fan`). De ahí al
Muelle de Cruceros las de madera se alinean con la orilla del paseo, todas a la misma distancia, paralelas a ella y mirando al mar, y se
corren de lado si caen encima de un poste, de un árbol o de un puesto.

    python3 tools/emit_benches.py          # dice qué movería
    python3 tools/emit_benches.py --emit   # lo hace (después, `python3 tools/world_snapshot.py save`)

Las medidas son `content/world/punta.json → benches`. Es repetible. Va después de `emit_palm_isles.py` y de `emit_feria.py`.
"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from churchill.world.config import WORLD2D_DIR  # noqa: E402
from churchill.world.util.geometry import point_in_poly  # noqa: E402
from tools.emit_explanada import DOC  # noqa: E402
from tools.emit_feria import swap  # noqa: E402


def out_of(q, d, ring, far):
    """Dónde sale del contorno quien camina desde `q` hacia `d`, a lo sumo a `far`; o nada."""
    best = None
    for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):
        ex, ey = bx - ax, by - ay
        k = d[0] * ey - d[1] * ex
        if not k:
            continue
        t = ((ax - q[0]) * ey - (ay - q[1]) * ex) / k
        u = ((ax - q[0]) * d[1] - (ay - q[1]) * d[0]) / k
        if 0 <= u <= 1 and 0 < t < far and (best is None or t < best):
            best = t
    return None if best is None else (q[0] + d[0] * best, q[1] + d[1] * best)


def on_pier(q, piers):
    """¿La banca cae sobre el tablero de un muelle? Ahí estorba el paso: ninguna."""
    for p in piers:
        P = list(zip(p["pts"][::2], p["pts"][1::2]))
        for (ax, ay), (bx, by) in zip(P, P[1:]):
            dx, dy = bx - ax, by - ay
            t = min(1, max(0, ((q[0] - ax) * dx + (q[1] - ay) * dy) / ((dx * dx + dy * dy) or 1)))
            if math.hypot(q[0] - ax - dx * t, q[1] - ay - dy * t) < p["w"] / 2 + 2:
                return True
    return False


def main():
    path, folder = os.path.join(WORLD2D_DIR, "manifest.json"), os.path.join(WORLD2D_DIR, "tiles")
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    M = json.loads(text)
    with open(DOC, encoding="utf-8") as fh:
        K = json.load(fh)["benches"]
    m, busy = M["meta"]["pxPerMeter"], []
    rings = {b["id"]: [list(zip(r[::2], r[1::2])) for r in b["polys"]] for b in M["malecon"]}
    X = [p[0] for b in K["along"] for r in rings[b] for p in r]
    for name in sorted(os.listdir(folder)):
        with open(os.path.join(folder, name), encoding="utf-8") as fh:
            t = json.load(fh)
        for key, r in K["clearM"].items():
            busy += [(o["x"], o["y"], r) for o in t.get(key, []) if min(X) < o["x"] < max(X)]
    busy += [(o["x"], o["y"], K["placeM"]) for n in ("landmarks", "customers") for o in M[n]]
    # la rampa de la feria pasa por encima del paseo
    ramps = [((min(r[::2]) + max(r[::2])) / 2, (min(r[1::2]) + max(r[1::2])) / 2, (max(r[::2]) - min(r[::2])) / 2 + 3 * m, (max(r[1::2]) - min(r[1::2])) / 2 + 2 * m)
             for f in M["feria"] for r in f["ramp"]]
    signs, gone, moved = [], 0, 0
    for o in M["signs"]:
        if o["kind"] != "banca":
            signs.append(o)
            continue
        q = (o["x"], o["y"])
        if on_pier(q, M["piers"]) or any(point_in_poly(q, r) for b in K["none"] for r in rings[b]) or min(p[0] for r in rings[K["along"][0]] for p in r) > q[0]:
            gone += 1
            continue
        home = next((r for b in K["along"] for r in rings[b] if point_in_poly(q, r)), None)
        if not home:
            signs.append(o)
            continue
        d = (math.cos(o["ang"]), math.sin(o["ang"]))
        side, spot = (-d[1], d[0]), None
        for step in sorted(range(-40, 41), key=abs):
            s = (q[0] + side[0] * step * m / 2, q[1] + side[1] * step * m / 2)
            # la orilla a lo largo de la banca entera: tiene que ser derecha, no una esquina
            edge = [out_of((s[0] + side[0] * k * K["halfM"] * m, s[1] + side[1] * k * K["halfM"] * m), d, home, K["farM"] * m)
                    if point_in_poly((s[0] + side[0] * k * K["halfM"] * m, s[1] + side[1] * k * K["halfM"] * m), home) else None for k in (-1, 0, 1)]
            if None in edge:
                continue
            ex, ey = edge[2][0] - edge[0][0], edge[2][1] - edge[0][1]
            L = math.hypot(ex, ey)
            n = (ey / L, -ex / L)
            if n[0] * d[0] + n[1] * d[1] < 0:
                n = (-n[0], -n[1])
            mid = ((edge[0][0] + edge[2][0]) / 2, (edge[0][1] + edge[2][1]) / 2)
            if n[0] * d[0] + n[1] * d[1] < 0.97 or math.hypot(mid[0] - edge[1][0], mid[1] - edge[1][1]) > 0.4 * m:
                continue
            at = (mid[0] - n[0] * K["insetM"] * m, mid[1] - n[1] * K["insetM"] * m)
            if any(abs(at[0] - x) < w and abs(at[1] - y) < h for x, y, w, h in ramps):
                continue
            if all(math.hypot(at[0] - x, at[1] - y) > r * m for x, y, r in busy):
                spot = {**o, "x": round(at[0], 1), "y": round(at[1], 1), "ang": round(math.atan2(n[1], n[0]), 3)}
                break
        if not spot:
            print(f"[bancas] sin campo: ({o['x']}, {o['y']})")
            gone += 1
            continue
        moved += spot != o
        signs.append(spot)
    print(f"[bancas] {gone} se quitan, {moved} se alinean con la orilla, quedan {sum(o['kind'] == 'banca' for o in signs)}")
    if "--emit" in sys.argv:
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(swap(text, "signs", signs)[0])


if __name__ == "__main__":
    main()
