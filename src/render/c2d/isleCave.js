// LA CAVERNA DE ORO: lo de adentro del cerro —el salón y los túneles— alumbrado por sus piezas de oro, a la manera del orfebre
// precolombino: discos repujados, ranas, aves, lagartos y vasijas, más las pepitas y las vetas de la peña. La peña recibe la luz ya
// pintada (`rockLight`): cada cara toma el color del oro que tiene cerca, así que se ve igual de día y de noche y no gasta ni una luz
// de la escena. Las piezas y las perillas, `feriaAssets.json → iriria.view3d.isle.gold`; son diseños del juego, no copia de una pieza.
import { isleOf, rnd } from "../../domain/isle.js";
import { pick } from "./isleFlora.js";
import { hypot } from "../../domain/hypot.js";

const TAU = Math.PI * 2, { cos, sin, min, max, round, floor } = Math;
const sub = (a, b) => a.map((x, k) => x - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = hypot(...a) || 1; return a.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const tones = new Map();
const tone = (h) => { if (!tones.has(h)) tones.set(h, [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)); return tones.get(h); };
const hex = (c) => "#" + c.map((x) => min(255, round(max(0, x) * 255 / 5) * 5).toString(16).padStart(2, "0")).join("");
const side3 = (r) => cross(r.f, r.up).map((x) => -x);

const kept = new WeakMap();
/** LA PEÑA DE UN SALÓN: su retícula de puntas desparejas. `n` alrededor, `wn` de alto en la pared y `m` contando la bóveda. */
// LA PEÑA SE APARTA DEL TREN: por donde la vía va pegada a la pared, la pared se corre hacia afuera lo que haga falta (`railGapM`). Antes el tren iba medio
// metido en ella por pedazos de túnel, que se veían como anillos sueltos en medio de la caverna
const shells = new WeakMap();
export function shellOf(V, H) {
  if (shells.has(H)) return shells.get(H);
  const G = isleOf(V), N = V.isle.tunnel, rail = G.T.rows.filter((r, i) => i % 2 === 0 && G.inside[i] && hallIs(r.p));
  function hallIs(p) { return hypot((p[0] - H.at[0]) / H.rM[0], (p[1] - H.at[1]) / H.rM[1]) < 1.02 && p[2] > H.floorM - 1 && p[2] < H.floorM + H.wallM; }
  const wide = (p) => {
    const d = [p[0] - H.at[0], p[1] - H.at[1]], l = hypot(...d) || 1, gap = V.isle.railGapM; let out = 0;
    const hits = (q) => rail.some((r) => { const z = q[2] - r.p[2]; if (z < -4 - gap || z > N.heightM + gap) return false; const w = hypot(q[0] - r.p[0], q[1] - r.p[1]) / (N.halfM + gap); return w < 1 && hypot(w, max(0, z) / (N.heightM + gap)) < 1; });
    for (let m = 0; m < 9; m += 0.3) if (hits([p[0] + d[0] / l * m, p[1] + d[1] / l * m, p[2]])) out = m + 0.3;
    return [p[0] + d[0] / l * out, p[1] + d[1] / l * out, p[2]];
  }, kept = new Map();
  const green = H !== V.isle.hollow, n = green ? 28 : 34, wn = green ? 6 : 13, m = wn + 7;
  const raw = (j, i) => { const a = i / n * TAU, b = max(0, j - wn) / (m - wn) * Math.PI / 2, h = j <= wn ? j / wn * H.wallM : H.wallM + (H.highM - H.wallM) * sin(b), r = cos(b), w = 1 + (rnd(((i % n) + n) % n, j) - 0.5) * 0.07 * (j > 0 && j < m ? 1 : 0); return [H.at[0] + cos(a) * H.rM[0] * r * w, H.at[1] + sin(a) * H.rM[1] * r * w, H.floorM - 0.1 + h]; };
  const knot = (j, i) => { const k = j * n + ((i % n) + n) % n; if (!kept.has(k)) kept.set(k, wide(raw(j, i))); return kept.get(k); };
  /** La peña de verdad al ángulo `a` y al alto `h`: { p, n }, con `n` hacia adentro. */
  const at = (a, h) => {
    const y = min(m - 0.01, h <= H.wallM ? max(0, h) / H.wallM * wn : wn + Math.asin(min(1, (h - H.wallM) / (H.highM - H.wallM))) / (Math.PI / 2) * (m - wn)), x = a / TAU * n, i = floor(x), j = floor(y), P = [knot(j, i), knot(j, i + 1), knot(j + 1, i + 1), knot(j + 1, i)], u = x - i, v = y - j, mix = (A, B, k) => A.map((q, z) => q + (B[z] - q) * k);
    const p = mix(mix(P[0], P[1], u), mix(P[3], P[2], u), v), dir = unit(cross(sub(mix(P[3], P[2], u), mix(P[0], P[1], u)), sub(mix(P[1], P[2], v), mix(P[0], P[3], v))));
    return { p, n: dot(dir, sub([H.at[0], H.at[1], min(p[2], H.floorM + H.wallM)], p)) < 0 ? dir.map((q) => -q) : dir };
  };
  /** ¿Está `p` adentro del salón de verdad, con lo que se apartó la peña? `k` lo achica. */
  const inside = (p, k = 1) => { const h = p[2] - H.floorM + 0.1, d = [p[0] - H.at[0], p[1] - H.at[1]]; if (h < -1 || h > H.highM) return false; const q = at(Math.atan2(d[1] / H.rM[1], d[0] / H.rM[0]) + (d[1] < 0 ? TAU : 0), h).p; return hypot(...d) < hypot(q[0] - H.at[0], q[1] - H.at[1]) * k; };
  const res = { n, wn, m, knot, at, inside }; shells.set(H, res); return res;
}
/** ASENTAR algo de `r` metros de radio en la peña: mira hacia donde mira la peña que va a tapar, y sale lo justo para que ninguna orilla
 *  se le meta. `spots`: puntos de esa peña { p, n }, el primero el del centro. */
export function seat(spots, gapM) {
  const n = unit([0, 1, 2].map((k) => spots.reduce((q, s) => q + s.n[k], 0))), c = spots[0].p, out = max(...spots.map((s) => dot(sub(s.p, c), n))) + gapM;
  return { p: c.map((x, k) => x + n[k] * out), n };
}
/** Lo de oro: { p: el pie, n: hacia dónde mira o crece, k: tamaño, c: de qué tinta, what: qué pieza (`gold.pieces`), «disco» o «pepita» }. */
export function goldOf(V) {
  if (kept.has(V)) return kept.get(V);
  const I = V.isle, S = I.gold, H = I.hollow, G = isleOf(V), out = [], shell = shellOf(V, H), open = (p) => !G.hollow(...p, 1) && G.height(p[0], p[1]) > p[2] + 1.5;
  H.pieces.forEach(([u, v, k, what], c) => out.push({ p: [u, v, H.floorM], n: [0, 0, 1], k, c, what }));
  // en la pared y la bóveda, regadas en espiral, lejos de los balcones y de las bocas
  const top = H.wallM + (H.highM - H.wallM) * 0.8, busy = (p, r) => G.near(p[0], p[1], r).some((q) => G.inside[q.i] && p[2] > G.T.rows[q.i].p[2] - 2 && p[2] < G.T.rows[q.i].p[2] + 5.4) || G.along(p[0], p[1], r).some(({ q }) => p[2] > q.p[2] - 0.6 && p[2] < q.p[2] + 4.6) || (() => { const c = G.cableNear(p[0], p[1], r + 3); return c && p[2] > c.q.p[2] - 3 && p[2] < c.q.p[2] + 7.5; })();
  for (let i = 0; i < S.wallN; i++) {
    const a = i * 2.39996 + 0.4, z = 2.5 + (top - 2.5) * (i + 0.5) / S.wallN, r = z < H.wallM ? 1 : Math.sqrt(max(0, 1 - ((z - H.wallM) / (H.highM - H.wallM)) ** 2)), p = [H.at[0] + cos(a) * H.rM[0] * r * 0.99, H.at[1] + sin(a) * H.rM[1] * r * 0.99, H.floorM + z];
    const k = S.wallK[0] + (S.wallK[1] - S.wallK[0]) * rnd(i, 21); if (busy(p, 1.4 * k + 1.2)) continue;
    const what = z < H.wallM ? pick(S.wall, i) : "disco", R0 = (H.rM[0] + H.rM[1]) / 2 * max(0.3, r), rise = z < H.wallM ? 1 : max(0.35, r) * (H.highM - H.wallM) / H.rM[0];
    out.push({ ...seat([shell.at(a, z), ...[0.55, 1].flatMap((d) => Array.from({ length: 12 }, (_, q) => shell.at(a + cos(q / 12 * TAU) * k * d / R0, z + sin(q / 12 * TAU) * k * d * rise)))], S.gapM * k), k, c: i, what });
  }
  out.push({ p: [H.at[0], H.at[1], H.sun.zM], n: [0, 0, -1], k: H.sun.k, c: H.sun.ink, what: "disco" });
  const near = (p) => { const W = I.woods; return hypot((p[0] - W.at[0]) / W.rM[0], (p[1] - W.at[1]) / W.rM[1]) < 1.9; };
  // a lo largo del túnel del tren y de los de a pie, un lado y otro
  const N = I.tunnel, along = (rows, w, h, up, drop = 0) => { let e = 1, far = S.everyM; rows.forEach((r, i) => { const b = rows[i - 1]; if (b) far += hypot(...sub(r.p, b.p)); const s = r.s ? [...r.s.slice(0, 2), 0] : side3(r); if (far < S.everyM) return; const lift = S.riseM[floor(rnd(i, 3) * S.riseM.length)], k = S.tunnelK * (0.75 + rnd(i, 4) * 0.5), axis = up ? r.up : [0, 0, 1], H0 = h + drop;
    // la pared es media elipse: el punto a cada ángulo y hacia dónde mira
    const mid = Math.asin(min(0.95, (lift + drop) / H0)), wallAt = (q, m) => { const y = cos(q) * w, z = sin(q) * H0, d = unit([-cos(q) / w, -sin(q) / H0, 0]), row = rows[max(0, min(rows.length - 1, m))]; return { p: row.p.map((x, c) => x + s[c] * e * y + axis[c] * (z - drop)), n: s.map((x, c) => x * e * d[0] + axis[c] * d[1]) }; };
    const turn = k / hypot(sin(mid) * w, cos(mid) * H0), Q = seat([0, -1, -0.5, 0.5, 1].map((d) => wallAt(mid + turn * d, i)), S.gapM * k); if (!open(Q.p) || near(Q.p)) return; out.push({ ...Q, k, c: out.length, what: lift > 2 ? "disco" : "pepita" }); e = -e; far = 0; }); };
  for (const [a, b] of G.caves) along(Array.from({ length: b - a }, (_, i) => G.T.rows[(a + i + G.T.N) % G.T.N]), N.halfM, N.heightM, true);
  for (const t of G.trails) along(t.rows.filter((r) => r.kind === "tunnel"), I.walk.tunnel.halfM, I.walk.tunnel.heightM, false);
  along(G.cable.lanes.trunk.filter((r) => r.kind === "tunnel"), I.cable.halfM, I.cable.heightM, false, 1);
  kept.set(V, out);
  return out;
}

/** Con qué color queda la peña `ink` en el punto `p`, viendo hacia `n`. */
// `wooden` (`isle.gold.wood`): la madera toma la claridad del oro pero poco de su tinte (`tintK`) y con su tope (`maxK`): entera, salía anaranjada.
export function rockLight(V, wooden) {
  const S = V.isle.gold, K = V.isle.inks, W = V.isle.woods, air = [tone(K.caveAir), tone(K.woodsAir)], E = V.isle.hollow.relic, L = goldOf(V).map((g) => ({ p: g.p.map((x, k) => x + g.n[k] * g.k), ink: tone(S.lightInk), r: S.reachM * Math.sqrt(g.k), w: S.power }));
  L.push({ p: [E.at[0], E.at[1], E.zM + 3], ink: tone(K.fire), r: S.reachM * 1.4, w: S.power });
  // el bosque de adentro: la claridad que baja de la bóveda, y sus hongos que alumbran
  L.push({ p: [W.at[0], W.at[1], W.floorM + W.highM - 1.5], ink: tone(K.woodsSky), r: W.skyM, w: W.skyK });
  // y la gruta de la cascada: la claridad que entra a través del agua
  { const q = V.isle.grotto.glow; L.push({ p: q.at, ink: tone(K.grottoSky), r: q.rM, w: q.k }); }
  for (const [u, v, k] of V.isle.grotto.shrooms) L.push({ p: [u, v, V.isle.grotto.floorM + 0.6 * k], ink: tone(K.shroom[0]), r: 2.2 * k, w: 0.8 });
  for (const [u, v, k] of W.shrooms) L.push({ p: [u, v, W.floorM + 0.6 * k], ink: tone(K.shroom[0]), r: 2.2 * k, w: 0.8 });
  return (p, n, ink, both = false) => {
    const wood = max(0, min(1, (2 - hypot((p[0] - W.at[0]) / W.rM[0], (p[1] - W.at[1]) / W.rM[1])) * 1.5)), c = air[0].map((x, k) => x + (air[1][k] - x) * wood);
    // (sin vectores de por medio: son cien mil puntos por cincuenta luces)
    for (const g of L) { const x = g.p[0] - p[0], y = g.p[1] - p[1], z = g.p[2] - p[2], l = hypot(x, y, z); if (l > g.r * 4) continue; const f = x * n[0] + y * n[1] + z * n[2], k = g.w / (1 + (l / g.r) ** 2) ** 1.5 * (0.4 + 0.6 * (both ? Math.abs(f) : max(0, f)) / (l || 1)); for (let q = 0; q < 3; q++) c[q] += g.ink[q] * k; }
    if (wooden) { const m = (c[0] + c[1] + c[2]) / 3; return hex(tone(ink).map((x, q) => x * min(wooden.maxK, m + (c[q] - m) * wooden.tintK))); }
    return hex(tone(ink).map((x, q) => x * min(1.35, c[q])));
  };
}
/** Una cara de peña, con su luz por punta. `ink` puede ser la lista: cada punta toma la suya, y se salpican. `eye`: un punto del lado de adentro. */
/** La misma luz, medida en un solo punto: el cuadro entero sale de un tono, sin degradado. `at`, ese punto; sin decirlo, el medio de lo que se pinte. */
export const evenLight = (light, at = null) => Object.assign((p, n, ink, both) => light(at || p, n, ink, both), { even: true });
export const middle = (P) => [0, 1, 2].map((k) => P.reduce((s, p) => s + p[k], 0) / P.length);
export function face(R, light, P, ink, eye) {
  if (light.even) { const m = middle(P); light = evenLight(light, m); if (Array.isArray(ink)) ink = pick(ink, floor(rnd(...m) * 97)); }
  const m = [0, 1, 2].map((k) => P.reduce((a, p) => a + p[k], 0) / P.length); let n = unit(cross(sub(P[1], P[0]), sub(P[2], P[0]))); if (dot(n, sub(eye, m)) < 0) n = n.map((x) => -x);
  const C = P.map((p) => light(p, n, Array.isArray(ink) ? pick(ink, floor(rnd(p[0], p[1], p[2]) * 9)) : ink)); for (let i = 1; i + 1 < P.length; i++) R.skin([P[0], P[i], P[i + 1]], [C[0], C[i], C[i + 1]], null, true);
}
/** Una cara de cuatro puntas recortada: `cuts`, los pedazos que quedan, en [x, y] de 0 a 1 sobre ella. Llevan los tonos de la cara entera, sin motearse. */
export function facePart(R, light, P, ink, eye, cuts) {
  const C = []; face({ skin: (T, c) => { if (!C.length) C.push(tone(c[0]), tone(c[1]), tone(c[2])); else C.push(tone(c[2])); } }, light, P, ink, eye);
  const on = (A, x, y) => A[0].map((_, k) => (A[0][k] * (1 - x) + A[1][k] * x) * (1 - y) + (A[3][k] * (1 - x) + A[2][k] * x) * y);
  for (const Q of cuts) { const p = Q.map(([x, y]) => on(P, x, y)), c = Q.map(([x, y]) => hex(on(C, x, y))); for (let i = 1; i + 1 < p.length; i++) R.skin([p[0], p[i], p[i + 1]], [c[0], c[i], c[i + 1]], null, true); }
}
/** El mismo aparejo, pero alumbrado por el oro: lo que se pinta con él adentro del cerro —la madera, las matas— toma su color. */
export function litRig(R, light) {
  const both = (P) => { const m = [0, 1, 2].map((k) => P.reduce((a, p) => a + p[k], 0) / P.length), n = unit(cross(sub(P[1], P[0]), sub(P[2], P[0]))); return [m, n]; }, Q = Object.create(R);
  Q.poly = (P, ink) => { const [m, n] = both(P); R.glowPoly(P, light(m, n, ink, true)); };
  Q.line = (pts, w, ink) => { for (let i = 0; i + 1 < pts.length; i++) R.glowLine([pts[i], pts[i + 1]], w, light(pts[i].map((x, k) => (x + pts[i + 1][k]) / 2), [0, 0, 1], ink, true)); };
  Q.obox = (c, a, b, h, ink) => { for (const [e, x, y] of [[a, b, h], [b, a, h], [h, a, b]]) for (const g of [-1, 1]) { const o = c.map((v, k) => v + e[k] * g), P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => o.map((v, k) => v + x[k] * i + y[k] * j)); R.glowPoly(P, light(o, unit(e.map((v) => v * g)), ink)); } };
  Q.box = (x, y, z0, z1, w, d, ink, a = 0) => Q.obox([x, y, (z0 + z1) / 2], [cos(a) * w / 2, sin(a) * w / 2, 0], [-sin(a) * d / 2, cos(a) * d / 2, 0], [0, 0, (z1 - z0) / 2], ink);
  Q.skin = (P, inks, N) => R.skin(P, P.map((p, i) => light(p, unit(N[i]), Array.isArray(inks) ? inks[i] : inks, true)), N, true);
  return Q;
}
/** El brillo del oro: cada cara según hacia dónde mira, de la sombra tostada al reflejo casi blanco. */
const shine = (S, ink, n) => { const k = S.shade[0] + S.shade[1] * max(0, n[2]) + S.shade[2] * (0.5 + 0.5 * (n[0] * 0.8 + n[1] * 0.6)); const c = tone(ink), l = tone(S.gleam); return hex(c.map((x, i) => (k > 1 ? x + (l[i] - x) * min(1, k - 1) : x * k))); };
/** El marco de una pieza: `x` a lo ancho, `y` hacia donde mira, `z` hacia arriba; contra una pared, lo de arriba queda contra ella. */
function stand(V, g) {
  const H = V.isle.hollow, flat = Math.abs(g.n[2]) > 0.8, f = unit(flat ? [H.at[0] - g.p[0], H.at[1] - g.p[1], 0] : [g.n[0], g.n[1], g.n[2]]), up = flat ? [0, 0, 1] : unit([-f[0] * f[2], -f[1] * f[2], 1 - f[2] * f[2]]), x = cross(f, up);
  // la rana y el lagarto se le pegan de panza a la peña y suben por ella; lo demás se le recuesta de espaldas
  if (!flat && V.isle.gold.cling.includes(g.what)) return { to: (a, b, c) => [0, 1, 2].map((k) => g.p[k] + (x[k] * a + up[k] * b + f[k] * c) * g.k), dir: (a, b, c) => [0, 1, 2].map((k) => x[k] * a + up[k] * b + f[k] * c), x, y: up, z: f };
  return { x, y: f, z: up, to: (a, b, c) => [0, 1, 2].map((k) => g.p[k] + (x[k] * a + f[k] * b + up[k] * c) * g.k), dir: (a, b, c) => [0, 1, 2].map((k) => x[k] * a + f[k] * b + up[k] * c) };
}
/** Una caja de oro en el marco `F`: `[x, y, z0, z1, ancho, fondo]`, y a cuánto se angosta arriba. */
function slab(R, S, F, [x, y, z0, z1, w, d, k = 1], ink) {
  const c = (e, g, z, m) => F.to(x + e * w / 2 * m, y + g * d / 2 * m, z), Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let i = 0; i < 4; i++) { const [a, b] = [Q[i], Q[(i + 1) % 4]]; R.glowPoly([c(...a, z0, 1), c(...b, z0, 1), c(...b, z1, k), c(...a, z1, k)], shine(S, ink, F.dir((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (1 - k) * 0.6))); }
  R.glowPoly(Q.map((q) => c(...q, z1, k)), shine(S, ink, F.dir(0, 0, 1))); R.glowPoly(Q.map((q) => c(...q, z0, 1)), shine(S, ink, F.dir(0, 0, -1)));
}
/** Un disco repujado: el plato, su cordón, los anillos y las cuentas martilladas por detrás. */
function disc(R, V, g) {
  const S = V.isle.gold, D = S.disc, ink = pick(V.isle.inks.gold, g.c), n = g.n, s = unit(Math.abs(n[2]) > 0.8 ? [1, 0, 0] : [-n[1], n[0], 0]), t = cross(n, s), N = D.sides;
  const at = (r, a, h) => [0, 1, 2].map((k) => g.p[k] + ((s[k] * cos(a) + t[k] * sin(a)) * r + n[k] * h) * g.k);
  for (let i = 0; i < N; i++) {
    const a = i / N * TAU, b = (i + 1) / N * TAU, m = (a + b) / 2, side = s.map((x, k) => x * cos(m) + t[k] * sin(m));
    for (let j = 0; j + 1 < D.rings.length; j++) { const [r0, h0] = D.rings[j], [r1, h1] = D.rings[j + 1], q = unit(n.map((x, k) => x * (r1 - r0) + side[k] * (h0 - h1))); R.glowPoly(r0 ? [at(r0, a, h0), at(r0, b, h0), at(r1, b, h1), at(r1, a, h1)] : [at(0, 0, h0), at(r1, a, h1), at(r1, b, h1)], shine(S, ink, q)); }
  }
  for (const [n0, r, k] of D.beads) for (let i = 0; i < n0; i++) { const a = i / n0 * TAU, c = at(r, a, D.beadM), rim = (j) => { const q = j / 5 * TAU; return at(r + cos(q) * k, a + sin(q) * k / r, D.beadM * 0.3); }; for (let j = 0; j < 5; j++) { const q = (j + 0.5) / 5 * TAU; R.glowPoly([rim(j), rim(j + 1), c], shine(S, ink, unit(n.map((x, z) => x + (s[z] * cos(a + q) + t[z] * sin(a + q)) * 0.9)))); } }
}
/** Un puñado de pepitas: bultos de caras desparejas. */
function nugget(R, V, g, i) {
  const S = V.isle.gold, F = stand(V, g), n = 5;
  for (let b = 0; b < S.nuggets; b++) {
    const a = b * 2.4 + i, o = b ? 0.42 : 0, r = (b ? 0.16 + rnd(i, b) * 0.14 : 0.34), ink = pick(V.isle.inks.gold, i + b), c = [cos(a) * o, Math.abs(g.n[2]) > 0.8 ? sin(a) * o : 0.05, Math.abs(g.n[2]) > 0.8 ? 0 : sin(a) * o];
    const v = (j, k) => { const q = (j % n) / n * TAU + k * 0.6, w = r * (k ? 0.62 : 1) * (0.8 + rnd(i * 7 + b, j % n, k) * 0.4); return [c[0] + cos(q) * w, c[1] + sin(q) * w, c[2] + (k ? r * 0.75 : -r * 0.2)]; }, top = [c[0], c[1], c[2] + r * 1.05];
    const tri = (P) => { const W = P.map((p) => F.to(...p)), m = P[0].map((_, k) => P.reduce((q, p) => q + p[k], 0) / P.length - c[k]); R.glowPoly(W, shine(S, ink, unit(F.dir(...m)))); };
    for (let j = 0; j < n; j++) { tri([v(j, 0), v(j + 1, 0), v(j + 1, 1), v(j, 1)]); tri([v(j, 1), v(j + 1, 1), top]); }
  }
}
/** Las vetas: hilos de oro que serpentean por la peña y se parten en ramitas, sin cruzar una boca. */
function veins(R, V, cut) {
  const H = V.isle.hollow, S = V.isle.gold, K = V.isle.inks.vein, shell = shellOf(V, H), on = (a, z) => { const q = shell.at(a, z); return q.p.map((x, k) => x + q.n[k] * 0.05); };
  const thread = (a, z, n, dir, w, seed) => { let p = on(a, z); for (let i = 0; i < n && z < H.wallM + 3; i++) { a += dir * (0.02 + rnd(seed, i) * 0.06); z += 0.15 + rnd(seed, i, 1) * 0.7; if (rnd(seed, i, 2) < 0.4) dir = -dir; const from = p, q = on(a, z), m = p.map((x, k) => (x + q[k]) / 2); if (!cut(m) && !cut(q) && !cut(p)) R.at(q[2], () => R.glowLine([from, q], w * (1 - i / n * 0.6), pick(K, seed + i))); if (w > 0.1 && i % 5 === 3) thread(a, z, 5, -dir, w * 0.55, seed * 7 + i); p = q; } };
  for (let i = 0; i < S.veins; i++) thread(i * 2.39996, 0.5 + rnd(i, 41) * (H.wallM - 6), 16, i % 2 ? 1 : -1, S.veinM * (0.7 + rnd(i, 42) * 0.7), i + 60);
}
export function gold(R, V, cut) {
  veins(R, V, cut);
  const S = V.isle.gold, K = V.isle.inks, rocky = litRig(R, rockLight(V));
  goldOf(V).forEach((g, i) => R.at(g.p[2] + 0.5, () => {
    if (g.what === "disco") return disc(R, V, g); const P = S.pieces[g.what]; if (!P) return nugget(R, V, g, i);
    // las del piso, sobre su pedestal de piedra
    const foot = Math.abs(g.n[2]) > 0.8 ? S.standM : 0, F = stand(V, foot ? { ...g, p: [g.p[0], g.p[1], g.p[2] + foot] } : g), ink = pick(K.gold, g.c);
    if (foot) for (const [w, a, b] of S.stand) rocky.box(g.p[0], g.p[1], g.p[2] + foot * a, g.p[2] + foot * b, w * g.k, w * g.k, pick(K.room, g.c), Math.atan2(F.y[1], F.y[0]));
    for (const q of P) { slab(R, S, F, q, ink); if (q[0] && q[7] !== 0) slab(R, S, F, [-q[0], ...q.slice(1)], ink); }
  }));
}
/** Los destellos: a cada rato, una pieza chispea. */
export function glints(R, V, t) {
  if (R.shadow) return; const K = V.isle.inks, S = V.isle.gold;
  goldOf(V).forEach((g, i) => { const q = sin(t * 1.7 + i * 2.4) ** 15; if (q > 0.15) R.at(g.p[2] + 1, () => R.glow(g.p.map((x, k) => x + g.n[k] * g.k * 1.5), S.glintM * q, K.starlight)); });
}
/** Los hongos que alumbran, al pie de los árboles del bosque de adentro. */
export function shrooms(R, V) {
  const K = V.isle.inks;
  for (const W of [V.isle.woods, V.isle.grotto]) W.shrooms.forEach(([u, v, k], c) => { for (let i = 0; i < 5; i++) { const a = i * 2.4 + c, d = i ? 0.3 * k * (0.7 + rnd(i, c)) : 0, x = u + cos(a) * d, y = v + sin(a) * d, h = k * (i ? 0.25 + rnd(i, c, 2) * 0.3 : 0.75), r = k * (i ? 0.13 : 0.26), z = W.floorM - 0.1; R.glowLine([[x, y, z], [x, y, z + h]], r * 0.45, K.shroom[1]); const ring = (q, t) => Array.from({ length: 7 }, (_, j) => [x + cos(j / 7 * TAU) * q, y + sin(j / 7 * TAU) * q, z + t]), A = ring(r, h * 0.9), B = ring(r * 0.6, h * 1.2); for (let j = 0; j < 7; j++) { const m = (j + 1) % 7; R.glowPoly([A[j], A[m], B[m], B[j]], K.shroom[j % 2 ? 0 : 2]); } R.glowPoly(B, K.shroom[2]); R.glowPoly(A, K.shroom[1]); } });
}
