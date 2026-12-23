"""LA FOTO DE CADA NIVEL (`src/content/stage-shots.json` → `public/stages/<id>.jpg`, `tools/shot-stages.mjs`).

Un nivel sin encuadre sale en el modo Historia sin foto, y una foto que nadie volvió a sacar después de agregar el
encuadre tampoco aparece: la tarjeta la esconde en silencio. Esta prueba pide las dos cosas para cada nivel."""
import json
import os
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class StageShotTests(unittest.TestCase):
    def setUp(self):
        with open(os.path.join(ROOT, "src", "content", "stage-shots.json"), encoding="utf-8") as fh:
            self.reg = json.load(fh)
        with open(os.path.join(ROOT, "src", "world2d", "manifest.json"), encoding="utf-8") as fh:
            self.stages = [s["id"] for s in json.load(fh)["stages"]]

    def test_every_stage_has_a_shot_and_its_picture(self):
        for sid in self.stages:
            with self.subTest(stage=sid):
                shot = self.reg["shots"].get(sid)
                self.assertIsNotNone(shot, "sin encuadre en stage-shots.json")
                self.assertTrue(shot.get("lm") or shot.get("poi") or shot.get("ferry") or shot.get("ll"), "el encuadre no dice a qué mira")
                self.assertTrue(os.path.exists(os.path.join(ROOT, "public", "stages", f"{sid}.jpg")),
                                "falta la foto: node tools/shot-stages.mjs")

    def test_the_modes_have_their_pictures(self):
        places = {**self.reg["shots"], **self.reg["places"]}
        for mode in ("explore", "arcade"):
            for pid in self.reg["modes"][mode].get("seasonal", []) + self.reg["modes"][mode]["always"]:
                with self.subTest(mode=mode, shot=pid):
                    self.assertIn(pid, places)
                    self.assertTrue(os.path.exists(os.path.join(ROOT, "public", "stages", f"{pid}.jpg")), "falta la foto: node tools/shot-stages.mjs")
        self.assertGreater(len(self.reg["modes"]["arcade"]["always"]), 3, "Arcade sale al azar")

    def test_no_shot_for_a_stage_that_does_not_exist(self):
        for sid in self.reg["shots"]:
            with self.subTest(shot=sid):
                self.assertIn(sid, self.stages)


if __name__ == "__main__":
    unittest.main()
