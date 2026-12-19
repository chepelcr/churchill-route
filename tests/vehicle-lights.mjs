// node --test tests/vehicle-lights.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { vehicleEffects } from "../src/game/vehicles.js";
import { paintHeadlights } from "../src/render/c2d/systemShapes.js";

for (const [key, front, rear] of [
  ["bici", 1, 1], ["scooter", 1, 1], ["tuktuk", 1, 2], ["jeep", 2, 2], ["panga", 2, 2],
]) {
  test(`${key}: ${front} adelante y ${rear} atrás`, () => {
    const cones = [], headlights = [], tails = [];
    const ctx = {
      createLinearGradient: () => ({ addColorStop() {} }),
      beginPath() {}, lineTo() {}, closePath() {}, fill() {},
      moveTo(x, y) { cones.push(y); },
      arc(x, y) { (x > 0 ? headlights : tails).push(y); },
    };
    const { cfg } = vehicleEffects(key).find(f => f.id === "headlights");
    paintHeadlights(ctx, 20, 10, cfg);
    const expected = n => n === 1 ? [0] : [-5.5, 5.5];
    assert.deepEqual(headlights, expected(front));
    assert.deepEqual(cones, headlights);
    assert.deepEqual(tails, expected(rear));
  });
}
