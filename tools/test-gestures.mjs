// Comprueba el esqueleto tallado y los puntos del volante que dibuja el juego.
import "./lib/viteish.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { BONES, boneMatrices, carveAvatar, gaitPose, lookFor, newGait, rigOf, statureOf } from "../src/avatar/index.js";
import { gesturePose, GREET, WAVE_RATE } from "../src/avatar/gestures.js";
import { armLift, bumperSeat, frame, SEATS, seatFrame, steady } from "../src/game/feriaMotion.js";
import FERIA from "../src/render/c2d/feriaAssets.json" with { type: "json" };
import { FARO } from "../src/domain/faro.js";
const { sitDown } = await import("../src/game/feriaTrip.js");
const { kartGrips, paintKart } = await import("../src/render/c2d/faroPlay.js");

const look = lookFor("puerto", "pili"), body = carveAvatar(look);
const rig = { ...rigOf(body), cellM: statureOf(look) * 2.5 / body.crown };
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
function posed(options) {
  const pose = gaitPose(newGait(), rig, undefined, options);
  gesturePose(pose, options);
  const { at, R } = boneMatrices(body.joints, pose);
  const joint = name => at[BONES.indexOf(name)];
  for (const side of ["R", "L"]) for (const [a, b] of [["upperArm", "lowerArm"], ["lowerArm", "hand"]]) {
    const rest = distance(body.joints[BONES.indexOf(a + side)], body.joints[BONES.indexOf(b + side)]);
    assert.ok(Math.abs(distance(joint(a + side), joint(b + side)) - rest) < 1e-5, "no se estira el brazo");
  }
  return { joint, R };
}

test("Piri muestra la palma junto al rostro y saluda con el antebrazo", () => {
  const lateral = [];
  for (let i = 0; i < 24; i++) {
    const { joint, R } = posed({ arms: "wave", ph: i * Math.PI / 12 / WAVE_RATE });
    const hand = joint("handR"), head = joint("head");
    assert.ok(hand[1] > head[1] && hand[2] - head[2] > 9);
    assert.ok(joint("lowerArmR")[1] < joint("upperArmR")[1], "el codo relajado, por debajo del hombro");
    assert.ok(R[BONES.indexOf("handR")][2] < -.85, "palma al frente");
    lateral.push(hand[2]);
  }
  assert.ok(Math.max(...lateral) - Math.min(...lateral) > 2);
});

test("el saludo de bienvenida sube la mano, la baja y vuelve, sin saltos", () => {
  const hand = (s) => posed({ arms: "greet", ph: s * GREET.restRate }).joint("handR"), idle = hand(GREET.cycleS - .01);
  assert.ok(hand(1.5)[1] - idle[1] > 8, "arriba mientras saluda");
  assert.ok(distance(hand(GREET.cycleS + .01), idle) < .6, "el ciclo cierra donde empezó");
  for (let s = 0; s < GREET.cycleS; s += 1 / 60) assert.ok(distance(hand(s), hand(s + 1 / 60)) < 1.8, `salto en ${s.toFixed(2)}`);
});

test("al descansar las dos manos quedan abajo y suben a la vez en marcha", () => {
  for (const armLift of [0, .25, .5, .75, 1]) {
    const { joint } = posed({ rider: { bench: true, seated: 1, armLift, swing: 0 } });
    for (const side of ["R", "L"]) {
      const hand = joint("hand" + side);
      if (!armLift) assert.ok(hand[1] < joint("lowerArm" + side)[1]);
      if (armLift === 1) assert.ok(hand[1] > joint("head")[1]);
    }
  }
});

test("la postura del pasajero sigue a la atracción y se desactiva en el andén", () => {
  for (const form of Object.keys(SEATS)) {
    if (form === "rink") continue;
    const motion = { power: 1, clock: 2, v: 8, th: .75 };
    assert.equal(armLift(form, { ...motion, docked: true }, 0), 0, form);
    assert.equal(armLift(form, {}, 0), 0, form);
    const lift = armLift(form, motion, 0);
    assert.ok(form === "cableway" ? lift === 0 : lift > .5 && lift <= 1, form);
  }
  const V = FERIA.iriria.view3d, M = { ...steady(V, 2), v: 10 };
  const F = seatFrame(V.form, V, 6.08, M, 0);
  const ride = { A: { x: 0, y: 0 }, rot: 0, form: V.form };
  const passenger = sitDown({ actor: {} }, ride, F.p, F, 1);
  assert.equal(passenger.reach, null);
  assert.ok(passenger.rider.armLift > .9);
});

test("el jugador y los NPC de los chocones agarran el mismo volante", () => {
  const V = FERIA.chocones.view3d, M = { ...steady(V, 1), car: { u: 2, v: 1, ang: .8 } };
  const F = seatFrame(V.form, V, 32, M, 0);
  const ride = { A: { x: 0, y: 0 }, rot: .4, form: V.form };
  const player = sitDown({ actor: {} }, ride, F.p, F, 1);
  const npc = bumperSeat(V.car, frame([0, 0, 0]));
  assert.equal(player.rider.armLift, undefined);
  assert.deepEqual(player.reach, npc.reach);
  for (const side of ["R", "L"]) {
    const [x, z, y] = npc.reach[side], grip = [x, y, z].map((v, i) => v + npc.p[i]);
    assert.ok(Math.abs(distance(grip, V.car.wheel.at) - V.car.wheel.rM) < 1e-6);
  }
});

test("en los karts las manos coinciden con el plano y el radio del aro al girar", () => {
  for (const wheel of [-1, 0, 1]) {
    const k = { wheel, roll: 0 };
    const hands = kartGrips(k);
    let rim, radius;
    paintKart({ part(name, basis, paint) {
      if (name !== "faro:timon") return;
      rim = basis;
      paint({ at: (_, fn) => fn(), line: ([a]) => { radius ??= Math.hypot(...a); } });
    } }, k);
    for (const side of ["R", "L"]) {
      const [x, z, y] = hands[side];
      const v = [x - FARO.play.karts.seatBackM, y, z].map((n, i) => n - rim.p[i]);
      assert.ok(Math.abs(dot(v, rim.up)) < 1e-6);
      assert.ok(Math.abs(Math.hypot(...v) - radius) < 1e-6);
    }
  }
});
