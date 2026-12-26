#!/usr/bin/env python3
"""DÓNDE TERMINA EL MALECÓN: al final del Parque Marino, donde se acaba el asfalto del Paseo León Cortés y empieza la calle de barro — sin
reconstruir el mundo. La banda seguía 230 m más allá, debajo de la acera gris de El Cocal (el autor, 2026-12-25).

    python3 tools/emit_malecon_end.py          # dice qué cortaría
    python3 tools/emit_malecon_end.py --emit   # lo corta (después, `python3 tools/world_snapshot.py save`)

`content/world/punta.json → cruceros.park.until`: la calle cuya punta manda. Lo que sale vuelve a ser playa, y corre después de `world:punta`
(`package.json`). Repetirlo no cambia nada.
"""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from churchill.world.config import WORLD2D_DIR  # noqa: E402
from churchill.world.enums import Surface  # noqa: E402
from tools.emit_streets import decode, encode  # noqa: E402

DOC = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "content", "world", "punta.json")


def clip(ring, inside, cut):
    """Un polígono contra un semiplano (Sutherland-Hodgman)."""
    out = []
    for a, b in zip(ring, ring[1:] + ring[:1]):
        A, B = inside(a), inside(b)
        if A:
            out.append(a)
        if A != B:
            out.append(cut(a, b))
    return out


def north_end(M, K, T):
    """La punta norte de la explanada, contra el patio de los ferris: la piedra se devolvía por encima de la acera hasta la calle.
    Sigue derecho hacia el patio, y el piso remata en un murito de lado a lado (`norte.end`)."""
    rip = M["punta"]["riprap"]
    if any(r["id"] == K["id"] for r in rip):
        return False
    line = next(r for r in rip if r["id"] == K["line"])
    P = np.array(line["pts"], float).reshape(-1, 2)
    jump = np.nonzero(P[1:, 1] - P[:-1, 1] > K["jumpM"] * M["meta"]["pxPerMeter"])[0]
    if not len(jump):
        return False
    i = int(jump[0])
    k = i + 1 + int(np.nonzero(P[i + 1:, 1] <= P[i, 1])[0][0])
    low = P[i + 1]
    line["pts"] = [int(v) for v in np.concatenate([P[: i + 1], P[k:]]).reshape(-1)]
    n = max(2, int((low[1] - P[i][1]) // 3))
    rip.append({**line, "id": K["id"], "mode": "wall", "pts": [int(round(v)) for q in np.linspace(P[i], (low[0], low[1] - K["kerbM"] * M["meta"]["pxPerMeter"]), n) for v in q]})
    # frente al patio de la terminal no hay acera: asfalto de la calle al patio, y entre los dos UNA SOLA RECTA, de la explanada al costado este
    # (la calle se angosta a medio camino y su cordón hacía una curvita)
    yard = np.array(M["punta"]["yard"]["pts"], float).reshape(-1, 2)
    x0, x1 = low[0] + 2, yard[:, 0].max()
    legs = [(a, b, r["w"]) for t in T for r in t["roads"] for a, b in zip(zip(r["pts"][::2], r["pts"][1::2]), zip(r["pts"][2::2], r["pts"][3::2])) if r.get("name") == K["street"]]
    edge = lambda x: min(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]) - w / 2 for a, b, w in legs if a[0] <= x <= b[0])  # noqa: E731
    X = np.linspace(x0, x1, 80)
    Y = np.array([edge(x) for x in X])
    chord = np.linspace(Y[0], Y[-1], len(X))
    chord -= max(0, (chord - Y).max()) * (X - x0) / (X[np.argmax(chord - Y)] - x0)
    a, b = (x0, chord[0]), (x1, chord[-1])
    flat = lambda q: [round(float(v), 1) for p in q for v in p]  # noqa: E731
    bay = flat([a, b, *[(x, y + 15) for x, y in zip(X[::-1], Y[::-1])]])
    M["punta"]["bays"].append({"id": K["front"], "cover": flat([(a[0], a[1] - 30), (b[0], b[1] - 40), b, a]), "canoClip": bay, "stamps": [], "stallLines": [], "bay": bay, "cano": flat([a, b])})
    return True


CELL = 5


def ferry_yard(M, K, T):
    """EL PATIO DE LOS FERRIS, de un solo contorno: entre las dos rampas, y entre el patio y la explanada del Faro, el asfalto quedaba a pedazos y sin
    piedra. El patio se cierra en rectas, la piedra lo sigue y se corta en cada rampa, que pasa por encima. Devuelve los mosaicos tocados."""
    P, m = M["punta"], M["meta"]["pxPerMeter"]
    line = next(r for r in P["riprap"] if r["id"] == K["line"])
    P["riprap"] = [r for r in P["riprap"] if not r["id"].startswith(K["yard"]["id"])]
    (a0, a1), (b0, b1) = ([np.array(q, float) for q in mouth] for mouth in K["yard"]["mouths"])
    L = np.array(line["pts"], float).reshape(-1, 2)
    if not K["yard"]["id"] in P["yard"]:
        Y = np.array(P["yard"]["pts"], float).reshape(-1, 2)
        start = np.array(K["yard"]["fromFaro"], float)
        k = int(np.argmin(np.linalg.norm(Y - np.array(K["yard"]["east"], float), axis=1)))          # donde el contorno del norte vuelve a ser parejo
        south = int(np.argmin(np.linalg.norm(Y - np.array([Y[:, 0].min() + 43, start[1]]), axis=1)))
        # en cada boca el asfalto se mete un poco debajo de la rampa
        lip = lambda p, q: [p, *(z + np.array([(q - p)[1], -(q - p)[0]]) / np.linalg.norm(q - p) * K["yard"]["lipM"] * m * K["yard"]["seaward"] for z in (p, q)), q]  # noqa: E731
        yard = np.concatenate([[start], lip(a0, a1), lip(b0, b1), Y[k:south], [[Y[south][0], start[1] + 4]]])
        P["yard"]["pts"] = [round(float(v), 1) for v in yard.reshape(-1)]
        P["yard"][K["yard"]["id"]] = True
        kerb = next(q for q in P["bays"] if q["id"] == K["front"])["bay"][3]
        east = Y[k: int(np.argmax(Y[:, 0]))]
        east = east[(east[:, 0] < Y[:, 0].max() - 30) | (east[:, 1] < kerb - 2)]
        fine = lambda q: [round(float(v), 1) for v in resample(np.asarray(q, float), 4).reshape(-1)]  # noqa: E731
        west = L[: int(np.nonzero(L[:, 0] >= start[0])[0][0])]
        clear = K["yard"]["clearM"] * m                            # la piedra se queda corta de la rampa: la rampa va encima
        toward = lambda p, q: p + (q - p) / np.linalg.norm(q - p) * clear  # noqa: E731
        line["pts"] = [round(float(v), 1) for v in np.concatenate([west, resample(np.array([start, toward(a0, start)]), 4)]).reshape(-1)]
        P["riprap"].append({**line, "id": K["yard"]["id"] + "_medio", "pts": fine([toward(a1, b0), toward(b0, a1)])})
        P["riprap"].append({**line, "id": K["yard"]["id"], "pts": fine([toward(b1, east[0]), *east])})
    ring = np.array(P["yard"]["pts"], float).reshape(-1, 2)
    x0, y0, x1, y1 = ring[:, 0].min() - 90, ring[:, 1].min() - 90, ring[:, 0].min() + 170, K["yard"]["fromFaro"][1]
    hit = set()
    for name, t in T.items():
        if t["x"] > x1 or t["y"] > y1 or t["x"] + t["cols"] * CELL < x0 or t["y"] + t["rows"] * CELL < y0:
            continue
        surface(T, t["x"], t["y"])
        g = t["_g"] = t["_g"].copy()
        for j in range(t["rows"]):
            y = t["y"] + (j + 0.5) * CELL
            if not y0 < y < y1:
                continue
            for i in range(t["cols"]):
                x = t["x"] + (i + 0.5) * CELL
                if not x0 < x < x1:
                    continue
                if within(ring, x, y):
                    g[j, i] = Surface.ROAD
                elif g[j, i] == Surface.ROAD and not any(ramp(q, x, y) for q in ((a0, a1), (b0, b1))):
                    g[j, i] = Surface.WATER
        t["rle"] = encode(g.tobytes())
        hit.add(name)
    return hit


def ramp(mouth, x, y):
    """Si el punto cae frente a la boca, por donde baja la rampa del ferry."""
    a, b = mouth
    d = (b - a) / np.linalg.norm(b - a)
    v = np.array([x, y]) - a
    return 4 < v @ d < np.linalg.norm(b - a) - 4 and abs(d[1] * v[0] - d[0] * v[1]) < 60


def resample(Q, step):
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))])
    u = np.linspace(0, s[-1], max(2, int(s[-1] / step) + 1))
    return np.stack([np.interp(u, s, Q[:, 0]), np.interp(u, s, Q[:, 1])], 1)


def within(ring, x, y):
    c = False
    for (ax, ay), (bx, by) in zip(ring, np.roll(ring, 1, axis=0)):
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
            c = not c
    return c


def surface(T, x, y):
    t = next((t for t in T.values() if t["x"] <= x < t["x"] + t["cols"] * CELL and t["y"] <= y < t["y"] + t["rows"] * CELL), None)
    if t is None:
        return Surface.WATER
    if "_g" not in t:
        t["_g"] = np.frombuffer(bytes(decode(t["rle"])), np.uint8).reshape(t["rows"], t["cols"])
    return int(t["_g"][int((y - t["y"]) // CELL), int((x - t["x"]) // CELL)])


def islets(lenses, sea):
    """LAS ISLITAS ROJAS: cada una con su dibujo —a unas, el lado de la playa les queda en baldosa— y la orilla del piso ES el arco de la
    figura entera, sin los escalones del trazo, así lo rojo no se sale; entre una y otra, recta. Devuelve la orilla."""
    lenses = [q for q in lenses if q.get("bed")]
    whole = np.array(max((q for q in lenses if q["kind"] == "lens"), key=lambda q: np.ptp(np.array(q["bed"]).reshape(-1, 2), axis=0)[1])["bed"], float).reshape(-1, 2)
    for q in lenses:
        b = np.array(q["bed"], float).reshape(-1, 2)
        bed = whole + b.min(0) - whole.min(0) if q["kind"] == "lens" else b     # la del parqueo es más grande, y ya viene entera
        x0, x1 = bed[:, 0].min(), bed[:, 0].max()
        i, j = int(np.nonzero(sea[:, 0] < x0 + 1)[0][-1]), int(np.nonzero(sea[:, 0] > x1 + 1)[0][0])
        # el hombro de cada lado: donde la recta de la acera topa con la islita
        a, c = sea[i], sea[j]
        v = (c - a) / np.linalg.norm(c - a)
        off = (bed - a) @ np.array([-v[1], v[0]])
        out = off > 0.3
        run = []
        for start in (k for k in range(len(bed)) if out[k] and not out[k - 1]):          # el tramo más largo del lado del mar
            one = [bed[(start + k) % len(bed)] for k in range(next(k for k in range(1, len(bed) + 1) if not out[(start + k) % len(bed)]))]
            run = one if len(one) > len(run) else run
        arc = np.array(run if run[0][0] < run[-1][0] else run[::-1])
        if q["kind"] != "lens":                                        # la del parqueo: hasta su punta, y de ahí directo a la acera
            arc = arc[:int(np.argmax(arc[:, 0])) + 1]
        sea = np.concatenate([sea[:i + 1][sea[:i + 1][:, 0] < arc[0][0] - 1], arc, sea[j:]])
    # lo que queda entre islitas, sin los escalones de un píxel
    keep, k = [0], 0
    while k < len(sea) - 1:
        far = k + 1
        while far + 1 < len(sea):
            p, w = sea[k], sea[far + 1] - sea[k]
            mid = sea[k + 1:far + 1] - p
            if np.abs(mid[:, 0] * w[1] - mid[:, 1] * w[0]).max() / np.linalg.norm(w) > (0.15 if any(np.array(q["bed"][0::2]).min() < p[0] < np.array(q["bed"][0::2]).max() for q in lenses) else 0.9):
                break
            far += 1
        keep.append(far)
        k = far
    return sea[keep]


GUTTER = 4      # px del caño, que pinta la calle (`streets.js → CANO_PX`)


def park_slope(M, K, T):
    """EL FRENTE DEL PARQUE DEL MUELLERO: de la acera baja un talud de piedras, como el del Faro, y al pie, la playa.
    Devuelve los nombres de los mosaicos cuyas palmas se corrieron al pie de las piedras."""
    P, m = M["punta"], M["meta"]["pxPerMeter"]
    P["riprap"] = [r for r in P["riprap"] if r["id"] != K["id"]]
    P["greens"] = [g for g in P["greens"] if g.get("id") != K["id"]]
    band = next(b for b in M["malecon"] if b["id"] == K["band"])
    Q = np.array(band["polys"][0], float).reshape(-1, 2)
    dug, flat1 = set(), lambda q: [round(float(v), 1) for v in np.asarray(q, float).reshape(-1)]
    if "shore" not in P["muellero"]:
        # DESPUÉS DEL PARQUEO SE ACABA EL PISO AMARILLO: la orilla sigue recta, dobla en ángulo hacia la calle, y donde toca la acera terminan el piso
        # y la baranda. De ahí en adelante, la acera gris de siempre, con su guía amarilla por el centro para quien ve poco
        N = K["narrow"]
        road, wide = next((r["pts"], r["w"]) for t in T.values() for r in t["roads"] if r.get("name") == N["street"] and max(r["pts"][::2]) > Q[:, 0].max() - 120)
        a, b = (np.array(p, float) for p in sorted([road[-4:-2], road[-2:]]))
        along = (b - a) / np.linalg.norm(b - a)
        off = np.array([-along[1], along[0]])
        h = len(Q) // 2
        near, sea = Q[:h], islets(P["muellero"]["pancitas"], Q[h:][::-1])
        lot = next(p for p in P["muellero"]["pancitas"] if p["kind"] == "parking")["bay"][2]
        i0 = int(np.nonzero(sea[:, 0] >= lot + N["pastM"] * m)[0][0])
        first, thin = sea[i0], wide / 2 + N["walkM"] * m
        deep, s0, ease = (first - a) @ off, (first - a) @ along, N["straightM"] * m
        S1 = s0 + ease
        curve = np.array([a + s0 * along + deep * off, a + S1 * along + deep * off, a + S1 * along + thin * off])
        last = (b - a) @ along                                      # el final de la calle
        rest = a + np.arange(S1 + 6, last, 6)[:, None] * along + thin * off
        turn = [b + (wide / 2 + N["walkM"] * m) * (np.cos(t) * off + np.sin(t) * along) for t in np.linspace(0, 0.9, 10)]
        old = Q.copy()
        new = np.concatenate([near[(near - a) @ along < S1], curve[::-1], sea[:i0][::-1]])
        band["polys"][0] = flat1(new)
        band.update(x1=int(new[:, 0].max()) + 1, y0=int(new[:, 1].min()))
        # (las del mundo se rellenan todas juntas en «evenodd»: dos encimadas se borran)
        P["sands"].append({"pts": flat1(np.concatenate([curve, rest, turn, sea[i0:][::-1]]))})
        # de la esquina en adelante la playa llega hasta la acera de la calle de tierra, que sigue la orilla hasta su final
        lane = [np.array(r["pts"], float).reshape(-1, 2) for t in T.values() for r in t["roads"] if r.get("name") == N["street"] and r["cls"] == N["lane"]]
        lane = max(lane, key=lambda q: q[:, 0].max())
        lane = lane if lane[0][0] < lane[-1][0] else lane[::-1]
        half = next(r["w"] for t in T.values() for r in t["roads"] if r.get("name") == N["street"] and r["cls"] == N["lane"]) / 2 + N["laneWalkM"] * m
        v = (lane[-1] - lane[0]) / np.linalg.norm(lane[-1] - lane[0])
        o = np.array([-v[1], v[0]])
        edge = np.array([lane[0] + s * v + half * o for s in np.arange(0, np.linalg.norm(lane[-1] - lane[0]), 8) if np.linalg.norm(lane[0] + s * v + half * o - b) > thin])
        P["muellero"]["corner"] = {"b": [float(v) for v in b], "edge": [[round(float(c), 1) for c in q] for q in edge]}
        P["sands"].append({"pts": flat1(np.concatenate([lane, (edge + o * 46)[::-1], turn[:1]]))})
        P["x1"] = max(P["x1"], int(edge[-1][0]) + 40)
        # LA ACERA GRIS VA LIMPIA: ni bancas ni matas ni nada parado, sólo la acera con su guía
        def clean(o):
            q = np.array([o["x"], o["y"]], float) - a
            return S1 < q @ along < last + thin and wide / 2 < q @ off < (deep + 40 if o.get("kind") == "banca" else thin + 3)
        M["signs"] = [o for o in M["signs"] if not clean(o)]
        for name, t in T.items():
            for k in ("trees", "lamps"):
                if any(map(clean, t.get(k, []))):
                    t[k] = [o for o in t[k] if not clean(o)]
                    dug.add(name)
        for name, t in T.items():
            if t["x"] > old[:, 0].max() + 200 or t["x"] + t["cols"] * CELL < first[0] or t["y"] > old[:, 1].max() or t["y"] + t["rows"] * CELL < old[:, 1].min():
                continue
            surface(T, t["x"], t["y"])
            g = t["_g"] = t["_g"].copy()
            for j, i in np.argwhere(g == Surface.MALECON):
                q = np.array([t["x"] + (i + 0.5) * CELL, t["y"] + (j + 0.5) * CELL])
                if q[0] > first[0] and within(old, *q) and not within(new, *q):
                    g[j, i] = Surface.ACERA if (q - a) @ off < thin else Surface.BEACH
                    dug.add(name)
            t["rle"] = encode(g.tobytes())
        mid = wide / 2 + (GUTTER + N["walkM"] * m) / 2        # al medio de lo que se ve de acera: del caño a la arena
        guide = [a + s * along + mid * off for s in np.arange(S1, last, 8)] + [b + mid * (np.cos(t) * off + np.sin(t) * along) for t in np.linspace(0, N["turnRad"], 12)]
        P["tactile"] = [{"pts": flat1(guide)}]
        # EL ESCALONCITO ENTRE LA ACERA Y LA PLAYA, con su bordillo claro a la orilla
        lip = thin - N["curbM"] * m / 2
        P["curb"] = [{"pts": flat1([a + s * along + lip * off for s in np.arange(S1, last, 8)] + [b + lip * (np.cos(t) * off + np.sin(t) * along) for t in np.linspace(0, N["turnRad"], 12)]), "w": round(N["curbM"] * m, 2)}]
        P["muellero"]["shore"] = flat1(np.concatenate([sea[:i0], curve, rest, turn]))
        P["muellero"]["railEnd"] = flat1(curve[-1])
    Q = np.array(P["muellero"]["shore"], float).reshape(-1, 2)      # la orilla del mar, de oeste a este
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))])
    u = np.arange(K["fromM"] * m, s[-1], 4)                         # la primera piedra arranca metida bajo el tablero del muelle
    E = np.stack([np.interp(u, s, Q[:, 0]), np.interp(u, s, Q[:, 1])], 1)
    # la orilla viene en píxeles enteros: suavizada, la piedra va pareja
    w = 9
    soft = np.stack([np.convolve(np.pad(E[:, k], w, mode="reflect", reflect_type="odd"), np.ones(2 * w + 1) / (2 * w + 1), "valid") for k in (0, 1)], 1)
    d = np.gradient(soft, axis=0)
    out = np.stack([-d[:, 1], d[:, 0]], 1) / np.linalg.norm(d, axis=1)[:, None]
    flat = lambda q: [round(float(v), 1) for v in np.asarray(q).reshape(-1)]  # noqa: E731
    # LAS PIEDRAS TERMINAN CON LA BARANDA; de ahí en adelante la playa sube hasta la acera
    end = int(np.argmin(np.linalg.norm(E - np.array(P["muellero"]["railEnd"]), axis=1)))
    P["riprap"].append({"id": K["id"], "w": P["riprap"][0]["w"], "mode": "slope", "land": -1, "taperM": K["taperM"], "pts": flat(E[:end + 1])})
    near, far = K["stonesM"] * m, (K["stonesM"] + 5) * m
    # EL RÁSTER SIGUE LA LÍNEA: afuera del canto es playa —ahí baja el terreno, con las piedras— y adentro, piso; sin eso quedaban repisas y picos
    b, D = np.array(P["muellero"]["corner"]["b"]), np.array(P["muellero"]["corner"]["edge"])
    n0 = len(E)
    line = np.concatenate([E, D])
    best = {}
    for k in range(len(line) - 1):
        p, q = line[k], line[k + 1]
        v = q - p
        L = float(v @ v)
        if L < 1e-6:
            continue
        lo, hi = np.floor((np.minimum(p, q) - 44) / CELL).astype(int), np.ceil((np.maximum(p, q) + 44) / CELL).astype(int)
        gx, gy = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1))
        c = np.stack([gx.ravel(), gy.ravel()], 1)
        w0 = (c + 0.5) * CELL - p
        t = np.clip(w0 @ v / L, 0, 1)
        r = w0 - t[:, None] * v
        dist, out_ = np.linalg.norm(r, axis=1), w0 @ np.array([-v[1], v[0]]) / L ** 0.5
        for cell, dd, oo in zip(map(tuple, c[dist < 44]), dist[dist < 44], out_[dist < 44]):
            if dd < best.get(cell, (99,))[0] - 1e-6:
                best[cell] = (dd, oo, k)
    for name, t in T.items():
        surface(T, t["x"], t["y"])
        g = t["_g"] = t["_g"].copy()
        cx, cy, touched = t["x"] // CELL, t["y"] // CELL, False
        for (x, y), (dd, oo, k) in best.items():
            if not (0 <= x - cx < t["cols"] and 0 <= y - cy < t["rows"]):
                continue
            c = g[y - cy, x - cx]
            new = c
            if oo > 0 and (c in (Surface.MALECON, Surface.ACERA, Surface.LAND) or (c == Surface.ROAD and k >= n0)):
                new = Surface.BEACH
            elif oo <= 0 and dd < 12 and c == Surface.BEACH:
                new = Surface.ACERA if k >= end else Surface.MALECON
            if new != c:
                g[y - cy, x - cx] = new
                touched = True
        if touched:
            t["rle"] = encode(g.tobytes())
            dug.add(name)
    P["flush"] = [P["flush"][0], [int(P["muellero"]["railEnd"][0]) - 60, int(D[-1][0]) + 60]]
    # …y en el Paseo, de la vuelta del parqueo al muelle, lo que el ráster del piso se pasaba de su dibujo también es playa
    x0, x1, X, Yb = P["flush"][0][0] + 40, E[0][0] - 6, [], []
    paved = [np.array(p, float).reshape(-1, 2) for k in M["malecon"] for p in (k.get("polys") or [k["poly"]]) if k["x1"] > x0 and k["x0"] < x1]
    for x in np.arange(x0, x1, CELL):
        ys = [a[1] + (c[1] - a[1]) * (x - a[0]) / (c[0] - a[0]) for q in paved for a, c in zip(q, np.roll(q, -1, axis=0)) if min(a[0], c[0]) <= x < max(a[0], c[0])]
        if ys:
            X.append(x)
            Yb.append(max(ys))
    for name, t in T.items():
        if t["x"] > x1 or t["x"] + t["cols"] * CELL < x0:
            continue
        surface(T, t["x"], t["y"])
        g = t["_g"] = t["_g"].copy()
        for j, i in np.argwhere(np.isin(g, (Surface.MALECON, Surface.LAND, Surface.ACERA))):
            x, y = t["x"] + (i + 0.5) * CELL, t["y"] + (j + 0.5) * CELL
            if x0 < x < x1 and 0 < y - np.interp(x, X, Yb) < 60:
                g[j, i] = Surface.BEACH
                dug.add(name)
        t["rle"] = encode(g.tobytes())
    hit = []
    for name, t in T.items():
        for o in t.get("palms", []):
            i = int(np.argmin(np.hypot(soft[:, 0] - o["x"], soft[:, 1] - o["y"])))
            if 0 < i < len(soft) - 1 and -4 < (np.array([o["x"], o["y"]]) - soft[i]) @ out[i] < far:
                o["x"], o["y"] = (int(round(v)) for v in soft[i] + out[i] * (near + far) / 2)
                hit.append(name)
    return set(hit) | dug


def bare(t):
    return {k: v for k, v in t.items() if k != "_g"}


def main():
    with open(DOC, encoding="utf-8") as fh:
        doc = json.load(fh)
    K = doc["cruceros"]["park"]["until"]
    path, folder = os.path.join(WORLD2D_DIR, "manifest.json"), os.path.join(WORLD2D_DIR, "tiles")
    with open(path, encoding="utf-8") as fh:
        M = json.load(fh)
    band = next(b for b in M["malecon"] if b["id"] == K["band"])
    T = {}
    for name in sorted(os.listdir(folder)):
        with open(os.path.join(folder, name), encoding="utf-8") as fh:
            head = fh.read(200)
        a = json.loads("{" + head[1:head.index('"rle"')].rstrip(", ") + "}")
        if a["x"] < band["x1"] + 900 and a["x"] + a["cols"] * 5 > band["x0"] and a["y"] < band["y1"] and a["y"] + a["rows"] * 5 > band["y0"]:
            with open(os.path.join(folder, name), encoding="utf-8") as fh:
                T[name] = json.load(fh)
    # la punta de más al este de la calle asfaltada, y su rumbo ahí
    ends = [(r["pts"], r["w"]) for t in T.values() for r in t["roads"] if r.get("name") == K["street"] and r["cls"] == K["cls"]]
    pts, w = max(ends, key=lambda q: max(q[0][0], q[0][-2]))
    P = np.array(pts, float).reshape(-1, 2)
    P = P if P[-1][0] > P[0][0] else P[::-1]
    d = P[-1] - P[-2]
    d /= np.linalg.norm(d)
    o = P[-1] + d * w / 2                         # donde se acaba el asfalto, que termina en redondo
    side = lambda p: float((p[0] - o[0]) * d[0] + (p[1] - o[1]) * d[1])  # noqa: E731

    def cut(a, b):
        k = side(a) / (side(a) - side(b))
        return (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k)

    pairs = lambda p: [tuple(q) for q in np.array(p, float).reshape(-1, 2)]  # noqa: E731
    flat = lambda q: [int(round(v)) for p in q for v in p]  # noqa: E731
    gone = [flat(clip(pairs(p), lambda q: side(q) > 0, cut)) for p in band["polys"]]
    keep = [flat(clip(pairs(p), lambda q: side(q) <= 0, cut)) for p in band["polys"]]
    gone = [g for g in gone if len(g) >= 6]
    ppm = M["meta"]["pxPerMeter"]
    print(f"[malecón] termina en {o.round()}: sobran {max(0.0, max((side(q) for p in band['polys'] for q in pairs(p)), default=0)) / ppm:.0f} m")
    if "--emit" not in sys.argv:
        return
    yard = M["punta"]["yard"]["pts"]
    north, north_names = [], []
    for name in sorted(os.listdir(folder)):
        with open(os.path.join(folder, name), encoding="utf-8") as fh:
            head = fh.read(200)
        a = json.loads("{" + head[1:head.index('"rle"')].rstrip(", ") + "}")
        if a["x"] < max(yard[0::2]) + 100 and a["x"] + a["cols"] * 5 > min(yard[0::2]) - 100 and a["y"] < max(yard[1::2]) + 40 and a["y"] + a["rows"] * 5 > min(yard[1::2]) - 100:
            with open(os.path.join(folder, name), encoding="utf-8") as fh:
                north.append(json.load(fh))
                north_names.append(name)
    if north_end(M, doc["norte"]["end"], north):
        print("[malecón] la punta norte remata en su murito")
    wharf = dict(zip(north_names, north))
    for name in ferry_yard(M, doc["norte"]["end"], wharf):
        with open(os.path.join(folder, name), "w", encoding="utf-8") as fh:
            json.dump(bare(wharf[name]), fh, ensure_ascii=False, separators=(",", ":"))
    for name in park_slope(M, doc["cruceros"]["park"]["slope"], T) if not gone else ():
        with open(os.path.join(folder, name), "w", encoding="utf-8") as fh:
            json.dump(bare(T[name]), fh, ensure_ascii=False, separators=(",", ":"))
    if not gone:
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(M, fh, ensure_ascii=False, separators=(",", ":"))
        return
    y0, y1 = band["y0"], band["y1"]
    band["polys"] = [k for k in keep if len(k) >= 6]
    xs, ys = [v for p in band["polys"] for v in p[0::2]], [v for p in band["polys"] for v in p[1::2]]
    far = band["x1"]
    band.update(x0=min(xs), x1=max(xs), y0=min(ys), y1=max(ys))
    M["beaches"] += gone                          # debajo del malecón que sale, arena
    for line in M["punta"]["riprap"]:
        q = pairs(line["pts"])
        if any(side(p) > 0 and o[0] - 200 < p[0] for p in q):
            line["pts"] = flat([p for p in q if side(p) <= 0 or p[0] < o[0] - 200])
    n, moved = 0, park_slope(M, doc["cruceros"]["park"]["slope"], T)
    for name, t in T.items():
        g = np.frombuffer(bytes(decode(t["rle"])), np.uint8).reshape(t["rows"], t["cols"]).copy()
        yy, xx = np.mgrid[0:t["rows"], 0:t["cols"]]
        X, Y = t["x"] + (xx + 0.5) * 5, t["y"] + (yy + 0.5) * 5
        m = (g == Surface.MALECON) & ((X - o[0]) * d[0] + (Y - o[1]) * d[1] > 0) & (X < far + 60) & (Y > y0 - 60) & (Y < y1 + 60)
        if m.any() or name in moved:
            n += int(m.sum())
            g[m] = Surface.BEACH
            t["rle"] = encode(g.tobytes())
            with open(os.path.join(folder, name), "w", encoding="utf-8") as fh:
                json.dump(bare(t), fh, ensure_ascii=False, separators=(",", ":"))
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(M, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"[malecón] {n} celdas vuelven a ser playa")


def straight_sea(K):
    """LA ORILLA DEL PACÍFICO, SIN QUIEBRES. Donde la arena se cortaba en escuadra —el final de una ampliación de la playa— el mar entraba de golpe;
    ahí la playa se alarga y llega en diagonal, a lo sumo `easeK` más empinada que el rumbo de la costa. Sólo suma arena."""
    path, folder = os.path.join(WORLD2D_DIR, "manifest.json"), os.path.join(WORLD2D_DIR, "tiles")
    with open(path, encoding="utf-8") as fh:
        M = json.load(fh)
    T, (x0, x1), ys = {}, K["x"], K["y"]
    for name in sorted(os.listdir(folder)):
        with open(os.path.join(folder, name), encoding="utf-8") as fh:
            head = fh.read(200)
        a = json.loads("{" + head[1:head.index('"rle"')].rstrip(", ") + "}")
        if a["x"] < x1 and a["x"] + a["cols"] * CELL > x0 and a["y"] < ys[1] and a["y"] + a["rows"] * CELL > ys[0]:
            with open(os.path.join(folder, name), encoding="utf-8") as fh:
                T[name] = t = json.load(fh)
            t["_g"] = np.frombuffer(bytes(decode(t["rle"])), np.uint8).reshape(t["rows"], t["cols"]).copy()
    X = np.arange(x0, x1, CELL)
    rows = (ys[1] - ys[0]) // CELL
    big = np.zeros((rows, len(X)), np.uint8)
    spots = {}
    for name, t in T.items():
        i, j = (t["x"] - x0) // CELL, (t["y"] - ys[0]) // CELL
        a0, b0, a1, b1 = max(0, i), max(0, j), min(len(X), i + t["cols"]), min(rows, j + t["rows"])
        big[b0:b1, a0:a1] = t["_g"][b0 - j:b1 - j, a0 - i:a1 - i]
        spots[name] = (i, j, a0, b0, a1, b1)
    # la orilla: lo último de arena viniendo de tierra; un pedazo suelto en el agua no cuenta
    wet = big == Surface.WATER
    edge = np.array([next((r for r in range(rows - 1, 0, -1) if big[r, c] == Surface.BEACH), 0) for c in range(len(X))], float)
    trend = np.convolve(np.pad(edge, 300, mode="reflect", reflect_type="odd"), np.ones(601) / 601, "valid")
    r = edge - trend
    for order in (range(1, len(r)), range(len(r) - 2, -1, -1)):
        for c in order:
            r[c] = max(r[c], r[c - 1 if order.step > 0 else c + 1] - K["easeK"])
    want = np.maximum(edge, np.convolve(np.pad(trend + r, 20, mode="edge"), np.ones(41) / 41, "valid"))
    fill = wet & (np.arange(rows)[:, None] <= want[None, :]) & (np.arange(rows)[:, None] > edge[None, :] - 2)
    big[fill] = Surface.BEACH
    for q in K["strays"]:                                             # un cliente que había quedado en el agua, con su pedazo de piso: a la playa
        who = next(c for c in M["customers"] if c["id"] == q["id"])
        i, j, h = (who["x"] - x0) // CELL, (who["y"] - ys[0]) // CELL, 12
        spot = big[j - h:j + h, i - h:i + h]
        spot[spot == Surface.ROAD] = Surface.WATER
        who["y"] = int(ys[0] + (edge[i] - q["insideM"] * M["meta"]["pxPerMeter"] / CELL) * CELL)
    for name, t in T.items():
        i, j, a0, b0, a1, b1 = spots[name]
        t["_g"][b0 - j:b1 - j, a0 - i:a1 - i] = big[b0:b1, a0:a1]
        t["rle"] = encode(t["_g"].tobytes())
        with open(os.path.join(folder, name), "w", encoding="utf-8") as fh:
            json.dump(bare(t), fh, ensure_ascii=False, separators=(",", ":"))
    P, runs = M["punta"], np.flatnonzero(np.diff(np.concatenate([[0], (want - edge > 0.5).astype(int), [0]])))
    spans = []
    for a, b in zip(runs[::2], runs[1::2]):                            # dos pedazos con menos de ocho celdas en medio son uno
        if spans and a - spans[-1][1] < 8: spans[-1][1] = b
        else: spans.append([a, b])
    for a, b in spans:
        if b - a > 3:
            # seis celdas metida en la arena de antes: con una sola quedaban rendijas de mar entre las dos
            pts = [(X[c], ys[0] + (edge[c] - 6) * CELL) for c in range(a, b)] + [(X[c], ys[0] + (want[c] + 1) * CELL) for c in range(b - 1, a - 1, -1)]
            P["sands"].append({"pts": [round(float(v), 1) for q in pts for v in q]})
            P["x1"] = max(P["x1"], int(X[b - 1]) + 10)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(M, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"[orilla] {int(fill.sum())} celdas de playa; quiebre más grande {np.abs(np.diff(edge)).max():.0f} -> {np.abs(np.diff(want)).max():.0f} celdas")


if __name__ == "__main__":
    main()
    if "--emit" in sys.argv:
        with open(DOC, encoding="utf-8") as fh:
            straight_sea(json.load(fh)["shoreline"])
