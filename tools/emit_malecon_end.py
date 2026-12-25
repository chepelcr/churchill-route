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


def park_slope(M, K, T):
    """EL FRENTE DEL PARQUE DEL MUELLERO: de la acera baja un talud de piedras, como el del Faro; al pie, una franja verde, y después la playa.
    Devuelve los nombres de los mosaicos cuyas palmas se corrieron a la franja."""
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
        near, sea = Q[:h], Q[h:][::-1]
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
        M["beaches"].append([int(v) for v in np.concatenate([curve, rest, turn, sea[i0:][::-1]]).reshape(-1)])
        tip = sea[-1]
        M["beaches"].append([int(v) for v in np.concatenate([[b], turn[:1], [tip + (0, 4), tip + (62, -14), tip + (62, -52)]]).reshape(-1)])
        for o in M["signs"]:                                         # la banca que quedó en la piedra, a la orilla de la acera
            q = np.array([o["x"], o["y"]], float) - a
            if o["kind"] == "banca" and S1 - 8 < q @ along < last and thin - 6 < q @ off < deep + 40:
                o["x"], o["y"] = (int(round(v)) for v in a + (q @ along) * along + (thin - 2.5) * off)
        for name, t in T.items():
            if t["x"] > old[:, 0].max() or t["x"] + t["cols"] * CELL < first[0] or t["y"] > old[:, 1].max() or t["y"] + t["rows"] * CELL < old[:, 1].min():
                continue
            surface(T, t["x"], t["y"])
            g = t["_g"] = t["_g"].copy()
            for j, i in np.argwhere(g == Surface.MALECON):
                q = np.array([t["x"] + (i + 0.5) * CELL, t["y"] + (j + 0.5) * CELL])
                if q[0] > first[0] and within(old, *q) and not within(new, *q):
                    g[j, i] = Surface.ACERA if (q - a) @ off < thin else Surface.BEACH
                    dug.add(name)
            t["rle"] = encode(g.tobytes())
        mid = wide / 2 + N["walkM"] * m / 2 + N["guideInM"] * m
        guide = [a + s * along + mid * off for s in np.arange(S1 + 4, last, 8)] + [b + mid * (np.cos(t) * off + np.sin(t) * along) for t in np.linspace(0, N["turnRad"], 12)]
        P["tactile"] = [{"pts": flat1(guide)}]
        P["muellero"]["shore"] = flat1(np.concatenate([sea[:i0], curve, rest, turn[:4]]))
        P["muellero"]["railEnd"] = flat1(curve[-1])
    Q = np.array(P["muellero"]["shore"], float).reshape(-1, 2)      # la orilla del mar, de oeste a este
    Q = Q[(Q[:, 0] > Q[0][0] + K["fromM"] * m)]
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))])
    u = np.arange(0, s[-1], 4)
    E = np.stack([np.interp(u, s, Q[:, 0]), np.interp(u, s, Q[:, 1])], 1)
    # la orilla viene en píxeles enteros: suavizada, la piedra va pareja
    w = 9
    soft = np.stack([np.convolve(np.pad(E[:, k], w, mode="reflect", reflect_type="odd"), np.ones(2 * w + 1) / (2 * w + 1), "valid") for k in (0, 1)], 1)
    d = np.gradient(soft, axis=0)
    out = np.stack([-d[:, 1], d[:, 0]], 1) / np.linalg.norm(d, axis=1)[:, None]
    flat = lambda q: [round(float(v), 1) for v in np.asarray(q).reshape(-1)]  # noqa: E731
    P["riprap"].append({"id": K["id"], "w": P["riprap"][0]["w"], "mode": "slope", "land": -1, "railN": int(np.argmin(np.linalg.norm(E - np.array(P["muellero"]["railEnd"]), axis=1))), "pts": flat(E)})
    near, far = K["stonesM"] * m, (K["stonesM"] + K["greenM"]) * m
    k = np.clip(np.minimum(u, u[-1] - u) / (K["taperM"] * m), 0, 1)[:, None]
    P["greens"].append({"id": K["id"], "type": "park", "pts": flat(np.concatenate([soft + out * near * 0.8, (soft + out * (near + (far - near) * k))[::-1]]))})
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
        if a["x"] < band["x1"] and a["x"] + a["cols"] * 5 > band["x0"] and a["y"] < band["y1"] and a["y"] + a["rows"] * 5 > band["y0"]:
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


if __name__ == "__main__":
    main()
