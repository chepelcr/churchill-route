// EL AGUA DE LA ISLA — la pocita de arriba, la cascada, la laguna, el río y la lagunita donde termina, como superficies que
// corren: `sheets` son retículas de puntos [u, v, alto] con, en cada uno, [a lo ancho, a lo largo, a la orilla, espuma] en
// metros. Con eso `three/flow.js` pinta agua de verdad (y la cortina de luz que atraviesa el tren). Sólo geometría: las medidas
// salen de `feriaAssets.json → iriria.view3d.isle`.
const TAU = Math.PI * 2, { cos, sin, hypot, max, min, round } = Math;
const mix = (a, b, k) => a + (b - a) * k;
const near = (p, at, r) => at ? max(0, 1 - hypot(p[0] - at[0], p[1] - at[1]) / r) : 0;

/** Una poza: anillos alrededor de su centro. `foot`: dónde le cae el agua, que ahí hierve. */
export function pond({ at, rM }, z, foot, footM, speed = 0.3) {
  const P = [], Q = [], n = 28, m = 7;
  for (let j = 0; j <= m; j++) {
    const row = [], q = [];
    for (let i = 0; i <= n; i++) { const a = i / n * TAU, k = j / m, p = [at[0] + cos(a) * (rM[0] + 0.7) * k, at[1] + sin(a) * (rM[1] + 0.7) * k, z]; row.push(p); q.push([p[0], p[1], (1 - k) * rM[1], near(p, foot, footM)]); }
    P.push(row); Q.push(q);
  }
  return { P, Q, speed, fall: 0 };
}
/** Una cinta de agua a lo largo de `path` ([u, v, alto, ancho, espuma]). */
export function ribbon(path, speed, fall, cols = 6) {
  const P = [], Q = []; let s = 0;
  path.forEach((p, i) => {
    const a = path[max(0, i - 1)], b = path[min(path.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    if (i) s += hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1], p[2] - path[i - 1][2]);
    const row = [], q = [];
    for (let k = 0; k <= cols; k++) {
      const x = (k / cols - 0.5) * p[3], e = p[3] / 2 - Math.abs(x), swell = fall ? 0.35 * (1 - (2 * k / cols - 1) ** 2) : 0;   // la que cae va panzona al medio
      row.push([p[0] + n[0] * x + (b[0] - a[0]) / l * swell, p[1] + n[1] * x + (b[1] - a[1]) / l * swell, p[2]]); q.push([x, s, e, p[4] || 0]);
    }
    P.push(row); Q.push(q);
  });
  return { P, Q, speed, fall };
}
// la curva de un chorro que sale derecho y cae: `out` cuánto se aparta, de `z0` a `z1`
const drop = ([u, v], [du, dv], out, z0, z1, w0, w1, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const k = i / n, x = out * Math.sqrt(k); return [u + du * x, v + dv * x, mix(z0, z1, k), mix(w0, w1, k), i === 0 ? 0.35 : max(0, (k - 0.72) / 0.28) ** 2 * 0.6]; });
const curve = (pts, per = 5) => pts.flatMap((p, i) => i === pts.length - 1 ? [p] : Array.from({ length: per }, (_, k) => { const t = k / per, [a, b, c, d] = [pts[max(0, i - 1)], p, pts[i + 1], pts[min(pts.length - 1, i + 2)]]; return [0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3)); }));

const cache = new WeakMap();
/** { water: las láminas de agua, light: la cortina de luz, feet: dónde rompe cada cascada [u, v, alto, ancho] }. */
export function isleWaters(V) {
  if (cache.has(V)) return cache.get(V);
  const I = V.isle, S = I.spring, F = I.fall, E = I.river.end, z = I.waterM, lip = I.cliff.v - 0.1, foot = [S.at[0], lip - F.outM];
  // arriba: la pocita, su canal y el chorro
  const mouth = [[S.at[0], S.at[1], S.zM + 0.02, F.wM * 0.7], [S.at[0], (S.at[1] + lip) / 2, S.zM + 0.02, F.wM * 0.9], [S.at[0], lip, S.zM, F.wM, 0.3]];
  const water = [pond(S, S.zM, null, 1, 0.25), ribbon(mouth, 1.6, 0), ribbon(drop([S.at[0], lip], [0, -1], F.outM, S.zM, z, F.wM, F.wM * 1.18), F.fallMS, 1, 10), pond(I.pool, z, foot, F.boilM)];
  // el río, hasta el borde de la lagunita, y el saltico con que cae en ella
  const inEnd = (p) => hypot((p[0] - E.at[0]) / E.rM[0], (p[1] - E.at[1]) / E.rM[1]) < 0.98, way = curve(I.river.points), stop = way.findIndex(inEnd), run = way.slice(0, stop), w = I.river.wM + 1.4;
  water.push(ribbon(run.map((p, i) => [...p, z - 0.03, mix(w, E.stepM, max(0, 1 - (run.length - 1 - i) / 5)), i > run.length - 3 ? 0.4 : 0]), I.river.flowMS, 0));
  const a = run.at(-1), b = run.at(-2), l = hypot(a[0] - b[0], a[1] - b[1]), d = [(a[0] - b[0]) / l, (a[1] - b[1]) / l], out = 1.1, foot2 = [a[0] + d[0] * out, a[1] + d[1] * out];
  water.push(ribbon(drop(a, d, out, z - 0.03, E.waterM, E.stepM, E.stepM * 1.1, 6), 3.4, 1), pond(E, E.waterM, foot2, 2.6));
  // el río que sigue por la costa hasta la laguna de la Tuca Loca, que la pinta su propio juego
  const way2 = curve(I.creek.points.map((p) => p.slice(0, 2))), end = way2.length - 1, zAt = (i) => { const q = i / 5, k = min(I.creek.points.length - 2, Math.floor(q)); return mix(I.creek.points[k][2], I.creek.points[k + 1][2], q - k); };
  water.push(ribbon(way2.map((p, i) => [p[0], p[1], zAt(i), I.creek.wM + 1.2, i < 3 || i > end - 5 ? 0.3 : 0]), I.creek.flowMS, 0));
  // LA CORTINA DE LUZ: dos láminas, una detrás de otra
  const H = I.holo, light = [0, 0.7].map((back) => ribbon([[H.at[0], H.at[1] + back, H.topM, H.wM], [H.at[0], H.at[1] + back - 0.001, z + 0.05, H.wM]], H.fallMS * (back ? 0.6 : 1), 2, 1));
  const res = { water, light, feet: [[...foot, z, F.wM], [...foot2, E.waterM, E.stepM]] };
  cache.set(V, res);
  return res;
}
/** En el lienzo: cada lámina con su tinta y unas motas de espuma que van con la corriente. */
export function paintSheets(R, sheets, inks, t) {
  for (const { P, Q, speed, fall } of sheets) {
    const n = P.length - 1, m = P[0].length - 1, len = Q[n][0][1] - Q[0][0][1];
    for (let j = 0; j < n; j++) R.poly([...P[j], ...[...P[j + 1]].reverse()], fall ? inks.light : inks.mid);
    if (len <= 0) continue;
    for (let i = 0; i < round(len * (fall ? 1.6 : 0.5)) + 3; i++) {
      const k = (((i * 0.618 + t * speed / len) % 1) + 1) % 1 * n, j = min(n - 1, Math.floor(k)), c = min(m - 1, Math.floor((i * 0.382 % 1) * m)), p = [0, 1, 2].map((q) => mix(P[j][c][q], P[j + 1][c][q], k - j));
      R.dot([p[0], p[1], p[2] + 0.05], fall ? 0.34 : 0.2, inks.foam);
    }
  }
}
