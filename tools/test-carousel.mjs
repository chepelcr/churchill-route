import { test } from "node:test";
import assert from "node:assert/strict";
import { TURN, mounts, seatPose } from "../src/domain/carousel.js";
import { carouselFrame, carouselSeats } from "../src/render/c2d/carousel.js";
import { meshRig } from "../src/render/three/rigMesh.js";

test("Las cuatro monturas conservan su distancia al eje y la panga va al ras", () => {
  const highs = [0, 0, 0, 0];
  for (let f = 0; f < 360; f++) {
    const phase = f * TURN / 360;
    for (let i = 0; i < mounts.length; i++) {
      const { u, v, lift } = seatPose(i, phase);
      assert.ok(Math.abs(Math.hypot(u, v) - 2.76) < 1e-6);
      assert.ok(lift >= 0 && lift <= 0.38);
      highs[i] = Math.max(highs[i], lift);
    }
  }
  assert.deepEqual(highs, [0.38, 0.38, 0.38, 0]);
});

test("Ambas variantes generan geometría válida para Three", () => {
  for (const holiday of [true, false]) {
    let count = 0, tallest = 0;
    const rig = meshRig({ triangle(a, b, c, color) {
      assert.ok(color);
      assert.ok([...a, ...b, ...c].every(Number.isFinite));
      tallest = Math.max(tallest, a[1], b[1], c[1]);
      count++;
    } }, 0, 0, 0, 1, 0);
    carouselFrame(rig, { rM: 4, holiday });
    carouselSeats(rig, 4, 1.36);
    rig.flush();
    assert.ok(tallest > 5 && tallest < 6.75);
    assert.ok(count > 1000 && count < 30000);
  }
});
