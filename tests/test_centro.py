"""EL CENTRO CÍVICO — `content/world/centro.json`: el Parque Mora y Cañas y la
manzana de la Catedral, trazados.

Lo que este registro puede tener mal y NO SE VE:

* una tinta que no existe pinta el cuerpo en el magenta de `missing` — y un
  cuerpo magenta dentro de un edificio de cuarenta se pierde en una captura;
* un `kit` mal escrito no dibuja nada, sin error;
* un largo en píxeles deja de ser verdad en el próximo reescalado;
* y lo de fondo: lo que se DIBUJA y lo que se PISA tienen que ser lo mismo. El
  piso gris es `boulevard` en el ráster, las islas verdes y los edificios son
  pared, y cada boca tiene que llegar del asfalto al piso. Un parque dibujado
  recorrible sobre un ráster que dice `land` es una pared invisible.

Las pruebas de la segunda mitad leen el MUNDO EMITIDO, que es lo único que el
juego ve: se rompen si alguien edita el registro y no corre `pnpm world:centro`.
"""
import base64
import json
import math
import os
import unittest

from churchill.world.config import ROOT
from churchill.world.content import CENTRO_DEF
from churchill.world.util.geometry import point_in_poly, point_polyline_dist

REG = os.path.join(ROOT, "content", "world", "centro.json")
MATERIALS = os.path.join(ROOT, "src", "assets", "materials.json")
WORLD = os.path.join(ROOT, "src", "world2d")
LAND, ROAD, ACERA, BOULEVARD = 1, 3, 6, 7

#: llaves de un cuerpo cuyo valor es una tinta de `materials.json → centro.inks`
INK_KEYS = ("wall", "cap", "edge", "parapet", "stains")


def tiers_of(doc, structure):
    if structure.get("kit"):
        return doc["kits"][structure["kit"]]["tiers"]
    arms = structure.get("arms")
    out = list(structure.get("tiers", []))
    if arms:
        # las alas se arman piso por piso con la receta de cada cara (`bodyGeometry.armTiers`): acá basta un bloque
        # por receta que lleve sus tintas —antepecho, pared, alero, panza, aletas, ventanas y sus marcos—
        z, fr, sd, gr = [0, arms["floorsM"][-1]], arms["front"], arms["side"], arms["ground"]
        out.append({"wall": sd["strip"], "cap": arms["cap"], "stains": arms["stains"], "truss": arms["truss"], "z": z, "box": [1, 1],
                    "bands": [[0, 1, fr["parapet"][2]], [0, 1, fr["fascia"][1]], [0, 1, fr["skirt"]], [0, 1, fr["fins"]["ink"]]],
                    "faces": {"1": {"wall": fr["strip"]}},
                    "openings": [{"ink": sd["windows"]["ink"], "rim": sd["windows"]["frame"]}]})
        out.append({"wall": gr["wall"], "z": z, "box": [1, 1],
                    "bands": [[0, 1, sd["parapet"][2]], [0, 1, sd["fascia"][1]], [0, 1, sd["skirt"]], [0, 1, gr["plinth"][1]]],
                    "openings": [{"ink": gr["windows"]["ink"], "rim": gr["windows"]["frame"]}]})
        if (arms.get("center") or {}).get("roof"):
            out.append({"roof": arms["center"]["roof"], "z": z, "box": [1, 1]})
        for arm in arms["list"]:                 # el techo de cada ala
            if arm.get("roof"):
                out.append({"roof": arm["roof"], "z": z, "box": [1, 1]})
    return out


def inks_of(tier):
    for key in INK_KEYS:
        if tier.get(key):
            yield tier[key]
    for _f0, _f1, ink in tier.get("bands", []):
        yield ink
    for op in tier.get("openings", []):
        yield op["ink"]
        if op.get("rim"):                # el marco de un vano (`bodies.js → openingPath`)
            yield op["rim"][0]
        for frame in op.get("frames") or []:     # los marcos escalonados
            yield frame[0]
        for part in ("grille", "cornice"):       # la reja y la cornisa (`three/bodies.js → paintOpening`)
            if op.get(part):
                yield op[part]["ink"]
    for part in ("railing", "drops", "sculpt"):  # la baranda, las gotas, la escultura
        if (tier.get(part) or {}).get("ink"):
            yield tier[part]["ink"]
    yield from (tier.get("stones") or {}).get("inks", [])

    if (tier.get("roll") or {}).get("slat"):   # las tablillas de la cortina que se enrolla (`bodies.js → roll`)
        yield tier["roll"]["slat"]
    # una cara distinta por arista (`bodies.js → faces`): su pared, sus bandas y sus ventanas
    for face in (tier.get("faces") or {}).values():
        if not isinstance(face, dict):
            continue
        if face.get("wall"):
            yield face["wall"]
        for _f0, _f1, ink in face.get("bands") or []:
            yield ink
        if face.get("windows"):
            yield face["windows"]["ink"]
    if tier.get("windows"):
        yield tier["windows"]["ink"]
    # el mosaico de una tapa (`bodies.js → paintMosaic`): sus cuatro tintas también son de la casa
    yield from (tier.get("mosaic") or {}).get("inks", [])
    if tier.get("truss"):
        yield tier["truss"]["ink"]
    roof = tier.get("roof") or {}
    for key in ("ink", "ink2", "cross"):
        if roof.get(key):
            yield roof[key]


class CentroRegistryTests(unittest.TestCase):
    def setUp(self):
        self.doc = json.load(open(REG, encoding="utf-8"))
        self.mat = json.load(open(MATERIALS, encoding="utf-8"))["centro"]

    def test_the_builder_loads_the_same_file(self):
        # `_load` quita las notas (`_…`): se compara lo que identifica, no el archivo crudo
        self.assertEqual([p["id"] for p in CENTRO_DEF["places"]], [p["id"] for p in self.doc["places"]])
        self.assertEqual(sorted(CENTRO_DEF["kits"]), sorted(k for k in self.doc["kits"] if not k.startswith("_")))

    def test_every_place_is_anchored_in_geo_at_the_civic_centre(self):
        self.assertEqual([p["id"] for p in self.doc["places"]], ["mora", "catedral"])
        for place in self.doc["places"]:
            lat, lon = place["originLL"]
            self.assertTrue(9.977 < lat < 9.980 and -84.838 < lon < -84.833,
                            f"{place['id']}: [{lat}, {lon}] no cae en el centro — ¿píxeles, o lon/lat al revés?")
            self.assertTrue(-45 < place["axisDeg"] < 45, f"{place['id']}: el eje no parece grados")

    def test_lengths_are_metres_inside_the_block(self):
        """Ninguna cuadra de acá mide más de 200 m: un número mayor es un píxel."""
        def walk(node, where):
            if isinstance(node, dict):
                for key, value in node.items():
                    if key.startswith("_") or key in ("originLL", "n", "count", "inks"):
                        continue
                    walk(value, f"{where}.{key}")
            elif isinstance(node, list):
                for item in node:
                    walk(item, where)
            elif isinstance(node, (int, float)) and not isinstance(node, bool):
                self.assertLessEqual(abs(node), 360, f"{where}: {node} no es metros ni grados")
        walk(self.doc["places"], "places")
        walk(self.doc["kits"], "kits")

    def test_every_ink_and_floor_exists(self):
        inks = self.mat["inks"]
        for place in self.doc["places"]:
            self.assertIn(place["lawn"], self.mat["lawn"])
            for shape in place["paved"]:
                self.assertIn(shape["floor"], self.mat["floors"], f"{place['id']}/{shape['id']}: piso sin material")
            for s in place["structures"]:
                if s.get("kit"):
                    self.assertIn(s["kit"], self.doc["kits"], f"{place['id']}: kit desconocido {s['kit']}")
                for tier in tiers_of(self.doc, s):
                    for ink in inks_of(tier):
                        if ink == "mural":           # el muro de murales: blanco + franjas de `mural.inks`
                            continue
                        self.assertIn(ink, inks, f"{place['id']}/{s.get('id', s.get('kit'))}: tinta «{ink}» sin color")

    def test_every_body_stands_on_the_ground_or_on_another(self):
        for place in self.doc["places"]:
            for s in place["structures"]:
                tiers = tiers_of(self.doc, s)
                self.assertTrue(any(t["z"][0] == 0 for t in tiers), f"{s.get('id')}: nada toca el suelo")
                for t in tiers:
                    self.assertLessEqual(t["z"][0], t["z"][1])
                    self.assertLess(t["z"][1], 40, f"{s.get('id')}: {t['z'][1]} m es más alto que nada en Puntarenas")
                    self.assertEqual(sum(k in t for k in ("box", "disc", "arc", "ring", "poly")), 1,
                                     f"{s.get('id')}: un cuerpo lleva exactamente una huella")

    def test_benches_are_cement(self):
        """Las bancas de este parque son de cemento; las de madera son del malecón."""
        for tier in self.doc["kits"]["bench"]["tiers"]:
            self.assertTrue(tier["cap"].startswith("cement") and tier["wall"].startswith("cement"))

    def test_the_cathedral_stands_back_from_calle_7(self):
        """El ábside se salía a la calle: OSM lo pone a 2 m del cordón y la calle del juego es más ancha."""
        cat = next(p for p in self.doc["places"] if p["id"] == "catedral")
        church = next(s for s in cat["structures"] if s.get("id") == "catedral")
        apse = next(t for t in church["tiers"] if "arc" in t)
        west_tip = church["at"][0] + apse["at"][0] - apse["arc"]["rM"]
        west_edge = min(u for u, _v in cat["own"])
        self.assertGreater(west_tip - west_edge, 13, "el ábside vuelve a quedar sobre la acera de la Calle 7")

    def test_the_park_is_as_the_author_described_it(self):
        """Cuatro murales en arco alrededor del tanque, con el arte del lado del tanque; y en el Palacio CUATRO cilindros
        pequeños en las esquinas internas de la cruz —no uno grande al centro— con el cruce en pirámide (la aérea del
        2026-12-06), las alas rectas y la planta baja sobre columnas."""
        mora = next(p for p in self.doc["places"] if p["id"] == "mora")
        murals = [s for s in mora["structures"] if str(s.get("id", "")).startswith("mural_")]
        self.assertEqual(len(murals), 4)
        for m in murals:                                  # …arcos concéntricos con el tanque
            tier = m["tiers"][0]
            self.assertIn("ring", tier, f"{m['id']}: un mural es un muro curvo")
            n = tier["ring"]["n"]                         # el arte, sólo en el arco de adentro (aristas n+1…2n)
            art = sorted(int(e) for e, f in tier.get("faces", {}).items() if not e.startswith("_") and f.get("wall") == "mural")
            self.assertEqual(art, list(range(n + 1, 2 * n + 1)), f"{m['id']}: el mural va del lado del tanque, no atrás")
            self.assertNotEqual(tier["wall"], "mural", f"{m['id']}: la espalda del mural es blanca")
            self.assertEqual([m["at"][0] + tier["at"][0], m["at"][1] + tier["at"][1]], [0, 0],
                             f"{m['id']}: el arco no está centrado en el tanque")
        palacio = next(s for s in mora["structures"] if s.get("id") == "palacio")
        arms = palacio["arms"]
        # los cilindros van en el cuerpo del Palacio, que en el lienzo se ordena por cercanía (`sortNear`): por la altura
        # de su tapa un cilindro en la esquina de dos alas se pintaba sobre los techos o metido en el edificio
        self.assertTrue(palacio.get("sortNear"), "el Palacio se pinta por cercanía de sus piezas")
        self.assertTrue(palacio.get("solid"), "el Palacio es macizo: su piso de cemento no lo vuelve transitable")
        discs = [t for t in palacio["tiers"] if "disc" in t]
        self.assertEqual(len(discs), 4, "el Palacio lleva cuatro cilindros pequeños")
        lattice_top = arms["floorsM"][-1] + arms["truss"]["hM"]
        for t in discs:
            u, v = t["at"]
            r = (u * u + v * v) ** 0.5
            self.assertLess(t["disc"], 2.5, "un cilindro de esquina es pequeño")
            top = t["z"][1] + (t.get("roof") or {}).get("riseM", 0)
            self.assertLess(abs(top - lattice_top), 0.5, "el cilindro sube hasta lo alto de la celosía, con su remate")
            # en la esquina interna: sobre la bisectriz entre dos alas, pasando la esquina del cruce
            self.assertTrue(min(abs(u), abs(v)) < 0.01, f"{t['at']}: un cilindro va entre dos alas")
            widest = max(arm.get("wM", arms["widthM"]) for arm in arms["list"])
            clearance = r / math.sqrt(2) - widest / 2 - t["disc"]
            self.assertGreater(clearance, 0.65, "el cilindro queda fuera de ambas alas")
        west = min(discs, key=lambda t: t["at"][0])
        self.assertEqual(west["at"], [-10.25, 0], "el extremo exterior del cilindro se conserva")
        joint = next(t for t in palacio["tiers"] if t.get("box"))
        self.assertLess(joint["at"][0] - joint["box"][0] / 2, west["at"][0] + west["disc"])
        self.assertLess(joint["z"][1], arms["floorsM"][-1])
        self.assertEqual(arms["center"]["roof"]["kind"], "pyramid", "el cruce lleva techo de pirámide")
        # LAS FOTOS (2026-12-06): cada piso más ancho y más largo que el de abajo, con la panza en chaflán; la planta
        # baja cerrada (oficinas abandonadas, no columnas); al frente franjas con aletas, a los costados ventanas cuadradas
        self.assertGreater(arms["stepM"], 0, "las alas son salidas: cada piso llega más lejos que el de abajo")
        self.assertGreater(arms["widenM"], 0, "…y es más ancho")
        self.assertGreater(arms["skirtM"], 0, "lo que sobresale lleva la panza en chaflán")
        self.assertNotIn("pilotis", arms, "la planta baja es cerrada: son oficinas, no columnas")
        self.assertIn("windows", arms["ground"], "las oficinas de la planta baja tienen sus ventanales")
        win = arms["side"]["windows"]
        self.assertLess(abs(win["wM"] - (win["z"][1] - win["z"][0])), 0.1, "las ventanas de los costados son cuadradas")
        self.assertIn("fins", arms["front"], "al frente, las aletas bajo cada franja")
        self.assertGreater(arms["truss"]["tipM"], 0, "la celosía vuela sobre la punta del ala")
        kinds = sorted((a.get("roof") or {}).get("kind", "plana") for a in arms["list"])
        self.assertEqual(kinds, ["gable", "plana", "pyramid", "pyramid"], "dos alas en pirámide, una a dos aguas, una plana")

    def test_the_palace_grounds_are_fenced_and_parked_like_the_faro(self):
        """La cerca del Palacio (calcada de la aérea) lo rodea con la enredadera pegada a la malla; y su parqueo es una bahía como la
        del Faro y la del Parque Marino: asfalto pegado a la Calle 9, la acera por detrás (pedido 2026-12-06)."""
        mora = next(p for p in self.doc["places"] if p["id"] == "mora")
        fence = next(f for f in mora["fences"] if f["id"] == "palacio")
        self.assertEqual(fence["line"][0], fence["line"][-1], "la cerca da la vuelta completa")
        self.assertTrue(fence["vine"])
        floor = next(s for s in mora["paved"] if s["id"] == "palacio")
        self.assertEqual(floor["floor"], "cemento", "el piso del Palacio es de cemento")
        bay = next(b for b in mora["bays"] if b["id"] == "parqueo_palacio")
        self.assertGreater(bay["roadU"][1] - bay["roadU"][0], bay["kerbU"][1] - bay["kerbU"][0], "las puntas de la bahía van en diagonal")
        self.assertTrue(bay["cars"], "en el parqueo hay carros")

    def test_a_diagonal_mouth_names_where_its_path_comes_from(self):
        for pid, mid in (("mora", "diagonal"), ("mora", "noroeste"), ("catedral", "sur")):
            place = next(p for p in self.doc["places"] if p["id"] == pid)
            mouth = next(m for m in place["mouths"] if m["id"] == mid)
            self.assertIn("from", mouth, f"{pid}/{mid}: sin `from` la boca sale a escuadra de la calle")

    def test_the_steps_rise_and_the_northwest_exit_clears_them(self):
        """Las gradas del parque tienen ALTURA (`riseM`, desde el lado de `from`) y la salida del noroeste arranca
        más abajo que las de la plataforma: no se monta en ellas (pedido 2026-12-06)."""
        mora = next(p for p in self.doc["places"] if p["id"] == "mora")
        exit_ = next(s for s in mora["paved"] if s["id"] == "noroeste")
        boundary = exit_["poly"]
        platform = next(s for s in mora["structures"] if s.get("id") == "plataforma")
        self.assertTrue(all(y > platform["at"][1] + platform["tiers"][0]["box"][1] / 2
                            for x, y in boundary if x >= -5),
                        "la salida del noroeste vuelve a nacer a la altura de la plataforma")
        for st in mora["steps"]:
            self.assertGreater(st.get("riseM", 0), 0, f"{st.get('id')}: gradas sin altura se ven planas")
            self.assertGreaterEqual(st["n"], 2)
            self.assertLessEqual(st["riseM"] / st["n"], 0.22, f"{st['id']}: un peldaño de más de 22 cm")
            self.assertIn("from", st, f"{st['id']}: sin `from` no se sabe de qué lado se sube")
            a = math.radians(st.get("rotDeg", 0))
            w, d = st["size"]
            for cu, cv in ((-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)):
                pu = st["at"][0] + cu * math.cos(a) - cv * math.sin(a)
                pv = st["at"][1] + cu * math.sin(a) + cv * math.cos(a)
                self.assertFalse(point_in_poly((pu, pv), boundary), f"la salida del noroeste se monta en {st['id']}")
                self.assertGreater(point_polyline_dist((pu, pv), [*boundary, boundary[0]]), 1.0)
        side = next(s for s in mora["steps"] if s["id"] == "gradas_plataforma")
        self.assertAlmostEqual(side["riseM"], platform["tiers"][0]["z"][1], 2,
                               msg="las gradas de la plataforma suben hasta su losa")

    def test_the_build_chain_runs_centro_after_punta(self):
        scripts = json.load(open(os.path.join(ROOT, "package.json"), encoding="utf-8"))["scripts"]
        for name in ("world:build", "world:punta"):
            chain = scripts[name]
            self.assertIn("shot-centro-preview.mjs --emit", chain, f"{name}: La Punta reescribe el tile del centro")
            self.assertLess(chain.index("shot-punta-preview.mjs"), chain.index("shot-centro-preview.mjs"))


class CentroEmittedWorldTests(unittest.TestCase):
    """Lo que el juego recibe: `manifest.centro` y el ráster de su tile."""

    @classmethod
    def setUpClass(cls):
        cls.doc = json.load(open(REG, encoding="utf-8"))
        cls.manifest = json.load(open(os.path.join(WORLD, "manifest.json"), encoding="utf-8"))
        cls.meta = cls.manifest["meta"]
        cls.tiles = {}

    def cls_at(self, x, y):
        tp, cell = self.meta["tilePx"], self.meta["cell"]
        key = f"{int(x // tp)}_{int(y // tp)}"
        if key not in self.tiles:
            t = json.load(open(os.path.join(WORLD, "tiles", key + ".json"), encoding="utf-8"))
            rle, grid = base64.b64decode(t["rle"]), bytearray()
            for k in range(0, len(rle), 2):
                grid += bytes([rle[k + 1]]) * rle[k]
            self.tiles[key] = (t, grid)
        t, grid = self.tiles[key]
        return grid[int((y - t["y"]) // cell) * t["cols"] + int((x - t["x"]) // cell)]

    def place(self, pid):
        return next(p for p in self.manifest["centro"]["places"] if p["id"] == pid)

    def test_mora_benches_fit_the_lawn(self):
        park = self.place("mora")
        benches = [s for s in park["structures"] if s.get("kind") == "bench"]
        self.assertEqual(len(benches), 9)
        paved = [list(zip(f["pts"][::2], f["pts"][1::2])) for f in park["paved"]]
        for bench in benches:
            pts = bench["tiers"][0]["pts"]
            corners = list(zip(pts[::2], pts[1::2]))
            for a, b in zip(corners, corners[1:] + corners[:1]):
                for step in range(17):
                    q = tuple(x + (y - x) * step / 16 for x, y in zip(a, b))
                    self.assertEqual(self.cls_at(*q), LAND, bench["id"])
                    self.assertFalse(any(point_in_poly(q, poly) for poly in paved), bench["id"])

    def test_the_world_carries_both_places(self):
        centro = self.manifest.get("centro")
        self.assertIsNotNone(centro, "el mundo no trae el centro cívico: falta `pnpm world:centro`")
        self.assertEqual([p["id"] for p in centro["places"]], [p["id"] for p in self.doc["places"]])
        for src, out in zip(self.doc["places"], centro["places"]):
            self.assertEqual(len(out["paved"]), len(src["paved"]), f"{src['id']}: el registro cambió y no se emitió")
            # las gradas con altura (`riseM`) salen como un cuerpo más, detrás de las estructuras autoradas
            risen = sum(1 for s in src.get("steps", []) if s.get("riseM"))
            self.assertEqual(len(out["structures"]), len(src["structures"]) + risen)
            self.assertEqual(len(out["mouths"]), len(src["mouths"]))

    def test_the_old_parcels_are_gone(self):
        ids = {p["id"] for p in self.manifest["parcels"]}
        self.assertFalse({i for i in ids if i.startswith("centro_")}, "quedan parcelas del superbloque viejo")
        self.assertNotIn("osm_park_232390078", ids)

    def test_the_grey_floor_is_drivable_and_the_green_is_not(self):
        for place in self.manifest["centro"]["places"]:
            for shape in place["paved"]:
                pts = shape["pts"]
                cx = sum(pts[0::2]) / (len(pts) / 2)
                cy = sum(pts[1::2]) / (len(pts) / 2)
                if (place["id"], shape["id"]) in (("mora", "tanque"), ("mora", "bustos"), ("mora", "palacio")):
                    # en el centro de estas tres hay algo macizo (el tanque, la plataforma de los bustos, el Palacio):
                    # no se atraviesa, pero al sur de las rotondas —y al norte del Palacio, junto a su caseta— sí
                    self.assertEqual(self.cls_at(cx, cy), LAND, f"{shape['id']}: lo macizo del centro se atraviesa")
                    south = (-16 if shape["id"] == "palacio" else 9) * self.meta["pxPerMeter"]
                    cx, cy = cx - math.sin(place["ang"]) * south, cy + math.cos(place["ang"]) * south
                self.assertEqual(self.cls_at(cx, cy), BOULEVARD, f"{place['id']}/{shape['id']}: el piso no se puede recorrer")
        # una isla verde del parque y el jardín norte de la Catedral: pared
        ppm = self.meta["pxPerMeter"]
        for pid, (u, v) in (("mora", (-20, -39)), ("mora", (20, 45)), ("catedral", (0, -30))):
            p = self.place(pid)
            a = p["ang"]
            x = p["ox"] + (u * math.cos(a) - v * math.sin(a)) * ppm
            y = p["oy"] + (u * math.sin(a) + v * math.cos(a)) * ppm
            self.assertEqual(self.cls_at(x, y), LAND, f"{pid}: la isla verde en ({u}, {v}) m se puede pisar")

    def test_every_mouth_reaches_the_asphalt(self):
        cell = self.meta["cell"]
        for place in self.manifest["centro"]["places"]:
            self.assertTrue(place["mouths"], f"{place['id']}: un lugar sin boca es una isla")
            for mo in place["mouths"]:
                ax, ay, bx, by, cx, cy, dx, dy = mo["pts"]
                x0, y0, x1, y1 = (ax + bx) / 2, (ay + by) / 2, (cx + dx) / 2, (cy + dy) / 2
                length = math.hypot(x1 - x0, y1 - y0)
                ux, uy = (x1 - x0) / length, (y1 - y0) / length
                self.assertEqual(self.cls_at(x0 - ux * 3 * cell, y0 - uy * 3 * cell), ROAD, f"{mo['id']}: no arranca en la calle")
                seen = set()
                s = 0.0
                while s <= length + 3 * cell:
                    seen.add(self.cls_at(x0 + ux * s, y0 + uy * s))
                    s += cell / 2
                self.assertLessEqual(seen, {ROAD, BOULEVARD}, f"{place['id']}/{mo['id']}: hay pared entre la calle y el piso")

    def test_palace_paving_uses_the_fence_boundary_and_reaches_the_sidewalk(self):
        mora = self.place("mora")
        floor = next(shape for shape in mora["paved"] if shape["id"] == "palacio")
        fence = next(shape for shape in mora["fences"] if shape["id"] == "palacio")
        self.assertEqual(floor["pts"], fence["pts"][:-2])
        src = next(place for place in self.doc["places"] if place["id"] == "mora")
        lat, lon = src["originLL"]
        geo = self.meta["geo"]
        ox, oy = geo["ax"] * lon + geo["bx"], geo["ay"] * lat + geo["by"]
        ppm, ang = self.meta["pxPerMeter"], math.radians(src["axisDeg"])
        painted = list(zip(floor["paintPts"][::2], floor["paintPts"][1::2]))
        stamped = list(zip(floor["pts"][::2], floor["pts"][1::2]))
        for u, v in [(47, -91.4), (60.6, -72), (56, -51.7)]:
            p = (ox + ppm * (u * math.cos(ang) - v * math.sin(ang)),
                 oy + ppm * (u * math.sin(ang) + v * math.cos(ang)))
            with self.subTest(local=(u, v)):
                self.assertTrue(point_in_poly(p, painted))
                self.assertFalse(point_in_poly(p, stamped))

    def test_palace_name_and_four_cylinder_caps_are_part_of_the_roof(self):
        palace = next(s for s in self.place("mora")["structures"] if s["id"] == "palacio")
        self.assertNotIn("label", palace)
        roof = next(t for t in palace["tiers"] if "capText" in t)
        self.assertEqual(" ".join(roof["capText"]["lines"]), "ANTIGUO PALACIO MUNICIPAL")
        self.assertNotIn("roof", roof, "el nombre se apoya en el ala plana")
        caps = [t for t in palace["tiers"] if t.get("wall") == "paTower"]
        self.assertEqual(len(caps), 4)
        self.assertTrue(all(t["roof"]["kind"] == "dome" and t["round"][0] == t["round"][1] for t in caps))

    def test_palace_fence_follows_the_sidewalk(self):
        mora = self.place("mora")
        fence = next(f for f in mora["fences"] if f["id"] == "palacio")
        self.assertTrue(fence["vine"])
        points = list(zip(fence["pts"][::2], fence["pts"][1::2]))
        bay = next(b for b in mora["bays"] if b["id"] == "parqueo_palacio")
        bay_back = list(zip(bay["ring"][::2], bay["ring"][1::2]))[1:3]
        ppm, acera = self.meta["pxPerMeter"], self.meta["aceraPx"]
        for point in points[2:4]:
            self.assertAlmostEqual(point_polyline_dist(point, bay_back) / ppm, 0.55, delta=0.08)

        x, y = points[0]
        tile_px = self.meta["tilePx"]
        with open(os.path.join(WORLD, "tiles", f"{int(x // tile_px)}_{int(y // tile_px)}.json"), encoding="utf-8") as source:
            roads = json.load(source)["roads"]
        for name, boundary in (("Avenida 3 Filiberto Sinfontes", points[:3]), ("Calle 9", points[4:9])):
            edges = [(road["w"] / 2, list(zip(road["pts"][::2], road["pts"][1::2])))
                     for road in roads if road.get("name") == name]
            for point in boundary:
                setback = min(point_polyline_dist(point, path) - half - acera for half, path in edges) / ppm
                self.assertAlmostEqual(setback, 0.5, delta=0.1)

    def test_the_gate_opens_beside_the_unlabelled_guardhouse(self):
        mora = self.place("mora")
        self.assertTrue(any(s["id"] == "caseta" for s in mora["structures"]))
        self.assertFalse(any(p["name"] == "Caseta del Palacio" for p in self.manifest["pois"]))
        fence = next(f for f in mora["fences"] if f["id"] == "palacio")
        [gate] = fence["gates"]
        self.assertGreater(gate["openDeg"], 60)
        points = list(zip(fence["pts"][::2], fence["pts"][1::2]))
        center = gate["x"], gate["y"]
        a, b = min(zip(points, points[1:]), key=lambda side: point_polyline_dist(center, side))
        dx, dy = b[0] - a[0], b[1] - a[1]
        k = gate["w"] / (4 * math.hypot(dx, dy))
        self.assertEqual(self.cls_at(center[0] - k * dx, center[1] - k * dy), BOULEVARD)
        self.assertEqual(self.cls_at(center[0] + k * dx, center[1] + k * dy), LAND)

    def test_palace_bay_mouth_overlaps_the_actual_asphalt_along_the_curve(self):
        bay = next(shape for shape in self.place("mora")["bays"] if shape["id"] == "parqueo_palacio")
        points = list(zip(bay["bay"][::2], bay["bay"][1::2]))
        mouth = points[:-2]
        self.assertEqual([mouth[0], mouth[-1]], [tuple(bay["cano"][:2]), tuple(bay["cano"][-2:])])
        self.assertGreater(len(mouth), 2)
        x, y = mouth[0]
        tile_px = self.meta["tilePx"]
        key = f"{int(x // tile_px)}_{int(y // tile_px)}"
        with open(os.path.join(WORLD, "tiles", key + ".json"), encoding="utf-8") as source:
            tile = json.load(source)
        roads = [(road["w"] / 2, list(zip(road["pts"][::2], road["pts"][1::2])))
                 for road in tile["roads"] if road.get("name") == "Calle 9"]
        ppm = self.meta["pxPerMeter"]
        for p in mouth:
            margin_m = max(half_width - point_polyline_dist(p, line) for half_width, line in roads) / ppm
            with self.subTest(point=p):
                self.assertGreater(margin_m, 0.16, "la boca y la calzada dejarían un caño en medio")
                self.assertLess(margin_m, 0.48, "la boca ocuparía demasiado del asfalto de Calle 9")

    def test_park_exits_end_under_the_sidewalk_in_the_asphalt(self):
        """Las tres salidas llegan a la calzada: la acera se pinta encima, así que el
        sendero termina al ras del cordón, con el ángulo de la calle, y no a escuadra de sí mismo."""
        mora = self.place("mora")
        for sid in ("diagonal", "noroeste", "oeste_central"):
            pts = next(s for s in mora["paved"] if s["id"] == sid)["pts"]
            ends = list(zip(pts[::2], pts[1::2]))
            far = max(ends, key=lambda q: math.hypot(q[0] - mora["ox"], q[1] - mora["oy"]))
            tip = [q for q in ends if math.hypot(q[0] - far[0], q[1] - far[1]) < 25 * self.meta["pxPerMeter"]]
            ex, ey = sum(q[0] for q in tip) / len(tip), sum(q[1] for q in tip) / len(tip)
            self.assertEqual(self.cls_at(ex, ey), ROAD, f"{sid}: la punta del sendero no llega a la calzada")

    def test_the_risen_steps_are_a_stack_on_solid_ground(self):
        """Las gradas con `riseM` son un cuerpo: una losa por peldaño, cada una sobre la anterior hasta la altura
        autorada, y macizas — no se manejan, como la plataforma."""
        src = next(p for p in self.doc["places"] if p["id"] == "mora")
        out = self.place("mora")
        for st in (s for s in src["steps"] if s.get("riseM")):
            body = next((s for s in out["structures"] if s["id"] == st["id"]), None)
            self.assertIsNotNone(body, f"{st['id']}: las gradas no salieron como cuerpo")
            self.assertEqual(body["kind"], "steps")
            tiers = body["tiers"]
            self.assertEqual(len(tiers), st["n"])
            self.assertEqual(tiers[0]["z0"], 0)
            for lo, hi in zip(tiers, tiers[1:]):
                self.assertAlmostEqual(hi["z0"], lo["z1"], 2, msg=f"{st['id']}: un peldaño flota o se hunde")
            self.assertAlmostEqual(tiers[-1]["z1"], st["riseM"], 2)
            pts = tiers[-1]["pts"]                       # la losa de arriba es la más chica: su centro, sobre las gradas
            cx, cy = sum(pts[0::2]) / (len(pts) / 2), sum(pts[1::2]) / (len(pts) / 2)
            self.assertEqual(self.cls_at(cx, cy), LAND, f"{st['id']}: las gradas se pueden atravesar")

    def test_the_sidewalk_ring_survives_outside_the_mouths(self):
        """La acera se abre SÓLO en las bocas: el resto del anillo sigue siendo acera."""
        p = self.place("mora")
        ppm, a = self.meta["pxPerMeter"], p["ang"]
        # Ambas aceras siguen junto a las salidas inferiores, centradas en v = 32.
        for u in (-30, 30):
            for v, expected in ((23, ACERA), (32, BOULEVARD), (39, ACERA)):
                with self.subTest(u=u, v=v):
                    x = p["ox"] + (u * math.cos(a) - v * math.sin(a)) * ppm
                    y = p["oy"] + (u * math.sin(a) + v * math.cos(a)) * ppm
                    self.assertEqual(self.cls_at(x, y), expected)

    def test_the_cathedral_block_is_fused_to_its_bulevar(self):
        """Sin acera del lado este: de la cuadra a la calle peatonal es todo boulevard."""
        p = self.place("catedral")
        self.assertTrue(p.get("fused"), "falta la franja pegada al Bulevar de la Casa de la Cultura")
        ppm, a = self.meta["pxPerMeter"], p["ang"]
        for u in (122.5, 124.5, 127, 130):          # del final del paseo central al medio de la calle
            x = p["ox"] + (u * math.cos(a) - 1 * math.sin(a)) * ppm
            y = p["oy"] + (u * math.sin(a) + 1 * math.cos(a)) * ppm
            self.assertEqual(self.cls_at(x, y), BOULEVARD, f"hay un corte entre el paseo y el Bulevar en u = {u} m")

    def test_the_landmarks_sit_on_their_buildings(self):
        lms = {lm["id"]: lm for lm in self.manifest["landmarks"]}
        cat = self.place("catedral")
        for lm_id, sid in (("catedral", "catedral"), ("cultura", "cultura")):
            s = next(q for q in cat["structures"] if q["id"] == sid)
            lm = lms[lm_id]
            self.assertIn(lm_id, self.manifest["centro"]["landmarks"])
            self.assertTrue(s["x0"] <= lm["x"] <= s["x1"] and s["y0"] <= lm["y"] <= s["y1"],
                            f"{lm_id}: el hito no está sobre su edificio")


if __name__ == "__main__":
    unittest.main()


class BodyRecipeTests(unittest.TestCase):
    """LOS CUERPOS DE RECETA (`world-props.json → bodies`): la Capitanía, los quioscos y los
    cañones, pintados por `c2d/bodies.js` como los edificios del centro cívico.

    Una tinta que no existe pinta en el magenta de `missing`, y una `$x` que el hito no
    pone también: un quiosco con el toldo magenta se ve en el mundo y en ninguna prueba."""

    def setUp(self):
        self.props = json.load(open(os.path.join(ROOT, "src", "assets", "world-props.json"), encoding="utf-8"))
        self.inks = json.load(open(MATERIALS, encoding="utf-8"))["centro"]["inks"]

    def test_every_ink_exists_or_is_supplied_by_its_landmark(self):
        bodies = {k: v for k, v in self.props["bodies"].items() if not k.startswith("_")}
        users = {}
        for key, rec in self.props["landmarks"].items():
            if isinstance(rec, dict) and rec.get("body"):
                self.assertIn(rec["body"], bodies, f"{key}: cuerpo desconocido «{rec['body']}»")
                users.setdefault(rec["body"], []).append((key, rec.get("inks") or {}))
        for name, spec in bodies.items():
            # `low`: lo bajo de un lote que es su cuerpo (las maceteras de la UTN), un cuerpo aparte con las mismas reglas
            for tier in spec["tiers"] + spec.get("low", []) + spec.get("under", []) + spec.get("overhead", []):
                if tier.get("facet"):
                    # una CARA DE TECHO no tiene huella: es un plano con la altura de cada vértice
                    self.assertGreaterEqual(len(tier["facet"]), 3, f"{name}: una cara de techo pide 3 vértices")
                    self.assertTrue(all(len(p) == 3 for p in tier["facet"]), f"{name}: cada vértice es [u, v, zM]")
                    for key in ("ink", "ink2"):
                        if tier.get(key):
                            self.assertIn(tier[key], self.inks, f"{name}: tinta «{tier[key]}» sin color")
                    continue
                self.assertEqual(sum(k in tier for k in ("box", "disc", "arc", "ring", "poly")), 1, f"{name}: un cuerpo lleva una huella")
                for ink in inks_of(tier):
                    if ink == "mural":           # el muro de murales: blanco + franjas de `mural.inks`
                        continue
                    if ink.startswith("$"):
                        for key, given in users.get(name, []):
                            self.assertIn(ink[1:], given, f"{key}: usa «{name}» y no pone la tinta {ink}")
                    else:
                        self.assertIn(ink, self.inks, f"{name}: tinta «{ink}» sin color")

    def test_a_parcel_that_is_itself_names_a_body_that_exists(self):
        """`parcels.byId`: la UTN se levanta como su propio cuerpo (`bodies.utn`). Un id que nombra
        un cuerpo que no existe no avisa: la parcela vuelve a la escena genérica de su uso."""
        by_id = {k: v for k, v in self.props["parcels"].get("byId", {}).items() if not k.startswith("_")}
        self.assertIn("osm_campus_112244756", by_id, "la UTN dejó de levantarse")
        manifest = json.load(open(os.path.join(ROOT, "src", "world2d", "manifest.json"), encoding="utf-8"))
        ids = {p["id"] for p in manifest["parcels"]}
        fills = json.load(open(os.path.join(ROOT, "src", "assets", "materials.json"), encoding="utf-8"))["parcel"]
        for pid, rec in by_id.items():
            # una parcela es su cuerpo, o una cancha cuadrada (`courtM`), o el suelo de otro uso (`fill`), o
            # apaga su suelo (`ground: false`) o la escena de su uso (`prop: false`), o pone piso debajo (`floorM`)
            self.assertTrue({"body", "courtM", "fill", "ground", "prop", "floorM"} & set(rec), f"{pid}: no dice qué es")
            if "body" in rec:
                self.assertIn(rec["body"], self.props["bodies"], f"{pid}: cuerpo desconocido «{rec['body']}»")
            if "courtM" in rec:
                u0, v0, u1, v1 = rec["courtM"]
                self.assertTrue(u0 < u1 and v0 < v1, f"{pid}: courtM al revés")
            if "floorM" in rec:
                if "within" in rec["floorM"]:
                    self.assertIn(rec["floorM"]["within"], ids, f"{pid}: floorM dentro de una parcela que no existe")
            if "fill" in rec:
                self.assertIn(rec["fill"], fills, f"{pid}: «{rec['fill']}» no es un suelo de parcela")
        for pid in by_id:
            self.assertIn(pid, ids, f"{pid}: el mundo no emite esa parcela")

    def test_a_face_names_an_edge_of_its_footprint(self):
        for name, spec in self.props["bodies"].items():
            if name.startswith("_"):
                continue
            for tier in spec["tiers"]:
                if not tier.get("faces"):
                    continue
                self.assertIn("box", tier, f"{name}: `faces` cuenta aristas de una `box`")
                for edge in tier["faces"]:
                    if not edge.startswith("_"):
                        self.assertIn(int(edge), range(4), f"{name}: arista {edge} fuera de la caja")

    def test_low_stays_low_and_trees_name_a_species(self):
        """`low` se pinta ANTES que todo por ser bajo (`centro.lowM`): un bloque de más altura dejaría de
        serlo y taparía las copas; y un árbol de `trees` sin especie del registro no se siembra."""
        flora = json.load(open(os.path.join(ROOT, "src", "assets", "flora.json"), encoding="utf-8"))
        species = flora.get("species", flora)
        low_m = json.load(open(MATERIALS, encoding="utf-8"))["centro"]["lowM"]
        for name, spec in self.props["bodies"].items():
            if name.startswith("_"):
                continue
            for tier in spec.get("low", []):
                self.assertLessEqual(tier["z"][1], low_m, f"{name}: `low` con un bloque de {tier['z'][1]} m")
            for tr in spec.get("trees", []):
                self.assertIn(tr["k"], species, f"{name}: árbol de especie desconocida «{tr['k']}»")

    def test_a_shed_roof_says_which_side_is_high(self):
        """`roof.kind: shed` (a un agua): sin `high` el armador no sabe cuál arista es la cumbrera."""
        for name, spec in self.props["bodies"].items():
            if name.startswith("_"):
                continue
            for tier in spec["tiers"]:
                roof = tier.get("roof") or {}
                if roof.get("kind") == "shed":
                    self.assertIn("box", tier, f"{name}: un techo a un agua pide una `box`")
                    self.assertIn(roof.get("high"), ("n", "e", "s", "w"), f"{name}: techo a un agua sin `high`")

    def test_the_utn_recipe_is_what_its_generator_writes(self):
        """`bodies.utn` lo escribe `tools/gen_utn_body.py`: editado a mano, la próxima corrida lo pisa."""
        import importlib.util
        spec = importlib.util.spec_from_file_location("gen_utn_body", os.path.join(ROOT, "tools", "gen_utn_body.py"))
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        self.assertEqual(self.props["bodies"]["utn"], json.loads(json.dumps(mod.body, ensure_ascii=False)))

    def test_the_mercado_recipe_is_what_its_generator_writes(self):
        """`bodies.mercado` lo escribe `tools/gen_mercado_body.py` desde el calco `tools/mercado_trace.json`."""
        import importlib.util
        spec = importlib.util.spec_from_file_location("gen_mercado_body", os.path.join(ROOT, "tools", "gen_mercado_body.py"))
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        self.assertEqual(self.props["bodies"]["mercado"], json.loads(json.dumps(mod.body, ensure_ascii=False)))
        self.assertEqual(self.props["parcels"]["byId"]["osm_market_1077016901"]["body"], "mercado")

    def test_the_cannons_and_the_capitania_are_bodies(self):
        self.assertEqual(self.props["landmarks"]["capitania"]["body"], "capitania")
        self.assertIn("cannons", self.props["bodies"])
        for product in ("kiosk", "kiosk:vigoron", "kiosk:ceviche", "kiosk:papicarne", "kiosk:mariscada"):
            self.assertTrue(self.props["landmarks"][product].get("body"), f"{product}: el quiosco no se levanta")
