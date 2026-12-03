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


def aerial_raw(px, py):
    """un píxel de la aérea → metros del lote del juego, con la afín tal cual (el leve giro de la foto incluido)"""
    return FIT(float(AFF_U @ [px, py, 1]), float(AFF_V @ [px, py, 1]))


# UNA SOLA RETÍCULA, A ESCUADRA CON EL LOTE: la fila de la aérea da `u` y la columna da `v`, cada una por su lado
# (medidas al centro del lote). Con la afín tal cual, la foto viene girada unos décimos de grado: un pasillo de 85 m
# derivaba casi un metro de una punta a la otra mientras los pabellones de sus dos lados ya iban a escuadra, y uno
# quedaba pegado y el otro no. Así lo calcado en la misma fila cae en la misma `u`, por largo que sea
AX_C, AY_C = 1055.0, 770.0


def aerial(px, py):
    """un píxel de la aérea → metros del lote del juego, en la retícula a escuadra"""
    return aerial_raw(AX_C, py)[0], aerial_raw(px, AY_C)[1]


_NS = T["walls"]["av2SetbackM"]


def n_set(v):
    """cuánto se mete el borde norte del lote en la acera de Avenida 2, en `v` (metros, interpolado)"""
    f = max(0.0, min(1.0, v / LV))
    for (fa, ma), (fb, mb) in zip(zip(_NS["at"], _NS["m"]), zip(_NS["at"][1:], _NS["m"][1:])):
        if fa <= f <= fb:
            return max(0.0, ma + (mb - ma) * (f - fa) / (fb - fa))
    return max(0.0, _NS["m"][-1])


def u_north(v, margin=0.5):
    """lo más al norte que puede llegar algo en `v`: el borde de adentro de la acera de Avenida 2, menos un margen"""
    return LU - n_set(v) - margin


def aerial_box(r):
    """un rectángulo de la aérea → (centro, largo en u, ancho en v, giro): la `box` que lo cubre"""
    x0, y0, x1, y1 = r
    sw, nw, se = aerial(x0, y1), aerial(x0, y0), aerial(x1, y1)
    du, dv = nw[0] - sw[0], nw[1] - sw[1]
    eu, ev = se[0] - sw[0], se[1] - sw[1]
    w, d = math.hypot(du, dv), math.hypot(eu, ev)
    c = aerial((x0 + x1) / 2, (y0 + y1) / 2)
    # A ESCUADRA CON LA CUADRA, NO CON LA AÉREA: el giro de cada caja salía del calco (~1°) y el lote del juego es un
    # paralelogramo (`sideSlope`, 1,3°). Cada edificio quedaba torcido distinto, y el brazo largo de la arcada se
    # acercaba 2 m al muro del Paseo de una punta a la otra. Lo largo a lo largo de `u` corre con Calle 13/Calle 9
    # (giro 0); lo largo a lo largo de `v`, con el Paseo y Avenida 2 (el corte del paralelogramo)
    return c, w, d, 0.0


ROT_V = -math.degrees(math.atan(FR.slope))     # el giro de una caja que corre con el Paseo, en el marco del cuerpo


# ── LA AÉREA AL REVÉS: metros del lote del juego → píxel de la aérea ───────────────────────────────────────────
import numpy as np  # noqa: E402
_MI = np.linalg.inv(np.array([[AFF_U[0], AFF_U[1]], [AFF_V[0], AFF_V[1]]]))


_U0, _U1 = aerial(0, 0)[0], aerial(0, 1)[0]
_V0, _V1 = aerial(0, 0)[1], aerial(1, 0)[1]


def to_px(U, V):
    """la inversa de `aerial`: metros del lote → píxel de la aérea (la retícula es una afín por ejes)"""
    return float((V - _V0) / (_V1 - _V0)), float((U - _U0) / (_U1 - _U0))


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


def solid(e, foot, z0, z1, edge_len):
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
        out.append(t)
    return out


def box_foot(px):
    """la huella de un edificio calcado: el rectángulo del LOTE (`quad`, con el corte del paralelogramo), así sus
    lados corren exactamente con las calles y con los pasillos de al lado; un `quad` lleva techo como una `box`"""
    x0, y0, x1, y1 = px
    u0, u1 = sorted((aerial(x0, y1)[0], aerial(x0, y0)[0]))
    v0, v1 = sorted((aerial(x0, y0)[1], aerial(x1, y0)[1]))
    u1 = min(u1, u_north(v0, 1.5), u_north(v1, 1.5))  # nada se asoma sobre la acera de Avenida 2, y queda aire hasta el muro
    w, d = u1 - u0, v1 - v0
    return {"quad": lot_poly(u0, v0, u1, v1)}, {0: w, 1: d, 2: w, 3: d}, ((u0 + u1) / 2, (v0 + v1) / 2, w, d, 0.0)


def vault_px(x0, y0, x1, y1, zs, rise, inks, note_=None, across="y"):
    """UN TECHO CURVO (bóveda de cañón) sobre un rectángulo de la aérea: el arco va de norte a sur y cada tira corre
    de este a oeste, plana, con su propio tono (claro en la cresta). Con la luz de dos caras se leía como dos
    triángulos (la entrada del CEN-CINAI); con un tono por tira se lee curvo"""
    n, out = len(inks), []
    zt = lambda t: r2(zs + rise * math.sin(math.pi * t))
    for i in range(n):
        ta, tb = i / n, (i + 1) / n
        if across == "y":                       # el arco de norte a sur: tiras de este a oeste
            ya, yb = y1 + (y0 - y1) * ta, y1 + (y0 - y1) * tb
            quad = [(x0, ya, ta), (x1, ya, ta), (x1, yb, tb), (x0, yb, tb)]
        else:                                   # el arco de oeste a este: tiras de norte a sur (un pasillo que baja)
            xa, xb = x0 + (x1 - x0) * ta, x0 + (x1 - x0) * tb
            quad = [(xa, y1, ta), (xa, y0, ta), (xb, y0, tb), (xb, y1, tb)]
        out.append({**({"_": note_} if note_ and i == 0 else {}),
                    "facet": [[*B(*aerial(x, y)), zt(t)] for x, y, t in quad],
                    "ink": inks[i], "ink2": inks[i], "seam": False})
    return out


def vault_lot(u0, v0, u1, v1, zs, rise, inks, note_=None):
    """…el mismo techo curvo en metros del lote, con el arco de oeste a este (la calle techada del portón amarillo,
    que corre de sur a norte)"""
    n, out = len(inks), []
    zt = lambda t: r2(zs + rise * math.sin(math.pi * t))
    for i in range(n):
        ta, tb = i / n, (i + 1) / n
        va, vb = v0 + (v1 - v0) * ta, v0 + (v1 - v0) * tb
        out.append({**({"_": note_} if note_ and i == 0 else {}),
                    "facet": [[*B(u0, va), zt(ta)], [*B(u1, va), zt(ta)], [*B(u1, vb), zt(tb)], [*B(u0, vb), zt(tb)]],
                    "ink": inks[i], "ink2": inks[i], "seam": False})
    return out


def lot_poly(u0, v0, u1, v1):
    """un rectángulo en metros del LOTE → la huella del cuerpo, con el corte del paralelogramo: sus lados corren
    exactamente con las cuatro calles. Orden SO, NO, NE, SE: aristas 0 oeste, 1 norte, 2 este, 3 sur, como una `box`"""
    return [B(u0, v0), B(u1, v0), B(u1, v1), B(u0, v1)]


BLD = []        # (id, (u0, v0, u1, v1) en el lote, alero, [sus bloques]): para esconder las paredes compartidas
PARTS = []      # las PIEZAS del lugar (`parts`): cada edificio, cada tramo de pasillo y de muro, por su cuenta en la cola


def as_part(ts):
    if ts:
        PARTS.append(list(ts))


def lbody(e):
    """UNA L CON UN SOLO TECHO (`kind: lbody`): dos brazos que salen de una esquina, cada uno a cuatro aguas (o con
    hastial, `ends: gable`), limatesa en la esquina de afuera y limahoya en la de adentro. TODO EN METROS DEL LOTE,
    a escuadra con las calles: calcada en la aérea, el brazo del Paseo corría 1° torcido y se le acercaba 2 m al muro
    de una punta a la otra. El borde de afuera del brazo largo sale de su punta lejana (`hEnd`), la que toca el
    edificio de al lado, así los dos guardan el mismo retiro de la calle. Las caras del techo son `facet`"""
    cx, cy = e["corner"]
    w = e["w"]
    E_, R_ = z(e["eave"]), z(e["rise"])
    T_ = E_ + R_
    yE, xE = e["vEnd"], e["hEnd"]
    sy, sx = (1 if yE > cy else -1), (1 if xE > cx else -1)
    xi, yi = cx + sx * w, cy + sy * w
    Uc, Ui = aerial(xE, cy)[0], aerial(xE, yi)[0]                       # los bordes del brazo largo (u)
    Vc, Vi = aerial(cx, (cy + yE) / 2)[1], aerial(xi, (cy + yE) / 2)[1]  # los del brazo de la esquina (v)
    UE, VE = aerial((cx + xi) / 2, yE)[0], aerial(xE, (cy + yi) / 2)[1]  # sus puntas
    su, sv = (1 if UE > Uc else -1), (1 if VE > Vi else -1)
    um, vm = (Uc + Ui) / 2, (Vc + Vi) / 2
    gable = e.get("ends") == "gable"
    ur = UE if gable else UE - su * abs(Vc - Vi) / 2
    vr = VE if gable else VE - sv * abs(Ui - Uc) / 2
    armV = [min(Uc, UE), min(Vi, Vc), max(Uc, UE), max(Vi, Vc)]
    armH = [min(Uc, Ui), min(VE, Vi), max(Uc, Ui), max(VE, Vi)]
    GAL = e.get("gallery")
    su_in, sv_in = (1 if Ui > Uc else -1), (1 if Vi > Vc else -1)
    if GAL:
        # LA GALERÍA DE ARCOS (el usuario; como el balcón de la Capitanía): por los lados de adentro de la L la pared se
        # retira `wM` bajo el mismo techo, y queda un corredor abierto con su piso, sus pilares y sus arcos
        G = GAL["wM"]
        if sv_in > 0:
            armV[3] = Vi - G
        else:
            armV[1] = Vi + G
        if su_in > 0:
            armH[2] = Ui - G
        else:
            armH[0] = Ui + G
        if sv_in > 0:                              # el brazo largo cierra la esquina que dejó libre el retiro
            armH[3] = max(armH[3], Vi - G)
        else:
            armH[1] = min(armH[1], Vi + G)
    arm_ts, face_ts = {}, []
    for name, (u0, v0, u1, v1), spec in (("V", armV, e["armV"]), ("H", armH, e["armH"])):
        foot = {"poly": lot_poly(u0, v0, u1, v1)}
        el = {0: u1 - u0, 1: v1 - v0, 2: u1 - u0, 3: v1 - v0}
        sp = {**spec, "cap": e["roofInk"]}
        if name == "V" and e.get("_"):
            sp["_"] = e["_"]
            sp["src"], sp["osm"] = e.get("src"), e.get("osm")
        if spec.get("openings"):
            ops = []
            for o in spec["openings"]:
                o = dict(o)
                if "py" in o:                # a lo largo de la arista del este, de norte a sur
                    ua, ub = aerial(cx, o["py"][0])[0], aerial(cx, o["py"][1])[0]
                    o["f"] = [r2((u1 - ua) / (u1 - u0)), r2((u1 - ub) / (u1 - u0))]
                ops.append(o)
            sp["openings"] = ops
        ts = solid(sp, foot, 0.0, E_, el)
        tiers.extend(ts)
        arm_ts[name] = ts
        BLD.append((f"{e['id']}{name}", (u0, v0, u1, v1), E_, ts))
        xs = sorted([cx, xi]) if name == "V" else sorted([xi, xE])
        ys = sorted([cy, yE]) if name == "V" else sorted([cy, yi])
        add_foot(f"{e['id']}{name}", rect_pts((xs[0], ys[0], xs[1], ys[1])))

    def P(u, v, zz):
        return [*B(u, v), r2(zz)]
    faces = [
        [(Uc, Vc, E_), (UE, Vc, E_), (ur, vm, T_), (um, vm, T_)],          # el brazo de la esquina, cara de afuera
        [(Ui, Vi, E_), (um, vm, T_), (ur, vm, T_), (UE, Vi, E_)],          # …y la de adentro, hasta la limahoya
        [(UE, Vc, E_), (UE, Vi, E_), (ur, vm, T_)],                        # su punta
        [(Uc, Vc, E_), (um, vm, T_), (um, vr, T_), (Uc, VE, E_)],          # el brazo largo, cara de afuera
        [(Ui, Vi, E_), (Ui, VE, E_), (um, vr, T_), (um, vm, T_)],          # …y la de adentro
        [(Uc, VE, E_), (Ui, VE, E_), (um, vr, T_)],                        # su punta
    ]
    for k, f in enumerate(faces):
        t = {**({"_": f"el techo de la L: alero a {E_} m y cumbrera a {r2(T_)} m" + (", hastial en las dos puntas" if gable else ", faldón en las dos puntas")} if k == 0 else {}),
             "facet": [P(*p) for p in f], "ink": e["roofInk"], "ink2": e["roofInk2"]}
        if gable and k in (2, 5):                  # la punta es un hastial: pared hasta la cumbrera
            t.update({"ink": e["armV" if k == 2 else "armH"]["wall"], "wallFacet": True})
        if k == 3 and e.get("roofText"):
            # EL NOMBRE SOBRE LA TEJA: en la cara de afuera del brazo largo, a media agua, corriendo con él
            RT = e["roofText"]
            t["capText"] = {"lines": RT["lines"], "atM": B((Uc + um) / 2, (Vi + VE) / 2), "heightM": RT["heightM"],
                            "maxWM": r2(abs(VE - Vi) * 0.6), "ink": RT["ink"], "rotDeg": 90, "zM": r2(E_ + R_ / 2)}
        tiers.append(t)
        face_ts.append(t)
    gal = {"V": [], "H": []}
    floors = []
    if GAL:
        G, every, ink_ = GAL["wM"], GAL["everyM"], GAL["ink"]
        zs = r2(E_ - GAL["archM"])                  # donde arranca cada arco
        floor_z = 0.22
        mosaic = {"everyM": 0.8, "inks": ["mosaicCream", "mosaicRed", "mosaicDark", "mosaicOchre"]}

        def bays(arm, s0, s1):
            """los arcos de un lado: `s` corre a lo largo del borde de adentro (v en el brazo largo, u en el otro)"""
            n = max(1, round(abs(s1 - s0) / every))
            inward = su_in if arm == "H" else sv_in
            outer = Ui if arm == "H" else Vi

            def face(s, zz, depth=0):
                edge = outer - inward * depth
                return P(edge, s, zz) if arm == "H" else P(s, edge, zz)

            def panel(profile, ink, depth=0):
                gal[arm].append({"facet": [face(s, zz, depth) for s, zz in profile],
                                 "ink": ink, "ink2": ink, "wallFacet": True, "seam": False})

            for i in range(n + 1):
                sp = s0 + (s1 - s0) * i / n
                pu, pv = (Ui - su_in * 0.25, sp) if arm == "H" else (sp, Vi - sv_in * 0.25)
                gal[arm].append({"box": [0.5, 0.5], "at": B(pu, pv), "z": [floor_z, zs], "wall": ink_, "cap": ink_})
            for i in range(n):
                a, b = s0 + (s1 - s0) * i / n, s0 + (s1 - s0) * (i + 1) / n
                sc, r = (a + b) / 2, abs(b - a) / 2 - 0.25
                rz = min(r, E_ - 0.35 - zs)
                curve = [(sc - r * math.cos(t * math.pi / 10) * (1 if b > a else -1),
                          zs + rz * math.sin(t * math.pi / 10)) for t in range(11)]
                profile = [(b, E_), (a, E_), (a, zs), *curve, (b, zs)]
                panel(profile, "srVault2", 0.45)
                for left, right in zip(curve, curve[1:]):
                    gal[arm].append({"facet": [face(*left), face(*right), face(*right, 0.45), face(*left, 0.45)],
                                     "ink": "srVault1", "ink2": "srVault1", "wallFacet": True, "seam": False})
                panel(profile, ink_)

        bays("H", VE, Vi)
        bays("V", Ui, UE)
        # El escalón sale al patio y deja ver el mosaico bajo el borde del techo.
        u_back, u_step = Ui - su_in * G, Ui + su_in * 0.95
        v_back, v_step = Vi - sv_in * G, Vi + sv_in * 0.95
        for a, b, c, d in [(u_back, VE, u_step, v_step), (u_step, v_back, UE, v_step)]:
            floors.append({"poly": lot_poly(min(a, c), min(b, d), max(a, c), max(b, d)),
                           "z": [0, floor_z], "wall": "srOldConcreteDark", "cap": "mosaicCream",
                           "mosaic": mosaic, "noShadow": True})
        tiers.extend(floors + gal["V"] + gal["H"])
    # Los dos brazos comparten techo. Ordenar todos sus paños juntos evita que
    # la pared de un brazo se pinte encima del faldón del otro.
    as_part(floors + arm_ts["V"] + arm_ts["H"] + gal["V"] + gal["H"] + face_ts)


def ground_rect(r, ink, note_=None):
    x0, y0, x1, y1 = r
    ground_extra.append({**({"_": note_} if note_ else {}), "polyM": [B(*aerial(x0, y1)), B(*aerial(x1, y1)), B(*aerial(x1, y0)), B(*aerial(x0, y0))], "ink": ink})


ELS = [e for e in T["elements"] if not e["id"].startswith("_")]
PORCH_CUTS = []        # (lado, f0, f1): donde un portal abre el cerco de enfrente
for e in ELS:
    k = e["kind"]
    _s0 = len(tiers)
    if k == "lbody":
        lbody(e)
    elif k in ("box", "poly"):
        zr = e["z"]
        z0, z1 = (0.0, z(zr)) if not isinstance(zr, list) else (z(zr[0]), z(zr[1]))
        if k == "box":
            foot, edge_len, (cu, cv, w, d, rot) = box_foot(e["px"])
            pts_px = rect_pts(e["px"])
        else:
            pts = [aerial(*p) for p in e["px"]]
            foot, edge_len = {"poly": [B(*p) for p in pts]}, {}
            pts_px = [tuple(p) for p in e["px"]]
        ts = solid(e, foot, z0, z1, edge_len)
        tiers.extend(ts)
        if k == "box" and z1 > 1.2:
            BLD.append((e["id"], (cu - w / 2, cv - d / 2, cu + w / 2, cv + d / 2), z1, ts))
        if e.get("vault") and k == "box":
            x0_, y0_, x1_, y1_ = e["px"]
            tiers.extend(vault_px(x0_, y0_, x1_, y1_, z1, e["vault"]["rise"], e["vault"]["inks"], "su techo curvo de lámina"))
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
    if k in ("box", "poly", "porch", "vault", "slab"):
        as_part(tiers[_s0:])                     # cada edificio, su pieza (la L ya puso las suyas)


# ── LAS PAREDES COMPARTIDAS ─────────────────────────────────────────────────────────────────────────────────────
# Dos edificios pegados levantaban cada uno su pared del medio. Desde arriba no se nota; VISTO DE LADO, la del que se
# pinta después cae sobre el techo del vecino y la fila sale escalonada, como cajas apiladas (los pabellones
# amarillos, la administración). Una pared que da entera contra otro cuerpo igual o más alto no se pinta (`hideEdges`)
def shared_edges():
    for na, (a0, b0, a1, b1), za, ta in BLD:
        hide = []
        for nb, (c0, d0, c1, d1), zb, _ in BLD:
            if nb == na or zb < za - 0.05:
                continue
            ov_u = min(a1, c1) - max(a0, c0)                        # cuánto se tocan a lo largo de u
            ov_v = min(b1, d1) - max(b0, d0)                        # …y a lo largo de v
            if abs(b1 - d0) < 0.4 and ov_u >= 0.8 * (a1 - a0):
                hide.append(2)                                     # su este contra el oeste del otro
            if abs(b0 - d1) < 0.4 and ov_u >= 0.8 * (a1 - a0):
                hide.append(0)
            if abs(a1 - c0) < 0.4 and ov_v >= 0.8 * (b1 - b0):
                hide.append(1)                                     # su norte contra el sur del otro
            if abs(a0 - c1) < 0.4 and ov_v >= 0.8 * (b1 - b0):
                hide.append(3)
        if hide:
            for t in ta:
                t["hideEdges"] = sorted(set(hide))


shared_edges()


# ── LOS PASILLOS TECHADOS: de pared a pared, recortados contra lo que ya está parado ────────────────────────────
# UN PASILLO TECHADO ES PISO, POSTES Y LÁMINA. Era una losa suelta a 2,6 m con postes de 16 cm sin sombra: desde
# arriba se leía como una tabla blanca flotando, y atravesaba los edificios que unía. Ahora el calco lo traza de
# punta a punta y aquí se parte donde hay un edificio: cada tramo libre lleva su piso de concreto (en el piso del
# lote, bajo todo), sus postes a los dos lados, con sombra, y su lámina, y llega justo a la pared que une
WALK_Z = (2.75, 2.9)
WALK_POST = 3.0
WALKS = [(e["id"], tuple(e["px"])) for e in ELS if e["kind"] == "walk"]
for e in [e for e in ELS if e["kind"] == "walk"]:
    x0, y0, x1, y1 = e["px"]
    ulim = min(u_north(aerial(x0, AY_C)[1]), u_north(aerial(x1, AY_C)[1]))
    if aerial(x0, y0)[0] > ulim:                  # un pasillo que llega a Avenida 2 termina antes de su acera
        y0 = int(math.ceil(to_px(ulim, 0)[1]))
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
    for a0, b0 in runs:
        rr = (x0 + a0, y0, x0 + b0, y1) if along_x else (x0, y0 + a0, x1, y0 + b0)
        ground_rect(rr, "srPath", note(e) + " — su piso de concreto" if first else None)
        # EN TRAMOS DE A LO SUMO 10 m, cada uno su pieza: la cola ordena cada tramo con el edificio que tiene al lado
        nseg = max(1, math.ceil((b0 - a0) / 110))
        for q in range(nseg):
          a, b = a0 + (b0 - a0) * q / nseg, a0 + (b0 - a0) * (q + 1) / nseg
          r = (x0 + a, y0, x0 + b, y1) if along_x else (x0, y0 + a, x1, y0 + b)
          s0_ = len(tiers)
          (cu, cv), w, d, rot = aerial_box(r)
          if e.get("vault"):
              tiers.extend(vault_px(*r, WALK_Z[0], e["vault"]["rise"], e["vault"]["inks"], note(e) if first else None, "y" if along_x else "x"))
          else:
              tiers.append({**({"_": note(e)} if first else {}), "box": [r2(w + (0 if along_x else 0.3)), r2(d + (0.3 if along_x else 0))], "at": B(cu, cv), "rotDeg": r2(rot),
                            "z": list(WALK_Z), "wall": e["ink"], "cap": e["ink"]})
          # LOS POSTES, a los dos lados y cada ~3 m, en píxeles del tramo; NINGUNO donde llega otro pasillo —en una
          # unión quedaban dos filas de postes encimadas, y uno en medio de la boca del que llegaba—
          rx0, ry0, rx1, ry1 = r
          L_ = (rx1 - rx0) if along_x else (ry1 - ry0)
          n = max(1, int(round(L_ * 0.091 / WALK_POST)))
          for i in range(n + (1 if q == nseg - 1 else 0)):
              f = i / n
              for sg in (0, 1):
                  if along_x:
                      ppx, ppy = rx0 + 2 + (rx1 - rx0 - 4) * f, (ry0 + 2, ry1 - 2)[sg]
                  else:
                      ppx, ppy = (rx0 + 2, rx1 - 2)[sg], ry0 + 2 + (ry1 - ry0 - 4) * f
                  if any(ox0 - 3 <= ppx <= ox1 + 3 and oy0 - 3 <= ppy <= oy1 + 3 for oid, (ox0, oy0, ox1, oy1) in WALKS if oid != e["id"]):
                      continue
                  # …ni del lado que va pegado a un edificio: ahí la lámina se apoya en la pared, y el poste, más
                  # bajo que el techo de al lado y pintado con el pasillo, salía encima de ese techo
                  ix, iy = int(ppx), int(ppy)
                  if along_x:
                      side = OCC[iy - 10:iy - 1, ix] if sg == 0 else OCC[iy + 2:iy + 11, ix]
                  else:
                      side = OCC[iy, ix - 10:ix - 1] if sg == 0 else OCC[iy, ix + 2:ix + 11]
                  if side.any():
                      continue
                  tiers.append({"box": [0.2, 0.2], "at": B(*aerial(ppx, ppy)), "z": [0, WALK_Z[0]], "wall": "srPost", "cap": "srPost"})
          as_part(tiers[s0_:])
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
            _f0 = len(tiers)
            tiers.append({**({"_": note(e)} if i == 0 else {}), "box": [0.14, 0.14], "at": B(pu, cv), "z": [0, H_], "wall": "srPost", "cap": "srPost"})
            tiers.append({"box": [0.05, 1.6], "at": B(pu, cv - 0.85), "z": [r2(H_ - 1.15), r2(H_ - 0.1)], "wall": inks, "cap": inks, "noShadow": True, **({"bands": bands} if bands else {})})
            # CADA ASTA SU PIEZA: en el cuerpo del lote se ordenaba por el centro de la cuadra, y el pabellón de al lado
            # —más cerca de la cámara— le pintaba encima el pie: parecía salir del techo
            as_part(tiers[_f0:])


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
overhead = []
GATE_SIDE_CUTS = {}
INSET_N = 0.25           # el muro va a 25 cm del borde (el de `EL CERCO`)
for r in RD["list"]:
    if not r.get("gate"):
        continue
    u0_, v0_, u1_, v1_ = next(t["rectM"] for t in drive if t["id"] == r["id"])
    if r["gate"] == P["side"]:                     # en el Paseo: la boca corre a lo largo de v, en u = 0
        mid = "paseo"
        mouths.append({"id": mid, "street": r["gate"], "fromM": v0_, "toM": v1_})
        GATE_SIDE_CUTS["paseo"] = (v0_ / LV, v1_ / LV)
    else:                                          # en Avenida 2, la calle de atrás
        mid = "av2"
        GV0, GV1 = v0_, v1_
        mouths.append({"id": mid, "street": r["gate"], "edge": "u1", "fromM": v0_, "toM": v1_,
                       "inM": r2(INSET_N + n_set((v0_ + v1_) / 2))})   # el portón, en la línea del muro
        GATE_SIDE_CUTS["av2"] = (v0_ / LV, v1_ / LV)
    gates.append({"id": mid, "mouth": mid, "kind": r.get("gateKind", "ccssSwing")})
    if r.get("vault"):
        # UNA CALLE TECHADA: el techo curvo va ENCIMA DEL CARRO (`overhead`, se pinta al final de todo) y sus palos de
        # metal a los dos lados, afuera de lo que se maneja
        V = r["vault"]
        vu1 = ref[V["toM"]] if isinstance(V.get("toM"), str) else V.get("toM", u1_)
        overhead.extend(vault_lot(u0_ + 0.3, v0_ - 0.25, vu1, v1_ + 0.25, V["springM"], V["riseM"], V["inks"], r["_"]))
        n = max(2, int((vu1 - u0_) / 3.5))
        for i in range(n + 1):
            uu = u0_ + 0.6 + (vu1 - u0_ - 1.2) * i / n
            for vv in (v0_ - 0.15, v1_ + 0.15):
                tiers.append({"box": [0.14, 0.14], "at": B(uu, vv), "z": [0, V["springM"]], "wall": "srMeshPost", "cap": "srMeshPost"})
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
CUTS = {"c13": [((GATE_U - GATE_HALF) / LU, (GATE_U + GATE_HALF) / LU)], **{k: [v] for k, v in GATE_SIDE_CUTS.items()}}
for side_, f0_, f1_ in PORCH_CUTS:                 # …y donde un portal abre la malla (la entrada del CEN-CINAI)
    CUTS.setdefault(side_, []).append((f0_, f1_))


def side_uv(side, f):
    (a, b), (c, d), axis = SIDES[side]
    if axis == "v":          # corre a lo largo de u: (v fija, u)
        u = b + (d - b) * f
        if side == "c9":     # …y termina donde dobla el muro de Avenida 2, en el borde de adentro de su acera
            u = min(u, LU - INSET - n_set(LV))
        return (u, a)
    v = a + (c - a) * f
    if side == "av2":        # Avenida 2 no es paralela: el muro va en el borde de adentro de su acera
        return (b - n_set(v), v)
    return (b, v)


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
mural = []
for r in runs:
    pieces = [(r["from"], r["to"])]
    for g0, g1 in CUTS.get(r["side"], []):
        pieces = [q for a, b in pieces for q in ((a, min(b, g0)), (max(a, g1), b)) if q[1] - q[0] > 1e-6] if any(a < g1 and g0 < b for a, b in pieces) else pieces
    for a, b in pieces:
        # EN TRAMOS DE A LO SUMO 8 m: un muro largo es una sola pieza ordenada por su centro, y cerca de una punta el
        # edificio de al lado quedaba detrás de él —el muro le pasaba por encima del techo en vez de por su costado—
        Ls = (b - a) * (LU if SIDES[r["side"]][2] == "v" else LV)
        nseg = max(1, math.ceil(Ls / 8.0))
        for q in range(nseg):
            _w0 = len(tiers)
            wall_piece(r["side"], a + (b - a) * q / nseg, a + (b - a) * (q + 1) / nseg, r["kind"], first)
            if r["kind"] == "mural":
                mural.extend(tiers[_w0:])
            else:
                as_part(tiers[_w0:])
            first = False

# El adoquín de Calle 9 termina en el borde de cada calzada transversal.
OR = T["overRoad"]
(_vs, _vn), _w = OR["vOffM"], OR["wM"]


def paver_end(street, u, v):
    W = H.world()
    anchor = FR.to_world(u, v)
    road = H.EH.nearest_on(W, street, *anchor)
    sidewalk, direction, normal = H.EH.kerb_line(W, road, *anchor)
    # Retirar la acera del cálculo deja el cordón de la calzada.
    curb = tuple(p - n * W.acera for p, n in zip(sidewalk, normal))
    point = H.EH.intersect(FR.to_world(0, v), FR.F["u"], curb, direction)
    return B(*FR.from_world(*point))


over_road = [{"_": OR["_"], "hex": True, "ink": OR["ink"], "polyM": [
    paver_end(OR["south"], 0, LV + _vs),
    paver_end(OR["north"], LU, LV + _vn),
    paver_end(OR["north"], LU, LV + _vn + _w),
    paver_end(OR["south"], 0, LV + _vs + _w),
]}]

_parted = {id(t) for p_ in [*PARTS, mural] for t in p_}
main_tiers = [t for t in tiers if id(t) not in _parted]

body = {
    "_note": "LA CLÍNICA SAN RAFAEL (CCSS) Y EL CEN-CINAI: la propiedad de OSM, la aérea registrada contra ella, la cuadra real ajustada al lote del juego y las alturas medidas con la cámara de cada vista de calle donde la hubo. Receta de `tools/gen_sanrafael_body.py` con el calco de `tools/sanrafael_trace.json`.",
    "perspective": True,
    "tiers": main_tiers, "parts": PARTS, "low": low, "under": mural, "overhead": overhead, "placeM": [0, 0],
    "trees": [{"atM": B(*aerial(*t["at"])), "k": t["k"], "s": t["s"], **({"_": t["_"]} if "_" in t else {})} for t in T["trees"]],
    "ground": {"polyM": [B(-0.3, -0.3), B(LU + 0.3, -0.3), B(LU + 0.3, LV + 0.3), B(-0.3, LV + 0.3)], "ink": "srGrass",
               "extra": ground_extra, "overRoad": over_road,
               "hexPavers": {"joint": "srHexJoint", "sizeM": 0.55, "jointM": 0.07, "_": "el adoquín hexagonal de Calle 9 (c16): un poco más grande que el de verdad para que se lea desde la cámara"},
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
