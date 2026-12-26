// LAS MATAS DE LA ISLA — cada especie es una forma; cuáles hay, cuánto miden y de qué color son lo dice `feriaAssets.json →
// iriria.view3d.isle.trees`, y cuáles salen en cada ambiente, `biomes`. También sus piedras y sus animales de bloques.
import { rnd, trunkAt } from "../../domain/isle.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { hypot } from "../../domain/hypot.js";

const SOFT = MATERIALS.voxelSkin.fauna.softM;

const TAU = Math.PI * 2, { cos, sin, floor, min } = Math;
export const pick = (list, i) => list[((i % list.length) + list.length) % list.length];
export const isMesh = (R) => R.C[2] > 1e5;
export const mix = (a, b, k) => a + (b - a) * k;

// un bulto de veinte caras: copas, frutos, piedras. `inks` [arriba, abajo]
const PHI = (1 + Math.sqrt(5)) / 2;
const ICO = [[-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0], [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI], [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1]].map((v) => v.map((x) => x / hypot(1, PHI)));
const FACES = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
// el mismo bulto, partido una vez más: ochenta caras
const MID = new Map(), BALL = ICO.map((p) => p), half = (a, b) => { const k = a < b ? a * 99 + b : b * 99 + a; if (!MID.has(k)) { const m = [0, 1, 2].map((q) => ICO[a][q] + ICO[b][q]), l = hypot(...m); MID.set(k, BALL.push(m.map((x) => x / l)) - 1); } return MID.get(k); };
const FINE = FACES.flatMap(([a, b, c]) => { const x = half(a, b), y = half(b, c), z = half(c, a); return [[a, x, z], [x, b, y], [z, y, c], [x, y, z]]; });
// una fruta: ocho caras
const OCTA = [[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], OCTA_FACES = [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4], [1, 0, 5], [2, 1, 5], [3, 2, 5], [0, 3, 5]];
/** Un bulto redondo de radio `r` y medio alto `rz`; `rough` lo abolla. La tinta va por punta: arriba la clara, abajo la oscura. */
export function lump(R, o, r, rz, inks, rough = 0) {
  if (R.sketch) { R.sketch.push([o, r, rz]); return; }
  if (!isMesh(R)) { R.ball(o, r, inks[0], 9); return; }
  const fine = r > 0.3, tiny = r < 0.25 && !rough, list = fine ? BALL : tiny ? OCTA : ICO, k = (p, i) => 1 + (rough ? (rnd(o[0] + i, o[1], i) - 0.6) * rough : 0);
  const v = list.map((p, i) => { const q = k(p, i); return [o[0] + p[0] * r * q, o[1] + p[1] * r * q, o[2] + p[2] * rz * q]; });
  const n = list.map((p) => [p[0] / r, p[1] / r, p[2] / rz]), c = list.map((p, i) => (inks.length > 2 ? pick(inks, floor(rnd(i, o[0], o[1]) * 9)) : p[2] > -0.15 ? inks[0] : inks[1]));
  // UNA MATA ES HUECA: la cara que queda entera adentro de otro bulto de su copa no se arma, que ahí nadie la ve
  const over = R.crowns?.filter(([p, a]) => p !== o && hypot(p[0] - o[0], p[1] - o[1]) < a + r && !(p[0] === o[0] && p[1] === o[1] && p[2] === o[2])), hid = over?.length && v.map((q) => over.map(([p, a, b]) => hypot((q[0] - p[0]) / a, (q[1] - p[1]) / a, (q[2] - p[2]) / b) < 0.86));
  for (const t of fine ? FINE : tiny ? OCTA_FACES : FACES) if (!hid || !over.some((_, m) => t.every((i) => hid[i][m]))) R.skin(t.map((i) => v[i]), t.map((i) => c[i]), t.map((i) => n[i]));
}
export const cone = (n, r, z, o = [0, 0], a0 = 0) => Array.from({ length: n }, (_, i) => [o[0] + cos(a0 + i / n * TAU) * r, o[1] + sin(a0 + i / n * TAU) * r, z]);
export function band(R, A, B, inks) { for (let i = 0; i < A.length; i++) { const j = (i + 1) % A.length; R.poly([A[i], A[j], B[j], B[i]], Array.isArray(inks) ? pick(inks, i) : inks); } }

/** Una piedra: un bulto abollado, con otro más chico recostado. */
export function rock(R, [x, y, z], r, inks, n = 0) {
  const k = 0.8 + rnd(y, x, n) * 0.3, a = rnd(x, y, n) * TAU, tones = inks.length > 2 ? inks : [...inks, inks[0]];
  lump(R, [x, y, z], r * 0.95, r * 0.8 * k, tones, 0.35); if (r > 0.4) lump(R, [x + cos(a) * r * 0.7, y + sin(a) * r * 0.7, z - r * 0.2], r * 0.6, r * 0.5, tones, 0.35);
}
/** Un animal de `isle.creatures`, de bloques como los del pesebre: cajas [x, y, z0, z1, largo, ancho, tinta], la nariz hacia +x. */
export function creature(R, C, inks, k = 1) {
  for (const [x, y, z0, z1, w, d, ink] of C.boxes) (R.soft || R.box)(x * k, y * k, z0 * k, z1 * k, w * k, d * k, inks[ink], SOFT);
}

/** Dónde entra a la tierra una raíz que sale en (x, y): `z`, o más abajo si ahí el suelo (`S.ground`) queda más hondo. */
const into = (S, x, y, z) => (S.ground ? min(z, S.ground(x, y) - 0.35) : z);
/** El pie del tronco: en una ladera, hasta el lado de abajo. Las macollas no tienen. */
export function planted(R, o, S, ground, t = null) {
  if (S.form === "tuft" || S.form === "heliconia") return;
  const [u, v] = t?.lean ? [o[0] - t.lean[0], o[1] - t.lean[1]] : o, m = S.trunkM * 0.6, low = min(...[[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]].map(([a, b]) => ground(u + a, v + b))) - 0.35, top = o[2] - (t?.up || 0);
  if (low < top - 0.02) R.line([[u, v, low], [u, v, top]], S.trunkM, S.trunk);
  if (t?.up) { const at = (z) => [...trunkAt(t, z).slice(0, 2), z]; R.line([top, (top + o[2]) / 2, o[2]].map(at), S.trunkM, S.trunk); }
}
/** EL ÁRBOL DE LADERA (`forest → lean`): el mismo dibujo, con el tronco y las raíces corridos hacia donde nacen; la copa se queda en su sitio. */
export function leaning(R, t) {
  if (!t.lean) return R; const to = (p) => { const [u, v] = trunkAt(t, p[2]); return [p[0] + u - t.o[0], p[1] + v - t.o[1], p[2]]; }, end = t.o[2] + 3;
  return Object.assign(Object.create(R), {
    line: (pts, ...o) => { const out = []; pts.forEach((p, i) => { const n = pts[i + 1], c = n && min(p[2], n[2]) < end && Math.abs(n[2] - p[2]) > 0.6 ? 6 : 1; for (let k = 0; k < (n ? c : 1); k++) out.push(to(n ? p.map((x, e) => x + (n[e] - x) * k / c) : p)); }); R.line(out, ...o); },
    poly: (P, ...o) => R.poly(P.map(to), ...o),
  });
}

/** Arma una mata hueca: primero se apuntan los bultos de su copa, y después cada uno se salta lo que otro le tapa. */
export function hollow(R, paint) {
  if (!isMesh(R)) { paint(R); return; }
  const none = () => {}, sketch = []; paint({ C: R.C, sketch, shadow: false, at: (_, f) => f(), line: none, poly: none, skin: none, ball: none, glow: none, box: none });
  paint(sketch.length > 1 ? Object.assign(Object.create(R), { crowns: sketch }) : R);
}
// ── EL BOSQUE ── cada especie es una forma; cuáles hay y cuánto miden lo dice `isle.trees`
export const SPECIES = {
  // copa ancha en pisos, tronco alto con gambas
  ceiba(R, o, h, r, S, a) {
    R.line([o, [o[0], o[1], o[2] + h * 0.8]], S.trunkM, S.trunk);
    if (isMesh(R)) for (let i = 0; i < 5; i++) { const q = a + i / 5 * TAU; const x = o[0] + cos(q) * S.trunkM * 2, y = o[1] + sin(q) * S.trunkM * 2; R.poly([[x, y, into(S, x, y, o[2] - 0.3)], [o[0], o[1], o[2] - 0.3], [o[0], o[1], o[2] + h * 0.26]], S.trunk); }
    lump(R, [o[0], o[1], o[2] + h * 0.86], r, h * 0.16, S.crown);
    if (isMesh(R)) for (let i = 0; i < 4; i++) { const q = a + i / 4 * TAU; lump(R, [o[0] + cos(q) * r * 0.7, o[1] + sin(q) * r * 0.7, o[2] + h * (0.74 + 0.06 * (i % 2))], r * 0.55, h * 0.11, S.crown); }
  },
  broadleaf(R, o, h, r, S, a) {
    R.line([o, [o[0], o[1], o[2] + h * 0.6]], S.trunkM, S.trunk);
    lump(R, [o[0], o[1], o[2] + h * 0.68], r, h * 0.32, S.crown);
    if (isMesh(R)) for (let i = 0; i < 2; i++) { const q = a + i * 2.4; lump(R, [o[0] + cos(q) * r * 0.55, o[1] + sin(q) * r * 0.55, o[2] + h * (0.52 + 0.24 * i)], r * 0.66, h * 0.2, S.crown); }
  },
  palm(R, o, h, r, S, a) {
    const top = [o[0] + cos(a) * h * 0.1, o[1] + sin(a) * h * 0.1, o[2] + h * 0.86];
    R.line([o, [o[0] + cos(a) * h * 0.03, o[1] + sin(a) * h * 0.03, o[2] + h * 0.5], top], S.trunkM, S.trunk);
    if (!isMesh(R)) { R.ball(top, r * 0.8, S.crown[0], 7); return; }
    for (let i = 0; i < 8; i++) {
      const q = a + i / 8 * TAU, c = cos(q), s = sin(q), at = (d, z, w) => [top[0] + c * d * r - s * w, top[1] + s * d * r + c * w, top[2] + z * r];
      R.poly([at(0, 0.05, 0), at(0.5, 0.3, 0.24 * r), at(0.55, 0.36, 0), at(0.5, 0.3, -0.24 * r)], S.crown[i % 2]);
      R.poly([at(0.5, 0.3, 0.24 * r), at(1, -0.25, 0), at(0.5, 0.3, -0.24 * r)], S.crown[i % 2]);
    }
  },
  // el platanillo: hojas largas paradas y la flor roja
  heliconia(R, o, h, r, S, a) {
    if (!isMesh(R)) { R.dot([o[0], o[1], o[2] + h * 0.6], r * 0.6, S.crown[0]); return; }
    for (let i = 0; i < 5; i++) { const q = a + i / 5 * TAU, c = cos(q), s = sin(q), w = h * 0.13; R.poly([[o[0], o[1], o[2]], [o[0] + c * r * 0.5 - s * w, o[1] + s * r * 0.5 + c * w, o[2] + h * 0.6], [o[0] + c * r, o[1] + s * r, o[2] + h], [o[0] + c * r * 0.5 + s * w, o[1] + s * r * 0.5 - c * w, o[2] + h * 0.6]], S.crown[i % 2]); }
    for (let i = 0; i < 3; i++) R.box(o[0], o[1] + (i - 1) * 0.12, o[2] + h * (0.45 + i * 0.13), o[2] + h * (0.55 + i * 0.13), 0.12, 0.32, S.fruit[i % S.fruit.length]);
  },
  // el cacao: bajito, con las mazorcas pegadas al tronco
  cacao(R, o, h, r, S, a) {
    R.line([o, [o[0], o[1], o[2] + h * 0.62]], S.trunkM, S.trunk);
    lump(R, [o[0], o[1], o[2] + h * 0.8], r, h * 0.24, S.crown);
    if (isMesh(R)) for (let i = 0; i < 5; i++) { const q = a + i * 2.1; lump(R, [o[0] + cos(q) * S.trunkM * 1.1, o[1] + sin(q) * S.trunkM * 1.1, o[2] + h * (0.16 + i * 0.09)], 0.17, 0.3, [pick(S.fruit, i), pick(S.fruit, i)]); }
  },
  // el guanacaste: tronco corto y grueso, ramas que se abren y una sombrilla inmensa
  umbrella(R, o, h, r, S, a) {
    const y = o[2] + h * 0.42;
    R.line([o, [o[0], o[1], y]], S.trunkM, S.trunk);
    for (let i = 0; i < 6; i++) { const q = a + i / 6 * TAU; R.line([[o[0], o[1], y - 0.2], [o[0] + cos(q) * r * 0.55, o[1] + sin(q) * r * 0.55, o[2] + h * 0.76]], S.trunkM * 0.42, S.trunk); }
    lump(R, [o[0], o[1], o[2] + h * 0.88], r * 0.72, h * 0.13, S.crown);
    if (isMesh(R)) for (let i = 0; i < 7; i++) { const q = a + i / 7 * TAU; lump(R, [o[0] + cos(q) * r * 0.6, o[1] + sin(q) * r * 0.6, o[2] + h * (0.79 + 0.04 * (i % 2))], r * 0.44, h * 0.105, S.crown); }
  },
  // el jícaro: retorcido, ralo, con las jícaras colgando de las ramas
  jicaro(R, o, h, r, S, a) {
    const y = o[2] + h * 0.45; R.line([o, [o[0] + 0.15, o[1], y]], S.trunkM, S.trunk);
    for (let i = 0; i < 4; i++) {
      const q = a + i / 4 * TAU, e = [o[0] + cos(q) * r * 0.8, o[1] + sin(q) * r * 0.8, o[2] + h * (0.72 + 0.1 * (i % 2))];
      R.line([[o[0] + 0.15, o[1], y - 0.1], e], S.trunkM * 0.55, S.trunk); lump(R, [e[0], e[1], e[2] + 0.15], r * 0.42, h * 0.12, S.crown);
      if (isMesh(R)) lump(R, [mix(o[0], e[0], 0.7), mix(o[1], e[1], 0.7), e[2] - h * 0.18], 0.22, 0.26, [pick(S.fruit, i), pick(S.fruit, i)]);
    }
  },
  // el indio desnudo: rojo, casi pelado
  bare(R, o, h, r, S, a) {
    const y = o[2] + h * 0.5; R.line([o, [o[0], o[1], y]], S.trunkM, S.trunk);
    for (let i = 0; i < 6; i++) { const q = a + i * 2.4, k = 0.6 + 0.4 * (i % 2), e = [o[0] + cos(q) * r * k, o[1] + sin(q) * r * k, o[2] + h * (0.7 + 0.05 * i)]; R.line([[o[0], o[1], o[2] + h * (0.34 + 0.03 * i)], e], S.trunkM * 0.4, S.trunk); if (i % 2 === 0) lump(R, e, r * 0.34, h * 0.07, S.crown); }
  },
  // el pino: derecho para arriba, en pisos de ramas que se angostan —cada uno una falda hueca; sólo el de abajo de los altos lleva fondo—, con el tronco pelado hasta `S.bare` de su alto
  pine(R, o, h, r, S, a) {
    const z0 = o[2] + h * S.bare, H = h * (1 - S.bare), top = o[2] + h, n = h < 4 ? 7 : 9, mesh = isMesh(R); R.line([[o[0], o[1], o[2] - 1], [o[0], o[1], top - H * 0.3]], S.trunkM, S.trunk);
    if (!mesh) { for (let i = 0; i < 3; i++) R.ball([o[0], o[1], mix(z0, top, i / 3 + 0.1)], r * (1 - i * 0.28), pick(S.crown, i), 9); return; }
    for (let i = 0; i < S.tiers; i++) {
      const k = i / S.tiers, w = r * (1 - k * 0.78), low = z0 + H * k, tip = [o[0], o[1], min(top, low + H * (1.75 / S.tiers))], rim = Array.from({ length: n * 2 }, (_, j) => { const q = a + i * 0.7 + j / n / 2 * TAU, d = w * (j % 2 ? 0.74 : 1) * (0.92 + rnd(i, j, a) * 0.16); return [o[0] + cos(q) * d, o[1] + sin(q) * d, low + (j % 2 ? 0.1 : -0.06) * w]; });
      const out = (p) => [(p[0] - o[0]) / w, (p[1] - o[1]) / w, 0.75], dark = pick(S.crown, 1), lit = pick(S.crown, i % 2 ? 2 : 0);
      rim.forEach((p, j) => { const q = rim[(j + 1) % rim.length], m = [(p[0] + q[0]) / 2 - o[0], (p[1] + q[1]) / 2 - o[1]]; R.skin([p, q, tip], [dark, dark, lit], [out(p), out(q), [m[0] / w, m[1] / w, 1]]); if (!i && S.bare > 0.2) R.poly([p, q, [o[0], o[1], low + w * 0.2]], dark); });
    }
  },
  // una macolla: jaragua, batamba
  tuft(R, o, h, r, S, a) {
    if (!isMesh(R)) { R.dot([o[0], o[1], o[2] + h * 0.4], r * 0.7, S.crown[0]); return; }
    for (let i = 0; i < 6; i++) { const q = a + i / 6 * TAU, c = cos(q), s = sin(q), w = r * 0.24; R.poly([[o[0] + s * w, o[1] - c * w, o[2]], [o[0] - s * w, o[1] + c * w, o[2]], [o[0] + c * r - s * w * 0.5, o[1] + s * r + c * w * 0.5, o[2] + h * (0.75 + 0.25 * (i % 2))], [o[0] + c * r + s * w * 0.5, o[1] + s * r - c * w * 0.5, o[2] + h * (0.75 + 0.25 * (i % 2))]], pick(S.crown, i)); }
  },
  // el encino del bosque nuboso: el tronco forrado de musgo, bromelias en las horquetas y barbas que cuelgan
  mossy(R, o, h, r, S, a) {
    R.line([o, [o[0], o[1], o[2] + h * 0.6]], S.trunkM, S.trunk);
    lump(R, [o[0], o[1], o[2] + h * 0.74], r, h * 0.26, S.crown); if (!isMesh(R)) return;
    // los gigantes: más ramas, y lianas que cuelgan de la copa
    const n = h > 16 ? 7 : 3; if (n > 3) { for (let i = 0; i < 14; i++) { const q = a + i * 2.4, k = r * (0.35 + 0.6 * rnd(i, a)), z = o[2] + h * (0.6 + 0.12 * rnd(i, a, 2)), x = [o[0] + cos(q) * k, o[1] + sin(q) * k]; R.line([[...x, z], [x[0] + 0.15, x[1], z - 1.5], [...x, z - 2 - rnd(i, a, 3) * 5]], 0.07, S.crown[1]); } for (let i = 0; i < 5; i++) { const q = a + i / 5 * TAU; const x = o[0] + cos(q) * S.trunkM * 2.2, y = o[1] + sin(q) * S.trunkM * 2.2; R.poly([[x, y, into(S, x, y, o[2] - 0.3)], [o[0], o[1], o[2] - 0.3], [o[0], o[1], o[2] + h * 0.2]], S.trunk); } }
    for (let i = 0; i < n; i++) {
      const q = a + i / n * TAU * (n > 3 ? 2 : 1), e = [o[0] + cos(q) * r * 0.72, o[1] + sin(q) * r * 0.72, o[2] + h * (0.58 + 0.07 * i)];
      R.line([[o[0], o[1], o[2] + h * (0.38 + 0.05 * i)], e], S.trunkM * 0.45, S.trunk); lump(R, [e[0], e[1], e[2] + 0.4], r * 0.55, h * 0.13, S.crown);
      const m = [mix(o[0], e[0], 0.55), mix(o[1], e[1], 0.55), mix(o[2] + h * (0.38 + 0.05 * i), e[2], 0.55)];
      for (let k = 0; k < 5; k++) { const b = k / 5 * TAU; R.poly([[m[0], m[1], m[2] + 0.1], [m[0] + cos(b) * 0.3 - sin(b) * 0.09, m[1] + sin(b) * 0.3 + cos(b) * 0.09, m[2] + 0.5], [m[0] + cos(b) * 0.42, m[1] + sin(b) * 0.42, m[2] + 0.72], [m[0] + cos(b) * 0.3 + sin(b) * 0.09, m[1] + sin(b) * 0.3 - cos(b) * 0.09, m[2] + 0.5]], k % 2 ? S.crown[0] : pick(S.fruit, i)); }
      R.box(m[0] + 0.2, m[1], m[2] - 1 - 0.3 * i, m[2] - 0.05, 0.12, 0.2, S.crown[0]);
    }
  },
  // el rabo de mico: un helecho que es un árbol
  fern(R, o, h, r, S, a) {
    const y = o[2] + h * 0.8, top = [o[0], o[1], y]; R.line([o, top], S.trunkM, S.trunk);
    if (!isMesh(R)) { R.ball(top, r * 0.8, S.crown[0], 7); return; }
    for (let i = 0; i < 9; i++) { const q = a + i / 9 * TAU, c = cos(q), s = sin(q), at = (d, z, w) => [o[0] + c * d * r - s * w, o[1] + s * d * r + c * w, y + z * r]; R.poly([at(0.05, 0, 0), at(0.5, 0.34, 0.2 * r), at(1, 0.06, 0), at(0.5, 0.34, -0.2 * r)], S.crown[i % 2]); }
    R.line([top, [o[0] + 0.1, o[1], y + 0.4], [o[0] + 0.25, o[1], y + 0.35]], 0.1, S.crown[1]);
  },
  // el mangle: el tronco y sus raíces de zanco, todos metidos en el barro
  mangrove(R, o, h, r, S, a) {
    const y = o[2] + h * 0.34;
    for (let i = 0; i < 7; i++) { const q = a + i / 7 * TAU, k = r * (0.5 + 0.2 * (i % 2)), p = (d, z) => [o[0] + cos(q) * k * d, o[1] + sin(q) * k * d, z], e = p(1, 0); R.line([p(1, into(S, e[0], e[1], o[2] - 0.6)), p(0.72, o[2] + h * 0.17), p(0, y)], S.trunkM * 0.55, S.trunk); }
    R.line([o, [o[0], o[1], o[2] + h * 0.66]], S.trunkM, S.trunk);
    lump(R, [o[0], o[1], o[2] + h * 0.76], r, h * 0.24, S.crown); if (isMesh(R)) lump(R, [o[0] + cos(a) * r * 0.6, o[1] + sin(a) * r * 0.6, o[2] + h * 0.62], r * 0.6, h * 0.16, S.crown);
  },
};
