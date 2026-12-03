"""LOS EDIFICIOS HISTÓRICOS QUE OSM NO TIENE (`content/world/historic.json`).

Cada lugar es un lote en la esquina de dos calles con nombre que `tools/emit_historic.py` lleva al mundo
sin reconstruir, y un cuerpo de receta que escribe su generador desde su calco. Lo que se fija aquí:

* el registro dice lo que el emit necesita, y lo manejable cae ADENTRO del lote; un lote sobre UNA calle dice
  dónde está su punta, y una parcela que un lugar reemplaza ya no está en el mundo;
* cada lugar que no es borrador tiene su cuerpo y su parcela en el mundo emitido, y la parcela lo levanta;
* el generador reproduce la receta que está en `world-props.json` (editar la receta a mano se pierde la
  próxima vez que alguien corra el generador, así que no se edita a mano);
* los dos verbos nuevos del pintor de cuerpos —la cortina que se enrolla con el día y el nombre pintado en
  el techo— tienen su perilla en el registro de la casa.
"""
import importlib.util
import json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
load = lambda *p: json.load(open(os.path.join(ROOT, *p), encoding="utf-8"))
_TOOLS = {}


def load_tool(name):
    """un generador de `tools/`, importado una vez: arma sus recetas al importarse y sólo escribe bajo `__main__`"""
    if name not in _TOOLS:
        spec = importlib.util.spec_from_file_location(name, os.path.join(ROOT, "tools", f"{name}.py"))
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        _TOOLS[name] = mod
    return _TOOLS[name]


class HistoricRegistry(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.doc = load("content", "world", "historic.json")
        cls.props = load("src", "assets", "world-props.json")
        cls.manifest = load("src", "world2d", "manifest.json")
        cls.mat = load("src", "assets", "materials.json")

    def places(self, drafts=False):
        return [p for p in self.doc["places"] if drafts or not p.get("draft")]

    def test_every_place_says_what_the_emit_needs(self):
        ids = set()
        for P in self.places(drafts=True):
            for key in ("id", "name", "use", "body", "anchorLL", "front", "side", "lotM"):
                self.assertIn(key, P, f"{P.get('id')}: le falta `{key}`")
            self.assertNotIn(P["id"], ids, f"{P['id']}: repetido")
            ids.add(P["id"])
            self.assertEqual(len(P["lotM"]), 2)
            self.assertTrue(all(v > 0 for v in P["lotM"]), f"{P['id']}: lote sin tamaño")
            lat, lon = P["anchorLL"]
            self.assertTrue(9.9 < lat < 10.1 and -85.0 < lon < -84.6, f"{P['id']}: el ancla no cae en Puntarenas")

    def test_drivable_ground_and_mouths_stay_inside_the_lot(self):
        for P in self.places():
            LU, LV = P["lotM"]
            for d in P.get("drive", []):
                u0, v0, u1, v1 = d["rectM"]
                self.assertTrue(0 <= u0 < u1 <= LU and 0 <= v0 < v1 <= LV, f"{P['id']}/{d['id']}: se sale del lote {LU} x {LV}")
            for mo in P.get("mouths", []):
                if mo.get("edge"):
                    # una boca en la calle de atrás: el borde de enfrente de la esquina del lote
                    self.assertIn(mo["edge"], ("u1", "v1"), f"{P['id']}/{mo['id']}: `edge` es u1 o v1")
                    span = LV if mo["edge"] == "u1" else LU
                    self.assertTrue(0 <= mo["fromM"] < mo["toM"] <= span, f"{P['id']}/{mo['id']}: la boca se sale del borde del lote")
                    continue
                self.assertIn(mo["street"], (P["front"], P["side"]), f"{P['id']}/{mo['id']}: una boca va a una de las dos calles")
                span = LU if mo["street"] == P["front"] else LV
                self.assertTrue(0 <= mo["fromM"] < mo["toM"] <= span, f"{P['id']}/{mo['id']}: la boca se sale del frente del lote")

    def test_every_place_is_in_the_world_with_its_body(self):
        parcels = {p["id"]: p for p in self.manifest["parcels"]}
        by_id = self.props["parcels"]["byId"]
        for P in self.places():
            pid = "hist_" + P["id"]
            self.assertIn(pid, parcels, f"{pid}: no está en el mundo — falta `pnpm world:historic` y `world_snapshot.py save`")
            self.assertIn(P["body"], self.props["bodies"], f"{pid}: no existe `bodies.{P['body']}`")
            self.assertEqual(by_id.get(pid, {}).get("body"), P["body"], f"{pid}: `parcels.byId` no levanta su cuerpo")
            rec = parcels[pid]
            ppm = self.manifest["meta"]["pxPerMeter"]
            self.assertAlmostEqual(rec["hw"] * 2 / ppm, P["lotM"][0], delta=0.1, msg=f"{pid}: el lote del mundo no es el del registro")
            self.assertAlmostEqual(rec["hh"] * 2 / ppm, P["lotM"][1], delta=0.1, msg=f"{pid}: el lote del mundo no es el del registro")
            self.assertEqual(rec["historic"], P["id"])
        # un borrador no está en el mundo, y no se le pide cuerpo todavía
        for P in self.doc["places"]:
            if P.get("draft"):
                self.assertNotIn("hist_" + P["id"], parcels, f"{P['id']}: es borrador y ya está en el mundo")

    def test_the_generator_reproduces_the_recipe(self):
        # cada generador arma sus recetas al importarse y sólo escribe bajo `__main__`
        for tool, bodies in (("gen_acon_body", {"acon": "body"}), ("gen_matadero_body", {"matadero": "hall", "matadero_muro": "muro"}),
                             ("gen_municipalidad_body", {"municipalidad": "body"}), ("gen_sanrafael_body", {"sanrafael": "body"})):
            mod = load_tool(tool)
            for key, attr in bodies.items():
                self.assertEqual(json.loads(json.dumps(getattr(mod, attr))), self.props["bodies"][key],
                                 f"bodies.{key} no es lo que escribe tools/{tool}.py: corré el generador (no se edita a mano)")

    def test_a_lot_on_one_street_names_its_end(self):
        # el salón del Matadero cierra la punta de Calle 10: está sobre la avenida, no en una esquina
        for P in self.places(drafts=True):
            if P["side"] is None:
                self.assertIn("cornerLL", P, f"{P['id']}: un lote sobre una sola calle dice dónde está su punta (`cornerLL`)")
                self.assertEqual(P.get("sideSlope", 0.0), 0.0, f"{P['id']}: sin `side` no hay pendiente que seguir")
                self.assertFalse([m for m in P.get("mouths", []) if m["street"] != P["front"]], f"{P['id']}: sin `side`, toda boca va a `front`")

    def test_a_replaced_parcel_is_gone(self):
        # `dropParcels`: el cuadro de la Antigua Fábrica de Hielo era el suelo del recinto del Matadero
        ids = {p["id"] for p in self.manifest["parcels"]}
        dropped = [pid for P in self.places() for pid in P.get("dropParcels", [])]
        self.assertIn("osm_market_232393978", dropped)
        for pid in dropped:
            self.assertNotIn(pid, ids, f"{pid}: un lugar lo reemplaza y sigue en el mundo — falta `pnpm world:historic`")
            self.assertNotIn(pid, self.props["parcels"]["byId"], f"{pid}: reemplazado, y todavía tiene receta en `parcels.byId`")

    def test_the_matadero_closes_calle_10_and_its_wall_meets_the_gate(self):
        # lo que costó leer en las fotos: la fachada mira al sur, por Calle 10 abajo, y el muro de los círculos y
        # los arcos baja por Calle 10 desde el portón del costado. Los dos lotes se tocan ahí
        mod = load_tool("gen_matadero_body")
        hall = next(P for P in self.places() if P["id"] == "matadero")
        muro = next(P for P in self.places() if P["id"] == "matadero_muro")
        self.assertIsNone(hall["side"])
        self.assertEqual(muro["front"], "Calle 10")
        self.assertTrue(0 < mod.U_FACADE < muro["lotM"][0], "la línea de la fachada cae adentro del recinto, pasando la curva")
        self.assertTrue(mod.U_GATE_E < 0, "el portón del costado sigue al este, fuera del lote del salón, hasta el muro del recinto")
        self.assertGreater(mod.NAVE_U1, mod.U_FACADE, "la nave larga pasa la línea de la fachada, al lado del salón (el satélite)")
        self.assertNotIn("pill", self.props["parcels"]["byId"]["hist_matadero"])
        self.assertTrue(any(T.get("facet") and T.get("capText") for T in self.props["bodies"]["matadero"]["tiers"]),
                        "el nombre del Matadero va sobre un faldón de su techo, sin píldora")

    def test_the_bay_is_narrower_than_the_block_and_sits_in_front_of_it(self):
        # lo que el autor señaló mirando las fotos: el balcón (sobre la bahía) es MÁS ANGOSTO que el bloque
        mod = load_tool("gen_acon_body")
        self.assertLess(mod.BAY_U1 - mod.BAY_U0, (mod.MAIN_U1 - mod.GAP) / 2)
        self.assertGreater(mod.BAY_U0, mod.GAP)
        self.assertLess(mod.BAY_U1, mod.MAIN_U1)
        self.assertLess(mod.BAY_V0, mod.MAIN_V0 - 3, "la bahía sale varios metros adelante de la cara del bloque")
        self.assertGreater(mod.GAP, 0, "el autor pidió concreto entre la acera de Calle 4 y la bomba")

    def test_the_ice_factory_roof_meets_the_matadero_shed(self):
        tiers = self.props["bodies"]["matadero_muro"]["tiers"]
        factory = [tier for tier in tiers if tier.get("roof", {}).get("ink") == "mtNeighborRoof"]
        shed = [tier for tier in tiers if tier.get("facet") and tier.get("ink") == "mtLeanTo"]
        self.assertEqual(len(factory), 1, "la cubierta roja lleva una sola cumbrera")
        self.assertEqual(len(shed), 1, "el cobertizo sigue el cambio de ancho en un solo faldón")
        factory_eave = factory[0]["at"][1] - factory[0]["box"][1] / 2
        self.assertLessEqual(factory_eave, max(v for _, v, _ in shed[0]["facet"]),
                             "el alero de la fábrica solapa el cobertizo sin dejar una franja descubierta")
        white = next(tier for tier in tiers if any(op["ink"] == "mtNeighborBand" for op in tier.get("openings", [])))
        factory_end = factory[0]["at"][0] - factory[0]["box"][0] / 2
        white_end = max(u for u, _ in white["poly"])

        # En una pantalla 16:9 el encuentro puede verse a media pantalla de la cámara.
        camera_height = load("src", "assets", "effects.json")["parallax"]["cameraHeightM"]
        view_width = load("src", "assets", "world-units.json")["camera"]["viewWidthM"]
        half_view_depth = view_width * 9 / 32
        factory_eave_height = factory[0]["z"][1]
        factory_ridge = factory_eave_height + factory[0]["roof"]["riseM"]
        self.assertLess(white_end, factory_end - half_view_depth * factory_ridge / camera_height,
                        "desde el norte, la cumbrera proyectada queda antes del pie del muro blanco")
        white_top_from_south = white_end + half_view_depth * white["z"][1] / camera_height
        factory_eave_from_south = factory_end + (half_view_depth + factory_end - white_end) * factory_eave_height / camera_height
        self.assertLess(white_top_from_south, factory_eave_from_south,
                        "desde la avenida, quedan separados el techo plano y el alero rojo")

    def test_the_inner_slope_of_the_matadero_nave_is_continuous(self):
        mod = load_tool("gen_matadero_body")
        tiers = self.props["bodies"]["matadero_muro"]["tiers"]
        ridge_v = round(mod.RIDGE_V - mod.OMV, 2)
        slopes = [tier["facet"] for tier in tiers if tier.get("facet") and tier.get("ink") == "mtRoof"
                  and min(v for _, v, _ in tier["facet"]) >= ridge_v]
        self.assertEqual(len(slopes), 1, "un faldón entero entre la cumbrera y el cobertizo")
        self.assertEqual(len(slopes[0]), 4, "el faldón va de un extremo de la nave al otro")
        eave_depths = [v for _, v, z in slopes[0] if z == mod.EAVE_Z]
        rear_v = round(mod.REAR_EAVE - mod.OMV, 2)
        self.assertEqual(eave_depths, [rear_v, rear_v], "el alero va paralelo a la cumbrera")

    def test_the_body_verbs_have_their_knobs(self):
        centro = self.mat["centro"]
        rolls = [T for T in self.props["bodies"]["acon"]["tiers"] if T.get("roll")]
        self.assertTrue(rolls, "la bahía de la ACON abre de día y cierra de noche: su cortina y sus rejas son `roll`")
        self.assertIn("roll", centro, "una cortina que se enrolla necesita `centro.roll`")
        a, b = centro["roll"]["band"]
        self.assertTrue(0 <= a < b <= 1)
        for T in self.props["bodies"]["acon"]["tiers"]:
            if T.get("capText"):
                self.assertIn("capText", centro, "un nombre en el techo necesita `centro.capText`")
                self.assertTrue(T["capText"]["lines"])
                self.assertIn(T["capText"]["ink"], centro["inks"])
        src = open(os.path.join(ROOT, "src", "render", "c2d", "bodies.js"), encoding="utf-8").read()
        for verb in ("function rolledDown", "function paintCapText"):
            self.assertIn(verb, src)

    def test_no_badge_the_name_is_on_the_roof(self):
        # el autor: «quitá la píldora y poné el nombre sobre el techo, como el del DJ»
        own = self.props["parcels"]["byId"]["hist_acon"]
        self.assertNotIn("pill", own)
        self.assertTrue(any(T.get("capText") for T in self.props["bodies"]["acon"]["tiers"]))


if __name__ == "__main__":
    unittest.main()


class HistoricOnOSM(unittest.TestCase):
    """LA CLÍNICA SAN RAFAEL Y LA MUNICIPALIDAD: calcadas sobre lo que OSM trae (como la Catedral) y validadas
    con la cámara de cada vista de calle (como la ACON). Lo que se fija: el calco cuadra con OSM, la cámara
    ajustada cuadra con la esquina de OSM, el camino interno salió de la calzada, y el portón está en su boca."""

    @classmethod
    def setUpClass(cls):
        cls.doc = load("content", "world", "historic.json")
        cls.manifest = load("src", "world2d", "manifest.json")
        cls.props = load("src", "assets", "world-props.json")
        cls.muni = load_tool("gen_municipalidad_body")
        cls.sr = load_tool("gen_sanrafael_body")

    def place(self, pid):
        return next(p for p in self.doc["places"] if p["id"] == pid)

    def test_the_aerials_sit_on_osm(self):
        # la aérea se registra contra la huella (la Municipalidad) o la propiedad (la Clínica) de OSM
        self.assertLess(self.muni.AERIAL_RES, 1.5, "la aérea de la Municipalidad no casa con su huella de OSM")
        self.assertLess(self.sr.AERIAL_RES, 1.5, "la aérea de la Clínica no casa con la propiedad de OSM")

    def test_the_fitted_camera_lands_on_the_osm_corner(self):
        # la vista de Calle 9, con su GPS corregido, pone la esquina sureste de OSM a menos de 3 px de la foto
        fit = self.muni.FITS["sv-este-sur"]
        self.assertLess(fit["residualPx"], 3.0, f"la cámara de Calle 9 no cuadra con OSM: {fit}")
        self.assertLess(abs(fit["dE"]) + abs(fit["dN"]), 12, f"el GPS del pano se corre demasiado: {fit}")
        # dos cámaras distintas, la misma cornisa
        self.assertTrue(9.0 < self.muni.Z_PARAPET < 11.5, self.muni.Z_PARAPET)

    def test_the_municipalidad_keeps_its_gardens_without_parking(self):
        # el edificio va con LA MISMA transformación que la cuadra: ocupa en el juego la proporción que ocupa en la foto
        P = self.muni
        for k in ("NW", "NE", "SE", "SW"):
            q = P.QUAD(*P.real(P.C[k]))
            b = P.bld(P.real(P.C[k]))
            self.assertAlmostEqual(q[0], b[0], delta=1e-6, msg=f"la esquina {k} del edificio no sigue a la cuadra")
            self.assertAlmostEqual(q[1], b[1], delta=1e-6, msg=f"la esquina {k} del edificio no sigue a la cuadra")
        M = P.MEASURES
        self.assertGreater(M["eastLawn"], 3.5, "el césped de Calle 9 desapareció")
        self.assertGreater(M["southGarden"], 4.5, "el jardín del sur desapareció")   # ~8 m reales, al 80 % de la cuadra
        self.assertTrue(0.5 < M["northGarden"] < 2.5, "el anexo del norte se queda poco antes de la acera de Avenida Centenario, sin pisarla")
        place = self.place("municipalidad")
        self.assertFalse(place["drive"], "no debe quedar la superficie del parqueo")
        self.assertFalse(place["mouths"], "los portales pertenecen al túnel")
        self.assertTrue(all(P.clear_of_ramp(tier) for tier in P.body["low"]))
        self.assertTrue(all(not P.blocks_ramp(*tree["atM"], 2.4 * tree["s"]) for tree in P.body["trees"]))

    def test_the_clinic_fits_its_lot(self):
        self.assertTrue(0.8 < self.sr.FIT.su < 1.0 and 0.8 < self.sr.FIT.sv < 1.0, (self.sr.FIT.su, self.sr.FIT.sv))

    def test_every_osm_reference_exists(self):
        import re
        import xml.etree.ElementTree as ET
        refs = set()
        for t in json.load(open(os.path.join(ROOT, "tools", "sanrafael_trace.json"), encoding="utf-8"))["elements"]:
            refs.update(re.findall(r"way/(\d+)", t.get("osm", "")))
        refs.update(str(v) for v in json.load(open(os.path.join(ROOT, "tools", "municipalidad_trace.json"), encoding="utf-8"))["osm"].values())
        found = set()
        for _, el in ET.iterparse(os.path.join(ROOT, "docs", "map.osm")):
            if el.tag == "way" and el.get("id") in refs:
                found.add(el.get("id"))
            if el.tag in ("way", "relation", "node"):
                el.clear()
        self.assertEqual(refs - found, set(), "un calco cita una huella que docs/map.osm no tiene")

    def test_the_parking_aisle_left_the_roadway(self):
        # `dropRoads`: el pasillo del parqueo era calzada de tráfico; ya no está en el tile
        t = load("src", "world2d", "tiles", "11_7.json")
        P = next(p for p in self.manifest["parcels"] if p["id"] == "hist_sanrafael")
        for rd in t["roads"]:
            if rd.get("cls") == "service" and not rd.get("name"):
                xs, ys = rd["pts"][0::2], rd["pts"][1::2]
                inside = sum(P["x0"] < x < P["x1"] and P["y0"] < y < P["y1"] for x, y in zip(xs, ys))
                self.assertLess(inside, len(xs) / 2, "el pasillo del parqueo de la Clínica sigue en las calles del tile")

    def test_the_gate_stands_in_its_mouth(self):
        """los tres portones de la Clínica —Calle 13, Avenida 2 y el amarillo del Paseo— miden lo que su boca y dan a lo manejable"""
        P = self.place("sanrafael")
        rec = next(p for p in self.manifest["parcels"] if p["id"] == "hist_sanrafael")
        self.assertEqual([g["id"] for g in rec["gates"]], [g["id"] for g in P["gates"]])
        self.assertEqual(sorted(g["id"] for g in P["gates"]), ["av2", "c13", "paseo"])
        LU, LV = P["lotM"]
        for g, spec in zip(rec["gates"], P["gates"]):
            self.assertIn(g["kind"], self.props["gates"], "el portón nombra un tipo que el registro no tiene")
            mo = next(m for m in P["mouths"] if m["id"] == spec["mouth"])
            x0, y0, x1, y1 = g["pts"]
            span = ((x1 - x0) ** 2 + (y1 - y0) ** 2) ** 0.5 / self.manifest["meta"]["pxPerMeter"]
            self.assertAlmostEqual(span, mo["toM"] - mo["fromM"], delta=0.2, msg=f"{g['id']}: el portón no mide lo que mide su boca")
            self.assertAlmostEqual(g["in"][0] ** 2 + g["in"][1] ** 2, 1.0, delta=1e-3)
            # la boca cae sobre un tramo manejable que llega al borde del lote: el portón da al parqueo
            if mo.get("edge") == "u1":
                hit = [d for d in P["drive"] if d["rectM"][1] <= mo["fromM"] and mo["toM"] <= d["rectM"][3] and d["rectM"][2] >= LU - 0.01]
            elif mo["street"] == P["side"]:
                hit = [d for d in P["drive"] if d["rectM"][1] <= mo["fromM"] and mo["toM"] <= d["rectM"][3] and d["rectM"][0] <= 0.01]
            else:
                hit = [d for d in P["drive"] if d["rectM"][0] <= mo["fromM"] and mo["toM"] <= d["rectM"][2] and d["rectM"][1] <= 0.01]
            self.assertTrue(hit, f"la boca del portón {g['id']} no da a un tramo manejable")

    def test_the_clinic_buildings_do_not_overlap(self):
        """NADA SE MONTA SOBRE OTRA COSA: el generador se niega a escribir dos edificios que se pisen (los que se veían
        «superpuestos»); esto lo vuelve a correr y comprueba que la receta escrita es la que sale"""
        import subprocess
        out = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "gen_sanrafael_body.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(out.returncode, 0, out.stdout + out.stderr)
        self.assertNotIn("se pisan", out.stdout + out.stderr)

    def test_a_gate_kind_says_how_it_moves(self):
        for kind, K in self.props["gates"].items():
            if kind.startswith("_"):
                continue
            self.assertLess(K["openM"], K["closeM"], f"gates.{kind}: sin histéresis el portón tiembla en el borde")
            for key in ("slideDir", "trackInsetM", "secs", "heightM", "leafTM", "postM", "postHM", "inks", "shade"):
                self.assertIn(key, K, f"gates.{kind}: le falta `{key}`")
            self.assertIn(K["slideDir"], (-1, 1), f"gates.{kind}: el riel tiene dos sentidos")
            self.assertGreater(K["trackInsetM"], (K["postM"] + K["leafTM"]) / 2, f"gates.{kind}: el panel pega con el poste")
