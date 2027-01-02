// LAS PUERTAS DE UN JUEGO DE LA FERIA — por una se entra y por la otra se sale. Puro: lo leen quien dibuja la puerta
// (`c2d/feriaGates.js`), quien camina hasta ella (`feriaVisit.js`) y el choque (`attractionContact.js`).
//
// `feriaAssets.json → <juego>.view3d.gates`: un juego redondo da el radio de su cerca y el rumbo de cada puerta (`ringM`,
// `inDeg`, `outDeg`); uno con plataforma, pista o estación, cada puerta con su lugar y hacia dónde da (`in`/`out`:
// [u, v, rumbo en grados], en metros).
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };

export const GATE = FERIA.$rides.gate;
const RAD = Math.PI / 180;
const at = (g, k) => {
  const a = (g.ringM ? g[`${k}Deg`] : g[k][2]) * RAD, n = [Math.cos(a), Math.sin(a)];
  return { p: g.ringM ? [n[0] * g.ringM, n[1] * g.ringM] : g[k].slice(0, 2), n, a };
};
/** { in, out }: cada una su punto en el suelo, su normal hacia afuera y su rumbo. null si el juego no tiene. */
export const gatesOf = (V) => V.gates ? { in: at(V.gates, "in"), out: at(V.gates, "out") } : null;
/** El punto a `d` metros de la puerta: positivo afuera, negativo adentro. */
export const beyond = (g, d) => [g.p[0] + g.n[0] * d, g.p[1] + g.n[1] * d];

/** LA CERCA QUE NO ES UN RECTÁNGULO (`gates.yardM`, esquina por esquina): los tramos que se dibujan, abiertos en cada puerta. Donde la cierra
 *  la baranda del tablado (`gates.backAt`: de qué esquina a cuál) no va ninguno. */
export function yardRuns(V) {
  const Y = V.gates.yardM, [from, to] = V.gates.backAt || [Y.length, Y.length], gap = GATE.wM / 2 + GATE.postM, runs = [[Y[0]]];
  Y.forEach((a, i) => {
    const b = Y[(i + 1) % Y.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], at = (t) => [a[0] + d[0] * t, a[1] + d[1] * t];
    if (i >= from && i < to) { if (i === to - 1) runs.push([b]); return; }
    for (const t of ["in", "out"].map((k) => V.gates[k]).filter(([u, v]) => Math.abs((u - a[0]) * d[1] - (v - a[1]) * d[0]) < 0.05).map(([u, v]) => (u - a[0]) * d[0] + (v - a[1]) * d[1]).filter((t) => t > 0 && t < l).sort((p, q) => p - q)) {
      runs.at(-1).push(at(t - gap)); runs.push([at(t + gap)]);
    }
    runs.at(-1).push(b);
  });
  // el último tramo llega a la primera esquina: es el mismo que sale de ella
  runs[0] = [...runs.pop(), ...runs[0].slice(1)];
  return runs;
}

/** El camino por fuera del juego hasta `goal`: en arco si es redondo, doblando las esquinas si es un rectángulo.
 *  `ok(punto)`: si se puede pisar; de los dos lados se toma el que se camina, y si ambos, el más corto. */
export function wayAround(V, rM, from, goal, clearM, ok = () => true) {
  const D = V.gates.rectM || V.deckK?.map((k) => k * rM);
  const ways = [1, -1].map((dir) => {
    const pts = [];
    if (D) {
      const [u0, v0, u1, v1] = [D[0] - clearM, D[1] - clearM, D[2] + clearM, D[3] + clearM];
      const w = u1 - u0, h = v1 - v0, per = 2 * (w + h), corners = [0, w, w + h, 2 * w + h];
      const xy = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
      const s = ([u, v]) => {
        const d = [[Math.abs(v - v0), u - u0], [Math.abs(u - u1), w + v - v0], [Math.abs(v - v1), w + h + u1 - u], [Math.abs(u - u0), 2 * w + h + v1 - v]].sort((a, b) => a[0] - b[0])[0];
        return ((d[1] % per) + per) % per;
      };
      const a = s(from), run = (((s(goal) - a) * dir % per) + per) % per;
      corners.map((c, i) => [(((c - a) * dir % per) + per) % per, xy[i]]).filter(([d]) => d < run).sort((p, q) => p[0] - q[0]).forEach(([, p]) => pts.push(p));
    } else {
      const a = Math.atan2(from[1], from[0]), TAU = Math.PI * 2, run = (((Math.atan2(goal[1], goal[0]) - a) * dir % TAU) + TAU) % TAU;
      const r0 = Math.hypot(...from), R = Math.max(r0, Math.hypot(...goal)), n = Math.ceil(run / 0.15);
      for (let i = 1; i < n; i++) { const q = a + dir * run * i / n, r = r0 + (R - r0) * Math.min(1, i / 3); pts.push([Math.cos(q) * r, Math.sin(q) * r]); }
    }
    pts.push(goal);
    let len = 0, bad = 0, p = from;
    for (const q of pts) {
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(d));
      for (let i = 1; i <= n; i++) if (!ok([p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n])) bad++;
      len += d; p = q;
    }
    return { pts, cost: len + bad * 1000 };
  });
  return ways.sort((a, b) => a.cost - b.cost)[0].pts;
}

// ── LA PLATAFORMA Y SU ESCALERA ──  (`view3d.landing`: `hM` su alto, `edgeM` dónde empieza y `depthM` su fondo, desde el
// centro del juego hacia la puerta; `wM` el largo; `own` si el juego ya trae su piso y sólo hace falta la escalera; 
// si son dos, una a cada lado del juego (`twin`: se sube por una punta y se baja por la otra); `ring` si le da toda la vuelta; `stepM` la grada redonda; `bridge` si se sale por un puente; `doorX` dónde queda la puerta del carro; en `gates`, `outZ` es el alto de la salida si no es el del tablado y `isle`, que sus portones son los de madera de la isla, `c2d/isleGate.js`). La escalera baja derecho hacia cada puerta.
const S = GATE.stairs;
const flights = new WeakMap();
// En el andén la altura de la ruta es continua. Los pies pisan las tablas
// horizontales de stairs() en feriaGates, también en la escalera del puente.
export function gateSteps(V, u, v, h, yaw) {
  if (!V?.landing || V.landing.stepM) return null;
  if (!flights.has(V)) {
    const all = ["in", "out"].map(key => landingOf(V, key));
    if (V.landing.bridge) all.push(bridgeOf(V).up);
    flights.set(V, all.filter(L => L.n > 1));
  }
  for (const L of flights.get(V)) {
    const [a, b] = L.g.n, across = v * a - u * b;
    if (Math.abs((L.twin ? Math.abs(across) - twinV(V) : across - L.x)) > S.wM / 2) continue;
    const index = L.n - .5 + (L.top - u * a - v * b) / S.runM;
    if (index <= 0 || index >= L.n) continue;
    const rise = L.h / L.n, z0 = (V.standZ || 0) + (L.z0 || 0) + (L.key === "out" ? V.gates.outZ || 0 : 0);
    return { index, rise, run: S.runM, offset: z0 + index * rise - h,
      direction: -a * Math.cos(yaw) - b * Math.sin(yaw) };
  }
  return null;
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
/** La de la puerta `key`: su marco y sus medidas. `at(x, r, z)`: un punto a `x` de lado y `r` hacia la puerta. */
export function landingOf(V, key) {
  const L = V.landing, g = gatesOf(V)[key], s = [-g.n[1], g.n[0]], x = dot(g.p, s), at = (a, r, z = 0) => [s[0] * a + g.n[0] * r, s[1] * a + g.n[1] * r, z];
  if (!L) return { key, g, s, x, at, h: 0, top: dot(g.p, g.n), foot: dot(g.p, g.n), n: 0 };
  // `bridge`: de la salida se baja por la escalera del puente, que da a su puerta por un costado
  if (L.bridge && key === "out") { const B = L.bridge, n = Math.ceil(B.hM / S.riseM), top = B.wM / 2 - B.u; return { ...L, g, s, x, at, h: B.hM, top, n, foot: top + (n - 1) * S.runM + 0.12 }; }
  // `twin`: la escalera sale de la punta de la plataforma, de frente a la puerta
  const top = L.twin ? L.wM / 2 : L.edgeM + L.depthM, n = Math.max(1, Math.ceil(L.hM / S.riseM));
  return { ...L, key, g, s, x: L.twin ? s[1] * twinV(V) : x, at, h: L.hM, top, n, foot: top + (n - 1) * S.runM + 0.12 };
}
/** A cuánto del medio va cada una de las dos plataformas. */
export const twinV = (V) => V.landing.edgeM + V.landing.depthM / 2;
/** EL PUENTE DE LA SALIDA: la escalera que sube de la plataforma de atrás, y por dónde se camina, de la puerta para adentro. */
export function bridgeOf(V) {
  const L = V.landing, B = L.bridge, n = Math.ceil((B.hM - L.hM) / S.riseM), top = B.u + B.wM / 2, foot = top + (n - 1) * S.runM + 0.12;
  const at = (x, r, z = 0) => [r, x, z], down = Array.from({ length: n + 1 }, (_, i) => at(B.v, top + (foot - top) * i / n, B.hM + (L.hM - B.hM) * i / n));
  return {
    up: { h: B.hM - L.hM, z0: L.hM, n, top, foot, x: B.v, at, g: { n: [1, 0] } },
    walk: [[B.u, gatesOf(V).out.p[1], B.hM], [B.u, B.v, B.hM], ...down, at(B.v, B.fromU, L.hM), at(L.edgeM + L.laneM, B.fromU, L.hM)],
  };
}
/** ARRIBA DEL PUENTE SE ESCOGE por dónde salir (`bridge.isle`): los portones de cada lado, y el camino hasta el puente colgante de la isla. */
export function forkGates(V) {
  const B = V.landing.bridge, Q = B.isle, up = Math.PI / 2;   // (el de la isla está al final de su puente: `domain/isleExits.js`)
  return [{ key: "back", p: [B.u, Q.backV], n: [0, -1], a: -up, text: Q.back }];
}
export const forkOf = (V) => { const B = V.landing?.bridge; return B?.isle ? { at: [B.u, B.v, B.hM], to: [[B.u, B.isle.toV + 1.1, B.hM - 0.06]] } : null; };
// hasta aquí se entra derecho, para no cruzar por la hoja abierta (que abre hacia adentro)
const GATE_CLEAR = GATE.wM / 2 + 0.55;
/** De la puerta, por fuera, al borde de la plataforma: [u, v, alto]. */
export function climb(V, key, outM, side = 1) {
  const L = landingOf(V, key), r = dot(L.g.p, L.g.n);
  // dos plataformas: de la puerta, en diagonal, a la escalera de la suya (`side`: 1 hacia +v)
  if (L.twin) { const x = side * L.s[1] * twinV(V), q = Math.sign(x) * 0.42; return [L.at(q, r + outM), L.at(q, r - GATE_CLEAR), L.at(x, L.foot + 0.9), L.at(x, L.foot + 0.05), L.at(x, L.top - 0.1, L.h)]; }
  const path = [L.at(L.x, r + outM)];
  if (!L.h || r - 0.6 > L.foot) path.push(L.at(L.x, r - 0.5));
  if (L.h) {
    path.push(L.at(L.x, L.foot + 0.05), L.at(L.x, L.top - 0.1, L.h));
    if (L.own) path.push(L.at(L.x, L.top - 1.1, L.h));
  }
  if (L.bridge && key === "out") path.push(...bridgeOf(V).walk);
  return path;
}
/** DÓNDE ESPERA LA FILA de la puerta de entrada, de la primera persona hacia atrás: a lo largo de la cerca, y doblándose hacia
 *  afuera cada `rowN` personas. Nunca le tapa el paso a la salida. */
export function queueMarks(V, n, ok = () => true, K = {}) {
  const { in: g, out } = gatesOf(V), Q = { ...FERIA.$rides.queue, ...K }, R = V.gates.ringM, s = [-g.n[1], g.n[0]];
  const spot = (dir, c, r) => {
    const d = GATE.wM / 2 + Q.firstM + c * Q.gapM, off = Q.offM + r * Q.rowM;
    if (!R) return [g.p[0] + g.n[0] * off + s[0] * dir * d, g.p[1] + g.n[1] * off + s[1] * dir * d];
    const a = g.a + dir * d / (R + Q.offM); return [Math.cos(a) * (R + off), Math.sin(a) * (R + off)];
  };
  const line = (dir) => {
    const marks = [], free = (p) => ok(p) && Math.hypot(p[0] - out.p[0] - out.n[0], p[1] - out.p[1] - out.n[1]) > Q.clearM;
    let cols = 0; while (cols < Q.rowN && free(spot(dir, cols, 0))) cols++;
    for (let r = 0; cols && r < 8 && marks.length < n; r++) for (let i = 0; i < cols && marks.length < n; i++) { const p = spot(dir, r % 2 ? cols - 1 - i : i, r); if (free(p)) marks.push(p); }
    // cada quien mira al de adelante; el primero, a la puerta
    return marks.map((p, i) => { const q = marks[i - 1] || beyond(g, Q.offM); return [...p, Math.atan2(q[1] - p[1], q[0] - p[0])]; });
  };
  // del lado contrario al de la salida, si cabe
  const far = dot([out.p[0] - g.p[0], out.p[1] - g.p[1]], s) > 0 ? -1 : 1, a = line(far), b = line(-far);
  return a.length >= b.length ? a : b;
}
