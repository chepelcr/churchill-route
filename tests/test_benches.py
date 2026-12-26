"""Las bancas del frente de mar: en la explanada sólo las de las mantarrayas; en el Paseo, a lo largo de la orilla (`tools/emit_benches.py`)."""
import json
import math
import os
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load(*path):
    with open(os.path.join(ROOT, *path), encoding="utf-8") as fh:
        return json.load(fh)


def inside(x, y, ring):
    hit, n = False, len(ring) // 2
    for i in range(n):
        ax, ay, bx, by = ring[2 * i], ring[2 * i + 1], ring[2 * i - 2], ring[2 * i - 1]
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
            hit = not hit
    return hit


def off(ring, x, y):
    best = 1e9
    for i in range(0, len(ring), 2):
        ax, ay, bx, by = ring[i], ring[i + 1], ring[(i + 2) % len(ring)], ring[(i + 3) % len(ring)]
        dx, dy = bx - ax, by - ay
        k = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / ((dx * dx + dy * dy) or 1)))
        best = min(best, math.hypot(x - ax - dx * k, y - ay - dy * k))
    return best


class Benches(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.M = load("src", "world2d", "manifest.json")
        cls.K = load("content", "world", "punta.json")["benches"]
        cls.m = cls.M["meta"]["pxPerMeter"]
        cls.rings = {b["id"]: b["polys"] for b in cls.M["malecon"]}
        cls.benches = [s for s in cls.M["signs"] if s["kind"] == "banca"]
        cls.paseo = [b for b in cls.benches if any(inside(b["x"], b["y"], r) for k in cls.K["along"] for r in cls.rings[k])]

    def test_none_loose_on_the_esplanade(self):
        for b in self.benches:
            self.assertFalse(any(inside(b["x"], b["y"], r) for k in self.K["none"] for r in self.rings[k]), b)

    def test_along_the_edge_with_room_to_sit(self):
        self.assertGreater(len(self.paseo), 40)
        self.assertGreaterEqual(self.K["insetM"], 2.4)
        for b in self.paseo:
            c, s = math.cos(b["ang"]), math.sin(b["ang"])
            ring = next(r for k in self.K["along"] for r in self.rings[k] if inside(b["x"], b["y"], r))
            ends = [off(ring, b["x"] - s * e * self.m, b["y"] + c * e * self.m) / self.m for e in (-1.5, 0, 1.5)]
            for d in ends:
                self.assertAlmostEqual(d, self.K["insetM"], delta=0.6, msg=str(b))

    def test_no_lamp_on_a_bench(self):
        lamps = []
        for name in ("9_7", "9_8", "10_7", "10_8", "11_7", "11_8", "12_7"):
            lamps += load("src", "world2d", "tiles", f"{name}.json").get("lamps", [])
        for b in self.paseo:
            self.assertTrue(all(math.hypot(b["x"] - q["x"], b["y"] - q["y"]) >= self.K["clearM"]["lamps"] * self.m - 0.2 for q in lamps), b)


if __name__ == "__main__":
    unittest.main()
