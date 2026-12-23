// LA ISLA DE LA MONTAÑA RUSA — su terreno, calculado de unas cuantas lomas, un acantilado, una laguna y un río, y de la VÍA:
// donde pasa el tren el suelo se le aparta, y donde el cerro le queda bien encima es una CUEVA. Puro, en metros del juego
// ([u, v] en planta, alto sobre el tablado). Todo sale de `feriaAssets.json → iriria.view3d.isle`.
import { hash01 } from "../render/c2d/primitives.js";
import { coasterTrack } from "../game/coasterTrack.js";

const { hypot, max, min, round, floor } = Math, TAU = Math.PI * 2;
const mix = (a, b, k) => a + (b - a) * k;
export const rnd = (a, b, k = 0) => hash01(a * 12.9898 + b * 78.233 + k * 37.719 + 4.1);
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

const pondWet = ({ at, rM }, u, v) => (hypot((u - at[0]) / rM[0], (v - at[1]) / rM[1]) - 1) * rM[1];   // metros fuera del agua
/** LA POCITA DE ARRIBA, de donde sale la cascada: el cerro se aplana a su alrededor y le abre un canal hasta el borde. */
function springAt(P, K, u, v, h) {
  if (v < K.v) return h;
  const d = min(pondWet(P, u, v), v < P.at[1] ? Math.abs(u - P.at[0]) - P.mouthM / 2 : 99), brim = P.zM + P.brimM;
  return d < 0 ? P.zM - 0.8 : min(max(h, brim - max(0, d - P.rimM) * 2.2), brim + d * 1.2);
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
  const shore = (u, v) => { const n = I.shore.square; return 1 - (Math.abs((u - I.shore.at[0]) / I.shore.rM[0]) ** n + Math.abs((v - I.shore.at[1]) / I.shore.rM[1]) ** n) ** (1 / n); };   // 1 al centro, 0 en la orilla
  const raw = (u, v) => {
    let h = I.seaM + (I.landM - I.seaM) * ease(shore(u, v) / I.shore.beachK);
    if (h > I.landM - 0.4) for (const L of I.hills) { const k = 1 - hypot((u - L.at[0]) / L.rM[0], (v - L.at[1]) / L.rM[1]); if (k > 0) h = max(h, I.landM + L.hM * ease(min(1, k * L.steep))); }
    // el acantilado de la cascada: hacia el norte de su línea el cerro se corta a pico
    const K = I.cliff, P = I.spring; h = springAt(P, K, u, v, h); if (v < K.v && u > K.u[0] && u < K.u[1]) h = min(h, I.landM + max(0, K.sideM - min(u - K.u[0], K.u[1] - u)) * K.sideK);
    // el agua: la laguna y el río hunden el suelo
    if (v < K.v || u < K.u[0] || u > K.u[1]) for (const [wet, level] of [[pondWet(I.pool, u, v), I.waterM], [away(u, v, I.river.points) - I.river.wM / 2, I.waterM], [pondWet(I.river.end, u, v), I.river.end.waterM]]) if (wet < 6) h = min(h, level - 0.8 + max(0, wet + 0.6) * 1.1);
    return h;
  };
  const bump = (u, v) => (hash01(round(u * 7) * 12.9898 + round(v * 7) * 78.233) - 0.5) * I.roughM;
  // UNA CUEVA es donde el cerro queda más de `roofM` por encima del riel; los tramos muy cortos no cuentan
  const inside = T.rows.map((r) => raw(r.p[0], r.p[1]) > r.p[2] + C.roofM), caves = [];
  for (let i = 0; i < T.N; i++) if (inside[i] && !inside[(i - 1 + T.N) % T.N]) { let n = 1; while (inside[(i + n) % T.N]) n++; if (n * T.L / T.N > C.minCaveM) caves.push([i, i + n - 1]); else for (let k = 0; k < n; k++) inside[(i + k) % T.N] = false; }
  const smooth = (u, v) => {
    let h = raw(u, v) + bump(u, v);
    const N = near(u, v, C.reachM); let cave = 1e9;
    for (const q of N) if (inside[q.i]) cave = min(cave, q.d);
    for (const q of N) if (!inside[q.i] && !(cave < q.d && h > q.z + 1)) h = min(h, q.z - C.underM + max(0, q.d - C.halfM) * C.bankK);
    return h;
  };
  // EL TERRENO ES DE BLOQUES: cada cuadro de `blockM` queda a un solo alto, por gradas de `stepM`. Al lado de la vía se toma
  // lo más bajo del cuadro, para que ninguna esquina le estorbe al tren
  const blocks = new Map(), B = I.blockM, [bu, bv] = [I.cliff.u[0], I.cliff.v];
  const block = (i, j, n = 1) => {
    const key = (i + 500) * 4000 + (j + 500) * 4 + (n > 1 ? 1 : 0); if (blocks.has(key)) return blocks.get(key);
    const w = B * n, u = bu + (i + 0.5) * w, v = bv + (j + 0.5) * w, rail = near(u, v, C.halfM + w).some((q) => !inside[q.i]);
    let h = smooth(u, v); if (rail) for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) h = min(h, smooth(u + a * w, v + b * w));
    h = I.landM + (rail ? floor : round)((h - I.landM) / I.stepM) * I.stepM; blocks.set(key, h); return h;
  };
  const height = (u, v) => block(floor((u - bu) / B), floor((v - bv) / B));
  const out = { T, raw, block, height, near, caves, inside, shore };
  cache.set(V, out);
  return out;
}

// EL BOSQUE: dónde se para cada árbol. Aquí y no en el pintor porque también lo preguntan la cámara que sigue a quien va montado
// (`render/cameras/index.js`) y la prueba de que a nadie le pega una copa (`tools/test-feria-motion.mjs`)
const forests = new WeakMap();
/** Dónde va cada árbol: una retícula corrida al azar (siempre el mismo), sin estorbarle a la vía, al agua ni a la casa. */
export function forest(V) {
  if (forests.has(V)) return forests.get(V);
  const I = V.isle, G = isleOf(V), out = [], names = Object.keys(I.trees), F = I.forest, total = names.reduce((s, n) => s + I.trees[n].weight, 0);
  const free = (u, v, z, h, r) => !G.near(u, v, r + F.trackM + 3).some((q) => {
    if (G.inside[q.i] && z > q.z + 3) return false;
    const { p, up } = G.T.rows[q.i];
    return (q.d < r * 0.8 + F.trackM && q.z - 1.6 < z + h) || [1.6, 3.2].some((k) => hypot(p[0] + up[0] * k - u, p[1] + up[1] * k - v) < r + F.headM && p[2] + up[2] * k - 0.6 < z + h);
  });
  const add = (kind, u, v, k) => {
    const S = I.trees[kind], h = mix(...S.hM, k), r = mix(...S.rM, k), z = G.height(u, v), K = I.cliff;
    if (z < I.landM - 0.5 || !free(u, v, z, h, r)) return false;
    if (max(...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => Math.abs(G.height(u + a, v + b) - z))) > F.slopeM) return false;
    if (hypot(u - I.house.at[0], v - I.house.at[1]) < I.house.rM + F.houseM + r || F.glades.some(([a, b, m]) => hypot(u - a, v - b) < m + r * 0.6) || u > K.u[0] - 1 && u < K.u[1] + 1 && v < K.v && v > I.pool.at[1] - I.pool.rM[1] - 7 && h > 3) return false;
    out.push({ kind, o: [u, v, z - 0.15], h, r, a: rnd(u, v, 9) * TAU });
    return true;
  };
  for (const [kind, u, v] of F.placed) add(kind, u, v, 1);
  const big = out.length, [u0, v0, u1, v1] = [I.shore.at[0] - I.shore.rM[0], I.shore.at[1] - I.shore.rM[1], I.shore.at[0] + I.shore.rM[0], I.shore.at[1] + I.shore.rM[1]];
  for (let v = v0, j = 0; v < v1; v += F.stepM, j++) for (let u = u0, i = 0; u < u1; u += F.stepM, i++) {
    const x = u + rnd(i, j, 1) * F.stepM, y = v + rnd(i, j, 2) * F.stepM;
    let w = rnd(i, j, 3) * total, kind = names[0];
    for (const n of names) { if ((w -= I.trees[n].weight) <= 0) { kind = n; break; } }
    if (out.slice(0, big).some((t) => hypot(t.o[0] - x, t.o[1] - y) < t.r * 0.8)) continue;
    if (!add(kind, x, y, rnd(i, j, 4))) for (const low of F.under) if (add(low, x, y, rnd(i, j, 5))) break;
  }
  forests.set(V, out);
  return out;
}
