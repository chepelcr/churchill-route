// LOS INSTRUMENTOS DE LA ORQUESTA DE LA TARIMA, cada uno en su propio marco y en CELDAS del avatar (una persona media mide 41,7): adelante, a la
// derecha de quien lo toca, arriba. Lo que se sopla tiene la boquilla en el origen y apunta hacia adelante. Cada uno es una pieza rígida
// (`rigPiece.js`): se arma una vez y después sólo se mueve. Quién lo toca y cómo, `domain/band.js`; dónde se para, `bandStage.js`.
//
// Sus tintas, `feriaAssets.json → dj.view3d.band.inks`.
import { ACCORDION, GUIRO, SOUSA } from "../../domain/band.js";

const TAU = Math.PI * 2, { cos, sin, hypot, max, min } = Math;
const isMesh = (R) => R.C[2] > 1e5;
const unit = (v) => { const l = hypot(...v) || 1; return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const along = (o, ax, t) => [o[0] + ax[0] * t, o[1] + ax[1] * t, o[2] + ax[2] * t];
function basis(ax) { const a = unit(Math.abs(ax[2]) > 0.9 ? cross(ax, [1, 0, 0]) : cross(ax, [0, 0, 1])); return [a, cross(ax, a)]; }

/**
 * UN CUERPO TORNEADO: `rows` [[cuánto por el eje, radio, tinta?]] desde `o` hacia `ax`. En 3D es una piel redonda, con la normal de su curva; en el
 * lienzo, sus discos apilados, que desde arriba se ven igual. Con `open` se le ve también por dentro (una campana).
 */
export function lathe(R, o, ax, rows, ink, { n = 16, open = false, cap = null } = {}) {
  ax = unit(ax); const [e1, e2] = basis(ax);
  if (!isMesh(R)) { for (const [t, r, own] of rows) R.poly(R.circle(along(o, ax, t), e1, e2, r, 12), own || ink); return; }
  const dir = Array.from({ length: n }, (_, i) => { const a = i / n * TAU, c = cos(a), s = sin(a); return [0, 1, 2].map((k) => e1[k] * c + e2[k] * s); });
  // la normal de cada fila: la perpendicular a la curva entre sus vecinas
  const lean = rows.map((_, i) => { const a = rows[max(0, i - 1)], b = rows[min(rows.length - 1, i + 1)]; return unit([b[0] - a[0], -(b[1] - a[1])]); });
  const at = (i, j) => { const [t, r] = rows[i], d = dir[j % n], p = along(o, ax, t); return [p[0] + d[0] * r, p[1] + d[1] * r, p[2] + d[2] * r]; };
  const nor = (i, j, k = 1) => { const d = dir[j % n], [u, v] = lean[i]; return [0, 1, 2].map((q) => (d[q] * u + ax[q] * v) * k); };
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < n; j++) {
    const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j + 1), d = at(i + 1, j), tone = rows[i][2] || ink, N = [nor(i, j), nor(i, j + 1), nor(i + 1, j + 1), nor(i + 1, j)];
    R.skin([a, b, c], tone, [N[0], N[1], N[2]]); R.skin([a, c, d], tone, [N[0], N[2], N[3]]);
  }
  if (open) return;
  for (const [i, k] of [[0, -1], [rows.length - 1, 1]]) if (rows[i][1] > 0.05) { const disc = Array.from({ length: n }, (_, j) => at(i, j)), c = along(o, ax, rows[i][0]), N = ax.map((v) => v * k); for (let j = 0; j < n; j++) R.skin([c, disc[j], disc[(j + 1) % n]], cap || rows[i][2] || ink, [N, N, N]); }
}
/** Una varilla por esos puntos, de radio `r`. */
const tube = (R, pts, r, ink) => R.line(pts, r * 2, ink);
// las esquinas de un camino, redondeadas: cada una se cambia por una curva que toma hasta la mitad de sus dos tramos
function rounded(pts, n = 4) {
  const out = [pts[0]], to = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  for (let i = 1; i + 1 < pts.length; i++) { const p = pts[i], a = to(p, pts[i - 1], 0.5), b = to(p, pts[i + 1], 0.5); for (let j = 0; j <= n; j++) { const t = j / n; if (j || i === 1) out.push(a.map((v, k) => (1 - t) ** 2 * v + 2 * t * (1 - t) * p[k] + t * t * b[k])); } }
  return [...out, pts.at(-1)];
}
/** UN TUBO DOBLADO: una sola piel redonda que sigue el camino, de radio `r` (hasta `r1`, si va abriéndose). `soft`: le redondea las esquinas. */
function pipe(R, pts, r, ink, { r1 = r, n = 9, soft = true } = {}) {
  if (!isMesh(R)) { R.line(pts, r + r1, ink); return; }
  const P = soft && pts.length > 2 ? rounded(pts) : pts, m = P.length, dir = P.map((_, i) => unit(P[min(m - 1, i + 1)].map((v, k) => v - P[max(0, i - 1)][k])));
  let e = basis(dir[0])[0];
  const ring = P.map((p, i) => {
    // el mismo costado, llevado a lo largo del camino: la piel no se tuerce
    const d = dir[i], k = e[0] * d[0] + e[1] * d[1] + e[2] * d[2]; e = unit(e.map((v, j) => v - d[j] * k)); const f = cross(d, e), q = r + (r1 - r) * i / (m - 1);
    return Array.from({ length: n }, (_, j) => { const a = j / n * TAU, N = e.map((v, h) => v * cos(a) + f[h] * sin(a)); return [p.map((v, h) => v + N[h] * q), N]; });
  });
  for (let i = 0; i + 1 < m; i++) for (let j = 0; j < n; j++) { const [a, A] = ring[i][j], [b, B] = ring[i][(j + 1) % n], [c, C] = ring[i + 1][(j + 1) % n], [d, D] = ring[i + 1][j]; R.skin([a, b, c], ink, [A, B, C]); R.skin([a, c, d], ink, [A, C, D]); }
  for (const [i, k] of [[0, -1], [m - 1, 1]]) { const N = dir[i].map((v) => v * k); for (let j = 0; j < n; j++) R.skin([P[i], ring[i][j][0], ring[i][(j + 1) % n][0]], ink, [N, N, N]); }
}
/** Una vuelta: de `a` a `b` por el lado `out`, en media circunferencia. */
const bow = (a, b, out, n = 6) => { const c = a.map((v, i) => (v + b[i]) / 2), d = a.map((v, i) => v - c[i]), l = hypot(...d), o = unit(out); return Array.from({ length: n + 1 }, (_, i) => { const q = i / n * Math.PI; return [0, 1, 2].map((k) => c[k] + d[k] * cos(q) + o[k] * l * sin(q)); }); };
/** LA CAMPANA: del grueso del tubo `r0` a la boca `r1` en `long`, con su borde. */
function bell(R, o, ax, long, r0, r1, I, n = 20) {
  const k = [0, 0.3, 0.52, 0.7, 0.83, 0.92, 0.97, 1], f = (x) => r0 + (r1 - r0) * (0.1 * x + 0.9 * x ** 4.2);
  lathe(R, o, ax, k.map((x) => [x * long, f(x)]), I.brass, { n, open: true });
  if (isMesh(R)) { const end = along(o, unit(ax), long), [e1, e2] = basis(unit(ax)), rim = R.circle(end, e1, e2, r1, n); R.line([...rim, rim[0]], 0.34, I.brassLite); bore(R, along(o, unit(ax), long * 0.55), ax, f(0.57), I); }
}
/** EL FONDO DE UNA CAMPANA: un disco que mira al piso, para que la luz no le dé. De frente al sol brillaba más que el bronce. */
const bore = (R, o, ax, r, I) => { const [e1, e2] = basis(unit(ax)), rim = R.circle(o, e1, e2, r, 14), N = [0, 0, -1]; rim.forEach((p, i) => R.skin([o, p, rim[(i + 1) % rim.length]], I.bore, [N, N, N])); };
const mouthpiece = (R, I, long = 1.5) => lathe(R, [-0.1, 0, 0], [1, 0, 0], [[0, 0.52], [0.35, 0.5], [0.6, 0.28], [long, 0.2]], I.silver, { n: 10 });
const valve = (R, I, x, y, z0, z1, r = 0.46) => { lathe(R, [x, y, z0], [0, 0, 1], [[0, r * 0.8], [0.25, r], [z1 - z0 - 0.3, r], [z1 - z0, r * 0.75]], I.brass, { n: 10 }); tube(R, [[x, y, z1], [x, y, z1 + 0.4]], 0.09, I.silver); lathe(R, [x, y, z1 + 0.35], [0, 0, 1], [[0, 0.26], [0.18, 0.26]], I.pearl, { n: 8 }); };

export function trumpet(R, I) {
  mouthpiece(R, I);
  // de la boquilla a la bomba de adelante y de vuelta a los pistones; de ahí atrás y otra vez adelante por su izquierda, hasta la campana
  pipe(R, [[1.1, 0.3, 0], ...bow([8, 0.3, 0], [8, 0.3, -2], [1, 0, 0]), [5.4, 0.3, -2]], 0.23, I.brass, { soft: false, n: 8 });
  pipe(R, [[3.8, -0.5, -2], ...bow([2, -0.5, -2], [2, -0.5, 0.05], [-1, 0, 0]), [6, -0.5, 0.05]], 0.25, I.brass, { soft: false, n: 8 });
  bell(R, [5.8, -0.5, 0.05], [1, 0, 0], 6, 0.27, 2.1, I);
  // (uno por dedo: a la medida de la mano)
  for (const x of [3.75, 4.35, 4.95]) valve(R, I, x, -0.1, -3, 0, 0.29);
  tube(R, [[7.2, 0.3, 0], [7.2, 0.3, -2]], 0.15, I.silver);
}

/** EL TROMBÓN: la campana pasa sobre el hombro izquierdo; la vara es otra pieza, que es la que corre. */
export function trombone(R, I) {
  mouthpiece(R, I, 1.8);
  tube(R, [[1.4, 0, 0], [14.6, 0, 0]], 0.17, I.silver); tube(R, [[2.2, 0, -2.5], [14.6, 0, -2.5]], 0.17, I.silver);
  tube(R, [[2.4, 0, 0.2], [2.4, 0, -2.7]], 0.2, I.brass); tube(R, [[2.4, 0, -2.2], [2.8, -4.4, -2.6]], 0.16, I.silver);
  // por debajo de la cara, sobre el hombro, la vuelta atrás y de regreso a la campana
  pipe(R, [[2.4, 0, -2.5], [0.6, -0.6, -3], [-1.6, -3.8, -3.9], [-5.4, -4.8, -4.1], [-10.4, -5, -4.1], [-13, -5.6, -3.9], [-13, -8.8, -3.5], [-10.4, -9.4, -3.3], [-3.4, -8.4, -3], [3.4, -5.7, -2.6]], 0.36, I.brass);
  bell(R, [3, -5.7, -2.6], [1, -0.02, 0.02], 9.6, 0.42, 3.1, I, 22);
}
export function tromboneSlide(R, I) {
  pipe(R, [[4.5, 0, 0], ...bow([15.8, 0, 0], [15.8, 0, -2.5], [1, 0, 0]), [4.5, 0, -2.5]], 0.28, I.brass, { soft: false, n: 8 });
  tube(R, [[4.9, 0, 0.3], [4.9, 0, -2.8]], 0.2, I.silver);
}

const KEYS = (R, I, a, b, side, n, r = 0.34) => { for (let i = 0; i < n; i++) { const k = (i + 0.5) / n, p = a.map((v, j) => v + (b[j] - v) * k); lathe(R, [p[0] + 0.4, p[1] + side, p[2]], [0.3, side, 0], [[0, r], [0.25, r * 0.9]], i % 3 ? I.pearl : I.brassLite, { n: 8 }); } };
/** LOS SAXOFONES: el alto y el tenor son el mismo dibujo, más grande y con el cuello más doblado. Su tubo es el que miden las manos (`domain/band.js → SAX`). */
function sax(R, I, k, bend) {
  const P = (x, y, z) => [x * k, y, z * k];
  lathe(R, [-0.3, 0, 0], [1, 0, 0.12], [[0, 0.3], [0.5, 0.5], [1.7, 0.42]], I.ebony, { n: 10 });
  pipe(R, [[1.3, 0, 0.12], P(2, 0, 0.6 + bend), P(2.9, 0, 0.5 + bend), P(3.05, 0, -1.6)], 0.32, I.brass, { r1: 0.48 });
  const a = P(3, 0, -1.2), b = P(4.5, 0, -12), d = b.map((v, i) => v - a[i]), l = hypot(...d);
  lathe(R, a, d, [[0, 0.46], [l * 0.5, 0.72], [l, 1.05]], I.brass, { n: 14 });
  // la vuelta de abajo, que se va ensanchando, y la campana que sube
  pipe(R, bow(b, P(7.9, 0, -11.6), [0.1, 0, -1], 8), 1.05, I.brass, { r1: 1.35, soft: false, n: 14 });
  const up = [0.28, 0, 1]; lathe(R, P(7.9, 0, -11.7), up, [[0, 1.35], [2 * k, 1.5], [3.6 * k, 1.85], [4.5 * k, 2.25], [5 * k, 2.75]], I.brass, { n: 18, open: true });
  if (isMesh(R)) bore(R, along(P(7.9, 0, -11.7), unit(up), 3.1 * k), up, 1.65, I);
  // las llaves, al frente del tubo: ahí caen las yemas de las dos manos
  const face = (q, r) => { const o = unit([-d[2], 0, d[0]]); return [0, 1, 2].map((i) => a[i] + d[i] * q + o[i] * r); };
  for (let i = 0; i < 8; i++) { const q = 0.18 + i * 0.085 + (i > 3 ? 0.06 : 0), r = 0.5 + 0.55 * q; lathe(R, face(q, r), unit([-d[2], 0, d[0]]), [[0, 0.36], [0.2, 0.33]], i % 3 ? I.pearl : I.brassLite, { n: 8 }); }
  for (const e of [-1, 1]) for (let i = 0; i < 4; i++) { const p = along(a, unit(d), l * (0.22 + 0.2 * i)), r = 0.5 + 0.1 * i; lathe(R, [p[0], e * r, p[2]], [0, e, 0], [[0, 0.4], [0.24, 0.36]], I.brassLite, { n: 8 }); }
  tube(R, [[a[0] + 0.5, 0.75, a[2] - 2.4 * k], [b[0] + 0.3, 1.2, b[2] + 1]], 0.11, I.silver);
}
export const alto = (R, I) => sax(R, I, 1, 0);
export const tenor = (R, I) => sax(R, I, 1.16, 0.4);

/** EL CLARINETE: madera negra con sus llaves plateadas, la boquilla en el origen y la campana al otro extremo. */
export function clarinet(R, I) {
  lathe(R, [-0.3, 0, 0], [1, 0, 0], [[0, 0.16], [0.5, 0.34], [1.7, 0.42], [1.75, 0.5], [2.1, 0.5], [2.15, 0.44], [3.4, 0.5]], I.ebony, { n: 12 });
  lathe(R, [3.1, 0, 0], [1, 0, 0], [[0, 0.5], [0.5, 0.52], [5, 0.52], [9.4, 0.56], [10.6, 0.66], [11.9, 0.95], [12.7, 1.4], [13, 1.55]], I.ebony, { n: 14, open: true });
  for (const [x, r] of [[3.1, 0.6], [7.7, 0.62], [13.3, 0.74], [15.9, 1.58]]) lathe(R, [x, 0, 0], [1, 0, 0], [[0, r], [0.28, r]], I.silver, { n: 14 });
  if (!isMesh(R)) return;
  for (const [x, a, r] of [[4.3, 0, 0.3], [5.3, 0, 0.3], [6.3, 0, 0.3], [9, 0, 0.32], [10, 0, 0.32], [11, 0, 0.34], [6.8, 0.9, 0.26], [8.5, -0.9, 0.26], [12.3, 0.8, 0.36]]) lathe(R, [x, sin(a) * 0.5, cos(a) * 0.5], [0, sin(a), cos(a)], [[0, r], [0.16, r]], I.silver, { n: 8 });
  tube(R, [[4, 0.62, 0.2], [12.4, 0.66, 0.2]], 0.07, I.silver); tube(R, [[5, -0.62, 0.15], [11.6, -0.64, 0.15]], 0.07, I.silver);
}

/** EL SUSAFÓN: el tubo le da la vuelta al cuerpo, del hombro izquierdo a la cadera derecha, y sube por detrás hasta la campana, que mira al público. */
export function sousaphone(R, I) {
  const loop = (r, off, from = 0, to = TAU, n = 26) => Array.from({ length: n + 1 }, (_, i) => {
    const a = from + (to - from) * i / n, x = cos(a) * (r + 1.2), y = sin(a) * r;      // acostado: alto en el hombro izquierdo y bajo en la cadera derecha
    return [x + 0.4, y * 0.95, 18.6 - y * 0.62 + off + 1.4 * cos(a)];
  });
  pipe(R, loop(10.4, 0), 1.15, I.brass, { soft: false, n: 11 }); pipe(R, loop(10, 2.6, 0.35, TAU - 0.9), 0.85, I.brass, { soft: false });
  // la caña a la boca
  lathe(R, [5.2, 0, 29], [1, -0.1, -0.1], [[0, 0.62], [0.4, 0.6], [0.8, 0.32], [1.6, 0.26]], I.silver, { n: 10 });
  pipe(R, [[6.6, -0.1, 28.8], [8.8, -1, 28.4], [10.4, -3.6, 26.8], [10.7, -5.2, 24.4], [10.2, -5.2, 21]], 0.4, I.brass);
  for (const [x, y] of SOUSA.valves) { const z = SOUSA.topZ; lathe(R, [x, y, z - 5.2], [0, 0, 1], [[0, 0.34], [4.5, 0.34], [4.7, 0.24]], I.brass, { n: 10 }); tube(R, [[x, y, z - 0.6], [x, y, z]], 0.1, I.silver); lathe(R, [x, y, z - 0.05], [0, 0, 1], [[0, 0.33], [0.2, 0.33]], I.pearl, { n: 8 }); }
  for (const z of [-4.6, -1.6]) tube(R, [[8.4, 1.5, SOUSA.topZ + z], [8.4, 3.8, SOUSA.topZ + z]], 0.2, I.brass);
  // por detrás del hombro hasta arriba, cada vez más grueso
  const neck = [[-9.6, -4.4, 22], [-11.8, -7.4, 28], [-12.4, -8.6, 35], [-11.2, -7.6, 41.5], [-8.4, -5.8, 46.4], [-4.6, -4.2, 49.2]];
  pipe(R, neck, 1.2, I.brass, { r1: 2.4, n: 12 });
  bell(R, [-5.4, -4.5, 48.8], [0.93, 0.1, 0.34], 12, 2.3, 9.4, I, 28);
}

// ---- cuerdas y fuelle -----------------------------------------------------------------------------------------------------------------
const HALF = [[-8.4, 0], [-8.2, 2.2], [-7, 4], [-5, 4.9], [-3, 4.7], [-1, 3.8], [0.6, 3.3], [2.2, 3.5], [4, 3.9], [5.6, 3.3], [6.5, 1.8], [6.7, 0]];
/** La caja de la guitarra: su contorno y la mitad de su fondo. */
export const GUITAR_BODY = { ring: [...HALF, ...HALF.slice(1, -1).reverse().map(([x, y]) => [x, -y])], half: 1.2 };
/** LA GUITARRA: el mástil va por +x, la tapa mira hacia +z y lo de abajo queda hacia +y. */
export function guitar(R, I) {
  const { ring, half } = GUITAR_BODY, at = (z) => ring.map(([x, y]) => [x, y, z]), A = at(-half), B = at(half), n = ring.length;
  if (isMesh(R)) for (let i = 0; i < n; i++) { const j = (i + 1) % n; R.poly([A[i], A[j], B[j], B[i]], I.woodDark); }
  R.poly(A.slice().reverse(), I.woodDark); R.poly(B, I.wood); R.line([...B, B[0]], 0.28, I.ivory);
  R.poly(R.circle([1.6, 0, 1.24], [1, 0, 0], [0, 1, 0], 1.75, 16), I.ivory); R.poly(R.circle([1.6, 0, 1.28], [1, 0, 0], [0, 1, 0], 1.45, 16), I.ebony);
  R.obox([-4.6, 0, 1.4], [0.35, 0, 0], [0, 2, 0], [0, 0, 0.22], I.ebony);
  R.obox([12.6, 0, 0.9], [6.6, 0, 0], [0, 0.72, 0], [0, 0, 0.42], { top: I.ebony, side: I.woodDark });
  R.obox([21, 0, 0.7], [1.9, 0, 0], [0, 1.05, 0], [0, 0, 0.36], I.woodDark);
  if (isMesh(R)) {
    for (let k = 1; k < 9; k++) R.obox([6.6 + 12.4 * (1 - 2 ** (-k / 5)), 0, 1.34], [0.06, 0, 0], [0, 0.72, 0], [0, 0, 0.05], I.silver);
    for (const y of [-0.5, -0.17, 0.17, 0.5]) tube(R, [[-4.6, y, 1.64], [19.6, y * 0.9, 1.5]], 0.035, I.silver);
    for (const y of [-1, 1]) for (const x of [19.9, 21, 22.1]) tube(R, [[x, y, 0.7], [x, y * 1.7, 0.7]], 0.14, I.silver);
  }
}

/** EL ACORDEÓN, en tres piezas: el lado de las teclas, el de los bajos y el fuelle, que se estira entre los dos (`bellows` mide uno de ancho). Sus medidas, `domain/band.js → ACCORDION`. */
export function accordionKeys(R, I) {
  const { deepC: d, keyX: x, keyY: [y0, y1] } = ACCORDION, y = (y0 + y1) / 2, w = (y1 - y0) / 2;
  R.obox([0, 1.15, 0], [d, 0, 0], [0, 1.15, 0], [0, 0, 5.8], I.red); R.obox([0, 0.12, 0], [d + 0.2, 0, 0], [0, 0.16, 0], [0, 0, 6], I.brassLite);
  R.obox([x - 0.75, y, 0], [0.55, 0, 0], [0, w, 0], [0, 0, 5.6], I.ebony);
  for (let i = 0; i < 12; i++) { const z = -5.2 + i * 0.94; R.obox([x - 0.1, y, z], [0.18, 0, 0], [0, w + 0.05, 0], [0, 0, 0.41], I.ivory); if (i % 7 !== 2 && i % 7 !== 6 && i < 11) R.obox([x + 0.14, y - w * 0.42, z + 0.47], [0.14, 0, 0], [0, w * 0.58, 0], [0, 0, 0.24], I.ebony); }
  for (const z of [-3, 0, 3]) R.obox([d + 0.04, 1.2, z], [0.06, 0, 0], [0, 0.72, 0], [0, 0, 0.9], I.brassLite);
}
export function accordionBass(R, I) {
  const d = ACCORDION.deepC;
  R.obox([0, -1.3, 0], [d, 0, 0], [0, 1.3, 0], [0, 0, 5.8], I.red); R.obox([0, -0.12, 0], [d + 0.2, 0, 0], [0, 0.16, 0], [0, 0, 6], I.brassLite);
  for (let i = 0; i < 9; i++) for (const x of [-0.1, 0.55, 1.2]) R.obox([x, -2.66, -4.6 + i * 1.1], [0.2, 0, 0], [0, 0.1, 0], [0, 0, 0.2], I.ivory);
  // la correa: por encima del dorso de la mano, que queda metida entre ella y los botones
  if (isMesh(R)) { const P = Array.from({ length: 9 }, (_, i) => { const q = i / 8; return [-1 + 0.25 * sin(q * Math.PI), -2.6 - 1.75 * sin(q * Math.PI) ** 0.6, -4.9 + 10.4 * q]; }); for (let i = 0; i < 8; i++) { const [a, b] = [P[i], P[i + 1]], w = 0.5; R.poly([[a[0] - w, a[1], a[2]], [a[0] + w, a[1], a[2]], [b[0] + w, b[1], b[2]], [b[0] - w, b[1], b[2]]], I.strap); } }
}
export function bellows(R, I) {
  const n = isMesh(R) ? 7 : 3, d = ACCORDION.deepC - 0.05, ring = (y, k) => [[-d * k, y, -5.6 * k], [d * k, y, -5.6 * k], [d * k, y, 5.6 * k], [-d * k, y, 5.6 * k]];
  for (let i = 0; i < n * 2; i++) { const a = ring(-0.5 + i / n / 2, i % 2 ? 1 : 0.9), b = ring(-0.5 + (i + 1) / n / 2, i % 2 ? 0.9 : 1); for (let j = 0; j < 4; j++) { const q = (j + 1) % 4; R.poly([a[j], a[q], b[q], b[j]], i % 2 ? I.bellows : I.bellowsDark); } }
}

// ---- la percusión -----------------------------------------------------------------------------------------------------------------------
/** Los bordes de la marimba: por lado (las graves y las agudas) de qué x a qué x van sus tablas. El mueble es un trapecio, que las agudas son más cortas. */
function marimbaEdges(M, K) {
  const row = (black, pick) => { const r = K.keys.filter((k) => k.black === black); return [pick(r[0]), pick(r.at(-1))]; };
  return { near: row(false, (k) => M.frontC + k.x - k.long / 2), far: row(true, (k) => M.frontC + k.x + k.long / 2) };
}
/** LA MARIMBA, quieta: sus patas, el marco, los cajones de resonancia y las tablas (`K`, `domain/band.js → keyboard`). El origen, en el piso, en el medio. */
export function marimba(R, I, M, K) {
  const { frontC: f, topC: top, barC } = M, h = K.half + 1.6, E = marimbaEdges(M, K), n = E.near.map((x) => x - 0.9), q = E.far.map((x) => x + 0.9);
  // un larguero que va de un lado al otro, sesgado como el mueble
  const rail = (x, z, w, d, ink) => R.obox([(x[0] + x[1]) / 2, 0, z], [w, 0, 0], [(x[1] - x[0]) / 2, h, 0], [0, 0, d], ink);
  for (const [i, y] of [[0, -h + 1], [1, h - 1]]) { for (const x of [n[i] + 0.9, q[i] - 0.9]) R.obox([x, y, (top - 2) / 2], [0.55, 0, 0], [0, 0.55, 0], [0, 0, (top - 2) / 2], I.woodDark); R.obox([(n[i] + q[i]) / 2, y, 3], [(q[i] - n[i]) / 2 - 0.9, 0, 0], [0, 0.4, 0], [0, 0, 0.45], I.woodDark); }
  rail(E.near.map((x, i) => (x + E.far[i]) / 2), 3, 0.4, 0.5, I.woodDark);
  for (const x of [n, q]) rail(x, top - 2, 0.45, 1.1, { top: I.wood, side: I.woodDark });
  for (const [i, y] of [[0, -h], [1, h]]) R.obox([(n[i] + q[i]) / 2, y, top - 2], [(q[i] - n[i]) / 2, 0, 0], [0, 0.45, 0], [0, 0, 1.1], { top: I.wood, side: I.woodDark });
  // el frente, de madera calada con su faja
  const face = q.map((x) => x + 0.5); rail(face, top - 4.6, 0.2, 2.2, I.wood);
  if (isMesh(R)) for (let i = 0; i < 9; i++) { const y = (i - 4) * h * 0.215, z = top - 4.6, x = (v) => face[0] + (face[1] - face[0]) * (v + h) / (2 * h) + 0.25; R.poly([[x(y), y, z - 1.5], [x(y + 1.5), y + 1.5, z], [x(y), y, z + 1.5], [x(y - 1.5), y - 1.5, z]], i % 2 ? I.red : I.ivory); }
  for (const k of K.keys) {
    const x = f + k.x, z = top + (k.black ? M.stepUpC : 0);
    if (isMesh(R) || k.black === false) { const deep = 3.5 + 7.5 * (k.long - 4) / 4; R.obox([x, k.y, z - 1.6 - deep / 2], [1.1, 0, 0], [0, barC * 0.72, 0], [0, 0, deep / 2], I.woodDark); }
    R.obox([x, k.y, z - 0.35], [k.long / 2, 0, 0], [0, barC, 0], [0, 0, 0.35], { top: k.black ? I.barDark : I.bar, side: I.woodDark });
    if (isMesh(R)) for (const e of [-1, 1]) R.dot([x + e * k.long * 0.34, k.y, z + 0.02], 0.14, I.ivory);
  }
}
/** UNA BAQUETA o un bolillo: del puño hacia adelante, con su bola. */
export function mallet(R, I, long, ball, head, r = 0.17) {
  tube(R, [[0, 0, 0], [long, 0, 0]], r, I.stick);
  if (ball > 0.2) lathe(R, [long - ball, 0, 0], [1, 0, 0], [[0, 0.1], [ball * 0.25, ball * 0.72], [ball * 0.8, ball], [ball * 1.4, ball * 0.8], [ball * 1.8, 0.1]], head, { n: 10 });
  else R.dot([long, 0, 0], 0.3, I.stick);
}
/** UNA CONGA, parada: la duela, los aros y el cuero. */
export function conga(R, I, ink, top, r) {
  lathe(R, [0, 0, 1], [0, 0, 1], [[0, r * 0.66], [3, r * 0.74], [top * 0.55, r * 1.12], [top * 0.78, r * 1.08], [top - 1.2, r]], ink, { n: 20 });
  for (const [z, k] of [[top * 0.5, 1.13], [3.4, 0.79]]) lathe(R, [0, 0, z], [0, 0, 1], [[0, r * k], [0.5, r * k]], I.silver, { n: 20 });
  lathe(R, [0, 0, top - 0.9], [0, 0, 1], [[0, r * 1.06], [0.9, r * 1.06], [0.95, r * 0.96]], I.silver, { n: 20, cap: I.skin });
  if (isMesh(R)) for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU, c = cos(a), s = sin(a); tube(R, [[c * r * 1.08, s * r * 1.08, top - 0.3], [c * r * 1.2, s * r * 1.2, top - 3.4]], 0.16, I.silver); }
}
/** UN TAMBOR de la batería: el parche en el origen, mirando hacia arriba, y el casco hacia abajo. */
export function drum(R, I, r, deep, ink) {
  lathe(R, [0, 0, -deep], [0, 0, 1], [[0, r * 0.97], [deep - 0.1, r * 0.97]], ink, { n: 22, cap: I.skin });
  for (const z of [-deep - 0.05, -0.75]) lathe(R, [0, 0, z], [0, 0, 1], [[0, r * 1.04], [0.75, r * 1.04], [0.8, r * 0.95]], I.silver, { n: 22, cap: I.skin });
  if (isMesh(R)) for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU, c = cos(a) * r * 1.06, s = sin(a) * r * 1.06; tube(R, [[c, s, -0.5], [c, s, -deep + 0.4]], 0.13, I.silver); }
}
const poly2 = (R, x, pts, ink) => R.poly(pts.map(([y, z]) => [x, y, z]), ink);
/** LO QUIETO DE LA BATERÍA: el bombo con su churchill pintado, el banquito y los atriles. Los demás tambores (`drum`) van cada uno en su marco, y los platillos, que se mecen. */
export function drumKit(R, I, K) {
  const { at: [kx, ky, kz], r, halfC: h, pedalC } = K.kick, leg = (a, b, w = 0.26) => tube(R, [a, b], w, I.silver);
  // el bombo, con los aros y las patas
  lathe(R, [kx - h, ky, kz], [1, 0, 0], [[0, r], [h * 2, r]], I.red, { n: 30, cap: I.skin });
  for (const x of [kx - h - 0.1, kx + h - 0.8]) lathe(R, [x, ky, kz], [1, 0, 0], [[0, r * 1.05], [0.9, r * 1.05], [0.95, r * 0.96]], I.ivory, { n: 30, cap: I.skin });
  for (const e of [-1, 1]) leg([kx + 1.6, ky + e * r * 0.8, kz - r * 0.5], [kx + 3.6, ky + e * (r + 1.4), 0], 0.24);
  if (isMesh(R)) {
    for (let i = 0; i < 10; i++) { const a = (i + 0.5) / 10 * TAU, y = ky + cos(a) * r * 1.03, z = kz + sin(a) * r * 1.03; tube(R, [[kx - h + 0.6, y, z], [kx + h - 0.6, y, z]], 0.15, I.silver); }
    // en el parche de adelante, el churchill: el vaso, el sirope, la leche, la bola de helado y su pajilla
    const x = kx + h + 0.2, q = (pts) => pts.map(([a, b]) => [ky + a, kz + b]), fan = (cy, cz, R0, from, to, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const a = from + (to - from) * i / n; return [cy + cos(a) * R0, cz + sin(a) * R0]; });
    poly2(R, x, q([[-0.35, 1.5], [0.35, 1.5], [-1.5, 5.6], [-2.1, 5.4]]), I.teal);
    poly2(R, x + 0.03, q(fan(0.3, 1.9, 2, 0, Math.PI)), I.pink); poly2(R, x + 0.03, q([[-1.75, -4.3], [1.75, -4.3], [2.2, -0.4], [-2.2, -0.4]]), I.felt);
    poly2(R, x + 0.03, q([[-2.2, -0.4], [2.2, -0.4], [2.45, 1.9], [-2.45, 1.9]]), I.ivoryLite); poly2(R, x + 0.06, q(fan(0.3, 3.9, 0.62, 0, TAU)), I.red);
  }
  // los atriles de la caja y del de piso, la barra de los toms y los palos de los platillos
  const A = (who) => K.pieces[who].at, [sx, sy, sz] = A("snare"), [hx, hy, hz] = A("hat"), [fx, fy, fz] = A("floor");
  for (let i = 0; i < 3; i++) { const a = (i / 3 + 0.08) * TAU, c = cos(a), s = sin(a); leg([sx + c * 2.6, sy + s * 2.6, sz - 3.6], [sx, sy, sz - 7.5]); leg([sx, sy, sz - 7.5], [sx + c * 3.6, sy + s * 3.6, 0]); leg([fx + c * 5, fy + s * 5, fz - 5], [fx + c * 5.2, fy + s * 5.2, 0]); }
  leg([kx - 1.6, ky, kz + r], [kx - 1.6, ky, 19.4], 0.36); for (const who of ["tom1", "tom2"]) { const [x, y, z] = A(who); leg([kx - 1.6, ky, 18.6], [x + 1.4, y * 0.55 + ky * 0.45, z - 2.4], 0.3); }
  for (const who of ["crash", "ride"]) { const [x, y, z] = A(who), e = y < 0 ? -1 : 1, fy0 = y + e * 1.2; leg([x + 2.6, fy0, 4], [x + 2, y + e * 0.4, z - 5]); leg([x + 2, y + e * 0.4, z - 5], [x, y, z + 1], 0.2); for (let i = 0; i < 3; i++) { const a = (i / 3 + 0.2) * TAU; leg([x + 2.6, fy0, 5.5], [x + 2.6 + cos(a) * 3.6, fy0 + sin(a) * 3.6, 0], 0.22); } }
  // el contratiempo: el atril, su pedal y el platillo de abajo
  leg([hx, hy, 0.6], [hx, hy, hz + 2], 0.2); for (let i = 0; i < 3; i++) { const a = (i / 3 + 0.17) * TAU; leg([hx, hy, 5], [hx + cos(a) * 3.4, hy + sin(a) * 3.4, 0], 0.22); }
  lathe(R, [hx, hy, hz - 0.55], [0, 0, -1], [[0, K.pieces.hat.r], [0.3, K.pieces.hat.r * 0.5], [0.8, K.pieces.hat.r * 0.2]], I.brass, { n: 22 });
  // el pedal del bombo y el banquito
  R.obox([pedalC - 2.4, 2.6, 0.35], [2.6, 0, 0], [0, 1.1, 0], [0, 0, 0.18], I.silver); leg([pedalC, 1.2, 0], [pedalC, 1.2, 3.4], 0.2); leg([pedalC, 3.6, 0], [pedalC, 3.6, 3.4], 0.2); leg([pedalC, 1.2, 3.4], [pedalC, 3.6, 3.4], 0.2);
  lathe(R, [-0.6, 0, K.seatC - 1.7], [0, 0, 1], [[0, 3.3], [0.3, 3.7], [1.4, 3.7], [1.7, 3.3]], I.ebony, { n: 18 }); leg([-0.6, 0, K.seatC - 1.7], [-0.6, 0, 3], 0.45);
  for (let i = 0; i < 3; i++) { const a = (i / 3 + 0.5) * TAU; leg([-0.6, 0, 3.6], [-0.6 + cos(a) * 3.4, sin(a) * 3.4, 0], 0.28); }
}
/** El mazo del pedal, de su eje hacia arriba. */
export const beater = (R, I) => { tube(R, [[0, 0, 0], [0, 0, 4.4]], 0.14, I.silver); lathe(R, [-0.7, 0, 4.4], [1, 0, 0], [[0, 0.5], [0.2, 0.85], [1.2, 0.85], [1.4, 0.5]], I.felt, { n: 12 }); };
/** UN PALILLO: del puño a la punta, que es una oliva. */
export function stick(R, I, long) { lathe(R, [0, 0, 0], [1, 0, 0], [[0, 0.16], [0.15, 0.24], [long * 0.66, 0.23], [long - 0.9, 0.11], [long - 0.62, 0.19], [long - 0.25, 0.2], [long, 0.08]], I.stick, { n: 8 }); }
/** UN PLATILLO acostado, con su copa. */
export function cymbal(R, I, r = 4.2) {
  lathe(R, [0, 0, 0], [0, 0, 1], [[0, r], [0.35, r * 0.5], [0.55, r * 0.26], [1, r * 0.2], [1.2, 0.1]], I.brassLite, { n: 22, open: true });
  lathe(R, [0, 0, -0.06], [0, 0, 1], [[0, r], [0.33, r * 0.5], [0.52, r * 0.26]], I.brass, { n: 22, open: true });
}
/** EL GÜIRO: la calabaza rayada, de abajo (gorda) hacia arriba (angosta); las rayas, del lado del que viene el peine (`domain/band.js → GUIRO`). */
export function guiro(R, I) {
  const r = GUIRO.rC; lathe(R, [-4.6, 0, 0], [1, 0, 0], [[0, r * 0.3], [0.7, r * 0.72], [2.6, r], [5.2, r * 0.9], [7.6, r * 0.6], [9, r * 0.24]], I.gourd, { n: 14 });
  if (!isMesh(R)) return;
  for (let i = 0; i < 13; i++) { const x = -2.4 + i * 0.44, rr = r * (1.03 - 0.022 * i); R.line(Array.from({ length: 7 }, (_, j) => { const a = (j / 6 - 0.5) * 2.4; return [x, cos(a) * rr * 0.8 + sin(a) * rr * 0.6, cos(a) * rr * 0.6 - sin(a) * rr * 0.8]; }), 0.15, I.ebony); }
}
/** El peine con que se raspa: las púas en el origen, y el mango hacia atrás, `long` hasta la mano. */
export function comb(R, I, long) {
  tube(R, [[-long - 1.5, 0, 0], [-1.7, 0, 0]], 0.34, I.wood); R.obox([-1.5, 0, 0], [0.3, 0, 0], [0, 0.3, 0], [0, 0, 1], I.wood);
  for (let i = 0; i < 5; i++) tube(R, [[-1.2, 0, (i - 2) * 0.42], [0, 0, (i - 2) * 0.42]], 0.07, I.silver);
}

// ---- DESDE ARRIBA, EN EL LIENZO ---------------------------------------------------------------------------------------------------------
// A la cámara del juego un músico mide quince píxeles: de su instrumento se ve la silueta, un par de trazos. `S` es el marco de quien toca (celdas).
const putS = (S, [x, y, z]) => [0, 1, 2].map((i) => S.p[i] + S.f[i] * x + S.s[i] * y + S.up[i] * z), sizeS = (S) => hypot(...S.f);
const stroke = (R, S, pts, w, ink) => R.line(pts.map((p) => putS(S, p)), w * sizeS(S), ink);
const disc = (R, S, [x, y, z], r, ink, n = 14) => R.poly(Array.from({ length: n }, (_, i) => putS(S, [x + cos(i / n * TAU) * r, y + sin(i / n * TAU) * r, z])), ink);
const slab = (R, S, x0, x1, y0, y1, z, ink) => R.poly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]].map((p) => putS(S, p)), ink);
const saxFlat = (R, I, S) => { stroke(R, S, [[6, 0, 28], [9, 0.5, 20]], 1.8, I.brass); disc(R, S, [13, 1, 20], 2.8, I.brassLite); };
export const flat = {
  trumpet(R, I, S) { stroke(R, S, [[6, 0, 29], [17, 0, 29]], 1.3, I.brass); stroke(R, S, [[18, -1.9, 29], [18, 1.9, 29]], 1.5, I.brassLite); },
  trombone(R, I, S) { stroke(R, S, [[6, 0, 28], [23, 0, 27]], 1.1, I.brassLite); stroke(R, S, [[2, -4, 28], [17, -4, 27]], 1.3, I.brass); stroke(R, S, [[18, -6.8, 27], [18, -1.2, 27]], 1.7, I.brassLite); },
  alto: saxFlat, tenor: saxFlat,
  sousaphone(R, I, S) { disc(R, S, [3, -4.4, 50], 9.6, I.brass, 20); disc(R, S, [3.6, -4.4, 51], 7.6, I.brassLite, 20); disc(R, S, [1.4, -4.4, 51], 2.8, I.bore); },
  accordion(R, I, S, q) { const [x, y] = q.at, w = q.wide; slab(R, S, x - 1.7, x + 1.7, y - w, y, 21, I.bellows); slab(R, S, x - 1.9, x + 1.9, y, y + 4.4, 21, I.red); slab(R, S, x - 1.9, x + 1.9, y - w - 2.6, y - w, 21, I.red); },
  guitar(R, I, S, q) { const [x, y] = q.at; stroke(R, S, [[x, y - 6, 18], [x, y - 17, 21]], 1.4, I.woodDark); disc(R, S, [x, y + 3.6, 18], 4.2, I.wood); disc(R, S, [x, y - 2.4, 18], 3.3, I.wood); },
  marimba(R, I, S, q) { for (const m of q.mallets) { stroke(R, S, [m.hand, m.tip], 0.7, I.stick); disc(R, S, m.tip, 1.1, I.felt, 8); } },
  congas(R, I, S, q, F) { for (const [y, ink] of [[-4.8, I.conga], [4.8, I.conga2]]) { disc(R, F, [8.9, y, 14.6], 5, ink); disc(R, F, [8.9, y, 15.4], 4.2, I.skin); } },
  drumkit(R, I, S, q, F, K) {
    const [kx, ky, kz] = K.kick.at, h = K.kick.halfC, r = K.kick.r, P = K.pieces; slab(R, F, kx - h, kx + h, ky - r, ky + r, kz, I.red); for (const x of [kx - h, kx + h]) stroke(R, F, [[x, ky - r, kz], [x, ky + r, kz]], 1.2, I.ivory);
    for (const who of ["floor", "snare", "tom1", "tom2"]) { disc(R, F, P[who].at, P[who].r * 1.06, I.red); disc(R, F, P[who].at, P[who].r * 0.9, I.skin); }
    for (const who of ["hat", "ride", "crash"]) { disc(R, F, P[who].at, P[who].r, I.brassLite); disc(R, F, P[who].at, P[who].r * 0.26, I.brass, 8); }
  },
  clarinet(R, I, S) { stroke(R, S, [[6, 0, 28], [13, 0, 18]], 1.3, I.ebony); disc(R, S, [13.4, 0, 18], 1.6, I.ebony, 8); },
  guiro(R, I, S, q) { stroke(R, S, [-4, 3.6].map((t) => q.at.map((v, i) => v + GUIRO.way[i] * t)), 2.8, I.gourd); },
};
/** La marimba desde arriba: su mueble y las dos filas de tablas. */
export function marimbaFlat(R, I, F, M, K) {
  const E = marimbaEdges(M, K), h = K.half + 1.8;
  R.poly([[E.near[0] - 1.2, -h], [E.far[0] + 1.2, -h], [E.far[1] + 1.2, h], [E.near[1] - 1.2, h]].map(([x, y]) => putS(F, [x, y, M.topC - 1])), I.woodDark);
  for (const k of K.keys) { const x = M.frontC + k.x; slab(R, F, x - k.long / 2, x + k.long / 2, k.y - M.barC, k.y + M.barC, M.topC, k.black ? I.barDark : I.bar); }
}
