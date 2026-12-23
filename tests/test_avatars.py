"""LOS AVATARES — el dibujo es el de Tsuru y el azar no inventa piezas.

La gente del puerto y tu personaje son los avatares de Tsuru Account, portados a
`src/avatar/tsuru/` (ver `src/avatar/ORIGEN.md`). Lo que el juego le suma vive en
`src/assets/avatars.json`. Lo que se prueba aquí es lo que se rompe en silencio:

* **un catálogo editado a mano.** Deja de ser el de Tsuru y un perfil armado aquí
  se vería distinto allá. Su SHA-256 está fijado en el registro y en ORIGEN.md.
* **un peso para algo que no existe.** Una pieza que el catálogo no tiene nunca
  sale, y no hay error: el azar simplemente la salta. Lo mismo un color que no
  está en su paleta, o un accesorio puesto en el grupo equivocado.
* **un lector que se salta la puerta.** El port se vuelve a sacar entero cuando
  Tsuru cambia; si alguien importa de `tsuru/` directo, ese día se rompe.
* **`Math.random` en el azar.** La misma persona tiene que verse igual cada vez.

La paridad píxel a píxel contra las fuentes de Tsuru es `pnpm smoke:avatar`, que
necesita Node y las fuentes al lado; esto es lo que se puede afirmar sin ellas.
"""
import hashlib
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REGISTRY = ROOT / "src" / "assets" / "avatars.json"
PORT = ROOT / "src" / "avatar" / "tsuru"
CATALOG = PORT / "catalog.json"
ORIGIN = ROOT / "src" / "avatar" / "ORIGEN.md"
RANDOM = ROOT / "src" / "avatar" / "random.js"
PROFILE = ROOT / "src" / "game" / "profile.js"
PROGRESSION = ROOT / "src" / "content" / "progression.json"


def notes_out(table):
    return {k: v for k, v in table.items() if not k.startswith("_")}


class TheDrawingIsTsurus(unittest.TestCase):
    def setUp(self):
        self.reg = json.loads(REGISTRY.read_text(encoding="utf-8"))

    def test_it_is_versioned(self):
        self.assertEqual(self.reg["version"], 1)

    def test_the_catalog_is_byte_for_byte_the_one_pinned(self):
        digest = hashlib.sha256(CATALOG.read_bytes()).hexdigest()
        self.assertEqual(digest, self.reg["source"]["catalogSha256"],
                         "src/avatar/tsuru/catalog.json ya no es el de Tsuru que fija avatars.json: "
                         "si Tsuru cambió, se porta de nuevo entero (ORIGEN.md) y se actualizan los dos")
        self.assertIn(digest, ORIGIN.read_text(encoding="utf-8"), "ORIGEN.md no menciona el SHA-256 del catálogo")
        self.assertIn(self.reg["source"]["commit"], ORIGIN.read_text(encoding="utf-8"))

    def test_every_ported_file_says_where_it_came_from(self):
        for name in ("compose.js", "schema.js", "raster.js"):
            head = (PORT / name).read_text(encoding="utf-8").splitlines()[:3]
            self.assertTrue(any(self.reg["source"]["commit"] in line for line in head),
                            f"{name} no dice de qué commit de Tsuru sale")

    def test_what_the_game_added_is_marked(self):
        """Todo cambio al original va marcado, o el próximo port lo pierde sin saberlo."""
        text = (PORT / "compose.js").read_text(encoding="utf-8")
        for needle in ("CHURCHILL: el canal de partes", "outline: false", "sprite.parts"):
            self.assertIn(needle, text)

    def test_the_catalog_import_works_under_node(self):
        """Node exige el atributo de importación; sin él las herramientas no cargan el port."""
        self.assertIn('from "./catalog.json" with { type: "json" }', (PORT / "schema.js").read_text(encoding="utf-8"))

    def test_nobody_reads_the_port_directly(self):
        offenders = []
        for path in (ROOT / "src").rglob("*.js*"):
            if PORT in path.parents or path.parent == ROOT / "src" / "avatar":
                continue
            if re.search(r"""from\s+["'][^"']*avatar/tsuru/""", path.read_text(encoding="utf-8", errors="ignore")):
                offenders.append(str(path.relative_to(ROOT)))
        self.assertEqual(offenders, [], "esto importa de src/avatar/tsuru/ en vez de src/avatar/index.js")

    def test_the_parity_smoke_is_wired(self):
        scripts = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["scripts"]
        self.assertEqual(scripts.get("smoke:avatar"), "node tools/smoke-avatar.mjs")


class TheDiceOnlyRollWhatExists(unittest.TestCase):
    def setUp(self):
        self.reg = json.loads(REGISTRY.read_text(encoding="utf-8"))
        self.cat = json.loads(CATALOG.read_text(encoding="utf-8"))
        self.R = self.reg["random"]
        self.ids = {slot: {e["id"] for e in rows} for slot, rows in self.cat["slots"].items()}

    def assert_weights(self, table, where):
        rows = notes_out(table)
        self.assertTrue(rows, f"{where} está vacía")
        for key, w in rows.items():
            self.assertIsInstance(w, (int, float), f"{where}.{key}")
            self.assertGreaterEqual(w, 0, f"{where}.{key} es negativo")
        self.assertGreater(sum(rows.values()), 0, f"{where} no tiene ningún peso")
        return set(rows)

    def test_palettes_are_the_catalogs(self):
        for key, palette in (("skin", "skin_tones"), ("hairColor", "hair_colors"), ("clothes", "swatches")):
            got = self.assert_weights(self.R[key], f"random.{key}")
            self.assertLessEqual(got, set(self.cat[palette]), f"random.{key} tiene colores fuera de {palette}")
        got = self.assert_weights(self.R["wheelchair"]["color"], "random.wheelchair.color")
        self.assertLessEqual(got, set(self.cat["wheelchair_colors"]))

    def test_pieces_are_the_catalogs(self):
        for key, slot in (("hairStyle", "hair"), ("facialHair", "facial_hair"), ("dress", "dress"),
                          ("top", "top"), ("bottom", "bottom"), ("shoes", "shoes")):
            got = self.assert_weights(self.R[key], f"random.{key}")
            self.assertLessEqual(got, self.ids[slot], f"random.{key} tiene piezas que {slot} no tiene")
        self.assertLessEqual(self.assert_weights(self.R["bag"], "random.bag"), self.ids["bag"] | {"none"})
        self.assertLessEqual(self.assert_weights(self.R["wheelchair"]["model"], "random.wheelchair.model"),
                             self.ids["wheelchair"])

    def test_one_table_per_accessory_group(self):
        groups = {}
        for entry in self.cat["slots"]["accessory"]:
            groups.setdefault(entry["group"], set()).add(entry["id"])
        tables = notes_out(self.R["accessories"])
        self.assertEqual(set(tables), set(groups), "una tabla por cada grupo de accesorios del catálogo, ni más ni menos")
        for group, table in tables.items():
            got = self.assert_weights(table, f"random.accessories.{group}")
            self.assertLessEqual(got, groups[group] | {"none"}, f"random.accessories.{group} mezcla grupos")
        self.assertLessEqual(len(tables), self.cat["limits"]["accessories"],
                             "más grupos que el tope de accesorios: el azar tendría que descartar")

    def test_proportions_stay_in_range(self):
        for key in ("height", "weight"):
            lo, hi = self.cat["proportions"][key]["min"], self.cat["proportions"][key]["max"]
            got = self.assert_weights(self.R[key], f"random.{key}")
            self.assertLessEqual({int(k) for k in got}, set(range(lo, hi + 1)))

    def test_chances_are_chances(self):
        for name, value in (("dressChance", self.R["dressChance"]), ("wheelchair.chance", self.R["wheelchair"]["chance"])):
            self.assertTrue(0 <= value <= 1, f"random.{name} = {value}")

    def test_the_dice_are_seeded(self):
        code = RANDOM.read_text(encoding="utf-8")
        self.assertNotIn("Math.random", re.sub(r"//.*", "", code), "el azar de los avatares usa Math.random")


class TheWardrobes(unittest.TestCase):
    """Un guardarropa pisa los pesos del azar: lo que nombre tiene que existir en el catálogo, igual que en
    `random`, o esa pieza nunca sale. Y cada tipo de NPC nombra uno que exista."""

    def setUp(self):
        self.reg = json.loads(REGISTRY.read_text(encoding="utf-8"))
        self.cat = json.loads(CATALOG.read_text(encoding="utf-8"))
        self.ids = {slot: {e["id"] for e in rows} for slot, rows in self.cat["slots"].items()}
        self.wardrobes = notes_out(self.reg["wardrobes"])

    def test_there_is_a_port_wardrobe(self):
        self.assertIn("puerto", self.wardrobes, "el guardarropa por omisión de la gente del puerto")

    def test_every_override_is_the_catalogs(self):
        slots = {"hairStyle": "hair", "facialHair": "facial_hair", "dress": "dress", "top": "top", "bottom": "bottom", "shoes": "shoes"}
        palettes = {"skin": "skin_tones", "hairColor": "hair_colors", "clothes": "swatches"}
        groups = {}
        for e in self.cat["slots"]["accessory"]:
            groups.setdefault(e["group"], {"none"}).add(e["id"])
        for name, W in self.wardrobes.items():
            self.assertGreaterEqual(W["pool"], 4, f"wardrobes.{name}.pool")
            for key, table in notes_out(W).items():
                where = f"wardrobes.{name}.{key}"
                if key in slots:
                    self.assertLessEqual(set(notes_out(table)), self.ids[slots[key]], where)
                elif key in palettes:
                    self.assertLessEqual(set(notes_out(table)), set(self.cat[palettes[key]]), where)
                elif key == "bag":
                    self.assertLessEqual(set(notes_out(table)), self.ids["bag"] | {"none"}, where)
                elif key == "accessories":
                    for group, t in notes_out(table).items():
                        self.assertIn(group, groups, f"{where}.{group}")
                        self.assertLessEqual(set(notes_out(t)), groups[group], f"{where}.{group}")
                elif key == "wheelchair":
                    self.assertTrue(0 <= table.get("chance", 0) <= 1, where)
                elif key == "dressChance":
                    self.assertTrue(0 <= table <= 1, where)
                elif key != "pool":
                    self.fail(f"{where}: no es una tabla del azar")

    def test_every_npc_type_names_a_wardrobe_that_exists(self):
        npc = json.loads((ROOT / "src" / "game" / "npcTypes.json").read_text(encoding="utf-8"))
        for t in npc["types"]:
            if "wardrobe" in t:
                self.assertIn(t["wardrobe"], self.wardrobes, f"npcTypes {t['id']}: wardrobe {t['wardrobe']}")

    def test_the_fair_people_name_a_wardrobe_that_exists(self):
        """El DJ y quien maneja cada carrito chocón son gente de Tsuru: su `person` nombra un guardarropa o un artista."""
        performers = json.loads((ROOT / "src" / "assets" / "avatars.json").read_text(encoding="utf-8"))["performers"]
        fair = json.loads((ROOT / "src" / "render" / "c2d" / "feriaAssets.json").read_text(encoding="utf-8"))
        found = []

        def walk(node, where):
            if isinstance(node, dict):
                if isinstance(node.get("person"), dict):
                    found.append(where)
                    if "performer" in node["person"]:
                        self.assertIn(node["person"]["performer"], performers, f"{where}.person")
                    else:
                        self.assertIn(node["person"].get("wardrobe"), self.wardrobes, f"{where}.person")
                for k, v in node.items():
                    walk(v, f"{where}.{k}")
        walk(fair, "feriaAssets")
        self.assertGreaterEqual(len(found), 2, "el DJ y los carritos chocones tienen su gente")

    def test_the_chair_caps_stay_under_walking(self):
        F = json.loads((ROOT / "src" / "content" / "simulation.json").read_text(encoding="utf-8"))["onFoot"]
        C = F["chair"]
        self.assertLessEqual(C["runMS"], F["runMS"])
        self.assertLess(C["walkMinMS"], C["keyWalkMS"])
        self.assertLess(C["keyWalkMS"], C["jogMS"])
        self.assertLess(C["jogMS"], C["runMS"])
        self.assertLess(C["stepM"], 0.1, "en silla un escalón de verdad no se sube")


class TheWheelchairIsOne(unittest.TestCase):
    """LA SILLA DE RUEDAS ES UNA SOLA PARA LAS DOS CAPAS (`src/avatar/wheelchair.js`). Lo que se rompe en silencio:
    un modelo de Tsuru sin su receta (caería a la clásica sin avisar), una tinta mal escrita, una rueda que deja de
    ser hueca, y una capa que vuelve a dibujar la silla por su cuenta."""

    def setUp(self):
        self.C = json.loads(REGISTRY.read_text(encoding="utf-8"))["chair3d"]
        self.cat = json.loads(CATALOG.read_text(encoding="utf-8"))

    def test_every_tsuru_model_has_its_recipe(self):
        tsuru = {w["id"] for w in self.cat["slots"]["wheelchair"]}
        mine = set(notes_out(self.C["models"]))
        self.assertEqual(tsuru, mine, "una receta por modelo de Tsuru, ni más ni menos")
        keys = {"color", "kneeDeg", "liftCells", "wheelK", "axleCells", "camberDeg", "backCells", "handleCells", "footrest", "antiTip"}
        for mid, M in notes_out(self.C["models"]).items():
            self.assertEqual(set(M), keys, mid)
            self.assertIn(M["footrest"], ("plates", "bar"), mid)
            self.assertTrue(60 <= M["kneeDeg"] <= 110, f"{mid}: la rodilla de alguien sentado")
            self.assertGreater(M["liftCells"], 0, f"{mid}: los pies sobre el apoyapiés, no en el piso")
            self.assertTrue(0 <= M["camberDeg"] <= 15, mid)

    def test_the_inks_are_colours(self):
        hexes = [self.C["tyre"], *(v for k, v in self.C["inks"].items() if isinstance(v, str) and not k.startswith("_"))]
        hexes += [M["color"] for M in notes_out(self.C["models"]).values()]
        for h in hexes:
            self.assertRegex(h, r"^#[0-9a-f]{6}$")

    def test_the_wheel_is_hollow(self):
        W = self.C["wheel"]
        self.assertTrue(0 < W["rimK"] < W["tyreK"] < 1, "el aro adentro de la llanta, y adentro del aro nada")
        self.assertGreaterEqual(W["spokes"], 4)
        self.assertLess(W["spokeCells"], W["hubCells"])

    def test_both_layers_draw_the_same_chair(self):
        three = (ROOT / "src" / "render" / "three" / "avatars.js").read_text(encoding="utf-8")
        bake = (ROOT / "src" / "render" / "c2d" / "avatar2d.js").read_text(encoding="utf-8")
        self.assertIn("chairMeshes", three)
        self.assertIn("chairPieces", bake)
        for name, src in (("three/avatars.js", three), ("c2d/avatar2d.js", bake)):
            self.assertNotIn("CylinderGeometry", src, f"{name}: la silla sale de avatar/wheelchair.js")


class TheCarvedHeadAndFeet(unittest.TestCase):
    """Lo que el tallado en 3D le suma al dibujo de Tsuru: la cabeza sobre el cuello, el pelo que envuelve la cara, las
    orejas, los zapatos con forma y el paso que no se agacha. Son perillas: lo que se rompe en silencio es un número
    fuera de rango (una cabeza que se va del cuerpo, un zapato que se queda sin suela, una cadera que vuelve a bajar)."""

    def setUp(self):
        self.reg = json.loads(REGISTRY.read_text(encoding="utf-8"))
        self.V = self.reg["voxel"]

    def test_the_head_sits_over_the_neck(self):
        d = self.V["headBackCells"]
        self.assertIsInstance(d, int, "la vista de costado se corre por celdas enteras")
        self.assertTrue(0 <= d <= 5, "corrida de más, la cabeza se va detrás del cuerpo")

    def test_the_hair_and_ears(self):
        self.assertTrue(1 <= self.V["hairWrap"]["faceCells"] <= 8, "la cara tiene que quedar a la vista de costado")
        self.assertGreaterEqual(self.V["ears"]["depthCells"], 1)

    def test_the_shoes_have_a_shape(self):
        K = self.V["shoes"]
        self.assertIsInstance(K["scale"], int)
        self.assertGreaterEqual(K["scale"], 2, "al doble de resolución como mínimo, o no hay media celda que escalonar")
        shoes = {s["id"] for s in json.loads(CATALOG.read_text(encoding="utf-8"))["slots"]["shoes"]}
        self.assertLessEqual(set(K["closed"]), shoes, "un zapato cerrado que Tsuru no tiene nunca lleva cuello")
        for k in ("heelCells", "heelTopCells", "toeDropCells", "bevelCells", "collarCells"):
            self.assertTrue(0 < K[k] <= 2, k)
        self.assertLess(K["toeDropCells"], 2, "la puntera baja, no desaparece")

    def test_the_walk_does_not_crouch(self):
        G = self.reg["gait"]
        self.assertTrue(0 < G["hipDropK"] <= 0.08, "la cadera baja apenas: más, y la persona camina agachada")
        self.assertEqual(G["walk"]["leanDeg"], 0, "caminando el torso va derecho")
        for gait in ("jog", "run"):
            self.assertLessEqual(G[gait]["leanDeg"], 8, f"{gait}: más inclinado se ve jorobado")
        self.assertGreater(G["toeCells"], G["heelCells"], "del tobillo a la punta hay más pie que al talón")


class TheTwoLayers(unittest.TestCase):
    """La misma persona en 2D (su modelo horneado desde arriba en ángulo) y en 3D (sus vóxeles): las perillas de
    las dos capas, y que la estatura se note."""

    def setUp(self):
        self.reg = json.loads(REGISTRY.read_text(encoding="utf-8"))

    def test_the_2d_bake_is_sane(self):
        S = self.reg["sprite2d"]
        self.assertTrue(15 <= S["elevDeg"] <= 75, "desde arriba en ángulo: ni de lado ni a plomo")
        self.assertIn(S["dirs"], (4, 8, 16))
        self.assertGreaterEqual(S["walkFrames"], 2)
        self.assertGreater(S["cellPx"], 0)
        self.assertGreater(S["bakeMs"], 0)
        for k in ("cache", "bakeCache", "perFrame"):
            self.assertIsInstance(S[k], int, k)
            self.assertGreater(S[k], 0, k)
        L = S["light"]
        self.assertEqual(len(L["dir"]), 3)
        self.assertGreater(L["dir"][1], 0, "la luz viene de arriba")
        self.assertRegex(L["ink"], r"^#[0-9a-f]{6}$")
        self.assertTrue(0 < S["minK"] <= 1)

    def test_the_helmet_and_the_stature(self):
        H = self.reg["helmet3d"]
        self.assertGreater(H["radiusCells"], 0)
        self.assertGreater(H["liftCells"], 0)
        k = self.reg["stature"]["stepK"]
        self.assertTrue(0 <= k < 0.25, "con 2 pasos para abajo nadie llega a la mitad de su tamaño")
        heights = notes_out(self.reg["random"]["height"])
        self.assertEqual({int(h) for h in heights}, {-2, -1, 0, 1, 2})

    def test_swimmers_and_sunbathers(self):
        self.assertTrue(0 <= self.reg["swim"]["lieLiftK"] < 0.3, "quien toma el sol se levanta del suelo el grosor de su espalda")

    def test_walking_people_are_taller_than_real(self):
        sc = self.reg["gait"]["scale"]
        self.assertGreater(sc["walkTopM"], sc["humanM"], "con la cabeza de Tsuru, a escala real parecen enanos")


class TheNativity(unittest.TestCase):
    """Las figuras del pesebre son personas de Tsuru con su traje: el reparto nombra a las mismas figuras humanas
    que las tintas del pesebre, con peinados y barbas que Tsuru tiene, y las medidas de los trajes tienen sentido."""

    def setUp(self):
        self.reg = json.loads(REGISTRY.read_text(encoding="utf-8"))
        self.cat = json.loads(CATALOG.read_text(encoding="utf-8"))
        mats = json.loads((ROOT / "src" / "assets" / "materials.json").read_text(encoding="utf-8"))
        self.people = notes_out(mats["seasons"]["nativity"]["people"])

    def test_the_cast_is_the_nativity_people(self):
        cast = notes_out(self.reg["nativity"]["cast"])
        self.assertEqual(set(cast), set(self.people), "cada figura humana del pesebre tiene su persona, y nada más")

    def test_the_cast_wears_what_tsuru_has(self):
        hair = {e["id"] for e in self.cat["slots"]["hair"]}
        facial = {e["id"] for e in self.cat["slots"]["facial_hair"]}
        for role, c in notes_out(self.reg["nativity"]["cast"]).items():
            self.assertIn(c["hair"], hair, role)
            self.assertIn(c.get("facial", "none"), facial, role)
            self.assertIn(c.get("height", 0), (-2, -1, 0, 1, 2), role)
        veiled = [r for r, look in self.people.items() if look.get("veil")]
        for role in veiled:
            self.assertNotIn(self.reg["nativity"]["cast"][role]["hair"], ("long", "braids", "afro", "wavy"),
                             f"{role}: el velo cubre el pelo entero, uno largo o voluminoso le saldría por debajo")

    def test_the_robes_fit_the_body(self):
        K = self.reg["costumes"]
        robe = K["robe"]
        self.assertTrue(0 < robe["fit"] <= robe["hemFit"] <= 1, "la túnica conserva el vestido tallado con más holgura hacia el ruedo")
        self.assertTrue(0 < robe["chestDepth"] <= robe["fit"], "hay espacio delante del torso para los antebrazos")
        self.assertGreater(robe["elbowOut"], 0.55, "los codos se separan más que en la pose normal")
        self.assertGreater(K["veil"]["radiusCells"], K["headCells"] / 2 + 1.5, "el velo pasa por fuera de la cabeza y el pelo")
        self.assertTrue(0.5 < self.reg["nativity"]["crownK"] < 1)


class TheVoxelsAndTheStep(unittest.TestCase):
    """El tallado (`voxel.js`) y el paso (`gait.js`) leen el registro: un nombre mal escrito ahí no falla, se
    ignora — una parte que no pinta encima de nadie, un bolso que se talla de lado, un hueso que no existe."""

    def setUp(self):
        self.reg = json.loads(REGISTRY.read_text(encoding="utf-8"))
        self.cat = json.loads(CATALOG.read_text(encoding="utf-8"))
        code = (ROOT / "src" / "avatar" / "voxel.js").read_text(encoding="utf-8")
        self.bones = re.findall(r'"(\w+)"', code.split("export const BONES = [", 1)[1].split("];", 1)[0])
        self.groups = set(re.findall(r'\{ id: "([\w.]+)", parts:', code))
        accessories = {f"acc.{e['id']}" for e in self.cat["slots"]["accessory"]}
        self.parts = {"head", "face", "neck", "torso", "hips", "skirt", "hair", "bag"} | accessories

    def test_sixteen_bones(self):
        self.assertEqual(len(self.bones), 16, self.bones)

    def test_the_plan_masks_make_sense(self):
        for name, plan in notes_out(self.reg["voxel"]["plan"]).items():
            self.assertGreaterEqual(plan["exp"], 2, f"voxel.plan.{name}: menos de 2 ya no es una elipse")
            self.assertGreaterEqual(plan["slack"], 1, f"voxel.plan.{name}")
            self.assertGreaterEqual(plan["minHalf"], 1, f"voxel.plan.{name}")

    def test_paint_over_names_real_groups_and_parts(self):
        for group, parts in notes_out(self.reg["voxel"]["paintOver"]).items():
            self.assertIn(group, self.groups, f"voxel.paintOver.{group} no es un grupo que se talle")
            for part in parts:
                self.assertIn(part, self.parts, f"voxel.paintOver.{group}: «{part}» no es una parte que se dibuje")

    def test_the_bags_are_the_catalogs_and_hang_from_a_bone(self):
        bags = {e["id"] for e in self.cat["slots"]["bag"]}
        for bag, spec in notes_out(self.reg["voxel"]["bags"]).items():
            self.assertIn(bag, bags - {"backpack"}, f"voxel.bags.{bag}: la mochila se talla de sus vistas")
            self.assertIn(spec["depth"], {"front", "center", "arm"})
            self.assertGreaterEqual(spec["cells"], 1)
            if "bone" in spec:
                self.assertIn(spec["bone"], self.bones)

    def test_the_round_head_only_touches_the_head(self):
        """Lo que se talla fino tiene que ir en el hueso de la cabeza: la malla fina se arma aparte y se cuelga
        entera de ese hueso, así que un brazo puesto ahí quedaría pegado a la cabeza."""
        code = (ROOT / "src" / "avatar" / "voxel.js").read_text(encoding="utf-8")
        head_groups = set(re.findall(r'\{ id: "([\w.]+)", parts: \[[^\]]*\], bone: "head"', code))
        R = self.reg["voxel"]["round"]
        self.assertIn(R["scale"], (2, 3), "más fina que 3 la cabeza pasa el presupuesto de triángulos")
        self.assertLessEqual(set(R["fine"]), head_groups, f"voxel.round.fine sólo puede nombrar {sorted(head_groups)}")
        shapes = notes_out(R["shape"])
        self.assertLessEqual(set(shapes), set(R["fine"]))
        for name, sh in shapes.items():
            self.assertGreaterEqual(sh["exp"], 2, f"voxel.round.shape.{name}")
            self.assertGreaterEqual(sh["slack"], 1, f"voxel.round.shape.{name}")
        self.assertLessEqual(set(R["smooth"]["groups"]), set(shapes), "sólo se suaviza lo que tiene forma")
        self.assertTrue(0 <= R["smooth"]["k"] <= 1)

    def test_the_three_steps_follow_each_other(self):
        g = self.reg["gait"]
        steps = [g["walk"], g["jog"], g["run"]]
        speeds = [s["upToMS"] for s in steps]
        self.assertEqual(speeds, sorted(speeds), "caminar, trotar y correr van de menos a más rápido")
        self.assertGreater(speeds[0], g["standMS"])
        for a, b in zip(steps, steps[1:]):
            self.assertEqual(a["stride"][1], b["stride"][0], "el largo del paso tiene que empalmar entre tramos")
        for s in steps:
            self.assertTrue(0 < s["duty"] < 1)
            self.assertLessEqual(s["stride"][0], s["stride"][1])
        self.assertGreater(g["sweepMaxK"], 0)

    def test_the_stature_is_written_once(self):
        """La estatura exagerada es `actors.json → person3d.topM`, y nada más: dos copias se despegan."""
        scale = self.reg["gait"]["scale"]
        self.assertNotIn("topM", scale)
        self.assertLess(scale["walkTopM"], json.loads((ROOT / "src" / "assets" / "actors.json").read_text(encoding="utf-8"))["person3d"]["topM"])
        self.assertTrue(0 < scale["hipK"] < 0.5)


class ThePlayer(unittest.TestCase):
    def setUp(self):
        self.reg = json.loads(REGISTRY.read_text(encoding="utf-8"))

    def test_the_name_limits_make_sense(self):
        p = self.reg["player"]
        self.assertGreaterEqual(p["nameMin"], 1)
        self.assertGreaterEqual(p["nameMax"], p["nameMin"])
        self.assertLessEqual(p["nameMax"], 32, "un nombre más largo no cabe en la portada ni en el HUD")

    def test_the_welcome_has_a_version_and_the_profile_reads_it(self):
        version = json.loads(PROGRESSION.read_text(encoding="utf-8"))["onboarding"]["version"]
        self.assertIsInstance(version, int)
        self.assertGreaterEqual(version, 2, "la 2 es la que estrenó el nombre y el avatar")
        code = PROFILE.read_text(encoding="utf-8")
        self.assertIn("PROGRESSION.onboarding.version", code)
        self.assertIn('"churchill_player_v1"', code)


if __name__ == "__main__":
    unittest.main()
