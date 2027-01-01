// LAS PISCINAS: su orilla y su hondura. Las del Balneario traen sus zonas del mundo (`W.PUNTA.pools`: la de niños, baja; el
// lóbulo sur, hondo) y los tanques del Parque Marino son elipses (`world-props.json → scenes.pool`). Perillas: `water.json → ink.pool`.
import WATER from "../assets/water.json" with { type: "json" };
import PROPS from "../assets/world-props.json" with { type: "json" };
import { insideRing } from "./feriaDeck.js";
import { WORLD2D as W } from "../world2d/index.js";

export const POOL = WATER.ink.pool;
const [SHALLOW_M, DEEP_M] = POOL.depthM, ppm = W.PX_PER_M;
let list = null;
export function pools() {
  if (list) return list;
  list = [];
  const own = W.PUNTA?.pools || [], box = (p) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < p.pts.length; i += 2) { x0 = Math.min(x0, p.pts[i]); x1 = Math.max(x1, p.pts[i]); y0 = Math.min(y0, p.pts[i + 1]); y1 = Math.max(y1, p.pts[i + 1]); } return Object.assign(p, { x0, y0, x1, y1 }); };
  const kids = own.filter((p) => p.use === "pool-shallow"), deep = own.filter((p) => p.use === "pool-deep");
  for (const p of own) if (!p.zone) { const small = p.pts.length < 60; list.push(box({ id: p.id, pts: p.pts, rawDepth: (x, y) => (small || kids.some((z) => insideRing(x, y, z.pts)) ? SHALLOW_M : deep.some((z) => insideRing(x, y, z.pts)) ? DEEP_M : (SHALLOW_M + DEEP_M) / 2) })); }
  // La misma transformación coloca la plataforma, la lámina y el vaso 3D.
  const { parts } = PROPS.scenes.pool;
  const w = parts.find(q => q.verb === "pool-water");
  const deck = parts.find(q => q.fill === "$deck");
  for (const lm of W.LANDMARKS) for (const [i, [cx, cy]] of (lm.pools || []).entries()) {
    const s = lm.poolScale || 0.32, a = i % 2 ? 0.18 : -0.14, pts = [], C = Math.cos(a), S = Math.sin(a);
    for (let k = 0; k < 40; k++) { const t = k / 40 * Math.PI * 2, u = Math.cos(t) * w.waterRx * s, v = Math.sin(t) * w.waterRy * s; pts.push(cx + u * C - v * S, cy + u * S + v * C); }
    const radius = s * Math.max(deck.rx, deck.ry);
    list.push(box({
      id: `${lm.id}_${i}`, pts, tank: true, rawDepth: () => DEEP_M,
      deck: { parkId: lm.id, cx, cy, rot: a, scale: s, radius },
    }));
  }
  for (const p of list) p.isle = (W.PUNTA?.islands || []).find((g) => insideRing(g.pts[0], g.pts[1], p.pts));
  return list;
}
export const poolAt = (x, y) => pools().find((p) => x > p.x0 && x < p.x1 && y > p.y0 && y < p.y1 && insideRing(x, y, p.pts) && !(p.isle && insideRing(x, y, p.isle.pts)));
/** La hondura en una retícula de `step` px sobre la piscina, con las zonas fundidas en rampa. */
export function poolDepths(p, step) {
  if (p.grid?.step === step) return p.grid;
  const nx = Math.ceil((p.x1 - p.x0) / step) + 3, ny = Math.ceil((p.y1 - p.y0) / step) + 3, x0 = p.x0 - step, y0 = p.y0 - step; let d = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) d[j * nx + i] = p.rawDepth(x0 + i * step, y0 + j * step);
  for (let pass = 0; pass < Math.round(2.4 * ppm / step) + 2; pass++) { const e = d.slice(); for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i; e[k] = (d[k] * 2 + d[k - 1] + d[k + 1] + d[k - nx] + d[k + nx]) / 6; } d = e; }
  return (p.grid = { step, nx, ny, x0, y0, d });
}
