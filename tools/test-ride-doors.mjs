// LAS PUERTAS DE LOS JUEGOS: nadie atraviesa una hoja abierta al subir ni al bajar. Se dibuja cada puerta y portón con el pintor del
// juego, abiertos, y se camina el mismo recorrido de cada plaza (`boardWay`) midiendo a cuánto le pasa cada hoja a la altura del cuerpo.
import "./lib/viteish.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { cloud } from "./lib/solidRig.mjs";
const { default: FERIA } = await import("../src/render/c2d/feriaAssets.json", { with: { type: "json" } });
const { FERIA_FORMS } = await import("../src/render/c2d/feriaRigs.js"), { rideLeaves } = await import("../src/render/c2d/feriaGates.js");
const { piece } = await import("../src/render/c2d/rigPiece.js"), { gatesOf } = await import("../src/game/feriaGates.js");
const { SEATS, boardWay, seatCount, seatFrame, setDoor, steady } = await import("../src/game/feriaMotion.js"), { cabinS, cableLoop } = await import("../src/game/cableway.js");
const RADII = { rueda: 8.96, martillo: 6.72, tagada: 7.68, pulpo: 7.68, sillas: 6.72, barco: 7.68, iriria: 6.08, carrusel: 6.72, tazas: 7.04, chocones: 32, teleferico: 3.2, tuca: 6 };
const CLEAR = 0.29, BODY = 0.795, nil = () => {};
const mute = { C: [0, 0, 1e6], ppm: 1, shadow: false, flush: nil, ink: (k) => k, faces: () => false, ground: (u, v) => [u, v], at: (z, f) => f(), circle: () => [] };
for (const k of ["poly", "glowPoly", "line", "glowLine", "obox", "box", "ball", "dot", "glow", "puff", "water", "text", "panel", "wheel", "soft"]) mute[k] = nil;

for (const [kind, rM] of Object.entries(RADII)) test(`${kind}: se sube y se baja sin atravesar las puertas`, () => {
  const V = FERIA[kind].view3d, S = SEATS[V.form], ride = { form: V.form, V, rM, S }, n = seatCount(V.form, V), clouds = new Map();
  const leaves = (M) => { const L = []; const R = { ...mute, part: (name, F, p) => { if (/puerta|porton|hoja|portillo/.test(name)) L.push([name, F, p]); } }; rideLeaves(R, V, M); FERIA_FORMS[V.form](R, { V, M, rM, t: 0, ph: 0, A: {}, part: "live", crew: null }); return L; };
  // La plataforma del Pulpo se comparte entre todas las cabinas. Medir
  // cada parada con los brazos abajo y el ancho completo del avatar.
  const seats = kind === "pulpo" ? Array.from({ length: n }, (_, i) => i) : new Set([0, 1, n >> 1, n - 1]);
  for (const key of ["in", "out"]) for (const i of seats) {
    const M = { ...steady(V, 0, 0), power: 0, th: 0, w: 0, v: 0, docked: true, seats: {}, gates: { in: { k: 0 }, out: { k: 0 }, isle: { k: 0 } }, doors: {}, car: { u: 0, v: 0, ang: 0 } }, G = gatesOf(V);
    if (V.coaster) M.s = V.coaster.dockM;
    if (S.dock != null && S.angle) M.spin = (S.dock === "rim" ? G[key].a : S.dock) - S.angle(V, i, rM);
    if (V.line) { M.line = 0; M.line = cableLoop(V).docks[0] - cabinS(V, M, i >> 1); }
    // en una tanda se abren todas a la vez: tampoco se topa con la del vecino
    for (const s of S.steps || S.line || S.drive || S.dock === "rim" ? [i] : Array.from({ length: n }, (_, s) => s)) setDoor(ride, M, key, s);
    const shut = leaves(M).map((l) => JSON.stringify(l[1])); for (const d of [...Object.values(M.doors), ...Object.values(M.gates)]) d.k = 1;
    const way = boardWay(ride, seatFrame(V.form, V, rM, M, i), key, 1.25, M);
    leaves(M).forEach(([name, F, p], q) => {
      if (JSON.stringify(F) === shut[q]) return;
      const id = name + JSON.stringify(F); if (!clouds.has(id)) clouds.set(id, cloud((R) => piece({ ...R, part: undefined }, name, F, p), 0.12)); const pts = clouds.get(id);
      for (let k = 1; k < way.length; k++) for (let t = 0; t <= 1; t += 0.1) {
        const w = way[k].map((x, j) => way[k - 1][j] + (x - way[k - 1][j]) * t);
        for (const o of pts) { const z = o[2] - w[2]; if (z < 0.25 || z > 1.9) continue; const d = Math.hypot(o[0] - w[0], o[1] - w[1]); assert.ok(d > (kind === "pulpo" ? BODY : CLEAR), `${key}, plaza ${i}: ${name} le pasa a ${d.toFixed(2)} m en [${w.map((x) => x.toFixed(1))}]`); }
      }
    });
  }
});
