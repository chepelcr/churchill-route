#!/usr/bin/env python3
"""LAS PALMAS DEL FRENTE DE MAR, ARRIBA DE LAS PIEDRAS — sin reconstruir el mundo.

En la explanada del Faro las palmas quedaban paradas en la arena, al pie del talud. Suben al piso, detrás de las bancas, cada una en su
islita de zacate con bordillo. En el tramo de las franjas los árboles se quitan del piso y se siembran en la zona verde. Y las del
separador del Paseo quedan sobre el eje de su isla, repartidas parejo de punta a punta.

    python3 tools/emit_palm_isles.py          # dice qué movería
    python3 tools/emit_palm_isles.py --emit   # lo hace (después, `python3 tools/world_snapshot.py save`)
    python3 tools/emit_palm_isles.py --only 25890 26730 --emit   # sólo los árboles de las franjas que eran de ese tramo (x, en px de mundo)

Las medidas son `content/world/punta.json → palmIsles`. Se puede repetir: el mundo guarda en `punta.palmIsles` de dónde salió cada una y
primero las devuelve. Va después de `emit_malecon_end.py` (`package.json`).
"""
import json
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from churchill.world.config import GRID_CELL as CELL, WORLD2D_DIR  # noqa: E402
from churchill.world.enums import Surface  # noqa: E402
from tools.emit_explanada import DOC, inside  # noqa: E402
from tools.emit_streets import decode  # noqa: E402

INKS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "src", "assets", "materials.json")


class Ground:
    """Lo que hay en el piso, por mosaico."""

    def __init__(self, tiles):
        self.t = [(t, np.frombuffer(bytes(decode(t["rle"])), np.uint8).reshape(t["rows"], t["cols"])) for t in tiles.values()]

    def at(self, x, y):
        for t, g in self.t:
            i, j = int((x - t["x"]) // CELL), int((y - t["y"]) // CELL)
            if 0 <= i < t["cols"] and 0 <= j < t["rows"]:
                return g[j, i]
        return None

    def all(self, pts, kinds):
        return all(self.at(*p) in kinds for p in pts)


def walk_line(pts, step):
    """La línea en puntos cada `step`, cada uno con su rumbo."""
    P = np.array(pts, float).reshape(-1, 2)
    P = P[np.concatenate([[True], np.linalg.norm(np.diff(P, axis=0), axis=1) > 0])]
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    u = np.arange(0, s[-1], step)
    Q = np.stack([np.interp(u, s, P[:, 0]), np.interp(u, s, P[:, 1])], 1)
    w = max(1, int(24 / step))
    d = Q[np.minimum(np.arange(len(Q)) + w, len(Q) - 1)] - Q[np.maximum(np.arange(len(Q)) - w, 0)]
    return Q, d / np.maximum(np.linalg.norm(d, axis=1), 1e-6)[:, None]


def main():
    path, folder = os.path.join(WORLD2D_DIR, "manifest.json"), os.path.join(WORLD2D_DIR, "tiles")
    with open(path, encoding="utf-8") as fh:
        M = json.load(fh)
    with open(DOC, encoding="utf-8") as fh:
        K = json.load(fh)["palmIsles"]
    with open(INKS, encoding="utf-8") as fh:
        FARO = json.load(fh)["punta"]["faro"]
    P, m = M["punta"], M["meta"]["pxPerMeter"]
    x0, x1, y0, y1 = *K["x"], *K["y"]
    T = {}
    for name in sorted(os.listdir(folder)):
        with open(os.path.join(folder, name), encoding="utf-8") as fh:
            t = json.load(fh)
        if t["x"] < x1 and t["x"] + t["cols"] * CELL > x0 and t["y"] < y1 and t["y"] + t["rows"] * CELL > y0:
            T[name] = t
    # `only`: lo demás se queda donde está
    only = [float(v) for v in sys.argv[sys.argv.index("--only") + 1:][:2]] if "--only" in sys.argv else None
    strips = {json.dumps(q["pts"]): walk_line(q["pts"], 1)[0] for t in T.values() for q in t.get("medians", [])}
    on_strip = lambda p: any(np.min(np.linalg.norm(q - p, axis=1)) < 14 for q in strips.values())  # noqa: E731
    old = P.pop("palmIsles", None)
    mine = lambda p: not only or only[0] < p[0] < only[1] and not K["explanada"][0] < p[0] < K["explanada"][1] and not on_strip(p)  # noqa: E731
    stay = [o for o in (old or {}).get("moved", []) if not mine(o["from"])]
    back = {tuple(o["to"]): o["from"] for o in (old or {}).get("moved", []) if mine(o["from"])}
    for t in T.values():
        for key in ("palms", "trees"):
            for o in t.get(key, []):
                if (o["x"], o["y"]) in back:
                    o["x"], o["y"] = back[(o["x"], o["y"])]
                    o.pop("own", None)
    for name, o in (old or {}).get("dropped", []) if not only else ():
        T[name]["palms"].append(o)
    G = Ground(T)
    line = next(r for r in P["riprap"] if r["id"] == "escollera")["pts"]
    L, D = walk_line(line, 4)
    near = lambda q: int(np.argmin(((L - q) ** 2).sum(1)))  # noqa: E731
    faro = next(o for o in M["landmarks"] if o["id"] == "faro")
    floor, green = (Surface.MALECON, Surface.ACERA), (Surface.LAND,)
    # (x, y, a cuántos metros no se arrima nada)
    busy = [(faro["x"], faro["y"], K["faroM"])] + [(o["x"], o["y"], K["clearM"]) for o in M["signs"]]
    busy += [(f["x"], f["y"], f["r"] / m) for f in P["fans"]]
    # las olas del piso son angostas: tres círculos a lo largo, sus dos faroles, y el trampolín entero
    for i, w in enumerate(P["waves"]):
        c, q, jump = math.cos(w["ang"]), math.sin(w["ang"]), i == FARO["play"]["trampoline"]["wave"]
        posts = [(u, v, K["clearM"]) for u, v in FARO["lights"]["jumpM" if jump else "waveM"]]
        for u, v, r in posts + ([(0, 0, FARO["play"]["trampoline"]["rM"] + 2.4)] if jump else [(k * w["len"] / 3 / m, 0, w["len"] * 0.17 / m) for k in (-1, 0, 1)]):
            busy.append((w["x"] + (u * c - v * q) * m, w["y"] + (u * q + v * c) * m, r))
    busy += [(o["x"], o["y"], K["clearM"]) for t in T.values() for o in t.get("lamps", [])]
    busy += [(o["x"], o["y"], K["clearM"] + 3) for n in ("landmarks", "customers", "attractions") for o in M[n] if o is not faro]
    trees = [(o["x"], o["y"]) for t in T.values() for o in t.get("trees", [])]
    free = lambda q, r, extra=(): all(math.hypot(q[0] - x, q[1] - y) > (c + r) * m for x, y, c in [*busy, *extra])  # noqa: E731
    moved, isles, lost = [], [], []
    go = lambda o, to: (moved.append({"from": [o["x"], o["y"]], "to": [round(float(v), 1) for v in to]}), o.update(x=round(float(to[0]), 1), y=round(float(to[1]), 1)))  # noqa: E731
    lens, wide = K["lenM"] / 2 * m, K["wideM"] / 2 * m
    beach = [o for t in T.values() for o in t.get("palms", []) if K["explanada"][0] < o["x"] < K["explanada"][1] and G.at(o["x"], o["y"]) in (Surface.BEACH, Surface.WATER, *floor)
             and np.linalg.norm(L[near((o["x"], o["y"]))] - (o["x"], o["y"])) < K["reachM"] * m and not only]
    for o in sorted(beach, key=lambda o: o["x"]):
        k0, done = near((o["x"], o["y"])), False
        for step in sorted(range(-40, 41), key=abs):
            k = k0 + step
            if done or not 0 <= k < len(L):
                continue
            d = D[k]
            for n in ((d[1], -d[0]), (-d[1], d[0])):
                n = np.array(n)
                c = L[k] + n * K["insetM"] * m
                rim = [c + d * a * (lens + m) + n * b * (wide + m) for a in (-1, -0.5, 0, 0.5, 1) for b in (-1, 0, 1)]
                # del lado del piso, sin tapar la salida a un malecón: la orilla de mar tiene que ser la de esta línea
                # ni en la boca de un malecón: ahí la línea de las piedras pasa por los dos lados
                hug = np.nonzero(np.linalg.norm(L - c, axis=1) < K["mouthM"] * m)[0]
                if len(hug) and (hug[-1] - hug[0]) * 4 > 3 * K["mouthM"] * m:
                    continue
                if not G.all(rim, floor) or np.min(np.linalg.norm(L - c, axis=1)) < K["insetM"] * m * 0.93:
                    continue
                if free(c, K["lenM"] / 2) and all(math.hypot(c[0] - q["x"], c[1] - q["y"]) > K["gapM"] * m for q in isles) and all(math.hypot(c[0] - x, c[1] - y) > 4 * m for x, y in trees):
                    isles.append({"x": round(float(c[0]), 1), "y": round(float(c[1]), 1), "ang": round(math.atan2(d[1], d[0]), 3)})
                    go(o, c)
                    o["own"] = 1   # la acera despejada (`flora.json → roadside`) no se la lleva
                    done = True
                    break
        if not done:
            lost.append((o["x"], o["y"]))
    # los árboles que ya estaban en el piso, cada uno en la suya
    for x, y in trees:
        if K["explanada"][0] < x < K["explanada"][1] and not only:
            k = near((x, y))
            d, n = D[k], np.array([-D[k][1], D[k][0]])
            rim = [np.array([x, y]) + d * a * lens + n * b * wide for a in (-1, 0, 1) for b in (-1, 0, 1)]
            if G.all(rim, (Surface.MALECON,)) and np.linalg.norm(L[k] - (x, y)) < K["floorM"] * m:
                isles.append({"x": x, "y": y, "ang": round(math.atan2(d[1], d[0]), 3)})
    # LAS FRANJAS: lo que esté sembrado en el piso, a la zona verde
    a, b = P["thin"]["stripes"]
    # a los lados de la entrada de la feria no se siembra: su copa taparía el rótulo
    gates = [(min(r[::2]) - K["rampM"] * m, max(r[::2]) + K["rampM"] * m) for f in M.get("feria", []) for r in f.get("ramp", [])]
    lawn = [np.array(g["pts"], float).reshape(-1, 2) for g in P["greens"]]
    wall = np.concatenate([walk_line(r["pts"], 4)[0] for r in P["riprap"] if r["id"] in K["walls"]])
    stands = [(o["x"], o["y"], K["treeGapM"]) for t in T.values() for o in t.get("palms", []) if a - 200 < o["x"] < b + 200]
    planted = 0
    for t in T.values():
        for key in ("trees", "palms"):
            for o in t.get(key, []):
                if not (a - 40 < o["x"] < b + 40 and G.at(o["x"], o["y"]) in (*floor, Surface.ROAD)) or on_strip((o["x"], o["y"])) or (only and not mine((o["x"], o["y"]))):
                    continue
                gap = np.linalg.norm(wall - (o["x"], o["y"]), axis=1)
                w = wall[int(np.argmin(gap))]
                # del lado del mar: con calzada de por medio es de la acera de enfrente
                road = sum(G.at(*(w + (np.array([o["x"], o["y"]]) - w) * k)) in (Surface.ROAD, Surface.PASEO) for k in np.linspace(0, 1, 30))
                if gap.min() > K["stripesM"] * m or road > 11:
                    continue
                spots = [(abs(x - o["x"]) + (0 if inset == K["greenM"][0] else 12), x, inset) for x in range(int(max(a, o["x"] - 900)), int(min(b, o["x"] + 900)), 12) for inset in K["greenM"]]
                for _, x, inset in sorted(s for s in spots if not any(u < s[1] < v for u, v in gates)):
                    w = wall[int(np.argmin(np.abs(wall[:, 0] - x)))]
                    q = np.array([x, w[1] + inset * m])
                    ring = [q + np.array(r) * 2 * m for r in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1))]
                    if any(inside([tuple(v) for v in g.tolist()], np.array([q]))[0] for g in lawn) and G.all(ring, green) and free(q, 0, stands):
                        go(o, q)
                        stands.append((q[0], q[1], K["treeGapM"]))
                        planted += 1
                        break
                else:
                    lost.append((o["x"], o["y"]))
    # EL SEPARADOR: cada fila, al eje de su isla
    lined = 0
    for q in strips.values() if not only else ():
        row = [(int(np.argmin(d)), o) for t in T.values() for key in ("palms", "trees") for o in t.get(key, []) for d in [np.linalg.norm(q - (o["x"], o["y"]), axis=1)] if d.min() < 8]
        if not row:
            continue
        ks = [k for k, _ in row]
        push = (len(q) - 1 - max(ks) - min(ks)) // 2
        for k, o in row:
            go(o, q[max(0, min(len(q) - 1, k + push))])
            lined += 1
    P["palmIsles"] = {**old, "moved": stay + moved} if only else {"lenM": K["lenM"], "wideM": K["wideM"], "isles": isles, "moved": moved,
                      "dropped": [[name, dict(o)] for name, t in T.items() for o in t.get("palms", []) if (o["x"], o["y"]) in lost]}
    print(f"[palmas] {len(isles)} islitas en la explanada (de {len(beach)} palmas), {planted} árboles a la zona verde, {lined} al centro del separador" + (f"; SIN LUGAR: {lost}" if lost else ""))
    if "--emit" not in sys.argv:
        return
    # quien no cupo en la explanada no se queda en las piedras
    for name, t in T.items():
        t["palms"] = [o for o in t.get("palms", []) if (o["x"], o["y"]) not in lost]
        with open(os.path.join(folder, name), "w", encoding="utf-8") as fh:
            json.dump(t, fh, ensure_ascii=False, separators=(",", ":"))
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(M, fh, ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    main()
