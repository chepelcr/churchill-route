// LOS ÁRBOLES QUE SE LE SUMAN A LA EXPLANADA DEL FARO (`materials.json → punta.faro.grounds`): la arboleda del lado de
// la piscina, tupida, con las copas cruzadas. Salen de la geometría de la cuadra al cargar el mundo; no piden reconstruirlo.
const inside = (pts, x, y) => { let c = false; for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) if ((pts[i + 1] > y) !== (pts[j + 1] > y) && x < (pts[j] - pts[i]) * (y - pts[i + 1]) / (pts[j + 1] - pts[i + 1]) + pts[i]) c = !c; return c; };
const away = (pts, x, y) => { let d = Infinity; for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) { const dx = pts[i] - pts[j], dy = pts[i + 1] - pts[j + 1], t = Math.min(1, Math.max(0, ((x - pts[j]) * dx + (y - pts[j + 1]) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(x - pts[j] - dx * t, y - pts[j + 1] - dy * t)); } return d; };
/** `[{ x, y, s, k }]` en px de mundo, y `gone(t)`: ¿ese árbol del mundo lo reemplaza uno de éstos? */
export function faroTrees(faro, punta, G, ppm) {
  if (!faro || !punta) return { trees: [], gone: () => false };
  const trees = [], Q = G.grove;
  const pools = (punta.pools || []).filter((p) => !p.zone);
  for (const lawn of (punta.grounds || []).filter((g) => g.use === "lawn")) {
    const p = lawn.pts, n = p.length / 2; let carry = 0, i = 0;
    for (let a = 0; a < n; a++) {
      const b = (a + 1) % n, ax = p[a * 2], ay = p[a * 2 + 1], dx = p[b * 2] - ax, dy = p[b * 2 + 1] - ay, L = Math.hypot(dx, dy); if (!L) continue;
      for (; carry < L; carry += Q.everyM * ppm) {
        const mx = ax + dx * carry / L, my = ay + dy * carry / L; let nx = -dy / L, ny = dx / L; if (!inside(p, mx + nx * 2, my + ny * 2)) { nx = -nx; ny = -ny; }
        const x = mx + nx * Q.insetM * ppm, y = my + ny * Q.insetM * ppm;
        // sólo el lado que mira al Faro, y nunca con el pie en el agua
        if (Math.hypot(x - faro.x, y - faro.y) > Q.reachM * ppm || nx * (x - faro.x) + ny * (y - faro.y) < 0 || !inside(p, x, y)) continue;
        if (pools.some((q) => inside(q.pts, x, y) || away(q.pts, x, y) < Q.poolClearM * ppm)) continue;
        const q = i++ % Q.species.length; trees.push({ x, y, s: Q.s[q], k: Q.species[q], own: true });
      }
      carry -= L;
    }
  }
  return { trees, gone: (t) => G.replaceM.some(([e, s, r]) => Math.hypot(t.x - faro.x - e * ppm, t.y - faro.y - s * ppm) < r * ppm) };
}
