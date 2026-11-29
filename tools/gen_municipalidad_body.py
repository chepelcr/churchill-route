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
  tierra a la vista. El EDIFICIO va con una semejanza (`BS`, pareja, para no deformarlo); las alturas no se tocan.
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
_east_r = min(_ring_r[1][0], _ring_r[2][0])
#: el césped de Calle 9 (la aérea: 5 m de la pared a la acera; aquí lo que cabe con la bahía de atrás)
EAST_LAWN = 4.2
_v_c = QUAD(*BC_R)[1]


def _place(bs):
    return (EAST_LAWN + bs * (BC_R[0] - _east_r), _v_c)


def _fits(bs):
    bc = _place(bs)
    for p in _ring_r[0], _ring_r[3]:                  # las esquinas de la pared oeste
        u, v = bc[0] + bs * (p[0] - BC_R[0]), bc[1] + bs * (p[1] - BC_R[1])
        if u > walk_in(v) - 0.6:
            return False
    return True


#: EL EDIFICIO SE ENCOGE PAREJO, lo más grande que deja el césped de Calle 9 y la bahía con su acera de Calle 11
BS = next(round(b / 100, 2) for b in range(80, 50, -1) if _fits(b / 100))
#: EL NORTE: el anexo blanco de bombas llega del edificio a la acera de Avenida Centenario (la segunda aérea: su
#: borde norte toca la acera). El edificio sube hasta dejarle eso —su fondo real, 5,7 m, al 80 % de la cuadra— y
#: el jardín del norte queda en lo que la aérea muestra, no en lo que sobraba
NORTH_GAP = 4.6
_vn_r = max(p[1] for p in _ring_r)
_kerb_n = (G_NE[1] + G_NW[1]) / 2
BC_G = (_place(BS)[0], _kerb_n - NORTH_GAP - BS * (_vn_r - BC_R[1]))


def bld(p):
    """un punto real que es del EDIFICIO → el lote del juego (la semejanza)"""
    return BC_G[0] + BS * (p[0] - BC_R[0]), BC_G[1] + BS * (p[1] - BC_R[1])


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
openings += celosia(SEGS["tramoA"], [0.08, 0.92], (Z_CEL_E[0] + 0.4, Z_BAND - 0.3), L("tramoA"))
openings += celosia(SEGS["tramoA"], [0.30, 0.92], (0.5, Z_SLAB - 0.4), L("tramoA"))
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
tiers = [{
    "_": f"EL EDIFICIO: la huella de OSM (way/232194006) llevada a la cuadra del juego con una semejanza de {BS} (las alturas no se tocan), "
         "con la fachada escalonada de Calle 9 que muestran la segunda aérea y el trazo del usuario. "
         f"Cornisa a {Z_PARAPET} m (Calle 9 y la entrada, dos cámaras), banda ocre desde {Z_BAND}, losa del segundo piso a {Z_SLAB}; "
         "las juntas pardas son las pilastras de los paños; las rejillas, café oscuro con su trama de bloque",
    "poly": poly_of(main_poly), "z": [0, Z_PARAPET], "wall": "muWall", "cap": "muRoof",
    "bands": BANDS,
    "windows": {"z": [0.3, r2(Z_BAND - 0.1)], "wM": 0.3, "everyM": 4.6, "ink": "muJoint"},
    "openings": openings,
}]

# EL BLOQUE DE LA ENTRADA ES UN ANEXO DE UN PISO pegado a la fachada (el cuadro azul del usuario en la segunda aérea):
# sale del retiro hasta la línea del ala norte, y su frente es la piedra con el nombre y el escudo (estampado `muni`,
# en fracciones de la foto u18), con la puerta de vidrio abajo entre sus dos columnas. Parado en el piso: levantado a
# la altura de la lámina de la foto, desde arriba se leía como un cuadro montado en el techo
blk = [(ue, REC_V0), (ue, REC_V1), (eb[2], REC_V1), (eb[2], REC_V0)]
Z_ENTRY = r2(Z_SLAB + 1.6)
# EL NOMBRE EN EL TECHO, EN EL PAÑO SUR, AL ESTE DE SU LIMATESA (la segunda aérea: la limatesa sur baja de (703, 1471)
# a (510, 1761); al este de ella el paño está libre hasta la fachada). Una tira propia, blanca como el techo y apenas
# encima de él, para que ninguna raya le pase por encima
_ty = 1625
_hx = 703 + (_ty - 1471) * (510 - 703) / (1761 - 1471)
_tu1, _tv = ab2(940, _ty)
_tu0, _ = ab2(_hx + 25, _ty)
_th = 3.6
tiers.append({"_": "el nombre pintado en el techo, en el paño sur, lejos de las limatesas y del anexo de la entrada",
              "poly": quad(_tu1, _tv - _th / 2, _tu0, _tv + _th / 2), "z": [Z_PARAPET, r2(Z_PARAPET + 0.04)], "wall": "muRoof", "cap": "muRoof", "noShadow": True,
              "capText": {"lines": ["MUNICIPALIDAD", "DE PUNTARENAS"], "atM": B(avg(_tu0, _tu1), _tv),
                          "heightM": 1.45, "maxWM": r2(0.9 * abs(_tu0 - _tu1)), "ink": "muRoofText", "rotDeg": 180}})

# EL ANEXO DE LA ENTRADA SE PINTA DESPUÉS DEL CUERPO PRINCIPAL (`overhead`): un cuerpo se pinta por la altura de sus
# bloques, y la pared de diez metros del edificio —que está DETRÁS del anexo— le pintaba encima a su franja de piedra
entry = []
entry.append({
    "_": f"EL ANEXO DE LA ENTRADA (segunda aérea; u18, sv-este-entrada): un piso de {Z_ENTRY} m. Abajo, el vidrio de la entrada entre sus columnas",
    "poly": poly_of([(ue + 0.5, REC_V0 + 0.6), (ue + 0.5, REC_V1 - 0.6), (eb[2], REC_V1 - 0.6), (eb[2], REC_V0 + 0.6)]),
    "z": [0, Z_GLASS], "wall": "muGlass", "cap": "muGlass",
    "openings": [{"edge": 0, "f": [0.47, 0.53], "z": [0, Z_GLASS], "ink": "muDoorFrame"}],
})
entry.append({
    "_": "…y arriba la franja de travertino, a ras del ala norte, con el escudo —su silueta, sin su dibujo— y el nombre en su estampado",
    "poly": poly_of(blk), "z": [Z_GLASS, Z_ENTRY], "wall": "muStone", "cap": "muRoofLow", "sortM": Z_ENTRY,
    "bands": [[0.0, 0.06, "muStoneEdge"]], "decal": {"edges": [0], "key": "muni"},
})
for k, vv in enumerate((REC_V0 + 0.35, REC_V1 - 0.35)):
    entry.append({**({"_": "las dos columnas de la entrada (u18 `columns`)"} if k == 0 else {}),
                  "box": [0.45, 0.45], "at": B(ue - 0.25, vv), "z": [0, Z_GLASS], "wall": "muStone", "cap": "muStoneCap"})
# los equipos del aire pegados a la fachada (u18 `acUnits`)
for (uu, vv, zz) in ((east_at(REC_V1 + 1.2) - 0.25, REC_V1 + 1.2, Z_WING_SLAB[0] - 0.3), (ue + 1.6, REC_V0 + 1.2, 0.4)):
    tiers.append({"box": [0.4, 0.9], "at": B(uu, vv), "z": [r2(zz), r2(zz + 0.6)], "wall": "muAcUnit", "cap": "muAcUnit"})

# ── EL TECHO (la segunda aérea): los dos paños con su limatesa, el tragaluz, la pérgola, los equipos del aire ──
# LA LIMATESA, como raya: el paño entero sombreado tapaba el nombre pintado en el techo
for key, (i0, i1), label in (("roofShadeNorth", (0, 2), "la limatesa del techo norte (la segunda aérea: la diagonal desde la esquina noreste)"),
                             ("roofShadeSouth", (0, 1), "…y la del techo sur")):
    (a0, b0), (a1, b1) = ab2(*A2[key][i0]), ab2(*A2[key][i1])
    L = math.hypot(a1 - a0, b1 - b0)
    nu, nv = -(b1 - b0) / L * 0.18, (a1 - a0) / L * 0.18
    tiers.append({"_": label, "poly": poly_of([(a0 - nu, b0 - nv), (a1 - nu, b1 - nv), (a1 + nu, b1 + nv), (a0 + nu, b0 + nv)]),
                  "z": [Z_PARAPET, r2(Z_PARAPET + 0.03)], "wall": "muRoofShade", "cap": "muRoofShade", "noShadow": True})
lw = rect_of(ab2, A2["lightwell"])
tiers.append({"_": "el tragaluz del medio del techo (la segunda aérea: la caja larga entre los dos paños)",
              "poly": quad(*lw), "z": [r2(Z_PARAPET - 0.2), r2(Z_PARAPET + 0.9)], "wall": "muWall", "cap": "muRoofLight", "bands": [[0.3, 0.85, "muGlass"]]})
sl = rect_of(ab2, A2["lightwellSlot"])
tiers.append({"poly": quad(*sl), "z": [r2(Z_PARAPET + 0.9), r2(Z_PARAPET + 0.95)], "wall": "muGlass", "cap": "muGlass", "noShadow": True})
pg = rect_of(ab2, A2["pergola"])
n_post = max(4, int((A2["pergola"][2] - A2["pergola"][0]) / A2["pergolaPostEveryPx"]))
for i in range(n_post + 1):
    u = pg[0] + (pg[2] - pg[0]) * i / n_post
    tiers.append({**({"_": "LA PÉRGOLA DEL BORDE NORTE (la segunda aérea): postes blancos y vigas de madera a lo largo de toda la cornisa"} if i == 0 else {}),
                  "box": [0.3, 0.3], "at": B(u, pg[3] - 0.3), "z": [Z_PARAPET, r2(Z_PARAPET + 1.0)], "wall": "muPergolaPost", "cap": "muPergolaPost"})
for (va, vb) in ((pg[3] - 0.45, pg[3] - 0.15), (pg[1] + 0.15, pg[1] + 0.45)):
    tiers.append({"poly": quad(pg[0], va, pg[2], vb), "z": [r2(Z_PARAPET + 0.85), r2(Z_PARAPET + 1.05)], "wall": "muPergolaBeam", "cap": "muPergolaBeam"})
for i in range(int((pg[2] - pg[0]) / 0.9)):
    u = pg[0] + 0.45 + i * 0.9
    tiers.append({"poly": quad(u - 0.07, pg[1] + 0.15, u + 0.07, pg[3] - 0.15), "z": [r2(Z_PARAPET + 1.05), r2(Z_PARAPET + 1.15)],
                  "wall": "muPergolaBeam", "cap": "muPergolaBeam", "noShadow": True})
ac = A2["acSouth"]
for i in range(ac["n"]):
    x = ac["x"][0] + (ac["x"][1] - ac["x"][0]) * (i + 0.5) / ac["n"]
    tiers.append({**({"_": "los equipos del aire en el borde sur del techo (la segunda aérea: la fila de puntos oscuros)"} if i == 0 else {}),
                  "box": [1.1, 0.9], "at": B(*ab2(x, ac["y"] - 25)), "z": [Z_PARAPET, r2(Z_PARAPET + 0.8)], "wall": "muMachine", "cap": "muMachineTop"})
# las antenas
for (u, v, h) in ((SE[0] + 4.0, avg(REC_V0, REC_V1) + 1.0, 6.5), (avg(NE[0], NW[0]) + 3, NE[1] - 12, 4.5)):
    tiers.append({"box": [0.3, 0.3], "at": B(u, v), "z": [Z_PARAPET, r2(Z_PARAPET + h)], "wall": "muMast", "cap": "muMast", "noShadow": True})
# la bandera de Costa Rica sobre el ala norte de la entrada
fu, fv = ue + 2.0, REC_V1 + 2.0
tiers.append({"_": "la bandera de Costa Rica sobre el ala norte de la entrada (sv-este-entrada)",
              "box": [0.14, 0.14], "at": B(fu, fv), "z": [Z_PARAPET, r2(Z_PARAPET + 4.6)], "wall": "muMast", "cap": "muMast"})
tiers.append({"box": [0.05, 1.7], "at": B(fu, fv + 0.9), "z": [r2(Z_PARAPET + 3.4), r2(Z_PARAPET + 4.5)],
              "wall": "muFlagBlue", "cap": "muFlagBlue", "noShadow": True,
              "bands": [[0.167, 0.333, "muFlagWhite"], [0.333, 0.667, "muFlagRed"], [0.667, 0.833, "muFlagWhite"]]})

# los anexos (la segunda aérea): la casa de bombas del norte, pegada a la pérgola, y los cuerpos bajos del sur
an = rect_of(ab2, A2["annexNorth"])
an = (an[0], max(NW[1], NE[1]) - 0.05, an[2], r2(_kerb_n - 0.3))     # del edificio a la acera de Avenida Centenario
tiers.append({"_": f"EL ANEXO DEL NORTE (la segunda aérea; sv-norte): la casa de bombas a {Z_ANNEX_N} m, del edificio a la acera de Avenida Centenario, con aletas, celosía y la tubería roja contra incendios",
              "poly": quad(*an), "z": [0, Z_ANNEX_N], "wall": "muWall", "cap": "muRoofLow", "bands": [[0.86, 1, "muBand"]],
              "windows": {"z": [0.2, r2(Z_ANNEX_N - 0.5)], "wM": 0.4, "everyM": 2.2, "ink": "muJoint"},
              "openings": [cel(2, [0.15, 0.32], (1.0, r2(Z_ANNEX_N - 1.2))), cel(2, [0.55, 0.72], (1.0, r2(Z_ANNEX_N - 1.2)))]})
for k, du in enumerate((0.3, 0.75)):
    u = an[0] + (an[2] - an[0]) * du
    tiers.append({"box": [0.35, 0.5], "at": B(u, an[3] - 0.3), "z": [0.6, 1.4], "wall": "muPipe", "cap": "muPipe", "noShadow": True,
                  **({"_": "las bocas rojas de la tubería contra incendios"} if k == 0 else {})})
# LOS ANEXOS DEL SUR VAN DEL EDIFICIO HACIA AVENIDA 2 en la proporción de la cuadra (su borde sur con la afín de la
# cuadra, no con la semejanza del edificio): como el del norte, llenan lo que en la aérea es suyo, y el jardín del
# sur queda del tamaño que tiene
def south_edge(y):
    return gar(aerial2(0, y))[1]


asw = rect_of(ab2, A2["annexSouth"])
asw = (asw[0], r2(south_edge(A2["annexSouth"][3])), asw[2], asw[3])
tiers.append({"_": f"el anexo bajo del sur, de lado a lado del edificio (la segunda aérea), a {Z_ANNEX_S} m (sv-oeste-sur)",
              "poly": quad(asw[0], asw[1], asw[2], SE[1] + 0.2), "z": [0, Z_ANNEX_S], "wall": "muWall", "cap": "muRoofLow", "bands": [[0.82, 1, "muBand"]],
              "openings": [{"edge": 0, "f": [0.55, 0.75], "z": [0.3, r2(Z_ANNEX_S - 0.9)], "ink": "muOchre"}]})
a2w = rect_of(ab2, A2["annexSouthWest"])
a2w = (a2w[0], r2(south_edge(A2["annexSouthWest"][3])), a2w[2], a2w[3])
tiers.append({"_": "el cuerpo más bajo del suroeste (la segunda aérea; ahí marca Google «Código Bech»: sin foto de su fachada, sin rótulo)",
              "poly": quad(a2w[0], a2w[1], a2w[2], asw[1] + 0.2), "z": [0, 3.6], "wall": "muWall", "cap": "muRoofLow",
              "openings": [{"edge": 0, "f": [0.15, 0.85], "z": [0.0, 2.6], "ink": "muGlass"}]})
SOUTH_FACE = min(asw[1], a2w[1])
# el anexo de servicio del costado oeste (sv-oeste-norte)
sv0, sv1 = SW[1] + 0.56 * (NW[1] - SW[1]), SW[1] + 0.74 * (NW[1] - SW[1])
wu = west_at(avg(sv0, sv1))
tiers.append({"_": f"el anexo de servicio del costado de Calle 11 (sv-oeste-norte): {Z_SERVICE} m, con su puerta y el paño amarillo",
              "poly": quad(wu - 0.2, sv0, wu + 1.8, sv1), "z": [0, Z_SERVICE], "wall": "muWall", "cap": "muRoofLow",
              "openings": [{"edge": 1, "f": [0.15, 0.3], "z": [0, 2.2], "ink": "muDoor"}, {"edge": 1, "f": [0.45, 0.75], "z": [0.4, r2(Z_SERVICE - 0.4)], "ink": "muYellow"}]})

# ── EL PARQUEO DE ATRÁS: pegado a la pared oeste, con sus dos entradas por la acera de Calle 11 ──────────────
WALL_W = lambda v: west_at(v) + 0.6                 # el andén al pie de la pared
# arranca donde ya cabe un carro: Calle 11 se angosta hacia Avenida 2
PK_V0 = r2(SOUTH_FACE + 1.0)
while kerb11(PK_V0) - WALL_W(PK_V0) < 6.4 and PK_V0 < sv0 - 12:
    PK_V0 = r2(PK_V0 + 0.5)
PK_V1 = r2(sv0 - 0.6)                               # hasta el anexo de servicio (sv-oeste-norte)
lot_pts = [(WALL_W(PK_V0), PK_V0), (kerb11(PK_V0), PK_V0), (kerb11(PK_V1), PK_V1), (WALL_W(PK_V1), PK_V1)]
low = []
low.append({"_": "EL PARQUEO DE ATRÁS (la aérea, sv-oeste-norte): asfalto entre la pared oeste y la acera de Calle 11, que sigue a la calle en su inclinación; lo que se maneja (`drive`, bulevar)",
            "poly": poly_of(lot_pts), "z": [0, 0.025], "wall": "muAsphalt", "cap": "muAsphalt", "noShadow": True})
# LAS DOS ENTRADAS VAN EN LAS DOS PUNTAS DEL PARQUEO (la aérea: un corte del cordón en cada punta), cada una de un
# carril, y los cajones parejos entre ellas, contra la pared: se entra por una punta, se recorre el pasillo y se sale
# por la otra
WAY_W = 6.0
ways = [(PK_V0, r2(PK_V0 + WAY_W)), (r2(PK_V1 - WAY_W), PK_V1)]
for k, (a_, b_) in enumerate(ways):
    low.append({**({"_": "las dos entradas del parqueo, en sus dos puntas, por la acera de Calle 11 (la acera se abre: `mouths`)"} if k == 0 else {}),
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
low.append({"_": "el andén de concreto alrededor del edificio",
            "poly": quad(min(SE[0], NE[0]) - 1.0, SOUTH_FACE - 1.0, max(SW[0], NW[0]) + 0.9, an[3] + 0.8),
            "z": [0, 0.015], "wall": "muPave", "cap": "muPave", "noShadow": True})
PZ0, PZ1 = r2(REC_V0 - 0.4), r2(REC_V1 + 0.4)
low.append({"_": "la plaza de ladrillo de la entrada, de la acera de Calle 9 al anexo, CENTRADA en su frente (sv-este-entrada, u18)",
            "poly": quad(-0.8, PZ0, ue + 0.2, PZ1), "z": [0, 0.03], "wall": "muBrick", "cap": "muBrick", "noShadow": True})
MOTO0 = r2(PZ0 - 6.0)
low.append({"_": "la franja de adoquín donde parquean las motos, al sur de la entrada, de la acera hasta la fachada (sv-este-entrada)",
            "poly": poly_of([(-0.8, MOTO0), (east_at(MOTO0 + 0.3) - 0.1, MOTO0), (east_at(PZ0 - 0.3) - 0.1, PZ0), (-0.8, PZ0)]),
            "z": [0, 0.03], "wall": "muPave", "cap": "muPave", "noShadow": True})
bl = rect_of(ag, G["brightLawn"])
low.append({"_": "el césped claro del jardín del norte (la aérea)", "poly": quad(*bl), "z": [0, 0.02], "wall": "muLawnBright", "cap": "muLawnBright", "noShadow": True})


def planters(p0, p1, first=False):
    """las maceteras de arcos de los cuadros de césped de la entrada (sv-este-entrada). Las de las orillas de la
    cuadra no van: desde arriba se leían como una raya blanca alrededor de toda la cuadra"""
    L = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
    if L < 0.8:
        return
    n = max(1, int(L / 0.7))
    ux, uy = (p1[0] - p0[0]) / L, (p1[1] - p0[1]) / L
    nx, ny = -uy * 0.22, ux * 0.22
    t = {"poly": [B(p0[0] - nx, p0[1] - ny), B(p1[0] - nx, p1[1] - ny), B(p1[0] + nx, p1[1] + ny), B(p0[0] + nx, p0[1] + ny)],
         "z": [0, 0.45], "wall": "muPlanter", "cap": "muPlanterTop",
         "openings": [{"f": [r2((k + 0.18) / n), r2((k + 0.82) / n)], "z": [0, 0.3], "ink": "muPlanterShade", "shape": "arch"} for k in range(n)]}
    if first:
        t["_"] = planters.__doc__.split("\n")[0].strip()
    low.append(t)


planters((0.3, PZ0 - 0.25), (ue - 0.6, PZ0 - 0.25), True)
planters((0.3, PZ1 + 0.25), (ue - 0.6, PZ1 + 0.25))

# los arbustos al pie de las fachadas (sv-este-sur, sv-sur): verdes, con ixoras en flor de vez en cuando
k = 0
v = SE[1] + 1.5
while v < NE[1] - 1.0:
    if not (MOTO0 - 0.6 < v < PZ1 + 0.6):
        low.append({**({"_": "los arbustos al pie de las fachadas: verdes, con ixoras rojas de a ratos (sv-este-sur, sv-sur)"} if k == 0 else {}),
                    "disc": 0.55, "n": 8, "at": B(east_at(v) - 0.95, v), "z": [0, 0.8], "wall": "muShrub", "cap": "muIxora" if k % 3 == 1 else "muShrubTop"})
        k += 1
    v += 2.6
u = SE[0] + 1.2
while u < SW[0] - 6.0:
    low.append({"disc": 0.55, "n": 8, "at": B(u, SOUTH_FACE - 0.95), "z": [0, 0.8], "wall": "muShrub", "cap": "muIxora" if k % 3 == 1 else "muShrubTop"})
    k += 1
    u += 2.6
for px in G["shrubsNorth"]:
    low.append({"disc": 0.9, "n": 9, "at": B(*ag(*px)), "z": [0, 1.0], "wall": "muShrub", "cap": "muShrubTop"})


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
    if u < min(SE[0], NE[0]) and SOUTH_FACE - 0.8 < v < an[3] + 0.8 and not (MOTO0 - 0.6 < v < PZ1 + 0.6):
        u = 1.4
    elif min(SE[0], NE[0]) - 0.8 < u < max(SW[0], NW[0]) + 0.5 and SOUTH_FACE - 0.8 < v < an[3] + 0.8:
        u = min(SE[0], NE[0]) - 1.5 if u < avg(SE[0], SW[0]) else max(SW[0], NW[0]) + 1.0
    return u, v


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
    "tiers": tiers, "low": low, "overhead": entry, "placeM": [0, 0],
    "trees": [{"atM": B(*tree_at(t["at"])), "k": t["k"], "s": t["s"], **({"_": t["_"]} if "_" in t else {})} for t in AE["trees"]],
    "ground": {"polyM": poly_of(grown(GQ, 1.2)), "ink": "muLawn",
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
