// EL RITMO de la escena 3D (`src/render/three/pace.js`): baja la nitidez sólo si la tarjeta no alcanza, y no se queda subiendo y bajando.
import test from "node:test";
import assert from "node:assert/strict";
import { createPace } from "../src/render/three/pace.js";
import EFFECTS from "../src/assets/effects.json" with { type: "json" };
const T = EFFECTS.view3d.pace, run = (P, s, gap, cpu = 5) => { for (let t = 0; t < s; t += (typeof gap === "function" ? gap(P.k) : gap) / 1000) P.tick(typeof gap === "function" ? gap(P.k) : gap, cpu, 16.7); return P.k; };
test("a 60 cuadros no toca nada", () => assert.equal(run(createPace(T), 60, 16.7), 1));
test("si la tarjeta no alcanza, baja; si lo lento es el cálculo, no", () => { assert.ok(run(createPace(T), 10, 40) < 1); assert.equal(run(createPace(T), 10, 40, 36), 1); });
test("una pausa o una carga no cuentan", () => assert.equal(run(createPace(T), 60, 900), 1));
test("al aliviarse vuelve a subir", () => { const P = createPace(T); run(P, 10, 40); assert.equal(run(P, 400, 16.7), 1); });
test("si arriba no cabe, no se queda subiendo y bajando", () => {
  const P = createPace(T); let was = 1, turns = 0; for (let t = 0; t < 600; t += 0.02) { const k = P.tick(P.k > 0.9 ? 30 : 16.7, 5, 16.7); if (k !== was) { was = k; turns++; } }
  assert.ok(turns < 14, `cambió ${turns} veces en diez minutos`);
});
