// POR DÓNDE SE CAMINA — una retícula de lo pisable de un lugar y el camino entre dos puntos (A*), por el medio de los
// pasillos y no pegado a las paredes. La usan quien pasea por el parque (`strollers.js`) y la gente de la feria
// (`feriaLife.js`). Puro: cada quien dice qué se pisa y de qué tamaño es la celda.

/** `ok(x, y)`: ¿se pisa ahí? `clear` es la distancia al borde de lo pisable, en celdas (hasta 6). */
export function makeGrid({ x0, y0, cols, rows, cell }, ok) {
  const clear = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (ok(x0 + (c + 0.5) * cell, y0 + (r + 0.5) * cell)) clear[r * cols + c] = 6;
  const n = (r, c) => (r < 0 || c < 0 || r >= rows || c >= cols ? 0 : clear[r * cols + c]);
  const relax = (r, c) => { const i = r * cols + c; if (clear[i]) clear[i] = Math.min(clear[i], n(r - 1, c) + 1, n(r, c - 1) + 1, n(r + 1, c) + 1, n(r, c + 1) + 1); };
  for (let pass = 0; pass < 2; pass++) {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) relax(r, c);
    for (let r = rows - 1; r >= 0; r--) for (let c = cols - 1; c >= 0; c--) relax(r, c);
  }
  return { x0, y0, cols, rows, cell, clear };
}
export const centre = (G, i) => [G.x0 + ((i % G.cols) + 0.5) * G.cell, G.y0 + (Math.floor(i / G.cols) + 0.5) * G.cell];
export const cellAt = (G, x, y) => {
  const c = Math.floor((x - G.x0) / G.cell), r = Math.floor((y - G.y0) / G.cell);
  return c < 0 || r < 0 || c >= G.cols || r >= G.rows ? -1 : r * G.cols + c;
};
/** La celda despejada (`clear` ≥ `least`) más cercana a (x, y), a no más de `reach` celdas. -1 si no hay. */
export function nearestCell(G, x, y, least = 1, reach = 8) {
  const c = Math.floor((x - G.x0) / G.cell), r = Math.floor((y - G.y0) / G.cell);
  let best = -1, near = Infinity;
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
    const u = c + dx, v = r + dy, d = dx * dx + dy * dy;
    if (d < near && u >= 0 && v >= 0 && u < G.cols && v < G.rows && G.clear[v * G.cols + u] >= least) { near = d; best = v * G.cols + u; }
  }
  return best;
}
/** ¿Se va derecho de la celda `i` a la `j` sin salirse? */
export function sees(G, i, j, least) {
  const [ax, ay] = centre(G, i), [bx, by] = centre(G, j), n = Math.ceil(Math.hypot(bx - ax, by - ay) / (G.cell * 0.5));
  for (let k = 1; k < n; k++) {
    const c = cellAt(G, ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n);
    if (c < 0 || G.clear[c] < least || G.cost?.[c]) return false;
  }
  return true;
}
/** El camino de la celda `from` a la `to`, ya podado: [[x, y]…]. null si no hay. `edgeCost`: cuánto se aparta del borde;
 *  `G.cost` (opcional): lo que cuesta de más cruzar una celda. */
export function route(G, from, to, { clearCells = 1, edgeCost = 0 } = {}) {
  const { cols, rows, clear } = G, n = cols * rows, g = new Float32Array(n).fill(Infinity), came = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  const tx = to % cols, ty = Math.floor(to / cols), h = (i) => Math.hypot((i % cols) - tx, Math.floor(i / cols) - ty);
  // un montículo de [f, celda]: lo primero, lo más prometedor
  const heap = [], less = (a, b) => heap[a][0] < heap[b][0], swap = (a, b) => { const t = heap[a]; heap[a] = heap[b]; heap[b] = t; };
  const push = (e) => { heap.push(e); for (let i = heap.length - 1; i && less(i, (i - 1) >> 1); i = (i - 1) >> 1) swap(i, (i - 1) >> 1); };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) { heap[0] = last; for (let i = 0; ;) { let m = i; for (const k of [2 * i + 1, 2 * i + 2]) if (k < heap.length && less(k, m)) m = k; if (m === i) break; swap(i, m); i = m; } }
    return top[1];
  };
  g[from] = 0; push([h(from), from]);
  while (heap.length) {
    const cur = pop();
    if (cur === to) break;
    if (done[cur]) continue;
    done[cur] = 1;
    const cx = cur % cols, cy = Math.floor(cur / cols);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = cx + dx, ny = cy + dy;
      if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const ni = ny * cols + nx;
      if (!clear[ni] || done[ni] || (dx && dy && (!clear[cy * cols + nx] || !clear[ny * cols + cx]))) continue; // sin cortar esquinas
      const step = (dx && dy ? 1.414 : 1) * (1 + edgeCost / clear[ni] + (G.cost?.[ni] || 0));
      if (g[cur] + step < g[ni]) { g[ni] = g[cur] + step; came[ni] = cur; push([g[ni] + h(ni), ni]); }
    }
  }
  if (came[to] < 0 && to !== from) return null;
  const cells = [];
  for (let i = to; i >= 0; i = came[i]) { cells.push(i); if (i === from) break; }
  cells.reverse();
  // se poda: de cada punto, al más lejano que se ve en línea recta
  const pts = [centre(G, cells[0])];
  for (let a = 0; a < cells.length - 1;) {
    let b = cells.length - 1;
    while (b > a + 1 && !sees(G, cells[a], cells[b], clearCells)) b--;
    pts.push(centre(G, cells[b])); a = b;
  }
  return pts;
}
