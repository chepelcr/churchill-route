#!/usr/bin/env python3
"""EL CALCO APOYADO EN OSM — lo que comparten los generadores de la Clínica San Rafael y la Municipalidad.

Tres piezas, y las tres existen para que un número del cuerpo se pueda volver a medir:

* **`osm_ways(ids)`** lee las huellas de `docs/map.osm` por su id. Es la planta: como en la Catedral
  (`centro.json`), lo que OSM trae manda y cada bloque cita su `way/…`.
* **`Frame`** lleva un punto de mundo (o una lat/lon) a los METROS del marco de un lote de `historic.json`
  —el mismo que mide `emit_historic.frame_of`— y de vuelta. La proyección del mundo es planar y a escala
  verdadera, así que `px / pxPerMeter` son metros de verdad: las distancias de OSM no se inventan.
* **`SVCamera`** es la cámara de una captura de Street View: la lat/lon del pano, el rumbo, la inclinación y
  el campo de visión salen de su URL, y la altura de la cámara del auto de Google (~2,5 m). Con eso un punto
  de la huella de OSM se REPROYECTA sobre la foto, y una altura se MIDE intersectando el rayo de un píxel
  con el plano vertical de una arista de OSM: la distancia a la fachada la pone OSM, no una medida supuesta.
  El residuo de la reproyección es la prueba de que la cámara está bien puesta.

`overlay()` dibuja todo eso sobre la foto (`logs/<id>/trace-*.png`): la huella reproyectada al pie y a la
altura medida, el horizonte y las marcas del calco. Una foto que no cuadra se ve.
"""
import math
import os
import sys
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, ROOT)

import emit_historic as EH  # noqa: E402

OSM_PATH = os.path.join(ROOT, "docs", "map.osm")
_WORLD = None


def world():
    global _WORLD
    if _WORLD is None:
        _WORLD = EH.World()
    return _WORLD


def osm_ways(ids):
    """{id: {"ll": [(lat, lon), …], "tags": {…}}} — el anillo cerrado se devuelve sin repetir el primero"""
    want = {str(i) for i in ids}
    ways, refs = {}, set()
    for _, el in ET.iterparse(OSM_PATH):
        if el.tag == "way" and el.get("id") in want:
            nds = [nd.get("ref") for nd in el.findall("nd")]
            ways[el.get("id")] = {"nds": nds, "tags": {t.get("k"): t.get("v") for t in el.findall("tag")}}
            refs.update(nds)
        if el.tag in ("way", "relation"):
            el.clear()
    missing = want - set(ways)
    if missing:
        raise SystemExit(f"[osm] estas huellas no están en docs/map.osm: {sorted(missing)}")
    nodes = {}
    for _, el in ET.iterparse(OSM_PATH):
        if el.tag == "node" and el.get("id") in refs:
            nodes[el.get("id")] = (float(el.get("lat")), float(el.get("lon")))
        if el.tag in ("node", "way", "relation"):
            el.clear()
    out = {}
    for k, w in ways.items():
        ll = [nodes[r] for r in w["nds"]]
        if len(ll) > 2 and ll[0] == ll[-1]:
            ll = ll[:-1]
        out[k] = {"ll": ll, "tags": w["tags"]}
    return out


def metres(lat, lon):
    """(este, norte) en metros del plano del mundo: es el mismo plano a escala verdadera que pinta el juego"""
    W = world()
    x, y = W.ll(lat, lon)
    return x / W.ppm, -y / W.ppm


class Frame:
    """El marco de un lote de `historic.json`, medido contra el mundo emitido (el de `emit_historic`)."""

    def __init__(self, place):
        W = world()
        self.place = place
        self.F = EH.frame_of(W, place)
        self.F["useSlope"] = place.get("sideSlope", 0.0)
        self.slope = self.F["useSlope"]

    def to_world(self, u, v):
        return EH.at(world(), self.F, u, v)

    def from_world(self, x, y):
        (cx, cy), (ux, uy), (vx, vy) = self.F["corner"], self.F["u"], self.F["v"]
        k = world().ppm
        dx, dy = (x - cx) / k, (y - cy) / k
        v = dx * vx + dy * vy
        uu = dx * ux + dy * uy
        return uu - self.slope * v, v

    def from_ll(self, lat, lon):
        return self.from_world(*world().ll(lat, lon))


def body_uv(frame, lot, u, v):
    """metros del lote → metros del CUERPO: centrado en el lote y con la pendiente de `side` (como `B()` de
    `gen_acon_body.py`): el cuerpo se dibuja en el marco de la parcela, que `parcelFrame` centra"""
    LU, LV = lot
    return round(u + frame.slope * v - (LU / 2 + frame.slope * LV / 2), 2), round(v - LV / 2, 2)


class GameFit:
    """EL JUEGO ENSANCHA LAS CALLES: la cuadra del juego es más chica que la real. Una afín por ejes, en el
    marco del lote, lleva el rectángulo de la PROPIEDAD real (sus muros, de OSM) al lote del juego —cada
    cosa en su sitio relativo, encogida lo justo—. `scale` dice cuánto, y se anota en el cuerpo."""

    def __init__(self, src, dst):
        (self.u0, self.v0, self.u1, self.v1), (self.U0, self.V0, self.U1, self.V1) = src, dst
        self.su = (self.U1 - self.U0) / (self.u1 - self.u0)
        self.sv = (self.V1 - self.V0) / (self.v1 - self.v0)

    def __call__(self, u, v):
        return self.U0 + (u - self.u0) * self.su, self.V0 + (v - self.v0) * self.sv


class GameQuad:
    """LA CUADRA REAL → LA DEL JUEGO, DE CUADRILÁTERO A CUADRILÁTERO (bilineal). La afín por ejes (`GameFit`) supone
    que las cuatro calles corren a escuadra; la de la Municipalidad no: Calle 11 se abre de 28 m de ancho al sur a
    35 al norte, y un lote rectangular dejaba una cuña de tierra a la vista. Cada esquina de la cuadra real (OSM) va
    a la misma esquina de la del juego (el borde de adentro de sus aceras), y lo de en medio, en proporción.
    Orden de las esquinas, en los dos: (s, t) = (0, 0), (1, 0), (1, 1), (0, 1)."""

    def __init__(self, src, dst):
        self.src, self.dst = src, dst

    @staticmethod
    def _bil(q, s, t):
        (a, b, c, d) = q
        return ((1 - s) * (1 - t) * a[0] + s * (1 - t) * b[0] + s * t * c[0] + (1 - s) * t * d[0],
                (1 - s) * (1 - t) * a[1] + s * (1 - t) * b[1] + s * t * c[1] + (1 - s) * t * d[1])

    def st(self, u, v):
        s, t = 0.5, 0.5
        for _ in range(30):
            x, y = self._bil(self.src, s, t)
            e = 1e-5
            xs, ys = self._bil(self.src, s + e, t)
            xt, yt = self._bil(self.src, s, t + e)
            j = ((xs - x) / e, (xt - x) / e, (ys - y) / e, (yt - y) / e)
            det = j[0] * j[3] - j[1] * j[2]
            ds = ((u - x) * j[3] - (v - y) * j[1]) / det
            dt = (j[0] * (v - y) - j[2] * (u - x)) / det
            s, t = s + ds, t + dt
            if abs(ds) + abs(dt) < 1e-9:
                break
        return s, t

    def __call__(self, u, v):
        return self._bil(self.dst, *self.st(u, v))


def block_quad(place, streets, anchor_uv):
    """las cuatro esquinas de una cuadra del juego en el marco del lote: donde se cruzan los bordes de adentro de
    las aceras de sus cuatro calles (`streets` en orden alrededor de la cuadra), el mismo cálculo que hace la esquina
    de un lote en `emit_historic.frame_of`. También devuelve, por calle, su recta de cordón y su medio ancho"""
    W = world()
    F = Frame(place)
    ax, ay = F.to_world(*anchor_uv)
    lines, info = {}, {}
    for name in streets:
        st = EH.nearest_on(W, name, ax, ay)
        p, d, n = EH.kerb_line(W, st, ax, ay)
        lines[name] = (p, d)
        info[name] = {"halfM": st[5] / W.ppm, "aceraM": W.acera / W.ppm}
    out = []
    for a, b in zip(streets, streets[1:] + streets[:1]):
        x, y = EH.intersect(lines[a][0], lines[a][1], lines[b][0], lines[b][1])
        out.append(F.from_world(x, y))
    return out, info


# ---------------------------------------------------------------------------------------------- la cámara

class SVCamera:
    """Una captura de Street View: pinhole nivelado con inclinación, en el plano del mundo.

    `fov` es el campo VERTICAL que Google pone en la URL (`90y`) —medido: leído como horizontal, la esquina
    de la Municipalidad en Calle 9 no cuadraba con ninguna pose (residuo 100 px); como vertical cuadra a
    0,8 px con 6 m de corrimiento de GPS—. `pitch` sale de `98t` (90 = horizonte, más es mirar hacia arriba)
    y el rumbo de `225h`. La cámara del auto va a ~2,5 m.
    """

    def __init__(self, ll, heading, tilt, fov, size, cam_h=2.5, yaw_fix=0.0, pitch_fix=0.0):
        self.E, self.N = metres(*ll)
        self.h = math.radians(heading + yaw_fix)
        self.p = math.radians(tilt - 90 + pitch_fix)
        self.W, self.H = size
        self.f = (self.H / 2) / math.tan(math.radians(fov) / 2)
        self.cx, self.cy = self.W / 2, self.H / 2
        self.cam_h = cam_h
        sh, ch, sp, cp = math.sin(self.h), math.cos(self.h), math.sin(self.p), math.cos(self.p)
        self.fwd = (sh * cp, ch * cp, sp)
        self.right = (ch, -sh, 0.0)
        self.up = (-sh * sp, -ch * sp, cp)

    def project(self, E, N, Z):
        d = (E - self.E, N - self.N, Z - self.cam_h)
        zc = sum(a * b for a, b in zip(d, self.fwd))
        if zc <= 0.3:
            return None
        xc = sum(a * b for a, b in zip(d, self.right))
        yc = sum(a * b for a, b in zip(d, self.up))
        return self.cx + self.f * xc / zc, self.cy - self.f * yc / zc

    def project_ll(self, lat, lon, Z=0.0):
        E, N = metres(lat, lon)
        return self.project(E, N, Z)

    def ray(self, px, py):
        a, b = (px - self.cx) / self.f, -(py - self.cy) / self.f
        return tuple(self.fwd[i] + a * self.right[i] + b * self.up[i] for i in range(3))

    def height_on_edge(self, px, py, ll_a, ll_b):
        """la altura (m) del punto de la foto (px, py) si está sobre la pared vertical de la arista a→b"""
        (ea, na), (eb, nb) = metres(*ll_a), metres(*ll_b)
        dx, dy = eb - ea, nb - na
        nx, ny = -dy, dx                       # normal horizontal de la pared
        r = self.ray(px, py)
        den = r[0] * nx + r[1] * ny
        if abs(den) < 1e-9:
            return None
        t = ((ea - self.E) * nx + (na - self.N) * ny) / den
        if t <= 0:
            return None
        return self.cam_h + t * r[2]

    def ground_point(self, px, py):
        """el punto del piso (E, N) bajo el píxel (px, py)"""
        r = self.ray(px, py)
        if r[2] >= -1e-6:
            return None
        t = -self.cam_h / r[2]
        return self.E + t * r[0], self.N + t * r[1]


def overlay(src, out, cam, rings, marks=(), heights=None, title=""):
    """La foto con la huella de OSM reproyectada (al pie en amarillo, a su altura medida en naranja), el
    horizonte (cian) y las marcas del calco (magenta). `rings`: {nombre: [(lat, lon), …]};
    `heights`: {nombre: metros}."""
    from PIL import Image, ImageDraw
    im = Image.open(src).convert("RGB")
    d = ImageDraw.Draw(im)
    hz = cam.cy - cam.f * math.tan(-cam.p)
    d.line([(0, hz), (cam.W, hz)], fill=(0, 255, 255), width=1)
    for name, ring in rings.items():
        for Z, col in ((0.0, (255, 230, 0)), ((heights or {}).get(name), (255, 120, 0))):
            if Z is None:
                continue
            pts = [cam.project_ll(la, lo, Z) for la, lo in ring]
            for a, b in zip(pts, pts[1:] + pts[:1]):
                if a and b and max(abs(a[0]), abs(b[0])) < 4 * cam.W:
                    d.line([a, b], fill=col, width=2)
            for la, lo in ring:
                a, b = cam.project_ll(la, lo, 0.0), cam.project_ll(la, lo, Z)
                if a and b and abs(a[0]) < 4 * cam.W:
                    d.line([a, b], fill=col, width=1)
    for m in marks:
        x, y, label = m
        d.ellipse([x - 4, y - 4, x + 4, y + 4], outline=(255, 0, 255), width=2)
        d.text((x + 6, y - 6), label, fill=(255, 0, 255))
    if title:
        d.rectangle([0, cam.H - 18, len(title) * 6 + 8, cam.H], fill=(0, 0, 0))
        d.text((4, cam.H - 15), title, fill=(255, 255, 255))
    im.save(out)


def fit_pose(cam, points=(), on_edge=(), reach=10.0, yaw_reach=4.0):
    """LA POSE DE LA CAPTURA, AJUSTADA A OSM. El GPS de un pano de Street View yerra unos metros (en Calle 9
    la esquina de la Municipalidad caía 6 m al sur de donde la foto la muestra), y el rumbo de la URL es el
    de la vista. Se busca el corrimiento (dE, dN) y el rumbo que mejor ponen la huella sobre la foto:

    * `points`: ((lat, lon, Z), (px, py)) — una esquina de OSM a una altura conocida (0 = el pie);
    * `on_edge`: ((px, py), (ll_a, ll_b)) — un píxel del PIE de una pared tiene que caer sobre esa arista.

    Devuelve la cámara corregida y el residuo medio en px (los de `on_edge` se cuentan en metros × 20)."""
    import itertools
    base = dict(cam.__dict__)

    def make(dE, dN, yaw):
        c = SVCamera.__new__(SVCamera)
        c.__dict__.update(base)
        c.E, c.N = base["E"] + dE, base["N"] + dN
        h = base["h"] + math.radians(yaw)
        sh, ch, sp, cp = math.sin(h), math.cos(h), math.sin(c.p), math.cos(c.p)
        c.h, c.fwd, c.right, c.up = h, (sh * cp, ch * cp, sp), (ch, -sh, 0.0), (-sh * sp, -ch * sp, cp)
        return c

    def cost(c):
        err = []
        for (la, lo, z), (px, py) in points:
            q = c.project_ll(la, lo, z)
            err.append(1e4 if q is None else math.hypot(q[0] - px, q[1] - py))
        for (px, py), (a, b) in on_edge:
            g = c.ground_point(px, py)
            if g is None:
                err.append(1e4)
                continue
            (ea, na), (eb, nb) = metres(*a), metres(*b)
            dx, dy = eb - ea, nb - na
            L = math.hypot(dx, dy) or 1
            err.append(20 * abs((g[0] - ea) * dy - (g[1] - na) * dx) / L)
        return sum(err) / max(1, len(err))

    best = (cost(cam), 0.0, 0.0, 0.0)
    for step, span in ((1.0, reach), (0.25, 1.5), (0.05, 0.3)):
        _, e0, n0, y0 = best
        rng = [k * step for k in range(-int(span / step), int(span / step) + 1)]
        yrng = [k * step / 2 for k in range(-int(min(yaw_reach, span) / (step / 2)), int(min(yaw_reach, span) / (step / 2)) + 1)]
        for dE, dN, yaw in itertools.product(rng, rng, yrng):
            e = cost(make(e0 + dE, n0 + dN, y0 + yaw))
            if e < best[0]:
                best = (e, e0 + dE, n0 + dN, y0 + yaw)
    e, dE, dN, yaw = best
    c = make(dE, dN, yaw)
    c.fix = {"dE": round(dE, 2), "dN": round(dN, 2), "yaw": round(yaw, 2), "residualPx": round(e, 2)}
    return c, e


def fit_yaw(cam, pairs):
    """el corrimiento de rumbo (grados) que pone los puntos de OSM sobre sus píxeles: `pairs` es una lista de
    ((lat, lon, Z), (px, py)). Devuelve (yaw, residuo medio en px). El rumbo de la URL es el de la VISTA, y
    se corre un poco al ajustar la captura; la posición del pano no."""
    best = None
    for k in range(-80, 81):
        yaw = k * 0.1
        c = SVCamera.__new__(SVCamera)
        c.__dict__.update(cam.__dict__)
        h = cam.h + math.radians(yaw)
        sh, ch, sp, cp = math.sin(h), math.cos(h), math.sin(cam.p), math.cos(cam.p)
        c.fwd, c.right, c.up = (sh * cp, ch * cp, sp), (ch, -sh, 0.0), (-sh * sp, -ch * sp, cp)
        err = []
        for (la, lo, z), (px, py) in pairs:
            q = c.project_ll(la, lo, z)
            err.append(1e9 if q is None else math.hypot(q[0] - px, q[1] - py))
        e = sum(err) / len(err)
        if best is None or e < best[1]:
            best = (yaw, e)
    return best
