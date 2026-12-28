// LOS SENDEROS DE LA ISLA — una curva por los puntos del registro (`feriaAssets.json → iriria.view3d.isle.trails`), [u, v, alto] en
// metros. Puro. Por dónde va cada tramo —suelo, puente o túnel— lo decide el terreno (`isle.js`).
const { hypot, sqrt } = Math;
/** Filas cada medio metro: { p, f (rumbo en planta), s (a la izquierda), m (metros recorridos) }. */
export function trailLine(points, stepM = 0.5) {
  const fine = [], n = points.length, lerp = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k), at = (i) => i < 0 ? lerp(points[0], points[1], -1) : i >= n ? lerp(points[n - 1], points[n - 2], -1) : points[i];
  for (let i = 0; i < n - 1; i++) {
    const q = [-1, 0, 1, 2].map((d) => at(i + d)), t = [0];
    for (let k = 0; k < 3; k++) t.push(t[k] + sqrt(hypot(...q[k + 1].map((x, j) => x - q[k][j]))) + 1e-6);
    for (let k = 0; k < 16; k++) {
      const x = t[1] + (t[2] - t[1]) * k / 16, m = (a, b, ta, tb) => lerp(a, b, (x - ta) / (tb - ta)), a1 = m(q[0], q[1], t[0], t[1]), a2 = m(q[1], q[2], t[1], t[2]), a3 = m(q[2], q[3], t[2], t[3]);
      const p = m(m(a1, a2, t[0], t[2]), m(a2, a3, t[1], t[3]), t[1], t[2]); p[2] = q[1][2] + (q[2][2] - q[1][2]) * k / 16;   // el alto, parejo de punto a punto
      fine.push(p);
    }
  }
  fine.push(points[n - 1]);
  const len = [0]; for (let i = 1; i < fine.length; i++) len.push(len[i - 1] + hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const L = len.at(-1), N = Math.max(2, Math.round(L / stepM)), rows = [];
  for (let i = 0, j = 0; i <= N; i++) { const s = i / N * L; while (j < fine.length - 2 && len[j + 1] < s) j++; rows.push({ m: s, p: lerp(fine[j], fine[j + 1], Math.min(1, (s - len[j]) / (len[j + 1] - len[j] || 1))) }); }
  rows.forEach((r, i) => { const a = rows[Math.max(0, i - 1)].p, b = rows[Math.min(N, i + 1)].p, l = hypot(b[0] - a[0], b[1] - a[1]) || 1; r.f = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; r.s = [-r.f[1], r.f[0]]; });
  return rows;
}
