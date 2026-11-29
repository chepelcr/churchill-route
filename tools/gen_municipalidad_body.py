#!/usr/bin/env python3
"""LA MUNICIPALIDAD DE PUNTARENAS COMO CUERPO DE RECETA: escribe `world-props.json → bodies.municipalidad` y la
bahía de parqueo de Calle 11 en `content/world/historic.json → municipalidad`.

    python3 tools/gen_municipalidad_body.py             # escribe la receta y el lote
    python3 tools/gen_municipalidad_body.py --check     # la arma sin escribir
    python3 tools/gen_municipalidad_body.py --overlay   # además dibuja el calco sobre las fotos (logs/municipalidad/)

El antiguo edificio del OIJ y su cuadra: dos pisos de concreto claro, la banda ocre de la cornisa, paños de
celosía de bloque, el pórtico de piedra con su nombre delante de la entrada de Calle 9; en el techo, sus dos paños
blancos con su limatesa, el tragaluz del medio, la pérgola del borde norte y los equipos del aire del sur.
Alrededor: el césped de Calle 9 con sus almendros y las palmeras de coco de la esquina, la plaza de ladrillo de la
entrada, la BAHÍA DE PARQUEO de Calle 11 pegada a la calzada con la acera por detrás, el jardín del norte con el
árbol grande y la casa de bombas, y el jardín del sur con los almendros grandes.

* LA CUADRA ES OSM y LA DEL JUEGO SE MIDE EN SUS CORDONES. El jardín que rodea el edificio (relation/7512352, su
  anillo way/518943109) es la cuadra real: 49 x 91 m. La del juego es el cuadrilátero donde se cruzan los bordes
  de adentro de sus cuatro aceras (`historic_osm.block_quad`), y NO es un rectángulo: Calle 11 se abre de 28 m de
  ancho al sur a 35 al norte. Una a otra van de CUADRILÁTERO A CUADRILÁTERO (`GameQuad`), cada esquina en su
  esquina, y el piso cubre ese cuadrilátero entero y se mete bajo las aceras, como el de la ACON: sin cuña de
  tierra a la vista. El EDIFICIO va con la MISMA transformación, para ocupar la proporción que tiene en la foto; las alturas no se tocan.
* LA BAHÍA DE CALLE 11 ES PARTE DE LA CALLE, como la del Paseo (`punta.json → pancitas.parking`): asfalto pegado a
  la calzada, los cajones en batería y sus dos puntas en diagonal; la acera de la calle no la cruza, pasa por
  detrás con su mismo ancho. Sigue a Calle 11 en su inclinación.
* LO QUE OSM NO TRAE sale de las dos aéreas, REGISTRADAS CONTRA LAS CUATRO ESQUINAS DE LA HUELLA.
* LAS ALTURAS SALEN DE LAS VISTAS DE CALLE con su cámara (`historic_osm.SVCamera`); la de Calle 9 se ajusta a la
  esquina sureste de OSM (residuo < 1 px). La cornisa da 10,2 m en Calle 9 y 10,1 en la entrada.

Marco: el de la parcela `hist_municipalidad` (`parcelFrame`), en metros desde su centro; `u` corre al oeste
por Avenida 2 y `v` al norte. Aristas de la planta principal (en el orden de OSM): 0 la norte, 1 la este
(Calle 9, con el retiro de la entrada), 2 la sur y 3 la oeste.
"""
import json
import math
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import historic_osm as H  # noqa: E402

T = json.load(open(os.path.join(ROOT, "tools", "municipalidad_trace.json"), encoding="utf-8"))
HIST_PATH = os.path.join(ROOT, "content", "world", "historic.json")
HIST = json.load(open(HIST_PATH, encoding="utf-8"))
P = next(p for p in HIST["places"] if p["id"] == "municipalidad")
LU, LV = P["lotM"]
FR = H.Frame(P)
OSM = H.osm_ways(T["osm"].values())
RING = OSM[str(T["osm"]["building"])]["ll"]
C = dict(zip(("NW", "NE", "SE", "SW"), RING))
r2 = lambda v: round(v, 2)
avg = lambda *xs: sum(xs) / len(xs)


def real(ll):
    """lat/lon → metros reales del marco del lote (la proyección del mundo es a escala verdadera)"""
    return FR.from_ll(*ll)


# ── LA CUADRA REAL → LA DEL JUEGO, DE CUADRILÁTERO A CUADRILÁTERO ──────────────────────────────────────────
STREETS = ["Avenida 2", "Calle 9", "Avenida Centenario", "Calle 11"]
GQ, KERB = H.block_quad(P, STREETS, (LU / 2, LV / 2))
G_SE, G_NE, G_NW, G_SW = GQ                      # Av2×C9, C9×Centenario, Centenario×C11, C11×Av2
_prop = [real(ll) for ll in OSM[str(T["osm"]["garden"])]["ll"]]
R_SE = min(_prop, key=lambda p: p[0] + p[1]); R_NW = max(_prop, key=lambda p: p[0] + p[1])
R_NE = min(_prop, key=lambda p: p[0] - p[1]); R_SW = max(_prop, key=lambda p: p[0] - p[1])
QUAD = H.GameQuad([R_SE, R_SW, R_NW, R_NE], [G_SE, G_SW, G_NW, G_NE])
ACERA = KERB["Calle 11"]["aceraM"]


def kerb11(v):
    """la u del borde de adentro de la acera de Calle 11 a la altura `v` (la calle corre inclinada)"""
    return G_SW[0] + (G_NW[0] - G_SW[0]) * (v - G_SW[1]) / (G_NW[1] - G_SW[1])


#: EL PARQUEO VA ADENTRO, PEGADO A LA PARED OESTE (sv-oeste-norte: los carros de frente al edificio), entre ella y
#: la acera de Calle 11, que se abre en dos bocas para entrar y salir. Lo que tiene que caber: un cajón y el paso
PARK_W = 7.0


def walk_in(v):
    """hasta dónde puede llegar la pared oeste: el parqueo entero entre ella y la acera de Calle 11"""
    return kerb11(v) - PARK_W


_ring_r = [real(ll) for ll in RING]
BC_R = (avg(*[p[0] for p in _ring_r]), avg(*[p[1] for p in _ring_r]))
_kerb_n = (G_NE[1] + G_NW[1]) / 2


def bld(p):
    """un punto real que es del EDIFICIO → el lote del juego. LA MISMA TRANSFORMACIÓN QUE LA CUADRA (`QUAD`): el edificio
    ocupa en la cuadra del juego la proporción que ocupa en la foto, cada esquina donde la pone la aérea. Encogido
    parejo para no deformarlo quedaba chico, rodeado de jardín que en la cuadra de verdad no hay"""
    return QUAD(*p)


#: la escala de la cuadra en cada eje (real → juego), para lo que se mide en metros dentro del edificio
_q0, _q1 = QUAD(*BC_R), QUAD(BC_R[0] + 1, BC_R[1] + 1)
BS = r2((abs(_q1[0] - _q0[0]) + abs(_q1[1] - _q0[1])) / 2)


def gar(p):
    """un punto real del JARDÍN → el lote del juego (de cuadrilátero a cuadrilátero)"""
    return QUAD(*p)


def B(u, v):
    return list(H.body_uv(FR, (LU, LV), u, v))


# ── LAS DOS AÉREAS, REGISTRADAS CONTRA LAS CUATRO ESQUINAS DE OSM ──────────────────────────────────────────
AE, A2 = T["aerial"], T["aerial2"]
G = AE["garden"]


def _affine(corners):
    import numpy as np
    A, bu, bv = [], [], []
    for (px, py), ll in zip(corners, RING):
        u, v = real(ll)
        A.append([px, py, 1]); bu.append(u); bv.append(v)
    A = np.array(A)
    cu = np.linalg.lstsq(A, bu, rcond=None)[0]
    cv = np.linalg.lstsq(A, bv, rcond=None)[0]
    res = [math.hypot(A[i] @ cu - bu[i], A[i] @ cv - bv[i]) for i in range(len(bu))]
    return cu, cv, max(res)


AFF_U, AFF_V, AERIAL_RES = _affine(AE["osmCorners"])
AFF2_U, AFF2_V, AERIAL2_RES = _affine(A2["osmCorners"])


def aerial(px, py):
    return float(AFF_U @ [px, py, 1]), float(AFF_V @ [px, py, 1])


def aerial2(px, py):
    return float(AFF2_U @ [px, py, 1]), float(AFF2_V @ [px, py, 1])


def ab(px, py):
    return bld(aerial(px, py))


def ab2(px, py):
    return bld(aerial2(px, py))


def ag(px, py):
    return gar(aerial(px, py))


def rect_of(f, r):
    (u0, v0), (u1, v1) = f(r[0], r[3]), f(r[2], r[1])
    return min(u0, u1), min(v0, v1), max(u0, u1), max(v0, v1)


# ── LAS CÁMARAS ────────────────────────────────────────────────────────────────────────────────────────────
CAMS, FITS = {}, {}
for name, cm in T["cameras"].items():
    cam = H.SVCamera(cm["ll"], cm["heading"], cm["tilt"], cm["fov"], (800, 600))
    if "fitPose" in cm:
        fp = cm["fitPose"]
        pts = [((C[k][0], C[k][1], z), tuple(px)) for k, z, px in fp["points"]]
        oe = [(tuple(px), (C[a], C[b])) for px, a, b in fp["onEdge"]]
        cam, _ = H.fit_pose(cam, points=pts, on_edge=oe, reach=8)
        FITS[name] = cam.fix
    CAMS[name] = cam


def on_wall(name, key):
    m = T["cameras"][name]["marks"][key]
    a, b = m["edge"]
    return CAMS[name].height_on_edge(*m["px"], C[a], C[b])


def above_foot(name, key):
    """la altura de una marca sobre la pared que pasa por el pie que se ve (la pared mira a la cámara)"""
    g = T["cameras"][name]["ground"]
    cam = CAMS[name]
    gx, gy = cam.ground_point(*g["foot"])
    nx, ny = gx - cam.E, gy - cam.N
    L = math.hypot(nx, ny)
    nx, ny = nx / L, ny / L
    r = cam.ray(*g["marks"][key])
    t = ((gx - cam.E) * nx + (gy - cam.N) * ny) / (r[0] * nx + r[1] * ny)
    return cam.cam_h + t * r[2]


def along(name, px):
    """un píxel del pie de una pared del edificio → el lote del juego (con la semejanza del edificio)"""
    cam = CAMS[name]
    E, N = cam.ground_point(px, T["cameras"][name]["along"]["footY"])
    W = H.world()
    return bld(FR.from_world(E * W.ppm, -N * W.ppm))


Z_PARAPET = r2(avg(on_wall("sv-este-sur", "parapet"), above_foot("sv-este-entrada", "parapet")))
Z_BAND = r2(on_wall("sv-este-sur", "bandBottom"))
Z_CEL_UP = (r2(on_wall("sv-este-sur", "celUpperBottom")), r2(on_wall("sv-este-sur", "celUpperTop")))
Z_CEL_LOW_TOP = r2(on_wall("sv-este-sur", "celLowerTop"))
Z_SLAB = r2(avg(Z_CEL_LOW_TOP, Z_CEL_UP[0]))                 # la losa del segundo piso, entre los dos paños
Z_PANEL = r2(above_foot("sv-este-entrada", "panelTop"))
Z_GLASS = r2(above_foot("sv-este-entrada", "glassTop"))
Z_ANNEX_N = r2(above_foot("sv-norte", "annexTop"))
Z_SERVICE = r2(above_foot("sv-oeste-norte", "serviceTop"))
#: la losa ocre del ala norte, medida sobre SU pie en la vista de la entrada (el ala está más cerca que la lámina)
Z_WING_SLAB = (r2(above_foot("sv-este-entrada-ala", "wingSlabBottom")), r2(above_foot("sv-este-entrada-ala", "wingSlabTop")))
Z_ANNEX_S = r2(above_foot("sv-oeste-sur", "annexTop"))

# ── LA PLANTA: OSM al oeste, y la FACHADA ESCALONADA DE CALLE 9 de la segunda aérea ───────────────────────
NW, NE, SE, SW = (bld(real(C[k])) for k in ("NW", "NE", "SE", "SW"))
EF = [ab2(*p) for p in A2["eastFacade"]]            # de norte a sur: ala norte, retiro, entrada, tramos, ala sur
# la planta: las dos esquinas del oeste de OSM y, por el este, los escalones de la aérea (de sur a norte, para
# seguir el giro NW → NE → … → SE → SW de OSM se recorren al revés)
main_poly = [NW] + EF + [SW]
E_N = 0                                            # NW → ala norte
E_EF = list(range(1, len(EF)))                     # las aristas de la fachada de Calle 9, de norte a sur
E_S = len(EF)                                      # ala sur → SW
E_W = len(EF) + 1                                  # SW → NW
SEGS = {"alaNorte": E_EF[0], "retiroN": E_EF[1], "retiroAtras": E_EF[2], "pasoA": E_EF[3], "tramoA": E_EF[4],
        "pasoB": E_EF[5], "tramoB": E_EF[6], "pasoSur": E_EF[7], "alaSur": E_EF[8]}
eb = rect_of(ab2, A2["entranceBlock"])
REC_V0, REC_V1 = eb[1], eb[3]                      # el bloque de la entrada, a lo largo de Calle 9
ue = eb[0]                                         # su frente: la lámina de piedra
REC_D = r2(eb[2] - eb[0])                          # su fondo


def east_at(v):
    """la u de la fachada de Calle 9 a la altura `v` (la escalonada)"""
    for (ua, va), (ub, vb) in zip(EF, EF[1:]):
        lo, hi = min(va, vb), max(va, vb)
        if lo - 1e-6 <= v <= hi + 1e-6 and abs(vb - va) > 1e-6:
            return ua + (ub - ua) * (v - va) / (vb - va)
    return min(p[0] for p in EF)


def west_at(v):
    t = (v - SW[1]) / (NW[1] - SW[1])
    return SW[0] + (NW[0] - SW[0]) * t


def frac(poly, edge, p):
    a, b = poly[edge], poly[(edge + 1) % len(poly)]
    dx, dy = b[0] - a[0], b[1] - a[1]
    return ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)


def span(poly, edge, p, q):
    f0, f1 = sorted((frac(poly, edge, p), frac(poly, edge, q)))
    return [round(max(0.0, f0), 3), round(min(1.0, f1), 3)]


def edge_len(poly, edge):
    a, b = poly[edge], poly[(edge + 1) % len(poly)]
    return math.hypot(b[0] - a[0], b[1] - a[1])


def celosia(edge, f, z, lenM, cell=0.5):
    """UNA REJILLA DE CELOSÍA (u18, sv-este-sur): el paño café oscuro y su trama de bloque —barras claras cada
    medio metro—, que es lo que la hace leerse como celosía y no como un vano"""
    f0, f1 = f
    z0, z1 = r2(z[0]), r2(z[1])
    out = [{"edge": edge, "f": [r2(f0), r2(f1)], "z": [z0, z1], "ink": "muCel", "rim": ["muCelRim", 0.12]}]
    w = (f1 - f0) * lenM
    nv = max(1, int(w / cell))
    for k in range(1, nv):
        fc = f0 + (f1 - f0) * k / nv
        out.append({"edge": edge, "f": [r2(fc - 0.035 / lenM), r2(fc + 0.035 / lenM)], "z": [z0, z1], "ink": "muCelBar"})
    nz = max(1, int((z1 - z0) / cell))
    for k in range(1, nz):
        zc = z0 + (z1 - z0) * k / nz
        out.append({"edge": edge, "f": [r2(f0), r2(f1)], "z": [r2(zc - 0.035), r2(zc + 0.035)], "ink": "muCelBar"})
    return out


def cel(edge, f, z):
    """una rejilla chica (los anexos), sin trama"""
    return {"edge": edge, "f": f, "z": [r2(z[0]), r2(z[1])], "ink": "muCel", "rim": ["muCelRim", 0.12]}


def quad(u0, v0, u1, v1):
    return [B(u0, v0), B(u1, v0), B(u1, v1), B(u0, v1)]


def poly_of(pts):
    return [B(*p) for p in pts]


# EN LA FOTO DE LA ENTRADA (u18) cada elemento se mide en fracciones de su paño; aquí vuelve a metros
EP = T["entrancePhoto"]
Z_CEL_E = (above_foot("sv-este-entrada", "celBottom"), above_foot("sv-este-entrada", "celTop"))
L = lambda seg: edge_len(main_poly, SEGS[seg])
AL = T["cameras"]["sv-este-sur"]["along"]
cu = [along("sv-este-sur", x) for x in AL["celUpper"]]
cl = [along("sv-este-sur", x) for x in AL["celLower"]]
openings = []
# el ALA SUR (sv-este-sur): sus dos rejillas, donde la foto las pone
openings += celosia(SEGS["alaSur"], span(main_poly, SEGS["alaSur"], *cu), Z_CEL_UP, L("alaSur"))
openings += celosia(SEGS["alaSur"], span(main_poly, SEGS["alaSur"], *cl), (0.5, Z_CEL_LOW_TOP), L("alaSur"))
# el TRAMO A, a la izquierda de la lámina (u18 `celSouthUpper`/`celSouthLower`), y el B, más hondo (`celSouthFar`)
# EL TRAMO BAJO EL TECHITO ES LA ENTRADA PRINCIPAL (u18): la puerta de vidrio de marco café abajo; encima, la lámina de
# piedra con el nombre y el escudo (más abajo, junto al techito)
openings += [{"edge": SEGS["tramoA"], "f": [0.14, 0.86], "z": [0, Z_GLASS], "ink": "muGlass", "rim": ["muDoorFrame", 0.14]},
             {"edge": SEGS["tramoA"], "f": [0.495, 0.505], "z": [0, Z_GLASS], "ink": "muDoorFrame"}]
openings += celosia(SEGS["tramoB"], [0.15, 0.75], (Z_CEL_UP[0] + 0.6, Z_BAND - 0.6), L("tramoB"))
# el ALA NORTE (u18, a la derecha): la puerta blanca y las ventanas abajo, la losa ocre, la rejilla grande arriba
openings += celosia(SEGS["alaNorte"], [0.08, 0.86], (Z_SLAB + 0.6, Z_BAND - 0.25), L("alaNorte"))
# la losa ocre del primer piso del ala norte (u18 `northSlab`), de punta a punta de su pared
openings += [{"edge": SEGS["alaNorte"], "f": [0.0, 1.0], "z": [Z_WING_SLAB[0], Z_WING_SLAB[1]], "ink": "muOchre"}]
openings += [{"edge": SEGS["alaNorte"], "f": [0.62, 0.74], "z": [0, 2.4], "ink": "muDoorWhite", "rim": ["muDoorFrame", 0.1]},
             {"edge": SEGS["alaNorte"], "f": [0.30, 0.52], "z": [0.9, 2.5], "ink": "muGlass", "rim": ["muWall", 0.08]},
             {"edge": SEGS["alaNorte"], "f": [0.08, 0.24], "z": [0.9, 2.5], "ink": "muGlass", "rim": ["muWall", 0.08]}]
# el lado norte del retiro (u18 `celNorthLower`): la tira de rejilla junto a la entrada
openings += celosia(SEGS["retiroN"], [0.05, 0.95], (0.4, Z_SLAB), max(L("retiroN"), 0.5))
# al fondo del retiro, detrás de las columnas: la puerta de vidrio de marco café (u18 `glass`)
openings += [{"edge": SEGS["retiroAtras"], "f": [0.08, 0.92], "z": [0, Z_GLASS], "ink": "muGlass", "rim": ["muDoorFrame", 0.14]}]
# la cara norte (sv-norte): dos bandas corridas de celosía; la oeste y la sur, como antes
openings += celosia(E_N, [0.04, 0.72], Z_CEL_UP, edge_len(main_poly, E_N))
openings += celosia(E_N, [0.04, 0.72], (0.7, Z_CEL_LOW_TOP), edge_len(main_poly, E_N))
openings += celosia(E_W, [0.16, 0.24], (above_foot("sv-oeste-sur", "celBottom"), above_foot("sv-oeste-sur", "celTop")), edge_len(main_poly, E_W))
openings += celosia(E_W, [0.70, 0.80], Z_CEL_UP, edge_len(main_poly, E_W))
openings += celosia(E_S, [0.08, 0.30], Z_CEL_UP, edge_len(main_poly, E_S))
openings += celosia(E_S, [0.62, 0.90], Z_CEL_UP, edge_len(main_poly, E_S))
openings += [{"edge": E_S, "f": [0.36, 0.56], "z": [0.3, Z_SLAB - 0.4], "ink": "muOchre"}]
BANDS = [[0, 0.03, "muPlinth"], [r2(Z_SLAB / Z_PARAPET), r2((Z_SLAB + 0.35) / Z_PARAPET), "muSlab"], [r2(Z_BAND / Z_PARAPET), 1, "muBand"]]
Z_FLOOR = r2(Z_SLAB + 0.35)                       # la losa del segundo piso, con su canto


def clip_ops(ops, z0, z1):
    """los vanos de una pared, recortados a la altura de un piso"""
    out = []
    for op in ops:
        a, b = max(op["z"][0], z0), min(op["z"][1], z1)
        if b - a > 0.05:
            out.append({**op, "z": [r2(a), r2(b)]})
    return out


# EL EDIFICIO SON DOS PISOS, Y VAN EN DOS BLOQUES (como la ACON): la planta baja se ordena abajo (`sortM`) y la alta
# arriba, así lo de UN piso que se le arrima —el anexo de la entrada— se pinta entre los dos y no encima del techo
tiers = [{
    "_": f"EL EDIFICIO, PLANTA BAJA: la huella de OSM (way/232194006) llevada a la cuadra del juego con la misma transformación que la cuadra (≈{BS}), "
         "con la fachada escalonada de Calle 9 que muestran la segunda aérea y el trazo del usuario; zócalo, rejillas café de abajo, la losa ocre del ala norte, "
         f"y el canto de la losa del segundo piso a {Z_SLAB} m",
    "poly": poly_of(main_poly), "z": [0, Z_FLOOR], "wall": "muWall", "cap": "muRoof", "sortM": 1.5,
    "bands": [[0, round(0.3 / Z_FLOOR, 3), "muPlinth"], [round(Z_SLAB / Z_FLOOR, 3), 1, "muSlab"]],
    "windows": {"z": [0.3, r2(Z_SLAB - 0.1)], "wM": 0.3, "everyM": 4.6, "ink": "muJoint"},
    "openings": clip_ops(openings, 0, Z_FLOOR),
}, {
    "_": f"EL EDIFICIO, PLANTA ALTA: las rejillas grandes y la banda ocre de la cornisa, desde {Z_BAND} hasta {Z_PARAPET} m (Calle 9 y la entrada, dos cámaras)",
    "poly": poly_of(main_poly), "z": [Z_FLOOR, Z_PARAPET], "wall": "muWall", "cap": "muRoof",
    "bands": [[round((Z_BAND - Z_FLOOR) / (Z_PARAPET - Z_FLOOR), 3), 1, "muBand"]],
    "windows": {"z": [r2(Z_FLOOR + 0.1), r2(Z_BAND - 0.1)], "wM": 0.3, "everyM": 4.6, "ink": "muJoint"},
    "openings": clip_ops(openings, Z_FLOOR, Z_PARAPET),
}]

# EL BLOQUE DE LA ENTRADA ES UN ANEXO DE UN PISO pegado a la fachada (el cuadro azul del usuario en la segunda aérea):
# sale del retiro hasta la línea del ala norte, y su frente es la piedra con el nombre y el escudo (estampado `muni`,
# en fracciones de la foto u18), con la puerta de vidrio abajo entre sus dos columnas. Parado en el piso: levantado a
# la altura de la lámina de la foto, desde arriba se leía como un cuadro montado en el techo
# EL ANEXO VA PEGADO A LA ESQUINA (el usuario): de la entrada principal hasta el ala norte, sin hueco entre los dos
ANX_V1 = r2(EF[1][1])
# …UN POCO MÁS CHICO, PROPORCIONAL (el usuario): el mismo rectángulo al 80 %, pegado a la esquina del ala norte y a la
# pared del retiro, así se despega de la entrada principal y del frente
ANX_K = 0.8
ue = r2(eb[2] - ANX_K * (eb[2] - ue))
REC_V0 = r2(ANX_V1 - ANX_K * (ANX_V1 - REC_V0))
blk = [(ue, REC_V0), (ue, ANX_V1), (eb[2], ANX_V1), (eb[2], REC_V0)]
Z_ENTRY = r2(Z_SLAB + 1.0)                         # un piso, con su franja de piedra encima de la puerta
# EL ANEXO DE LA ENTRADA VA ENTRE LOS DOS PISOS DEL EDIFICIO: a su altura de un piso, se pinta después de la planta baja
# y antes de la alta (con el edificio en un solo bloque, la pared de diez metros que tiene detrás le pintaba encima)
entry = tiers
entry.append({
    "_": f"EL ANEXO DE LA ENTRADA (segunda aérea; u18, sv-este-entrada): un piso de {Z_ENTRY} m. Abajo, el vidrio de la entrada entre sus columnas",
    "poly": poly_of([(ue + 0.5, REC_V0 + 0.6), (ue + 0.5, ANX_V1 - 0.6), (eb[2], ANX_V1 - 0.6), (eb[2], REC_V0 + 0.6)]),
    "z": [0, Z_GLASS], "wall": "muGlass", "cap": "muGlass",
    "openings": [{"edge": 0, "f": [0.47, 0.53], "z": [0, Z_GLASS], "ink": "muDoorFrame"}],
})
entry.append({
    "_": "…y arriba su franja de concreto, a ras del ala norte (el nombre y el escudo van en la entrada principal, bajo el techito)",
    "poly": poly_of(blk), "z": [Z_GLASS, Z_ENTRY], "wall": "muWall", "cap": "muRoofLow", "sortM": Z_ENTRY,
    "bands": [[0.0, 0.08, "muSlab"], [0.8, 1, "muBand"]],
})
for k, vv in enumerate((REC_V0 + 0.35, ANX_V1 - 0.35)):
    entry.append({**({"_": "las dos columnas del anexo"} if k == 0 else {}),
                  "box": [0.45, 0.45], "at": B(ue - 0.25, vv), "z": [0, Z_GLASS], "wall": "muStone", "cap": "muStoneCap"})
# los equipos del aire pegados a la fachada (u18 `acUnits`)
for (uu, vv, zz) in ((east_at(REC_V1 + 1.2) - 0.25, REC_V1 + 1.2, Z_WING_SLAB[0] - 0.3), (ue + 1.6, REC_V0 + 1.2, 0.4)):
    tiers.append({"box": [0.4, 0.9], "at": B(uu, vv), "z": [r2(zz), r2(zz + 0.6)], "wall": "muAcUnit", "cap": "muAcUnit"})

# ── EL TECHO, DEL CALCO EN LÍNEAS (`municipalidad_trace.json → roofLines`, validado con el usuario) ─────────────────
# El techo de los dos pisos es CASI PLANO detrás de su pretil, en tres tramos que desaguan hacia el tragaluz: el NORTE se
# dobla en un pliegue diagonal de su esquina noreste al tragaluz; el del MEDIO es llano, con el tragaluz y un escalón a cada
# lado; el SUR va MÁS ALTO, una losa sobre apoyos (las rayitas negras de su borde son la sombra del vuelo), con su propio
# pliegue y el nombre pintado. En el centro de la fachada, el TECHITO DE LA ENTRADA: el triángulo de adelante, la cumbrera
# y sus dos faldones, el del norte en sombra
P0 = Z_PARAPET


def Vy(y):
    """la `v` del lote de una fila de la segunda aérea"""
    return ab2(700, y)[1]


def north_v(u):
    """la v del borde norte del edificio (la arista NE→NW de OSM) a la altura `u`"""
    return NE[1] + (NW[1] - NE[1]) * (u - NE[0]) / (NW[0] - NE[0])


#: LA PÉRGOLA SE APOYA EN EL BORDE NORTE DEL EDIFICIO, de pared a pared; su fondo es el de la aérea (797 → 850 px)
PERG_D = r2(abs(Vy(797) - Vy(850)))


def X(x, y, z):
    """un punto del calco del techo → el cuerpo. LAS ORILLAS SE APOYAN EN LAS PAREDES DEL EDIFICIO: una x del borde oeste
    del calco va a la pared oeste (OSM) y una del borde este a la fachada escalonada a esa altura; calcadas sobre la
    aérea, las orillas quedaban corridas de la pared y se veía el techo puesto encima, con bordes blancos"""
    v = Vy(y)
    if x <= 515:
        u = west_at(v)
    elif x >= 930:
        u = east_at(v)
    else:
        u = ab2(x, y)[0]
    if y <= 852:                                    # la orilla norte del techo: el borde de adentro de la pérgola
        v = north_v(u) - PERG_D
        u = west_at(v) if x <= 515 else (east_at(v) if x >= 930 else u)
    return [*B(u, v), r2(z)]


def facet(pts, note=None, **kw):
    return {**({"_": note} if note else {}), "facet": [X(*p) for p in pts], "ink": "muRoof", "ink2": "muRoofShade", "sortM": ROOF_SORT, **kw}


def at_wall(pt):
    return [*B(*pt[:2]), r2(pt[2])]


# el tramo NORTE: dos aguas que se juntan en el pliegue diagonal, del borde (sobre la pérgola) al tragaluz
# LAS ORILLAS VAN A LA ALTURA DEL PRETIL y el pliegue un poco más abajo (el techo casi plano desagua hacia él): con
# las orillas sobre el pretil, la perspectiva las corría de la pared. Se pintan después de la tapa (`sortM`)
RIM, FOLD = P0, r2(P0 - 0.35)
ROOF_SORT = r2(P0 + 0.05)
# el tramo NORTE: sus esquinas del este son las de la fachada del ala norte (`EF[0]`, `EF[1]`), y su orilla sur la línea
# del ala, de esa esquina a la pared oeste
_nNE = (EF[0][0], north_v(EF[0][0]) - PERG_D)
_nSE = EF[1]
_nSW = (west_at(_nSE[1]), _nSE[1])
_nNW = (west_at(north_v(NW[0]) - PERG_D), north_v(NW[0]) - PERG_D)
_nF = (ab2(700, 1144)[0], _nSE[1])
for pts, note in (([(*_nNW, RIM), (*_nNE, RIM), (*_nF, FOLD), (*_nSW, RIM)],
                   "EL TRAMO NORTE: el agua del oeste, del borde al pliegue en diagonal (roofLines: «tramo norte: pliegue en diagonal»)"),
                  ([(*_nNE, RIM), (*_nSE, RIM), (*_nF, FOLD)], "…y el agua del este, hasta la esquina de la fachada del ala norte")):
    tiers.append({"_": note, "facet": [at_wall(p) for p in pts], "ink": "muRoof", "ink2": "muRoofShade", "sortM": ROOF_SORT})
# el tramo del MEDIO: llano; afuera de los dos escalones el techo va un poco más alto
for xa, xb, note in ((490, 560, "el tramo del medio: el escalón del oeste (roofLines: «tramo medio: escalón oeste»)"), (705, 815, "…y el del este, hasta la punta de atrás del techito de la entrada")):
    va, vb = Vy(1455), Vy(1150)
    ua = west_at((va + vb) / 2) if xa <= 515 else ab2(xa, 1300)[0]
    ub = ab2(xb, 1300)[0]
    tiers.append({"_": note, "poly": quad(ub, va, ua, vb), "z": [P0, r2(P0 + 0.25)], "wall": "muRoofShade", "cap": "muRoof", "noShadow": True})
# el tramo SUR: A LA MISMA ALTURA QUE EL NORTE (lo corrigió el usuario: lo elevado es el rectángulo de más al sur, no
# este), con su pliegue de la esquina del tragaluz a la esquina suroeste; el nombre va en su agua grande
vS0, vS1 = Vy(1455), SW[1]
south_pts = [(east_at(vS0 + 0.01), vS0)] + [p for p in EF if vS1 - 0.01 <= p[1] <= vS0 - 0.01] + [SW, (west_at(vS0), vS0)]
fold_n, fold_s = (ab2(700, 1458)[0], vS0), (west_at(vS1), vS1)
west_s = [(west_at(vS0), vS0, RIM), (fold_n[0], vS0, FOLD), (fold_s[0], vS1, FOLD)]
east_s = [(fold_n[0], vS0, FOLD)] + [(u, v, RIM) for (u, v) in south_pts[:-2]] + [(fold_s[0], vS1, FOLD)]
tiers.append({"_": "EL TRAMO SUR: el agua del oeste, hasta su pliegue (roofLines: «tramo sur: pliegue en diagonal»), a la altura del techo norte",
              "facet": [at_wall(p) for p in west_s], "ink": "muRoof", "ink2": "muRoofShade", "sortM": ROOF_SORT})
_cu = avg(fold_n[0], east_at(vS1 + 1))
tiers.append({"_": "…y el agua grande", "facet": [at_wall(p) for p in east_s], "ink": "muRoof", "ink2": "muRoofShade", "sortM": ROOF_SORT})
# EL TECHITO DE LA ENTRADA (roofLines: el triángulo de adelante, el de atrás y la cumbrera). SUS ESQUINAS SON LAS DE LA
# FACHADA: las de adelante, las dos puntas del tramo de Calle 9 entre el anexo y el escalón del sur (la fachada escalonada,
# `EF`); las de atrás, la esquina del anexo y la del escalón. Las dos puntas, al centro de ese tramo, a la misma altura.
# Va SOBRE el techo del medio —aleros sobre el escalón, cumbrera arriba— y se pinta después de él
_FT, _FB = EF[4], EF[5]                              # (918, 1263) y (918, 1381): el frente del tramo
_BT, _BB = EF[3], EF[6]                              # (883, 1263) y (886, 1381): las esquinas de atrás
_vc = (_FT[1] + _FB[1]) / 2
_depth = abs(ab2(870, 1322)[0] - ab2(918, 1322)[0])  # del frente a la punta de adelante (la aérea)
_back = abs(ab2(823, 1322)[0] - ab2(918, 1322)[0])   # …y a la de atrás
_A = (_FT[0] + _depth, _vc)
_C = (_FT[0] + _back, _vc)
EAVE_E, ZR = r2(P0 + 0.3), r2(P0 + 1.5)
for pts, note in (([(*_FT, EAVE_E), (*_FB, EAVE_E), (*_A, ZR)], "EL TECHITO DE LA ENTRADA: el triángulo de adelante, entre las dos esquinas del tramo de la fachada"),
                  ([(*_FT, EAVE_E), (*_A, ZR), (*_C, ZR), (*_BT, EAVE_E)], "…el faldón del norte, de la cumbrera a las esquinas de adelante y de atrás (en sombra en la aérea)"),
                  ([(*_FB, EAVE_E), (*_BB, EAVE_E), (*_C, ZR), (*_A, ZR)], "…y el del sur")):
    tiers.append({"_": note, "facet": [at_wall(p) for p in pts], "ink": "muRoof", "ink2": "muRoofShade", "sortM": r2(ZR + 0.1)})

# LA ENTRADA PRINCIPAL, BAJO EL TECHITO (u18): la lámina de travertino delante del tramo, con el nombre y el escudo
# (estampado `muni`, en las fracciones de la foto), sobre dos columnas, y la puerta de vidrio abajo. Se pinta después de
# la planta alta (`sortM`), porque la pared que tiene detrás es más alta
_va, _vb = sorted((_FT[1], _FB[1]))
PANEL_Z = (r2(Z_GLASS + 0.2), r2(P0 - 0.3))
_pu0, _pu1 = _FT[0] - 0.55, _FT[0] - 0.05
tiers.append({"_": "LA LÁMINA DE LA ENTRADA PRINCIPAL: travertino, con el escudo —su silueta, sin su dibujo— y MUNICIPALIDAD DE PUNTARENAS",
              "poly": poly_of([(_pu0, _va + 0.35), (_pu0, _vb - 0.35), (_pu1, _vb - 0.35), (_pu1, _va + 0.35)]),
              "z": list(PANEL_Z), "wall": "muStone", "cap": "muStoneCap", "sortM": r2(P0 + 0.2),
              "bands": [[0.0, 0.03, "muStoneEdge"]], "decal": {"edges": [0], "key": "muni"}})
for k, vv in enumerate((_va + 0.6, _vb - 0.6)):
    tiers.append({**({"_": "las dos columnas de la entrada principal (u18 `columns`)"} if k == 0 else {}),
                  "box": [0.45, 0.45], "at": B(_pu0 + 0.2, vv), "z": [0, PANEL_Z[0]], "wall": "muStone", "cap": "muStoneCap", "sortM": r2(P0 + 0.2)})
PANEL_FACE = (r2(_vb - _va - 0.7), r2(PANEL_Z[1] - PANEL_Z[0]))

lw = rect_of(ab2, A2["lightwell"])
tiers.append({"_": "el tragaluz del medio del techo (la segunda aérea: la caja larga entre los dos paños)",
              "poly": quad(*lw), "z": [r2(Z_PARAPET - 0.2), r2(Z_PARAPET + 0.9)], "wall": "muWall", "cap": "muRoofLight", "bands": [[0.3, 0.85, "muGlass"]]})
sl = rect_of(ab2, A2["lightwellSlot"])
tiers.append({"poly": quad(*sl), "z": [r2(Z_PARAPET + 0.9), r2(Z_PARAPET + 0.95)], "wall": "muGlass", "cap": "muGlass", "noShadow": True})
# LA PÉRGOLA (la segunda aérea): postes blancos y vigas de madera en el borde norte, APOYADA EN ÉL de pared a pared
_pu0, _pu1 = east_at(north_v(east_at(NE[1] - 1)) - 1), west_at(north_v(NW[0]) - 1)


def perg(u, dv):
    return (u, north_v(u) - dv)


n_post = max(4, int((A2["pergola"][2] - A2["pergola"][0]) / A2["pergolaPostEveryPx"]))
for i in range(n_post + 1):
    u = _pu0 + 0.25 + (_pu1 - _pu0 - 0.5) * i / n_post
    for dv in (0.25, PERG_D - 0.25):
        tiers.append({**({"_": "LA PÉRGOLA DEL BORDE NORTE (la segunda aérea): postes blancos y vigas de madera, de pared a pared"} if i == 0 and dv == 0.25 else {}),
                      "box": [0.28, 0.28], "at": B(*perg(u, dv)), "z": [Z_PARAPET, r2(Z_PARAPET + 1.0)], "wall": "muPergolaPost", "cap": "muPergolaPost"})
for dv0, dv1 in ((0.1, 0.4), (PERG_D - 0.4, PERG_D - 0.1)):
    tiers.append({"poly": poly_of([perg(_pu0, dv0), perg(_pu1, dv0), perg(_pu1, dv1), perg(_pu0, dv1)]),
                  "z": [r2(Z_PARAPET + 0.85), r2(Z_PARAPET + 1.05)], "wall": "muPergolaBeam", "cap": "muPergolaBeam"})
for i in range(int((_pu1 - _pu0) / 0.9)):
    u = _pu0 + 0.45 + i * 0.9
    tiers.append({"poly": poly_of([perg(u - 0.07, 0.1), perg(u + 0.07, 0.1), perg(u + 0.07, PERG_D - 0.1), perg(u - 0.07, PERG_D - 0.1)]),
                  "z": [r2(Z_PARAPET + 1.05), r2(Z_PARAPET + 1.15)], "wall": "muPergolaBeam", "cap": "muPergolaBeam", "noShadow": True})
# las antenas
for (u, v, h) in ((SE[0] + 4.0, avg(REC_V0, REC_V1) + 1.0, 6.5), (avg(NE[0], NW[0]) + 3, NE[1] - 12, 4.5)):
    tiers.append({"box": [0.3, 0.3], "at": B(u, v), "z": [Z_PARAPET, r2(Z_PARAPET + h)], "wall": "muMast", "cap": "muMast", "noShadow": True})
# LA BANDERA DE COSTA RICA, EN SU MÁSTIL DEL PISO (la foto del usuario): a la derecha de la puerta del anexo vista desde la
# calle —al norte—, delante de su ventana. Es LA BANDERA DE LA CASA (`flag3d.js`, `materials.json → flags`), de tamaño
# `civica`: ondea como las del muelle
ANX_DOOR_V = r2(avg(REC_V0, ANX_V1) - 0.6)
# el mástil queda en el CÉSPED, metro y medio fuera del camino gris del anexo (que va de ANX_DOOR_V ± 0,8): a medio metro
# su pie se leía sobre ese camino
FLAG_V = r2(ANX_DOOR_V + 0.8 + 1.5)
# …y hacia la calle, en el césped de delante: el paño (2,6 m) vuela al oeste, hacia el anexo, así que el mástil va a algo
# más que el largo del paño de su frente (`ue`); a 0,7 m el paño entero quedaba sobre el techo del anexo
FLAG_U = r2(ue - 2.9)
FLAGS = [{"_": "la bandera de Costa Rica en su mástil del jardín, a la derecha de la puerta del anexo (foto del usuario), en el césped y fuera del camino del anexo",
          "atM": B(FLAG_U, FLAG_V), "country": "CR", "size": "civica"}]

# los anexos (la segunda aérea): la casa de bombas del norte, pegada a la pérgola, y los cuerpos bajos del sur
# EL ANEXO DEL NORTE (sv-norte): la casa de bombas, un cuerpo bajo y más chico que el edificio, de concreto claro con sus
# ALETAS ROJAS de bomberos y las tomas rojas contra incendios. Va del edificio hacia Avenida Centenario y se queda
# metro y medio antes de la acera
_an0 = rect_of(ab2, A2["annexNorth"])
_anw = (_an0[2] - _an0[0]) * 0.8
an = (r2(_an0[2] - _anw), r2(max(NW[1], NE[1]) - 0.05), r2(_an0[2]), 0.0)
an = (an[0], an[1], an[2], r2(min(north_v(an[0]), north_v(an[2])) + (_kerb_n - avg(NW[1], NE[1])) - 1.5))
an = (an[0], an[1], an[2], r2(min(an[3], _kerb_n - 1.5)))
tiers.append({"_": f"EL ANEXO DEL NORTE (la segunda aérea; sv-norte): la casa de bombas a {Z_ANNEX_N} m, de concreto claro con sus aletas rojas de bomberos, "
                   "la celosía y la tubería roja contra incendios; metro y medio antes de la acera de Avenida Centenario",
              "poly": quad(*an), "z": [0, Z_ANNEX_N], "wall": "muWall", "cap": "muRoofLow", "bands": [[0, 0.06, "muPlinth"], [0.88, 1, "muFireRed"]],
              "windows": {"z": [0.0, Z_ANNEX_N], "wM": 0.35, "everyM": 1.9, "ink": "muFireRed"},
              "openings": [cel(2, [0.2, 0.42], (1.1, r2(Z_ANNEX_N - 1.0))), cel(2, [0.58, 0.8], (1.1, r2(Z_ANNEX_N - 1.0)))]})
for k, du in enumerate((0.25, 0.5, 0.75)):
    u = an[0] + (an[2] - an[0]) * du
    tiers.append({"box": [0.3, 0.45], "at": B(u, an[3] + 0.18), "z": [0.5, 1.3], "wall": "muPipe", "cap": "muPipe", "noShadow": True,
                  **({"_": "las tomas rojas de la tubería contra incendios, en la cara norte"} if k == 0 else {})})
# LA PARADA DE AUTOBUSES de Avenida Centenario (sv-norte; OSM: «Puntarenas-Esparza (por Cruce de Barranca)», amenity=bus_station):
# en la acera, frente al jardín del norte. Techo blanco largo sobre postes blancos, la banca, y encima sus dos rótulos
# —«Cultura Gastronómica» e «Histórico», pintados, sin sus fotos—. Va en `under`: lo de la calle, bajo los árboles
_bsx, _bsy = 28920, 19054                          # el punto de OSM, en px de mundo (manifest → pois)
_bsu, _ = FR.from_world(_bsx, _bsy)
_bsu = r2(min(max(_bsu, 2.0 + 5.5), LU - 7.5))
_bsv = r2(_kerb_n + ACERA * 0.55)
_bl = 10.0
under = []
under.append({"_": "LA PARADA DE AUTOBUSES de Avenida Centenario: el techo blanco, largo, sobre sus postes",
              "poly": quad(_bsu - _bl / 2, _bsv - 0.95, _bsu + _bl / 2, _bsv + 0.95), "z": [2.55, 2.75], "wall": "muBusRoof", "cap": "muBusRoofTop"})
for k in range(5):
    uu = _bsu - _bl / 2 + 0.4 + (_bl - 0.8) * k / 4
    under.append({"box": [0.14, 0.14], "at": B(uu, _bsv + 0.7), "z": [0, 2.55], "wall": "muBusPost", "cap": "muBusPost"})
under.append({"_": "la banca", "poly": quad(_bsu - _bl / 2 + 0.6, _bsv + 0.35, _bsu + _bl / 2 - 0.6, _bsv + 0.8), "z": [0.4, 0.5], "wall": "muBusPost", "cap": "muBusBench"})
for k, (du, key) in enumerate(((-2.4, "busA"), (2.4, "busB"))):
    under.append({**({"_": "los dos rótulos de la parada, encima del techo, mirando a la calle"} if k == 0 else {}),
                  "box": [3.6, 0.12], "at": B(_bsu + du, _bsv + 0.95), "z": [2.75, 3.35], "wall": "muBusSign", "cap": "muBusSign",
                  "decal": {"edges": [2], "key": key}})
# LA PARTE BAJA DEL SUR VA A LA ESCALA DEL EDIFICIO (es el mismo edificio): estirada hasta Avenida 2 salía un techo
# plano enorme. Lo que sobra es el jardín del sur, que en la aérea mide ~15 m con sus almendros grandes
def south_edge(y):
    return gar(aerial2(0, y))[1]


asw = rect_of(ab2, A2["annexSouth"])
# EL RECTÁNGULO ELEVADO (el usuario; las rayitas negras de la aérea son su sombra sobre el techo del tramo sur): el
# mismo edificio, de pared a pared, con el techo MÁS ALTO que el de los dos pisos
Z_HIGH = r2(Z_PARAPET + 1.7)
_ra, _rb = asw[1], SW[1] + 0.05
_rect = [(east_at(_ra + 0.01), _ra), (west_at(_ra), _ra), (west_at(_rb), _rb), (east_at(_rb - 0.01), _rb)]
tiers.append({"_": "el último tramo del edificio de dos pisos, de pared a pared, con su techo PLANO a la altura del resto",
              "poly": poly_of(_rect), "z": [0, Z_PARAPET], "wall": "muWall", "cap": "muRoof",
              "bands": [[0, 0.03, "muPlinth"], [r2(Z_SLAB / Z_PARAPET), r2((Z_SLAB + 0.35) / Z_PARAPET), "muSlab"], [r2(Z_BAND / Z_PARAPET), 1, "muBand"]],
              "openings": [{"edge": 0, "f": [0.55, 0.75], "z": [0.3, r2(Z_SLAB - 0.4)], "ink": "muOchre"}]})
# EL TECHO ELEVADO VA SOBRE PILOTES que salen del techo plano (el usuario): una losa delgada a Z_HIGH, sus pilotes a lo
# largo de las orillas, y debajo el hueco abierto, con su sombra
_rc = (avg(*[p[0] for p in _rect]), avg(*[p[1] for p in _rect]))
_in = lambda p, m: (p[0] + (_rc[0] - p[0]) * m, p[1] + (_rc[1] - p[1]) * m)
k = 0
for a_, b_ in zip(_rect, _rect[1:] + _rect[:1]):
    a2, b2 = _in(a_, 0.06), _in(b_, 0.06)
    L = math.hypot(b2[0] - a2[0], b2[1] - a2[1])
    n = max(1, int(L / 3.2))
    for t in range(n):
        u, v = a2[0] + (b2[0] - a2[0]) * t / n, a2[1] + (b2[1] - a2[1]) * t / n
        tiers.append({**({"_": "los pilotes del techo elevado, que salen del techo plano"} if k == 0 else {}),
                      "box": [0.28, 0.28], "at": B(u, v), "z": [Z_PARAPET, Z_HIGH], "wall": "muPergolaPost", "cap": "muPergolaPost"})
        k += 1
tiers.append({"_": f"EL TECHO ELEVADO DEL SUR: una losa sobre sus pilotes a {Z_HIGH} m (las rayitas negras de la aérea son su sombra)",
              "poly": poly_of(_rect), "z": [Z_HIGH, r2(Z_HIGH + 0.3)], "wall": "muRoofEdge", "cap": "muRoof",
              # EL NOMBRE VA EN EL TECHO FLOTANTE (el usuario): plano, el más alto de la cuadra, donde se lee entero
              "capText": {"lines": ["MUNICIPALIDAD", "DE PUNTARENAS"], "atM": B(avg(*[p[0] for p in _rect]), avg(*[p[1] for p in _rect])),
                          "heightM": r2(min(1.3, 0.3 * abs(_rb - _ra))), "maxWM": r2(0.8 * abs(_rect[1][0] - _rect[0][0])),
                          "ink": "muRoofText", "rotDeg": 180}})
tiers.append({"_": "su sombra sobre el techo del tramo sur, a lo largo de su borde norte",
              "poly": quad(east_at(_rb + 0.8) + 0.2, _rb + 0.1, west_at(_rb + 0.8) - 0.2, _rb + 1.1),
              "z": [r2(RIM + 0.03), r2(RIM + 0.05)], "wall": "muRoofGap", "cap": "muRoofGap", "noShadow": True, "sortM": r2(ROOF_SORT + 0.05)})
a2w = rect_of(ab2, A2["annexSouthWest"])
tiers.append({"_": "…y su escalón más bajo del suroeste, el mismo edificio (la segunda aérea; ahí marca Google «Código Bech»: sin foto de su fachada, sin rótulo)",
              "poly": quad(a2w[0], a2w[1], a2w[2], asw[1] + 0.2), "z": [0, 3.6], "wall": "muWall", "cap": "muRoof", "bands": [[0, 0.04, "muPlinth"], [0.8, 1, "muBand"]],
              "openings": [{"edge": 0, "f": [0.15, 0.85], "z": [0.0, 2.6], "ink": "muGlass"}]})
SOUTH_FACE = min(asw[1], a2w[1])
# el anexo de servicio del costado oeste (sv-oeste-norte)
# EL PARQUEO VA EN LA MITAD NORTE DEL COSTADO DE CALLE 11, donde la calle se abre y cabe un carro (al sur la calle se
# angosta hasta 4 m de la pared), y el anexo de servicio queda al sur de él, contra la pared
_vpk = next(v / 2 for v in range(int(SOUTH_FACE * 2), int(NW[1] * 2)) if kerb11(v / 2) - west_at(v / 2) >= 6.6)
sv1 = r2(_vpk - 1.0)
sv0 = r2(sv1 - 7.0)
wu = west_at(avg(sv0, sv1))
WALL_W = lambda v: west_at(v) + 0.3                 # el andén al pie de la pared
# arranca donde ya cabe un carro: Calle 11 se angosta hacia Avenida 2
PK_V0 = r2(_vpk)
PK_V1 = r2(north_v(NW[0]) - PERG_D - 1.2)         # hasta antes de la pérgola: más al norte se montaba en la esquina del edificio
lot_pts = [(WALL_W(PK_V0), PK_V0), (kerb11(PK_V0), PK_V0), (kerb11(PK_V1), PK_V1), (WALL_W(PK_V1), PK_V1)]
low = []
ground_extra = []      # lo del piso que va bajo las aceras y bajo el edificio (`ground.extra`, `streets.js → paintOwnGround`)
ground_extra.append({"_": "EL PARQUEO DE ATRÁS (la aérea, sv-oeste-norte): asfalto entre la pared oeste y la acera de Calle 11, metido bajo la acera; lo que se maneja (`drive`, bulevar)",
                     "polyM": poly_of([(WALL_W(PK_V0) - 0.3, PK_V0), (kerb11(PK_V0) + 1.0, PK_V0), (kerb11(PK_V1) + 1.0, PK_V1), (WALL_W(PK_V1) - 0.3, PK_V1)]), "ink": "muAsphalt"})
# LAS DOS ENTRADAS VAN EN LAS DOS PUNTAS DEL PARQUEO (la aérea: un corte del cordón en cada punta), cada una de un
# carril, y los cajones parejos entre ellas, contra la pared: se entra por una punta, se recorre el pasillo y se sale
# por la otra
WAY_W = 6.0
ways = [(PK_V0, r2(PK_V0 + WAY_W)), (r2(PK_V1 - WAY_W), PK_V1)]
for k, (a_, b_) in enumerate(ways):
    low.append({**({"_": "las dos entradas del parqueo: el corte del cordón, sobre la acera de Calle 11 hasta la calzada"} if k == 0 else {}),
                "poly": poly_of([(kerb11(a_) - 0.3, a_), (kerb11(a_) + ACERA + 0.4, a_), (kerb11(b_) + ACERA + 0.4, b_), (kerb11(b_) - 0.3, b_)]),
                "z": [0, 0.026], "wall": "muAsphalt", "cap": "muAsphalt", "noShadow": True})
STALL_D = 4.6
s0, s1 = ways[0][1], ways[1][0]
n_st = max(1, int((s1 - s0) / 2.6))
first = True
for i in range(n_st + 1):
    v = s0 + (s1 - s0) * i / n_st
    low.append({**({"_": f"los {n_st} cajones, parejos de una entrada a la otra y de frente a la pared (sv-oeste-norte)"} if first else {}),
                "poly": poly_of([(WALL_W(v) + 0.1, v - 0.06), (WALL_W(v) + STALL_D, v - 0.06), (WALL_W(v) + STALL_D, v + 0.06), (WALL_W(v) + 0.1, v + 0.06)]),
                "z": [0.025, 0.035], "wall": "muStripe", "cap": "muStripe", "noShadow": True})
    first = False
# lo que se maneja (rectángulos del lote, escalonados con la calle) y las dos bocas, que arrancan donde termina el
# asfalto: en la punta angosta de Calle 11 la acera empieza antes que el borde del lote (`inM`)
drive, steps = [], 5
for i in range(steps):
    va, vb = PK_V0 + (PK_V1 - PK_V0) * i / steps, PK_V0 + (PK_V1 - PK_V0) * (i + 1) / steps
    u0 = r2(max(WALL_W(va), WALL_W(vb)) + 0.1)
    u1 = r2(min(kerb11(va), kerb11(vb), LU))
    drive.append({"id": f"parqueo{i}", "rectM": [u0, r2(va), u1, r2(vb)], **({"_": "el parqueo de atrás, adentro del lote"} if i == 0 else {})})
mouths = []
for a_, b_ in ways:
    name = "entradaSur" if a_ < avg(PK_V0, PK_V1) else "entradaNorte"
    k0 = min(kerb11(a_), kerb11(b_))
    drive.append({"id": name, "rectM": [r2(min(k0 - 0.5, LU - 0.5)), a_, LU, b_]})
    mouths.append({"id": name, "street": "Calle 11", "edge": "u1", "fromM": a_, "toM": b_, "inM": r2(max(0.0, LU - k0 + 0.3))})

# ── EL PISO ──────────────────────────────────────────────────────────────────────────────────────────────────
# EL CAMINO DE LADRILLO VA AL CENTRO DE LA ENTRADA PRINCIPAL: del tramo de la fachada bajo el techito (`_FT`–`_FB`) a la
# acera de Calle 9, de su mismo ancho; y una desviación corta al anexo, en su frente
# el camino cubre TODO el ancho del tramo bajo el techito (un poco más, para que nada de la entrada quede sobre el
# césped) y va de la fachada al borde de la acera, sin meterse en ella
PZ0, PZ1 = r2(min(_FT[1], _FB[1]) - 0.3), r2(max(_FT[1], _FB[1]) + 0.3)
ground_extra.append({"_": "el camino de la entrada principal, en ADOQUÍN (la foto del usuario): todo el ancho del tramo bajo el techito, de la acera a la fachada; bajo la acera y bajo la fachada, así llega justo a las dos",
                     "polyM": quad(-1.0, PZ0, _FT[0] + 0.6, PZ1), "ink": "muPaver", "pavers": True})
# EL ANEXO TIENE SU PROPIA ENTRADA DESDE LA ACERA (la foto del usuario): un camino de concreto gris, sin adoquín, recto a su puerta
AP0, AP1 = r2(ANX_DOOR_V - 0.8), r2(ANX_DOOR_V + 0.8)
ground_extra.append({"_": "la entrada propia del anexo: concreto gris, sin adoquín, de la acera a su puerta",
                     "polyM": quad(-1.0, AP0, ue + 0.4, AP1), "ink": "muConcretePath"})
MOTO0 = PZ0
PZ1_PATH = PZ1
PZ1 = r2(max(PZ1, AP1))
bl = rect_of(ag, G["brightLawn"])
# (el cuadro de césped claro del jardín norte se quitó: con el edificio a su tamaño real caía sobre el techo)


def planters(p0, p1, first=False, every=3.0, length=1.5):
    """LAS BANCAS DE ARCO (sv-este-entrada, sv-sur): bloques sueltos de concreto, cada uno con dos arcos, de metro y
    medio, puestos cada `every` metros. Seguidas se leían desde arriba como una raya blanca alrededor de la cuadra"""
    L = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
    if L < length:
        return
    ux, uy = (p1[0] - p0[0]) / L, (p1[1] - p0[1]) / L
    nx, ny = -uy * 0.3, ux * 0.3
    n = max(1, int((L - length) / every) + 1)
    pad = (L - length - (n - 1) * every) / 2
    for i in range(n):
        a = pad + i * every
        q0 = (p0[0] + ux * a, p0[1] + uy * a)
        q1 = (q0[0] + ux * length, q0[1] + uy * length)
        t = {"poly": [B(q0[0] - nx, q0[1] - ny), B(q1[0] - nx, q1[1] - ny), B(q1[0] + nx, q1[1] + ny), B(q0[0] + nx, q0[1] + ny)],
             "z": [0, 0.6], "wall": "muPlanter", "cap": "muPlanterTop",
             "openings": [{"edge": e, "f": f, "z": [0, 0.4], "ink": "muPlanterShade", "shape": "arch"} for e in (0, 2) for f in ([0.1, 0.45], [0.55, 0.9])]}
        if first and i == 0:
            t["_"] = planters.__doc__.split("\n")[0].strip()
        low.append(t)


# LAS BANCAS BORDEAN EL CAMINO: al sur, de la acera a la fachada; al norte, de la acera hasta el desvío, y ahí doblan
planters((0.4, PZ0 - 0.35), (_FT[0] - 0.1, PZ0 - 0.35), True, every=2.6)
planters((0.4, PZ1_PATH + 0.35), (ue - 0.8, PZ1_PATH + 0.35), every=2.6)
# …y LOS JARDINES: el césped de Calle 9 (cortado por los dos caminos), el jardín del sur y el del norte
planters((0.7, 2.5), (0.7, MOTO0 - 1.2))
planters((0.7, AP1 + 1.2), (0.7, an[1] - 0.5))
planters((2.5, 0.7), (WALL_W(0.7) + 0.5, 0.7))
planters((2.5, _kerb_n - 0.7), (an[0] - 1.0, _kerb_n - 0.7))

# los arbustos al pie de las fachadas (sv-este-sur, sv-sur): verdes, con ixoras en flor de vez en cuando
# LOS ARBUSTOS VAN EN EL CUERPO DEL EDIFICIO, no en `low`: el cuerpo se ordena por altura y quedan detrás de sus paredes;
# en la capa del piso se pintaban después del edificio y la perspectiva los ponía sobre la orilla del techo
k = 0
v = SE[1] + 1.5
while v < NE[1] - 1.0:
    if not (MOTO0 - 0.6 < v < max(PZ1, REC_V1) + 0.8):       # ni en el camino ni delante del anexo de la entrada
        tiers.append({**({"_": "los arbustos al pie de las fachadas: verdes, con ixoras rojas de a ratos (sv-este-sur, sv-sur)"} if k == 0 else {}),
                    "disc": 0.55, "n": 8, "at": B(east_at(v) - 0.95, v), "z": [0, 0.8], "wall": "muShrub", "cap": "muIxora" if k % 3 == 1 else "muShrubTop"})
        k += 1
    v += 2.6
u = SE[0] + 1.2
while u < SW[0] - 6.0:
    tiers.append({"disc": 0.55, "n": 8, "at": B(u, SOUTH_FACE - 0.95), "z": [0, 0.8], "wall": "muShrub", "cap": "muIxora" if k % 3 == 1 else "muShrubTop"})
    k += 1
    u += 2.6
for px in G["shrubsNorth"]:
    su, sv = ag(*px)
    if sv < max(NW[1], NE[1]) + 0.8 or (an[0] - 0.8 < su < an[2] + 0.8 and sv < an[3] + 0.8):
        continue                                    # ninguno sobre el edificio ni sobre la casa de bombas
    tiers.append({"disc": 0.9, "n": 9, "at": B(su, sv), "z": [0, 1.0], "wall": "muShrub", "cap": "muShrubTop"})


def tree_at(px):
    """un árbol de la aérea → el lote. Ninguno en la bahía, en la acera de atrás ni contra una pared: los que caen
    ahí se corren al borde de la acera de Calle 11 (árboles de acera, en su cajuela) o fuera del edificio; los del
    césped de Calle 9, a la mitad del césped (con el pie sobre un arbusto no se plantan, `flora.js → buildingFit`)"""
    u, v = ag(*px)
    u, v = min(max(u, 0.8), kerb11(v) + ACERA * 0.55), min(max(v, 0.8), LV - 0.8)
    if u > WALL_W(v) - 0.3 and PK_V0 - 0.5 < v < PK_V1 + 0.5:
        u = kerb11(v) + ACERA * 0.55                # árboles de acera, en su cajuela: el parqueo llega hasta el cordón
        for a_, b_ in ways:
            if a_ - 1.8 < v < b_ + 1.8:
                v = b_ + 2.0 if a_ <= PK_V0 + 0.1 else a_ - 2.0
    if u < min(SE[0], NE[0]) + 1 and MOTO0 - 2.0 < v < PZ1 + 2.0:   # ninguno sobre el camino de ladrillo
        v = MOTO0 - 2.4 if v < avg(MOTO0, PZ1) else PZ1 + 2.4
    if u < min(SE[0], NE[0]) and SOUTH_FACE - 0.8 < v < an[3] + 0.8:
        u = 1.4
    elif min(SE[0], NE[0]) - 0.8 < u < max(SW[0], NW[0]) + 0.5 and SOUTH_FACE - 0.8 < v < an[3] + 0.8:
        u = min(SE[0], NE[0]) - 1.5 if u < avg(SE[0], SW[0]) else max(SW[0], NW[0]) + 1.0
    return u, v


def acera_ring():
    """LA ACERA ALREDEDOR DE LA CUADRA, EN ADOQUÍN (el usuario): cuatro franjas entre el borde de adentro de la acera
    (el cuadrilátero de los cordones, `GQ`) y el de afuera, a lo ancho de la acera de cada calle"""
    q = list(GQ)
    c = (avg(*[p[0] for p in q]), avg(*[p[1] for p in q]))
    lines = []
    for i in range(4):
        a, b = q[i], q[(i + 1) % 4]
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dy)
        nx, ny = -dy / L, dx / L
        if (a[0] - c[0]) * nx + (a[1] - c[1]) * ny < 0:
            nx, ny = -nx, -ny
        w = ACERA - 0.15
        lines.append(((a[0] + nx * w, a[1] + ny * w), (dx, dy)))
    outer = []
    for i in range(4):
        (p, d), (r, e) = lines[i - 1], lines[i]
        den = d[0] * e[1] - d[1] * e[0]
        t = ((r[0] - p[0]) * e[1] - (r[1] - p[1]) * e[0]) / den
        outer.append((p[0] + d[0] * t, p[1] + d[1] * t))
    out = []
    for i in range(4):
        j = (i + 1) % 4
        out.append({**({"_": acera_ring.__doc__.split(chr(10))[0].strip()} if i == 0 else {}),
                    "polyM": poly_of([q[i], q[j], outer[j], outer[i]]), "ink": "muPaver", "pavers": True})
    return out


def grown(q, m):
    """el cuadrilátero de la cuadra, crecido `m` metros hacia afuera: el piso se mete bajo las aceras"""
    cu_, cv_ = avg(*[p[0] for p in q]), avg(*[p[1] for p in q])
    out = []
    for p in q:
        du, dv = p[0] - cu_, p[1] - cv_
        L = math.hypot(du, dv) or 1
        out.append((p[0] + du / L * m * 1.42, p[1] + dv / L * m * 1.42))
    return out


body = {
    "_note": "LA MUNICIPALIDAD DE PUNTARENAS, el antiguo edificio del OIJ, y su cuadra entera: la huella y el jardín de OSM llevados de cuadrilátero a cuadrilátero a la cuadra del juego (el edificio con una semejanza pareja), las dos aéreas registradas contra la huella, la bahía de Calle 11 como la del Paseo y las alturas medidas con la cámara de cada vista de calle. Receta de `tools/gen_municipalidad_body.py` con el calco de `tools/municipalidad_trace.json`.",
    "perspective": True,
    "tiers": tiers, "low": low, "under": under, "flags": FLAGS, "placeM": [0, 0],
    "trees": [{"atM": B(*tree_at(t["at"])), "k": t["k"], "s": t["s"], **({"_": t["_"]} if "_" in t else {})} for t in AE["trees"]],
    "ground": {"polyM": poly_of(grown(GQ, 1.2)), "ink": "muLawn", "extra": ground_extra, "overAcera": acera_ring(),
               "pavers": {"joint": "muPaverJoint", "rowM": 0.45, "brickM": 0.9, "jointM": 0.06,
                          "_": "el adoquín rojizo de la acera y de la entrada principal (la foto del usuario), a trabazón"},
               "_": "EL PISO ES LA CUADRA ENTERA, el cuadrilátero de sus cuatro cordones crecido bajo las aceras (como el de la ACON): sin la cuña de tierra que dejaba el lote rectangular contra Calle 11"},
}

# ── las pruebas que se pueden hacer sin pintar ───────────────────────────────────────────────────────────────
if max(AERIAL_RES, AERIAL2_RES) > 1.5:
    raise SystemExit(f"[municipalidad] una aérea no casa con la huella de OSM: residuos {AERIAL_RES:.2f} / {AERIAL2_RES:.2f} m")
if FITS["sv-este-sur"]["residualPx"] > 3:
    raise SystemExit(f"[municipalidad] la cámara de Calle 9 no casa con la esquina de OSM: {FITS['sv-este-sur']}")
if not (8.5 < Z_PARAPET < 12):
    raise SystemExit(f"[municipalidad] la cornisa sale a {Z_PARAPET} m: alguna cámara está mal puesta")
if min(kerb11(PK_V0) - WALL_W(PK_V0), kerb11(PK_V1) - WALL_W(PK_V1)) < 6.0:
    raise SystemExit("[municipalidad] el parqueo de atrás no deja pasar un carro")
for t in tiers:
    for u, v in (t.get("poly") or []):
        if not (abs(u) < LU / 2 + abs(FR.slope) * LV / 2 + 4.0 and abs(v) < LV / 2 + 1.0):
            raise SystemExit(f"[municipalidad] un bloque se sale de la cuadra: {t.get('_', '')[:50]} ({u}, {v})")

MEASURES = {"parapet": Z_PARAPET, "band": Z_BAND, "slab": Z_SLAB, "panel": Z_PANEL, "glass": Z_GLASS,
            "annexN": Z_ANNEX_N, "annexS": Z_ANNEX_S, "service": Z_SERVICE, "aerialResM": [r2(AERIAL_RES), r2(AERIAL2_RES)], "fits": FITS,
            "BS": BS, "quad": [[r2(a), r2(b)] for a, b in GQ], "eastLawn": r2(min(SE[0], NE[0])),
            "parking": r2(min(kerb11(PK_V0) - WALL_W(PK_V0), kerb11(PK_V1) - WALL_W(PK_V1))), "parkingV": [PK_V0, PK_V1],
            "southGarden": r2(SOUTH_FACE), "northGarden": r2(LV - an[3])}


def overlay():
    """la huella de OSM reproyectada, las alturas medidas y las marcas, sobre cada foto"""
    base = os.path.join(ROOT, "logs", "municipalidad")
    heights = {"edificio": Z_PARAPET}
    rings = {"edificio": RING}
    for name, cam in CAMS.items():
        cm = T["cameras"][name]
        marks = []
        for k, m in (cm.get("marks") or {}).items():
            marks.append((*m["px"], k))
        g = cm.get("ground") or {}
        if g:
            marks.append((*g["foot"], "pie"))
            marks += [(*px, k) for k, px in g["marks"].items()]
        title = f"{name}  cornisa {Z_PARAPET} m" + (f"  pose {FITS[name]}" if name in FITS else "")
        H.overlay(os.path.join(base, f"{name}.jpg"), os.path.join(base, f"trace-{name}.png"), cam, rings, marks, heights, title)
    # la aérea: las cajas calcadas y la huella
    from PIL import Image, ImageDraw
    im = Image.open(os.path.join(base, AE["image"])).convert("RGB")
    d = ImageDraw.Draw(im)
    d.polygon([tuple(p) for p in AE["osmCorners"]], outline=(255, 230, 0), width=3)
    for k in ("annexNorth", "skylight", "entryRecess", "annexSouthWest", "annexSouthEast", "rooftopNorth"):
        r = AE[k]
        d.rectangle(r, outline=(255, 0, 255), width=3)
        d.text((r[0] + 4, r[1] + 4), k, fill=(255, 0, 255))
    for t in AE["trees"]:
        x, y = t["at"]
        d.ellipse([x - 12, y - 12, x + 12, y + 12], outline=(0, 255, 0), width=3)
    im.save(os.path.join(base, "trace-aereo.png"))
    print("[municipalidad] overlay -> logs/municipalidad/trace-*.png")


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
    text = write(text, "municipalidad", body)
    json.loads(text)
    if "--check" not in sys.argv:
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(text)
        # el parqueo y sus entradas desde Calle 11 salen de la aérea: el lote los lleva escritos
        P["drive"], P["mouths"] = drive, mouths
        with open(HIST_PATH, "w", encoding="utf-8") as fh:
            json.dump(HIST, fh, ensure_ascii=False, indent=2)
            fh.write("\n")
    if "--overlay" in sys.argv:
        overlay()
    print(f"[municipalidad] {len(tiers)} bloques, {len(low)} en el piso; medidas {json.dumps(MEASURES)}")
