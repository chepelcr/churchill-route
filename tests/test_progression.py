"""LA PROGRESIÓN Y LA SIMULACIÓN — `src/content/progression.json` + `simulation.json`.

Two registries with the same split as everywhere else: the state machine and the
algorithms stay in the engine, the judgements move out. "Drive 260 px and turn
1.6 radians" is a decision about when somebody has understood steering; reading
the input and accumulating the distance is not.

The gate worth having here is the TUTORIAL's. A step names the condition the
engine implements, so a step naming one that does not exist is a step nobody can
pass — the run would simply stop, with no error, on whichever control the typo
was on. That was a `switch` on the step index before, where the same mistake was
impossible; making it data made it possible, so it needs a test.
"""
import json
import os
import re
import unittest

from churchill.world.config import ROOT

PROGRESSION = os.path.join(ROOT, "src", "content", "progression.json")
SIMULATION = os.path.join(ROOT, "src", "content", "simulation.json")
TUTORIAL_JS = os.path.join(ROOT, "src", "game", "tutorial.js")
PROGRESS_JS = os.path.join(ROOT, "src", "game", "progress.js")
SPAWNS_JS = os.path.join(ROOT, "src", "game", "spawns.js")
I18N = os.path.join(ROOT, "src", "i18n")


def read(path):
    with open(path, encoding="utf-8") as fh:
        return fh.read()


class TutorialTests(unittest.TestCase):
    def setUp(self):
        self.doc = json.loads(read(PROGRESSION))["tutorial"]
        self.js = read(TUTORIAL_JS)
        body = self.js.split("const GATES = {", 1)[1].split("\n};", 1)[0]
        self.gates = set(re.findall(r"^\s*(\w+):", body, re.M))

    def test_every_step_names_a_gate_the_engine_implements(self):
        for step in self.doc["steps"]:
            self.assertIn(step["gate"], self.gates,
                          f"step '{step['id']}' waits on gate '{step['gate']}', "
                          f"which nothing implements — the run would stop there "
                          f"with no error at all")

    def test_no_gate_is_unreachable(self):
        used = {s["gate"] for s in self.doc["steps"]}
        self.assertEqual(self.gates - used, set(),
                         f"these gates are implemented but no step uses them: "
                         f"{self.gates - used}")

    def test_every_step_has_the_numbers_its_gate_reads(self):
        """A threshold the gate reads and the step does not define is
        `undefined`, and every comparison against it is false — the step never
        passes, which reads as a broken control rather than a missing field."""
        body = self.js.split("const GATES = {", 1)[1].split("\n};", 1)[0]
        for step in self.doc["steps"]:
            m = re.search(rf"^\s*{step['gate']}:.*?(?=\n  \w+:|\Z)", body, re.S | re.M)
            reads = set(re.findall(r"\bS\.(\w+)", m.group(0)))
            missing = reads - set(step) - {"count"}      # `count` has a default
            self.assertEqual(missing, set(),
                             f"step '{step['id']}' does not define {sorted(missing)}, "
                             f"which its gate reads")

    def test_the_platform_steps_have_all_wordings(self):
        """Each control scheme needs its own instructions for the same gates."""
        cat = json.loads(read(os.path.join(I18N, "es.json")))
        for step in self.doc["steps"]:
            if not step.get("platform"):
                self.assertIn(step["key"], cat, f"{step['id']}: no copy for {step['key']}")
                continue
            for io in ("touch", "stick", "keys"):
                self.assertIn(f"{step['key']}.{io}", cat,
                              f"{step['id']} is platform-aware but has no `{io}` wording")

    def test_the_last_step_ends_the_lesson_and_not_the_mission(self):
        # La lección ES la primera misión: al terminar le devuelve su reloj.
        self.assertNotIn("state.over = true", self.js)
        self.assertIn("state.timeLeft = T.clock;", self.js)
        stages = json.loads(read(os.path.join(ROOT, "content", "world", "stages.json")))["stages"]
        self.assertEqual(self.doc["stage"], stages[0]["id"])
        self.assertEqual(self.doc["steps"][-1]["gate"], "linger")

    def test_the_advance_sound_exists(self):
        recipes = json.loads(read(os.path.join(ROOT, "src", "assets", "audio.json")))["recipes"]
        coded = ("horn", "combo")
        name = self.doc["sound"]
        self.assertTrue(name in recipes or name in coded,
                        f"the tutorial advances with '{name}', which is not a sound")


class UnlockTests(unittest.TestCase):
    def setUp(self):
        self.doc = json.loads(read(PROGRESSION))["unlocks"]
        self.js = read(PROGRESS_JS)

    def test_a_new_save_can_reach_something(self):
        self.assertTrue(self.doc["startsUnlocked"], "a new save opens nothing")
        for d in self.doc["startsUnlocked"]:
            self.assertNotIn(d, self.doc["mvpLocked"],
                             f"'{d}' is both where a new player starts and closed "
                             f"for the MVP")

    def test_the_start_is_written_down_once(self):
        """It was THREE literals in progress.js — the no-save path, the
        empty-list repair and the parse-failure path — which is three places to
        forget when a district opens."""
        self.assertNotIn('["faro", "carmen"]', self.js,
                         "the starting districts are a literal in progress.js again")
        self.assertIn("STARTS_UNLOCKED", self.js)

    def test_the_locked_districts_all_exist(self):
        world = json.loads(read(os.path.join(ROOT, "content", "world", "geography.json")))
        ids = ({d["id"] for d in world["districts"]}
               | {d["id"] for d in world["inlandDistricts"]})
        for d in self.doc["mvpLocked"] + self.doc["startsUnlocked"]:
            self.assertIn(d, ids, f"'{d}' is not a district in the world")


    def test_recorrer_opens_the_park_district_without_touching_the_save(self):
        """Bajarse a recorrer el parque nace del mundo: en Recorrer ciudad se llega
        manejando. El barrio del Parque Mora y Cañas tiene que estar abierto para una
        partida nueva en ese modo — por `exploreOpen`, nunca escribiendo en el progreso."""
        world = json.loads(read(os.path.join(ROOT, "content", "world", "geography.json")))
        ids = {d["id"] for d in world["districts"]} | {d["id"] for d in world["inlandDistricts"]}
        opened = self.doc.get("exploreOpen", [])
        for d in opened:
            self.assertIn(d, ids, f"'{d}' is not a district in the world")
            self.assertNotIn(d, self.doc["mvpLocked"], f"'{d}' is opened for Recorrer and closed for the MVP")
        manifest = json.loads(read(os.path.join(ROOT, "src", "world2d", "manifest.json")))
        park = next(p for p in manifest["centro"]["places"] if p["id"] == "mora")
        band = [d["id"] for d in manifest["districts"] if d["x0"] <= park["ox"] < d["x1"]]
        self.assertTrue(band, "the park is in no district band")
        self.assertIn(band[0], set(opened) | set(self.doc["startsUnlocked"]),
                      "a new save cannot drive to the Parque Mora y Cañas in Recorrer")
        self.assertIn("openInExplore(d.id)", self.js, "the Recorrer barriers ignore exploreOpen")
        self.assertNotIn("progress.unlocked.push(", self.js.split("export function rebuildBarriers")[1],
                         "rebuildBarriers must not write the save")
        delivery = read(os.path.join(ROOT, "src", "game", "delivery.js"))
        self.assertIn("openInExplore(dId)", delivery,
                      "kiosks and customers behind an explore-open district would never be offered")


class SimulationTests(unittest.TestCase):
    def setUp(self):
        self.doc = json.loads(read(SIMULATION))
        self.spawns = read(SPAWNS_JS)

    def test_life_is_created_outside_the_view(self):
        """`spawnMin` is what stops somebody appearing in plain sight. The
        viewport's half-diagonal is about 230 px."""
        s = self.doc["streaming"]
        self.assertGreater(s["spawnMin"], 230,
                           "things would pop into existence on screen")
        self.assertGreater(s["spawnRadius"], s["spawnMin"])
        self.assertGreater(s["keepRadius"], s["spawnRadius"],
                           "life must be kept further out than it is spawned, or "
                           "it is reaped the moment it is created")

    def test_the_day_phases_are_a_whole_day(self):
        shares = [p["share"] for p in self.doc["day"]["phases"]]
        self.assertAlmostEqual(sum(shares), 1.0, places=6,
                               msg=f"the phases sum to {sum(shares)}, so the clock "
                                   f"either skips or repeats a stretch of the day")
        weathers = set(json.loads(read(os.path.join(
            ROOT, "src", "assets", "materials.json")))["weather"])
        for p in self.doc["day"]["phases"]:
            self.assertIn(p["weather"], weathers,
                          f"'{p['weather']}' has no palette in materials.json, so "
                          f"that stretch of the day would draw as nothing")

    def test_the_storm_windows_make_sense(self):
        every = self.doc["day"]["stormEverySeconds"]
        lasts = self.doc["day"]["stormLastsSeconds"]
        self.assertLess(every[0], every[1])
        self.assertLess(lasts[0], lasts[1])
        self.assertLess(lasts[1], every[0],
                        "the longest storm outlasts the shortest gap between "
                        "storms, so it would never stop raining")

    def test_the_tide_is_semidiurnal(self):
        # Two highs and two lows a day, like the real gulf.
        self.assertEqual(self.doc["tide"]["periodFraction"], 0.5)
        self.assertLess(self.doc["tide"]["stormSurge"], 0.5,
                        "a surge this big turns a bajamar into a pleamar, and the "
                        "banks the crossing is about stop existing")

    def test_the_bus_radii_are_ordered(self):
        b = self.doc["buses"]
        self.assertLess(b["haltRadius"], b["brakeRadius"],
                        "a bus must start braking before it must stop")
        self.assertLess(b["stopSpawnRadius"], b["stopKeepRadius"])
        self.assertLess(b["dwellSeconds"][0], b["dwellSeconds"][1])

    def test_the_numbers_left_the_module(self):
        self.assertNotRegex(self.spawns, r"const KEEP_R = \d",
                            "the streaming radii are literals in spawns.js again")
        self.assertIn("SIM.streaming", self.spawns)

    def test_the_pedestrian_count_stays_with_the_npc_registry(self):
        """'How many people are on the sidewalk' belongs to the TYPE, which the
        editor already authors — putting a second copy here is the drift this
        whole project has been removing."""
        self.assertNotIn("pedestrians", self.doc["population"])
        self.assertIn('npcType("walker")', self.spawns)


    def test_the_park_offer_has_hysteresis(self):
        """Con un solo radio la oferta de bajarse parpadea en el borde."""
        f = self.doc["onFoot"]
        self.assertGreater(f["offerLeaveM"], f["offerEnterM"])
        self.assertGreater(f["offerEnterM"], 0)
        self.assertGreater(f["stopSpeedMS"], 0)
