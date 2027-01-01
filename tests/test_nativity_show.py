"""EL NACIMIENTO — `simulation.json → nativityShow` y lo que nombra en los demás registros.

Una campana que no existe o una clave de cámara fuera de orden no falla al compilar: se calla, o la cámara salta,
y sólo se nota la noche del estreno.
"""

import json
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load(*path):
    with open(os.path.join(ROOT, *path), encoding="utf-8") as fh:
        return json.load(fh)


class NativityShowTests(unittest.TestCase):
    def setUp(self):
        self.show = load("src", "content", "simulation.json")["nativityShow"]
        self.audio = load("src", "assets", "audio.json")

    def test_every_bell_exists_and_rings_in_order(self):
        for line in ("peal", "strikes"):
            times = [at for at, _, _ in self.show[line]]
            self.assertEqual(times, sorted(times), line)
            for _, bell, force in self.show[line]:
                self.assertIn(bell, json.dumps(self.audio["recipes"]) if "recipes" in self.audio else json.dumps(self.audio))
                self.assertTrue(0 < force <= 1)

    def test_the_song_covers_the_show(self):
        song = self.audio["villa"]["songs"][self.show["song"]]
        length = len(song["bars"]) * song["meter"][0] * 60 / song["bpm"]
        self.assertLess(abs(length - self.show["endS"]), 1.5)

    def test_the_camera_covers_every_second(self):
        acts = self.show["acts"]
        for name, act in acts.items():
            times = [k[0] for k in act["keys"]]
            self.assertEqual(times, sorted(set(times)), name)
            self.assertTrue(all(len(k) == 8 for k in act["keys"]), name)
            self.assertLessEqual(times[0], act["from"], name)
        self.assertGreaterEqual(acts["pesebre"]["keys"][-1][0], acts["faro"]["from"])
        self.assertGreaterEqual(acts["faro"]["keys"][-1][0], self.show["endS"])

    def test_every_line_is_translated(self):
        with open(os.path.join(ROOT, "src", "ui", "NativityShow.jsx"), encoding="utf-8") as fh:
            asked = set(re.findall(r'"((?:nativity|newyear)\.[\w.]+)"', fh.read()))
        asked |= {key for key, _, _ in self.show["captions"]}
        for lang in ("es", "en"):
            words = load("src", "i18n", f"{lang}.json")
            self.assertEqual([k for k in asked if k not in words and k != "nativity.call"], [], lang)

    def test_the_child_is_born_on_christmas_eve_at_eight(self):
        pack = load("tests", "fixtures", "villa-mora-v4.json")["seasons"][0]["pack"]
        crib = next(p for p in pack["placements"] if "infantRevealsAt" in p)
        self.assertEqual(crib["infantRevealsAt"], "2026-12-24T20:00:00-06:00")

    def test_no_plan_is_missing_its_words(self):
        # los que la pantalla arma con el nombre del plan: `${words}.title`
        for lang in ("es", "en"):
            words = load("src", "i18n", f"{lang}.json")
            for plan in ("nativity", "newyear"):
                for key in ("bells", "title", "back", "call", "call.note", "call.go", "invite", "invite.note", "invite.go"):
                    self.assertIn(f"{plan}.{key}", words, lang)


class NewYearShowTests(unittest.TestCase):
    """EL AÑO NUEVO EN EL FARO — `simulation.json → newYearShow`."""

    def setUp(self):
        self.show = load("src", "content", "simulation.json")["newYearShow"]
        self.audio = load("src", "assets", "audio.json")

    def test_the_title_screen_announces_no_show(self):
        """Historia ya arranca en el Faro y la villa está en Recorrer: al abrir el juego no sale ningún aviso."""
        sim = load("src", "content", "simulation.json")
        self.assertIs(sim["newYearShow"]["invite"], False)
        self.assertIs(sim["nativityShow"]["invite"], False)

    def test_it_lasts_until_epiphany(self):
        self.assertEqual(self.show["from"], "2026-12-31T00:00:00-06:00")
        self.assertEqual(self.show["to"], "2027-01-07T00:00:00-06:00")
        self.assertEqual(self.show["callAt"], "2027-01-01T00:00:00-06:00")
        # abre el juego el 31 y el 1; después queda en el Faro
        self.assertEqual(self.show["opensUntil"], "2027-01-02T00:00:00-06:00")
        self.assertEqual(self.show["callAt"][:4], self.show["year"])

    def test_the_camera_covers_every_second(self):
        # por tomas (`render/cameras/shots.js`); el paso de cada una lo mide `tools/test-show-camera.mjs`
        act = self.show["acts"]["faro"]
        times = [shot["from"] for shot in act["shots"]]
        self.assertEqual(times, sorted(set(times)))
        self.assertEqual(times[0], 0)
        for shot in act["shots"]:
            self.assertGreaterEqual(len(shot["path"]), 2, shot["from"])
            self.assertTrue(all(len(point) == 7 for point in shot["path"]), shot["from"])
        # la última llega antes de que termine la función, y ahí se queda
        self.assertGreater(act["toS"], times[-1])
        self.assertLessEqual(act["toS"], self.show["endS"])

    def test_its_song_exists(self):
        song = self.audio["villa"]["songs"][self.show["song"]]
        self.assertTrue(os.path.exists(os.path.join(ROOT, "public", song["file"])))

    def test_every_line_is_translated(self):
        for lang in ("es", "en"):
            words = load("src", "i18n", f"{lang}.json")
            for key in [k for k, _, _ in self.show["captions"]] + ["newyear.watch", "realm.faro", "realm.faro.tag", "realm.faro.loading", "realm.faro.error"]:
                self.assertIn(key, words, lang)


if __name__ == "__main__":
    unittest.main()
