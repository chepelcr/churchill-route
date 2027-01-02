"""La acera de franjas del Paseo: del mismo ancho de punta a punta, también frente a la feria, con su muro abierto en la entrada
(`tools/emit_paseo_thin.py`)."""
import json
import math
import os
import unittest

import numpy as np

from churchill.world.enums import Surface
from tools.emit_paseo_thin import inside
from tools.emit_streets import decode

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORLD = os.path.join(ROOT, "src", "world2d")
CELL = 5


def load(*path):
    with open(os.path.join(ROOT, *path), encoding="utf-8") as fh:
        return json.load(fh)


class PaseoWalk(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.M = load("src", "world2d", "manifest.json")
        cls.m, cls.T = cls.M["meta"]["pxPerMeter"], cls.M["punta"]["thin"]
        cls.K = load("content", "world", "punta.json")
        cls.tiles = [load("src", "world2d", "tiles", f"{n}.json") for n in ("10_7", "10_8", "11_7")]
        roads = [r for t in cls.tiles for r in t["roads"] if r.get("name") == cls.T["street"]]
        cls.axis = np.unique(np.concatenate([np.array(r["pts"], float).reshape(-1, 2) for r in roads]), axis=0)
        cls.kerb = roads[0]["w"] / 2
        cls.walls = {r["id"]: np.array(r["pts"], float).reshape(-1, 2) for r in cls.M["punta"]["riprap"] if r["id"].startswith("escollera")}
        # de donde la acera ya se cerró a su ancho hasta la esquina del parqueo de la Concha
        cls.x0 = cls.T["stripes"][0] + (cls.T["fromM"] + cls.T["easeM"] - cls.T["cutM"] + 4) * cls.m
        cls.x1 = cls.T["stripes"][1] - 4
        cls.fair = [cls.M["meta"]["geo"]["ax"] * lon + cls.M["meta"]["geo"]["bx"] for lon in cls.T["feria"]["lon"]]
        cls.ramp = np.array(cls.M["feria"][0]["ramp"][0], float).reshape(-1, 2)

    def off(self, x, y):
        """Cuánto hay (px) del eje de la calle al punto, hacia el mar."""
        C = self.axis
        s = (np.interp(x + 12, C[:, 0], C[:, 1]) - np.interp(x - 12, C[:, 0], C[:, 1])) / 24
        return (y - np.interp(x, C[:, 0], C[:, 1])) / np.hypot(1, s)

    def test_as_wide_in_front_of_the_fair_as_anywhere(self):
        seen = {"feria": 0, "resto": 0}
        for L in (self.walls[k] for k in ("escollera", "escollera_feria", "escollera_paseo")):
            for x, y in L[(L[:, 0] > self.x0) & (L[:, 0] < self.x1)]:
                wide = (self.off(x, y) - self.kerb) / self.m
                self.assertAlmostEqual(wide, self.T["walkM"], delta=0.35, msg=f"en {x:.0f}, {y:.0f}")
                seen["feria" if self.fair[0] < x < self.fair[1] else "resto"] += 1
        self.assertGreater(seen["feria"], 150)
        self.assertGreater(seen["resto"], 800)

    def test_what_is_walked_is_what_is_drawn(self):
        # ni una celda de acera detrás del muro, ni frente a la feria ni en el resto
        far = self.kerb + self.T["walkM"] * self.m + 1.5 * CELL
        for t in self.tiles:
            g = np.frombuffer(bytes(decode(t["rle"])), np.uint8)
            ys, xs = np.divmod(np.nonzero(g == Surface.MALECON)[0], t["cols"])
            X, Y = t["x"] + (xs + 0.5) * CELL, t["y"] + (ys + 0.5) * CELL
            near = (X > self.x0) & (X < self.x1)
            d = self.off(X[near], Y[near])
            d = d[(d > 0) & (d < 200)]
            self.assertEqual(int((d > far).sum()), 0)

    def test_the_wall_opens_at_the_entrance(self):
        mid = self.ramp.mean(0)
        ramp = [tuple(p) for p in (mid + (self.ramp - mid) * 0.98).tolist()]          # sus costados, que es donde remata, no cuentan
        for k, L in self.walls.items():
            self.assertFalse(inside(ramp, L).any(), f"{k} pasa por encima de la rampa")
        left, right = self.ramp[:, 0].min(), self.ramp[:, 0].max()
        self.assertLess(abs(self.walls["escollera"][-1][0] - left), 1.5 * self.m)     # el muro llega a los dos costados
        self.assertLess(abs(self.walls["escollera_feria"][0][0] - right), 1.5 * self.m)

    def test_no_tree_hides_the_sign(self):
        room = self.K["palmIsles"]["rampM"] * self.m
        left, right = self.ramp[:, 0].min() - room, self.ramp[:, 0].max() + room
        for t in self.tiles:
            for o in t.get("trees", []):
                if left < o["x"] < right and 0 < self.off(o["x"], o["y"]) < 110:
                    self.fail(f"un árbol a {min(abs(o['x'] - left), abs(o['x'] - right)) / self.m:.1f} m de la entrada: {o}")

    def test_the_fair_keeps_its_trees(self):
        front = [o for t in self.tiles for o in t.get("trees", []) if self.fair[0] - 8 < o["x"] < self.fair[1] + 30 and self.kerb < self.off(o["x"], o["y"]) < 110]
        self.assertGreaterEqual(len(front), 5)
        for a in front:
            self.assertGreater(self.off(a["x"], a["y"]) - self.kerb, (self.T["walkM"] + 2) * self.m, a)
            self.assertTrue(all(math.hypot(a["x"] - b["x"], a["y"] - b["y"]) > 12 * self.m for b in front if b is not a), a)


if __name__ == "__main__":
    unittest.main()
