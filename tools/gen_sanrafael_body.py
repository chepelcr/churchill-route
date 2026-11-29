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


# ── LA AÉREA AL REVÉS: metros del lote del juego → píxel de la aérea ───────────────────────────────────────────
import numpy as np  # noqa: E402
_MI = np.linalg.inv(np.array([[AFF_U[0], AFF_U[1]], [AFF_V[0], AFF_V[1]]]))


def to_px(U, V):
    u, v = FIT.u0 + (U - FIT.U0) / FIT.su, FIT.v0 + (V - FIT.V0) / FIT.sv
    x, y = _MI @ np.array([u - AFF_U[2], v - AFF_V[2]])
    return float(x), float(y)


# ── LA PLANTA EN PÍXELES: lo que ocupa cada edificio, para que nada se monte encima de otra cosa ─────────────────
# UN EDIFICIO NO SE PISA CON OTRO. Antes cada caja se calcaba por su cuenta y se montaban: el pasillo de la
# administración atravesaba el pabellón blanco (116 m²), los pabellones del patio se cruzaban con sus pasillos y
# el muro del Paseo corría por dentro del edificio del rótulo. Así se veían «superpuestos» y no a la altura del
# piso. Cada huella se rasteriza aquí, sobre la aérea, y el generador se niega a escribir dos que se pisen; los
# pasillos techados y el piso manejable se RECORTAN contra lo que hay, en vez de pasar por dentro.
AW, AH = 2000, 1500
OCC = np.zeros((AH, AW), bool)
FOOTS = []


def rast(pts):
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    x0, y0 = int(math.floor(min(xs))), int(math.floor(min(ys)))
    x1, y1 = int(math.ceil(max(xs))), int(math.ceil(max(ys)))
    m = np.zeros((max(1, y1 - y0), max(1, x1 - x0)), bool)
    n = len(pts)
    for r in range(y1 - y0):
        yc, cr = y0 + r + 0.5, []
        for i in range(n):
            (ax, ay), (bx, by) = pts[i], pts[(i + 1) % n]
            if (ay <= yc) != (by <= yc):
                cr.append(ax + (yc - ay) * (bx - ax) / (by - ay))
        cr.sort()
        for a, b in zip(cr[0::2], cr[1::2]):
            m[r, int(round(a - x0)):int(round(b - x0))] = True
    return x0, y0, m


def rect_pts(r):
    x0, y0, x1, y1 = r
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def add_foot(name, pts):
    x0, y0, m = rast(pts)
    FOOTS.append((name, x0, y0, m))
    OCC[y0:y0 + m.shape[0], x0:x0 + m.shape[1]] |= m


def overlaps():
    out = []
    for i in range(len(FOOTS)):
        na, ax, ay, ma = FOOTS[i]
        for j in range(i + 1, len(FOOTS)):
            nb, bx, by, mb = FOOTS[j]
            x0, y0 = max(ax, bx), max(ay, by)
            x1, y1 = min(ax + ma.shape[1], bx + mb.shape[1]), min(ay + ma.shape[0], by + mb.shape[0])
            if x1 <= x0 or y1 <= y0:
                continue
            k = int((ma[y0 - ay:y1 - ay, x0 - ax:x1 - ax] & mb[y0 - by:y1 - by, x0 - bx:x1 - bx]).sum())
            if k > 20:                       # 20 px de la aérea son 0,2 m²: lo que deja el redondeo de una arista
                out.append((na, nb, k))
    return out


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
    if isinstance(v, list):                  # el promedio de dos medidas que tocan la misma pieza
        return r2(avg(*[z(x) for x in v]))
    return Z[v] if isinstance(v, str) else v


SRC_WORD = {"m": "medida con cámara", "f": "estimada de la foto", "a": "sólo de la aérea"}

# ── LOS EDIFICIOS ──────────────────────────────────────────────────────────────────────────────────────────
tiers, low, ground_extra = [], [], []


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


def solid(e, foot, z0, z1, edge_len, n_edges, top_extra=None):
    """las paredes de un edificio sobre su huella (`foot`: las llaves `box`/`at`/`rotDeg` o `poly`), con sus bandas,
    ventanas y vanos en metros absolutos. Uno de DOS PISOS (`floors: 2`) se parte en planta baja y piso de arriba,
    como la Municipalidad: el bloque entero, del piso al alero, le pintaba encima a todo lo bajo que se le arrima
    (los pasillos, el cuerpo de la unión); partido, lo bajo queda entre los dos"""
    bands = [(z(a) if isinstance(a, str) else z0 + a * (z1 - z0), z(b) if isinstance(b, str) else z0 + b * (z1 - z0), ink)
             for a, b, ink in e.get("bands", [])]
    ops = [dict(o) for o in e.get("openings", [])]
    for o in ops:
        if "py" in o:                        # un vano medido en píxeles de la aérea a lo largo de su arista
            o.pop("py")
    if e.get("arches"):
        ops += arches_along(edge_len[e["arches"]["edge"]], e["arches"], e["arches"]["edge"])
    if e.get("lunettes"):
        Lu = e["lunettes"]
        n = max(1, int(edge_len[Lu["edge"]] / Lu["everyM"]))
        zb = bands[1][0]
        ops += [{"edge": Lu["edge"], "f": [r2((i + 0.25) / n), r2((i + 0.75) / n)], "z": [r2(zb + 0.15), r2(z1 - 0.12)], "ink": Lu["ink"], "shape": "arch"} for i in range(n)]
    W = {k: v for k, v in e.get("windows", {}).items() if not k.startswith("_")} if e.get("windows") else None
    floors = [(z0, z1)]
    if e.get("floors") == 2:
        zf = r2(z0 + (z1 - z0) / 2)
        floors = [(z0, zf), (zf, z1)]
    out = []
    for k, (a, b) in enumerate(floors):
        last = k == len(floors) - 1
        t = {**({"_": note(e)} if k == 0 and e.get("_") else {}), **foot, "z": [r2(a), r2(b)], "wall": e["wall"], "cap": e["cap"]}
        bb = [[r2((max(a, p) - a) / (b - a)), r2((min(b, q) - a) / (b - a)), ink] for p, q, ink in bands if min(b, q) - max(a, p) > 0.02]
        if bb:
            t["bands"] = bb
        if W and min(b, W["z"][1]) - max(a, W["z"][0]) > 0.4:
            t["windows"] = {**W, "z": [r2(max(a, W["z"][0])), r2(min(b, W["z"][1]))]}
        oo = [{**o, "z": [r2(max(a, o["z"][0])), r2(min(b, o["z"][1]))]} for o in ops if min(b, o["z"][1]) - max(a, o["z"][0]) > 0.3]
        if oo:
            t["openings"] = oo
        if len(floors) > 1 and not last:
            t["sortM"] = r2(a + (b - a) * 0.45)
        if last:
            if e.get("roof"):
                R = e["roof"]
                t["roof"] = {"kind": R["kind"], "riseM": r2(z(R["rise"])), "ink": R["ink"], "ink2": R.get("ink2", R["ink"])}
                for kk in ("axis", "cross"):
                    if R.get(kk):
                        t["roof"][kk] = R[kk]
            if e.get("decal"):
                t["decal"] = {"edges": [e["decal"]["edge"]], "key": e["decal"]["key"]}
            if top_extra:
                t.update(top_extra)
        out.append(t)
    return out


def box_foot(px):
    (cu, cv), w, d, rot = aerial_box(px)
    return {"box": [r2(w), r2(d)], "at": B(cu, cv), "rotDeg": r2(rot)}, {0: w, 1: d, 2: w, 3: d}, (cu, cv, w, d, rot)


def lbody(e):
    """UNA L CON UN SOLO TECHO (`kind: lbody`): dos brazos del mismo ancho que salen de una esquina, cada uno a
    cuatro aguas con faldón en su punta, limatesa en la esquina de afuera y limahoya en la de adentro. Las caras
    del techo son `facet` (un plano por cara, cada vértice a su altura): con dos cajas con `roof` la cumbrera de la
    arcada corría ATRAVESADA y salía un hastial de 13 m de alto a lo largo del Paseo"""
    cx, cy = e["corner"]
    w = e["w"]
    E_, R_ = z(e["eave"]), z(e["rise"])
    T_ = E_ + R_
    yE, xE = e["vEnd"], e["hEnd"]
    sy, sx = (1 if yE > cy else -1), (1 if xE > cx else -1)
    xi, yi, xc, yc = cx + sx * w, cy + sy * w, cx + sx * w / 2, cy + sy * w / 2
    yr, xr = yE - sy * w / 2, xE - sx * w / 2
    armV = (min(cx, xi), min(cy, yE), max(cx, xi), max(cy, yE))
    armH = (min(xi, xE), min(cy, yi), max(xi, xE), max(cy, yi))
    for name, r, spec in (("V", armV, e["armV"]), ("H", armH, e["armH"])):
        foot, el, (cu, cv, w_, d_, rot) = box_foot(r)
        sp = {**spec, "cap": e["roofInk"]}
        if name == "V" and e.get("_"):
            sp["_"] = e["_"]
            sp["src"], sp["osm"] = e.get("src"), e.get("osm")
        if spec.get("openings"):
            ops = []
            for o in spec["openings"]:
                o = dict(o)
                if "py" in o:                # a lo largo de la arista del este, de norte a sur
                    o["f"] = [r2((o["py"][0] - r[1]) / (r[3] - r[1])), r2((o["py"][1] - r[1]) / (r[3] - r[1]))]
                ops.append(o)
            sp["openings"] = ops
        tiers.extend(solid(sp, foot, 0.0, E_, el, 4))
        add_foot(f"{e['id']}{name}", rect_pts(r))

    def P(x, y, zz):
        return [*B(*aerial(x, y)), r2(zz)]
    faces = [
        [(cx, cy, E_), (cx, yE, E_), (xc, yr, T_), (xc, yc, T_)],          # el brazo largo de la esquina, cara de afuera
        [(xi, yi, E_), (xc, yc, T_), (xc, yr, T_), (xi, yE, E_)],          # …y la de adentro, hasta la limahoya
        [(cx, yE, E_), (xi, yE, E_), (xc, yr, T_)],                        # su faldón de la punta
        [(cx, cy, E_), (xc, yc, T_), (xr, yc, T_), (xE, cy, E_)],          # el otro brazo, cara de afuera
        [(xi, yi, E_), (xE, yi, E_), (xr, yc, T_), (xc, yc, T_)],          # …y la de adentro
        [(xE, cy, E_), (xE, yi, E_), (xr, yc, T_)],                        # su faldón
    ]
    for k, f in enumerate(faces):
        tiers.append({**({"_": f"el techo de la L: seis caras, alero a {E_} m y cumbrera a {r2(T_)} m"} if k == 0 else {}),
                      "facet": [P(*p) for p in f], "ink": e["roofInk"], "ink2": e["roofInk2"]})


def ground_rect(r, ink, note_=None):
    x0, y0, x1, y1 = r
    ground_extra.append({**({"_": note_} if note_ else {}), "polyM": [B(*aerial(x0, y1)), B(*aerial(x1, y1)), B(*aerial(x1, y0)), B(*aerial(x0, y0))], "ink": ink})


ELS = [e for e in T["elements"] if not e["id"].startswith("_")]
PORCH_CUTS = []        # (lado, f0, f1): donde un portal abre el cerco de enfrente
for e in ELS:
    k = e["kind"]
    if k == "lbody":
        lbody(e)
    elif k in ("box", "poly"):
        zr = e["z"]
        z0, z1 = (0.0, z(zr)) if not isinstance(zr, list) else (z(zr[0]), z(zr[1]))
        top = {}
        if k == "box":
            foot, edge_len, (cu, cv, w, d, rot) = box_foot(e["px"])
            pts_px = rect_pts(e["px"])
        else:
            pts = [aerial(*p) for p in e["px"]]
            foot, edge_len = {"poly": [B(*p) for p in pts]}, {}
            pts_px = [tuple(p) for p in e["px"]]
        # UN NOMBRE EN EL TECHO SÓLO SOBRE UNA TAPA PLANA: sobre un techo de faldones el techo se pinta encima
        # y lo tapa (el de Urgencias, el del CEN-CINAI); ésos llevan su rótulo en la fachada (`decal`)
        if e.get("capText") and not e.get("roof"):
            if k == "box":
                at, wid = B(cu, cv), d
            else:
                cuv = (avg(*[p[0] for p in pts]), avg(*[p[1] for p in pts]))
                at, wid = B(*cuv), 0.7 * (max(p[1] for p in pts) - min(p[1] for p in pts))
            top["capText"] = {"lines": e["capText"], "atM": at, "heightM": 1.6 if len(e["capText"][0]) > 9 else 1.9,
                              "maxWM": r2(max(4.0, wid * 0.85)), "ink": "srRoofText", "rotDeg": 90}
        if e.get("signEdge") == "south":
            top["decal"] = {"edges": [3] if k == "box" else [len(e["px"]) - 4], "key": "srSign"}
        tiers.extend(solid(e, foot, z0, z1, edge_len, len(pts_px), top))
        if z1 > 1.2:
            add_foot(e["id"], pts_px)
        if e.get("stripes"):
            n = e["stripes"]
            ca, sa = math.cos(math.radians(rot)), math.sin(math.radians(rot))
            for i in range(n):
                du = -w / 2 + w * (i + 0.5) / n          # las franjas corren de este a oeste, apiladas de sur a norte
                tiers.append({"box": [r2(w / n * 0.45), r2(d - 0.6)], "at": B(cu + ca * du, cv + sa * du), "rotDeg": r2(rot),
                              "z": [r2(z1), r2(z1 + 0.08)], "wall": "srSkyStripe", "cap": "srSkyStripe", "noShadow": True})
        if e.get("porch"):
            ca, sa = math.cos(math.radians(rot)), math.sin(math.radians(rot))
            pu, pv = cu - ca * (w / 2 + 1.1), cv - sa * (w / 2 + 1.1)
            tiers.append({"box": [2.2, r2(d)], "at": B(pu, pv), "rotDeg": r2(rot), "z": [2.4, 2.6], "wall": "srRedTrim", "cap": "srZinc",
                          "_": "el corredor del pabellón crema, sobre sus postes"})
            for s in (-1, 1):
                tiers.append({"box": [0.2, 0.2], "at": B(pu - ca * 0.9 - sa * s * d * 0.45, pv - sa * 0.9 + ca * s * d * 0.45), "z": [0, 2.4], "wall": "srPost", "cap": "srPost"})
    elif k == "vault":
        # UN TECHO REDONDEADO SOBRE PALOS DE METAL (la entrada del CEN-CINAI): la lámina en arco de norte a sur, hecha de
        # tiras planas (`facet`), cada una a lo largo del este-oeste, de la pared del edificio hasta la ACERA. Cada tira
        # lleva su propio tono (`srVault0…7`, claro en la cresta): con la luz de dos caras se leía como dos triángulos.
        # Abajo, los palos y el piso de concreto que llega a la acera; nada de concreto arriba. La malla se abre (`CUTS`)
        x0, y0, x1, y1 = e["px"]
        ym = (y0 + y1) / 2
        x0 = to_px(aerial(x0, ym)[0], -0.3)[0]          # hasta debajo del borde de la acera
        zs, rise, n = e["springM"], e["riseM"], len(e["inks"])
        zt = lambda t: r2(zs + rise * math.sin(math.pi * t))
        for i in range(n):
            ta, tb = i / n, (i + 1) / n
            ya, yb = y1 + (y0 - y1) * ta, y1 + (y0 - y1) * tb        # de sur a norte
            tiers.append({**({"_": note(e)} if i == 0 else {}),
                          "facet": [[*B(*aerial(x0, ya)), zt(ta)], [*B(*aerial(x1, ya)), zt(ta)], [*B(*aerial(x1, yb)), zt(tb)], [*B(*aerial(x0, yb)), zt(tb)]],
                          "ink": e["inks"][i], "ink2": e["inks"][i], "seam": False})
        ground_rect((x0, y0, x1, y1), "srPath", "el piso de concreto de la entrada, de la acera a la puerta")
        for px_, py_ in ((x0 + 4, y0 + 1.5), (x0 + 4, y1 - 1.5), (x1 - 2, y0 + 1.5), (x1 - 2, y1 - 1.5)):
            tiers.append({"box": [0.12, 0.12], "at": B(*aerial(px_, py_)), "z": [0, zs], "wall": e["postInk"], "cap": e["postInk"]})
        ua, ub = aerial(x0, y1)[0], aerial(x0, y0)[0]
        PORCH_CUTS.append((e["side"], min(ua, ub) / LU, max(ua, ub) / LU))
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
                tiers.append({"box": [0.2, 0.2], "at": B(cu + ou * ca - ov * sa, cv + ou * sa + ov * ca), "z": [0, r2(z0)], "wall": "srPost", "cap": "srPost"})


# ── LOS PASILLOS TECHADOS: de pared a pared, recortados contra lo que ya está parado ────────────────────────────
# UN PASILLO TECHADO ES PISO, POSTES Y LÁMINA. Era una losa suelta a 2,6 m con postes de 16 cm sin sombra: desde
# arriba se leía como una tabla blanca flotando, y atravesaba los edificios que unía. Ahora el calco lo traza de
# punta a punta y aquí se parte donde hay un edificio: cada tramo libre lleva su piso de concreto (en el piso del
# lote, bajo todo), sus postes a los dos lados, con sombra, y su lámina, y llega justo a la pared que une
WALK_Z = (2.75, 2.9)
WALK_POST = 3.0
for e in [e for e in ELS if e["kind"] == "walk"]:
    x0, y0, x1, y1 = e["px"]
    along_x = (x1 - x0) >= (y1 - y0)
    if along_x:
        busy = OCC[y0 + 2:y1 - 2, x0:x1].any(axis=0)
    else:
        busy = OCC[y0:y1, x0 + 2:x1 - 2].any(axis=1)
    runs, s0 = [], None
    for i, b in enumerate(list(busy) + [True]):
        if not b and s0 is None:
            s0 = i
        elif b and s0 is not None:
            if i - s0 >= 15:
                runs.append((s0, i))
            s0 = None
    first = True
    for a, b in runs:
        r = (x0 + a, y0, x0 + b, y1) if along_x else (x0, y0 + a, x1, y0 + b)
        ground_rect(r, "srPath", note(e) + " — su piso de concreto" if first else None)
        (cu, cv), w, d, rot = aerial_box(r)
        tiers.append({**({"_": note(e)} if first else {}), "box": [r2(w + (0 if along_x else 0.3)), r2(d + (0.3 if along_x else 0))], "at": B(cu, cv), "rotDeg": r2(rot),
                      "z": list(WALK_Z), "wall": e["ink"], "cap": e["ink"]})
        L_, Wd = (d, w) if along_x else (w, d)
        n = max(1, int(round(L_ / WALK_POST)))
        ca, sa = math.cos(math.radians(rot)), math.sin(math.radians(rot))
        for i in range(n + 1):
            f = -0.5 + i / n
            for s in (-1, 1):
                if along_x:
                    ou, ov = s * (Wd / 2 - 0.2), f * (L_ - 0.4)
                else:
                    ou, ov = f * (L_ - 0.4), s * (Wd / 2 - 0.2)
                tiers.append({"box": [0.2, 0.2], "at": B(cu + ou * ca - ov * sa, cv + ou * sa + ov * ca), "z": [0, WALK_Z[0]], "wall": "srPost", "cap": "srPost"})
        first = False

for e in ELS:
    k = e["kind"]
    if k == "lawn":
        ground_rect(e["px"], e["ink"], e.get("_"))
    elif k == "court":
        x0, y0, x1, y1 = e["px"]
        ground_rect(e["px"], "srCourt", e["_"])
        lw = 1.2                                     # las rayas: 12 cm
        xm, ym = (x0 + x1) / 2, (y0 + y1) / 2
        for r in ((x0 + 6, y0 + 6, x1 - 6, y0 + 6 + lw), (x0 + 6, y1 - 6 - lw, x1 - 6, y1 - 6), (x0 + 6, y0 + 6, x0 + 6 + lw, y1 - 6),
                  (x1 - 6 - lw, y0 + 6, x1 - 6, y1 - 6), (x0 + 6, ym - lw / 2, x1 - 6, ym + lw / 2)):
            ground_rect(r, "srCourtLine")
        for yk in (y0 + 6, y1 - 6 - 58):              # las dos llaves de baloncesto, de 4,9 x 5,8 m
            ground_rect((xm - 24.5, yk, xm + 24.5, yk + 58), "srCourtKey")
        ring = [(xm + 18 * math.cos(a * math.pi / 8), ym + 18 * math.sin(a * math.pi / 8)) for a in range(16)]
        ground_extra.append({"polyM": [B(*aerial(*p)) for p in ring], "ink": "srCourtKey"})
    elif k == "path":
        (a0, b0), (a1, b1) = (aerial(*p) for p in e["pts"])
        L = math.hypot(a1 - a0, b1 - b0)
        nu, nv = -(b1 - b0) / L * e["wM"] / 2, (a1 - a0) / L * e["wM"] / 2
        ground_extra.append({**({"_": e["_"]} if e.get("_") else {}), "polyM": [B(a0 - nu, b0 - nv), B(a1 - nu, b1 - nv), B(a1 + nu, b1 + nv), B(a0 + nu, b0 + nv)], "ink": "srPath"})
    elif k == "shrubs":
        kept = [p for p in e["pts"] if not OCC[int(p[1]), int(p[0])]]
        for i, p in enumerate(kept):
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


# ── EL PARQUEO: el pasillo de OSM, los parqueos de la aérea y la salida a Avenida 2 ────────────────────────────
def clip_rect(u0, v0, u1, v1):
    return [r2(max(0.0, min(u0, u1))), r2(max(0.0, min(v0, v1))), r2(min(LU, max(u0, u1))), r2(min(LV, max(v0, v1)))]


def largest_free(sub, min_side):
    """el rectángulo más grande sin edificios dentro de `sub` (el método del histograma), con sus dos lados de al
    menos `min_side` px: (x0, y0, x1, y1) relativo a `sub`, o None"""
    h, w = sub.shape
    hist = np.zeros(w, int)
    best, out = 0, None
    for y in range(h):
        hist = np.where(sub[y], 0, hist + 1)
        stack = []
        for x in range(w + 1):
            cur = hist[x] if x < w else 0
            start = x
            while stack and stack[-1][1] >= cur:
                sx, sh = stack.pop()
                wd = x - sx
                if sh >= min_side and wd >= min_side and sh * wd > best:
                    best, out = sh * wd, (sx, y - sh + 1, x, y + 1)
                start = sx
            stack.append((start, cur))
    return out


def clear_of_buildings(rect, keep_u=False):
    """LO QUE SE MANEJA NO PASA POR DENTRO DE UN EDIFICIO: el pasillo de OSM corre pegado al bloque verde oscuro y
    con su ancho de carril se le metía 3 m. El piso manejable se queda con el rectángulo libre más grande que cabe en
    el tramo, a 0,2 m de toda pared. `keep_u`: el tramo de la boca no se toca (el portón mide lo que mide)"""
    u0, v0, u1, v1 = rect
    xs, ys = zip(*[to_px(u, v) for u in (u0, u1) for v in (v0, v1)])
    x0, y0, x1, y1 = int(math.floor(min(xs))), int(math.floor(min(ys))), int(math.ceil(max(xs))), int(math.ceil(max(ys)))
    sub = OCC[y0:y1, x0:x1]
    if not sub.any():
        return rect
    if keep_u:
        return None
    grown = sub.copy()
    for dy in range(-2, 3):                  # la holgura: cada edificio crecido 2 px (0,2 m)
        for dx in range(-2, 3):
            grown |= np.roll(np.roll(sub, dy, 0), dx, 1)
    r = largest_free(grown, 30)
    if r is None:
        return None
    fx0, fy0, fx1, fy1 = x0 + r[0], y0 + r[1], x0 + r[2], y0 + r[3]
    cs = [aerial(x, y) for x in (fx0, fx1) for y in (fy0, fy1)]
    us, vs = sorted(c[0] for c in cs), sorted(c[1] for c in cs)
    return clip_rect(max(u0, us[1]), max(v0, vs[1]), min(u1, us[2]), min(v1, vs[2]))     # la caja de adentro


# LA RED DE ADENTRO ES UNA SOLA, A ESCUADRA (`sanrafael_trace.json → roads`): rectángulos en metros del lote que se
# juntan al ras, de 7,5 m. Antes cada quiebre del pasillo de OSM daba su propio tramo y quedaban escalonados, salidos
# sobre el césped y con el higuerón en medio; y donde un tramo chocaba con un edificio se encogía solo, hasta 2,4 m,
# por donde el carro del juego no pasaba. Ahora un tramo que pisa un edificio o un árbol NO SE ESCRIBE: se arregla el
# calco. Del pasillo de OSM sale dónde está el portón de Calle 13 (el nodo donde toca la calle)
aisle = [lot_ll(*ll) for ll in OSM[str(OSMI["aisle"])]["ll"]]
RD = T["roads"]
GATE_U = r2(aisle[0][0])
GATE_HALF = RD["gateWM"] / 2
ref = {"gate.u0": r2(GATE_U - GATE_HALF), "gate.u1": r2(GATE_U + GATE_HALF)}
drive, mouths, gates = [], [], []
for r in RD["list"]:
    rect = [ref[x] if isinstance(x, str) else x for x in r["rectM"]]
    drive.append({"id": r["id"], "rectM": clip_rect(*rect), "_": r["_"]})
    ref[f"{r['id']}.u0"], ref[f"{r['id']}.u1"] = rect[0], rect[2]
mouths.append({"id": "c13", "street": "Calle 13", "fromM": ref["gate.u0"], "toM": ref["gate.u1"]})
gates.append({"id": "c13", "mouth": "c13", "kind": "ccssSwing"})
N_ = next(r for r in RD["list"] if r.get("gate"))
GV0, GV1 = N_["rectM"][1], N_["rectM"][3]
mouths.append({"id": "av2", "street": N_["gate"], "edge": "u1", "fromM": GV0, "toM": GV1})
gates.append({"id": "av2", "mouth": "av2", "kind": "ccssSwing"})
for t in drive:
    if clear_of_buildings(t["rectM"], keep_u=True) != t["rectM"]:
        raise SystemExit(f"[sanrafael] el tramo «{t['id']}» {t['rectM']} pisa un edificio: corré el tramo o el edificio en el calco")
    if min(t["rectM"][2] - t["rectM"][0], t["rectM"][3] - t["rectM"][1]) < 2.6:
        raise SystemExit(f"[sanrafael] el tramo «{t['id']}» es más angosto que el carro del juego")
for tr in T["trees"]:
    tu, tv = aerial(*tr["at"])
    for t in drive:
        u0, v0, u1, v1 = t["rectM"]
        if u0 - 0.5 < tu < u1 + 0.5 and v0 - 0.5 < tv < v1 + 0.5:
            raise SystemExit(f"[sanrafael] el árbol de {tr['at']} queda sobre el tramo «{t['id']}»")
for i, t in enumerate(drive):
    u0, v0, u1, v1 = t["rectM"]
    ground_extra.append({**({"_": "el asfalto del parqueo y sus pasillos: lo que se maneja (`drive`, bulevar)"} if i == 0 else {}),
                         "polyM": [B(u0, v0), B(u1, v0), B(u1, v1), B(u0, v1)], "ink": "srAsphalt"})

# ── EL CERCO ─────────────────────────────────────────────────────────────────────────────────────────────────
WALL_T, INSET = 0.25, 0.25
SIDES = {"c13": ((INSET, 0.0), (INSET, LU), "v"), "paseo": ((0.0, INSET), (LV, INSET), "u"),
         "av2": ((0.0, LU - INSET), (LV, LU - INSET), "u"), "c9": ((LV - INSET, 0.0), (LV - INSET, LU), "v")}
Z_WALL = r2(avg(Z["pWallTop"], Z["c13WallTop"]))
Z_FENCE = Z["fenceTop"]
runs = [r for r in T["walls"]["runs"]]
# el Paseo: bloque hasta pasada la nave, mural de ahí a Calle 9 (u09 contra u05–u07)
runs = [r for r in runs if r["side"] != "paseo"] + [{"side": "paseo", "from": 0.0, "to": 0.27, "kind": "block"}, {"side": "paseo", "from": 0.27, "to": 1.0, "kind": "mural"}]
# dónde corta cada portón su muro: en fracción del lado
CUTS = {"c13": [((GATE_U - GATE_HALF) / LU, (GATE_U + GATE_HALF) / LU)], "av2": [(GV0 / LV, GV1 / LV)]}
for side_, f0_, f1_ in PORCH_CUTS:                 # …y donde un portal abre la malla (la entrada del CEN-CINAI)
    CUTS.setdefault(side_, []).append((f0_, f1_))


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
    pieces = [(r["from"], r["to"])]
    for g0, g1 in CUTS.get(r["side"], []):
        pieces = [q for a, b in pieces for q in ((a, min(b, g0)), (max(a, g1), b)) if q[1] - q[0] > 1e-6] if any(a < g1 and g0 < b for a, b in pieces) else pieces
    for a, b in pieces:
        wall_piece(r["side"], a, b, r["kind"], first)
        first = False

body = {
    "_note": "LA CLÍNICA SAN RAFAEL (CCSS) Y EL CEN-CINAI: la propiedad de OSM, la aérea registrada contra ella, la cuadra real ajustada al lote del juego y las alturas medidas con la cámara de cada vista de calle donde la hubo. Receta de `tools/gen_sanrafael_body.py` con el calco de `tools/sanrafael_trace.json`.",
    "perspective": True,
    "tiers": tiers, "low": low, "placeM": [0, 0],
    "trees": [{"atM": B(*aerial(*t["at"])), "k": t["k"], "s": t["s"], **({"_": t["_"]} if "_" in t else {})} for t in T["trees"]],
    "ground": {"polyM": [B(-0.3, -0.3), B(LU + 0.3, -0.3), B(LU + 0.3, LV + 0.3), B(-0.3, LV + 0.3)], "ink": "srGrass",
               "extra": ground_extra,
               "_": "la grama de la cuadra, por debajo de las aceras; encima, en el piso del lote y bajo todo lo que se levanta, los céspedes, los senderos, el piso de los pasillos techados, la cancha y el asfalto"},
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
OVER = overlaps()
if OVER:
    raise SystemExit("[sanrafael] dos edificios se pisan: " + "; ".join(f"{a} x {b} ({k / 100:.1f} m²)" for a, b, k in OVER))
for t in T["trees"]:
    x, y = t["at"]
    if OCC[int(y), int(x)]:
        raise SystemExit(f"[sanrafael] el árbol de {t['at']} tiene el pie sobre un edificio: no se plantaría")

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
