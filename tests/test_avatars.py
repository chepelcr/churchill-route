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
# el paquete compartido con Tsuru Account: el dibujo, el cuerpo en 3D y el paso (`src/avatar/ORIGEN.md`)
PACKAGE = ROOT / "node_modules" / "@chepelcr" / "tsuru-design-system" / "dist"
CATALOG = PACKAGE / "avatar-catalog.json"
TUNING = PACKAGE / "avatar3d-tuning.json"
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

    def test_the_catalog_is_the_one_pinned(self):
        """Un paquete nuevo con otro catálogo cambia qué se puede guardar en la cuenta: tiene que ser una decisión."""
        digest = hashlib.sha256(CATALOG.read_bytes()).hexdigest()
        self.assertEqual(digest, self.reg["source"]["catalogSha256"],
                         "el catálogo del paquete ya no es el que fija avatars.json → source")
        self.assertIn(digest, ORIGIN.read_text(encoding="utf-8"), "ORIGEN.md no menciona el SHA-256 del catálogo")

    def test_the_package_travels_with_the_repo(self):
        """Sin publicar y sin token: el juego se arma con el paquete que lleva adentro, en la versión que dice."""
        spec = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["dependencies"]["@chepelcr/tsuru-design-system"]
        version = self.reg["source"]["version"]
        self.assertEqual(spec, f"file:vendor/tsuru-design-system-{version}.tgz")
        self.assertTrue((ROOT / spec.removeprefix("file:")).exists())
        self.assertEqual(json.loads((PACKAGE.parent / "package.json").read_text(encoding="utf-8"))["version"], version)

    def test_everybody_comes_in_through_the_door(self):
        """Quien importe el paquete directo dibuja antes de que `art.js` registre la ropa del juego."""
        allowed = {"src/avatar", "src/render/three/avatars.js", "src/render/three/turntable.js", "src/domain/villaLights.js"}
        offenders = []
        for path in (ROOT / "src").rglob("*.js*"):
            rel = path.relative_to(ROOT).as_posix()
            if rel in allowed or path.parent.relative_to(ROOT).as_posix() in allowed:
                continue
            if re.search(r"""["']@chepelcr/tsuru-design-system""", path.read_text(encoding="utf-8", errors="ignore")):
                offenders.append(rel)
        self.assertEqual(offenders, [], "esto importa el paquete directo en vez de src/avatar/index.js")

    def test_the_engine_has_no_second_copy(self):
        """El tallado, el paso y sus medidas son del paquete: una copia aquí haría dos personas distintas."""
        self.assertEqual(set(self.reg) & set(json.loads(TUNING.read_text(encoding="utf-8"))), set())
        for name in ("voxel.js", "skeleton.js", "wheelchair.js", "costumes.js", "tsuru"):
            self.assertFalse((ROOT / "src" / "avatar" / name).exists(), name)
        self.assertFalse((ROOT / "src" / "game" / "gait.js").exists())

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

    def test_moods_are_fractions_of_a_known_wardrobe(self):
        for name, mood in notes_out(self.reg["moods"]).items():
            self.assertIn(name, {"todos", *self.wardrobes})
            self.assertLessEqual(set(mood), {"happy", "joy"})
            self.assertLessEqual(sum(mood.values()), 1)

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
                elif key == "tint":      # un uniforme: el color de una ranura o de una pieza, en vez de la paleta de todos
                    for slot, inks in notes_out(table).items():
                        self.assertIn(slot, set(slots) | {e["id"] for e in self.cat["slots"]["accessory"]}, where)
                        self.assertTrue(inks and all(re.fullmatch(r"#[0-9a-f]{6}", c) for c in inks), f"{where}.{slot}")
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

    def test_every_stature_is_drawn(self):
        heights = notes_out(self.reg["random"]["height"])
        self.assertEqual({int(h) for h in heights}, {-2, -1, 0, 1, 2})

    def test_the_stature_is_written_once(self):
        """La estatura exagerada es `actors.json → person3d.topM`, y nada más: dos copias se despegan."""
        scale = json.loads(TUNING.read_text(encoding="utf-8"))["gait"]["scale"]
        self.assertNotIn("topM", scale)
        actors = json.loads((ROOT / "src" / "assets" / "actors.json").read_text(encoding="utf-8"))
        self.assertLess(scale["walkTopM"], actors["person3d"]["topM"])

    def test_both_layers_draw_the_same_chair(self):
        bake = (ROOT / "src" / "render" / "c2d" / "avatar2d.js").read_text(encoding="utf-8")
        self.assertIn("chairPieces", bake)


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

    def test_the_crown_height_makes_sense(self):
        self.assertTrue(0.5 < self.reg["nativity"]["crownK"] < 1)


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
