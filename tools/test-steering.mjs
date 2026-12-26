// LAS MANOS EN LO QUE MANEJAN (`src/domain/steering.js`): cada mano cae en el aro o en el puño, con el pulgar a lo largo, y todo
// vehículo de tierra con chofer dice qué agarra. `node --test tools/test-steering.mjs`
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { barGrips, toReach, wheelGrips, wheelLines } from "../src/domain/steering.js";
const read = (f) => JSON.parse(readFileSync(new URL(`../src/assets/${f}`, import.meta.url)));
const V = read("vehicles.json").vehicles, T = read("actors.json").actors.traffic.kinds, W = { rM: 0.2, tubeM: 0.04, tiltDeg: 30 };
const len = (v) => Math.hypot(...v), sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);

test("las manos van en el aro, cada una de su lado, aunque se gire", () => {
  for (const turn of [-1.2, -0.5, 0, 0.5, 1.2]) {
    const c = [1, 0.3, 1.1], g = wheelGrips(c, W, turn);
    for (const [s, k] of [["R", 1], ["L", -1]]) {
      const arm = sub(g[s], c); assert.ok(Math.abs(len(arm) - W.rM) < 1e-9); assert.ok(arm[1] * k > 0, `${s} con ${turn}`);
      assert.ok(Math.abs(dot(arm, g.hold[s].along)) / len(g.hold[s].along) < 1e-2 * W.rM, "el pulgar va a lo largo del aro");
    }
    assert.ok(wheelLines(c, W, turn).rim.every((p) => Math.abs(len(sub(p, c)) - W.rM) < 1e-9));
  }
  assert.ok(wheelGrips([0, 0, 0], W, 0.5).R[2] < wheelGrips([0, 0, 0], W).R[2], "a la derecha, la mano derecha baja");
});
test("en el manubrio, las dos en espejo y con el pulgar hacia adentro", () => {
  const g = toReach(barGrips([[0.1, 0.5, 1], [0.2, 0.4, 1.05]], 0.03), [0, 0, 0.2]);
  assert.deepEqual(g.R.map((v, i) => (i === 2 ? -v : v)), g.L); assert.ok(g.hold.R.along[2] < 0 && g.hold.L.along[2] > 0);
});
test("todo vehículo de tierra dice qué agarra quien lo maneja", () => {
  for (const [key, v] of [...Object.entries(V).filter(([, v]) => v.realM), ...Object.entries(T)]) if (v.driver) assert.ok(v.driver.bar || v.driver.wheel, key);
});
