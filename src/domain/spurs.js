// LOS MALECONES DEL FARO TERMINAN EN UN CÍRCULO, con su banca redonda y su farol en el centro (`materials.json → punta.head`). Dónde
// está la punta de cada uno sale de la línea de la escollera, que los rodea: ida, un tramo corto, y vuelta. Puro, sin mundo.
const hyp = Math.hypot;
/**
 * Prepara las líneas de piedra (`lines`: `{ pts }`, px) y devuelve los círculos `{ x, y, r, dx, dy }` (`dx, dy`: hacia el mar). Cada línea
 * queda con puntos cada `stepPx` como mucho y abierta alrededor de sus círculos.
 */
export function spurHeads(lines, ppm, H, stepPx = 3.4) {
  const heads = [];
  for (const line of lines) {
    const p = line.pts, n = p.length / 2, at = (i) => [p[i * 2], p[i * 2 + 1]], len = (i) => hyp(p[i * 2 + 2] - p[i * 2], p[i * 2 + 3] - p[i * 2 + 1]);
    for (let i = 0; i + 1 < n; i++) {
      if (len(i) < H.sideM * ppm) continue;
      const a = at(i + 1), u = [(a[0] - p[i * 2]) / len(i), (a[1] - p[i * 2 + 1]) / len(i)];
      let run = 0;
      for (let j = i + 1; j + 1 < n && run < H.tipM * ppm; j++) {
        if (len(j) >= H.sideM * ppm) {
          const b = at(j), w = [(p[j * 2 + 2] - b[0]) / len(j), (p[j * 2 + 3] - b[1]) / len(j)];
          if (u[0] * w[0] + u[1] * w[1] < -0.8) { const r = hyp(b[0] - a[0], b[1] - a[1]) / 2 + H.flareM * ppm; heads.push({ x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, r, dx: u[0], dy: u[1] }); }
          break;
        }
        run += len(j);
      }
    }
  }
  for (const line of lines) {
    const p = line.pts, out = [];
    for (let i = 0; i + 1 < p.length / 2; i++) {
      const x = p[i * 2], y = p[i * 2 + 1], X = p[i * 2 + 2], Y = p[i * 2 + 3], k = Math.max(1, Math.ceil(hyp(X - x, Y - y) / stepPx - 0.4));
      for (let j = 0; j < k; j++) out.push([x + (X - x) * j / k, y + (Y - y) * j / k]);
    }
    out.push(p.slice(-2));
    // el tramo que cae dentro del círculo se cambia por su arco, dando la vuelta por el lado del mar: empujando cada punto hacia afuera,
    // los de la punta recta caían todos en los dos costados y el final quedaba plano
    for (const h of heads) {
      const far = (q) => hyp(q[0] - h.x, q[1] - h.y) >= h.r, i = out.findIndex((q) => !far(q)); if (i < 0) continue;
      let j = i; while (j < out.length && !far(out[j])) j++;
      const sea = Math.atan2(h.dy, h.dx), side = (q) => { const a = Math.atan2(q[1] - h.y, q[0] - h.x) - sea; return Math.atan2(Math.sin(a), Math.cos(a)); }, a = side(out[Math.max(0, i - 1)]), b = side(out[Math.min(out.length - 1, j)]), n = Math.max(12, Math.ceil(Math.abs(b - a) * h.r / stepPx));
      if (a * b < 0) out.splice(i, j - i, ...Array.from({ length: n + 1 }, (_, k) => { const t = sea + a + (b - a) * k / n; return [h.x + Math.cos(t) * h.r, h.y + Math.sin(t) * h.r]; }));
    }
    line.pts = out.flat();
  }
  return heads;
}
