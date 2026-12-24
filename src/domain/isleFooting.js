// DÓNDE SE PARA QUIEN CAMINA LA ISLA, sin navegador y en metros de la isla: lo que se atraviesa y lo que no. `game/isleWalk.js` le pone
// el mundo; `tools/test-isle.mjs` la recorre entera por los pisos de verdad.
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import { flumePosts, forest, garden, inTree, isleOf, postHits, signsOf, speakers } from "./isle.js";

const V = FERIA.iriria.view3d, I = V.isle, { hypot, floor } = Math;

// por la puerta de salida de la Tuca Loca se sale, no se entra: a pie, su portón está cerrado
const exitBar = () => { const { out, outZ } = FERIA.tuca.view3d.gates, [u, v] = I.flume.at; return [-1, 0, 1].map((e) => [u - out[1] + e * 0.8, v + out[0] - 0.3, 0.45, outZ]); };
// los troncos, las piedras, los animales y lo construido: círculos [u, v, radio, alto del pie]
let solids = null;
const C = 4;
export function solidsNear(u, v) {
  if (!solids) {
    solids = new Map(); const G = isleOf(V), all = [];
    for (const q of forest(V)) all.push([q.o[0], q.o[1], q.r + 1, q.o[2], q]);
    for (const [a, b, r] of [...I.stones, ...I.islet.rocks]) all.push([a, b, r * 0.8, G.height(a, b)]);
    all.push(...I.hollow.pieces.map(([a, b, k]) => [a, b, k * 0.85, I.hollow.floorM]), [...I.house.at, I.house.rM + 0.2, I.house.floorM], [...I.campfire.at, I.campfire.rM + 0.2, G.height(...I.campfire.at)], [...I.hollow.relic.at, 1.5, I.hollow.relic.zM], ...flumePosts(V).flatMap((q) => q.feet.filter(Boolean).map((p) => [p[0], p[1], 0.3, G.height(p[0], p[1])])), ...speakers(V).map((q) => [q.p[0], q.p[1], 0.45, q.p[2]]), ...exitBar(), ...signsOf(V).flatMap((q) => [-1, 0, 1].map((e) => [q.p[0] + q.f[0] * e, q.p[1] + q.f[1] * e, 0.3, q.p[2]])), ...garden(V).map((q) => [q.o[0], q.o[1], q.r + 1, q.o[2], q]), [...I.spring.at, I.spring.rM[1], I.spring.zM]);
    for (const q of all) for (let a = floor((q[0] - q[2] - 1) / C); a <= floor((q[0] + q[2] + 1) / C); a++) for (let b = floor((q[1] - q[2] - 1) / C); b <= floor((q[1] + q[2] + 1) / C); b++) { const k = a * 1000 + b; (solids.get(k) || solids.set(k, []).get(k)).push(q); }
  }
  return solids.get(floor(u / C) * 1000 + floor(v / C)) || [];
}

/** ¿Se puede pisar (u, v) con los pies cerca de `z`? `body`: medio cuerpo; `gap`: a cuánto de una baranda queda el centro. */
export function standsAt(u, v, z, body, gap) {
  const G = isleOf(V), f = G.floorAt(u, v, z), path = G.onTrail(u, v, -body * 0.4).some((q) => Math.abs(q.z - f) < 0.6);
  // el agua no se pisa; la vía tampoco (por debajo de ella, sólo donde cabe una persona)
  if (!path && (f < I.landM - 0.6 && !G.onCove(u, v) && !G.yards().inYard(u, v) || G.flume.near(u, v, 2.4).some((q) => q.z - f < 3.2 && q.z - f > -1.5) || G.near(u, v, 1.7).some((q) => q.z - f < 3 && q.z - f > -1.5))) return false;
  // una ladera muy parada no se sube: hay que buscar el sendero
  if (!path && Math.abs(f - G.height(u, v)) < 0.05 && hypot(...G.slope(u, v)) > I.climbK) return false;
  if (path && G.near(u, v, 1.3).some((q) => q.z - f < 2 && q.z - f > -0.6)) return false;
  if (G.railAt(u, v, f, gap)) return false;
  if (postHits(V, u, v, f)) return false;
  // por donde pasan las góndolas a ras del suelo, no
  const O = G.cableNear(u, v, 2.7 + body); if (O && O.q.kind === "air" && O.q.p[2] - f < 2.4 && f - O.q.p[2] < 3.4) return false;
  return !solidsNear(u, v).some((s) => s[4] ? !path && inTree(V, s[4], u, v, f) : Math.abs(s[3] - f) < 2.2 && hypot(u - s[0], v - s[1]) < s[2] + body * (path ? 0.4 : 1));
}
