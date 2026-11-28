#!/usr/bin/env python3
"""LA MUNICIPALIDAD DE PUNTARENAS COMO CUERPO DE RECETA: escribe `world-props.json → bodies.municipalidad`.

    python3 tools/gen_municipalidad_body.py             # escribe la receta
    python3 tools/gen_municipalidad_body.py --check     # la arma sin escribir
    python3 tools/gen_municipalidad_body.py --overlay   # además dibuja el calco sobre las fotos (logs/municipalidad/)

El antiguo edificio del OIJ: dos pisos de concreto claro, la banda ocre de la cornisa, paños de celosía de
bloque, el pórtico de piedra de Calle 9 con su nombre, el jardín del sur con su borde de maceteras de arcos.

* LA PLANTA ES OSM (way/232194006), como la Catedral en `centro.json`: sus cuatro esquinas, llevadas al
  marco del lote de `content/world/historic.json → municipalidad`, caen en u 2,3–30,6 y v 10,2–69,5 de un
  lote de 33 x 72 m. Caben a escala 1:1. Lo único que se aprieta es el jardín del sur (`SHIFT_V`), para que
  el anexo del norte quepa antes de la acera de Avenida Centenario: «el fondo se aprieta, la fachada no».
* LO QUE OSM NO TRAE sale de la aérea, REGISTRADA CONTRA LAS CUATRO ESQUINAS DE ESA HUELLA (`aerial()`): el
  anexo del norte, el tragaluz del techo, el retiro de la entrada, los anexos bajos del sur y los árboles.
* LAS ALTURAS SALEN DE LAS VISTAS DE CALLE con su cámara (`historic_osm.SVCamera`): la de Calle 9 se ajusta
  a la esquina sureste de OSM (residuo < 1 px) y sus marcas se miden contra el plano de esa pared; las demás
  miden sobre el pie de la pared que se ve. La cornisa da 10,2 m en Calle 9 y 10,1 en la entrada: dos
  cámaras distintas, la misma pared.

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
HIST = json.load(open(os.path.join(ROOT, "content", "world", "historic.json"), encoding="utf-8"))
P = next(p for p in HIST["places"] if p["id"] == "municipalidad")
LU, LV = P["lotM"]
FR = H.Frame(P)
OSM = H.osm_ways(T["osm"].values())
RING = OSM[str(T["osm"]["building"])]["ll"]
C = dict(zip(("NW", "NE", "SE", "SW"), RING))
r2 = lambda v: round(v, 2)
avg = lambda *xs: sum(xs) / len(xs)

#: EL JARDÍN DEL SUR SE APRIETA: todo el edificio se corre este tanto al sur para que el anexo del norte
#: quepa (en la cuadra de verdad hay 3 m de patio y 5 de anexo detrás de la fachada norte)
SHIFT_V = -2.5


def lot(ll):
    u, v = FR.from_ll(*ll)
    return u, v + SHIFT_V


def B(u, v):
    return list(H.body_uv(FR, (LU, LV), u, v))


# ── LA AÉREA, REGISTRADA CONTRA LAS CUATRO ESQUINAS DE OSM ─────────────────────────────────────────────────
AE = T["aerial"]


def _affine():
    import numpy as np
    A, bu, bv = [], [], []
    for (px, py), ll in zip(AE["osmCorners"], RING):
        u, v = lot(ll)
        A.append([px, py, 1]); bu.append(u); bv.append(v)
    A = np.array(A)
    cu = np.linalg.lstsq(A, bu, rcond=None)[0]
    cv = np.linalg.lstsq(A, bv, rcond=None)[0]
    res = [math.hypot(A[i] @ cu - bu[i], A[i] @ cv - bv[i]) for i in range(len(bu))]
    return cu, cv, max(res)


AFF_U, AFF_V, AERIAL_RES = _affine()


def aerial(px, py):
    """un píxel de la aérea → metros del lote (ya corrido como el edificio)"""
    return float(AFF_U @ [px, py, 1]), float(AFF_V @ [px, py, 1])


def aerial_rect(r):
    (u0, v0), (u1, v1) = aerial(r[0], r[3]), aerial(r[2], r[1])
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
    """un píxel del pie de una pared → metros del lote del punto del piso"""
    cam = CAMS[name]
    E, N = cam.ground_point(px, T["cameras"][name]["along"]["footY"])
    W = H.world()
    u, v = FR.from_world(E * W.ppm, -N * W.ppm)
    return u, v + SHIFT_V


Z_PARAPET = r2(avg(on_wall("sv-este-sur", "parapet"), above_foot("sv-este-entrada", "parapet")))
Z_BAND = r2(on_wall("sv-este-sur", "bandBottom"))
Z_CEL_UP = (r2(on_wall("sv-este-sur", "celUpperBottom")), r2(on_wall("sv-este-sur", "celUpperTop")))
Z_CEL_LOW_TOP = r2(on_wall("sv-este-sur", "celLowerTop"))
Z_SLAB = r2(avg(Z_CEL_LOW_TOP, Z_CEL_UP[0]))                 # la losa del segundo piso, entre los dos paños
Z_PANEL = r2(above_foot("sv-este-entrada", "panelTop"))
Z_GLASS = r2(above_foot("sv-este-entrada", "glassTop"))
Z_TOWER = r2(on_wall("sv-norte", "towerTop"))
Z_ANNEX_N = r2(above_foot("sv-norte", "annexTop"))
Z_SERVICE = r2(above_foot("sv-oeste-norte", "serviceTop"))
Z_ANNEX_S = r2(above_foot("sv-oeste-sur", "annexTop"))


# ── LA PLANTA PRINCIPAL: OSM, con el retiro de la entrada que la aérea muestra en Calle 9 ─────────────────
NW, NE, SE, SW = (lot(C[k]) for k in ("NW", "NE", "SE", "SW"))
rec = aerial_rect(AE["entryRecess"])
REC_V0, REC_V1 = rec[1], rec[3]
REC_D = r2(rec[2] - rec[0])


def east_at(v):
    """la u de la pared de Calle 9 (la arista NE→SE de OSM) a la altura `v`"""
    t = (v - SE[1]) / (NE[1] - SE[1])
    return SE[0] + (NE[0] - SE[0]) * t


main_poly = [NW, NE, (east_at(REC_V1), REC_V1), (east_at(REC_V1) + REC_D, REC_V1),
             (east_at(REC_V0) + REC_D, REC_V0), (east_at(REC_V0), REC_V0), SE, SW]
E_N, E_E1, E_RN, E_RB, E_RS, E_E2, E_S, E_W = range(8)       # las aristas de esa planta


def frac(poly, edge, p):
    a, b = poly[edge], poly[(edge + 1) % len(poly)]
    dx, dy = b[0] - a[0], b[1] - a[1]
    return ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)


def span(poly, edge, p, q):
    f0, f1 = sorted((frac(poly, edge, p), frac(poly, edge, q)))
    return [round(max(0.0, f0), 3), round(min(1.0, f1), 3)]


def cel(edge, f, z):
    return {"edge": edge, "f": f, "z": [r2(z[0]), r2(z[1])], "ink": "muCel", "rim": ["muCelRim", 0.12]}


# las celosías de Calle 9 (sv-este-sur): su lugar a lo largo de la pared sale del pie de la foto
AL = T["cameras"]["sv-este-sur"]["along"]
cu = [along("sv-este-sur", x) for x in AL["celUpper"]]
cl = [along("sv-este-sur", x) for x in AL["celLower"]]
openings = [
    cel(E_E2, span(main_poly, E_E2, *cu), Z_CEL_UP),
    cel(E_E2, span(main_poly, E_E2, *cl), (0.5, Z_CEL_LOW_TOP)),
    # el tramo norte de Calle 9 repite el ritmo de la foto del sur (sv-este-norte: el mismo paño a media altura)
    cel(E_E1, [0.35, 0.47], Z_CEL_UP),
    # la cara norte (sv-norte): dos bandas corridas de celosía, abajo y arriba de la losa
    cel(E_N, [0.04, 0.72], Z_CEL_UP), cel(E_N, [0.04, 0.72], (0.7, Z_CEL_LOW_TOP)),
    # las dos caras del retiro, a los lados del pórtico (sv-este-entrada)
    cel(E_RN, [0.15, 0.95], (above_foot("sv-este-entrada", "celBottom"), above_foot("sv-este-entrada", "celTop"))),
    cel(E_RS, [0.05, 0.85], (above_foot("sv-este-entrada", "celBottom"), above_foot("sv-este-entrada", "celTop"))),
    # la cara oeste (sv-oeste-sur): el paño alto sobre el anexo de servicio, y su gemelo al norte
    cel(E_W, [0.16, 0.24], (above_foot("sv-oeste-sur", "celBottom"), above_foot("sv-oeste-sur", "celTop"))),
    cel(E_W, [0.70, 0.80], Z_CEL_UP),
    # la cara sur (sv-sur, entre los árboles): celosía arriba, el paño ocre de la planta baja
    cel(E_S, [0.08, 0.30], Z_CEL_UP), cel(E_S, [0.62, 0.90], Z_CEL_UP),
    {"edge": E_S, "f": [0.36, 0.56], "z": [0.3, Z_SLAB - 0.4], "ink": "muOchre"},
]
tiers = [{
    "_": "EL EDIFICIO: la huella de OSM (way/232194006) a escala 1:1, con el retiro de la entrada en Calle 9 que muestra la aérea. "
         f"Cornisa a {Z_PARAPET} m (Calle 9 y la entrada, dos cámaras), banda ocre desde {Z_BAND}, losa del segundo piso a {Z_SLAB}; "
         "las juntas pardas son las pilastras de los paños",
    "poly": [B(*p) for p in main_poly], "z": [0, Z_PARAPET], "wall": "muWall", "cap": "muRoof",
    "bands": [[0, 0.03, "muPlinth"], [r2(Z_SLAB / Z_PARAPET), r2((Z_SLAB + 0.35) / Z_PARAPET), "muSlab"], [r2(Z_BAND / Z_PARAPET), 1, "muBand"]],
    "windows": {"z": [0.3, r2(Z_BAND - 0.1)], "wM": 0.3, "everyM": 4.6, "ink": "muJoint"},
    "openings": openings,
    "capText": {"lines": ["MUNICIPALIDAD", "DE PUNTARENAS"], "atM": B(avg(NW[0], SW[0], NE[0], SE[0]) + 2.5, avg(NW[1], NE[1]) - 14),
                "heightM": 2.1, "maxWM": 21, "ink": "muRoofText", "rotDeg": 180},
}]

# el pórtico de piedra con su nombre, delante del retiro
ue = east_at(avg(REC_V0, REC_V1))
pv0, pv1 = avg(REC_V0, REC_V1) - 5.0, avg(REC_V0, REC_V1) + 5.0
panel = [(ue - 0.45, pv0), (ue - 0.45, pv1), (ue + 0.55, pv1), (ue + 0.55, pv0)]
tiers.append({
    "_": f"EL PÓRTICO DE PIEDRA (sv-este-entrada, u18): la lámina de travertino sube a {Z_PANEL} m, sobre la cornisa, con el nombre en letras y la puerta de vidrio hasta {Z_GLASS} m. Sin el escudo: sólo el texto que se lee en la calle",
    "poly": [B(*p) for p in panel], "z": [0, Z_PANEL], "wall": "muStone", "cap": "muStoneCap",
    "openings": [{"edge": 0, "f": [0.08, 0.92], "z": [0, Z_GLASS], "ink": "muGlass", "rim": ["muDoorFrame", 0.1]}],
    "decal": {"edges": [0], "key": "muni"},
})
# el tragaluz
sk = aerial_rect(AE["skylight"])
tiers.append({"_": "el tragaluz del techo (la aérea: la caja clara en medio de la cubierta)",
              "poly": [B(sk[0], sk[1]), B(sk[2], sk[1]), B(sk[2], sk[3]), B(sk[0], sk[3])],
              "z": [Z_PARAPET - 0.2, r2(Z_PARAPET + 1.1)], "wall": "muWall", "cap": "muRoofLight",
              "bands": [[0.3, 0.8, "muGlass"]]})
# la franja del borde norte del techo: las máquinas
rn = aerial_rect(AE["rooftopNorth"])
tiers.append({"_": "la franja oscura del borde norte del techo: las máquinas del aire",
              "poly": [B(rn[0] + 0.6, rn[1] - 0.2), B(rn[2] - 0.6, rn[1] - 0.2), B(rn[2] - 0.6, min(rn[3], NW[1] - 0.6)), B(rn[0] + 0.6, min(rn[3], NW[1] - 0.6))],
              "z": [Z_PARAPET - 0.1, r2(Z_PARAPET + 0.6)], "wall": "muMachine", "cap": "muMachineTop", "noShadow": True})
# el cuerpo alto de la esquina noroeste (sv-norte: sube sobre la cornisa)
tiers.append({"_": f"el cuerpo de la escalera en la esquina noroeste, a {Z_TOWER} m (sv-norte)",
              "poly": [B(NW[0] - 0.4, NW[1] - 0.3), B(NW[0] - 7.4, NW[1] - 0.3), B(NW[0] - 7.4, NW[1] - 5.3), B(NW[0] - 0.4, NW[1] - 5.3)],
              "z": [0, Z_TOWER], "wall": "muWall", "cap": "muRoof", "bands": [[r2(Z_BAND / Z_TOWER), 1, "muBand"]],
              "openings": [cel(0, [0.1, 0.42], (Z_CEL_UP[0], r2(Z_TOWER - 1.2))), cel(0, [0.58, 0.9], (Z_CEL_UP[0], r2(Z_TOWER - 1.2)))]})
# las antenas
for (u, v, h) in ((SE[0] + 6, avg(REC_V0, REC_V1) + 2, 6.5), (avg(NE[0], NW[0]) + 4, NE[1] - 22, 4.5)):
    tiers.append({"box": [0.35, 0.35], "at": B(u, v), "z": [Z_PARAPET, r2(Z_PARAPET + h)], "wall": "muMast", "cap": "muMast", "noShadow": True})
# la bandera de Costa Rica en su asta, sobre el ala norte de la entrada
fu, fv = ue + 2.5, pv1 + 3.0
tiers.append({"_": "la bandera de Costa Rica sobre el ala norte de la entrada (sv-este-entrada)",
              "box": [0.14, 0.14], "at": B(fu, fv), "z": [Z_PARAPET, r2(Z_PARAPET + 4.6)], "wall": "muMast", "cap": "muMast"})
tiers.append({"box": [0.05, 1.7], "at": B(fu, fv + 0.9), "z": [r2(Z_PARAPET + 3.4), r2(Z_PARAPET + 4.5)],
              "wall": "muFlagBlue", "cap": "muFlagBlue", "noShadow": True,
              "bands": [[0.167, 0.333, "muFlagWhite"], [0.333, 0.667, "muFlagRed"], [0.667, 0.833, "muFlagWhite"]]})

# el anexo del norte: la casa de bombas, con su tubería roja
an = aerial_rect(AE["annexNorth"])
an_v1 = min(an[3], LV - 0.5)
an_v0 = max(an[1], NW[1] + 1.0)
tiers.append({"_": f"EL ANEXO DEL NORTE (la aérea; sv-norte): la casa de bombas a {Z_ANNEX_N} m, con aletas, celosía y la tubería roja contra incendios. "
                   f"En la cuadra de verdad mide 5 m de fondo; aquí {r2(an_v1 - an_v0)}, lo que deja la acera de Avenida Centenario",
              "poly": [B(an[0], an_v0), B(an[2], an_v0), B(an[2], an_v1), B(an[0], an_v1)], "z": [0, Z_ANNEX_N],
              "wall": "muWall", "cap": "muRoofLow", "bands": [[0.86, 1, "muBand"]],
              "windows": {"z": [0.2, r2(Z_ANNEX_N - 0.5)], "wM": 0.45, "everyM": 2.6, "ink": "muJoint"},
              "openings": [cel(2, [0.15, 0.32], (1.0, r2(Z_ANNEX_N - 1.2))), cel(2, [0.55, 0.72], (1.0, r2(Z_ANNEX_N - 1.2)))]})
for k, du in enumerate((0.3, 0.75)):
    u = an[0] + (an[2] - an[0]) * du
    tiers.append({"box": [0.35, 0.5], "at": B(u, an_v1 + 0.15), "z": [0.6, 1.4], "wall": "muPipe", "cap": "muPipe", "noShadow": True,
                  **({"_": "las bocas rojas de la tubería contra incendios"} if k == 0 else {})})
# los anexos bajos del sur
for key, label in (("annexSouthWest", "el anexo bajo del sur, del lado de Calle 11 (la aérea: la franja de techo más baja)"),
                   ("annexSouthEast", "…y su tramo más angosto hacia Calle 9")):
    a = aerial_rect(AE[key])
    v0 = max(a[1], 6.0)
    tiers.append({"_": label + f", a {Z_ANNEX_S} m (sv-oeste-sur)",
                  "poly": [B(a[0], v0), B(a[2], v0), B(a[2], min(a[3], SE[1] + 0.2)), B(a[0], min(a[3], SE[1] + 0.2))],
                  "z": [0, Z_ANNEX_S], "wall": "muWall", "cap": "muRoofLow", "bands": [[0.82, 1, "muBand"]],
                  "openings": [{"edge": 0, "f": [0.2, 0.42], "z": [0.3, r2(Z_ANNEX_S - 0.9)], "ink": "muOchre"}]})
# el anexo de servicio del costado oeste (sv-oeste-norte): bajo, con la puerta y el paño amarillo
sw_v0, sw_v1 = NW[1] - 26, NW[1] - 15
wu = NW[0] + (SW[0] - NW[0]) * 0.35
tiers.append({"_": f"el anexo de servicio del costado de Calle 11 (sv-oeste-norte): {Z_SERVICE} m, con su puerta y el paño amarillo",
              "poly": [B(wu - 0.2, sw_v0), B(wu + 2.6, sw_v0), B(wu + 2.6, sw_v1), B(wu - 0.2, sw_v1)], "z": [0, Z_SERVICE],
              "wall": "muWall", "cap": "muRoofLow",
              "openings": [{"edge": 1, "f": [0.15, 0.3], "z": [0, 2.2], "ink": "muDoor"}, {"edge": 1, "f": [0.45, 0.75], "z": [0.4, r2(Z_SERVICE - 0.4)], "ink": "muYellow"}]})

# ── LO DEL PISO: la plaza de la entrada, el parqueo de Calle 11, las maceteras de arcos ───────────────────
low = []
low.append({"_": "la plaza de adoquín de la entrada, de la acera de Calle 9 al pórtico (sv-este-entrada)",
            "poly": [B(0.0, pv0 - 2.5), B(ue + 0.6, pv0 - 2.5), B(ue + 0.6, pv1 + 2.5), B(0.0, pv1 + 2.5)], "z": [0, 0.03], "wall": "muBrick", "cap": "muBrick", "noShadow": True})
low.append({"_": "el andén alrededor del edificio", "poly": [B(p[0] + (-0.9 if p[0] < 16 else 0.9), p[1] + (0.9 if p[1] > 40 else -0.9)) for p in (NW, NE, SE, SW)],
            "z": [0, 0.02], "wall": "muPave", "cap": "muPave", "noShadow": True})
wwall = max(NW[0], SW[0])
low.append({"_": "el parqueo del costado de Calle 11 (sv-oeste-norte, la aérea): en el juego la calle se lleva la mitad del patio, y queda esta franja",
            "poly": [B(wwall + 0.9, SW[1] + 1), B(LU - 0.1, SW[1] + 1), B(LU - 0.1, NW[1] - 1), B(wwall + 0.9, NW[1] - 1)], "z": [0, 0.02], "wall": "muAsphalt", "cap": "muAsphalt", "noShadow": True})
low.append({"_": "el césped del jardín del sur", "poly": [B(0.4, 0.4), B(LU - 0.4, 0.4), B(LU - 0.4, SE[1] - 1.2), B(0.4, SE[1] - 1.2)],
            "z": [0, 0.025], "wall": "muLawn", "cap": "muLawn", "noShadow": True})


def planters(p0, p1, first=False):
    """UNA FILA DE MACETERAS DE ARCOS (sv-sur, sv-este-entrada): bloques de concreto de medio metro, un arco cada 0,7 m"""
    L = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
    n = max(1, int(L / 0.7))
    ux, uy = (p1[0] - p0[0]) / L, (p1[1] - p0[1]) / L
    nx, ny = -uy * 0.22, ux * 0.22
    t = {"poly": [B(p0[0] - nx, p0[1] - ny), B(p1[0] - nx, p1[1] - ny), B(p1[0] + nx, p1[1] + ny), B(p0[0] + nx, p0[1] + ny)],
         "z": [0, 0.5], "wall": "muPlanter", "cap": "muPlanterTop",
         "openings": [{"f": [r2((k + 0.18) / n), r2((k + 0.82) / n)], "z": [0, 0.34], "ink": "muPlanterShade", "shape": "arch"} for k in range(n)]}
    if first:
        t["_"] = "las maceteras de arcos que bordean el césped: la firma del jardín municipal"
    low.append(t)


planters((0.7, 0.7), (LU - 0.7, 0.7), True)
planters((0.7, 1.4), (0.7, pv0 - 3.0))
planters((0.7, pv1 + 3.0), (0.7, LV - 1.2))
planters((LU - 0.7, 1.4), (LU - 0.7, SW[1] - 0.5))

body = {
    "_note": "LA MUNICIPALIDAD DE PUNTARENAS, el antiguo edificio del OIJ: la huella de OSM a escala 1:1, la aérea registrada contra ella y las alturas medidas con la cámara de cada vista de calle. Receta de `tools/gen_municipalidad_body.py` con el calco de `tools/municipalidad_trace.json`.",
    "perspective": True,
    "tiers": tiers, "low": low, "placeM": [0, 0],
    "trees": [{"atM": B(*aerial(*t["at"])), "k": t["k"], "s": t["s"], **({"_": t["_"]} if "_" in t else {})} for t in AE["trees"]],
    "ground": {"polyM": [B(-0.3, -0.3), B(LU + 0.3, -0.3), B(LU + 0.3, LV + 0.3), B(-0.3, LV + 0.3)], "ink": "muGrass",
               "_": "la grama de la cuadra, por debajo de las aceras"},
}

# ── las pruebas que se pueden hacer sin pintar ───────────────────────────────────────────────────────────────
if AERIAL_RES > 1.5:
    raise SystemExit(f"[municipalidad] la aérea no casa con la huella de OSM: residuo {AERIAL_RES:.2f} m")
if FITS["sv-este-sur"]["residualPx"] > 3:
    raise SystemExit(f"[municipalidad] la cámara de Calle 9 no casa con la esquina de OSM: {FITS['sv-este-sur']}")
if not (8.5 < Z_PARAPET < 12):
    raise SystemExit(f"[municipalidad] la cornisa sale a {Z_PARAPET} m: alguna cámara está mal puesta")
for t in tiers:
    for u, v in (t.get("poly") or []):
        if not (abs(u) < LU / 2 + abs(FR.slope) * LV / 2 + 0.6 and abs(v) < LV / 2 + 0.6):   # el lote es un paralelogramo
            raise SystemExit(f"[municipalidad] un bloque se sale del lote: {t.get('_', '')[:50]} ({u}, {v})")

MEASURES = {"parapet": Z_PARAPET, "band": Z_BAND, "slab": Z_SLAB, "panel": Z_PANEL, "glass": Z_GLASS, "tower": Z_TOWER,
            "annexN": Z_ANNEX_N, "annexS": Z_ANNEX_S, "service": Z_SERVICE, "aerialResM": r2(AERIAL_RES), "fits": FITS}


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
    if "--overlay" in sys.argv:
        overlay()
    print(f"[municipalidad] {len(tiers)} bloques, {len(low)} en el piso; medidas {json.dumps(MEASURES)}")
