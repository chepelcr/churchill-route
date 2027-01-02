#!/usr/bin/env python3
"""LA ACERA DELGADA DEL PASEO Y EL PARQUEO DE LA CONCHA — sin reconstruir el mundo (pedido 2026-12-25).

De este a oeste: el malecón viene derecho desde la plazoleta hasta detrás de la Concha Acústica, bordea por atrás un parqueo rectangular
que se abre a la calle frente al Burger King, dobla por su costado y sube hasta la mitad del fondo del parqueo; de ahí sigue angosto y
parejo hasta la explanada del Faro, también frente a la feria. Lo que deja lo toma el verde.

    python3 tools/emit_paseo_thin.py          # dice qué haría
    python3 tools/emit_paseo_thin.py --emit   # lo hace, una sola vez (después, `python3 tools/world_snapshot.py save`)

En un mundo que ya la trae sólo empareja el frente de la feria, que hasta el 2027-01-02 conservaba el ancho de antes (`even_front`; después,
`emit_palm_isles.py --only <x0> <x1>` y `emit_benches.py`). Eso sí se puede repetir.

Medidas, `content/world/punta.json → paseo.thin`, en metros desde el eje de la calle. Corre después de `emit_explanada.py` (`package.json`).
"""
import json
import math
import os
import sys
from functools import reduce

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from churchill.world.config import WORLD2D_DIR  # noqa: E402
from churchill.world.enums import Surface  # noqa: E402
from tools.emit_explanada import ease, inside  # noqa: E402
from tools.emit_streets import decode, encode  # noqa: E402

DOC = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "content", "world", "punta.json")
CELL = 5


def town_blocks(T, off, x0, x1, kerb):
    """El contorno (la envolvente) de la acera de cada cuadra que da al Paseo del lado de la ciudad."""
    A = {}
    for t in T.values():
        g = np.frombuffer(bytes(decode(t["rle"])), np.uint8).reshape(t["rows"], t["cols"])
        for r, c in zip(*np.nonzero(g == Surface.ACERA)):
            A[(t["x"] // CELL + int(c), t["y"] // CELL + int(r))] = 0
    out = []
    for x in np.arange(x0, x1, 25):
        s = None
        for d in range(int(kerb), int(kerb) + 60, 4):
            y = np.interp(x, off.C[:, 0], off.C[:, 1]) - d
            k = (int(x // CELL), int(y // CELL))
            if k in A:
                s = k
                break
        if s is None or A[s]:
            continue
        A[s], todo, seen = 1, [s], []
        while todo:
            p = todo.pop()
            seen.append(p)
            for q in ((p[0] + 1, p[1]), (p[0] - 1, p[1]), (p[0], p[1] + 1), (p[0], p[1] - 1)):
                if A.get(q) == 0:
                    A[q] = 1
                    todo.append(q)
        xs, ys = [a for a, _ in seen], [b for _, b in seen]
        if len(seen) < 40 or (max(xs) - min(xs)) * CELL > 900:
            print(f"[paseo] la acera en x {x:.0f} no es de una cuadra ({len(seen)} celdas): no se pinta")
            continue
        if (min(xs) + max(xs)) / 2 * CELL < x0:
            continue                                            # da a la explanada del Faro: su acera es la de siempre
        P = sorted({((a + i) * CELL, (b + j) * CELL) for a, b in seen for i in (0, 1) for j in (0, 1)})
        hull = reduce(trim, P, [])[:-1] + reduce(trim, P[::-1], [])[:-1]
        ring = outline(seen, min(xs) - 1, min(ys) - 1, max(xs) + 1, max(ys) + 1)
        whole = area(ring) > 0.72 * area(hull)                 # una acera con una boca abierta: su envolvente
        out.append([round(float(v), 1) for p in corners_of(ring if whole else hull) for v in p])
    return out


def area(P):
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(P, [*P[1:], P[0]]))) / 2


def outline(seen, x0, y0, x1, y1):
    """El contorno de afuera de un anillo de celdas, con todo lo que encierra."""
    solid, out, todo = set(seen), {(x0, y0)}, [(x0, y0)]
    while todo:
        a, b = todo.pop()
        for q in ((a + 1, b), (a - 1, b), (a, b + 1), (a, b - 1)):
            if x0 <= q[0] <= x1 and y0 <= q[1] <= y1 and q not in solid and q not in out:
                out.add(q)
                todo.append(q)
    step = {}
    for a, b in out:
        for (da, db), (p, q) in (((1, 0), ((1, 0), (1, 1))), ((-1, 0), ((0, 1), (0, 0))), ((0, 1), ((1, 1), (0, 1))), ((0, -1), ((0, 0), (1, 0)))):
            c = (a + da, b + db)
            if x0 <= c[0] <= x1 and y0 <= c[1] <= y1 and c not in out:
                step[(a + p[0], b + p[1])] = (a + q[0], b + q[1])
    start = min(step)
    ring, p = [], start
    while p not in ring[:1] and len(ring) <= len(step):
        ring.append(p)
        p = step.get(p, start)
    return [(a * CELL, b * CELL) for a, b in ring]


def dist_of(q, off):
    s = (np.interp(q[:, 0] + 12, off.C[:, 0], off.C[:, 1]) - np.interp(q[:, 0] - 12, off.C[:, 0], off.C[:, 1])) / 24
    return (q[:, 1] - np.interp(q[:, 0], off.C[:, 0], off.C[:, 1])) / np.hypot(1, s)


def corners_of(P):
    """Las esquinas de verdad de una cuadra: sin los dientes del ráster y con cada ochavo de una celda vuelto una punta."""
    P = [np.array(p, float) for p in P]
    cross = lambda a, b: a[0] * b[1] - a[1] * b[0]  # noqa: E731
    while len(P) > 3:
        d = [abs(cross(P[i - 1] - p, P[(i + 1) % len(P)] - P[i - 1])) / (np.linalg.norm(P[(i + 1) % len(P)] - P[i - 1]) or 1) for i, p in enumerate(P)]
        i = int(np.argmin(d))
        if d[i] > 7:
            break
        P.pop(i)
    i = 0
    while i < len(P) and len(P) > 3:
        a, b, c, e = P[i - 1], P[i], P[(i + 1) % len(P)], P[(i + 2) % len(P)]
        u, v = b - a, c - e
        k = cross(u, v)
        if np.linalg.norm(c - b) < 34 and abs(k) > 1e-6:
            q = a + u * cross(e - a, v) / k
            if np.linalg.norm(q - b) < 45 and np.linalg.norm(q - c) < 45:
                P[i] = q
                P.pop((i + 1) % len(P))
                continue
        i += 1
    return P


def dry(q, was, near):
    """¿Lo que hay más cerca de cada celda, sin contar el asfalto, es arena?"""
    solid = near & np.isin(was, (Surface.BEACH, Surface.WATER))
    P, kind, out = q[solid], was[solid], np.zeros(len(q), bool)
    for i in np.nonzero(near & (was == Surface.ROAD))[0]:
        if len(P):
            out[i] = kind[int(np.argmin(np.abs(P[:, 0] - q[i][0]) + np.abs(P[:, 1] - q[i][1])))] == Surface.BEACH
    return out


def trim(h, p):
    while len(h) > 1 and (h[-1][0] - h[-2][0]) * (p[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (p[0] - h[-2][0]) <= 0:
        h = h[:-1]
    return [*h, p]


def open_wall(M):
    """EL MURO SE ABRE EN LA ENTRADA DE LA FERIA: llega a un costado de la rampa y sigue del otro (`escollera_feria`). Entero, le salía por
    encima de las tablas."""
    walls = M["punta"]["riprap"]
    i = next(k for k, w in enumerate(walls) if w["id"] == "escollera")
    L = np.array(walls[i]["pts"], float).reshape(-1, 2)
    flat = lambda q: [round(float(v), 1) for v in np.asarray(q, float).reshape(-1)]  # noqa: E731
    for ramp in (r for f in M.get("feria", []) for r in f.get("ramp", [])):
        R = [tuple(p) for p in np.array(ramp, float).reshape(-1, 2).tolist()]
        k = np.nonzero(inside(R, L))[0]
        if not len(k):
            continue

        def side(a, b):
            """Dónde entra a la rampa quien va de `a`, afuera, a `b`, adentro."""
            for _ in range(12):
                c = (a + b) / 2
                a, b = (a, c) if inside(R, c[None])[0] else (c, b)
            return a

        walls.insert(i + 1, {**walls[i], "id": "escollera_feria", "pts": flat([side(L[k[-1] + 1], L[k[-1]]), *L[k[-1] + 1:]])})
        walls[i]["pts"] = flat([*L[: k[0]], side(L[k[0] - 1], L[k[0]])])
        return


def even_front(M, T, K, at, off, thin, kerb, fx):
    """EL FRENTE DE LA FERIA, DEL ANCHO DEL RESTO: entre `fx` la orilla de las franjas, su muro y el verde siguen derecho por la línea de los
    lados, y las bancas que quedaron en el verde vuelven al piso. Dice cuántas celdas y cuántas bancas."""
    pt, m, lo, hi = M["punta"], M["meta"]["pxPerMeter"], fx[0] - 8, fx[1] + 8

    def even(pts, step=None):
        """La línea `pts`, de oeste a este, con el tramo de la feria por la orilla nueva: un punto cada `step` px, o tantos como traía."""
        P = np.asarray(pts, float).reshape(-1, 2)
        k = np.nonzero((P[:, 0] > lo) & (P[:, 0] < hi))[0]
        return np.concatenate([P[: k[0]], [at(x, thin) for x in (np.arange(lo, hi + 0.1, step) if step else np.linspace(lo, hi, len(k)))], P[k[-1] + 1:]])

    flat = lambda q, d=1: [round(float(v), d) if d else int(round(float(v))) for v in np.asarray(q, float).reshape(-1)]  # noqa: E731
    band = next(b for b in M["malecon"] if b["id"] == "punta_paseo")
    P = np.array(band["polys"][0], float).reshape(-1, 2)
    n = len(P) // 2
    if max(off(q) for q in P[n:].tolist() if lo + 12 < q[0] < hi - 12) < thin + 4:
        return 0, 0                                            # ya va pareja
    edge = even(P[::-1][:n])                                   # tantos puntos como del lado de la calle: la banda se lee punto con punto
    band["polys"] = [flat(np.concatenate([P[:n], edge[::-1]]))]
    wall, rest = (next((w for w in pt["riprap"] if w["id"] == k), None) for k in ("escollera", "escollera_feria"))
    wall["pts"] = flat(even(wall["pts"] + (rest["pts"] if rest else []), 3))
    pt["riprap"] = [w for w in pt["riprap"] if w is not rest]
    open_wall(M)
    lawn = np.array(pt["greens"][0]["pts"], float).reshape(-1, 2)
    turn = int(np.argmax(lawn[:, 0]))                          # de ahí para atrás el contorno vuelve por la orilla de la playa
    pt["greens"][0]["pts"] = flat(np.concatenate([even(lawn[:turn], 4), lawn[turn:]]), 0)
    ring, benches, cells = [tuple(p) for p in np.concatenate([P[:n], edge[::-1]]).tolist()], 0, 0
    for o in M["signs"]:
        if o["kind"] == "banca" and lo < o["x"] < hi and thin - 4 < off((o["x"], o["y"])) < thin + 60:
            o["x"], o["y"] = (round(v, 1) for v in at(o["x"], thin - K["benchM"] * m))
            benches += 1
    for t in T.values():
        g = np.frombuffer(bytes(decode(t["rle"])), np.uint8).copy()
        ys, xs = np.divmod(np.arange(len(g)), t["cols"])
        Q = np.stack([t["x"] + (xs + 0.5) * CELL, t["y"] + (ys + 0.5) * CELL], 1)
        i = np.nonzero((g == Surface.MALECON) & (Q[:, 0] > lo) & (Q[:, 0] < hi))[0]
        i = i[(dist_of(Q[i], off) > kerb + 14) & ~inside(ring, Q[i])] if len(i) else i
        g[i] = Surface.LAND
        cells += len(i)
        if len(i):
            t["rle"] = encode(g.tobytes())
    return cells, benches


def write(M, T, path, folder):
    for name, t in T.items():
        with open(os.path.join(folder, name), "w", encoding="utf-8") as fh:
            json.dump(t, fh, ensure_ascii=False, separators=(",", ":"))
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(M, fh, ensure_ascii=False, separators=(",", ":"))


def main():
    with open(DOC, encoding="utf-8") as fh:
        K = json.load(fh)["paseo"]["thin"]
    path, folder = os.path.join(WORLD2D_DIR, "manifest.json"), os.path.join(WORLD2D_DIR, "tiles")
    with open(path, encoding="utf-8") as fh:
        M = json.load(fh)
    pt, ppm, geo = M["punta"], M["meta"]["pxPerMeter"], M["meta"]["geo"]
    band = next(b for b in M["malecon"] if b["id"] == "punta_paseo")
    P = np.array(band["polys"][0], float).reshape(-1, 2)
    n = len(P) // 2
    A, Z = P[:n], P[::-1][:n]                                  # la calle y la orilla vieja, punto con punto
    T = {}
    for name in sorted(os.listdir(folder)):
        with open(os.path.join(folder, name), encoding="utf-8") as fh:
            head = fh.read(200)
        a = json.loads("{" + head[1:head.index('"rle"')].rstrip(", ") + "}")
        if a["x"] < band["x1"] and a["x"] + a["cols"] * CELL > band["x0"] and a["y"] < band["y1"] + 200 and a["y"] + a["rows"] * CELL > band["y0"]:
            with open(os.path.join(folder, name), encoding="utf-8") as fh:
                T[name] = json.load(fh)
    # EL MARCO: (x, d), d metros… en píxeles desde el eje de la calle, hacia el mar
    roads = [r for t in T.values() for r in t.get("roads", []) if r.get("name") == K["street"]]
    C = np.unique(np.concatenate([np.array(r["pts"], float).reshape(-1, 2) for r in roads]), axis=0)
    cy = lambda x: np.interp(x, C[:, 0], C[:, 1])  # noqa: E731

    def at(x, d):
        s = (cy(x + 12) - cy(x - 12)) / 24
        L = math.hypot(1, s)
        return (x - s / L * d, float(cy(x)) + d / L)

    def off(p):
        x = p[0]
        s = (cy(x + 12) - cy(x - 12)) / 24
        return (p[1] - cy(x)) / math.hypot(1, s)

    off.C = C
    fx = [geo["ax"] * lon + geo["bx"] for lon in K["feria"]["lon"]]
    if pt.get("thin"):
        kerb = roads[0]["w"] / 2
        cells, benches = even_front(M, T, K, at, off, kerb + K["walkM"] * ppm, kerb, fx)
        print(f"[paseo] la acera delgada ya está puesta; el frente de la feria, de x {fx[0]:.0f} a {fx[1]:.0f}: {cells} celdas al verde, {benches} bancas")
        return write(M, T, path, folder) if "--emit" in sys.argv else None
    shell = next(q for q in pt["monuments"] if q["id"] == K["shell"])
    lot, m = K["lot"], ppm
    kerb, deep = roads[0]["w"] / 2, lot["deepM"] * m
    xe = shell["x"] - lot["fromShellM"] * m
    xw = xe - lot["longM"] * m
    walk, back = lot["walkM"] * m, kerb + deep                 # lo que lo bordea; el fondo del parqueo
    thin, wide = kerb + K["walkM"] * m, back + walk            # la acera de franjas; hasta detrás del parqueo
    side, r = xw - walk, lot["cornerM"] * m
    old = lambda x: float(np.interp(x, Z[:, 0], Z[:, 1]))  # noqa: E731
    x0, x1 = Z[0][0] + K["fromM"] * m, Z[0][0] + (K["fromM"] + K["easeM"]) * m
    # LA ORILLA NUEVA, de oeste a este
    E = []
    spine = next(q for q in pt["riprap"] if q["id"] == "escollera")
    R = np.array(spine["pts"], float).reshape(-1, 2)
    i = int(np.nonzero(R[:, 0] < x0)[0][-1]) + 1                # de aquí al este la piedra va derecho por la orilla
    d0 = off(R[i])
    for x in np.arange(x0, x1, 4):
        k = float(ease((x - x0) / (x1 - x0)))
        E.append(at(x, d0 * (1 - k) + thin * k))
    E += [at(x, thin) for x in np.arange(x1, side - r, 4)]
    q = np.linspace(0, math.pi / 2, 9)
    E += [at(side - r + r * math.sin(a), thin + r - r * math.cos(a)) for a in q]
    E += [at(side + r - r * math.cos(a), wide - r + r * math.sin(a)) for a in q]
    last, join = E[-1], shell["x"] + K["joinM"] * m
    end = (join, old(join))
    for k in np.linspace(0, 1, int((end[0] - last[0]) / 4))[1:]:
        E.append((last[0] + (end[0] - last[0]) * k, last[1] + (end[1] - last[1]) * k))
    E = np.array(E)
    print(f"[paseo] angosta a {(thin - kerb) / m:.1f} m desde el asfalto; parqueo {lot['longM']} x {lot['deepM']} m en x {xw:.0f}..{xe:.0f}; la orilla toca la vieja en {end[0]:.0f}")
    if "--emit" not in sys.argv:
        return
    # LOS DOS PISOS SE CORTAN A ESCUADRA en `cutM`: la explanada llega hasta ahí y el Paseo arranca ahí mismo
    xc = Z[0][0] + K["cutM"] * m
    dc = off(E[np.argmin(np.abs(E[:, 0] - xc))])
    foot, head = at(xc, 0), at(xc, dc)
    head = min(E, key=lambda q: abs((q[0] - foot[0]) * (head[1] - foot[1]) - (q[1] - foot[1]) * (head[0] - foot[0])))
    street = [at(x, 0) for x in np.arange(x0, foot[0], 4)] + [foot]
    esp = next(b for b in M["malecon"] if b["id"] == "punta")
    S = np.array(esp["polys"][0], float).reshape(-1, 2)
    south = S[:, 1] > cy(x0) - 60
    a, b = np.nonzero(south & (S[:, 0] > x0))[0][[0, -1]]
    fused = np.concatenate([S[:a], street, [head], E[E[:, 0] < head[0]][::-1], S[b + 1:]])
    esp["polys"][0] = [int(round(float(v))) for v in fused.reshape(-1)]
    ex, ey = esp["polys"][0][0::2], esp["polys"][0][1::2]
    esp.update(x0=min(ex), x1=max(ex), y0=min(ey), y1=max(ey))
    A = np.concatenate([[foot], A[A[:, 0] > foot[0] + 1]])
    n = len(A)
    out = np.concatenate([[head], E[E[:, 0] > head[0]], Z[Z[:, 0] > join]])
    # tantos puntos como del lado de la calle: la banda se lee punto con punto
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(out, axis=0), axis=1))])
    keep = np.linspace(0, s[-1], n)
    new = np.stack([np.interp(keep, s, out[:, 0]), np.interp(keep, s, out[:, 1])], 1)
    flat = lambda q: [int(round(float(v))) for v in np.asarray(q).reshape(-1)]  # noqa: E731
    fine_flat = lambda q: [round(float(v), 1) for v in np.asarray(q, float).reshape(-1)]  # noqa: E731
    band["polys"] = [fine_flat(np.concatenate([A, new[::-1]]))]
    xs, ys = band["polys"][0][0::2], band["polys"][0][1::2]
    band.update(x0=int(min(xs)), x1=int(max(xs)), y0=int(min(ys)), y1=int(max(ys)) + 1)
    # la raya de piedra va por la orilla nueva, en décimas: redondeada a píxeles enteros, el muro salía a dientes
    j = int(np.nonzero(R[:, 0] <= join)[0][-1])
    fine = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(E, axis=0), axis=1))])
    ts = np.arange(0, fine[-1], 3)
    spine["pts"] = fine_flat(np.concatenate([R[:i], np.stack([np.interp(ts, fine, E[:, 0]), np.interp(ts, fine, E[:, 1])], 1), R[j + 1:]]))
    # el verde y la arena se arriman a ella. `edge(x)`: su y; en la vuelta del parqueo, la de afuera
    lo, hi = E[E[:, 0] <= side - 1], E[E[:, 0] > side + 1]
    edge = lambda x: float(np.interp(x, lo[:, 0], lo[:, 1]) if x <= side else np.interp(x, hi[:, 0], hi[:, 1]))  # noqa: E731
    # EL VERDE TERMINA EN LA ESQUINA del parqueo: su orilla de afuera se arrima a ella con una curva
    # …y va en una sola línea recta con la de la acera del parqueo, desde la feria (debajo de su tablado se arrima)
    corner = int(np.argmin(np.linalg.norm(E - at(side + r * 0.85, wide), axis=1)))
    turn_at, full = E[corner], E[: corner + 1]
    tip = np.array(pt["greens"][0]["pts"], float).reshape(-1, 2)
    h = len(tip) // 2
    first, far = tip[:h], tip[h:]
    bend = (fx[0] + fx[1]) / 2
    far = [tuple(p) if p[0] < bend else at(p[0], off(p) + (wide - off(p)) * float(ease((p[0] - bend) / (fx[1] - bend)))) for p in far if p[0] < side - 4]
    pt["greens"][0]["pts"] = flat(np.concatenate([first[first[:, 0] < x0], full, far]))
    green = [tuple(p) for p in np.array(pt["greens"][0]["pts"], float).reshape(-1, 2)]
    # la arena pasa por debajo del verde, y de la esquina en adelante llega a la acera
    sand = np.array(pt["sands"][0]["pts"], float).reshape(-1, 2)
    inner = lambda x: at(x, wide - 14)[1] if x < turn_at[0] else edge(x) - 2  # noqa: E731
    pt["sands"][0]["pts"] = flat([p if not fx[1] < p[0] < join or off(p) > 175 else (p[0], min(p[1], inner(p[0]))) for p in sand])
    # EL PARQUEO, con la receta de la bahía del Faro
    # …y del lado de la Concha, redondo como ella: un arco a `aroundM` de su borde que sube hasta alinearse con la calle
    hub, big = off((shell["x"], shell["y"])), shell["size"] + lot["aroundM"] * m

    def soft(P, k, near):
        """La punta `k` de la línea, hecha curva desde `near` px antes hasta `near` px después."""
        P = [np.array(q, float) for q in P]
        a = next((i for i in range(k, -1, -1) if np.linalg.norm(P[i] - P[k]) >= near), 0)
        b = next((i for i in range(k, len(P)) if np.linalg.norm(P[i] - P[k]) >= near), len(P) - 1)
        mid = [P[a] * (1 - u) ** 2 + P[k] * 2 * u * (1 - u) + P[b] * u * u for u in np.linspace(0, 1, 9)]
        return P[:a] + mid + P[b + 1:]

    def corners(e, near, d):
        R = big - e
        a0, a1 = math.asin(min(1, (d - hub) / R)), -math.asin(min(1, (hub - kerb) / R))
        arc = [(shell["x"] - R * math.cos(a), hub + R * math.sin(a)) for a in np.linspace(a0, a1, 40)]
        base = [(x, d) for x in np.linspace(xw - e, arc[0][0], 60)]
        way = [(x, kerb) for x in np.linspace(arc[-1][0], arc[-1][0] + 34, 18)][1:]
        P = soft(base + arc + way, len(base) + len(arc) - 1, 24)
        P = soft(P, min(range(len(P)), key=lambda i: math.hypot(P[i][0] - arc[0][0], P[i][1] - d)), 16)
        return [round(float(v), 1) for q in [(xw - e, near), *P, (P[-1][0], near)] for v in at(*q)]

    lines = []
    last_x = shell["x"] - math.sqrt(big ** 2 - (back - hub) ** 2) - 16
    count = int((last_x - xw) // (lot["stallM"] * m))
    step = (last_x - xw) / count
    for k in range(count + 1):
        x = xw + step * k
        lines.append([round(v, 1) for v in (*at(x, back - lot["stallLongM"] * m), *at(x, back - 2))])
    pt["bays"] = [b for b in pt["bays"] if b["id"] != lot["id"]] + [{"id": lot["id"], "canoClip": corners(14, kerb - 1, back + 14), "stamps": [corners(0, kerb - 6, back)], "stallLines": lines, "bay": corners(0, kerb - 6, back), "cano": corners(0, kerb, back)}]
    ring = [tuple(p) for p in np.array(corners(0, kerb - 6, back)).reshape(-1, 2)]
    # LA CANCHA, afuera del muro, con su callecita y su hueco en la piedra
    court, Q0 = next(p for p in M["parcels"] if p["id"] == K["court"]["id"]), K["court"]
    was_court = np.array(court["poly"], float).reshape(-1, 2)
    cx = geo["ax"] * Q0["lon"] + geo["bx"]
    turn = math.atan2(cy(cx + 12) - cy(cx - 12), 24)
    out_px = (thin + wide) / 2                                  # al medio del verde
    mid, k = at(cx, out_px), Q0["deepM"] * m / 2 / court["hh"]
    court.update(hw=round(court["hw"] * k, 1), hh=round(court["hh"] * k, 1))
    box = [(mid[0] + u * court["hw"] * math.cos(turn) - v * court["hh"] * math.sin(turn), mid[1] + u * court["hw"] * math.sin(turn) + v * court["hh"] * math.cos(turn)) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    court.update(poly=flat(box), cx=int(round(mid[0])), cy=int(round(mid[1])), ang=round(turn, 4), slot=[int(round(mid[0] + (court["slot"][0] - court["cx"]) * k)), int(round(mid[1] + (court["slot"][1] - court["cy"]) * k)), *(int(round(v * k)) for v in court["slot"][2:])])
    court.pop("polys", None)
    court.update(x0=min(court["poly"][0::2]), x1=max(court["poly"][0::2]), y0=min(court["poly"][1::2]), y1=max(court["poly"][1::2]))
    hw, reach = Q0["mouthM"] * m / 2, out_px - court["hh"]
    lane = lambda e, near, d: [round(v, 1) for p in (at(cx - hw - e, near), at(cx - hw - e, d), at(cx + hw + e, d), at(cx + hw + e, near)) for v in p]  # noqa: E731
    pt["bays"].append({"id": "boca_cancha", "canoClip": lane(14, kerb - 1, reach + 1), "stamps": [lane(0, kerb - 6, reach)], "stallLines": [], "bay": lane(0, kerb - 6, reach + 2), "cano": lane(0, kerb, reach + 2)})
    mouth = [tuple(p) for p in np.array(lane(0, kerb - 6, reach + 4)).reshape(-1, 2)]
    L = np.array(spine["pts"], float).reshape(-1, 2)
    west, east = (np.nonzero((L[:, 0] > x0) & s)[0] for s in (L[:, 0] < cx - hw - 3, L[:, 0] > cx + hw + 3))
    pt["riprap"].insert(1, {**spine, "id": "escollera_paseo", "pts": fine_flat([p for p in L[east[0]:] if p[0] <= side - r])})   # el muro termina donde terminan las franjas
    spine["pts"] = fine_flat(L[: west[-1] + 1])
    open_wall(M)
    # LO QUE ESTÁ PARADO: las bancas a la acera nueva, las palmas del parqueo a su orilla, y nada adentro de él
    moved = 0
    for o in M["signs"]:
        d = off((o["x"], o["y"]))
        if not (x0 < o["x"] < join and 30 < d < 130):
            continue
        to = None
        if o["kind"] == "banca":
            to = (o["x"], off((o["x"], edge(o["x"]))) - K["benchM"] * m)
        elif abs(o["x"] - cx) < hw + 8 and d < reach:
            to = (cx + hw + 24, d)
        elif xw - 6 < o["x"] < shell["x"] and d < back and inside(ring, np.array([[o["x"], o["y"]]], float))[0]:
            to = (xw - walk / 2, d)
        if to:
            o["x"], o["y"] = (int(round(v)) for v in at(*to))
            moved += 1
    cells = 0
    for name, t in T.items():
        for key in ("trees", "lamps"):
            if t.get(key):
                t[key] = [o for o in t[key] if not any(inside(q, np.array([[o["x"], o["y"]]], float))[0] for q in (ring, mouth))]
        t["palms"] = [o for o in t.get("palms", []) if not inside([at(cx + a * (court["hw"] + 14), out_px + b * (court["hh"] + 14)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], np.array([[o["x"], o["y"]]], float))[0]]
        for o in t.get("palms", []):
            d = off((o["x"], o["y"]))
            if side - 10 < o["x"] < join and 60 < d < wide + 12:
                o["y"] = int(round(edge(max(o["x"], side + r)) + K["palmM"] * m))
                moved += 1
        g = np.frombuffer(bytes(decode(t["rle"])), np.uint8).reshape(t["rows"], t["cols"]).copy()
        ys, xs = np.mgrid[0:g.shape[0], 0:g.shape[1]]
        Q = np.stack([t["x"] + (xs.ravel() + 0.5) * CELL, t["y"] + (ys.ravel() + 0.5) * CELL], 1).astype(float)
        m0 = (Q[:, 0] > x0) & (Q[:, 0] < join) & (Q[:, 1] > band["y0"]) & (Q[:, 1] < band["y1"] + 140)
        G, idx = g.ravel(), np.nonzero(m0)[0]
        was = G.copy()
        now = inside([tuple(p) for p in new.tolist()] + [tuple(p) for p in A[::-1].tolist()], Q[idx]) | inside([tuple(p) for p in fused.tolist()], Q[idx])
        c = G[idx]
        c = np.where(now & np.isin(c, (Surface.LAND, Surface.BEACH, Surface.WATER)), Surface.MALECON, np.where(~now & (c == Surface.MALECON), Surface.LAND, c))
        # la tierra que ya estaba del lado de la calle no es malecón
        street = np.array([off(q) for q in Q[idx]]) < kerb + 14
        c = np.where(street, was[idx], c)
        c = np.where(inside(ring, Q[idx]), Surface.ROAD, c)
        # lo que era de la cancha vuelve a ser acera o verde; la nueva, y su callecita, se manejan
        dist = np.array([off(q) for q in Q[idx]])
        left = (c == Surface.ROAD) & (dist > kerb + 14) & (Q[idx][:, 0] > was_court[:, 0].min() - 12) & (Q[idx][:, 0] < was_court[:, 0].max() + 12) & (Q[idx][:, 0] < side) & (dist < 175)
        c = np.where(left, np.where(now, Surface.MALECON, Surface.LAND), c)
        c = np.where(inside(box, Q[idx]) | inside(mouth, Q[idx]), Surface.ROAD, c)
        G[idx] = c
        idx = np.nonzero((Q[:, 0] > x0) & (Q[:, 1] > band["y0"]))[0]
        c = G[idx]
        q = Q[idx]
        gone = (c == Surface.LAND) & (q[:, 0] > bend) & (q[:, 0] < join) & (dist_of(q, off) > thin) & (dist_of(q, off) < 200)
        c = np.where(gone & ~inside(green, q), Surface.BEACH, c)
        for px0, px1, py0, py1 in K["pads"]:
            near = (q[:, 0] > px0 - 60) & (q[:, 0] < px1 + 60) & (q[:, 1] > py0 - 60) & (q[:, 1] < py1 + 60)
            if not (near & (was[idx] == Surface.ROAD)).any():
                continue
            c = np.where((c == Surface.ROAD) & (q[:, 0] > px0) & (q[:, 0] < px1) & (q[:, 1] > py0) & (q[:, 1] < py1), np.where(dry(q, was[idx], near), Surface.BEACH, Surface.WATER), c)
        G[idx] = c
        # hilachas de tierra firme en la orilla del mar: se levantaban como un muro
        F = G.reshape(g.shape)
        around = lambda k: np.any([np.roll(F, (a, b), (0, 1)) == k for a in range(-4, 5) for b in (-2, 0, 2)], 0)  # noqa: E731
        F[(F == Surface.LAND) & around(Surface.WATER) & around(Surface.BEACH) & (Q[:, 1].reshape(g.shape) > cy(Q[:, 0]).reshape(g.shape) + 100)] = Surface.BEACH
        cells += int((G != was).sum())
        t["rle"] = encode(G.tobytes())
    # un parque del verde no se monta en la acera: su orilla de adentro se arrima al muro
    for p in M["parcels"]:
        if p["use"] == "park" and x1 < p["x0"] and p["x1"] < side and kerb < off((p["cx"], p["cy"])) < 170:
            q = np.array(p["poly"], float).reshape(-1, 2)
            was_d = np.array([off(a) for a in q])
            now_d = np.clip(was_d, thin + 5, wide - 5)
            cut = (now_d.max() + now_d.min() - was_d.max() - was_d.min()) / 2
            p["poly"] = flat([at(a[0], d) if d != w else tuple(a) for a, d, w in zip(q, now_d, was_d)])
            p.update(cy=int(round(p["cy"] + cut)), hh=round(p["hh"] * (now_d.max() - now_d.min()) / (was_d.max() - was_d.min()), 1), y0=min(p["poly"][1::2]), y1=max(p["poly"][1::2]))
            print(f"[paseo] {p.get('name') or p['id']}: queda de {(now_d.max() - now_d.min()) / m:.1f} m de fondo")
    # quien esperaba en el asfalto viejo vuelve a la arena
    for c in M["customers"]:
        if any(a < c["x"] < b and q < c["y"] < e for a, b, q, e in K["pads"]):
            c["x"], c["y"] = (int(round(v)) for v in at(c["x"], wide + 34))
    pt["townBlocks"] = town_blocks(T, off, foot[0], C[-1][0], kerb)
    print(f"[paseo] {len(pt['townBlocks'])} cuadras con su acera de color")
    pt["flush"] = [[int(round(side - r)), band["x1"] - 40]]    # de la vuelta del parqueo al Muelle de Cruceros la arena llega al ras de la acera
    pt["thin"] = {**{k: v for k, v in K.items() if not k.startswith("_")}, "stripes": [int(round(foot[0])), int(round(side - r))]}
    write(M, T, path, folder)
    print(f"[paseo] {cells} celdas, {moved} cosas corridas, {len(lines) - 1} campos")


if __name__ == "__main__":
    main()
