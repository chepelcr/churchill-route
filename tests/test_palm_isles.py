"""Las palmas del frente de mar: en sus islitas, los árboles de las franjas en la zona verde y los del separador en su eje (`tools/emit_palm_isles.py`)."""
import json
import math
import os
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORLD = os.path.join(ROOT, "src", "world2d")


def off(pts, x, y):
    best = 1e9
    for i in range(0, len(pts) - 2, 2):
        ax, ay, bx, by = pts[i:i + 4]
        dx, dy = bx - ax, by - ay
        k = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / ((dx * dx + dy * dy) or 1)))
        best = min(best, math.hypot(x - ax - dx * k, y - ay - dy * k))
    return best


class PalmIsles(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(WORLD, "manifest.json"), encoding="utf-8") as fh:
            cls.punta = json.load(fh)["punta"]
        cls.tiles = []
        for name in ("9_7", "9_8", "10_7", "10_8", "11_7", "12_7"):
            with open(os.path.join(WORLD, "tiles", f"{name}.json"), encoding="utf-8") as fh:
                cls.tiles.append(json.load(fh))
        cls.plants = [(o["x"], o["y"]) for t in cls.tiles for k in ("palms", "trees") for o in t.get(k, [])]
        cls.wall = [r["pts"] for r in cls.punta["riprap"] if r["id"].startswith("escollera")]

    def test_every_isle_has_its_plant(self):
        isles = self.punta["palmIsles"]["isles"]
        self.assertGreater(len(isles), 20)
        for o in isles:
            self.assertTrue(any(math.hypot(o["x"] - x, o["y"] - y) < 1 for x, y in self.plants), o)

    def test_no_palm_stands_on_the_rocks(self):
        first = next(r["pts"] for r in self.punta["riprap"] if r["id"] == "escollera")
        for x, y in self.plants:
            if 23690 < x < 24960 and y > 19200:
                self.assertGreater(off(first, x, y), 8, (x, y))

    def test_the_median_rows_stand_on_their_axis(self):
        for t in self.tiles:
            for m in t.get("medians", []):
                near = [d for d in (off(m["pts"], x, y) for x, y in self.plants) if d < 8]
                self.assertTrue(near)
                self.assertLess(max(near), 1)


if __name__ == "__main__":
    unittest.main()
