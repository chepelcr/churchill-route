"""LO QUE HAY EN EL MUNDO as data, and the line between art and a scene.

`src/assets/world-props.json` says what each landmark type, each street sign and
each parcel prop LOOKS like; the world says where it stands. Those used to be a
26-branch and a 10-case `switch` of raw Canvas calls in `c2d/landmarks.js` and
`c2d/streets.js`, which is the shape `docs/inventory.md` §12 names as the thing a
designer should never have to edit.

WORLD SCENES STILL SELECT THEIR HOST IN CODE, while their authored identity does
not. `lighthouse`, `stadium` and a marine `park` consume a mapped rim, a traced
footprint or emitted pool anchors; the Faro, fountains and pools execute JSON
parts plus a finite family interpreter shared with the editor. Parcel scenes use
`fit`, clamped scalar slots, `group`, deterministic `scatter` and a closed JSON
formula tree. There are no cathedral/school/fountain/pool identity drawers left.
Tree silhouettes live in flora.json v2.

What rots silently here is the same as in the vehicle catalog: a part naming a
shape nobody implements is SKIPPED, so a landmark loses its roof, a parada loses
its bench, and no error is raised anywhere.
"""
import json
import os
import re
import unittest

from churchill.world.config import ROOT
from churchill.world.enums import LandmarkType, ParcelUse, SignKind
from tests.shapevocab import implemented_shapes

PROPS = os.path.join(ROOT, "src", "assets", "world-props.json")
LANDMARKS_JSON = os.path.join(ROOT, "content", "world", "landmarks.json")
PRODUCTS_JSON = os.path.join(ROOT, "content", "world", "products.json")
FLORA = os.path.join(ROOT, "src", "assets", "flora.json")
SHAPES_JS = os.path.join(ROOT, "src", "render", "c2d", "shapes.js")
SCENE_SHAPES_JS = os.path.join(ROOT, "src", "render", "c2d", "sceneShapes.js")
LANDMARKS_JS = os.path.join(ROOT, "src", "render", "c2d", "landmarks.js")
STREETS_JS = os.path.join(ROOT, "src", "render", "c2d", "streets.js")
HEX = re.compile(r"^(#[0-9a-f]{3,8}|rgba?\([\d.,\s]+\))$", re.I)

#: The types drawn by a scene function rather than from the catalog. Named here
#: so that MOVING one is a deliberate edit to this list, not an accident.
SCENES = {"lighthouse", "stadium", "park"}

#: Parcel uses drawn by a data scene. The use-to-scene dispatch is data too.
PARCEL_SCENES = {
    "cathedral": "cathedral",
    "civic": "civicBuilding",
    "school": "school",
    "kinder": "school",
    "campus": "school",
    "fuel": "fuel",
    "garden": "garden",
    "park": "garden",
}
DECOR_SCENES = {
    "kiosco": "kiosco",
    "river": "parkRiver",
}


def read(path):
    with open(path, encoding="utf-8") as fh:
        return fh.read()


class WorldPropTests(unittest.TestCase):
    def setUp(self):
        self.doc = json.loads(read(PROPS))
        self.props = self.doc["landmarks"]
        self.signs = self.doc["signs"]
        self.pieces = self.doc["props"]
        self.parcels = self.doc["parcels"]
        self.shapes = implemented_shapes()

    def parts_of(self, name, table=None):
        table = self.props if table is None else table
        rec = table[name]
        if "sameAs" in rec:
            rec = {**table[rec["sameAs"]], **rec}
        return rec.get("parts", [])

    def walk(self, parts):
        for part in parts:
            yield part
            if part.get("parts"):
                yield from self.walk(part["parts"])
            # A `prop` part inlines another record — follow it, or half the
            # catalog goes unchecked the moment anything is shared.
            if part["shape"] == "prop":
                yield from self.walk(self.pieces[part["ref"]]["parts"])

    def every_record(self):
        """(label, parts) for everything the catalog can draw."""
        for name in self.props:
            yield f"landmark {name}", self.parts_of(name)
        for name in self.signs:
            yield f"sign {name}", self.parts_of(name, self.signs)
        for name in self.pieces:
            yield f"prop {name}", self.parts_of(name, self.pieces)
        for name, rec in self.doc["scenes"].items():
            if isinstance(rec, dict) and rec.get("parts"):
                yield f"scene {name}", rec["parts"]
        yield "default landmark shadow", self.doc["defaults"]["landmarkShadow"]["parts"]

    def test_every_landmark_type_is_drawn_somehow(self):
        for kind in LandmarkType:
            if kind.value in SCENES:
                continue
            self.assertIn(kind.value, self.props,
                          f"{kind.value} has no prop record and is not a scene — "
                          f"it would draw nothing at all")

    def test_a_place_may_own_its_art_without_shadowing_a_type(self):
        """`propFor` tries the landmark's ID before its TYPE, so one PLACE can
        look like itself — the Tioga is a long wine block, Las Brisas is a white
        corner, the Capitanía is green wood under red zinc — while every other
        hotel keeps the generic record.

        The two live in ONE namespace, which is the whole hazard: a landmark
        whose id happened to equal a type name would silently repaint every
        place of that type in the world, and nothing would raise."""
        with open(LANDMARKS_JSON, encoding="utf-8") as fh:
            ids = {l["id"] for l in json.load(fh)["landmarks"]}
        types = {k.value for k in LandmarkType}
        self.assertEqual(ids & types, set(),
                         "a landmark id equals a type name — its art would "
                         "replace that whole type's art")
        # …and a THIRD form, between the two: `<type>:<product>`. Un puesto se
        # parece a lo que vende — los 17 kioscos son puntos de recogida de cinco
        # comidas distintas y los diecisiete se dibujaban como el de churchill,
        # con esa palabra en el rótulo. Se valida igual de duro que las otras
        # dos: el tipo tiene que ser un `LandmarkType` y el producto tiene que
        # existir en su registro, o `kiosk:vigorón` con tilde es arte muerta.
        with open(PRODUCTS_JSON, encoding="utf-8") as fh:
            products = set(json.load(fh)["products"])
        # …and an id-keyed art record has to belong to a landmark that exists,
        # or it is art nothing can ever select.
        for key, rec in self.props.items():
            if key in types or not isinstance(rec, dict):
                continue
            if ":" in key:
                kind, _, product = key.partition(":")
                self.assertIn(kind, types,
                              f"landmark art {key!r}: {kind!r} is not a LandmarkType")
                self.assertIn(product, products,
                              f"landmark art {key!r}: {product!r} is not in "
                              f"products.json — nothing will ever select it")
                continue
            self.assertIn(key, ids,
                          f"landmark art {key!r} matches no landmark id and no "
                          f"type — nothing will ever draw it")

    def test_world_scene_dispatch_stays_attached_to_mapped_hosts(self):
        # These branches supply mapped host geometry. They select a data scene;
        # they are not permission to put its silhouette back in this module.
        js = read(LANDMARKS_JS)
        for name in SCENES:
            self.assertIn(f'lm.type === "{name}"', js,
                          f"{name} lost its escape in drawLandmark")
        for name in SCENES & set(self.props):
            self.assertTrue(self.props[name].get("areaOnly"),
                            f"{name} is a scene; only its area label may be data")

    def test_a_shadow_caster_declares_its_height_in_metres(self):
        """LO QUE VENDE LA PROFUNDIDAD ES EL LARGO, y el largo sale de la
        ALTURA. Una parte que proyecta sombra sin altura resoluble no dibuja
        nada — `shadowPasses` la salta en silencio y la escena se queda plana,
        que es exactamente el fallo que esta migración vino a cerrar."""
        for name, parts in self.every_record():
            stack = [(p, None) for p in parts]
            while stack:
                part, inherited = stack.pop()
                if not isinstance(part, dict):
                    continue
                h = part.get("heightM", inherited)
                if part.get("castsShadow"):
                    self.assertIsNotNone(
                        h, f"{name}: a part casts a shadow with no heightM")
                    self.assertIsInstance(h, (int, float),
                                          f"{name}: heightM must be a number, not {h!r}")
                    self.assertGreater(h, 0, f"{name}: heightM must be metres above zero")
                if "heightM" in part:
                    self.assertIsInstance(part["heightM"], (int, float),
                                          f"{name}: heightM must be a number")
                    self.assertGreater(part["heightM"], 0,
                                       f"{name}: heightM must be metres above zero")
                for child in part.get("parts") or []:
                    stack.append((child, h))

    def test_no_scene_repaints_its_own_body_as_a_shadow(self):
        """El atajo que esta migración quitó: una PRIMERA PARTE que es el mismo
        cuerpo corrido unos píxeles fijos. No sabía qué hora era, no crecía con
        la altura y sólo cubría esa forma — la catedral tiraba la sombra de su
        nave y nada más, sin crucero, cimborrio, torres ni cruz.

        `greenSpace` es la única que conserva una, y no es una excepción sino la
        distinción: es el canto de la LOSA de césped contra el suelo, no la
        sombra de un cuerpo. Un parque no se levanta sobre su propia parcela."""
        allowed = {"greenSpace"}
        scenes = json.loads(read(PROPS))["scenes"]
        for name, scene in scenes.items():
            if name in allowed or not isinstance(scene, dict):
                continue
            stack = list(scene.get("parts") or [])
            while stack:
                part = stack.pop()
                if not isinstance(part, dict):
                    continue
                ink = f"{part.get('fill', '')}{part.get('stroke', '')}"
                self.assertNotIn("shadow", str(ink).lower(),
                                 f"{name} still paints a hand-made shadow — a "
                                 f"body's shadow is `heightM` + `castsShadow` now")
                stack.extend(part.get("parts") or [])

    def test_every_part_names_a_shape_the_interpreter_implements(self):
        for name, parts in self.every_record():
            for part in self.walk(parts):
                self.assertIn(part["shape"], self.shapes,
                              f"{name} wants shape '{part['shape']}', which "
                              f"c2d/shapes.js does not implement — it is skipped "
                              f"silently ({sorted(self.shapes)})")

    def test_every_prop_reference_resolves(self):
        # An unresolved `ref` is not an error at draw time: `propParts` returns
        # undefined and the interpreter simply draws nothing where the parroquia
        # or the caseta was.
        for name, parts in self.every_record():
            for part in parts:
                if part["shape"] != "prop":
                    continue
                self.assertIn(part["ref"], self.pieces,
                              f"{name} inlines prop '{part['ref']}', which does "
                              f"not exist — it would draw nothing")

    def test_every_sameAs_points_at_a_record_with_parts(self):
        for name, rec in self.props.items():
            if "sameAs" not in rec:
                continue
            self.assertIn(rec["sameAs"], self.props, f"{name} extends a missing record")
            self.assertTrue(self.props[rec["sameAs"]].get("parts"),
                            f"{name} extends {rec['sameAs']}, which has no parts")

    def test_every_colour_is_a_colour(self):
        for name, parts in self.every_record():
            for part in self.walk(parts):
                specs = [part.get("fill"), part.get("stroke"), part.get("fg"), part.get("bg")]
                for spec in specs + list(part.get("palette", [])):
                    for one in (spec if isinstance(spec, list) else [spec]):
                        if isinstance(one, str) and not one.startswith("$"):
                            self.assertRegex(one, HEX, f"{name}: bad colour {one}")

    def test_the_anchors_stroke_grouping_is_preserved(self):
        """The one that cost a measurement.

        Two `stroke()` calls that overlap composite their antialiased edges
        TWICE; one merged path does not. Collapsing the anchor's shank, stock
        and arms into a single `stroke` part lightened every crossing by ~30
        levels — 384 pixels, all of them exactly where the stock meets the shank
        and where the arms do. So the grouping is content, not formatting.
        """
        strokes = [p for p in self.parts_of("anchor") if p["shape"] == "stroke"]
        self.assertGreaterEqual(len(strokes), 3,
                                "the anchor's strokes have been merged; its "
                                "crossings will render lighter than they did")

    def test_no_switch_on_landmark_type_came_back(self):
        js = read(LANDMARKS_JS)
        self.assertNotIn("switch (lm.type)", js,
                         "landmarks.js branches on the type again; the catalog "
                         "decides what a landmark looks like")

    # ------------------------------------------------------------- signs ----

    def test_every_sign_kind_has_a_record(self):
        for kind in SignKind:
            self.assertIn(kind.value, self.signs,
                          f"{kind.value} has no record in `signs` — drawSign "
                          f"returns early and it draws nothing at all")

    def test_no_switch_on_sign_kind_came_back(self):
        js = read(STREETS_JS)
        self.assertNotIn("switch (s.kind)", js,
                         "streets.js branches on the kind again; the catalog "
                         "decides what a sign looks like")

    def test_a_turning_sign_says_so(self):
        """The one a catalog cannot infer.

        Six of the ten are drawn INSIDE a rotation by the angle the world
        measured against the kerb — the promenade's normal for a banca, the lane
        heading for a zebra, `seat_bus_stops`' kerb angle for a parada. A record
        that loses `turn` still draws; it draws square to the SCREEN, on a
        cuadrícula that is not square to the screen, which reads as furniture in
        the wrong street rather than as a bug.
        """
        for kind in ("banca", "crossing", "tope", "speed_limit",
                     "semaforo_centered", "semaforo_overhead", "bus"):
            self.assertTrue(self.signs[kind].get("turn"),
                            f"{kind} lost its `turn` and will be drawn square "
                            f"to the screen")

    def test_only_the_parada_flips_to_the_far_kerb(self):
        # `flip: "side"` reads a field only the seated bus stops carry; on
        # anything else it would silently mean nothing.
        flipped = [k for k, r in self.signs.items() if r.get("flip")]
        self.assertEqual(flipped, ["bus"])

    # ----------------------------------------------------------- parcels ----

    def test_every_parcel_use_the_catalog_names_is_a_real_use(self):
        for use in self.parcels["uses"]:
            self.assertIn(use, {u.value for u in ParcelUse},
                          f"`{use}` is not a ParcelUse — nothing will ever look "
                          f"it up")

    def test_parcel_uses_dispatch_to_complete_json_scenes(self):
        for use, scene in PARCEL_SCENES.items():
            self.assertEqual(self.parcels["uses"][use].get("scene"), scene,
                             f"{use} does not name its scene in JSON")
            self.assertTrue(self.doc["scenes"][scene].get("parts"),
                            f"{use}'s scene {scene} has no parts")
            self.assertIsNone(self.parcels["uses"].get(use, {}).get("prop"),
                              f"{use} is a scene; a `prop` on it "
                              f"would be drawn on top of its own building")

    def test_parcel_decor_dispatches_to_json_scenes(self):
        for feature, scene in DECOR_SCENES.items():
            self.assertEqual(self.parcels["decor"][feature].get("scene"), scene)
            self.assertTrue(self.doc["scenes"][scene].get("parts"),
                            f"scenes.{scene} has no parts")

    def test_no_parcel_asset_has_an_identity_drawer_left(self):
        js = re.sub(r"/\*.*?\*/", "", read(LANDMARKS_JS), flags=re.S)
        js = re.sub(r"^\s*//.*$", "", js, flags=re.M)
        for drawer in ("drawCathedral", "drawCivicBuilding", "drawSchool",
                       "drawFuel", "drawGarden", "drawKiosco", "drawParkRiver"):
            self.assertNotIn(drawer, js,
                             f"{drawer} makes code, not world-props.json, the asset authority")
        self.assertNotRegex(js, r'P\.use\s*===\s*"(?:cathedral|civic|school|fuel|garden)"')

    def test_scene_flora_identity_is_authored_not_a_renderer_default(self):
        flora = json.loads(read(FLORA))
        for scene_name, scene in self.doc["scenes"].items():
            if not isinstance(scene, dict):
                continue
            for part in self.walk(scene.get("parts", [])):
                if part.get("paint") != "tree":
                    continue
                self.assertIn("species", part,
                              f"scenes.{scene_name} relies on paintTree's hidden default")
                self.assertIn(part["species"], flora["species"],
                              f"scenes.{scene_name} names missing flora species")

    def test_procedural_world_scenes_use_the_finite_shared_interpreter(self):
        expected = {
            "riprap", "flora-placements", "lighthouse-tower",
            "fountain-water", "pool-water",
        }
        used = set()
        for scene in self.doc["scenes"].values():
            if not isinstance(scene, dict):
                continue
            for part in self.walk(scene.get("parts", [])):
                if part.get("shape") == "family":
                    used.add(part.get("verb"))
        self.assertEqual(used, expected)
        interpreter = read(SCENE_SHAPES_JS)
        for verb in used:
            self.assertIn(f'"{verb}"', interpreter)
        landmarks = read(LANDMARKS_JS)
        for scene in ("fountain", "pool", "lote"):
            self.assertIn(f'paintSceneParts(ctx, PROPS, "{scene}"', landmarks)
        # EL FARO: la escena pinta su SUELO (sin la torre ni las palmas) y la torre es un cuerpo 3D
        # (`bodies.faro`). `lighthouse-tower` sigue en la escena para la hoja de arte y el editor.
        self.assertIn('paintSceneParts(ctx, faroGroundRegistry(), "faro"', landmarks)
        self.assertIn("PROPS.bodies.faro", landmarks)

    def test_scene_interpreter_owns_no_authored_colours(self):
        js = re.sub(r"/\*.*?\*/", "", read(SCENE_SHAPES_JS), flags=re.S)
        js = re.sub(r"^\s*//.*$", "", js, flags=re.M)
        self.assertNotRegex(js, r"#[0-9a-fA-F]{3,8}|rgba?\(\s*\d")

    def test_scene_formula_trees_use_only_the_exported_finite_vocabulary(self):
        shapes = read(SHAPES_JS)
        block = shapes.split("export const ASSET_FORMULA_OPS", 1)[1].split("]", 1)[0]
        operators = set(re.findall(r'"([a-z]+)"', block))
        host = {"hw", "hh", "cx", "cy", "x0", "y0", "use", "whole", "decor",
                "hasKiosco", "hasStatue", "hasFountain"}

        for scene_name, scene in self.doc["scenes"].items():
            if not isinstance(scene, dict):
                continue
            definitions = scene.get("values", {})
            known = host | set(definitions)

            def walk(node, where):
                if isinstance(node, (str, int, float, bool)) or node is None:
                    return
                self.assertIsInstance(node, dict, f"{where} is executable/unknown syntax")
                if "ref" in node:
                    self.assertEqual(set(node), {"ref"}, where)
                    self.assertIn(node["ref"], known, f"{where} references a missing value")
                    return
                self.assertEqual(set(node), {"op", "args"}, where)
                self.assertIn(node["op"], operators, f"{where} names an engine op that is absent")
                self.assertIsInstance(node["args"], list, where)
                for index, child in enumerate(node["args"]):
                    walk(child, f"{where}.{node['op']}[{index}]")

            for name, formula in definitions.items():
                walk(formula, f"scenes.{scene_name}.values.{name}")

    def test_interpreters_do_not_own_asset_colours(self):
        for path in (SHAPES_JS, LANDMARKS_JS):
            js = re.sub(r"/\*.*?\*/", "", read(path), flags=re.S)
            js = re.sub(r"^\s*//.*$", "", js, flags=re.M)
            self.assertNotRegex(js, r"#[0-9a-fA-F]{3,8}|rgba?\(\s*\d",
                                f"{os.path.basename(path)} owns an authored colour")

    def test_a_use_that_draws_its_own_building_has_something_to_draw(self):
        """`drawsBuilding` SUPPRESSES the landmark's art.

        Setting it on a use with neither a prop nor a scene leaves the landmark
        with only its name pill — bare ground under a caption, which is exactly
        the trap the `market` comment in landmarks.js records.
        """
        for use, rec in self.parcels["uses"].items():
            if not rec.get("drawsBuilding"):
                continue
            self.assertTrue(rec.get("prop") or rec.get("scene"),
                            f"{use} claims to draw its own building but has "
                            f"neither a prop nor a scene — the landmark's art "
                            f"is suppressed and nothing replaces it")

    def test_a_scaled_prop_carries_the_size_it_was_drawn_at(self):
        # `fit` is the half-width the art is authored for; without it the scale
        # is `hw / undefined` = NaN, and a NaN scale silently draws nothing.
        for use, rec in self.parcels["uses"].items():
            if rec.get("prop"):
                self.assertIsInstance(rec.get("fit"), (int, float),
                                      f"{use} has a prop and no `fit`")


INTERIOR_JS = os.path.join(ROOT, "src", "render", "c2d", "interior.js")
MATERIALS = os.path.join(ROOT, "src", "assets", "materials.json")


def _inside(poly, x, y):
    c = False
    for i in range(len(poly)):
        (xi, yi), (xj, yj) = poly[i], poly[i - 1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            c = not c
    return c


def _edge(poly, x, y):
    import math
    d = float("inf")
    for i in range(len(poly)):
        (ax, ay), (bx, by) = poly[i - 1], poly[i]
        vx, vy = bx - ax, by - ay
        L = vx * vx + vy * vy or 1
        t = max(0.0, min(1.0, ((x - ax) * vx + (y - ay) * vy) / L))
        d = min(d, math.hypot(x - ax - t * vx, y - ay - t * vy))
    return d


def _corners(t, base, face):
    """Las esquinas de un bloque de mobiliario en el marco del cuerpo (como `bodyGeometry.footprint`)."""
    import math
    c, s = math.cos(math.radians(face)), math.sin(math.radians(face))
    du, dv = t.get("at", [0, 0])
    tr = math.radians(t.get("rotDeg", 0))
    if "box" in t:
        w, d = t["box"]
        loc = [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]
    elif "disc" in t:
        r = t["disc"]
        loc = [(r * math.cos(k * math.pi / 4), r * math.sin(k * math.pi / 4)) for k in range(8)]
    else:
        loc = t["poly"]
    out = []
    for x, y in loc:
        lx = du + x * math.cos(tr) - y * math.sin(tr)
        ly = dv + x * math.sin(tr) + y * math.cos(tr)
        out.append((base[0] + lx * c - ly * s, base[1] + lx * s + ly * c))
    return out


class InteriorTests(unittest.TestCase):
    """LO DE ADENTRO DE UN EDIFICIO VELADO (`interiors`, `c2d/interior.js`).

    Lo que se ve por la Municipalidad traslúcida cuando el carro pasa por su túnel.
    Tres cosas lo rompen sin avisar: una pose que el pintor no conoce (la persona
    se queda de pie, quieta, donde debía teclear), una tinta que no existe (sale
    `missing`, magenta) y algo parado fuera de las paredes —por el velo se vería
    flotando sobre el césped—."""

    @classmethod
    def setUpClass(cls):
        with open(PROPS, encoding="utf-8") as fh:
            cls.props = json.load(fh)
        with open(MATERIALS, encoding="utf-8") as fh:
            cls.materials = json.load(fh)
        with open(INTERIOR_JS, encoding="utf-8") as fh:
            cls.painter = fh.read()
        cls.interiors = {k: v for k, v in cls.props.get("interiors", {}).items() if not k.startswith("_")}

    def test_there_is_an_interior_and_it_names_a_body(self):
        self.assertIn("municipalidad", self.interiors)
        for name in self.interiors:
            self.assertIn(name, self.props["bodies"], f"interiors.{name}: no hay cuerpo con ese nombre")

    def test_every_pose_is_a_verb_the_painter_implements(self):
        from churchill.world.enums import InteriorPose
        poses = {p.value for p in InteriorPose}
        for member in InteriorPose:
            self.assertIn(f"INTERIOR_POSE.{member.name}", self.painter,
                          f"la pose «{member.value}» está en el vocabulario y `interior.js` no la pinta")
        for name, I in self.interiors.items():
            for i, s in enumerate(I["staff"]):
                self.assertIn(s["pose"], poses, f"interiors.{name}.staff[{i}]: pose «{s['pose']}» desconocida")
                if s["pose"] == InteriorPose.CAMINA:
                    self.assertGreaterEqual(len(s.get("pathM") or []), 2, f"interiors.{name}.staff[{i}] camina sin camino")
                    self.assertGreater(s.get("speedM", 0), 0, f"interiors.{name}.staff[{i}] camina sin velocidad")

    def test_every_ink_exists(self):
        inks = self.materials["centro"]["inks"]
        for name, I in self.interiors.items():
            tiers = [t for kit in I.get("kits", {}).values() for t in kit]
            tiers += [f for f in I["furniture"] if "kit" not in f]
            for t in tiers:
                for key in ("wall", "cap"):
                    self.assertIn(t[key], inks, f"interiors.{name}: tinta «{t[key]}» sin color")
            for s in I["staff"]:
                if "carry" in s.get("look", {}):
                    self.assertIn(s["look"]["carry"], inks, f"interiors.{name}: «{s['look']['carry']}» sin color")
            for f in I["furniture"]:
                if "kit" in f:
                    self.assertIn(f["kit"], I["kits"], f"interiors.{name}: no hay juego «{f['kit']}»")

    def test_everything_stands_inside_its_walls(self):
        """Mobiliario y gente adentro de las paredes del piso en que están, con aire contra la pared."""
        for name, I in self.interiors.items():
            body, floor = self.props["bodies"][name], I["floorM"]
            walls = [t["poly"] for t in body["tiers"]
                     if "poly" in t and "z" in t and t["z"][0] <= floor + 1e-6 < t["z"][1]]
            self.assertTrue(walls, f"interiors.{name}: ningún bloque de {name} tiene piso a {floor} m")

            def clearance(x, y):
                return max([_edge(w, x, y) for w in walls if _inside(w, x, y)] or [-1])
            for f in I["furniture"]:
                tiers = I["kits"][f["kit"]] if "kit" in f else [f]
                for t in tiers:
                    for x, y in _corners(t, f.get("atM", (0, 0)), f.get("faceDeg", 0)):
                        self.assertGreater(clearance(x, y), 0.2, f"interiors.{name}: un mueble sale de la pared en ({x:.2f}, {y:.2f})")
            for s in I["staff"]:
                for x, y in s.get("pathM") or [s["atM"]]:
                    self.assertGreater(clearance(x, y), 0.8, f"interiors.{name}: alguien está pegado o fuera de la pared en ({x}, {y})")

    def test_the_veil_is_translucent_not_transparent(self):
        V = self.materials["tunnelVeil"]
        self.assertTrue(0.2 <= V["alpha"] < 1, "el velo deja al edificio entre traslúcido y macizo, nunca transparente")
        self.assertGreater(V["rampM"], 0)
        self.assertGreater(V["fadeS"], 0.2, "el cambio tiene que ser suave, no de un cuadro al otro")
        self.assertGreater(self.materials["centro"]["overUnderFadeS"], 0)
