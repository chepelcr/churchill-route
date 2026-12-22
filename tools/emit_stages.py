#!/usr/bin/env python3
"""LOS NIVELES, AL MUNDO SIN RECONSTRUIR: `content/world/stages.json` → `manifest.stages`.

    python3 tools/emit_stages.py          # dice si el mundo ya los tiene
    python3 tools/emit_stages.py --emit   # los escribe

La lista es la del build (`pipeline/finish.py → ordered_stages`), validada con el mismo modelo. Un nivel no toca la
superficie ni los tiles. Después va `python3 tools/world_snapshot.py save`.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from churchill.world.config import WORLD2D_DIR  # noqa: E402
from churchill.world.dto.world import Stage  # noqa: E402
from churchill.world.pipeline.finish import ordered_stages  # noqa: E402


def packed(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def main():
    path = os.path.join(WORLD2D_DIR, "manifest.json")
    with open(path, encoding="utf-8") as f:
        text = f.read()
    world, stages = json.loads(text), ordered_stages()
    for stage in stages:
        Stage.model_validate(stage)
    missing = {s[k] for s in stages for k in ("start", "venue") if s.get(k)} - {lm["id"] for lm in world["landmarks"]}
    if missing:
        sys.exit(f"[niveles] hitos que no están en el mundo: {sorted(missing)}")
    same = world["stages"] == stages
    if "--emit" in sys.argv and not same:
        old = '"stages":' + packed(world["stages"])
        assert text.count(old) == 1
        with open(path, "w", encoding="utf-8") as f:
            f.write(text.replace(old, '"stages":' + packed(stages)))
    print(f"[niveles] {' '.join(s['id'] for s in stages)}: {'igual' if same else 'escritos' if '--emit' in sys.argv else 'distintos'}")


if __name__ == "__main__":
    main()
