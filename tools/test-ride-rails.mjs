// LAS BARANDAS DE LOS JUEGOS: el camino de subir y el de bajar no se meten en ninguna, y toda baranda a la altura del cuerpo queda
// adentro del choque del juego, así que nadie que camine suelto la atraviesa. Se miden las que dibuja el pintor de verdad.
import "./lib/viteish.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const { default: FERIA } = await import("../src/render/c2d/feriaAssets.json", { with: { type: "json" } });
const { rideGates } = await import("../src/render/c2d/feriaGates.js"), { stationRails } = await import("../src/render/c2d/iriria.js");
const { SEATS, boardWay, seatCount, seatFrame, steady } = await import("../src/game/feriaMotion.js"), { cabinS, cableLoop } = await import("../src/game/cableway.js"), { gatesOf } = await import("../src/game/feriaGates.js");
const { attractionContact } = await import("../src/game/attractionContact.js");
const RADII = { rueda: 8.96, martillo: 6.72, tagada: 7.68, pulpo: 7.68, sillas: 6.72, barco: 7.68, iriria: 6.08, carrusel: 6.72, tazas: 7.04, chocones: 32, teleferico: 3.2, tuca: 6 };
const nil = () => {}, BODY = 0.24;
export const railsOf = (V) => {
  const out = [], R = { shadow: false, C: [0, 0, 1e6], ppm: 1, flush: nil, ink: (k) => k, faces: () => false, ground: (u, v) => [u, v], circle: () => [], at: (z, f) => f(), part: undefined, line: (pts, w) => { for (let i = 1; i < pts.length; i++) if (w <= 0.13) out.push([pts[i - 1], pts[i]]); } };
  for (const k of ["poly", "glowPoly", "glowLine", "obox", "box", "ball", "dot", "glow", "puff", "text", "panel", "wheel", "soft", "water", "skin"]) R[k] = nil;
  rideGates(R, V); if (V.form === "iriria" || V.coaster && V.landing?.bridge) stationRails(R, V);
  return out;
};
for (const [kind, rM] of Object.entries(RADII)) test(`${kind}: nadie se mete en las barandas`, () => {
  const V = FERIA[kind].view3d, S = SEATS[V.form], ride = { form: V.form, V, rM, S }, n = seatCount(V.form, V), bars = [], bad = new Map();
  for (const [a, b] of railsOf(V)) { const k = Math.max(1, Math.ceil(Math.hypot(...a.map((x, i) => x - b[i])) / 0.1)); for (let i = 0; i <= k; i++) bars.push(a.map((x, j) => x + (b[j] - x) * i / k)); }
  assert.ok(bars.length, "sin barandas");
  for (const key of ["in", "out"]) for (const i of new Set([0, 1, n >> 1, n - 1])) {
    const M = { ...steady(V, 0, 0), th: 0, w: 0, v: 0, docked: true, seats: {}, gates: { in: { k: 1 }, out: { k: 1 }, isle: { k: 1 } }, doors: {}, car: { u: 0, v: 0, ang: 0 } }, G = gatesOf(V);
    if (V.coaster) M.s = V.coaster.dockM;
    if (S.dock != null && S.angle) M.spin = (S.dock === "rim" ? G[key].a : S.dock) - S.angle(V, i, rM);
    if (V.line) { M.line = 0; M.line = cableLoop(V).docks[0] - cabinS(V, M, i >> 1); }
    const way = boardWay(ride, seatFrame(V.form, V, rM, M, i), key, 1.25, M);
    for (let k = 1; k < way.length; k++) for (let t = 0; t <= 1; t += 0.05) {
      const w = way[k].map((x, j) => way[k - 1][j] + (x - way[k - 1][j]) * t);
      for (const o of bars) { const z = o[2] - w[2]; if (z < 0.35 || z > 1.7) continue; const d = Math.hypot(o[0] - w[0], o[1] - w[1]); if (d < BODY && !(bad.get(key + i)?.d <= d)) bad.set(key + i, { d, w: w.map((x) => +x.toFixed(2)), o: o.map((x) => +x.toFixed(2)) }); }
    }
  }
  assert.deepEqual([...bad], [], "el camino se mete en una baranda");
  // en el marco del juego: con rumbo contrario al del arte y sin correrlo, el choque se pregunta en metros
  const F = FERIA[kind], turn = { "+x": 0, "+y": -Math.PI / 2, "-x": Math.PI, "-y": Math.PI / 2 }[F.facing || "+x"], A = { kind, x: 0, y: 0, r: rM, ang: -turn };
  const o0 = (V.originK || [0, 0]).map((k) => k * rM), // (un portón que da al sendero de la isla está a otro alto: lo que le queda por encima de la cabeza no estorba, y sus postes van afuera del sendero)
    loose = bars.filter((o) => o[2] - (V.gates.isle && o[0] > 8 ? V.gates.outZ ?? 0 : 0) < 1.9 && !attractionContact(A, { x: o[0] + o0[0], y: o[1] + o0[1] }, 0.3, 1));
  assert.deepEqual(loose.slice(0, 4).map((o) => o.map((x) => +x.toFixed(2))), [], `${loose.length} puntos de baranda fuera del choque`);
});
