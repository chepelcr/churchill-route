import { test } from "node:test";
import assert from "node:assert/strict";
import { TURN, mounts, seatPose, rideAngle, transferPose, rideDuration, boarding, spinning, exitAngle, berth } from "../src/domain/carousel.js";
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
    assert.ok(tallest > 5 && tallest < 7.35);
    assert.ok(count > 1000 && count < 30000);
  }
});

test("El plato espera al jinete, da dos vueltas y la montura se detiene frente a la salida", () => {
  for (let i = 0; i < mounts.length; i++) {
    const angle = t => rideAngle(i, 1.2, t, 5.2);
    assert.equal(angle(1.5), berth(i));
    assert.equal(angle(boarding), berth(i));
    assert.ok(Math.abs(angle(boarding + spinning) - berth(i) - 2 * TURN) < 1e-9);
    const end = seatPose(i, angle(rideDuration), 5.2);
    assert.ok(Math.abs(Math.atan2(end.v, end.u) - exitAngle(5.2)) < 1e-8);
    assert.equal(angle(rideDuration - boarding), angle(rideDuration));
    const boat = i === 3;
    for (let k = 0; k <= 340; k++) {
      const pose = transferPose(k / 100, boat);
      const reverse = transferPose(rideDuration - k / 100, boat);
      for (const field in pose) assert.ok(Math.abs(pose[field] - reverse[field]) < 1e-9);
      if (boat) assert.equal(pose.swing, 0);
    }
    assert.equal(transferPose(boarding, boat).seated, 1);
    assert.equal(transferPose(rideDuration, boat).seated, 0);
  }
});

test("El techo y los adornos caben en la isla, incluso con la plataforma de 10,4 metros", () => {
  let farthest = 0;
  const rig = meshRig({ triangle(...points) {
    for (const [x,y,z] of points.slice(0,3)) {
      assert.ok(Number.isFinite(x+y+z));
      farthest = Math.max(farthest, Math.hypot(x,z));
    }
  } }, 0, 0, 0, 1, 0);
  carouselFrame(rig, { rM: 5.2, holiday: true });
  carouselSeats(rig, 5.2, 1.2);
  rig.flush();
  assert.ok(farthest > 5.35 && farthest < 5.5);
});
