// LA TUCA LOCA (`tuca.view3d`, `c2d/tuca.js`), sin navegador: que quepa en su canal, que nadie se golpee y que corra como agua.
import { test } from "node:test";
import assert from "node:assert/strict";
import FERIA from "../src/render/c2d/feriaAssets.json" with { type: "json" };
import { readFileSync } from "node:fs";
import { coasterTrack } from "../src/game/coasterTrack.js";
import { SEATS, advanceMotion, boardWay, put, seatFrame, steady, tucaLog } from "../src/game/feriaMotion.js";
import { isleOf } from "../src/domain/isle.js";
import { followRide } from "../src/render/cameras/rideFollow.js";

const ISLE = FERIA.iriria.view3d;
const V = FERIA.tuca.view3d, T = coasterTrack(V), { hypot, abs, max, min } = Math, C = V.coaster, low = C.points[0][2];
const lap = (each) => { const M = { ...steady(V, 0, 0), s: 0, held: true, want: 1 }; let t = 0; while (M.s < T.L && t < 120) { advanceMotion({ V, form: V.form, rM: 6 }, M, 1 / 60); t += 1 / 60; each?.(M, t); } return { M, t }; };

test("la tuca cabe en su canal en todas las curvas y no toca el fondo en la caída", () => {
  const L = V.log, K = V.trough;
  for (let i = 0; i < T.N; i++) {
    const F = tucaLog(V, { s: i / T.N * T.L });
    for (const x of [-L.lengthM / 2, -L.lengthM / 4, 0, L.lengthM / 4, L.lengthM / 2]) for (const y of [-L.halfM, L.halfM]) {
      const p = put(F, [x, y, 0]), r = T.rows.reduce((a, b) => (hypot(...b.p.map((q, k) => q - p[k])) < hypot(...a.p.map((q, k) => q - p[k])) ? b : a)), l = hypot(r.f[0], r.f[1]), d = abs((p[0] - r.p[0]) * -r.f[1] + (p[1] - r.p[1]) * r.f[0]) / l;
      assert.ok(d < K.halfM - 0.4 || r.p[2] < low + 0.05, `queda a ${(K.halfM - d).toFixed(2)} m del borde en el metro ${(i / T.N * T.L).toFixed(0)}`);
      assert.ok((p[2] - r.p[2]) * l - 0.2 > K.bottomM - 0.12, `pega en el fondo en el metro ${(i / T.N * T.L).toFixed(0)}: ${(p[2] - r.p[2]).toFixed(2)}`);
    }
  }
});
test("el muelle no se monta sobre el canal ni lo roza el tronco", async () => {
  await import("./lib/viteish.mjs"); const { cloud } = await import("./lib/solidRig.mjs"), { trough } = await import("../src/render/c2d/tuca.js"), D = V.dock, L = V.log;
  const under = cloud((R) => trough(R, V), 0.2).filter((p) => p[0] > -D.halfM && p[0] < V.gates.out[0] && p[1] > D.edgeV + 0.12 && p[1] < D.footV && p[2] < 0);
  assert.equal(under.length, 0, `tablas del canal debajo del muelle: ${under.slice(0, 3).map((p) => p.slice(0, 3).map((x) => x.toFixed(1)))}`);
  for (let s = 0; s < T.L; s += 0.1) { const F = tucaLog(V, { s }); for (const x of [-1, 0, 1]) for (const y of [-1, 1]) { const p = put(F, [x * L.lengthM / 2, y * L.halfM, 0.5]); if (p[2] < 0 && p[0] > -D.halfM && p[0] < V.gates.out[0]) assert.ok(p[1] < D.edgeV - 0.1, `el tronco roza el muelle en el metro ${s.toFixed(1)}`); } }
});
test("flota despacio, sube por la cadena, se tira rápido y la poza la frena antes de la curva", () => {
  let fast = 0, plunge = 0, splash = 0; const { M, t } = lap((M, t) => { fast = max(fast, M.v); if (M.v > 5) plunge += 1 / 60; if (M.splash != null && !splash) splash = t; });
  assert.ok(M.s >= T.L, "da la vuelta entera"); assert.ok(t > 25 && t < V.ride.cycleS, `la vuelta dura ${t.toFixed(0)} s`);
  assert.ok(fast > 11 && fast < 17, `cae a ${fast.toFixed(1)} m/s`); assert.ok(plunge > 1 && plunge < 6); assert.ok(splash > 0, "hay salpicón");
  assert.ok(T.at(T.L - 6).v < 5, `entra a la curva del andén a ${T.at(T.L - 6).v.toFixed(1)} m/s`);
  assert.ok(T.H - low > 12, "la caída es de las buenas");
});
test("a la persona más grande con afro no la toca nada en toda la vuelta: ni el techo, ni la ceiba, ni los pilotes", async () => {
  await import("./lib/viteish.mjs");
  const { biggest, seatedBody } = await import("./lib/seatedBody.mjs"), { cloud } = await import("./lib/solidRig.mjs"), { flume } = await import("../src/render/c2d/tuca.js");
  const B = Object.values(seatedBody(biggest())), box = [0, 2, 4].map((k) => min(...B.map((b) => b[k]))).concat([1, 3, 5].map((k) => max(...B.map((b) => b[k]))));
  const pts = cloud((R) => flume(R, { rM: 6, t: 0, ph: 0, V, part: "still" }), 0.35), hits = new Set();
  for (let i = 0; i < T.N; i += 2) for (const seat of V.log.seatsM.keys()) {
    const F = seatFrame("flume", V, 6, { s: i / T.N * T.L }, seat);
    for (const p of pts) { const d = [p[0] - F.p[0], p[1] - F.p[1], p[2] - F.p[2]]; if (abs(d[0]) + abs(d[1]) + abs(d[2]) > 7) continue; const q = [F.f, F.s, F.up].map((a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2]);
      if (q[2] > 0.75 && q[0] > box[0] && q[0] < box[3] && q[1] > box[1] - 0.05 && q[1] < box[4] + 0.05 && q[2] < box[5] + 0.1) hits.add(`${p[3]} en el metro ${(i / T.N * T.L).toFixed(0)}`); }
  }
  assert.deepEqual([...hits], []);
});
test("se sube y se baja por la plataforma, a ras, y el lugar que declara el mapa la deja al pie del tablado", () => {
  const world = JSON.parse(readFileSync(new URL("../src/world2d/manifest.json", import.meta.url))), A = world.attractions.find((a) => a.kind === "tuca"), ppm = world.meta.pxPerMeter;
  for (const key of ["in", "out"]) for (const i of V.log.seatsM.keys()) { const M = { s: 0 }, F = seatFrame("flume", V, 6, M, i), way = boardWay({ form: "flume", V, rM: 6, S: SEATS.flume }, F, key, 1.3, M), [a, b] = way.slice(-2); assert.ok(abs(a[2] - b[2]) < 0.25 && abs(a[0] - b[0]) < 0.1, `plaza ${i}`); }
  // el centro va sobre el tablado, que es de donde salen los altos; el tablado llega hasta donde arrancan las gradas
  const edge = (A.x - max(...world.feria[0].islet.flatMap((p) => p.filter((_, i) => i % 2 === 0 && abs(p[i + 1] - A.y) < 60 && p[i] < A.x + 3 * ppm)))) / ppm;
  assert.ok(abs(edge - V.dock.topV) < 0.4, `el canto del islote queda a ${edge.toFixed(2)} m y las gradas arrancan en ${V.dock.topV}`);
  // y es el mismo lugar que dice la isla
  const O = world.attractions.find((a) => a.kind === "iriria"), at = FERIA.iriria.view3d.isle.flume.at;
  assert.ok(hypot((A.x - O.x) / ppm - at[0], (A.y - O.y) / ppm - at[1]) < 0.4, "la isla y el mapa ponen la tuca en el mismo punto");
});
test("la cámara de afuera la sigue sin brincos, también de cabeza en la caída", () => {
  for (const yaw of [0, 1.4, Math.PI]) { const mem = {}; let was = null; lap((M) => { const F = seatFrame("flume", V, 6, M, 1), { eye } = followRide({ V, M, seat: 1, F, orbit: { yaw, pitch: 0 }, dt: 1 / 60, mem }); if (was) assert.ok(hypot(...eye.map((x, k) => x - was[k])) < max(1, M.v) / 60 * 2.4 + 0.35, `brinca en ${M.s.toFixed(0)}`); assert.ok(eye[2] > low + 0.8, `bajo el agua: ${eye[2].toFixed(1)}`); was = eye; }); }
});

test("todo queda conectado: el río llega a la laguna, la tuca flota en ella y la cascada pasa por encima del sendero", () => {
  const I = ISLE.isle, G = isleOf(ISLE), Q = I.cove.lagoon, inside = (u, v, m = 0) => hypot((u - Q.at[0]) / (Q.rM[0] - m), (v - Q.at[1]) / (Q.rM[1] - m)) < 1;
  const end = I.creek.points.at(-1), start = I.creek.points[0];
  assert.ok(inside(end[0], end[1]) && abs(end[2] - Q.waterM) < 0.02, "el río muere en la laguna, a su nivel");
  assert.ok(hypot((start[0] - I.river.end.at[0]) / I.river.end.rM[0], (start[1] - I.river.end.at[1]) / I.river.end.rM[1]) < 1.1, "y nace de la lagunita");
  I.creek.points.forEach((p, i) => { if (i) assert.ok(p[2] <= I.creek.points[i - 1][2], "el agua no sube"); });
  assert.ok(abs(low + V.trough.waterM - Q.waterM) < 0.02, "el agua del canal es la de la laguna");
  for (const r of G.flume.rows) if (r.low && inside(...r.p, 1)) assert.ok(G.height(r.p[0], r.p[1]) < low - 0.2, `la tuca roza el fondo en (${r.p.map((x) => x.toFixed(1))})`);
  // ni la ladera se mete en el canal, ni el canal en un sendero
  for (const r of G.flume.rows) if (!r.low) assert.ok(G.height(r.p[0], r.p[1]) < r.p[2] - 0.45, `la tierra tapa el canal en (${r.p.map((x) => x.toFixed(1))})`);
  let under = 0;
  for (const r of G.flume.rows) if (!r.low) for (const t of G.along(r.p[0], r.p[1], I.walk.halfM + V.trough.halfM - 0.3)) { const gap = r.p[2] - 1.4 - t.z; assert.ok(gap > 3, `el canal deja ${gap.toFixed(1)} m sobre el sendero en ${r.p.map((x) => x.toFixed(1))}`); under++; }
  for (const r of G.flume.rows) if (r.low) assert.equal(G.along(r.p[0], r.p[1], I.walk.halfM + 0.9).length, 0, `el muelle se mete en el agua de los troncos en ${r.p.map((x) => x.toFixed(1))}`);
  // se entra por arriba, desde el islote, y se sale abajo, a un sendero que llega a la isla grande
  const out = [I.flume.at[0] - V.gates.out[1], I.flume.at[1] + V.gates.out[0], V.gates.outZ], dock = G.trails.find((t) => t.id === "muelle");
  assert.ok(abs(out[2] - V.dock.hM) < 0.01 && G.along(out[0], out[1] + 0.3, I.walk.halfM).some((q) => q.q.trail === dock && abs(q.z - out[2]) < 0.1), "la salida da al muelle");
  assert.ok(G.joints.some((J) => J.arms.some((a) => a.t === dock) && J.arms.some((a) => a.t.id === "islote")), "y el muelle, al puente colgante");
  assert.ok(under > 0, "el sendero de la costa pasa por debajo");
});

test("la pista de baile está frente a la tarima, y donde baila el público se ofrece bailar", async () => {
  const { onDanceFloor, raveSpots } = await import("../src/game/rave.js"), AU = (await import("../src/content/simulation.json", { with: { type: "json" } })).default.crowds.feriaAudience;
  const dj = { x: 100, y: 50, ang: 0.7 };
  for (const p of raveSpots(dj, 40, 3.125, 40, AU)) assert.ok(onDanceFloor(dj, 40, AU, p.x, p.y));
  assert.ok(!onDanceFloor(dj, 40, AU, 100 - 60 * Math.cos(0.7), 50 - 60 * Math.sin(0.7)), "detrás del DJ no");
});

test("ni la isla ni el islote se montan sobre la plataforma, las gradas, el muelle o la tarima de salida", () => {
  const I = ISLE.isle, G = isleOf(ISLE), D = V.dock, [a0, b0] = I.flume.at;
  for (let b = D.topV; b > D.edgeV; b -= 0.2) for (let a = -D.halfM; a < V.gates.out[0]; a += 0.4) {
    if (a > D.halfM && b > D.footV) continue;
    const z = b < D.footV ? D.hM : D.hM * (D.topV - b) / (D.topV - D.footV), h = G.height(a0 - b, b0 + a); assert.ok(h < z - 0.05, `el suelo tapa las tablas en (${a.toFixed(1)}, ${b.toFixed(1)}): ${h.toFixed(2)} contra ${z.toFixed(2)}`);
  }
});
