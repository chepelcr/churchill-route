"""EL FÚTBOL — `src/content/football.json`, la simulación y sus dos lectores (la cancha y los penales)."""
import glob
import json
import os
import re
import shutil
import subprocess
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
        return f.read()


class FootballTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.doc = json.loads(read("src/content/football.json"))

    def test_the_kits_are_complete(self):
        """Las tres vistas del torso, y cada celda con una tinta que el diseño declara."""
        for kid, kit in self.doc["kits"].items():
            for view in ("front", "back"):
                self.assertTrue(kit[view], f"{kid}: sin {view}")
            for view in ("front", "back", "left", "right"):
                for row in kit.get(view, []):
                    self.assertLessEqual(set(row), set(kit["inks"]), f"{kid}.{view}")
            for ink in kit["inks"].values():
                self.assertRegex(ink, r"^#[0-9a-fA-F]{6}$", kid)

    def test_puntarenas_is_home_and_every_team_has_a_kit(self):
        teams = self.doc["teams"]
        self.assertEqual(self.doc["home"], "puntarenas")
        self.assertIn("puntarenas", [t["id"] for t in teams])
        self.assertGreaterEqual(len(teams), 8)
        for key in ("id", "abbr", "name"):
            self.assertEqual(len({t[key] for t in teams}), len(teams), key)
        for kit in [t["kit"] for t in teams] + self.doc["keepers"] + [self.doc["referee"]]:
            self.assertIn(kit, self.doc["kits"])

    def test_the_shop_never_names_a_club(self):
        """Lo que se vende es una camiseta de colores: ni el nombre ni el escudo de un equipo."""
        clubs = [t["name"].lower() for t in self.doc["teams"]]
        for lang in ("es", "en"):
            copy = json.loads(read(f"src/i18n/{lang}.json"))
            for kit in self.doc["shop"]["designs"]:
                name = copy[f"sport.kit.{kit}"]
                self.assertLessEqual(len(name), 13, name)
                self.assertNotIn(name.lower(), clubs)

    def test_the_story_level_is_in_the_world_and_has_a_penalty_field(self):
        with open(os.path.join(ROOT, "src", "world2d", "manifest.json"), encoding="utf-8") as fh:
            world = json.load(fh)
        ids = {lm["id"]: lm for lm in world["landmarks"]}
        stages = [s for s in world["stages"] if s.get("kind") == "penalties"]
        self.assertTrue(stages)
        for s in stages:
            self.assertIn(s["venue"], self.doc["penalties"]["fields"])
            self.assertTrue(ids[s["start"]].get("spawn"), "se arranca en una calle")
            self.assertTrue(s["openAlways"], "cerraría niveles a quien ya los tenía abiertos")

    def test_the_shipped_stages_are_the_authored_ones(self):
        # si no: python3 tools/emit_stages.py --emit
        from churchill.world.pipeline.finish import ordered_stages
        with open(os.path.join(ROOT, "src", "world2d", "manifest.json"), encoding="utf-8") as fh:
            self.assertEqual(json.load(fh)["stages"], ordered_stages())

    def test_the_penalty_fields_exist(self):
        world = json.loads(read("src/world2d/manifest.json"))
        ids = {p["id"] for p in world["parcels"]} | {lm["id"] for lm in world["landmarks"]}
        self.assertEqual(self.doc["penalties"]["fields"], ["estadio"])
        self.assertLessEqual(set(self.doc["penalties"]["fields"]), ids)

    def test_every_sound_of_a_match_is_a_recipe(self):
        recipes = json.loads(read("src/assets/audio.json"))["recipes"]
        used = re.findall(r'playAt\("(\w+)"', read("src/game/matches.js"))
        self.assertGreaterEqual(len(used), 4)
        self.assertLessEqual(set(used), set(recipes))

    @unittest.skipUnless(shutil.which("node"), "sin node")
    def test_the_simulation(self):
        """Tiempos, extras, penales, goles creíbles: `tools/test-football.mjs`."""
        run = subprocess.run(["node", "--test", "tools/test-football.mjs"], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stdout[-3000:] + run.stderr[-1000:])



class StadiumLampsTest(unittest.TestCase):
    """En la cuadra de un estadio con torres de luz no hay alumbrado público."""

    def test_the_rule_drops_the_block_and_keeps_the_street(self):
        from churchill.world.service.streetlights import off_stadium_blocks
        block = [[0, 0, 300, 0, 300, 200, 0, 200]]
        lamps = [{"x": 150, "y": 100}, {"x": 303, "y": 100}, {"x": 340, "y": 100}]
        self.assertEqual(off_stadium_blocks(lamps, block), [lamps[2]])

    def test_the_shipped_world_obeys_it(self):
        from churchill.world.service.streetlights import lit_by_towers, off_stadium_blocks
        world = json.loads(read("src/world2d/manifest.json"))
        outlines = lit_by_towers(world["stadiums"], world["landmarks"])
        self.assertTrue(outlines)
        for path in sorted(glob.glob(os.path.join(ROOT, "src/world2d/tiles/*.json"))):
            lamps = json.loads(read(path)).get("lamps") or []
            self.assertEqual(off_stadium_blocks(lamps, outlines), lamps, path)


class StandsAndPenaltiesTest(unittest.TestCase):
    def setUp(self):
        self.doc = json.loads(read("src/content/football.json"))

    def test_the_stands_wear_a_real_wardrobe(self):
        avatars = json.loads(read("src/assets/avatars.json"))
        self.assertIn(self.doc["stands"]["wardrobe"], avatars["wardrobes"])
        self.assertTrue(0 < self.doc["stands"]["fill"] <= 1)

    def test_the_circle_leaves_room_past_the_steady_pull(self):
        p = self.doc["penalties"]
        self.assertTrue(p["pull"]["minPower"] < p["overPower"] < 1)
        self.assertLess(p["pull"]["heightM"][1], p["goalHM"])
        # detrás de los pies del que tira cabe el jalón entero
        self.assertGreater(p["world"]["camera"]["shoot"]["eye"][2], p["spotM"] + 2.6 + p["pull"]["radiusM"])


if __name__ == "__main__":
    unittest.main()
