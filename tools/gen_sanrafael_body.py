#!/usr/bin/env python3
"""LA CLÍNICA SAN RAFAEL Y EL CEN-CINAI COMO CUERPO DE RECETA: escribe `world-props.json → bodies.sanrafael`
y el piso manejable, la boca y el portón del lote en `content/world/historic.json → sanrafael`.

    python3 tools/gen_sanrafael_body.py             # escribe la receta y el lote
    python3 tools/gen_sanrafael_body.py --check     # la arma sin escribir
    python3 tools/gen_sanrafael_body.py --overlay   # además dibuja el calco sobre las imágenes (logs/sanrafael/)

La cuadra doble de la CCSS entre Calle 9, Avenida 2, Calle 13 y el Paseo de los Turistas: Urgencias y la
administración sobre Calle 9, la arcada de arcos azules y el edificio del rótulo sobre el Paseo, la nave de
los portones, los pabellones amarillos del patio, la Capilla San Rafael, el edificio viejo de Avenida 2 y,
en la esquina de Avenida 2 y Calle 13, el CEN-CINAI. Con su cerco (muros de pilastras azules, el muro del
mural, la malla del CEN-CINAI) y el portón azul de Calle 13, que se abre solo (`src/game/gates.js`).

* LA PROPIEDAD ES OSM (way/232194056) y la aérea se REGISTRA contra sus cuatro esquinas (`aerial()`): cada
  techo se calca encima. Las huellas de los pabellones de OSM (way/1263879619…626, 775108907) son la capa
  de prueba del `--overlay`; donde no casan con el techo, manda el techo y su `_` lo dice.
* EL JUEGO ENSANCHA LAS CALLES: la propiedad real mide 110 x 176 m y el lote del juego 96 x 163. Una afín
  por ejes (`historic_osm.GameFit`) lleva una a otro, cada cosa en su sitio relativo, encogida lo justo
  (0,87 norte-sur, 0,93 este-oeste). Las alturas no se tocan.
* LAS ALTURAS: las que tienen cámara se MIDEN (`m`, sobre el pie de la pared que se ve); las demás son
  estimadas de la foto que se nombra (`f`) o sólo de la aérea (`a`, `_unverified`).
* EL PARQUEO SE MANEJA: el pasillo de OSM (way/1189076305) entra por el portón de Calle 13; `drive` lo
  sigue con el ancho de un carril y los dos parqueos de la aérea. La boca y el portón salen del nodo de
  OSM donde el pasillo toca Calle 13.

Marco: el de la parcela `hist_sanrafael` (`parcelFrame`), en metros desde su centro; `u` corre al norte por
Calle 13 y `v` al este. Aristas de una `box`: 0 la del oeste, 1 la del norte, 2 la del este, 3 la del sur.
"""
import json
import math
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import historic_osm as H  # noqa: E402

T = json.load(open(os.path.join(ROOT, "tools", "sanrafael_trace.json"), encoding="utf-8"))
HIST_PATH = os.path.join(ROOT, "content", "world", "historic.json")
HIST = json.load(open(HIST_PATH, encoding="utf-8"))
P = next(p for p in HIST["places"] if p["id"] == "sanrafael")
LU, LV = P["lotM"]
FR = H.Frame(P)
OSMI = T["osm"]
OSM = H.osm_ways([OSMI["property"], OSMI["garden"], OSMI["cencinai"], OSMI["aisle"], *OSMI["pavilions"]])
r2 = lambda v: round(v, 2)
avg = lambda *xs: sum(xs) / len(xs)

# ── LA AFÍN DEL JUEGO: la propiedad real (OSM) → el lote ────────────────────────────────────────────────────
_prop = [FR.from_ll(*ll) for ll in OSM[str(OSMI["property"])]["ll"]] + [FR.from_ll(*ll) for ll in OSM[str(OSMI["garden"])]["ll"]]
_us, _vs = [p[0] for p in _prop], [p[1] for p in _prop]
# los bordes de la propiedad: el promedio de las esquinas de cada lado, no el extremo (un vértice suelto no manda)
SRC = (avg(*sorted(_us)[:2]), avg(*sorted(_vs)[:2]), avg(*sorted(_us)[-2:]), avg(*sorted(_vs)[-2:]))
FIT = H.GameFit(SRC, (0.3, 0.3, LU - 0.3, LV - 0.3))


def lot_ll(lat, lon):
    return FIT(*FR.from_ll(lat, lon))


def B(u, v):
    return list(H.body_uv(FR, (LU, LV), u, v))


# ── LA AÉREA, REGISTRADA CONTRA LA PROPIEDAD DE OSM ────────────────────────────────────────────────────────
AE = T["aerial"]


def _affine():
    import numpy as np
    A, bu, bv = [], [], []
    for ll, (px, py) in AE["pairs"]:
        u, v = FR.from_ll(*ll)
        A.append([px, py, 1]); bu.append(u); bv.append(v)
    A = np.array(A)
    cu = np.linalg.lstsq(A, bu, rcond=None)[0]
    cv = np.linalg.lstsq(A, bv, rcond=None)[0]
    res = [math.hypot(A[i] @ cu - bu[i], A[i] @ cv - bv[i]) for i in range(len(bu))]
    return cu, cv, max(res)


AFF_U, AFF_V, AERIAL_RES = _affine()


def aerial(px, py):
    """un píxel de la aérea → metros del lote del juego"""
    return FIT(float(AFF_U @ [px, py, 1]), float(AFF_V @ [px, py, 1]))


def aerial_box(r):
    """un rectángulo de la aérea → (centro, largo en u, ancho en v, giro): la `box` que lo cubre"""
    x0, y0, x1, y1 = r
    sw, nw, se = aerial(x0, y1), aerial(x0, y0), aerial(x1, y1)
    du, dv = nw[0] - sw[0], nw[1] - sw[1]
    eu, ev = se[0] - sw[0], se[1] - sw[1]
    w, d = math.hypot(du, dv), math.hypot(eu, ev)
    c = aerial((x0 + x1) / 2, (y0 + y1) / 2)
    return c, w, d, math.degrees(math.atan2(dv, du))


# ── LAS ALTURAS ────────────────────────────────────────────────────────────────────────────────────────────
Z = {}
for name, cm in T["cameras"].items():
    if name.startswith("_"):
        continue
    cam = H.SVCamera(cm["ll"], cm["heading"], cm["tilt"], cm["fov"], (800, 600))
    gx, gy = cam.ground_point(*cm["foot"])
    nx, ny = gx - cam.E, gy - cam.N
    L = math.hypot(nx, ny)
    nx, ny = nx / L, ny / L
    for k, px in cm["marks"].items():
        r = cam.ray(*px)
        t = ((gx - cam.E) * nx + (gy - cam.N) * ny) / (r[0] * nx + r[1] * ny)
        Z[k] = r2(cam.cam_h + t * r[2])
Z["naveRise"] = r2(Z["naveRidge"] - Z["naveEave"])
Z["arcadeRise"] = r2(Z["arcadeRidge"] - Z["arcadeEave"])
Z["urgRise"] = r2(max(0.9, Z["urgRoofTop"] - Z["urgEave"] + 0.6))     # la cumbrera queda detrás de lo que la foto ve
for k, hv in T["heightsF"].items():
    if not k.startswith("_"):
        Z[k] = hv[0]


def z(v):
    return Z[v] if isinstance(v, str) else v


SRC_WORD = {"m": "medida con cámara", "f": "estimada de la foto", "a": "sólo de la aérea"}

# ── LOS EDIFICIOS ──────────────────────────────────────────────────────────────────────────────────────────
tiers, low, overhead = [], [], []


def arches_along(length, spec, edge):
    n = max(1, int(length / spec["everyM"]))
    z0, z1 = z(spec["z"][0]), z(spec["z"][1])
    return [{"edge": edge, "f": [r2((k + 0.2) / n), r2((k + 0.8) / n)], "z": [r2(z0), r2(z1)], "ink": spec["ink"], "shape": "arch"} for k in range(n)]


def note(e):
    s = e.get("_", "")
    src = SRC_WORD.get(e.get("src", ""), "")
    out = (s + (f" [altura {src}]" if src else "")).strip()
    if e.get("osm"):
        out += f" — OSM: {e['osm']}"
    return out


def bands_of(e, zt):
    out = []
    for a, b, ink in e.get("bands", []):
        a = z(a) / zt if isinstance(a, str) else a
        out.append([r2(a), r2(b), ink])
    return out


for e in T["elements"]:
    k = e["kind"]
    if k in ("box", "poly"):
        zr = e["z"]
        z0, z1 = (0.0, z(zr)) if not isinstance(zr, list) else (z(zr[0]), z(zr[1]))
        t = {"_": note(e)} if e.get("_") else {}
        if k == "box":
            (cu, cv), w, d, rot = aerial_box(e["px"])
            t.update({"box": [r2(w), r2(d)], "at": B(cu, cv), "rotDeg": r2(rot)})
            edge_len = {0: w, 1: d, 2: w, 3: d}
        else:
            pts = [aerial(*p) for p in e["px"]]
            t["poly"] = [B(*p) for p in pts]
            edge_len = {}
        t.update({"z": [r2(z0), r2(z1)], "wall": e["wall"], "cap": e["cap"]})
        if e.get("bands"):
            t["bands"] = bands_of(e, z1)
        if e.get("windows"):
            t["windows"] = {kk: vv for kk, vv in e["windows"].items() if not kk.startswith("_")}
        ops = list(e.get("openings", []))
        if e.get("arches"):
            ops += arches_along(edge_len[e["arches"]["edge"]], e["arches"], e["arches"]["edge"])
        if e.get("lunettes"):
            L = e["lunettes"]
            n = max(1, int(edge_len[L["edge"]] / L["everyM"]))
            zb = z(e["bands"][1][0])
            ops += [{"edge": L["edge"], "f": [r2((i + 0.25) / n), r2((i + 0.75) / n)], "z": [r2(zb + 0.15), r2(z1 - 0.12)], "ink": L["ink"], "shape": "arch"} for i in range(n)]
        if ops:
            t["openings"] = ops
        if e.get("roof"):
            R = e["roof"]
            t["roof"] = {"kind": R["kind"], "riseM": r2(z(R["rise"])), "ink": R["ink"], "ink2": R.get("ink2", R["ink"])}
            if R.get("axis"):
                t["roof"]["axis"] = R["axis"]
            if R.get("cross"):
                t["roof"]["cross"] = R["cross"]
        # UN NOMBRE EN EL TECHO SÓLO SOBRE UNA TAPA PLANA: sobre un techo de faldones el techo se pinta encima
        # y lo tapa (el de Urgencias, el del CEN-CINAI); ésos llevan su rótulo en la fachada (`decal`)
        if e.get("capText") and not e.get("roof"):
            if k == "box":
                at = B(cu, cv)
                wid = d
            else:
                cuv = (avg(*[p[0] for p in pts]), avg(*[p[1] for p in pts]))
                at, wid = B(*cuv), 0.7 * (max(p[1] for p in pts) - min(p[1] for p in pts))
            zcap = z1 + (z(e["roof"]["rise"]) if e.get("roof") else 0)
            t["capText"] = {"lines": e["capText"], "atM": at, "heightM": 1.6 if len(e["capText"][0]) > 9 else 1.9,
                            "maxWM": r2(max(4.0, wid * 0.85)), "ink": "srRoofText", "rotDeg": 90,
                            **({"zM": r2(zcap)} if e.get("roof") else {})}
        if e.get("signEdge") == "south":
            t["decal"] = {"edges": [3] if k == "box" else [len(e["px"]) - 4], "key": "srSign"}
        if e.get("decal"):
            t["decal"] = {"edges": [e["decal"]["edge"]], "key": e["decal"]["key"]}
        if e.get("sign") == "urg":
            t["decal"] = {"edges": [2], "key": "srUrg"}
        tiers.append(t)
        if e.get("stripes"):
            (cu, cv), w, d, rot = aerial_box(e["px"])
            n = e["stripes"]
            for i in range(n):
                dv = -d / 2 + d * (i + 0.5) / n
                ca, sa = math.cos(math.radians(rot)), math.sin(math.radians(rot))
                tiers.append({"box": [r2(w - 0.6), r2(d / n * 0.45)], "at": B(cu - sa * dv, cv + ca * dv), "rotDeg": r2(rot),
                              "z": [r2(z1), r2(z1 + 0.08)], "wall": "srSkyStripe", "cap": "srSkyStripe", "noShadow": True})
        if e.get("porch"):
            (cu, cv), w, d, rot = aerial_box(e["px"])
            ca, sa = math.cos(math.radians(rot)), math.sin(math.radians(rot))
            pu, pv = cu - ca * (w / 2 + 1.1), cv - sa * (w / 2 + 1.1)
            tiers.append({"box": [2.2, r2(d)], "at": B(pu, pv), "rotDeg": r2(rot), "z": [2.4, 2.6], "wall": "srRedTrim", "cap": "srZinc",
                          "_": "el corredor del pabellón crema, sobre sus postes"})
            for s in (-1, 1):
                tiers.append({"box": [0.18, 0.18], "at": B(pu - ca * 0.9 - sa * s * d * 0.45, pv - sa * 0.9 + ca * s * d * 0.45), "z": [0, 2.4], "wall": "srWhite", "cap": "srWhite"})
    elif k == "slab":
        (cu, cv), w, d, rot = aerial_box(e["px"])
        z0, z1 = z(e["z"][0]), z(e["z"][1])
        tiers.append({**({"_": note(e)} if e.get("_") else {}), "box": [r2(w), r2(d)], "at": B(cu, cv), "rotDeg": r2(rot),
                      "z": [r2(z0), r2(z1)], "wall": e["ink"], "cap": e["ink"]})
        ca, sa = math.cos(math.radians(rot)), math.sin(math.radians(rot))
        n = e.get("posts", 4)
        long_u = w >= d
        for i in range(n):
            f = -0.5 + (i + 0.5) / n
            du, dv = (w * f, 0) if long_u else (0, d * f)
            for s in ((-1, 1) if min(w, d) > 2.5 else (0,)):
                ou, ov = (du, dv + s * (d / 2 - 0.25)) if long_u else (du + s * (w / 2 - 0.25), dv)
                tiers.append({"box": [0.16, 0.16], "at": B(cu + ou * ca - ov * sa, cv + ou * sa + ov * ca), "z": [0, r2(z0)], "wall": "srPost", "cap": "srPost", "noShadow": True})
    elif k == "lawn":
        x0, y0, x1, y1 = e["px"]
        low.append({**({"_": e["_"]} if e.get("_") else {}), "poly": [B(*aerial(x0, y1)), B(*aerial(x1, y1)), B(*aerial(x1, y0)), B(*aerial(x0, y0))],
                    "z": [0, 0.025], "wall": e["ink"], "cap": e["ink"], "noShadow": True})
    elif k == "path":
        (a0, b0), (a1, b1) = (aerial(*p) for p in e["pts"])
        L = math.hypot(a1 - a0, b1 - b0)
        nu, nv = -(b1 - b0) / L * e["wM"] / 2, (a1 - a0) / L * e["wM"] / 2
        low.append({**({"_": e["_"]} if e.get("_") else {}), "poly": [B(a0 - nu, b0 - nv), B(a1 - nu, b1 - nv), B(a1 + nu, b1 + nv), B(a0 + nu, b0 + nv)],
                    "z": [0, 0.035], "wall": "srPath", "cap": "srPath", "noShadow": True})
    elif k == "shrubs":
        for i, p in enumerate(e["pts"]):
            low.append({**({"_": e["_"]} if i == 0 else {}), "disc": 0.9, "n": 9, "at": B(*aerial(*p)), "z": [0, 0.85], "wall": "srShrub", "cap": "srIxora"})
    elif k == "pedestal":
        tiers.append({"_": e["_"], "box": [0.7, 0.7], "at": B(*aerial(*e["at"])), "z": [0, 1.3], "wall": "srWhite", "cap": "srConcrete"})
    elif k == "benches":
        for i, p in enumerate(e["pts"]):
            low.append({**({"_": e["_"]} if i == 0 else {}), "box": [0.5, 1.8], "at": B(*aerial(*p)), "z": [0, 0.45], "wall": "srConcrete", "cap": "srConcreteTop"})
    elif k == "swing":
        cu, cv = aerial(*e["at"])
        for s in (-1, 1):
            tiers.append({**({"_": e["_"]} if s < 0 else {}), "box": [0.12, 0.12], "at": B(cu, cv + s * 1.2), "z": [0, 2.2], "wall": "srSwing", "cap": "srSwing", "noShadow": True})
        tiers.append({"box": [0.12, 2.5], "at": B(cu, cv), "z": [2.1, 2.22], "wall": "srSwing", "cap": "srSwing", "noShadow": True})
        for s in (-0.5, 0.5):
            tiers.append({"box": [0.3, 0.45], "at": B(cu, cv + s), "z": [0.45, 0.52], "wall": "srSwingSeat", "cap": "srSwingSeat", "noShadow": True})
    elif k == "flags":
        cu, cv = aerial(*e["at"])
        H_ = z("flagPole")
        for i, (inks, bands) in enumerate((
                ("srFlagGreen", [[0.5, 1, "srFlagWhite"]]),
                ("srFlagBlue", [[0.167, 0.333, "srFlagWhite"], [0.333, 0.667, "srFlagRed"], [0.667, 0.833, "srFlagWhite"]]),
                ("srFlagNavy", []))):
            pu = cu + (i - 1) * 2.6
            tiers.append({**({"_": note(e)} if i == 0 else {}), "box": [0.14, 0.14], "at": B(pu, cv), "z": [0, H_], "wall": "srPost", "cap": "srPost"})
            tiers.append({"box": [0.05, 1.6], "at": B(pu, cv - 0.85), "z": [r2(H_ - 1.15), r2(H_ - 0.1)], "wall": inks, "cap": inks, "noShadow": True, **({"bands": bands} if bands else {})})


# ── EL PARQUEO: el pasillo de OSM y los dos parqueos de la aérea ─────────────────────────────────────────────
def clip_rect(u0, v0, u1, v1):
    return [r2(max(0.0, min(u0, u1))), r2(max(0.0, min(v0, v1))), r2(min(LU, max(u0, u1))), r2(min(LV, max(v0, v1)))]


aisle = [lot_ll(*ll) for ll in OSM[str(OSMI["aisle"])]["ll"]]
AISLE_W = next(e for e in T["elements"] if e["kind"] == "aisle")["wM"]
drive = []
# los tramos del pasillo: rectángulos alineados al lote (el pasillo de OSM corre a escuadra con la cuadra)
seg_pts = [aisle[0]] + [p for i, p in enumerate(aisle[1:-1], 1) if abs(p[0] - aisle[i - 1][0]) > 1.5 or abs(p[1] - aisle[i - 1][1]) > 1.5] + [aisle[-1]]
for i, ((ua, va), (ub, vb)) in enumerate(zip(seg_pts, seg_pts[1:])):
    h = AISLE_W / 2
    if abs(ub - ua) >= abs(vb - va):           # corre a lo largo de u
        uc = avg(va, vb)
        rect = clip_rect(min(ua, ub) - h, uc - h, max(ua, ub) + h, uc + h)
    else:
        uc = avg(ua, ub)
        rect = clip_rect(uc - h, min(va, vb) - h, uc + h, max(va, vb) + h)
    if rect[2] - rect[0] > 0.5 and rect[3] - rect[1] > 0.5:
        drive.append({"id": f"pasillo{i}", "rectM": rect})
for e in T["elements"]:
    if e["kind"] == "drive":
        x0, y0, x1, y1 = e["px"]
        (ua, va), (ub, vb) = aerial(x0, y1), aerial(x1, y0)
        drive.append({"id": e["id"], "rectM": clip_rect(ua, va, ub, vb)})
# la boca y el portón: donde el pasillo de OSM toca Calle 13
GATE_U = r2(aisle[0][0])
GATE_HALF = 3.0
mouths = [{"id": "c13", "street": "Calle 13", "fromM": r2(GATE_U - GATE_HALF), "toM": r2(GATE_U + GATE_HALF)}]
gates = [{"id": "c13", "mouth": "c13", "kind": "ccssSwing"}]
for t in drive:
    if t["id"] == "pasillo0":
        t["rectM"][0], t["rectM"][2] = r2(GATE_U - GATE_HALF), r2(GATE_U + GATE_HALF)
        t["rectM"][1] = 0.0
        t["_"] = "el pasillo entra por el portón: la boca y el primer tramo tienen el mismo ancho"
for t in drive:
    u0, v0, u1, v1 = t["rectM"]
    low.append({"poly": [B(u0, v0), B(u1, v0), B(u1, v1), B(u0, v1)], "z": [0, 0.02], "wall": "srAsphalt", "cap": "srAsphalt", "noShadow": True,
                **({"_": "el asfalto del parqueo y su pasillo: lo que se maneja (`drive`, bulevar)"} if t is drive[0] else {})})

# ── EL CERCO ─────────────────────────────────────────────────────────────────────────────────────────────────
WALL_T, INSET = 0.25, 0.25
SIDES = {"c13": ((INSET, 0.0), (INSET, LU), "v"), "paseo": ((0.0, INSET), (LV, INSET), "u"),
         "av2": ((0.0, LU - INSET), (LV, LU - INSET), "u"), "c9": ((LV - INSET, 0.0), (LV - INSET, LU), "v")}
Z_WALL = r2(avg(Z["pWallTop"], Z["c13WallTop"]))
Z_FENCE = Z["fenceTop"]
runs = [r for r in T["walls"]["runs"]]
# el Paseo: bloque hasta pasada la nave, mural de ahí a Calle 9 (u09 contra u05–u07)
runs = [r for r in runs if r["side"] != "paseo"] + [{"side": "paseo", "from": 0.0, "to": 0.27, "kind": "block"}, {"side": "paseo", "from": 0.27, "to": 1.0, "kind": "mural"}]


def side_uv(side, f):
    (a, b), (c, d), axis = SIDES[side]
    if axis == "v":          # corre a lo largo de u: (v fija, u)
        return (b + (d - b) * f, a)
    return (b, a + (c - a) * f)


def wall_piece(side, f0, f1, kind, first):
    (u0, v0), (u1, v1) = side_uv(side, f0), side_uv(side, f1)
    L = math.hypot(u1 - u0, v1 - v0)
    if L < 0.4:
        return
    nu, nv = -(v1 - v0) / L * WALL_T / 2, (u1 - u0) / L * WALL_T / 2
    poly = [B(u0 - nu, v0 - nv), B(u1 - nu, v1 - nv), B(u1 + nu, v1 + nv), B(u0 + nu, v0 + nv)]
    if kind == "mesh":
        tiers.append({**({"_": "la malla del CEN-CINAI: zócalo, postes y el pasamanos (u12–u14); la malla misma no se dibuja, se ve a través"} if first else {}),
                      "poly": poly, "z": [0, 0.35], "wall": "srConcrete", "cap": "srConcreteTop"})
        n = max(1, int(L / 3.0))
        for i in range(n + 1):
            f = i / n
            tiers.append({"box": [0.1, 0.1], "at": B(u0 + (u1 - u0) * f, v0 + (v1 - v0) * f), "z": [0, 2.1], "wall": "srMeshPost", "cap": "srMeshPost", "noShadow": True})
        tiers.append({"poly": poly, "z": [2.0, 2.08], "wall": "srMeshPost", "cap": "srMeshPost", "noShadow": True})
        return
    t = {"poly": poly, "z": [0, Z_WALL], "cap": "srCoping"}
    if kind == "block":
        t.update({"wall": "srWhite", "bands": [[0.9, 1, "srBlue"]], "windows": {"z": [0, Z_WALL], "wM": 0.32, "everyM": 3.0, "ink": "srBlue"}})
    elif kind == "mural":
        t.update({"wall": "mural", "bands": [[0.9, 1, "srBlue"]]})
    elif kind == "old":
        t.update({"wall": "srOldConcrete", "cap": "srOldConcreteTop", "windows": {"z": [0, Z_WALL], "wM": 0.4, "everyM": 3.4, "ink": "srOldConcreteDark"}})
    if first:
        t["_"] = (f"EL CERCO: muro de {Z_WALL} m (medido en el Paseo y en Calle 13) con la malla azul y la concertina encima hasta {Z_FENCE} m; "
                  "el del Paseo lleva el MURAL en paños de color (no se copia la obra), el de Avenida 2 al medio es el concreto viejo")
    tiers.append(t)
    if kind in ("block", "mural"):
        n = max(1, int(L / 4.0))
        for i in range(n + 1):
            f = i / n
            tiers.append({"box": [0.1, 0.1], "at": B(u0 + (u1 - u0) * f, v0 + (v1 - v0) * f), "z": [Z_WALL, Z_FENCE], "wall": "srBlue", "cap": "srBlue", "noShadow": True})
        tiers.append({"poly": poly, "z": [r2(Z_FENCE - 0.1), Z_FENCE], "wall": "srBlue", "cap": "srBlue", "noShadow": True})


first = True
for r in runs:
    f0, f1 = r["from"], r["to"]
    if r.get("gate"):
        g0, g1 = (GATE_U - GATE_HALF) / LU, (GATE_U + GATE_HALF) / LU
        wall_piece(r["side"], f0, max(f0, g0), r["kind"], first)
        wall_piece(r["side"], min(f1, g1), f1, r["kind"], False)
    else:
        wall_piece(r["side"], f0, f1, r["kind"], first)
    first = False

body = {
    "_note": "LA CLÍNICA SAN RAFAEL (CCSS) Y EL CEN-CINAI: la propiedad de OSM, la aérea registrada contra ella, la cuadra real ajustada al lote del juego y las alturas medidas con la cámara de cada vista de calle donde la hubo. Receta de `tools/gen_sanrafael_body.py` con el calco de `tools/sanrafael_trace.json`.",
    "perspective": True,
    "tiers": tiers, "low": low, "placeM": [0, 0],
    "trees": [{"atM": B(*aerial(*t["at"])), "k": t["k"], "s": t["s"], **({"_": t["_"]} if "_" in t else {})} for t in T["trees"]],
    "ground": {"polyM": [B(-0.3, -0.3), B(LU + 0.3, -0.3), B(LU + 0.3, LV + 0.3), B(-0.3, LV + 0.3)], "ink": "srGrass",
               "_": "la grama de la cuadra, por debajo de las aceras"},
}

# ── las pruebas que se pueden hacer sin pintar ───────────────────────────────────────────────────────────────
if AERIAL_RES > 1.5:
    raise SystemExit(f"[sanrafael] la aérea no casa con la propiedad de OSM: residuo {AERIAL_RES:.2f} m")
if not (0.8 < FIT.su < 1.0 and 0.8 < FIT.sv < 1.0):
    raise SystemExit(f"[sanrafael] la afín del juego encoge {FIT.su:.3f} x {FIT.sv:.3f}: la propiedad o el lote están mal medidos")
for t in tiers + low:
    for u, v in (t.get("poly") or []):
        if not (abs(u) < LU / 2 + abs(FR.slope) * LV / 2 + 1.0 and abs(v) < LV / 2 + 1.0):   # el lote es un paralelogramo
            raise SystemExit(f"[sanrafael] un bloque se sale del lote: {t.get('_', '')[:60]} ({u}, {v})")
if not (4 < GATE_U < LU - 4):
    raise SystemExit(f"[sanrafael] el portón cae en u {GATE_U}: el pasillo de OSM ya no toca Calle 13 donde se esperaba")

MEASURES = {k: v for k, v in Z.items() if k in ("urgEave", "urgBandBottom", "urgCanopyTop", "arcadeEave", "arcadeRidge", "naveEave", "naveRidge", "annexTop", "pWallTop", "c13WallTop", "fenceTop", "gateTop")}


def overlay():
    from PIL import Image, ImageDraw
    import numpy as np
    base = os.path.join(ROOT, "logs", "sanrafael")
    im = Image.open(os.path.join(base, AE["image"])).convert("RGB")
    d = ImageDraw.Draw(im)
    # la inversa de la afín de la aérea: metros del lote real → píxel
    M = np.array([[AFF_U[0], AFF_U[1]], [AFF_V[0], AFF_V[1]]])
    Mi = np.linalg.inv(M)

    def to_px(u, v):
        x, y = Mi @ np.array([u - AFF_U[2], v - AFF_V[2]])
        return float(x), float(y)
    for k, w in OSM.items():
        pts = [to_px(*FR.from_ll(*ll)) for ll in w["ll"]]
        if w["tags"].get("highway"):
            d.line(pts, fill=(255, 0, 255), width=3)
        else:
            d.polygon(pts, outline=(255, 230, 0) if w["tags"].get("building") else (0, 255, 255), width=3)
    for e in T["elements"]:
        if "px" in e and e["kind"] != "poly":
            d.rectangle(e["px"], outline=(255, 90, 0), width=2)
            d.text((e["px"][0] + 3, e["px"][1] + 3), e["id"], fill=(255, 90, 0))
        elif e["kind"] == "poly":
            d.polygon([tuple(p) for p in e["px"]], outline=(255, 90, 0), width=2)
    for t in T["trees"]:
        x, y = t["at"]
        d.ellipse([x - 14, y - 14, x + 14, y + 14], outline=(0, 255, 0), width=3)
    im.save(os.path.join(base, "trace-aereo.png"))
    for name, cm in T["cameras"].items():
        cam = H.SVCamera(cm["ll"], cm["heading"], cm["tilt"], cm["fov"], (800, 600))
        rings = {k: w["ll"] for k, w in OSM.items() if w["tags"].get("building")}
        marks = [(*cm["foot"], "pie")] + [(*px, f"{k} {Z[k]} m") for k, px in cm["marks"].items()]
        src = os.path.join(base, f"{cm.get('image', name)}.jpg")
        H.overlay(src, os.path.join(base, f"trace-{name}.png"), cam, rings, marks, None, name)
    print("[sanrafael] overlay -> logs/sanrafael/trace-*.png")


def write(text, key, spec):
    line = f'    "{key}": ' + json.dumps(spec, ensure_ascii=False) + ","
    pat = r'^    "' + re.escape(key) + r'": \{.*\},$'
    if re.search(pat, text, flags=re.M):
        new, n = re.subn(pat, lambda m: line, text, count=1, flags=re.M)
    else:
        new, n = re.subn(r'^(    "utn": \{)', lambda m: line + "\n" + m.group(1), text, count=1, flags=re.M)
    assert n == 1, f"no encontré dónde va bodies.{key}"
    return new


if __name__ == "__main__":
    # como `gen_matadero_body.py`: un generador de un asset del juego, no un cruce del builder (`tests/test_game_root.py`)
    path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "src", "assets", "world-props.json")
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    text = write(text, "sanrafael", body)
    json.loads(text)
    if "--check" not in sys.argv:
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(text)
        # el piso manejable, la boca y el portón salen de OSM y de la aérea: el lote los lleva escritos
        P["drive"], P["mouths"], P["gates"] = drive, mouths, gates
        with open(HIST_PATH, "w", encoding="utf-8") as fh:
            json.dump(HIST, fh, ensure_ascii=False, indent=2)
            fh.write("\n")
    if "--overlay" in sys.argv:
        overlay()
    print(f"[sanrafael] {len(tiers)} bloques, {len(low)} en el piso, {len(body['trees'])} árboles; afín del juego {FIT.su:.3f} x {FIT.sv:.3f}; "
          f"aérea a {AERIAL_RES:.2f} m de OSM; portón en u {GATE_U}; {len(drive)} tramos manejables; medidas {json.dumps(MEASURES)}")
