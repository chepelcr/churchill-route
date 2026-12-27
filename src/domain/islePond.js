// LA LAGUNITA DE ARRIBA, de donde sale la cascada (`feriaAssets.json → iriria.view3d.isle.spring`): una sola orilla, y de ella salen el hoyo del
// cerro, la lámina de agua, el borde de arena y dónde va cada piedra. Puro; [u, v] en metros, +v hacia adentro del cerro.
const { abs, hypot, max, min, sqrt } = Math;
const cache = new WeakMap();
/** { line: la orilla, del borde del salto por un lado, la vuelta, y al otro; mid(v), half(v): por dónde va su medio y cuánto mide a cada lado }. */
export function pondOf(S) {
  if (cache.has(S)) return cache.get(S);
  const P = S.shape, end = P.at(-1), n = P.length, at = (v, k) => {
    if (v <= P[0][0]) return P[0][k]; if (v >= end[0]) return end[k]; let i = 0; while (P[i + 1][0] < v) i++;
    const [a, b, c, d] = [P[max(0, i - 1)], P[i], P[i + 1], P[min(n - 1, i + 2)]], t = (v - b[0]) / (c[0] - b[0]), l = c[0] - b[0], m = (p, q) => (q[0] === p[0] ? 0 : (q[k] - p[k]) / (q[0] - p[0]) * l), m0 = m(a, c), m1 = m(b, d);
    return (2 * t ** 3 - 3 * t * t + 1) * b[k] + (t ** 3 - 2 * t * t + t) * m0 + (3 * t * t - 2 * t ** 3) * c[k] + (t ** 3 - t * t) * m1;
  };
  // el fondo cierra redondo: el último trecho (`roundM`) es media luna
  const mid = (v) => at(v, 1), half = (v) => { const x = (end[0] - v) / S.roundM; return x <= 0 ? 0 : at(v, 2) * (x < 1 ? sqrt(1 - (1 - x) ** 2) : 1); };
  const vs = []; for (let v = P[0][0]; v < end[0] - S.roundM; v += 0.3) vs.push(v); for (let k = 0; k <= 10; k++) vs.push(end[0] - S.roundM * (1 - Math.sin(k / 10 * Math.PI / 2)));
  const line = [...vs.map((v) => [mid(v) - half(v), v]), ...vs.slice(0, -1).reverse().map((v) => [mid(v) + half(v), v])];
  const out = { line, vs, mid, half, v0: P[0][0], v1: end[0] }; cache.set(S, out); return out;
}
/** Metros de (u, v) a la orilla: menos de cero, adentro del agua. */
export function pondOut(S, u, v) {
  const { line, mid, half, v0, v1 } = pondOf(S); if (abs(u - mid(v)) > 14 || v > v1 + 12) return 99; let d = 1e9;
  for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]], x = b[0] - a[0], y = b[1] - a[1], k = max(0, min(1, ((u - a[0]) * x + (v - a[1]) * y) / (x * x + y * y || 1))); d = min(d, hypot(u - a[0] - x * k, v - a[1] - y * k)); }
  return v >= v0 - 1 && v < v1 && abs(u - mid(v)) < half(v) ? -d : d;
}
/** La orilla repartida: un punto cada `every` metros más o menos, con hacia dónde queda lo seco. */
export function pondShore(S, every) {
  const { line } = pondOf(S), len = [0]; for (let i = 1; i < line.length; i++) len.push(len[i - 1] + hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const L = len.at(-1), n = Math.round(L / every); return Array.from({ length: n + 1 }, (_, q) => {
    const m = q / n * L; let i = 0; while (i < line.length - 2 && len[i + 1] < m) i++; const [a, b] = [line[i], line[i + 1]], l = len[i + 1] - len[i] || 1, k = (m - len[i]) / l;
    return { m, L, p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], o: [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] };
  });
}
