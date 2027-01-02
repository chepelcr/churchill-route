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
// la persona más ancha —alta, gruesa y con afro, con los brazos al lado— ocupa 0,8 m a cada lado del centro (`avatar3d`, medida sobre el modelo tallado); hacia adelante, `DEEP`
const nil = () => {}, BODY = 0.795, DEEP = 0.35;
export const railsOf = (V) => {
  const out = [], R = { shadow: false, C: [0, 0, 1e6], ppm: 1, flush: nil, ink: (k) => k, faces: () => false, ground: (u, v) => [u, v], circle: () => [], at: (z, f) => f(), part: undefined, line: (pts, w) => { for (let i = 1; i < pts.length; i++) if (w <= 0.13 || Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) < 0.05) out.push(Object.assign([pts[i - 1], pts[i]], { post: w > 0.13 })); } };
  for (const k of ["poly", "glowPoly", "glowLine", "obox", "box", "ball", "dot", "glow", "puff", "text", "panel", "wheel", "soft", "water", "skin"]) R[k] = nil;
  rideGates(R, V); if (V.form === "iriria" || V.coaster && V.landing?.bridge) stationRails(R, V);
  return out;
};
for (const [kind, rM] of Object.entries(RADII)) test(`${kind}: nadie se mete en las barandas`, () => {
  const V = FERIA[kind].view3d, S = SEATS[V.form], ride = { form: V.form, V, rM, S }, n = seatCount(V.form, V), bars = [], bad = new Map();
  for (const rail of railsOf(V)) { const [a, b] = rail; const k = Math.max(1, Math.ceil(Math.hypot(...a.map((x, i) => x - b[i])) / 0.1)); for (let i = 0; i <= k; i++) bars.push(Object.assign(a.map((x, j) => x + (b[j] - x) * i / k), { post: rail.post })); }
  assert.ok(bars.length, "sin barandas");
  for (const key of ["in", "out"]) for (const i of new Set([0, 1, n >> 1, n - 1])) {
    const M = { ...steady(V, 0, 0), th: 0, w: 0, v: 0, docked: true, seats: {}, gates: { in: { k: 1 }, out: { k: 1 }, isle: { k: 1 } }, doors: {}, car: { u: 0, v: 0, ang: 0 } }, G = gatesOf(V);
    if (V.coaster) M.s = V.coaster.dockM;
    if (S.dock != null && S.angle) M.spin = (S.dock === "rim" ? G[key].a : S.dock) - S.angle(V, i, rM);
    if (V.line) { M.line = 0; M.line = cableLoop(V).docks[0] - cabinS(V, M, i >> 1); }
    const way = boardWay(ride, seatFrame(V.form, V, rM, M, i), key, 1.25, M);
    for (let k = 1; k < way.length; k++) { const l = Math.hypot(way[k][0] - way[k - 1][0], way[k][1] - way[k - 1][1]) || 1, f = [(way[k][0] - way[k - 1][0]) / l, (way[k][1] - way[k - 1][1]) / l]; for (let t = 0; t <= 1; t += 0.05) {
      const w = way[k].map((x, j) => way[k - 1][j] + (x - way[k - 1][j]) * t);
      for (const o of bars) { const z = o[2] - w[2]; if (z < 0.35 || z > 1.7) continue; const x = o[0] - w[0], y = o[1] - w[1], d = Math.abs(x * f[1] - y * f[0]); if (d < BODY && Math.abs(x * f[0] + y * f[1]) < DEEP && !(bad.get(key + i)?.d <= d)) bad.set(key + i, { d: +d.toFixed(2), w: w.map((x) => +x.toFixed(2)), o: o.map((x) => +x.toFixed(2)) }); }
    } }
  }
  assert.deepEqual([...bad], [], "el camino se mete en una baranda");
  // en el marco del juego: con rumbo contrario al del arte y sin correrlo, el choque se pregunta en metros
  const F = FERIA[kind], turn = { "+x": 0, "+y": -Math.PI / 2, "-x": Math.PI, "-y": Math.PI / 2 }[F.facing || "+x"], A = { kind, x: 0, y: 0, r: rM, ang: -turn };
  const o0 = (V.originK || [0, 0]).map((k) => k * rM), // (un portón que da al sendero de la isla está a otro alto: lo que le queda por encima de la cabeza no estorba, y sus postes van afuera del sendero)
    loose = bars.filter((o) => !o.post && o[2] - (V.gates.isle && o[0] > 8 ? V.gates.outZ ?? 0 : 0) < 1.9 && !attractionContact(A, { x: o[0] + o0[0], y: o[1] + o0[1] }, 0.3, 1));
  assert.deepEqual(loose.slice(0, 4).map((o) => o.map((x) => +x.toFixed(2))), [], `${loose.length} puntos de baranda fuera del choque`);
});

// LA MONTAÑA RUSA: del lado de la SALIDA la cerca va recta, sin mover la puerta, hasta la mitad del costado, y de ahí en diagonal hasta la baranda
// del tablado, por fuera de la vía que va llegando; atrás no hay otra, que la cierra esa baranda.
test("iriria: la cerca llega a la baranda del tablado por los dos lados, y atrás no va ninguna", async () => {
  const V = FERIA.iriria.view3d, { yardM: Y, backAt: [from, to], out, rectM } = V.gates, { yardRuns } = await import("../src/game/feriaGates.js"), { coasterTrack } = await import("../src/game/coasterTrack.js");
  const { default: WORLD } = await import("../src/world2d/manifest.json", { with: { type: "json" } }), { default: MATERIALS } = await import("../src/assets/materials.json", { with: { type: "json" } }), { default: UNITS } = await import("../src/assets/world-units.json", { with: { type: "json" } });
  const A = WORLD.attractions.find((a) => a.kind === "iriria"), ppm = WORLD.meta?.geo?.px_per_m || UNITS.pxPerM || 3.125, ring = WORLD.feria[0].polys[0], edge = [];
  for (let i = 0; i < ring.length; i += 2) edge.push([(ring[i] - A.x) / ppm, (ring[i + 1] - A.y) / ppm]);
  const off = ([u, v], a, b) => { const e = [b[0] - a[0], b[1] - a[1]], k = Math.max(0, Math.min(1, ((u - a[0]) * e[0] + (v - a[1]) * e[1]) / (e[0] ** 2 + e[1] ** 2))); return Math.hypot(u - a[0] - e[0] * k, v - a[1] - e[1] * k); };
  const toEdge = (p) => Math.min(...edge.map((a, i) => off(p, a, edge[(i + 1) % edge.length])));
  // los dos cabos tocan la baranda de la orilla, que va `insetM` adentro del canto
  for (const k of [from, to]) assert.ok(Math.abs(toEdge(Y[k]) - MATERIALS.feria.deck.rail3d.insetM) < 0.12, `la esquina ${k} queda a ${toEdge(Y[k]).toFixed(2)} m del canto`);
  // atrás, entre esos dos cabos, ni un tramo dibujado
  const runs = yardRuns(V), drawn = railsOf(V).filter(([a, b]) => Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.2 && a[2] > 0.4 && a[2] <= 1.05 && b[2] === a[2]);
  for (const [a, b] of drawn) { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; for (let i = from; i < to; i++) assert.ok(off(m, Y[i], Y[i + 1]) > 0.15, `baranda atrás, en ${m.map((x) => x.toFixed(1))}`); }
  // la puerta de salida sigue en su sitio, en el tramo recto; la diagonal nace pasada la mitad del costado
  const side = runs.find((r) => Math.abs(r.at(-1)[0] - out[0]) < 0.01 && r.at(-1)[1] < 0), turn = side.at(-2);
  assert.ok(side && turn[0] === rectM[0] && turn[1] >= (rectM[1] + rectM[3]) / 2 - 0.1, "la diagonal empieza antes de la mitad del costado");
  // el tren que llega pasa por dentro, con aire a los lados
  const T = coasterTrack(V); let least = Infinity; for (let s = 0; s < T.L; s += 0.5) { const p = T.at(s).p; if (p[0] < -8 && p[0] > -26 && p[1] > -2 && p[1] < 9 && p[2] < 2.6) least = Math.min(least, off(p, turn, Y[to]), off(p, [rectM[0], out[1]], turn)); }
  assert.ok(least > 1.1 && least < 20, `el tren pasa a ${least.toFixed(2)} m de la baranda`);
});
