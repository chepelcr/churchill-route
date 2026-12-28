// LOS CUADROS DEL CERRO. En el suelo la retícula sigue los ejes de la isla.
// En las paredes de los túneles sigue el ancho y el alto de la entrada,
// con la misma medida y los mismos tonos que usa el resto de la montaña.
import { gridOf } from "../isleGrid.js";
import { isleOf, rnd } from "../../domain/isle.js";
import { hypot } from "../../domain/hypot.js";

const { floor, round, abs, max, min } = Math, made = new WeakMap();
export const TOP = 0, WALL_U = 1, WALL_V = 2;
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
  const lean = (a, b) => {
    const k = a * 8000 + b;
    if (!smooth.has(k)) {
      const n = [0, 0, 0], r = own(a, b);
      for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) n[own(a + x, b + y).c] += x || y ? 1 : 2;
      // En un corte muy alto manda su pared. Proyectar desde arriba
      // convertiría un solo bloque de la planta en una tira de varios pisos.
      const c = n[r.c] >= 4 || r.s > I.wallAt * 1.6 ? r.c : n.indexOf(max(...n));
      smooth.set(k, c);
    }
    return smooth.get(k);
  };
  /** El tono, 0 a 96, del cuadro donde cae `p` en una cara de clase `c`: el mismo para el terreno y para el marco de un túnel. */
  const shade = (c, p) => floor(97 * (c === TOP ? rnd(ia(p[0]), ib(p[1]), 53) : c === WALL_U ? rnd(ib(p[1]), il(p[2]), 59) : rnd(ia(p[0]), il(p[2]), 61)));

  const clip = (P, f, up) => { const out = []; P.forEach((a, k) => { const b = P[(k + 1) % P.length], x = f(a) * up, y = f(b) * up; if (x >= 0) out.push(a); if (x * y < 0) out.push(a.map((q, e) => q + (b[e] - q) * x / (x - y))); }); return out; };
  // Cortar antes de dividir por la profundidad. Así las líneas de cada
  // cuadro son planos y dos triángulos vecinos comparten la intersección.
  const rule = (P, at, put, scale = () => 1) => {
    const values = P.map((p) => at(p) / scale(p)), lo = floor(min(...values) + 1e-6), hi = floor(max(...values) - 1e-6);
    if (hi <= lo) return put(P, lo);
    for (let i = lo; i <= hi; i++) {
      const Q = clip(clip(P, (p) => at(p) - i * scale(p), 1), (p) => at(p) - (i + 1) * scale(p), -1);
      if (Q.length > 2) put(Q, i);
    }
  };
  // Continuar las filas del cerro encima del hueco. La cara de referencia
  // es perpendicular al camino, incluso al entrar en diagonal. Proyectar
  // hacia la pendiente desde un punto fijo del acceso evita que las columnas
  // se plieguen con la profundidad. El dibujo no cambia al mover la cámara.
  const wall = (gate) => {
    const o = gate.spot(0, (gate.highM + gate.threshold) / 2, gate.face);
    const [fx, fy] = gate.f;
    const axis = abs(fx) > abs(fy) ? 1 : 0, sign = Math.sign(axis ? fx : -fy);
    const base = o[axis] - (axis ? bv : bu);
    const distance = 1.8 * (gate.highM - gate.threshold);
    const project = (p) => {
      const u = p[0] - o[0], v = p[1] - o[1];
      const k = max(0.5, 1 + (u * fx + v * fy) / distance);
      return [(base * k + sign * (v * fx - u * fy)) / W, (o[2] * k + p[2] - o[2]) / H, k];
    };
    const band = (P, d, put) => rule(P, (p) => p[d], put, (p) => p[5]);
    const paint = (P, put) => {
      const points = P.map((p) => [...p, ...project(p)]);
      band(points, 3, (Q, i) => band(Q, 4, (T, j) => {
        const center = o.slice();
        center[axis] = axis ? midV(i) : midU(i);
        center[2] = (j + 0.5) * H;
        put(T.map((p) => p.slice(0, 3)), center);
      }));
    };
    return { axis, origin: o, project, paint };
  };
  /** Varias tintas en una: [[tinta, peso], …]. */
  const mixed = new Map(), melt = (list) => { if (list.length === 1) return list[0][0]; const k = list.map((x) => x.join()).join("|"); let c = mixed.get(k); if (!c) { const all = list.reduce((s, x) => s + x[1], 0), sum = [0, 0, 0]; for (const [ink, w] of list) hex(ink).forEach((x, e) => { sum[e] += x * w / all; }); c = "#" + sum.map((x) => round(x).toString(16).padStart(2, "0")).join(""); mixed.set(k, c); } return c; };
  const res = { W, H, ia, ib, il, midU, midV, own, lean, shade, wall, melt, rule }; made.set(V, res); return res;
}
