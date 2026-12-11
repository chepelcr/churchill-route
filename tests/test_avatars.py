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
