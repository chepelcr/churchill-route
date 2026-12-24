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
            asked = set(re.findall(r'"(nativity\.[\w.]+)"', fh.read()))
        asked |= {key for key, _, _ in self.show["captions"]}
        for lang in ("es", "en"):
            words = load("src", "i18n", f"{lang}.json")
            self.assertEqual([k for k in asked if k not in words and k != "nativity.call"], [], lang)

    def test_the_child_is_born_on_christmas_eve_at_eight(self):
        pack = load("tests", "fixtures", "villa-mora-v4.json")["seasons"][0]["pack"]
        crib = next(p for p in pack["placements"] if "infantRevealsAt" in p)
        self.assertEqual(crib["infantRevealsAt"], "2026-12-24T20:00:00-06:00")


if __name__ == "__main__":
    unittest.main()
