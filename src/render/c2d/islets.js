// LAS ISLAS VERDES CON MURITO: el separador del Paseo y las islitas de las palmas de la explanada. Un murito alrededor y el zacate
// adentro, un poco más abajo que su canto. Medidas y tintas, `materials.json → median.raised` y `punta.palmIsle`.
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import PROPS from "../../assets/world-props.json" with { type: "json" };
import { WORLD2D as W } from "../../world2d/index.js";
import { PX_PER_M } from "../../domain/units.js";
import { state } from "../../game/state.js";
import { asTexture, ctx, hash01 } from "./gfx.js";
import { parallaxOffset } from "./depth.js";
import { queueBodyLike } from "./bodies.js";
import { makeRig } from "./rig3d.js";
import { piece } from "./rigPiece.js";
import { sink3d, sinkAt } from "../sink3d.js";
import { sunShadow, sweptShadow } from "./shadows.js";

const SHADE = PROPS.signs.banca.view3d.shade, HOME = { p: [0, 0, 0], f: [1, 0, 0], s: [0, 1, 0], up: [0, 0, 1] };
const STEP_M = 2.5, CHUNK = 16, CAP = 6, BELOW_M = 0.45;   // el murito sigue por debajo del piso: la calzada va un cordón más abajo

/** La isla sobre el eje `pts` (px) con `halfM` de medio ancho: secciones `{ x, y, n, k }` de punta a punta; `k`, qué tan ancha va (las puntas, redondas). */
export function isletOf(pts, halfM, wallM, ppm = PX_PER_M) {
  const P = []; for (let i = 0; i < pts.length; i += 2) if (!P.length || Math.hypot(pts[i] - P.at(-1)[0], pts[i + 1] - P.at(-1)[1]) > 0.5) P.push([pts[i], pts[i + 1]]);
  const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const L = cum.at(-1), r = halfM * ppm, at = (s) => {
    let i = 1; while (i < P.length - 1 && cum[i] < s) i++;
    const a = P[i - 1], b = P[i], l = cum[i] - cum[i - 1], k = (s - cum[i - 1]) / l; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  };
  const S = []; for (let i = 0; i < CAP; i++) S.push(-r * Math.cos(i / CAP * Math.PI / 2));
  const n = Math.max(1, Math.round(L / (STEP_M * ppm))); for (let i = 0; i <= n; i++) S.push(L * i / n);
  for (let i = CAP - 1; i >= 0; i--) S.push(L + r * Math.cos(i / CAP * Math.PI / 2));
  const rows = S.map((s) => {
    const [x, y] = at(s), a = at(Math.max(0, Math.min(L, s) - 4)), b = at(Math.min(L, Math.max(0, s) + 4)), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, over = s < 0 ? s : s > L ? s - L : 0;
    const width = (R) => Math.sqrt(Math.max(0, R * R - over * over)), w = width(r), q = r - wallM * ppm;
    return { x, y, n: [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], w, in: Math.abs(over) < q ? width(q) : 0, on: Math.abs(over) <= q };
  });
  const box = [Infinity, Infinity, -Infinity, -Infinity]; for (const q of rows) { box[0] = Math.min(box[0], q.x - r); box[1] = Math.min(box[1], q.y - r); box[2] = Math.max(box[2], q.x + r); box[3] = Math.max(box[3], q.y + r); }
  const side = (key, rs) => [...rs.map((q) => [q.x + q.n[0] * q[key], q.y + q.n[1] * q[key]]), ...rs.map((q) => [q.x - q.n[0] * q[key], q.y - q.n[1] * q[key]]).reverse()];
  return { rows, box, outer: side("w", rows), inner: side("in", rows.filter((q) => q.on)), id: `${Math.round(pts[0])}:${Math.round(pts[1])}:${Math.round(L)}` };
}

const fill = (pts, ink, lift) => { ctx.fillStyle = ink; ctx.beginPath(); pts.forEach((p, i) => { const q = lift ? lift(p) : p; i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); ctx.closePath(); ctx.fill(); };

// un trozo de la isla, en metros alrededor de su centro
function solid(R, rows, X, Y, K, ppm, seed) {
  const at = (q, w, h) => [(q.x + q.n[0] * w - X) / ppm, (q.y + q.n[1] * w - Y) / ppm, h], H = K.hM, G = H - K.sinkM, side = K.side, rim = K.rim;
  for (let i = 0; i + 1 < rows.length; i++) {
    const a = rows[i], b = rows[i + 1];
    for (const e of [1, -1]) {
      R.poly([at(a, a.w * e, -BELOW_M), at(b, b.w * e, -BELOW_M), at(b, b.w * e, H), at(a, a.w * e, H)], side);
      R.poly([at(a, a.w * e, H), at(b, b.w * e, H), at(b, b.in * e, H), at(a, a.in * e, H)], rim);
      R.poly([at(a, a.in * e, H), at(b, b.in * e, H), at(b, b.in * e, G - 0.02), at(a, a.in * e, G - 0.02)], side);
    }
    if (!a.in && !b.in) continue;
    R.poly([at(a, a.in, G), at(b, b.in, G), at(b, -b.in, G), at(a, -a.in, G)], K.grass[(i + seed) % 2]);
    // matitas de zacate, regadas
    for (let j = 0; j < K.tufts; j++) {
      const s = seed + i * 9.7 + j * 3.3, k = hash01(s), w = (a.in + (b.in - a.in) * k) * 0.86 * (hash01(s + 1) * 2 - 1), q = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, n: a.n }, [u, v] = at(q, w, 0);
      for (let t = 0; t < 4; t++) { const g = t * 1.7 + s, c = Math.cos(g), z = Math.sin(g), h = K.tuftM * (0.6 + hash01(s + t) * 0.6); R.poly([[u - z * 0.05, v + c * 0.05, G], [u + z * 0.05, v - c * 0.05, G], [u + c * h * 0.4, v + z * h * 0.4, G + h]], K.blades[t % K.blades.length]); }
    }
  }
}
/** Pinta la isla: levantada con el pinhole en el lienzo, o como pieza donde va en 3D. `flat`: sólo su mancha en el suelo (el terreno de lejos). */
export function drawIslet(I, K, view, flat = false, ppm = PX_PER_M) {
  const [x0, y0, x1, y1] = I.box, m = 12; if (x1 + m < view.x0 || x0 - m > view.x1 || y1 + m < view.y0 || y0 - m > view.y1) return;
  if (flat || asTexture()) { fill(I.outer, K.rim); fill(I.inner, K.grass[0]); return; }
  if (!sink3d()) {
    const sun = sunShadow(K.hM);
    if (sun.alpha > 0) { ctx.fillStyle = `rgba(20,26,30,${0.4 * sun.alpha})`; ctx.fill(sweptShadow(new Path2D(), I.outer, sun.dx, sun.dy, true)); }
  }
  const mid = I.rows[I.rows.length >> 1];
  if (!sinkAt(mid.x, mid.y)) {
    const lift = (h) => ([x, y]) => { const o = parallaxOffset(state.cam, x, y, h, ppm); return [x + o.dx, y + o.dy]; };
    for (const f of [0, 0.35, 0.7]) fill(I.outer, K.side, lift(K.hM * f));
    fill(I.outer, K.rim, lift(K.hM)); fill(I.inner, K.grass[0], lift(K.hM - K.sinkM)); return;
  }
  for (let i = 0; i + 1 < I.rows.length; i += CHUNK) {
    const rows = I.rows.slice(i, i + CHUNK + 1), c = rows[rows.length >> 1], r = CHUNK * STEP_M * ppm;
    if (c.x + r < view.x0 || c.x - r > view.x1 || c.y + r < view.y0 || c.y - r > view.y1) continue;
    queueBodyLike({ x: c.x, y: c.y, paint: () => { const R = makeRig(ctx, c.x, c.y, 0, ppm, state.cam, "cam", SHADE, K.hM); piece(R, `isla:${I.id}:${i}`, HOME, (R) => R.at(K.hM, () => solid(R, rows, c.x, c.y, K, ppm, i))); R.flush(); } });
  }
}

const PI = MATERIALS.punta.palmIsle; let isles = null;
/** Las islitas de la explanada (`punta.palmIsles`, `tools/emit_palm_isles.py`). */
export function palmIsles() {
  const Q = W.PUNTA?.palmIsles; if (!Q) return [];
  if (isles?.of === Q) return isles.list;
  const ppm = PX_PER_M, half = (Q.lenM - Q.wideM) / 2 * ppm;
  return (isles = { of: Q, list: Q.isles.map((o) => { const c = Math.cos(o.ang) * half, s = Math.sin(o.ang) * half; return isletOf([o.x - c, o.y - s, o.x + c, o.y + s], Q.wideM / 2, PI.wallM); }) }).list;
}
export const drawPalmIsles = (view) => { for (const I of palmIsles()) drawIslet(I, PI, view); };
