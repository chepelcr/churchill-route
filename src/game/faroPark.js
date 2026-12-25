// «CAMINAR EN EL FARO»: el vehículo se va solo a un cajón libre de la bahía del Faro, por la calle, y ahí se baja su chofer.
import { WORLD2D as W } from "../world2d/index.js";
import { SURFACE_ROLE } from "../domain/vocabulary.generated.js";
import { FARO } from "../domain/faro.js";
import { cellAt, centre, makeGrid, nearestCell, route } from "./walkGrid.js";
import { parked, state, traffic } from "./state.js";

const ppm = W.PX_PER_M, K = FARO.park, ROADS = new Set(SURFACE_ROLE.CARRIAGEWAY);
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** El cajón libre más cercano al Faro: `{ x, y, a, in }` (`in`: desde el pasillo). */
export function freeStall() {
  const f = W.landmarkById("faro"), lines = W.PUNTA?.bays?.find((b) => b.id === "bahia_faro")?.stallLines; if (!f || !lines) return null;
  const busy = (x, y) => [...parked, ...traffic].some((c) => !c.dead && Math.hypot(c.x - x, c.y - y) < 1.6 * ppm);
  const all = lines.slice(1).map((b, i) => { const a = lines[i], m = (k) => [(a[k * 2] + b[k * 2]) / 2, (a[k * 2 + 1] + b[k * 2 + 1]) / 2], o = m(0), w = m(1), ang = Math.atan2(w[1] - o[1], w[0] - o[0]); return { x: (o[0] + w[0]) / 2, y: (o[1] + w[1]) / 2, a: ang, in: [o[0] - Math.cos(ang) * K.aisleM * ppm, o[1] - Math.sin(ang) * K.aisleM * ppm] }; });
  // los de las puntas se dejan: ahí la bahía se angosta
  return all.slice(2, -2).filter((q) => !busy(q.x, q.y)).sort((a, b) => Math.hypot(a.x - f.x, a.y - f.y) - Math.hypot(b.x - f.x, b.y - f.y))[0] || null;
}
export function startAutoPark() {
  const p = state.p, spot = freeStall(); if (!spot) return false;
  const pad = 40 * ppm, cell = 1.25 * ppm, x0 = Math.min(p.x, spot.x) - pad, y0 = Math.min(p.y, spot.y) - pad;
  const G = makeGrid({ x0, y0, cols: Math.ceil((Math.abs(p.x - spot.x) + 2 * pad) / cell), rows: Math.ceil((Math.abs(p.y - spot.y) + 2 * pad) / cell), cell }, (x, y) => ROADS.has(W.surfaceAt(x, y)));
  const from = cellAt(G, p.x, p.y), start = G.clear[from] ? from : nearestCell(G, p.x, p.y, 1, 20), end = nearestCell(G, ...spot.in, 1, 8);
  const way = start >= 0 && end >= 0 && route(G, start, end, { clearCells: 1, edgeCost: 3 }); if (!way) return false;
  const pts = [[p.x, p.y], ...way.slice(1), spot.in, [spot.x, spot.y]].filter((q, i, l) => !i || Math.hypot(q[0] - l[i - 1][0], q[1] - l[i - 1][1]) > 1);
  let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  state.autoPark = { pts, i: 1, left: L, top: Math.max(K.speedMS * ppm, L / K.maxS), v: Math.hypot(p.vx || 0, p.vy || 0), spot };
  state.parkOffer = false; state.storyTip = null;
  return true;
}
/** Un cuadro del camino al cajón. Devuelve true mientras maneja; al llegar deja el vehículo quieto y acomodado. */
export function advanceAutoPark(dt) {
  const A = state.autoPark, p = state.p; if (!A) return false;
  // frena al acercarse, y en las curvas afloja
  const aim = A.pts[Math.min(A.i, A.pts.length - 1)], bend = Math.abs(turn(p.a, Math.atan2(aim[1] - p.y, aim[0] - p.x)));
  const want = Math.min(A.top, Math.sqrt(2 * K.brakeMS2 * ppm * Math.max(0.3 * ppm, A.left))) * Math.max(0.35, 1 - bend * 0.55);
  A.v += (want - A.v) * Math.min(1, dt * 3.5);
  let go = A.v * dt; const x = p.x, y = p.y; A.left -= go;
  while (go > 0 && A.i < A.pts.length) { const [tx, ty] = A.pts[A.i], d = Math.hypot(tx - p.x, ty - p.y); if (d <= go) { p.x = tx; p.y = ty; go -= d; A.i++; } else { p.x += (tx - p.x) / d * go; p.y += (ty - p.y) / d * go; go = 0; } }
  const last = A.i >= A.pts.length - 1;
  p.a += turn(p.a, last ? A.spot.a : Math.atan2(aim[1] - y, aim[0] - x)) * (1 - Math.exp(-dt * 7));
  p.vx = (p.x - x) / (dt || 1); p.vy = (p.y - y) / (dt || 1); p.speed = A.v;
  if (A.i < A.pts.length) return true;
  p.a += turn(p.a, A.spot.a) * (1 - Math.exp(-dt * 10));
  if (Math.abs(turn(p.a, A.spot.a)) > 0.03) { p.vx = p.vy = p.speed = 0; return true; }
  Object.assign(p, { a: A.spot.a, vx: 0, vy: 0, speed: 0, drift: 0 }); state.autoPark = null; A.done = true;
  return false;
}
