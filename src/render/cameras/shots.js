// LAS TOMAS DE UNA FUNCIÓN (`simulation.json → newYearShow.acts.faro.shots`): cada una es UN movimiento a paso parejo, y de una a otra se
// corta, en el compás. `path` son los puntos por donde pasa [ojo u, v, alto, mira u, v, alto, apertura]: por ellos va una curva sin
// quiebres y se recorre por su LARGO, no por sus puntos; con un segundo para cada punto la cámara frenaba y arrancaba en todos.
// `settle`: qué parte del final es para irse quedando quieta. Puro: `node --test tools/test-show-camera.mjs`.
const STEPS = 400, AIM = 0.5;      // lo que pesa correr la mirada junto a correr el ojo
const between = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2], AIM * (q[3] - p[3]), AIM * (q[4] - p[4]), AIM * (q[5] - p[5]));

/** Curva cúbica natural por los puntos, con la distancia entre ellos como parámetro: [largo, k → punto]. */
function curve(path) {
  const n = path.length, s = [0];
  for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.max(1e-6, between(path[i - 1], path[i])));
  const bend = path[0].map((_, j) => {
    const m = new Array(n).fill(0), c = new Array(n).fill(0), d = new Array(n).fill(0);
    for (let i = 1; i < n - 1; i++) {
      const h0 = s[i] - s[i - 1], h1 = s[i + 1] - s[i], w = 2 * (h0 + h1) - h0 * c[i - 1];
      c[i] = h1 / w; d[i] = (6 * ((path[i + 1][j] - path[i][j]) / h1 - (path[i][j] - path[i - 1][j]) / h0) - h0 * d[i - 1]) / w;
    }
    for (let i = n - 2; i > 0; i--) m[i] = d[i] - c[i] * m[i + 1];
    return m;
  });
  return [s[n - 1], (x) => {
    let i = 0; while (i < n - 2 && x > s[i + 1]) i++;
    const h = s[i + 1] - s[i], a = (s[i + 1] - x) / h, b = 1 - a;
    return path[i].map((v, j) => a * v + b * path[i + 1][j] + ((a ** 3 - a) * bend[j][i] + (b ** 3 - b) * bend[j][i + 1]) * h * h / 6);
  }];
}
const laid = new WeakMap();
/** El mismo camino, medido: `k` de 0 a 1 es la parte de su largo que va recorrida. */
function along(path) {
  if (path.length < 2) return () => path[0];
  if (!laid.has(path)) {
    const [L, at] = curve(path), far = [0];
    for (let i = 1, was = at(0); i <= STEPS; i++) { const p = at(L * i / STEPS); far.push(far[i - 1] + between(was, p)); was = p; }
    laid.set(path, (k) => {
      const want = Math.max(0, Math.min(1, k)) * far[STEPS];
      let lo = 0, hi = STEPS; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (far[mid] <= want) lo = mid; else hi = mid; }
      return at(L * (lo + (want - far[lo]) / Math.max(1e-9, far[hi] - far[lo])) / STEPS);
    });
  }
  return laid.get(path);
}
/** Parejo hasta `1 - settle`, y de ahí se va quedando quieta. */
const pace = (x, settle = 0) => {
  const a = 1 - settle, whole = a + settle / 2;
  return x <= a || !settle ? x / whole : (a + (x - a) / 2 + settle / (2 * Math.PI) * Math.sin(Math.PI * (x - a) / settle)) / whole;
};

/** La toma del segundo `time`: [u, v, alto, mira u, v, alto, apertura]. `toS`: en qué segundo llega la última. */
export function shotAt(shots, time, toS) {
  const i = Math.max(0, shots.findLastIndex((s) => s.from <= time)), S = shots[i], to = shots[i + 1]?.from ?? toS;
  return along(S.path)(pace(Math.max(0, Math.min(1, (time - S.from) / (to - S.from))), S.settle));
}
