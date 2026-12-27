// La misma línea del malecón para la malla, el suelo y los cuerpos que caminan junto a ella.
import { WORLD2D as W } from "../world2d/index.js";
import MATERIALS from "../assets/materials.json" with { type: "json" };

const M = MATERIALS.punta, RR = M.riprap;
let _bands = null;
function maleconBands() {
  if (_bands) return _bands;
  return (_bands = (W.MALECON || []).map((b) => ({ esp: b.style === "esplanade", polys: b.polys, x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 })));
}
function insidePoly(pts, x, y) {
  let c = false;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const yi = pts[i + 1], yj = pts[j + 1];
    if ((yi > y) !== (yj > y) && x < pts[i] + (pts[j] - pts[i]) * (y - yi) / (yj - yi)) c = !c;
  }
  return c;
}
// qué banda hay en (x, y): "esp" (explanada), "band" (malecón) o null
function bandAt(x, y) {
  for (const b of maleconBands()) {
    if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) continue;
    for (const pl of b.polys) if (insidePoly(pl, x, y)) return b.esp ? "esp" : "band";
  }
  return null;
}
export function riprapGeom(line) {
  if (line._v) return line._v;
  const p = line.pts, n = p.length / 2, nx = new Float32Array(n), ny = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1);
    const dx = p[b * 2] - p[a * 2], dy = p[b * 2 + 1] - p[a * 2 + 1], L = Math.hypot(dx, dy) || 1;
    nx[k] = -dy / L; ny[k] = dx / L;
  }
  // lo ancho del talud en cada vértice (px): donde la línea lo pide (`taperM`) se angosta hasta morir en su punta
  const wide = new Float32Array(n).fill(RR.slopeWM * W.PX_PER_M); if (line.taperM) for (let k = n - 1, s = 0; k >= 0 && s < line.taperM; k--) { wide[k] *= Math.sqrt(s / line.taperM); if (k) s += Math.hypot(p[k * 2] - p[k * 2 - 2], p[k * 2 + 1] - p[k * 2 - 1]) / W.PX_PER_M; }
  // por vértice: de qué lado está la tierra (±1 sobre la normal) y qué hace la piedra ahí; 0 = sin clasificar
  return (line._v = { nx, ny, wide, side: new Int8Array(n), mode: new Array(n) });
}
export function classify(line, k) {
  const V = riprapGeom(line);
  if (V.side[k]) return;
  if (line.mode === "wall") { V.side[k] = 1; V.mode[k] = "wall"; return; }   // un murito suelto (el remate de la punta norte)
  if (line.land) { V.side[k] = line.land; V.mode[k] = line.mode; return; }   // la línea dice de qué lado está la acera (`emit_malecon_end.py`)
  const x = line.pts[k * 2], y = line.pts[k * 2 + 1], d = line.w * 0.9;
  const a = bandAt(x + V.nx[k] * d, y + V.ny[k] * d), b = bandAt(x - V.nx[k] * d, y - V.ny[k] * d);
  const head = (W.PUNTA.heads || []).find((h) => Math.hypot(x - h.x, y - h.y) < h.r + 3);   // el círculo de la punta no está en el ráster
  const side = head ? ((head.x - x) * V.nx[k] + (head.y - y) * V.ny[k] > 0 ? 1 : -1) : a ? 1 : b ? -1 : 1, land = a || b || (head && "esp");
  // LA PIEDRA ES PARED SÓLO MIENTRAS HAYA ZONA VERDE del otro lado; donde el verde se acaba empieza la explanada del Faro con sus
  // malecones, y ahí la piedra BAJA en talud a la arena o al agua: la explanada queda elevada
  V.side[k] = side; const g = -side * 2.6 * W.PX_PER_M; V.mode[k] = line.mode || (x > greenFrom() && (land !== "esp" || onGreen(x + V.nx[k] * g, y + V.ny[k] * g)) ? "wall" : "slope");
}
let _green = null;
const greenFrom = () => (_green ??= Math.min(...(W.PUNTA.greens || []).flatMap((q) => q.pts.filter((_, i) => i % 2 === 0))));
export const onGreen = (x, y) => (W.PUNTA.greens || []).some((q) => insidePoly(q.pts, x, y));
/** Qué hace la piedra en el vértice `k`: `mode` (`wall` | `slope`), y hacia dónde queda la tierra. */
export function riprapAt(line, k) { classify(line, k); const V = line._v; return { mode: V.mode[k], nx: V.nx[k] * V.side[k], ny: V.ny[k] * V.side[k], wide: V.wide[k] }; }
/** LA BARANDA de una línea, en tramos `[[x, y], …]` con un paral en cada punto: por el canto del talud, sin cruzar los muelles ni el patio
 *  de los ferris. En su otra punta termina contra el muro de piedra. */
export function edgeRails(line) {
  if (line._rails) return line._rails;
  const R = M.rail, ppm = W.PX_PER_M, n = line.pts.length / 2, runs = []; let run = null, last = 0;
  const offPier = (x, y) => (W.PIERS || []).reduce((best, q) => { for (let i = 0; i + 3 < q.pts.length; i += 2) { const ax = q.pts[i], ay = q.pts[i + 1], dx = q.pts[i + 2] - ax, dy = q.pts[i + 3] - ay, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t) - q.w / 2); } return best; }, Infinity);
  const barred = (x, y) => (W.PUNTA.yard && insidePoly(W.PUNTA.yard.pts, x, y)) || offPier(x, y) < 3;
  // JUNTO A UN MUELLE LA BARANDA LLEGA A SU ORILLA, sin dejar hueco: los puntos de `k` hacia el muelle (`step`), y el último justo en el canto
  const toPier = (k, step) => {
    const out = [], spot = (j) => { const e = riprapAt(line, j); return [line.pts[j * 2] + e.nx * R.insideM * ppm, line.pts[j * 2 + 1] + e.ny * R.insideM * ppm]; };
    let a = spot(k), da = offPier(...a);
    for (let j = k + step, far = 0; j >= 0 && j < n && far < 5 * ppm; j += step) {
      const b = spot(j), db = offPier(...b); far += Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (db <= 0) { const t = da / ((da - db) || 1); return [...out, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]]; }
      out.push([...b, true]); a = b; da = db;
    }
    return [];
  };
  for (let k = 0; k < n; k++) {
    const e = riprapAt(line, k), tail = k === n - 1; let x = line.pts[k * 2] + e.nx * R.insideM * ppm, y = line.pts[k * 2 + 1] + e.ny * R.insideM * ppm;
    // en la punta de un malecón la baranda sigue SU círculo, con el tubo doblado: un tramo corto en cada punto y el paral donde toca
    const h = (W.PUNTA.heads || []).find((h) => Math.hypot(line.pts[k * 2] - h.x, line.pts[k * 2 + 1] - h.y) < h.r + 0.05);
    if (h) { const dx = line.pts[k * 2] - h.x, dy = line.pts[k * 2 + 1] - h.y, q = (h.r - R.insideM * ppm) / (Math.hypot(dx, dy) || 1); x = h.x + dx * q; y = h.y + dy * q; }
    if (e.mode === "wall" || barred(line.pts[k * 2] + e.nx * 2.5 * ppm, line.pts[k * 2 + 1] + e.ny * 2.5 * ppm)) { if (run && e.mode !== "wall") run.push(...toPier(k - 1, 1)); run = null; continue; }
    if (!run) { runs.push((run = [...(k ? toPier(k, -1).reverse() : []), [x, y]])); last = 0; continue; }
    if (h) { const [a, b] = run[run.length - 1]; last += Math.hypot(x - a, y - b); const post = last >= R.postEveryM * ppm; run.push([x, y, !post]); if (post) last = 0; continue; }
    // el tubo dobla con el canto: un punto donde la recta se le separaría, y el paral cada tanto o en la esquina
    const [px, py] = run[run.length - 1], d = Math.hypot(x - px, y - py); if (d < 0.6 && !tail) continue;
    const nx = k + 1 < n ? riprapAt(line, k + 1) : e, corner = Math.abs(e.nx * nx.ny - e.ny * nx.nx) > 0.45, X = k + 1 < n ? line.pts[k * 2 + 2] + nx.nx * R.insideM * ppm : x, Y = k + 1 < n ? line.pts[k * 2 + 3] + nx.ny * R.insideM * ppm : y;
    const bend = Math.abs((x - px) * (Y - py) - (y - py) * (X - px)) / (Math.hypot(X - px, Y - py) || 1) > 0.12, post = last + d >= R.postEveryM * ppm || corner || tail;
    if (post || bend) { run.push([x, y, !post]); last = post ? 0 : last + d; }
  }
  return (line._rails = runs.filter((r) => r.length > 1));
}

// Consultas locales incluso al construir la retícula de los paseantes. El margen cubre
// medio cuerpo, el poste y la semidiagonal de una celda de paseo.
const bins = new Map(), cell = 5 * W.PX_PER_M;
let x0, x1, y0, y1;
let indexed;
function indexRails(lines) {
  indexed = lines;
  bins.clear();
  x0 = y0 = Infinity;
  x1 = y1 = -Infinity;
  const margin = 1.5 * W.PX_PER_M;
  for (const line of lines) for (const run of edgeRails(line)) for (let k = 1; k < run.length; k++) {
    const [x, y] = run[k - 1], [u, v] = run[k], dx = u - x, dy = v - y;
    x0 = Math.min(x0, x - margin, u - margin); x1 = Math.max(x1, x + margin, u + margin);
    y0 = Math.min(y0, y - margin, v - margin); y1 = Math.max(y1, y + margin, v + margin);
    const segment = { x, y, dx, dy, lengthSq: dx * dx + dy * dy || 1 };
    for (let i = Math.floor((Math.min(x, u) - margin) / cell); i <= (Math.max(x, u) + margin) / cell; i++) {
      for (let j = Math.floor((Math.min(y, v) - margin) / cell); j <= (Math.max(y, v) + margin) / cell; j++) {
        const id = i + ":" + j;
        if (!bins.has(id)) bins.set(id, []);
        bins.get(id).push(segment);
      }
    }
  }
}
export function hitsCoastRail(x, y, radiusM) {
  const lines = W.PUNTA?.riprap;
  if (!lines) return false;
  if (indexed !== lines) indexRails(lines);
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const nearby = bins.get(Math.floor(x / cell) + ":" + Math.floor(y / cell));
  if (!nearby) return false;
  const gap = (radiusM + M.rail.postM) * W.PX_PER_M;
  for (const a of nearby) {
    const u = x - a.x, v = y - a.y;
    const k = Math.max(0, Math.min(1, (u * a.dx + v * a.dy) / a.lengthSq));
    if ((u - k * a.dx) ** 2 + (v - k * a.dy) ** 2 < gap * gap) return true;
  }
  return false;
}
