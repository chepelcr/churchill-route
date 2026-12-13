import { test } from "node:test";
import assert from "node:assert/strict";
import { TURN, mounts, isSleigh, rideHeight, seatPose, rideAngle, transferPose, rideDuration, boarding, spinning, exitAngle, berth } from "../src/domain/carousel.js";
import { carousel } from "../src/render/c2d/carousel.js";
import { christmasFrame, mirrorPanels } from "../src/render/c2d/christmasCarousel.js";
import { holidaySeat, gate, pole, sleighSeat } from "../src/render/c2d/holidaySeats.js";
import { meshRig } from "../src/render/three/rigMesh.js";

test("Las ocho plazas conservan su radio y los dos trineos van al ras", () => {
  const highs = mounts.map(() => 0);
  for (let f = 0; f < 360; f++) {
    const phase = f * TURN / 360;
    for (let i = 0; i < mounts.length; i++) {
      const { u, v, lift } = seatPose(i, phase, 5.2);
      assert.ok(Math.abs(Math.hypot(u, v) - 3.432) < 1e-6);
      assert.ok(lift >= 0 && lift <= 0.34);
      highs[i] = Math.max(highs[i], lift);
    }
  }
  assert.deepEqual(highs, [0.34, 0.34, 0.34, 0, 0.34, 0.34, 0.34, 0]);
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
    if (holiday) {
      christmasFrame(rig, { widthM: 10.4, heightM: rideHeight(10.4) });
      mirrorPanels(rig, 5.2, true);
      for (const type of mounts) {
        holidaySeat(rig, type);
        if (type === "sleigh") { gate(rig); sleighSeat(rig); }
        else pole(rig);
      }
    } else carousel(rig, { rM: 4, t: 1.36, ph: 0 });
    rig.flush();
    if (holiday) {
      assert.ok(Math.abs(tallest - 10.61) < 0.02);
      assert.ok(count > 10000 && count < 70000);
    } else {
      assert.ok(tallest > 5 && tallest < 7.35);
      assert.ok(count > 1000 && count < 30000);
    }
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
    const sleigh = isSleigh(i);
    for (let k = 0; k <= 340; k++) {
      const pose = transferPose(k / 100, sleigh);
      const reverse = transferPose(rideDuration - k / 100, sleigh);
      for (const field in pose) assert.ok(Math.abs(pose[field] - reverse[field]) < 1e-9);
      if (sleigh) assert.equal(pose.swing, 0);
    }
    assert.equal(transferPose(boarding, sleigh).seated, 1);
    assert.equal(transferPose(rideDuration, sleigh).seated, 0);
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
  christmasFrame(rig, { widthM: 10.4, heightM: rideHeight(10.4) });
  for (const [i, type] of mounts.entries()) {
    const pose = seatPose(i, 1.2, 5.2);
    const seat = meshRig({ triangle(a,b,c) {
      for (const [x,y,z] of [a,b,c]) {
        assert.ok(Number.isFinite(x+y+z));
        assert.ok(Math.hypot(x,z) < 4.4);
      }
    } }, pose.u, pose.v, pose.angle, 1, pose.lift);
    holidaySeat(seat, type);
    seat.flush();
  }
  rig.flush();
  assert.ok(farthest >= 5.2 && farthest < 5.41);
});


test("Los doce arcos reciben cristal y las lámparas del eje quedan encima", () => {
  const panes = [], emitters = [];
  mirrorPanels({ poly: points => panes.push(points) }, 5.2, true);
  const rig = meshRig({ triangle() {} }, 0, 0, 0, 1, 0, null, {
    emissive: { triangle(a, b, c) { emitters.push(a, b, c); } },
  });
  mirrorPanels(rig, 5.2, false);
  assert.equal(panes.length, 12);
  const crown = Math.max(...panes.flat().map(p => p[2]));
  assert.ok(emitters.length > 100);
  assert.ok(emitters.every(p => p[1] > crown));
});
