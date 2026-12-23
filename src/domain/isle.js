// LA ISLA DE LA MONTAÑA RUSA — su terreno, calculado de unas cuantas lomas, un acantilado, una laguna y un río, y de la VÍA:
// donde pasa el tren el suelo se le aparta, y donde el cerro le queda bien encima es una CUEVA. Puro, en metros del juego
// ([u, v] en planta, alto sobre el tablado). Todo sale de `feriaAssets.json → iriria.view3d.isle`.
import { hash01 } from "../render/c2d/primitives.js";
import { coasterTrack } from "../game/coasterTrack.js";

const { hypot, max, min, round, floor } = Math;
const ease = (k) => { k = max(0, min(1, k)); return k * k * (3 - 2 * k); };
const cache = new WeakMap();
/** De un punto a una polilínea, en planta. */
function away(u, v, pts) {
  let best = 1e9;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = pts[i], du = pts[i + 1][0] - a, dv = pts[i + 1][1] - b, k = max(0, min(1, ((u - a) * du + (v - b) * dv) / (du * du + dv * dv)));
    best = min(best, hypot(u - a - du * k, v - b - dv * k));
  }
  return best;
}

/** { raw, height, near, caves }: el terreno sin la vía, con ella, los tramos de vía cerca de un punto y las cuevas. */
export function isleOf(V) {
  if (cache.has(V)) return cache.get(V);
  const I = V.isle, T = coasterTrack(V), C = I.clear, G = 4, grid = new Map(), key = (a, b) => a * 1000 + b;
  T.rows.forEach((r, i) => { const k = key(floor(r.p[0] / G), floor(r.p[1] / G)); (grid.get(k) || grid.set(k, []).get(k)).push(i); });
  const near = (u, v, d) => {
    const out = [];
    for (let a = floor((u - d) / G); a <= floor((u + d) / G); a++) for (let b = floor((v - d) / G); b <= floor((v + d) / G); b++) for (const i of grid.get(key(a, b)) || []) {
      const p = T.rows[i].p, q = hypot(p[0] - u, p[1] - v); if (q <= d) out.push({ i, d: q, z: p[2] });
    }
    return out;
  };
  const shore = (u, v) => 1 - hypot((u - I.shore.at[0]) / I.shore.rM[0], (v - I.shore.at[1]) / I.shore.rM[1]);   // 1 al centro, 0 en la orilla
  const raw = (u, v) => {
    let h = I.seaM + (I.landM - I.seaM) * ease(shore(u, v) / I.shore.beachK);
    if (h > I.landM - 0.4) for (const L of I.hills) { const k = 1 - hypot((u - L.at[0]) / L.rM[0], (v - L.at[1]) / L.rM[1]); if (k > 0) h = max(h, I.landM + L.hM * ease(min(1, k * L.steep))); }
    // el acantilado de la cascada: hacia el norte de su línea el cerro se corta a pico
    const K = I.cliff; if (v < K.v && u > K.u[0] && u < K.u[1]) h = min(h, I.landM + max(0, K.sideM - min(u - K.u[0], K.u[1] - u)) * K.sideK);
    // el agua: la laguna y el río hunden el suelo
    const wet = min(hypot((u - I.pool.at[0]) / I.pool.rM[0], (v - I.pool.at[1]) / I.pool.rM[1]) * I.pool.rM[1] - I.pool.rM[1], away(u, v, I.river.points) - I.river.wM / 2);
    if (wet < 6 && v < K.v + 1) h = min(h, I.waterM - 0.8 + max(0, wet + 0.6) * 1.1); else if (wet < 6) h = min(h, max(I.waterM - 0.8 + max(0, wet + 0.6) * 1.1, u > K.u[0] && u < K.u[1] ? h : -9));
    return h;
  };
  const bump = (u, v) => (hash01(round(u * 7) * 12.9898 + round(v * 7) * 78.233) - 0.5) * I.roughM;
  // UNA CUEVA es donde el cerro queda más de `roofM` por encima del riel; los tramos muy cortos no cuentan
  const inside = T.rows.map((r) => raw(r.p[0], r.p[1]) > r.p[2] + C.roofM), caves = [];
  for (let i = 0; i < T.N; i++) if (inside[i] && !inside[(i - 1 + T.N) % T.N]) { let n = 1; while (inside[(i + n) % T.N]) n++; if (n * T.L / T.N > C.minCaveM) caves.push([i, i + n - 1]); else for (let k = 0; k < n; k++) inside[(i + k) % T.N] = false; }
  const height = (u, v) => {
    let h = raw(u, v) + bump(u, v);
    const N = near(u, v, C.reachM); let cave = 1e9;
    for (const q of N) if (inside[q.i]) cave = min(cave, q.d);
    for (const q of N) if (!inside[q.i] && !(cave < q.d && h > q.z + 1)) h = min(h, q.z - C.underM + max(0, q.d - C.halfM) * C.bankK);
    return h;
  };
  const out = { T, raw, height, near, caves, inside, shore };
  cache.set(V, out);
  return out;
}
