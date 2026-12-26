// LAS LIANAS que tapan la boca de un túnel de la isla: dónde cuelga cada una (`feriaAssets.json → iriria → isle.vines`) y cómo se mueven.
// Cada una es una cadena de puntos que cae por su peso; el viento apenas la mece, y quien pasa se la lleva por delante. Pura: ni dibuja
// ni sabe quién camina, eso se lo dicen (`c2d/isleTrails.js → vines`).
import { isleOf } from "./isle.js";
import { mouths } from "./isleMouths.js";
import { hypot } from "./hypot.js";

const { sin, cos, max, min } = Math, rnd = (i, k) => { const x = sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const hung = new WeakMap();
/** Las cortinas: { at, t (su último instante), ropes: [{ P: puntos, Q: los de antes, seg, i }] }. Una por boca escondida, y la de la gruta. */
export function curtains(V) {
  if (hung.has(V)) return hung.get(V);
  const S = V.isle.vines, G = isleOf(V), hidden = G.trails.filter((t) => t.look === "hidden").map((t) => { const i = t.rows.findIndex((q) => q.kind === "tunnel"); return t.rows[i].p; });
  const out = mouths(V).filter((M) => M.own || (M.built && !M.sky && !M.rail && hidden.some((p) => hypot(p[0] - M.o[0], p[1] - M.o[1]) < 1))).map((M, m) => {
    const ropes = Array.from({ length: S.n }, (_, i) => {
      const x = ((i + 0.2 + 0.6 * rnd(i, m)) / S.n * 2 - 1) * 0.96, y = M.highM * Math.sqrt(1 - x * x), mid = Math.abs(x) < S.midK;
      // las del medio llegan a la altura de los hombros; las de los lados, casi hasta el piso
      const low = min(y - 0.35, mid ? S.midM[0] + rnd(i, m + 5) * (S.midM[1] - S.midM[0]) : S.sideM[0] + rnd(i, m + 5) * (S.sideM[1] - S.sideM[0]));
      const a = Math.atan2(y / M.highM, x), d = (M.own ? max(-1.5, G.faceAt(M.at(a, 0), M.f) ?? 0) : max(M.face, min(M.back, G.faceAt(M.at(a, -0.05), M.f) ?? M.back))) + S.inM + (rnd(i, m + 2) - 0.5) * S.deepM, seg = (y - low) / S.links;
      const P = Array.from({ length: S.links + 1 }, (_, k) => M.spot(x * M.halfM, y + 0.06 - seg * k, d));
      return { i, seg, P, Q: P.map((p) => [...p]) };
    });
    return { at: M.o, t: null, ropes };
  });
  hung.set(V, out); return out;
}
/** Un paso de `dt` segundos. `bodies`: [u, v, z de los pies] de quien ande por ahí. */
export function swing(V, C, dt, t, bodies) {
  const S = V.isle.vines, near = bodies.filter((b) => hypot(b[0] - C.at[0], b[1] - C.at[1]) < 5 && Math.abs(b[2] - C.at[2]) < 3), keep = Math.exp(-S.drag * dt), wind = S.windMS2 * dt * dt;
  for (const { P, Q, seg, i } of C.ropes) {
    for (let k = 1; k < P.length; k++) {
      const p = P[k], q = Q[k], gust = sin(t * 0.9 + i * 0.7) * wind, v = [(p[0] - q[0]) * keep, (p[1] - q[1]) * keep, (p[2] - q[2]) * keep]; Q[k] = [...p];
      p[0] += v[0] + gust; p[1] += v[1] + gust * cos(i); p[2] += v[2] - 9.8 * dt * dt;
    }
    for (let n = 0; n < 6; n++) {
      // el cuerpo la aparta hacia donde ella ya estaba, y después cada tramo recupera su largo
      for (let k = 1; k < P.length; k++) for (const b of near) { const p = P[k], h = p[2] - b[2]; if (h < 0 || h > S.bodyM[1]) continue; const x = p[0] - b[0], y = p[1] - b[1], l = hypot(x, y) || 1e-3; if (l < S.bodyM[0]) { p[0] += x / l * (S.bodyM[0] - l); p[1] += y / l * (S.bodyM[0] - l); } }
      for (let k = 1; k < P.length; k++) { const a = P[k - 1], b = P[k], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d) || 1e-6, e = (l - seg) / l, w = k === 1 ? 0 : 0.5; for (let q = 0; q < 3; q++) { a[q] += d[q] * e * w; b[q] -= d[q] * e * (1 - w); } }
    }
  }
}
/** Lleva una cortina hasta el instante `t`, en pasos parejos. */
export function runVines(V, C, t, bodies) {
  if (C.t === null || t < C.t || t - C.t > 0.5) C.t = t - 1 / 60;
  const n = max(1, min(6, Math.ceil((t - C.t) * 60))), dt = (t - C.t) / n; if (dt < 1e-5) return;
  for (let k = 1; k <= n; k++) swing(V, C, dt, C.t + dt * k, bodies);
  C.t = t;
}
