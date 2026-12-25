// El perfil de la costa (`src/domain/coast.js`): node --test tools/test-coast.mjs
import test from "node:test"; import assert from "node:assert/strict";
import { coastProfile, MEAN_M, tideLift, waterLevel } from "../src/domain/coast.js";
const n = 100, cell = 1.6, grid = (f) => Uint8Array.from({ length: n * n }, (_, i) => f(i % n, (i / n) | 0)), col = (P, y) => P.low[y * n + 50];
test("la arena baja en diagonal hasta el agua y el fondo sigue bajando", () => {
  const P = coastProfile(grid((x, y) => (y < 30 ? 1 : y < 55 ? 2 : 0)), n, cell, () => 4);
  assert.ok(Math.abs(col(P, 31) - 4) < 0.5, "arranca a la altura de la tierra"); assert.ok(Math.abs(col(P, 54) - MEAN_M) < 0.3, "llega a la media marea");
  for (let y = 31; y < 85; y++) assert.ok(col(P, y) <= col(P, y - 1) + 1e-4, `sube en ${y}`);
  for (let y = 33; y < 53; y++) assert.ok(col(P, y - 1) - col(P, y) < 0.35, "sin escalones");
});
test("la arena entre los malecones queda baja y la marea alta la tapa; la baja la destapa", () => {
  const P = coastProfile(grid((x, y) => (y < 30 || x < 35 || x > 65 ? 10 : y < 50 ? 2 : 0)), n, cell, () => 3, () => 1);
  for (let y = 32; y < 50; y++) { assert.ok(col(P, y) < MEAN_M + tideLift(1), "se inunda"); assert.ok(col(P, y) > MEAN_M + tideLift(0), "se destapa"); }
});
test("en el Paseo la arena queda un metro bajo la acera", () => { const P = coastProfile(grid((x, y) => (y < 30 ? 10 : y < 60 ? 2 : 0)), n, cell, () => 4); assert.ok(Math.abs(col(P, 32) - 3) < 0.35); });
test("donde no hay muro la arena llega al ras de la acera", () => { const P = coastProfile(grid((x, y) => (y < 30 ? 10 : y < 60 ? 2 : 0)), n, cell, () => 4, () => 0, () => 1); assert.ok(Math.abs(col(P, 31) - 4) < 0.3); });
test("un río de los cerros va bajo su orilla, no a la cota del mar", () => { assert.ok(Math.abs(waterLevel(60) - 59.4) < 1e-6); assert.equal(waterLevel(3), MEAN_M); });
test("un mosaico entero se mide rápido", () => { const m = 572, c = Uint8Array.from({ length: m * m }, (_, i) => (i / m < 200 ? 1 : i / m < 230 ? 2 : 0)); coastProfile(c, m, cell, () => 3); const t = performance.now(); coastProfile(c, m, cell, () => 3); console.log("ms", (performance.now() - t).toFixed(1)); });
