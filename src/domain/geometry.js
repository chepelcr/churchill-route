// Envolvente convexa por cadenas monótonas. Ordena los puntos recibidos.
// Sirve tanto para la silueta al sol como para el contorno de colisión.
export function convexHull(points) {
  points.sort(([x,y], [u,v]) => x - u || y - v);
  const hull = [];
  for (const chain of [points, points.slice().reverse()]) {
    const start = hull.length;
    for (const p of chain) {
      while (hull.length >= start + 2) {
        const a = hull.at(-2), b = hull.at(-1);
        if ((b[0]-a[0])*(p[1]-a[1]) - (b[1]-a[1])*(p[0]-a[0]) > 1e-8) break;
        hull.pop();
      }
      hull.push(p);
    }
    hull.pop();
  }
  return hull;
}

export function pointInPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export function nearestEdgePoint(x, y, pts, closed = true) {
  let bd = Infinity, bx = 0, by = 0;
  for (let i = closed ? 0 : 2, j = closed ? pts.length - 2 : 0; i < pts.length; j = i, i += 2) {
    const x0 = pts[j], y0 = pts[j + 1], x1 = pts[i], y1 = pts[i + 1];
    const dx = x1 - x0, dy = y1 - y0;
    const l2 = dx * dx + dy * dy;
    let t = l2 > 0 ? ((x - x0) * dx + (y - y0) * dy) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = x0 + dx * t, qy = y0 + dy * t;
    const d2 = (x - qx) * (x - qx) + (y - qy) * (y - qy);
    if (d2 < bd) { bd = d2; bx = qx; by = qy; }
  }
  return { x: bx, y: by, d: Math.sqrt(bd) };
}
