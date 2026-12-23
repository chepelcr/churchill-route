// VIAJE A IRIRIA — la montaña rusa de la feria: sale del tablado hacia una isla en el mar, sube el cerro entre el bosque, cae
// al río, atraviesa la cascada y cruza por dentro la montaña, donde están las estrellas.
//
// El cuento es de la tradición bribri (Talamanca) y está contado con lo que dicen las fuentes de
// `docs/design/viaje-a-iriria.md`: Iriria es la niña tierra; el mundo, una gran casa cónica con la bóveda de techo, y las
// estrellas, las puntas de los bejucos que la amarran; Duwàlök, el dueño de los animales, cura a la danta que hirieron. Ni
// Sibö ni los objetos de los awapa se dibujan.
//
// La forma es código; las medidas (metros), las tintas, los animales y dónde va cada uno son data (`feriaAssets.json →
// iriria.view3d`). El terreno lo calcula `domain/isle.js` y la vía `game/coasterTrack.js`, los mismos que mide la prueba.
import { bulbText } from "./bulbFont.js";
import { emitLight } from "./nightlights.js";
import { hexRgb } from "../lightModel.js";
import { piece } from "./rigPiece.js";
import { rail, stairs } from "./feriaGates.js";
import { bridgeOf } from "../../game/feriaGates.js";
import { forest, isleOf, rnd } from "../../domain/isle.js";
import { coasterTrack } from "../../game/coasterTrack.js";
import { doorK, frame, hinge, occupied, put, seatCount, seatFrame, steady, turned, trainCar } from "../../game/feriaMotion.js";

const TAU = Math.PI * 2, { cos, sin, hypot, min, max, round, floor } = Math;
const pick = (list, i) => list[((i % list.length) + list.length) % list.length];
const isMesh = (R) => R.C[2] > 1e5;
const mix = (a, b, k) => a + (b - a) * k;
const sideOf = (r) => [r.up[1] * r.f[2] - r.up[2] * r.f[1], r.up[2] * r.f[0] - r.up[0] * r.f[2], r.up[0] * r.f[1] - r.up[1] * r.f[0]];
const frameOf = (r) => ({ p: r.p, f: r.f, up: r.up, s: sideOf(r) });

// un bulto de veinte caras: copas, frutos, piedras. `inks` [arriba, abajo]
const PHI = (1 + Math.sqrt(5)) / 2;
const ICO = [[-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0], [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI], [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1]].map((v) => v.map((x) => x / hypot(1, PHI)));
const FACES = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
function lump(R, o, r, rz, inks) {
  if (!isMesh(R)) { R.ball(o, r, inks[0], 9); return; }
  const v = ICO.map((p) => [o[0] + p[0] * r, o[1] + p[1] * r, o[2] + p[2] * rz]);
  for (const [a, b, c] of FACES) R.poly([v[a], v[b], v[c]], ICO[a][2] + ICO[b][2] + ICO[c][2] > -0.3 ? inks[0] : inks[1]);
}
const cone = (n, r, z, o = [0, 0], a0 = 0) => Array.from({ length: n }, (_, i) => [o[0] + cos(a0 + i / n * TAU) * r, o[1] + sin(a0 + i / n * TAU) * r, z]);
function band(R, A, B, inks) { for (let i = 0; i < A.length; i++) { const j = (i + 1) % A.length; R.poly([A[i], A[j], B[j], B[i]], Array.isArray(inks) ? pick(inks, i) : inks); } }

/** Un animal de `isle.creatures`: cajas [x, y, z0, z1, largo, ancho, tinta] y sus manchas, con la nariz hacia +x. */
function creature(R, C, inks, k = 1) {
  for (const [x, y, z0, z1, w, d, ink] of C.boxes) R.box(x * k, y * k, z0 * k, z1 * k, w * k, d * k, inks[ink]);
  if (!R.shadow) for (const [x, y, z, r, ink] of C.dots || []) R.dot([x * k, y * k, z * k], r * k, inks[ink]);
}

// ── EL BOSQUE ── cada especie es una forma; cuáles hay y cuánto miden lo dice `isle.trees`
const SPECIES = {
  // copa ancha en pisos, tronco alto con gambas
  ceiba(R, o, h, r, S, a) {
    R.line([o, [o[0], o[1], o[2] + h * 0.8]], S.trunkM, S.trunk);
    if (isMesh(R)) for (let i = 0; i < 5; i++) { const q = a + i / 5 * TAU; R.poly([[o[0] + cos(q) * S.trunkM * 2, o[1] + sin(q) * S.trunkM * 2, o[2] - 0.3], [o[0], o[1], o[2] - 0.3], [o[0], o[1], o[2] + h * 0.26]], S.trunk); }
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
};
// ── LA ISLA ──
function island(R, V) {
  const I = V.isle, K = I.inks, G = isleOf(V), mesh = isMesh(R), step = mesh ? I.cellM : I.lowCellM, T = G.T;
  const [u0, v0] = [I.shore.at[0] - I.shore.rM[0], I.shore.at[1] - I.shore.rM[1]], nu = Math.ceil(I.shore.rM[0] * 2 / step), nv = Math.ceil(I.shore.rM[1] * 2 / step);
  const H = Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => { const u = u0 + i * step, v = v0 + j * step; return [u, v, G.height(u, v)]; }));
  const cut = (p) => G.near(p[0], p[1], max(I.tunnel.halfM, I.tunnel.heightM * 0.8) + 0.2).some((q) => G.inside[q.i] && p[2] > q.z - 1.6 && p[2] < q.z + I.tunnel.heightM + 2.4 || q.z > p[2] - 0.2 && q.z < p[2] + 0.9 && G.inside[q.i]);
  const ink = (a, b, c, n) => {
    const z = (a[2] + b[2] + c[2]) / 3, steep = max(a[2], b[2], c[2]) - min(a[2], b[2], c[2]), list = z < I.landM - 1.2 ? K.reef : z < I.landM - 0.35 ? K.sand : steep > step * 1.35 ? K.rock : z > I.house.floorM - 2 ? K.high : K.grass;
    return pick(list, floor(n * 97));
  };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const [a, b, c, d] = [H[j][i], H[j][i + 1], H[j + 1][i + 1], H[j + 1][i]];
    // en el lienzo no hay mar que tape el fondo: lo que queda bajo el agua no se pinta
    if (max(a[2], b[2], c[2], d[2]) < (mesh ? I.seaM + 0.6 : I.landM - 2)) continue;
    R.at(min(a[2], b[2], c[2], d[2]), () => { let k = 0; for (const t of (i + j) % 2 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) { const m = [0, 1, 2].map((q) => (t[0][q] + t[1][q] + t[2][q]) / 3); if (mesh && cut(m)) { k++; continue; } R.poly(t, ink(...t, rnd(i, j, k++))); } });
  }
  // el agua quieta: la laguna y el río, que termina en ella
  R.at(I.waterM + 0.05, () => {
    for (const { at, rM } of [I.pool, I.river.end]) R.poly(cone(20, 1, I.waterM).map(([x, y, z]) => [at[0] + x * (rM[0] + 0.6), at[1] + y * (rM[1] + 0.6), z]), K.water[0]);
    const P = I.river.points, w = I.river.wM / 2 + 1.2, L = P.map((p, i) => { const a = P[max(0, i - 1)], b = P[min(P.length - 1, i + 1)], d = hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d]; return [-1, 1].map((e) => [p[0] + n[0] * w * e, p[1] + n[1] * w * e, I.waterM - 0.04]); });
    for (let i = 0; i + 1 < L.length; i++) R.poly([L[i][0], L[i + 1][0], L[i + 1][1], L[i][1]], K.water[0]);
  });
  for (const t of forest(V)) R.at(t.o[2] + t.h * 0.5, () => SPECIES[I.trees[t.kind].form](R, t.o, t.h, t.r, I.trees[t.kind], t.a));
  // las piedras del agua y de la orilla
  for (const [u, v, r] of I.stones) R.at(0.4, () => lump(R, [u, v, max(I.waterM, G.height(u, v)) + r * 0.15], r, r * 0.7, K.rock));
  for (const c of I.placed) { const z = c.zM ?? G.height(c.at[0], c.at[1]) + (c.upM || 0); R.at(z + 1, () => piece(R, null, turned(c.deg * Math.PI / 180, [...c.at, z]), (R) => creature(R, I.creatures[c.kind], K, c.k))); }
  house(R, V); if (mesh) for (const c of G.caves) tunnel(R, V, c);
  // las mazorcas de cacao que alumbran la subida
  const Q = I.pods, every = round(Q.everyM / (T.L / T.N));
  for (let i = round(Q.fromM / (T.L / T.N)); i * T.L / T.N < T.top; i += every) {
    const r = T.rows[i], s = sideOf(r), e = i / every % 2 ? 1 : -1, p = [r.p[0] + s[0] * Q.sideM * e, r.p[1] + s[1] * Q.sideM * e], z = r.p[2] + Q.upM;
    R.at(z, () => { R.line([[...p, max(I.seaM, G.height(...p) - 0.3)], [...p, z]], 0.16, K.wood[0]); lump(R, [...p, z + 0.5], 0.36, 0.68, [pick(K.pods, i / every), pick(K.pods, i / every)]); if (!R.shadow) for (let k = 0; k < 6; k++) R.glow([p[0] + cos(k / 6 * TAU) * 0.33, p[1] + sin(k / 6 * TAU) * 0.33, z + 0.5 + (k % 2 - 0.5) * 0.4], 0.07, pick(V.inks.bulbs, k)); });
  }
}
/** LA Ú SULË: la casa cónica, con el techo hasta el suelo y una sola puerta. De noche, las puntas de sus bejucos son estrellas. */
function house(R, V) {
  const I = V.isle, h = I.house, K = I.inks, n = isMesh(R) ? 24 : 12, o = h.at, z0 = h.floorM, door = h.doorDeg * Math.PI / 180, at = (k, a, out = 0) => { const r = mix(h.rM, 0.12, k) + out; return [o[0] + cos(a) * r, o[1] + sin(a) * r, z0 + h.hM * k]; };
  R.at(z0 + 0.1, () => R.poly(cone(n, h.rM + 0.9, z0 + 0.06, o), K.sand[0]));
  for (let l = 0; l < h.layers; l++) R.at(z0 + h.hM * l / h.layers + 0.4, () => {
    const a = l / h.layers, b = (l + 1) / h.layers, low = Array.from({ length: n }, (_, i) => at(a, i / n * TAU, 0.32)), top = Array.from({ length: n }, (_, i) => at(b, i / n * TAU)), under = Array.from({ length: n }, (_, i) => at(a, i / n * TAU));
    band(R, low, top, [K.thatch[l % 2], K.thatch[2 - l % 2]]); if (!R.shadow && isMesh(R)) band(R, under, low, K.thatch[3]);
  });
  R.at(z0 + h.hM + 0.3, () => R.line([at(1, 0), [o[0], o[1], z0 + h.hM + 0.9]], 0.3, K.wood[0]));
  // la entrada, con su cobertizo
  R.at(z0 + 3, () => piece(R, null, turned(door, [o[0], o[1], z0]), (R) => {
    const x = h.rM + 0.5, w = h.doorM[0] / 2, H = h.doorM[1];
    for (const e of [-1, 1]) { R.line([[x + 0.9, e * (w + 0.2), 0], [x + 0.9, e * (w + 0.2), H]], 0.2, K.wood[0]); R.poly([[x + 1.3, e * (w + 0.7), H - 0.35], [x + 1.3, 0, H + 0.9], [x - 2.2, 0, H + 0.9], [x - 1, e * (w + 0.7), H - 0.35]], K.thatch[1]); }
    R.poly([[x + 0.42, -w, 0.02], [x + 0.42, w, 0.02], [x - 0.75, w, H - 0.2], [x - 0.75, -w, H - 0.2]], K.night);
    if (!R.shadow) R.glowPoly([[x + 0.5, -w * 0.6, 0.05], [x + 0.5, w * 0.6, 0.05], [x - 0.3, w * 0.45, H * 0.6], [x - 0.3, -w * 0.45, H * 0.6]], K.fire);
  }));
  if (R.shadow) return;
  R.at(z0 + h.hM * 0.6, () => { for (let i = 0; i < h.vines; i++) { const a = door + Math.PI / h.vines + i / h.vines * TAU, end = 0.2 + 0.12 * (i % 3); R.line([at(0.97, a, 0.3), at((0.97 + end) / 2, a + 0.12, 0.36), at(end, a, 0.38)], 0.07, K.wood[1]); for (const k of [end, mix(end, 1, 0.33), mix(end, 1, 0.66)]) R.glow(at(k, a + (k === end ? 0 : 0.1), 0.45), h.starM, pick(K.stars, i)); } });
}
/** LA CUEVA: por dentro el cerro es la gran casa del mundo — los arcos son sus varas y las estrellas, las puntas de los bejucos. */
function tunnel(R, V, [a, b]) {
  // LA CUEVA SE LADEA CON LA VÍA: el tren entra peraltado, y las cabezas van hacia adentro de la curva, no para arriba. Derecha,
  // la más alta de pelo afro sacaba media cabeza por la pared (`tools/test-feria-motion.mjs`)
  const I = V.isle, K = I.inks, N = I.tunnel, T = coasterTrack(V), n = 10, stepN = 3, ring = (i, k = 1) => {
    const r = T.rows[((i % T.N) + T.N) % T.N], F = frameOf(r);
    return Array.from({ length: n + 1 }, (_, j) => { const q = Math.PI * (1.12 - 1.24 * j / n), y = cos(q) * N.halfM * k, z = sin(q); return put(F, [0, y, z > 0 ? z * N.heightM * k : z * 3.2]); });
  };
  const from = a - 3, to = b + 4, rings = []; for (let i = from; i < to; i += stepN) rings.push(ring(i)); rings.push(ring(to));
  rings.forEach((A, i) => {
    const B = rings[i + 1]; if (!B) return;
    R.at(A[0][2], () => {
      for (let j = 0; j < n; j++) R.poly([A[j], B[j], B[j + 1], A[j + 1]], pick(K.cave, floor(rnd(i, j) * 9)));
      R.poly([A[0], A[n], B[n], B[0]], K.cave[0]);
      for (let k = 0; k < N.stars; k++) { const j = 1 + floor(rnd(i, k, 3) * (n - 2)), P = A[j].map((x, q) => mix(x, B[j][q], rnd(i, k, 5))), r = T.rows[(from + i * stepN + T.N) % T.N].p, C = [r[0], r[1], r[2] + 1.5]; R.glow(P.map((x, q) => mix(x, C[q], 0.1)), N.starM * (0.55 + rnd(i, k, 6)), pick(K.stars, k + i)); }
      if (i % 3 === 1) { const Q = ring(from + i * stepN, 0.95); R.line(Q, 0.13, K.wood[1]); for (const j of [2, 5, 8]) { const p = Q[j], up = T.rows[(from + i * stepN + T.N) % T.N].up, d = 0.45 + rnd(i, j) * 0.4, q = p.map((x, k) => x - up[k] * d); R.line([p, q], 0.05, K.wood[1]); R.glow(q, N.starM * 1.5, pick(K.stars, j)); } }
      if (i % 4 === 2) { const p = A[n / 2 + (i % 8 === 2 ? 1 : -1)]; piece(R, null, turned(rnd(i, 1) * TAU, [p[0], p[1], p[2] - 0.05]), (R) => creature(R, I.creatures.murcielago, K, 1.5)); }
    });
  });
  // las dos bocas: un arco de piedras, y arriba el cerro
  for (const [i, e] of [[from, -1], [to, 1]]) {
    const r = T.rows[((i % T.N) + T.N) % T.N], F = frame([...r.p], r.f.map((x) => x * e), r.up), G = isleOf(V);
    R.at(r.p[2], () => piece(R, null, F, (R) => {
      for (let y = -6; y <= 6; y++) for (let z = -2; z < 24; z++) {
        const w = y * 1.05, x = (rnd(y, z, i) - 0.5) * 0.5, edge = hypot(w / N.halfM, max(0, z + 0.5) / N.heightM); if (edge < 1.02) continue;
        const p = put(F, [-1.6, w, 0]), hill = G.raw(p[0], p[1]) - r.p[2]; if (z > hill - 0.4 || edge > 1.9 && hill < 7) continue;
        R.box(x - 0.5, w, z, z + 1.02, 1.5, 1.08, pick(K.rock, floor(rnd(y, z, 2) * 9)));
      }
    }));
  }
}
// LA CASCADA: láminas de agua que caen, y la espuma abajo. El tren la atraviesa
function cascade(R, V, t) {
  const F = V.isle.fall, K = V.isle.inks, cols = isMesh(R) ? F.cols : 5, n = isMesh(R) ? F.rows : 3, H = F.topM - V.isle.waterM, w = F.wM / cols;
  {
    for (let c = 0; c < cols; c++) for (let k = 0; k < n; k++) {
      const q = ((k + rnd(c, 1) + t * F.fallHz * (0.85 + 0.3 * rnd(c, 2))) % n) / n, d = q * q * 0.5 + q * 0.5, z = F.topM - H * d, h = H / n * (0.5 + q * 0.7), j = (c + k) % K.fall.length;
      piece(R, `iriria:agua:${j}`, { p: [F.at[0] + (c + 0.5) * w - F.wM / 2, F.at[1] - 0.4 - q * F.outM + (rnd(c, k) - 0.5) * 0.4, max(V.isle.waterM + h / 2, z)], f: [1, 0, 0], up: [0, 0, h], s: [0, 1, 0] }, (R) => R.at(0, () => R.box(0, 0, -0.5, 0.5, F.wM / F.cols * 0.86, 0.16, K.fall[j])));
    }
    for (let i = 0; i < F.foam; i++) { const q = (t * 0.7 + rnd(i, 3)) % 1, a = rnd(i, 4) * TAU, r = F.wM * 0.35 + q * 2.6; piece(R, "iriria:espuma", { p: [F.at[0] + cos(a) * r * 1.2, F.at[1] - F.outM - 0.4 + sin(a) * r * 0.5, V.isle.waterM + 0.1 + sin(q * Math.PI) * 0.9], f: [1 - q * 0.6, 0, 0], up: [0, 0, 1 - q * 0.6], s: [0, 1 - q * 0.6, 0] }, (R) => R.at(0, () => R.dot([0, 0, 0], 0.42, K.fall[0]))); }
    // la bruma que levanta al caer
    const B = F.mist; if (!R.shadow) R.at(V.isle.waterM + 2, () => { for (let i = 0; i < B.n; i++) { const q = (t / B.lifeS + i / B.n) % 1, a = rnd(i, 5) * TAU, r = F.wM * 0.5 * rnd(i, 6) + q * 1.6; R.puff([F.at[0] + cos(a) * r * 1.3, F.at[1] - F.outM - 0.3 + sin(a) * r * 0.6, V.isle.waterM + 0.4 + q * B.riseM], B.sizeM[0] + (B.sizeM[1] - B.sizeM[0]) * q, K.fall[0], B.alpha * min(1, q * 5) * (1 - q)); } });
  }
}
// LO QUE VUELA: lapas en pareja y morphos, cada uno en su ronda
function flyers(R, V, t) {
  const I = V.isle, K = I.inks;
  I.flyers.forEach((f, i) => {
    const C = I.creatures[f.kind], a = t * f.speed + i * 1.9, p = [f.at[0] + cos(a) * f.rM[0], f.at[1] + sin(a) * f.rM[1], f.zM + sin(t * 0.9 + i * 2) * f.bobM], d = [-sin(a) * f.rM[0] * Math.sign(f.speed), cos(a) * f.rM[1] * Math.sign(f.speed), 0], l = hypot(...d), F = frame(p, d.map((x) => x / l), [0, 0, 1]);
    piece(R, `iriria:${f.kind}`, F, (R) => R.at(0, () => creature(R, C, K, f.k)));
    const flap = sin(t * f.flapHz * TAU + i) * 0.75 + 0.15;
    for (const e of [-1, 1]) { const s = F.s.map((x, q) => x * e * cos(flap) + F.up[q] * sin(flap)); piece(R, `iriria:${f.kind}:ala`, { p, f: F.f, up: F.up.map((x, q) => x * cos(flap) - F.s[q] * e * sin(flap)), s }, (R) => R.at(0.1, () => { for (const [x, y, w, d2, ink] of C.wing) R.box(x * f.k, y * f.k, -0.02, 0.02, w * f.k, d2 * f.k, K[ink]); })); }
  });
}
// una franja tejida de triángulos, como la de un canasto: de `a` a `b`, entre dos altos, un pelo afuera de la cara (`n`)
function weave(R, a, b, z0, z1, n, m, inks) {
  if (R.shadow) return;
  const at = (k, z) => [mix(a[0], b[0], k) + n[0] * 0.02, mix(a[1], b[1], k) + n[1] * 0.02, z];
  for (let i = 0; i < m; i++) { R.poly([at(i / m, z0), at((i + 1) / m, z0), at((i + 0.5) / m, z1)], pick(inks, i)); }
}

/** El juego entero. `part`: lo quieto o lo que se mueve, por aparte (`attractions.js → SPLIT`). */
export function coaster(R, { rM, t, ph, V, A, crew, night = 0, M = steady(V, t, ph), part = null }) {
  const I = V.inks, C = V.coaster, T = coasterTrack(V), [cl, cw, ch] = V.carM;
  if (part !== "live") {
    if (!R.shadow) island(R, V);
    trackWork(R, V, T); station(R, V);
  }
  if (part === "still") return;
  if (!R.shadow) { cascade(R, V, t); flyers(R, V, t); }
  const front = trainCar(V, M, 0), Lt = V.trainLamp;
  if (!R.shadow && night > 0 && A) for (let i = 0; i <= V.cars; i += Lt.every) { const p = trainCar(V, M, i).p, [x, y] = R.ground(p[0], p[1]); emitLight(`${A.id}:tren${i}`, { x, y, r: Lt.radiusM * R.ppm, rgb: hexRgb(Lt.ink), heightM: p[2] + 2.4, intensity: Lt.intensity * night, soft: true }); }
  // LA DANTA que lleva el tren: la que Duwàlök curó
  piece(R, "iriria:danta", front, (R) => R.at(1, () => { creature({ ...R, box: (x, y, a, b, ...o) => R.box(x, y, max(0, a - V.headDropM), b - V.headDropM, ...o), dot: (p, ...o) => R.dot([p[0], p[1], p[2] - V.headDropM], ...o) }, V.isle.creatures.danta, V.isle.inks, V.headK); if (!R.shadow) for (const e of [-1, 1]) R.glow([V.headK * 1.1, e * V.headK * 0.42, V.headK * 0.9], 0.13, I.lamp); }));
  for (let i = 1; i <= V.cars; i++) piece(R, `iriria:carro:${i % I.cars.length}`, trainCar(V, M, i), (R) => R.at(ch, () => {
    const ink = pick(I.cars, i), [d0, d1] = V.doorM, y = cw / 2 - 0.1, H = ch * 0.8, z = V.floorM, band = ch * 0.35;
    R.box(0, 0, 0, z, cl, cw, { top: I.seat, side: I.wood }); R.box(-cl * 0.25, 0, z, z + 0.38, cl * 0.36, cw - 0.3, I.seat);
    // los costados, cada uno con el hueco de su puerta: por una se sube y por la otra se baja
    for (const e of [-1, 1]) { R.box((d0 - cl / 2) / 2, e * y, z, H, d0 + cl / 2, 0.2, ink); R.box((d1 + cl / 2) / 2, e * y, z, H, cl / 2 - d1, 0.2, ink); }
    for (const e of [-1, 1]) R.box(e * (cl / 2 - 0.1), 0, z, e < 0 ? ch * 1.25 : H, 0.2, cw, ink);
    for (const e of [-1, 1]) { weave(R, [-cl / 2, e * cw / 2], [d0, e * cw / 2], z, band - 0.03, [0, e], 3, I.weave); R.line([[-cl / 2, e * cw / 2, band], [d0, e * cw / 2, band]], 0.07, I.trim); R.line([[d1, e * cw / 2, band], [cl / 2, e * cw / 2, band]], 0.07, I.trim); if (!R.shadow) R.glow([cl * 0.42, e * (cw / 2 + 0.03), ch * 0.6], 0.09, I.lamp); }
    weave(R, [-cl / 2, -cw / 2], [-cl / 2, cw / 2], ch * 0.45, ch * 1.1, [-1, 0], 5, I.weave);
    R.line([[-cl / 2, 0, 0.12], [-cl / 2 - 0.35, 0, 0.12]], 0.16, I.tie);
  }));
  for (let i = 1; i <= V.cars; i++) for (const e of [-1, 1]) piece(R, `iriria:puerta:${i % I.cars.length}`, hinge(trainCar(V, M, i), [V.doorM[1], e * (cw / 2 - 0.05), V.floorM + 0.02], -1, e, doorK(M, i, e)), (R) => R.at(0.3, () => { const w = V.doorM[1] - V.doorM[0]; R.box(w / 2, 0, 0, ch * 0.8 - V.floorM - 0.02, w - 0.04, 0.1, pick(I.cars, i)); if (!R.shadow) for (const s of [-1, 1]) R.dot([w / 2, s * 0.06, ch * 0.4], 0.16, I.trim); }));
  if (R.shadow || !crew) return;
  for (let i = 0; i < seatCount("coaster", V); i++) {
    if (i === M.mine || !occupied("coaster", V, i, M)) continue;
    const F = seatFrame("coaster", V, rM, M, i);
    R.at(F.p[2] + 1, () => crew.sit(R, `coaster${i}`, V.person, F, { guest: M.seats?.[i], arms: sin(t * 0.9 + i * 2.4) > 0.1 ? "raised" : null }));
  }
}

const works = new WeakMap();
// dónde va cada pata: una cada tanto, salvo adentro de la cueva o si le cae encima a otro tramo
function postsOf(V, T) {
  if (works.has(V)) return works.get(V);
  const C = V.coaster, G = isleOf(V), out = [], every = max(1, round(C.postEveryM / (T.L / T.N)));
  for (let i = 0; i < T.N; i += every) {
    const r = T.rows[i], [u, v, z] = r.p; if (G.inside[i]) continue;
    const foot = V.gates.rectM[3] > v && v < C.deckV ? 0 : max(V.isle.seaM, G.height(u, v)) - 1.2;
    if (z - foot < 1 || T.rows.some((q) => q.p[2] < z - 0.8 && hypot(q.p[0] - u, q.p[1] - v) < 1.9)) continue;
    out.push([r, foot]);
  }
  works.set(V, out);
  return out;
}
function trackWork(R, V, T) {
  const I = V.inks, C = V.coaster;
  for (const [r, foot] of postsOf(V, T)) {
    // la pata llega a la ESPINA, que en una curva peraltada queda corrida del eje de la vía
    const [u, v, z] = put(frameOf(r), [0, 0, -0.32]);
    R.at(mix(foot, z, 0.6), () => {
      const s = [r.f[1], -r.f[0]], tall = z - foot, w = tall > 3 ? 0.5 + tall * 0.1 : 0;
      if (w) { for (const e of [-1, 1]) R.line([[u + s[0] * w * e, v + s[1] * w * e, foot], [u + s[0] * 0.2 * e, v + s[1] * 0.12 * e, z]], C.postM, I.stem); for (let k = 0.35; k < 0.9; k += 0.3) { const q = w * (1 - k) + 0.12 * k, h = mix(foot, z, k); R.line([[u - s[0] * q, v - s[1] * q, h], [u + s[0] * q, v + s[1] * q, h]], C.postM * 0.6, I.stem); } }
      else R.line([[u, v, foot], [u, v, z]], C.postM, I.stem);
    });
  }
  // la vía en tramos: la espina, los dos rieles, los durmientes y sus bombillos
  const chunk = 12, on = (i, y, z) => put(frameOf(T.rows[i % T.N]), [0, y, z]);
  for (let a = 0; a < T.N; a += chunk) {
    const ids = Array.from({ length: min(chunk, T.N - a) + 1 }, (_, k) => a + k);
    R.at(T.rows[a].p[2], () => {
      R.line(ids.map((i) => on(i, 0, -0.32)), C.spineM, I.spine);
      for (const e of [-1, 1]) R.line(ids.map((i) => on(i, e * C.gaugeM / 2, 0)), C.railM, I.rail);
      for (const i of ids) {
        if (i % C.tieEvery === 0) R.line([on(i, -C.gaugeM / 2, 0), on(i, 0, -0.32), on(i, C.gaugeM / 2, 0)], C.railM * 0.7, I.tie);
        if (!R.shadow && i % C.bulbEvery === 0) for (const e of [-1, 1]) R.glow(on(i, e * (C.gaugeM / 2 + 0.16), 0), C.bulbM, pick(I.bulbs, i / C.bulbEvery));
      }
    });
  }
}
// LA ESTACIÓN: un rancho de palma con horcones, su franja tejida y el rótulo de bombillos hacia la feria
// POR DONDE SE SALE: la plataforma de atrás, del otro lado de la vía, y el puente de madera que pasa por encima del tren
function exitWay(R, V) {
  const I = V.inks, K = V.isle.inks, S = V.coaster.station, L = V.landing, B = L.bridge, U = bridgeOf(V).up, [u0, u1] = S.u, [w0, w1] = S.exitV, w = B.wM / 2, h = B.hM, z = S.hM;
  const a0 = U.foot - 0.02, a1 = 2 * B.fromU - a0, v1 = B.v + w, front = V.gates.out[1], floor = (x0, x1, y0, y1) => R.box((x0 + x1) / 2, (y0 + y1) / 2, 0, z, x1 - x0, y1 - y0, { top: I.platform, side: I.platformSide });
  R.at(z, () => { floor(u0, u1, w0, w1); floor(a0, a1, w1, v1); weave(R, [u0, w0], [u1, w0], 0.15, z - 0.35, [0, -1], round((u1 - u0) / 0.7), I.weave); });
  for (const pts of [[[u0, w0], [u0, w1], [a0, w1], [a0, B.v - w]], [[a0, v1], [a1, v1], [a1, w1], [u1, w1], [u1, w0]]]) rail(R, pts, 0.95, z, I.trim);
  stairs(R, U);
  R.at(h, () => {
    const y0 = front - w, n = round((v1 - y0) / 0.42);
    for (let i = 0; i < n; i++) R.box(B.u, mix(y0, v1, (i + 0.5) / n), h - 0.1, h, B.wM, (v1 - y0) / n - 0.04, { top: i % 2 ? I.platform : K.wood[2] ?? I.platform, side: I.platformSide });
    for (const e of [-1, 1]) R.box(B.u + e * (w - 0.12), (y0 + v1) / 2, h - 0.34, h - 0.1, 0.18, v1 - y0, K.wood[0]);
    for (const e of [-1, 1]) for (const v of [y0 + 0.15, front + w - 0.1, B.v - w + 0.1, v1 - 0.15]) R.line([[B.u + e * (w - 0.12), v, 0], [B.u + e * (w - 0.12), v, h - 0.3]], 0.2, K.wood[0]);
    if (!R.shadow) for (let i = 0; i <= 12; i++) for (const e of [-1, 1]) R.glow([B.u + e * w, mix(front + w, B.v - w, i / 12), h - 0.05], 0.08, pick(I.bulbs, i));
  });
  rail(R, [[B.u - w, front + w], [B.u - w, v1], [B.u + w, v1]], 0.95, h, I.trim); rail(R, [[B.u - w, front - w], [B.u + w, front - w], [B.u + w, B.v - w]], 0.95, h, I.trim);
}
function station(R, V) {
  const I = V.inks, S = V.coaster.station, K = V.isle.inks, [u0, u1] = S.u, mid = (u0 + u1) / 2, len = u1 - u0, [v0, v1] = S.v, back = S.backM;
  const [a0, , a1, a3] = V.gates.rectM, G = V.gates, g = 1.4 + 0.24;
  R.at(1, () => { const y = V.gates.rectM[1]; rail(R, [[G.in[0] - g, y], [a0, y]], 1, 0, I.trim); rail(R, [[a0, G.out[1] + g], [a0, a3]], 1, 0, I.trim); rail(R, [[G.in[0] + g, y], [a1, y], [a1, a3]], 1, 0, I.trim); });
  R.at(S.hM, () => { R.box(mid, (v0 + v1) / 2, 0, S.hM, len, v1 - v0, { top: I.platform, side: I.platformSide }); weave(R, [u0, v1], [u1, v1], 0.15, S.hM - 0.35, [0, 1], round(len / 0.7), I.weave); weave(R, [u0, v0], [u1, v0], 0.15, S.hM - 0.35, [0, -1], round(len / 0.7), I.weave); });
  exitWay(R, V);
  R.at(S.roofM + 1, () => {
    for (let i = 0; i <= 3; i++) for (const v of [v0 + 0.25, back - 0.25]) { const u = mix(u0 + 0.3, u1 - 0.3, i / 3); R.line([[u, v, 0], [u, v, S.roofM + 0.1]], 0.24, K.wood[0]); }
    const ridge = (v0 + back) / 2, L = S.thatchRows;
    for (const e of [-1, 1]) for (let l = 0; l < L; l++) {
      const eave = e < 0 ? v0 - 0.8 : back + 0.8, a = [mix(eave, ridge, l / L), S.roofM - 0.5 + S.riseM * l / L], b = [mix(eave, ridge, (l + 1.12) / L), S.roofM - 0.5 + S.riseM * (l + 0.98) / L], o = 0.12, m = isMesh(R) ? 12 : 4;
      for (let i = 0; i < m; i++) { const p = mix(u0 - 0.9, u1 + 0.9, i / m), q = mix(u0 - 0.9, u1 + 0.9, (i + 1) / m), j = (rnd(i, l) - 0.5) * 0.12; R.poly([[p, a[0], a[1] + o + j], [q, a[0], a[1] + o + j], [q, b[0], b[1] + o], [p, b[0], b[1] + o]], K.thatch[(i + l) % 3]); }
    }
    R.line([[u0 - 1, ridge, S.roofM - 0.4 + S.riseM], [u1 + 1, ridge, S.roofM - 0.4 + S.riseM]], 0.34, K.thatch[3]);
    if (!R.shadow) for (let i = 0; i <= 20; i++) for (const v of [v0 - 0.8, back + 0.8]) R.glow([mix(u0, u1, i / 20), v, S.roofM - 0.5], 0.1, pick(I.bulbs, i));
  });
  const N = V.sign, half = ((N.text.length * 6 - 1) / 2 + 2) * N.cellM, v = v0 - N.outM;
  R.at(N.zM + 1, () => {
    R.box(mid, v + 0.12, N.zM - N.halfM, N.zM + N.halfM, half * 2, 0.2, I.signBoard);
    for (const z of [-1, 1]) R.line([[mid - half, v, N.zM + z * N.halfM], [mid + half, v, N.zM + z * N.halfM]], 0.18, I.trim);
    for (const e of [-1, 1]) R.line([[mid + e * (half - 0.4), v + 0.2, 0], [mid + e * (half - 0.4), v + 0.2, N.zM]], 0.26, K.wood[0]);
    if (R.shadow) return;
    weave(R, [mid - half, v], [mid + half, v], N.zM + N.halfM + 0.05, N.zM + N.halfM + 0.6, [0, 0.1], 22, I.weave);
    // desde la feria se mira hacia el mar: el renglón corre hacia −u
    for (const [c, r] of bulbText(N.text)) R.glow([mid - c * N.cellM, v - 0.06, N.zM + r * N.cellM], N.bulbM, I.signBulb);
  });
}
