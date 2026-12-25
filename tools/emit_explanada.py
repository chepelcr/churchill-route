#!/usr/bin/env python3
"""LA EXPLANADA DEL FARO, A SU ANCHO — sin reconstruir el mundo.

La explanada salió más ancha que la de verdad y con una panza frente al Faro (el autor, 2026-12-25). Tiene que ser una sola
curva, pareja de lado a lado: la torre se arrima a la calle y su borde de mar corre paralelo a ella. Esto mueve TODO lo que hay de la acera para afuera —el piso, la
escollera, los malecones, la arena, el agua, las palmas, las bancas, las mantarrayas y el ráster que se pisa— con un mismo
desplazamiento continuo: nada en la acera, entero en la orilla, y suave a lo largo. Así nada se despega de nada.

    python3 tools/emit_explanada.py          # dice cuánto correría
    python3 tools/emit_explanada.py --emit   # lo hace, una sola vez (después, `python3 tools/world_snapshot.py save`)

Los anchos son `content/world/punta.json → malecon.widthM.slim`. El mundo guarda `punta.slim` con lo que ya se le aplicó.
Un `world:punta` completo vuelve a los anchos de `widthM`: después de él se corre esto otra vez (`package.json`).
"""
import json
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from churchill.world.config import WORLD2D_DIR  # noqa: E402
from churchill.world.enums import Surface  # noqa: E402
from tools.emit_streets import decode, encode  # noqa: E402

DOC = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "content", "world", "punta.json")


def ease(u):
    u = np.clip(u, 0.0, 1.0)
    return u * u * (3 - 2 * u)


class Slim:
    """El desplazamiento: de qué punto de la línea de la calle sale cada cosa y cuánto se corre."""

    def __init__(self, manifest, width):
        K, ppm = width["slim"], manifest["meta"]["pxPerMeter"]
        band = next(b for b in manifest["malecon"] if b.get("id") == "punta")["polys"][0]
        P = np.array(band, float).reshape(-1, 2)
        n = len(P) // 2
        self.c, out = P[:n], P[::-1][:n]
        v = out - self.c
        n = int(np.argmax(np.linalg.norm(v, axis=1) < 8 * ppm)) or n   # la punta de abajo se cierra a nada
        self.c, v = self.c[:n], v[:n]
        self.n = v / np.linalg.norm(v, axis=1)[:, None]
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(self.c, axis=0), axis=1))]) / ppm
        geo, (lat, lon) = manifest["meta"]["geo"], width["tipAtLL"]
        tip = np.array([geo["ax"] * lon + geo["bx"], geo["ay"] * lat + geo["by"]])
        t = s[np.argmin(np.linalg.norm(self.c - tip, axis=1))]
        cos = lambda u: (1 - np.cos(np.pi * np.clip(u, 0, 1))) / 2  # noqa: E731  (la misma curva del emisor)
        base = np.where(s <= t, width["north"] + (width["tip"] - width["north"]) * cos(s / t),
                        width["tip"] + (width["south"] - width["tip"]) * cos((s - t) / 40))
        want = width["north"] + (K["evenM"] - width["north"]) * ease(s / K["riseM"])
        # donde empalma con el Paseo, nada
        self.d = (base - want) * ease((K["untilM"] - s) / K["endM"]) * ppm
        i = int(np.argmin(np.abs(s - t)))
        self.tower = self.c[i] + self.n[i] * K["towerM"] * ppm
        self.base, self.from_, self.ppm, self.K = base * ppm, K["fromM"] * ppm, ppm, K
        self.box = [*(P.min(0) - 160 * ppm), *(P.max(0) + 160 * ppm)]

    def _at(self, Q):
        i = np.concatenate([np.argmin(((q[:, None, :] - self.c[None]) ** 2).sum(2), 1) for q in np.array_split(Q, max(1, len(Q) // 4000))])
        return i, ((Q - self.c[i]) * self.n[i]).sum(1)

    def _k(self, i, d):
        beyond = self.base[i] + self.K["seaM"] * self.ppm
        return ease((d - self.from_) / (self.base[i] - self.from_)) * (1 - ease((d - beyond) / (self.K["seaM"] * self.ppm)))

    def move(self, Q):
        """Los puntos (N, 2) a su sitio nuevo."""
        i, d = self._at(Q)
        return Q - self.n[i] * (self.d[i] * self._k(i, d))[:, None]

    def source(self, Q):
        """De dónde sale lo que ahora está en Q (el ráster se lee al revés)."""
        i, d = self._at(Q)
        e = d.copy()
        for _ in range(24):
            e = d + self.d[i] * self._k(i, e)
        return Q + self.n[i] * (e - d)[:, None]


def inside(poly, Q):
    """Cuáles de los puntos caen adentro del polígono."""
    out, a = np.zeros(len(Q), bool), poly[-1]
    for b in poly:
        if a[1] != b[1]:
            out ^= ((a[1] > Q[:, 1]) != (b[1] > Q[:, 1])) & (Q[:, 0] < (b[0] - a[0]) * (Q[:, 1] - a[1]) / (b[1] - a[1]) + a[0])
        a = b
    return out


def north_end(M, S, K):
    """LA PUNTA NORTE EN CURVA: el borde de mar baja hasta la acera a lo largo de `northEaseM` y no en un escalón. Devuelve el gajo que se
    le suma al piso, y corre con él la escollera."""
    band = next(b for b in M["malecon"] if b.get("id") == "norte_acera")
    P = np.array(band["polys"][0], float).reshape(-1, 2)
    top, L = P[-1], K["northEaseM"] * S.ppm
    # el borde de mar de la franja, de la esquina al este
    edge = P[::-1]
    j = next(i for i in range(len(edge)) if edge[i][0] > top[0] + L)
    old, span = edge[: j + 1], edge[j][0] - top[0]
    end = edge[j]
    ts = np.linspace(0, 1, 40)
    curve = np.stack([top[0] + span * ts, top[1] + (end[1] - top[1]) * ease(ts)], 1)
    band["polys"][0] = [int(round(v)) for v in np.concatenate([P[: len(P) - j - 1], curve[::-1]]).reshape(-1)]
    band["x0"], band["y0"] = min(band["polys"][0][0::2]), min(band["polys"][0][1::2])
    line = next(r for r in M["punta"]["riprap"] if r["id"] == "escollera_norte")
    R = np.array(line["pts"], float).reshape(-1, 2)
    k = next(i for i in range(len(R)) if R[i][0] > end[0])
    n = max(8, int(span / 3.2))
    ts = np.linspace(0, 1, n)[:-1]
    fresh = np.stack([top[0] + span * ts, top[1] + (end[1] - top[1]) * ease(ts)], 1)
    line["pts"] = [int(round(v)) for v in np.concatenate([fresh, R[k:]]).reshape(-1)]
    return [tuple(p) for p in np.concatenate([curve, old[::-1]])]


def main():
    path = os.path.join(WORLD2D_DIR, "manifest.json")
    with open(path, encoding="utf-8") as fh:
        M = json.load(fh)
    with open(DOC, encoding="utf-8") as fh:
        width = json.load(fh)["malecon"]["widthM"]
    S = Slim(M, width)
    print(f"[explanada] se angosta hasta {S.d.max() / S.ppm:.1f} m; ancho medio {S.base.mean() / S.ppm:.1f} -> {(S.base - S.d).mean() / S.ppm:.1f} m")
    if "--emit" not in sys.argv:
        return
    if M["punta"].get("slim"):
        raise SystemExit(f"[explanada] ya se le aplicó {M['punta']['slim']}: hace falta el mundo de antes (git) o `world:punta`")
    x0, y0, x1, y1 = S.box
    near = lambda x, y: x0 < x < x1 and y0 < y < y1  # noqa: E731
    n = 0

    def ring(p):
        nonlocal n
        Q = np.array(p, float).reshape(-1, 2)
        m = (Q[:, 0] > x0) & (Q[:, 0] < x1) & (Q[:, 1] > y0) & (Q[:, 1] < y1)
        if not m.any():
            return p
        R = Q.copy()
        R[m] = S.move(Q[m])
        whole = all(isinstance(v, int) for v in p)
        n += int((np.abs(R - Q).max(1) > 0.5).sum())
        out = R.reshape(-1)
        return [int(round(v)) for v in out] if whole else [round(float(v), 2) for v in out]

    def spot(o):
        nonlocal n
        if near(o["x"], o["y"]):
            (x, y), = S.move(np.array([[o["x"], o["y"]]], float))
            n += abs(x - o["x"]) + abs(y - o["y"]) > 1
            o["x"], o["y"] = (int(round(x)), int(round(y))) if isinstance(o["x"], int) else (round(float(x), 2), round(float(y), 2))

    def boxed(o, p):
        if "x0" in o:
            o["x0"], o["y0"], o["x1"], o["y1"] = min(p[0::2]), min(p[1::2]), max(p[0::2]), max(p[1::2])

    pt = M["punta"]
    for b in M["malecon"]:
        b["polys"] = [ring(p) for p in b["polys"]]
        boxed(b, [v for p in b["polys"] for v in p])
    for r in pt["riprap"]:
        r["pts"] = ring(r["pts"])
    for key in ("sands", "seaPatch"):
        pt[key] = [ring(s) if isinstance(s, list) else {**s, "pts": ring(s["pts"])} for s in pt[key]]
    for key in ("landPolys", "waters", "beaches"):
        M[key] = [ring(p) if isinstance(p, list) and p and not isinstance(p[0], list) else p for p in M[key]]
    for o in [*pt["fans"], *pt["waves"], *M["signs"]]:
        spot(o)
    faro = next(o for o in M["landmarks"] if o["id"] == "faro")
    faro["x"], faro["y"] = (int(round(v)) for v in S.tower)
    for name in ("landmarks", "customers", "pois", "attractions"):
        for o in M[name]:
            if o is not faro and near(o["x"], o["y"]) and np.abs(S.move(np.array([[o["x"], o["y"]]], float)) - [o["x"], o["y"]]).max() > 2:
                print(f"[explanada] {name}: {o.get('id') or o.get('name')} queda en la franja que se corre: va con ella")
                spot(o)
    grown = north_end(M, S, width["slim"])
    pt["slim"] = {k: v for k, v in width["slim"].items() if not k.startswith("_")}
    # los tiles: lo que está parado y el ráster
    cell, T = M["grid"].get("cell", 5) if isinstance(M["grid"], dict) else 5, {}
    folder = os.path.join(WORLD2D_DIR, "tiles")
    for name in os.listdir(folder):
        with open(os.path.join(folder, name), encoding="utf-8") as fh:
            head = fh.read(200)
        a = json.loads("{" + head[1:head.index('"rle"')].rstrip(", ") + "}")
        if a["x"] < x1 and a["x"] + a["cols"] * cell > x0 and a["y"] < y1 and a["y"] + a["rows"] * cell > y0:
            with open(os.path.join(folder, name), encoding="utf-8") as fh:
                t = json.load(fh)
            T[(a["x"], a["y"])] = (name, t, np.frombuffer(bytes(decode(t["rle"])), np.uint8).reshape(a["rows"], a["cols"]))
    old = {k: g.copy() for k, (_, _, g) in T.items()}
    side = next(iter(T.values()))[2].shape[1] * cell
    changed = 0
    for (tx, ty), (name, t, g) in sorted(T.items()):
        for key in ("trees", "palms", "lamps"):
            for o in t.get(key, []):
                spot(o)
        ys, xs = np.mgrid[0:g.shape[0], 0:g.shape[1]]
        Q = np.stack([tx + (xs.ravel() + 0.5) * cell, ty + (ys.ravel() + 0.5) * cell], 1).astype(float)
        m = (Q[:, 0] > x0) & (Q[:, 0] < x1) & (Q[:, 1] > y0) & (Q[:, 1] < y1)
        new = g.copy().ravel()
        if m.any():
            R = S.source(Q[m])
            idx = np.nonzero(m)[0]
            for j, (x, y) in zip(idx, R):
                q = old.get((int(x // side) * side, int(y // side) * side))
                if q is not None:
                    new[j] = q[int(y % side // cell), int(x % side // cell)]
        ins = inside(grown, Q)
        new[ins & np.isin(new, (Surface.BEACH, Surface.LAND, Surface.WATER))] = Surface.MALECON
        changed += int((new != g.ravel()).sum())
        t["rle"] = encode(new.tobytes())
        with open(os.path.join(folder, name), "w", encoding="utf-8") as fh:
            json.dump(t, fh, ensure_ascii=False, separators=(",", ":"))
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(M, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"[explanada] {n} puntos y {changed} celdas corridos, {len(T)} tiles")


if __name__ == "__main__":
    main()
