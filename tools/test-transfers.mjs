import "./lib/viteish.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { BONES, FREE_K, boneMatrices, carveAvatar, gaitPose, lookFor, newGait, rigOf, statureOf } from "../src/avatar/index.js";
import { gesturePose } from "../src/avatar/gestures.js";
import { STAIR_RISE, TREAD_OFFSET } from "../src/domain/faro.js";
const { WORLD2D: W } = await import("../src/world2d/index.js");
import { VEHICLES } from "../src/game/vehicles.js";
const { state } = await import("../src/game/state.js");
const { maintainParkOffer, passDoor } = await import("../src/game/parkWalk.js");
const { doorPose } = await import("../src/render/cameras/index.js");
const { cabinHeight } = await import("../src/render/c2d/entities.js");
const ppm = W.PX_PER_M;
const look = lookFor("puerto", "pili"), body = carveAvatar(look);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + " ≈ " + b);

test("al parar desde el faro hasta el último cajón se puede bajar sin pedido", () => {
  const f = W.landmarkById("faro"), bay = W.PUNTA.bays.find(b => b.id === "bahia_faro");
  Object.assign(state, { running: true, mode: "explore", vehicleKey: "tuktuk", veh: VEHICLES.tuktuk });
  for (const [x, y] of bay.stallLines) for (const k of [0, .25, .5, .75, 1]) {
    const p = { x: f.x + (x - f.x) * k, y: f.y + (y - f.y) * k };
    for (const [vx, carrying] of [[10 * ppm, false], [0, true], [0, false]]) {
      state.carrying = carrying;
      maintainParkOffer({ ...p, vx });
      assert.equal(state.parkPlace, "faro");
      assert.equal(state.parkOffer, !vx && !carrying);
    }
  }
  maintainParkOffer({ x: f.x + 210 * ppm, y: f.y });
  assert.equal(state.parkOffer, false);
});

test("sin vueltas al cruzar el sur ni barridos más allá del brazo de paseo", () => {
  const above = { eye: [0, 0, 115], aim: [0, 0, 0], up: [0, -1, 0], fovDeg: 45 };
  for (const dir of [1, -1]) for (let i = 0; i < 24; i++) {
    const walk = {};
    let prev;
    for (let j = 0; j <= 120; j++) {
      const t = dir === 1 ? j / 120 : 1 - j / 120;
      const a = i * Math.PI / 12 + .001 * Math.cos(j / 3);
      const eye = [ppm * 5 * Math.cos(a), ppm * 5 * Math.sin(a), 4];
      const follow = { eye, aim: [0, 0, 1], fovDeg: 55 };
      const pose = doorPose(above, follow, [0, 0, .8], t, walk);
      const [x, y, z] = pose.eye, [u, v, w] = pose.up;
      close(Math.hypot(u, v, w), 1);
      close((x * u + y * v) / ppm + (z - pose.aim[2]) * w, 0);
      assert.ok(Math.hypot(x, y) <= 5 * ppm + 1e-5);
      if (prev) assert.ok(prev.reduce((s, k, n) => s + k * pose.up[n], 0) > .99);
      prev = pose.up;
      if (t === 0 || t === 1) pose.eye.forEach((n, k) => close(n, (t ? eye : above.eye)[k]));
    }
  }
});

test("en las dos direcciones el personaje se endereza fuera del techo", () => {
  const { tall, hip, seatDrop, crown } = rigOf(body);
  for (const key of ["tuktuk", "cart", "pickup"]) {
    state.veh = VEHICLES[key];
    const d = state.veh.driver;
    const walk = { actor: {}, seat: { x: 0, y: 0 }, step: { x: 0, y: 2 * ppm }, progress: 0,
      animation: { time: 1, swing: .4 }, facing: Math.PI / 2, side: 1, phase: "leaving" };
    for (const phase of ["leaving", "boarding"]) {
      walk.phase = phase;
      for (let i = 0; i < 100; i++) {
        passDoor(walk, .01);
        if (walk.actor.y >= walk.step.y) continue;
        assert.equal(walk.transfer.seated, 1);
        const cell = cabinHeight(look, body, d, walk.cabin) * statureOf(look) / crown;
        const top = walk.footHeightM + .41 + (tall - hip + seatDrop) * cell;
        assert.ok(top < d.roofM * FREE_K, key);
      }
      if (phase === "leaving") {
        assert.equal(walk.phase, "walking");
        close(walk.footHeightM, 0);
        walk.start = { ...walk.actor };
      }
    }
    close(walk.actor.y, 0);
  }
});

test("al subir y bajar cada pie de apoyo se mantiene a la altura del peldaño", () => {
  for (const scale of [2.1, 2.5, 2.9]) for (const direction of [-1, 1]) {
    const rig = { ...rigOf(body), cellM: scale / body.crown };
    for (let i = 0; i <= 80; i++) {
      const index = i / 20, step = Math.round(index);
      const steps = { index, rise: STAIR_RISE, offset: TREAD_OFFSET, run: .2, direction };
      const pose = gaitPose(newGait(), rig, undefined, {});
      gesturePose(pose, { steps }, rig);
      const { at } = boneMatrices(body.joints, pose);
      const foot = at[BONES.indexOf(step % 2 ? "footL" : "footR")];
      close((foot[1] - rig.ankle) * rig.cellM + index * steps.rise, step * steps.rise + steps.offset + .025);
      close((foot[0] - rig.hipX) * rig.cellM, (step - index) * direction * steps.run);
    }
  }
});
