// LAS CARRETAS TÍPICAS Y SUS BUEYES, las monturas del carrusel de la feria. En METROS, en el marco tangente a la órbita:
// +x es la marcha, -y da a la pasarela. Medidas y tintas en `materials.json → carousels.rides`; los diseños pintados
// —las ruedas, los costados, la compuerta, la franja del timón— son la lámina `public/sprites/carretas.webp`
// (`tools/gen_carretas.py`), que el aparejo 3D pega con `R.decal`. En el lienzo no se ven: a plomo los tapa el toldo.
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { mounts, platform, saddle, TURN } from "../../domain/carousel.js";
import { animalCells, mountCells } from "./voxelAnimal.js";
import { cartFloor } from "../../domain/carreta.js";

const RIDES = MATERIALS.carousels.rides, C = RIDES.cart, SHEET = C.sheet;
const { gold, gilt, dark } = MATERIALS.seasons.villa;
const { sin, cos } = Math;
const mix = (a, b, k) => a + (b - a) * k;
const half = C.lengthM / 2, side = C.widthM / 2;

/** Un rectángulo de la lámina en la fila de esta carreta: [x0, y0, x1, y1] en fracciones; `part` de `sheet.parts`. */
const cell = (K, part, [a, b, c, d] = [0, 0, 1, 1]) => {
  const [x, y, w, h] = SHEET.parts[part], top = y + K.row * SHEET.rowPx, S = SHEET.sizePx;
  return [(x + w * a) / S, (top + h * b) / S, (x + w * c) / S, (top + h * d) / S];
};
/** Una cara pintada: `pts` [arriba atrás, arriba adelante, abajo adelante, abajo atrás]. */
const face = (R, K, part, pts, box) => {
  const [u0, v0, u1, v1] = cell(K, part, box);
  R.decal?.(SHEET.src, pts, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
};

// LA RUEDA: su disco pintado por fuera, liso por dentro, el aro de hierro y la bocina
function wheel(R, K, s) {
  const W = C.wheel, y = s * W.yM, h = platform + W.rM, n = 40, t = W.thickM / 2;
  const at = (a, k, d) => [W.xM + cos(a) * W.rM * k, y + s * d, h + sin(a) * W.rM * k];
  const disc = (k, d) => Array.from({ length: n }, (_, i) => at(i / n * TURN, k, d));
  const outer = disc(0.955, t + 0.004), [u0, v0, u1, v1] = cell(K, "wheel"), k = 0.5 * W.artK;
  for (let i = 0; i < n; i++) {
    const a = i / n * TURN, b = (i + 1) / n * TURN;
    R.poly([at(a, 1, -t), at(b, 1, -t), at(b, 1, t), at(a, 1, t)], C.iron);
    R.poly([at(a, 1, t), at(b, 1, t), at(b, 0.95, t), at(a, 0.95, t)], C.iron);
  }
  R.poly(disc(1, -t), K.inner);
  R.decal?.(SHEET.src, outer, outer.map((_, i) => { const a = i / n * TURN; return [mix(u0, u1, 0.5 + cos(a) * k), mix(v0, v1, 0.5 - sin(a) * k)]; }));
  if (!R.decal) R.poly(outer, K.box);
  for (const [r0, r1, d0, d1, ink] of [[0.115, 0.085, 0, 0.1, K.trim], [0.07, 0.055, 0.1, 0.17, K.hub]]) {
    const ring = (r, d) => Array.from({ length: 14 }, (_, i) => [W.xM + cos(i / 14 * TURN) * r, y + s * (t + d), h + sin(i / 14 * TURN) * r]);
    const A = ring(r0, d0), B = ring(r1, d1);
    for (let i = 0; i < 14; i++) R.poly([A[i], A[(i + 1) % 14], B[(i + 1) % 14], B[i]], ink);
    R.poly(B, ink);
  }
}

/** Un punto del marco del buey que va adelante, en el de su carreta: a una plaza de distancia por la órbita. */
const ahead = (orbitM, x, y) => {
  const a = TURN / mounts.length, c = cos(a), s = sin(a);
  return [orbitM * s + x * c - y * s, orbitM * (1 - c) + x * s + y * c];
};
// EL TIMÓN sale del costado de adentro, para dejar libre la rampa, y va curvo al lado del buey hasta su yugo
function shaft(R, K, orbitM) {
  const Y = RIDES.ox.yoke, y0 = side - 0.13;
  const stops = [[half - 0.5, y0, C.beamM[0] + 0.13], [half, y0, C.beamM[0] + 0.13], [...ahead(orbitM, -1.0, 0.56), 0.72], [...ahead(orbitM, -0.1, 0.6), 1.12], [...ahead(orbitM, Y.xM, Y.halfM - 0.06), Y.hM]];
  const n = 24, at = (t) => {   // Catmull-Rom por esos puntos
    const q = Math.min(stops.length - 1.0001, t * (stops.length - 1)), i = q | 0, u = q - i, P = (j) => stops[Math.max(0, Math.min(stops.length - 1, j))];
    return [0, 1, 2].map((k) => { const [a, b, c, d] = [P(i - 1)[k], P(i)[k], P(i + 1)[k], P(i + 2)[k]]; return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3); });
  };
  const ring = Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, p = at(t), q = at(Math.min(1, t + 0.01)), o = at(Math.max(0, t - 0.01)), dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1;
    const w = 0.05, h = 0.1, z = platform + p[2], N = [-dy / l * w, dx / l * w];
    return [[p[0] - N[0], p[1] - N[1], z + h], [p[0] + N[0], p[1] + N[1], z + h], [p[0] + N[0], p[1] + N[1], z - h], [p[0] - N[0], p[1] - N[1], z - h]];
  });
  for (let i = 0; i < n; i++) {
    const A = ring[i], B = ring[i + 1];
    R.poly([A[0], B[0], B[1], A[1]], K.trim); R.poly([A[3], B[3], B[2], A[2]], K.inner);
    if (!R.decal) continue;
    const box = [i / n, 0, (i + 1) / n, 1];
    face(R, K, "band", [A[0], B[0], B[3], A[3]], box); face(R, K, "band", [A[1], B[1], B[2], A[2]], box);
  }
}

/** LA CARRETA: el cajón en alto sobre sus dos ruedas, con la baranda volada, sus parales, la banca y el timón. */
export function carreta(R, name, orbitM) {
  const K = C.paints[name], z = cartFloor, [b0, b1] = C.beamM.map((h) => platform + h), low = z + C.wallM[0], top = z + C.wallM[1], fl = C.flareM;
  R.box(0, 0, b1, z, C.lengthM, C.widthM, C.wood);
  // las tablas del piso
  for (let i = -3; i <= 3; i++) R.box(0, i * C.widthM / 7, z, z + 0.012, C.lengthM - 0.12, C.widthM / 7 - 0.025, C.plank);
  for (const s of [-1, 1]) {
    const y = s * side, P = (x, h, d = 0) => [x, y + s * d, h];
    R.box(0, y - s * 0.07, b0, b1, C.lengthM, 0.14, K.box);
    const beam = [P(-half, b1, 0.004), P(half, b1, 0.004), P(half, b0, 0.004), P(-half, b0, 0.004)];
    const lower = [P(-half, low), P(half, low), P(half, b1), P(-half, b1)], upper = [P(-half - 0.1, top, fl), P(half + 0.1, top, fl), P(half, low), P(-half, low)], k = C.artSplitK;
    face(R, K, "band", beam); face(R, K, "side", lower, [0, k, 1, 1]); face(R, K, "side", upper, [0, 0, 1, k]);
    const inn = (q) => q.map(([x, v, h]) => [x, v - s * 0.045, h]);
    R.poly(inn(lower), K.inner); R.poly(inn(upper), K.inner);
    R.box(0, y + s * (fl - 0.02), top - 0.02, top + 0.035, C.lengthM + 0.24, 0.1, K.trim);
    for (const x of C.stakesM) {
      R.obox([x, y + s * (fl * 0.5 + 0.035), (low + top) / 2 + 0.06], [0.04, 0, 0], [0, 0.022, 0], [0, s * fl * 0.62, (top - low) / 2 + 0.12], K.post);
      R.dot([x, y + s * (fl * 1.12 + 0.035), top + 0.2], 0.1, K.trim);
    }
    for (const x of [-half, half]) R.line([P(x, b1), P(x, low), P(x + Math.sign(x) * 0.1, top, fl)], 0.075, K.trim);
    wheel(R, K, s);
  }
  // la compuerta de atrás, volada como los costados; adelante, la tabla fija del lado del timón (la otra es la rampa)
  const back = [[-half - 0.12, side, top - 0.03], [-half - 0.12, -side, top - 0.03], [-half, -side, b1], [-half, side, b1]];
  face(R, K, "door", back); R.poly(back.map(([x, y, h]) => [x + 0.045, y, h]), K.inner);
  const cut = side - (C.widthM - C.ramp.wM), fixed = [[half + 0.1, cut, top - 0.03], [half + 0.1, side, top - 0.03], [half, side, b1], [half, cut, b1]];
  face(R, K, "door", fixed, [0.02, 0, 0.26, 1]); R.poly(fixed.map(([x, y, h]) => [x - 0.045, y, h]), K.inner);
  R.line([[half, cut, b1], [half + 0.1, cut, top]], 0.06, K.trim);
  // la banca y su respaldo, y el eje
  const B = C.benchM; R.box(B.xM, 0, z, z + B.hM, B.dM, C.widthM - 0.12, K.inner); R.box(B.xM, 0, z + B.hM, z + B.hM + 0.03, B.dM + 0.05, C.widthM - 0.1, K.cushion);
  R.box(B.xM - B.dM / 2 - 0.05, 0, z, z + B.hM + 0.48, 0.08, C.widthM - 0.12, K.box);
  const W = C.wheel; R.line([[W.xM, -W.yM, platform + W.rM], [W.xM, W.yM, platform + W.rM]], 0.1, C.iron);
  shaft(R, K, orbitM);
}

/** LA COMPUERTA QUE ES RAMPA: pintada por fuera; por dentro, tablas con sus travesaños para no resbalar. Va parada en su bisagra. */
export function rampa(R, name) {
  const K = C.paints[name], w = C.ramp.wM / 2, L = C.ramp.lenM, t = 0.03;
  R.box(0, 0, 0, L, t * 2, w * 2, C.plank);
  face(R, K, "door", [[t + 0.004, -w, L], [t + 0.004, w, L], [t + 0.004, w, 0], [t + 0.004, -w, 0]]);
  for (let i = 1; i < 7; i++) R.box(-t - 0.012, 0, L * i / 7 - 0.022, L * i / 7 + 0.022, 0.03, w * 2 - 0.1, C.wood);
  for (const s of [-1, 1]) R.line([[0, s * w, 0], [0, s * w, L]], 0.065, K.trim);
  R.line([[0, -w, L], [0, w, L]], 0.065, K.trim);
}

/** EL BUEY que jala la carreta de atrás: el cuerpo de la vaca del pesebre (`voxelAnimal.js`) con giba y papada, su yugo pintado
 *  tras los cuernos, la frontalera de borlas y la manta del diseño de su carreta. */
export function buey(R, coat) {
  const O = RIDES.ox, H = O.coats[coat], K = C.paints[O.blanket[coat]], { c, put } = mountCells(R, platform, saddle - platform);
  animalCells({ coats: [H.hide, H.shade, H.belly], hoof: dark, muzzle: H.muzzle, horn: O.horn, hump: true }, put, { eye: dark, nostril: dark });
  for (const s of [-1, 1]) { put(s * 3.3, 5, 15.7, 1, 1, 1.5, O.horn); put(s * 3.3, 5, 17.2, 0.8, 0.8, 0.6, gilt); }
  const at = (u, v, z) => [v * c, -u * c, platform + z * c], line = (pts, w, ink) => R.line(pts.map((q) => at(...q)), w, ink), ball = (u, v, z, r, ink) => R.ball(at(u, v, z), r, ink);
  // la manta: la misma franja de su carreta, con sus borlas
  put(0, -1.2, 7.6, 8.7, 6.6, 5.6, K.box); put(0, -1.2, 13, 5.4, 4.6, 0.45, K.trim);
  for (const s of [-1, 1]) {
    const q = (v, z) => at(s * 4.4, v, z);
    face(R, K, "side", [q(-4.2, 12.8), q(1.8, 12.8), q(1.8, 8), q(-4.2, 8)], [0.02, 0.36, 0.32, 0.99]);
    line([[s * 4.42, -4.5, 7.7], [s * 4.42, 2.1, 7.7]], 0.045, K.trim); line([[s * 4.42, -4.5, 13.1], [s * 4.42, 2.1, 13.1]], 0.045, K.trim);
    for (let i = 0; i <= 8; i++) put(s * 4.4, -4.3 + i * 0.78, 6.7, 0.3, 0.42, 1, i % 2 ? K.trim : K.post);
    line([[s * 4.6, 0.6, 12.8], [s * 4.8, 0.8, 7]], 0.045, H.muzzle); put(s * 4.9, 0.8, 6.4, 1, 1.7, 0.55, gilt);
  }
  // el yugo pintado, sobre la nuca, y la frontalera
  const Y = O.yoke, w = Y.halfM / c, v = Y.xM / c, z = Y.hM / c;
  put(0, v, z - 0.6, w * 2, 1.3, 1.2, K.box); put(0, v, z + 0.6, w * 1.5, 1, 0.5, K.trim);
  for (let i = -4; i <= 4; i++) for (const e of [-1, 1]) put(i * w / 4.8, v + e * 0.68, z - 0.25, 0.55, 0.12, 0.55, i % 2 ? K.trim : K.post);
  for (const s of [-1, 1]) { ball(s * (w + 0.3), v, z, 0.09, K.trim); line([[s * 2.6, v, z - 0.4], [s * 2.9, v + 0.5, 6.4], [0, v + 0.9, 4.6]], 0.05, H.muzzle); }
  put(0, 9.08, 12.6, 5, 0.2, 0.9, K.box);
  for (let i = -2; i <= 2; i++) { put(i, 9.16, 11.4, 0.45, 0.2, 1.3, i % 2 ? K.trim : K.box); put(i, 9.2, 10.9, 0.55, 0.3, 0.55, K.post); }
  ball(0, 7.6, 4.9, 0.09, gold);   // el cencerro
}
