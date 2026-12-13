#!/usr/bin/env python3
"""CLI for the world build: docs/map.osm -> src/world2d/.

The build itself is churchill.world — this file only puts the repo root on
sys.path (the package is not installed; `pnpm world:build` runs this script
directly), runs the pipeline and refreshes the game inventory after a successful build.

    python3 tools/build_world.py            # build the world
    python3 tools/world_snapshot.py verify  # ...and check nothing moved
"""
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from churchill.world.config import GAME_ROOT  # noqa: E402
from churchill.world.pipeline.runner import main  # noqa: E402

if __name__ == "__main__":
    # pnpm encadena sus propios pasos de emisión. Al invocar directamente este
    # script (también desde world_snapshot.py) se debe terminar el mismo mundo.
    base_only = "--base-only" in sys.argv
    if base_only:
        sys.argv.remove("--base-only")
    main()
    if not base_only:
        for command in (
            ["node", "tools/shot-punta-preview.mjs", "--emit"],
            ["node", "tools/shot-centro-preview.mjs", "--emit"],
            [sys.executable, "tools/emit_historic.py", "--emit"],
            ["node", "tools/gen-inventory.mjs"],
        ):
            subprocess.run(command, cwd=GAME_ROOT, check=True)
