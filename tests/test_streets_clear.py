"""UNA CALLE DE BARRO O DE LASTRE SE MANEJA DE BORDILLO A BORDILLO, sobre el mundo emitido.

El malecón y la arena que se estampan después del build taparon media calle de barro a la entrada de El Cocal: se veía
calle y el ráster decía pared. `tools/emit_streets.py --emit` la repara; aquí se exige que no vuelva a pasar.
"""
import importlib.util
import json
import os
import unittest

from churchill.world.config import ROOT, WORLD2D_DIR

spec = importlib.util.spec_from_file_location("emit_streets", os.path.join(ROOT, "tools", "emit_streets.py"))
streets = importlib.util.module_from_spec(spec)
spec.loader.exec_module(streets)


class ClearStreetsTests(unittest.TestCase):
    def test_no_dirt_street_is_paved_over(self):
        with open(os.path.join(WORLD2D_DIR, "manifest.json"), encoding="utf-8") as fh:
            cell = json.load(fh)["meta"]["cell"]
        tiles, roads = streets.load()
        self.assertTrue(any(r.get("barro") for r in roads.values()), "no se leyó ninguna calle de barro")
        bad = {r.get("name") or str(r["pts"][:2]) for r, *_ in streets.covered(tiles, roads, cell)}
        self.assertFalse(bad, "calles tapadas; corré `python3 tools/emit_streets.py --emit`")


if __name__ == "__main__":
    unittest.main()
