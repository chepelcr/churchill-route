// LAS CÁMARAS DE LA FUNCIÓN DE AÑO NUEVO: paso parejo dentro de cada toma —ni se pega ni pega brincos—, cortes en el compás y la última
// quieta para leer el saludo. `node --test tools/test-show-camera.mjs`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { shotAt } from "../src/render/cameras/shots.js";

const SHOW = JSON.parse(readFileSync(new URL("../src/content/simulation.json", import.meta.url))).newYearShow, A = SHOW.acts.faro, DT = 1 / 60;
const pose = (t) => shotAt(A.shots, t, A.toS), step = (p, q) => Math.hypot(...[0, 1, 2].map((i) => q[i] - p[i])) / DT;
const gaze = (p) => { const d = [0, 1, 2].map((i) => p[i + 3] - p[i]), m = Math.hypot(...d); return d.map((x) => x / m); };
const turn = (p, q) => { const a = gaze(p), b = gaze(q); return Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180 / Math.PI / DT; };

test("cada toma va a paso parejo, despacio y sin dar tirones", () => {
  A.shots.forEach((s, i) => {
    const to = A.shots[i + 1]?.from ?? A.toS, even = to - (to - s.from) * (s.settle || 0), v = [], w = [];
    for (let t = s.from; t + DT < even; t += DT) { v.push(step(pose(t), pose(t + DT))); w.push(turn(pose(t), pose(t + DT))); }
    assert.ok(Math.max(...v) / Math.min(...v) < 1.35, `toma ${i}: de ${Math.min(...v).toFixed(1)} a ${Math.max(...v).toFixed(1)} m/s`);
    for (let k = 1; k < v.length; k++) assert.ok(Math.abs(v[k] - v[k - 1]) / DT < 3, `toma ${i}: un tirón en ${(s.from + k * DT).toFixed(2)} s`);
    assert.ok(Math.max(...v) < 10 && Math.max(...w) < 22, `toma ${i}: muy rápida, ${Math.max(...v).toFixed(1)} m/s y ${Math.max(...w).toFixed(0)}°/s`);
  });
});
test("los cortes caen en el compás y la última se queda quieta", () => {
  for (const s of A.shots.slice(1)) assert.ok(Math.abs((s.from - 0.56) / 1.5 - Math.round((s.from - 0.56) / 1.5)) < 1e-6, `${s.from}`);
  let was = Infinity;
  for (let t = A.toS - 2; t < A.toS + 3; t += DT) { const v = step(pose(t), pose(t + DT)); assert.ok(v <= was + 0.02, `vuelve a arrancar en ${t.toFixed(2)}`); was = v; }
  assert.equal(step(pose(A.toS + 0.1), pose(A.toS + 1)), 0);
});
