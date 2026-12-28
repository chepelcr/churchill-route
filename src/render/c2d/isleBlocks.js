// LOS CUADROS DEL CERRO: una sola retícula para toda la isla, en metros de su marco. Las rayas son siempre las mismas —cada `blockM[0]` a lo
// largo de u y de v, cada `blockM[1]` de alto—, y lo que cambia es cuáles dos se usan según para dónde mira el suelo: lo plano, u y v; una
// pared que mira hacia u, v y el alto; una que mira hacia v, u y el alto. Así ningún cuadro sale torcido ni en astillas, y donde lo plano se
// vuelve pared las rayas siguen derecho. El tono es el del cuadro (`shade`), y entre dos zonas los colores se funden (`melt`).
import { gridOf } from "../isleGrid.js";
import { isleOf, rnd } from "../../domain/isle.js";
import { hypot } from "../../domain/hypot.js";

const { floor, round, abs, max, min } = Math, made = new WeakMap();
export const TOP = 0, WALL_U = 1, WALL_V = 2, WALL_D = 3;   // `WALL_D`: una pared que dobla; las rayas se cuentan a lo largo de ella (v − u), así los cuadros dan la vuelta sin volverse franjas
const hex = (c) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16));
export function blocksOf(V) {
  if (made.has(V)) return made.get(V);
  const I = V.isle, G = isleOf(V), B = I.cellM, { side: W, u: bu, v: bv } = gridOf(I), H = I.blockM[1], raw = new Map(), smooth = new Map();
  const ia = (u) => floor((u - bu) / W + 1e-6), ib = (v) => floor((v - bv) / W + 1e-6), il = (z) => floor(z / H + 1e-6), midU = (a) => bu + (a + 0.5) * W, midV = (b) => bv + (b + 0.5) * W;
  const own = (a, b) => { const k = a * 8000 + b; let r = raw.get(k); if (!r) { const [du, dv] = G.slope(midU(a), midV(b), W);
    // (qué tan parado va se mide adentro del cuadro y no de orilla a orilla: en una hondonada las dos laderas se anulaban, y un paredón salía pintado como
    // si fuera plano, en cuñas de arriba abajo)
    let x = 0, y = 0; for (const e of [-0.25, 0.25]) for (const f of [-0.25, 0.25]) { const g = G.slope(midU(a) + e * W, midV(b) + f * W, B / 2); x += abs(g[0]) / 4; y += abs(g[1]) / 4; }
    const s = hypot(x, y); r = { du, dv, s, c: s < I.wallAt ? TOP : x > y ? WALL_U : WALL_V }; raw.set(k, r); } return r; };
  /** Para dónde mira el cuadro (a, b) de la planta: lo que diga la mayoría de sus vecinos, para que no salga uno suelto. */
  const lean = (a, b) => { const k = a * 8000 + b; let c = smooth.get(k); if (c === undefined) { const n = [0, 0, 0]; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) n[own(a + x, b + y).c] += x || y ? 1 : 2; c = own(a, b).c; if (n[c] < 4) c = n.indexOf(max(...n)); smooth.set(k, c); } return c; };
  /** El tono, 0 a 96, del cuadro donde cae `p` en una cara de clase `c`: el mismo para el terreno y para el marco de un túnel. */
  const shade = (c, p) => floor(97 * (c === TOP ? rnd(ia(p[0]), ib(p[1]), 53) : c === WALL_D ? rnd(floor(kd(p) + 1e-6), il(p[2]), 59) : c === WALL_U ? rnd(ib(p[1]), il(p[2]), 59) : rnd(ia(p[0]), il(p[2]), 61)));
  /** Parte un pedazo por las rayas de su clase: put(pedazo, su centro). */
  const clip = (P, f, up) => { const out = []; P.forEach((a, k) => { const b = P[(k + 1) % P.length], x = f(a) * up, y = f(b) * up; if (x >= 0) out.push(a); if (x * y < 0) out.push(a.map((q, e) => q + (b[e] - q) * x / (x - y))); }); return out; };
  const rule = (P, at, line, put) => { const k = P.map(at), lo = floor(min(...k) + 1e-6), hi = floor(max(...k) - 1e-6); if (hi <= lo) { put(P); return; } for (let n = lo; n <= hi; n++) { const Q = clip(clip(P, (p) => line(p) - n, 1), (p) => line(p) - n - 1, -1); if (Q.length > 2) put(Q); } };
  const kd = (p) => (p[1] - p[0] + I.crag.turnM - bv) / W, ku = (p) => (p[0] - bu) / W, kv = (p) => (p[1] - bv) / W, kz = (p) => p[2] / H;
  const cut = (P, c, put) => { const [x, y] = c === TOP ? [ku, kv] : c === WALL_D ? [kd, kz] : c === WALL_U ? [kv, kz] : [ku, kz]; rule(P, x, x, (Q) => rule(Q, y, y, (T) => put(T, [0, 1, 2].map((e) => T.reduce((s, p) => s + p[e], 0) / T.length)))); };
  const facing = (n) => (abs(n[2]) > 0.72 ? TOP : abs(n[0]) > abs(n[1]) ? WALL_U : WALL_V);
  /** Varias tintas en una: [[tinta, peso], …]. */
  const mixed = new Map(), melt = (list) => { if (list.length === 1) return list[0][0]; const k = list.map((x) => x.join()).join("|"); let c = mixed.get(k); if (!c) { const all = list.reduce((s, x) => s + x[1], 0), sum = [0, 0, 0]; for (const [ink, w] of list) hex(ink).forEach((x, e) => { sum[e] += x * w / all; }); c = "#" + sum.map((x) => round(x).toString(16).padStart(2, "0")).join(""); mixed.set(k, c); } return c; };
  const res = { W, H, ia, ib, il, midU, midV, own, lean, shade, cut, facing, melt, rule, kz }; made.set(V, res); return res;
}
