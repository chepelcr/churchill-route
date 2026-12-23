// LAS CARRETAS TÍPICAS Y SUS BUEYES, las monturas del carrusel de la feria. En METROS, en el marco tangente a la órbita:
// +x es la marcha, -y da a la pasarela. Medidas y tintas en `materials.json → carousels.rides`; los diseños pintados
// —las ruedas, los costados, la compuerta, la franja del timón— son la lámina `public/sprites/carretas.webp`
// (`tools/gen_carretas.py`), que el aparejo 3D pega con `R.decal`. En el lienzo no se ven: a plomo los tapa el toldo.
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { mounts, platform, saddle, TURN } from "../../domain/carousel.js";
import { cartFloor } from "../../domain/carreta.js";

const RIDES = MATERIALS.carousels.rides, C = RIDES.cart, SHEET = C.sheet;
const { gold, gilt, dark, ivory } = MATERIALS.seasons.villa;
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

/** EL BUEY que jala la carreta de atrás: con su giba, su papada, el yugo pintado, la frontalera de borlas y su manta. */
export function buey(R, coat) {
  const O = RIDES.ox, H = O.coats[coat], z = saddle, p = (x, y, h) => [x, y, z + h];
  const line = (pts, w, ink) => R.line(pts.map((q) => p(...q)), w, ink), dot = (x, y, h, r, ink) => R.dot(p(x, y, h), r, ink), ball = (x, y, h, r, ink) => R.ball(p(x, y, h), r, ink);
  // tallado por anillos a lo largo del cuerpo: [x, alto del centro, medio ancho, medio alto]
  const n = 18, loft = (rows, ink, belly = ink) => {
    let last;
    for (const [x, h, ry, rz] of rows) {
      const ring = Array.from({ length: n }, (_, i) => p(x, ry * cos(i / n * TURN), h + rz * sin(i / n * TURN)));
      if (last) for (let i = 0; i < n; i++) R.poly([last[i], last[(i + 1) % n], ring[(i + 1) % n], ring[i]], i >= n * 0.58 && i < n * 0.92 ? belly : ink); else R.poly(ring, ink);
      last = ring;
    }
    R.poly(last, ink);
  };
  loft([[-1.08, -0.34, 0.13, 0.17], [-1.0, -0.33, 0.29, 0.31], [-0.8, -0.38, 0.375, 0.39], [-0.45, -0.43, 0.38, 0.43], [-0.1, -0.44, 0.385, 0.44], [0.25, -0.41, 0.385, 0.44], [0.5, -0.34, 0.36, 0.45], [0.74, -0.22, 0.29, 0.41], [0.96, -0.06, 0.225, 0.32], [1.14, 0.08, 0.18, 0.24]], H.hide, H.belly);
  loft([[0.36, -0.02, 0.1, 0.05], [0.46, 0.03, 0.17, 0.12], [0.58, 0.07, 0.18, 0.16], [0.7, 0.06, 0.15, 0.13], [0.82, 0.02, 0.09, 0.07]], H.shade);   // la giba
  // la papada y la cabeza, un poco baja, como quien jala
  R.poly([p(0.62, 0, -0.62), p(0.9, 0, -0.62), p(1.12, 0, -0.4), p(1.32, 0, -0.1), p(1.1, 0, 0), p(0.7, 0, -0.35)], H.shade);
  loft([[1.06, 0.2, 0.13, 0.13], [1.16, 0.2, 0.185, 0.19], [1.3, 0.13, 0.18, 0.195], [1.46, 0.0, 0.14, 0.16], [1.6, -0.12, 0.125, 0.13]], H.hide);
  loft([[1.58, -0.12, 0.128, 0.132], [1.68, -0.18, 0.14, 0.125], [1.76, -0.2, 0.11, 0.09]], H.muzzle);
  line([[-1.04, 0, -0.12], [-1.16, 0, -0.3], [-1.17, 0.02, -0.8]], 0.075, H.hide); ball(-1.17, 0.02, -0.9, 0.09, H.tail);
  for (const s of [-1, 1]) {
    // las cuatro patas, al paso
    for (const [x0, x1, x2] of s > 0 ? [[-0.78, -0.92, -0.86], [0.52, 0.66, 0.6]] : [[-0.78, -0.72, -0.62], [0.52, 0.46, 0.38]]) {
      const y = s * 0.22, foot = platform - z + 0.08;
      line([[x0, y, -0.5], [mix(x0, x1, 0.6), y, -0.78]], 0.29, H.hide); line([[mix(x0, x1, 0.55), y, -0.74], [x1, y, -1.02]], 0.2, H.hide);
      dot(x1, y, -1.02, 0.18, H.shade); line([[x1, y, -1.02], [x2, y, foot + 0.12]], 0.135, H.sock); line([[x2, y, foot + 0.14], [x2 + 0.02, y, foot + 0.02]], 0.18, dark);
    }
    // cuernos, orejas, ojos y hocico
    line([[1.14, s * 0.12, 0.33], [1.14, s * 0.3, 0.38], [1.17, s * 0.46, 0.5]], 0.1, O.horn); line([[1.17, s * 0.45, 0.49], [1.22, s * 0.52, 0.66], [1.26, s * 0.48, 0.82]], 0.065, O.horn); ball(1.26, s * 0.48, 0.84, 0.045, gilt);
    R.poly([p(1.12, s * 0.16, 0.2), p(1.1, s * 0.34, 0.24), p(1.07, s * 0.46, 0.12), p(1.12, s * 0.32, 0.08)], H.shade);
    ball(1.38, s * 0.145, 0.12, 0.036, dark); ball(1.4, s * 0.165, 0.135, 0.013, ivory); ball(1.75, s * 0.06, -0.17, 0.022, dark);
    // la manta: la misma franja de su carreta, con sus borlas
    const q = (x, h, d = 0) => p(x - 0.1, s * (0.402 + d), h), K = C.paints[O.blanket[coat]];
    R.poly([q(-0.36, -0.08), q(0.36, -0.08), q(0.36, -0.56), q(-0.36, -0.56)], K.box);
    face(R, K, "side", [q(-0.33, -0.12, 0.006), q(0.33, -0.12, 0.006), q(0.33, -0.52, 0.006), q(-0.33, -0.52, 0.006)], [0.02, 0.36, 0.32, 0.99]);
    R.line([q(-0.36, -0.08), q(0.36, -0.08), q(0.36, -0.56), q(-0.36, -0.56), q(-0.36, -0.08)], 0.04, K.trim);
    for (let i = 0; i <= 8; i++) R.line([q(-0.36 + 0.09 * i, -0.56, 0.01), q(-0.36 + 0.09 * i, -0.66, 0.015)], 0.036, i % 2 ? K.trim : K.post);
    line([[0.13, s * 0.41, -0.06], [0.13, s * 0.425, -0.58]], 0.045, H.muzzle); R.box(0.13, s * 0.43, z - 0.6, z - 0.54, 0.2, 0.1, gilt);
  }
  const K = C.paints[O.blanket[coat]];
  R.box(-0.1, 0, z - 0.12, z - 0.04, 0.76, 0.8, K.box); R.box(-0.1, 0, z - 0.05, z, 0.56, 0.5, K.trim); R.box(-0.42, 0, z - 0.05, z + 0.17, 0.09, 0.44, K.box);
  // el yugo pintado, sobre la nuca, y la frontalera
  const Y = O.yoke, yz = platform + Y.hM - z;
  const beam = [-1, -0.72, -0.4, 0, 0.4, 0.72, 1].map((k, i) => [Y.xM, k * Y.halfM, yz + [0.02, 0.1, 0.24, 0.3, 0.24, 0.1, 0.02][i]]);
  line(beam, 0.17, K.box); line(beam.map(([x, y, h]) => [x + 0.01, y, h + 0.07]), 0.075, K.trim);
  for (const [x, y, h] of beam) { ball(x + 0.085, y, h, 0.04, K.post); ball(x - 0.085, y, h, 0.04, K.post); }
  for (const s of [-1, 1]) { ball(Y.xM, s * (Y.halfM + 0.05), yz + 0.02, 0.1, K.trim); line([[Y.xM, s * 0.3, yz + 0.2], [Y.xM + 0.02, s * 0.27, -0.42], [Y.xM + 0.02, 0, -0.64]], 0.05, H.muzzle); }
  line([[1.24, -0.19, 0.3], [1.27, 0, 0.345], [1.24, 0.19, 0.3]], 0.07, K.box);
  for (let i = -2; i <= 2; i++) { line([[1.28, i * 0.075, 0.31], [1.36, i * 0.08, 0.2]], 0.045, i % 2 ? K.trim : K.box); ball(1.375, i * 0.08, 0.18, 0.03, K.post); }
  ball(Y.xM + 0.04, 0, -0.74, 0.085, gold);   // el cencerro
}
