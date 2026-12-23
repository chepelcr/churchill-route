// LAS GAVIOTAS (`src/game/gulls.js`): que vuelen sin saltos, que la bandada se levante y se vuelva a posar, y que el ataque se
// pueda esquivar. `node --test tools/test-gulls.mjs`
import test from "node:test";
import assert from "node:assert/strict";
import STAGES from "../content/world/stages.json" with { type: "json" };
import { advanceFlock, advanceLoner, advanceRaid, diveMark, newFlock, newLoner, newRaid, raidPlan, scaleGulls } from "../src/game/gulls.js";

const DT = 1 / 60, ppm = 3.125; scaleGulls(ppm);
const smoothly = (b, was, max, what) => { if (was) assert.ok(Math.hypot(b.x - was[0], b.y - was[1]) / ppm / DT < max && Math.abs(b.z - was[2]) / DT < max, `${what}: brinca`); return [b.x, b.y, b.z]; };
const run = (path, plan, seconds) => {
  const raid = newRaid(), n = { dives: 0, hits: 0, misses: 0 }, last = new Map(); let p = path(0);
  for (let t = 0; t < seconds; t += DT) {
    const q = path(t + DT); p = { x: q.x, y: q.y, vx: (q.x - p.x) / DT, vy: (q.y - p.y) / DT };
    advanceRaid(raid, p, typeof plan === "function" ? plan(raid, t) : plan, DT, { dive: () => n.dives++, hit: () => n.hits++, miss: () => n.misses++ });
    for (const b of raid.birds) { assert.ok([b.x, b.y, b.z, b.ang, b.pitch].every(Number.isFinite)); last.set(b, smoothly(b, last.get(b), 75, "la que ataca")); assert.ok(b.z > 0.5, "se mete en el suelo"); const m = diveMark(b); if (m) assert.ok(m.k > 0 && m.k <= 1); }
  }
  return { ...n, raid };
};

test("la suelta se queda por su sitio, y siempre en el aire", () => {
  for (let i = 0; i < 20; i++) { const b = newLoner(0, 0); let was = null; for (let t = 0; t < 60; t += DT) { advanceLoner(b, DT); was = smoothly(b, was, 14, "la suelta"); assert.ok(b.z > 2); assert.ok(Math.hypot(b.x, b.y) / ppm < 110, "se fue"); } }
});
test("la bandada se levanta cuando algo se arrima, y se vuelve a posar", () => {
  for (let i = 0; i < 12; i++) {
    const F = newFlock(0, 0), was = new Map(); let near = 0, up = 0;
    assert.ok(F.birds.every((b) => b.mode === "stand"));
    for (let t = 0; t < 40; t += DT) {
      advanceFlock(F, DT, () => near, () => { near = 1e9; return { x: 60 * ppm, y: 0 }; });
      up = Math.max(up, F.birds.filter((b) => b.z > 3).length); for (const b of F.birds) was.set(b, smoothly(b, was.get(b), 40, "la de la bandada"));
    }
    assert.equal(up, F.birds.length, "vuelan todas"); assert.ok(F.birds.every((b) => b.mode === "stand" && b.z === 0 && Math.hypot(b.x - 60 * ppm, b.y) <= F.r + 1), "quedan posadas en el sitio nuevo");
  }
});
test("la que se tira acierta a quien no se mueve de su línea, y se esquiva doblando o frenando", () => {
  const V = 17 * ppm, plan = { birds: 4, everyS: 2.4 };
  const straight = run((t) => ({ x: V * t, y: 0 }), plan, 60), still = run(() => ({ x: 0, y: 0 }), plan, 60);
  assert.ok(straight.dives > 12, `sólo ${straight.dives} picadas`); assert.ok(straight.hits / straight.dives > 0.8, `derecho: ${straight.hits}/${straight.dives}`); assert.ok(still.hits / still.dives > 0.9, "parado");
  // zigzag de una calle a la otra, y a los frenazos
  const zig = run((t) => ({ x: V * t * 0.8, y: Math.sin(t * 1.7) * 9 * ppm }), plan, 60), brake = run((t) => ({ x: V * (t * 0.6 + Math.sin(t * 1.9) * 0.3), y: 0 }), plan, 60);
  assert.ok(zig.hits / zig.dives < 0.5, `zigzag: ${zig.hits}/${zig.dives}`); assert.ok(brake.hits / brake.dives < 0.6, `frenando: ${brake.hits}/${brake.dives}`);
});
test("Las Playitas va de menos a más, y en Recorrer y Arcade llegan y se van", () => {
  const s4 = STAGES.stages.find((s) => s.id === "s4"), H = s4.hazards.gullRaid;
  assert.equal(H.birds.length, s4.targetDeliveries); assert.equal(H.everyS.length, s4.targetDeliveries);
  for (let i = 1; i < H.birds.length; i++) assert.ok(H.birds[i] >= H.birds[i - 1] && H.everyS[i] <= H.everyS[i - 1]);
  const counts = H.birds.map((_, d) => run(() => ({ x: 0, y: 0 }), (raid) => raidPlan(raid, { hazard: H, deliveries: d, dt: DT }), 40).dives);
  assert.ok(counts.at(-1) > counts[0] * 2, `picadas por entrega: ${counts}`);
  for (const mode of ["explore", "arcade"]) {
    let here = 0, gone = 0; const r = run(() => ({ x: 0, y: 0 }), (raid) => { const p = raidPlan(raid, { mode, dt: DT }); if (raid.birds.length) here++; else gone++; return p; }, 900);
    assert.ok(here > 60 && gone > 60 && r.dives > 4, `${mode}: ${here}/${gone}, ${r.dives} picadas`);
  }
  assert.equal(raidPlan(newRaid(), { mode: "tutorial", dt: DT }), null);
});
