// LA CAVERNA DE LAS PIEDRAS PRECIOSAS: lo de adentro del cerro —el salón y los túneles— alumbrado por sus gemas. La peña recibe
// la luz ya pintada (`rockLight`): cada cara toma el color de las piedras que tiene cerca, así que se ve igual de día y de noche
// y no gasta ni una luz de la escena. Las perillas, `feriaAssets.json → iriria.view3d.isle.gems`.
import { isleOf, rnd } from "../../domain/isle.js";
import { pick } from "./isleFlora.js";

const TAU = Math.PI * 2, { cos, sin, hypot, min, max, round, floor } = Math;
const sub = (a, b) => a.map((x, k) => x - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = hypot(...a) || 1; return a.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const tones = new Map(), tone = (h) => { if (!tones.has(h)) tones.set(h, [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)); return tones.get(h); };
const hex = (c) => "#" + c.map((x) => min(255, round(max(0, x) * 255 / 5) * 5).toString(16).padStart(2, "0")).join("");
const side3 = (r) => cross(r.f, r.up).map((x) => -x);

const kept = new WeakMap();
/** Los racimos de gemas: { p: el pie, n: hacia dónde crecen, k: tamaño, c: de qué piedra }. */
export function gemsOf(V) {
  if (kept.has(V)) return kept.get(V);
  const I = V.isle, S = I.gems, H = I.hollow, G = isleOf(V), out = [], open = (p) => !G.hollow(...p, 1) && G.height(p[0], p[1]) > p[2] + 1.5;
  H.crystals.forEach(([u, v, k], c) => out.push({ p: [u, v, H.floorM], n: [0, 0, 1], k, c }));
  // en la pared y la bóveda, regadas en espiral, lejos de los balcones y de las bocas
  const top = H.wallM + (H.highM - H.wallM) * 0.8, busy = (p, r) => G.near(p[0], p[1], r).some((q) => G.inside[q.i] && p[2] > G.T.rows[q.i].p[2] - 2 && p[2] < G.T.rows[q.i].p[2] + 5.4) || G.along(p[0], p[1], r).some(({ q }) => p[2] > q.p[2] - 0.6 && p[2] < q.p[2] + 4.6) || (() => { const c = G.cableNear(p[0], p[1], r + 3); return c && p[2] > c.q.p[2] - 1 && p[2] < c.q.p[2] + 7.5; })();
  for (let i = 0; i < S.wallN; i++) {
    const a = i * 2.39996 + 0.4, z = 2.5 + (top - 2.5) * (i + 0.5) / S.wallN, r = z < H.wallM ? 1 : Math.sqrt(max(0, 1 - ((z - H.wallM) / (H.highM - H.wallM)) ** 2)), p = [H.at[0] + cos(a) * H.rM[0] * r * 0.99, H.at[1] + sin(a) * H.rM[1] * r * 0.99, H.floorM + z];
    if (!busy(p, 2.6)) out.push({ p, n: unit([H.at[0] - p[0], H.at[1] - p[1], z < H.wallM ? 1.5 : -8]), k: S.wallK[0] + (S.wallK[1] - S.wallK[0]) * rnd(i, 21), c: i });
  }
  out.push({ p: [H.at[0], H.at[1], H.sun.zM], n: [0, 0, -1], k: H.sun.k, c: H.sun.ink });
  const near = (p) => { const W = I.woods; return hypot((p[0] - W.at[0]) / W.rM[0], (p[1] - W.at[1]) / W.rM[1]) < 1.9; };
  // a lo largo del túnel del tren y de los de a pie, un lado y otro
  const N = I.tunnel, along = (rows, w, h, up) => { let e = 1, far = S.everyM; rows.forEach((r, i) => { const b = rows[i - 1]; if (b) far += hypot(...sub(r.p, b.p)); const s = r.s ? [...r.s.slice(0, 2), 0] : side3(r); if (far < S.everyM) return; const lift = S.riseM[floor(rnd(i, 3) * S.riseM.length)], y = w * Math.sqrt(max(0, 1 - (lift / h) ** 2)) * 0.98, p = r.p.map((x, k) => x + s[k] * e * y + (up ? r.up[k] * lift : k === 2 ? lift : 0)); if (!open(p) || near(p)) return; out.push({ p, n: unit(s.map((x, k) => -x * e + (k === 2 ? 0.25 : 0))), k: S.tunnelK * (0.75 + rnd(i, 4) * 0.5), c: out.length }); e = -e; far = 0; }); };
  for (const [a, b] of G.caves) along(Array.from({ length: b - a }, (_, i) => G.T.rows[(a + i + G.T.N) % G.T.N]), N.halfM, N.heightM, true);
  for (const t of G.trails) along(t.rows.filter((r) => r.kind === "tunnel"), I.walk.tunnel.halfM, I.walk.tunnel.heightM, false);
  along(G.cable.lanes.trunk.filter((r) => r.kind === "tunnel"), I.cable.halfM, I.cable.heightM, false);
  kept.set(V, out);
  return out;
}

/** Con qué color queda la peña `ink` en el punto `p`, viendo hacia `n`. */
export function rockLight(V) {
  const S = V.isle.gems, K = V.isle.inks, W = V.isle.woods, air = [tone(K.caveAir), tone(K.woodsAir)], E = V.isle.hollow.relic, L = gemsOf(V).map((g) => ({ p: g.p.map((x, k) => x + g.n[k] * g.k), ink: tone(pick(K.crystal, g.c)), r: S.reachM * Math.sqrt(g.k), w: S.power }));
  L.push({ p: [E.at[0], E.at[1], E.zM + 3], ink: tone(K.fire), r: S.reachM * 1.4, w: S.power });
  // el bosque de adentro: la claridad que baja de la bóveda, y sus hongos que alumbran
  L.push({ p: [W.at[0], W.at[1], W.floorM + W.highM - 1.5], ink: tone(K.woodsSky), r: W.skyM, w: W.skyK });
  for (const [u, v, k] of W.shrooms) L.push({ p: [u, v, W.floorM + 0.6 * k], ink: tone(K.shroom[0]), r: 2.2 * k, w: 0.8 });
  return (p, n, ink, both = false) => {
    const wood = max(0, min(1, (2 - hypot((p[0] - W.at[0]) / W.rM[0], (p[1] - W.at[1]) / W.rM[1])) * 1.5)), c = air[0].map((x, k) => x + (air[1][k] - x) * wood);
    for (const g of L) { const d = sub(g.p, p), l = hypot(...d); if (l > g.r * 4) continue; const k = g.w / (1 + (l / g.r) ** 2) ** 1.5 * (0.4 + 0.6 * (both ? Math.abs(dot(d, n)) : max(0, dot(d, n))) / (l || 1)); for (let q = 0; q < 3; q++) c[q] += g.ink[q] * k; }
    return hex(tone(ink).map((x, q) => x * min(1.35, c[q])));
  };
}
/** Una cara de peña, con su luz por punta. `ink` puede ser la lista: cada punta toma la suya, y se salpican. `eye`: un punto del lado de adentro. */
export function face(R, light, P, ink, eye) {
  const m = [0, 1, 2].map((k) => P.reduce((a, p) => a + p[k], 0) / P.length); let n = unit(cross(sub(P[1], P[0]), sub(P[2], P[0]))); if (dot(n, sub(eye, m)) < 0) n = n.map((x) => -x);
  const C = P.map((p) => light(p, n, Array.isArray(ink) ? pick(ink, floor(rnd(p[0], p[1], p[2]) * 9)) : ink)); for (let i = 1; i + 1 < P.length; i++) R.skin([P[0], P[i], P[i + 1]], [C[0], C[i], C[i + 1]], null, true);
}
/** El mismo aparejo, pero alumbrado por las gemas: lo que se pinta con él adentro del cerro —la madera, las matas— toma su color. */
export function litRig(R, light) {
  const both = (P) => { const m = [0, 1, 2].map((k) => P.reduce((a, p) => a + p[k], 0) / P.length), n = unit(cross(sub(P[1], P[0]), sub(P[2], P[0]))); return [m, n]; }, Q = Object.create(R);
  Q.poly = (P, ink) => { const [m, n] = both(P); R.glowPoly(P, light(m, n, ink, true)); };
  Q.line = (pts, w, ink) => { for (let i = 0; i + 1 < pts.length; i++) R.glowLine([pts[i], pts[i + 1]], w, light(pts[i].map((x, k) => (x + pts[i + 1][k]) / 2), [0, 0, 1], ink, true)); };
  Q.obox = (c, a, b, h, ink) => { for (const [e, x, y] of [[a, b, h], [b, a, h], [h, a, b]]) for (const g of [-1, 1]) { const o = c.map((v, k) => v + e[k] * g), P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => o.map((v, k) => v + x[k] * i + y[k] * j)); R.glowPoly(P, light(o, unit(e.map((v) => v * g)), ink)); } };
  Q.box = (x, y, z0, z1, w, d, ink) => Q.obox([x, y, (z0 + z1) / 2], [w / 2, 0, 0], [0, d / 2, 0], [0, 0, (z1 - z0) / 2], ink);
  Q.skin = (P, inks, N) => R.skin(P, P.map((p, i) => light(p, unit(N[i]), Array.isArray(inks) ? inks[i] : inks, true)), N, true);
  return Q;
}
/** Una estalagmita (`up` 1) o una estalactita (-1), de caras. */
export function spike(R, light, [u, v, z], r, h, up, ink, seed) {
  const n = 5, ring = (k, y) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU + seed, w = r * k * (0.85 + rnd(i, seed) * 0.3); return [u + cos(a) * w, v + sin(a) * w, z + up * y]; }), A = ring(1, -0.2), B = ring(0.55, h * 0.45), tip = [u, v, z + up * h];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = (i + 0.5) / n * TAU + seed, out = [u + cos(a) * 9, v + sin(a) * 9, z]; face(R, light, [A[i], A[j], B[j], B[i]], ink, out); face(R, light, [B[i], B[j], tip], ink, out); }
}
/** Un racimo: prismas de seis caras con su punta, cada cara con su brillo. */
function cluster(R, V, g, i) {
  const S = V.isle.gems, K = V.isle.inks, c = tone(pick(K.crystal, g.c)), s = unit(Math.abs(g.n[2]) > 0.8 ? [1, 0, 0] : [-g.n[1], g.n[0], 0]), t = cross(g.n, s), n = 6;
  for (let b = 0; b < S.prisms; b++) {
    const a = b / (S.prisms - 1) * TAU + i, o = b ? 0.34 * g.k : 0, lean = b ? 0.55 : 0, h = g.k * (b ? 0.55 + rnd(i, b) * 0.6 : 1.45), w = g.k * (b ? 0.13 + rnd(i, b, 2) * 0.06 : 0.22), d = unit(g.n.map((x, k) => x + (s[k] * cos(a) + t[k] * sin(a)) * lean)), e = unit(cross(d, Math.abs(d[2]) > 0.8 ? [1, 0, 0] : [0, 0, 1])), f = cross(d, e);
    const at = (j, y, r) => { const q = j / n * TAU; return [0, 1, 2].map((k) => g.p[k] + (s[k] * cos(a) + t[k] * sin(a)) * o + d[k] * y + (e[k] * cos(q) + f[k] * sin(q)) * r); }, tip = at(0, h, 0);
    for (let j = 0; j < n; j++) { const k = S.facets[(j + b) % S.facets.length], ink = hex(c.map((x) => (k > 1 ? x + (1 - x) * (k - 1) : x * k))), up = hex(c.map((x) => x + (1 - x) * min(1, k * 0.45))); R.glowPoly([at(j, -0.15, w), at(j + 1, -0.15, w), at(j + 1, h * 0.72, w), at(j, h * 0.72, w)], ink); R.glowPoly([at(j, h * 0.72, w), at(j + 1, h * 0.72, w), tip], up); }
  }
}
export function gems(R, V) { gemsOf(V).forEach((g, i) => R.at(g.p[2] + 0.5, () => cluster(R, V, g, i))); }
/** Los destellos: a cada rato, una punta chispea. */
export function glints(R, V, t) {
  if (R.shadow) return; const K = V.isle.inks, S = V.isle.gems;
  gemsOf(V).forEach((g, i) => { const q = sin(t * 1.7 + i * 2.4) ** 15; if (q > 0.15) R.at(g.p[2] + 1, () => R.glow(g.p.map((x, k) => x + g.n[k] * g.k * 1.5), S.glintM * q, K.starlight)); });
}
/** Los hongos que alumbran, al pie de los árboles del bosque de adentro. */
export function shrooms(R, V) {
  const W = V.isle.woods, K = V.isle.inks;
  W.shrooms.forEach(([u, v, k], c) => { for (let i = 0; i < 5; i++) { const a = i * 2.4 + c, d = i ? 0.3 * k * (0.7 + rnd(i, c)) : 0, x = u + cos(a) * d, y = v + sin(a) * d, h = k * (i ? 0.25 + rnd(i, c, 2) * 0.3 : 0.75), r = k * (i ? 0.13 : 0.26), z = W.floorM - 0.1; R.glowLine([[x, y, z], [x, y, z + h]], r * 0.45, K.shroom[1]); const ring = (q, t) => Array.from({ length: 7 }, (_, j) => [x + cos(j / 7 * TAU) * q, y + sin(j / 7 * TAU) * q, z + t]), A = ring(r, h * 0.9), B = ring(r * 0.6, h * 1.2); for (let j = 0; j < 7; j++) { const m = (j + 1) % 7; R.glowPoly([A[j], A[m], B[m], B[j]], K.shroom[j % 2 ? 0 : 2]); } R.glowPoly(B, K.shroom[2]); R.glowPoly(A, K.shroom[1]); } });
}
