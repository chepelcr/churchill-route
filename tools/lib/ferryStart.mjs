// EL ZARPE DE UN FERRY DEL GOLFO — del muelle sale derecho por el eje de su rampa y entra a su ruta con
// UNA sola curva.
//
// `shot-punta-preview.mjs` rehace el arranque de cada ruta cuando corre las rampas al frente del patio:
// `[reposo, punta del tramo recto, ...cola]`. La cola es la línea de OSM, que nace junto al muelle VIEJO,
// al costado y ATRÁS de la punta del tramo recto. Unidas tal cual, la ruta hacía un gancho: el barco salía,
// giraba 130° a un lado para volver hacia la línea y otros 90° al otro para tomarla. En Tambor eran
// 190 px a −129,5°, luego 228 px a +98,3° y luego ≈ −166°.
//
// El arreglo es GEOMETRÍA, no dato: el tramo recto se queda, la cola se corre entera hasta donde termina
// un arco de radio fijo que gira del rumbo de la rampa al de la cola, y la ruta conserva su largo (el paseo
// dura lo mismo). Correrla un poco no cambia nada que se vea: la línea de OSM es un trazo sobre el golfo.
//
// ES IDEMPOTENTE POR CONSTRUCCIÓN: sólo actúa si la cola vuelve atrás de la punta del tramo recto, y lo que
// devuelve ya no vuelve atrás. Correr `world:punta` o `fix-ferry-start` dos veces da la misma ruta.

//: radio del giro al zarpar, en px de mundo (≈ 45 m a 3,125 px/m: un ferry de 50 m no gira en su largo)
export const ARC_R_PX = 140;
//: el paso con el que se muestrea la ruta, el mismo de `service/ferry.py → _resample`
export const STEP_PX = 24;

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const pairs = (flat) => { const out = []; for (let i = 0; i < flat.length; i += 2) out.push([flat[i], flat[i + 1]]); return out; };
const lengthOf = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; };

function truncate(pts, limit) {
  const out = [pts[0]];
  let run = 0;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], seg = Math.hypot(x1 - x0, y1 - y0);
    if (run + seg >= limit) {
      const t = seg ? (limit - run) / seg : 0;
      out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
      return out;
    }
    run += seg; out.push(pts[i]);
  }
  return out;
}

/** ¿La cola de la ruta arranca ATRÁS de la punta del tramo recto? Eso es el gancho. */
export function hasHook(f) {
  const r = f.route || [];
  if (r.length < 8) return false;
  const ux = Math.cos(f.ang), uy = Math.sin(f.ang);
  return (r[4] - r[2]) * ux + (r[5] - r[3]) * uy < 0;
}

//: dónde se mide que el zarpe no se hamaque: los primeros px de la ruta corregida
export const CHECK_PX = 600;
//: un giro menor que esto entre dos tramos es el temblor del remuestreo de OSM, no un giro
export const JITTER_RAD = 0.07;

/** Cuántas veces cambia de lado el giro en los primeros `upto` px, y cuánto gira en total (rad). */
export function turnProfile(pts, upto = CHECK_PX) {
  let run = 0, total = 0, prev = null, last = 0, flips = 0;
  for (let i = 1; i < pts.length && run < upto; i++) {
    const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1];
    run += Math.hypot(dx, dy);
    const h = Math.atan2(dy, dx);
    if (prev !== null) {
      const d = wrap(h - prev);
      total += Math.abs(d);
      if (Math.abs(d) > JITTER_RAD) { const sgn = Math.sign(d); if (last && sgn !== last) flips++; last = sgn; }
    }
    prev = h;
  }
  return { flips, total };
}

// el tramo recto, un arco de radio fijo del rumbo de la rampa al de la cola en `tail[0]`, y la cola corrida
function candidate(P0, P1, A, tail, radiusPx, stepPx) {
  const B = Math.atan2(tail[1][1] - tail[0][1], tail[1][0] - tail[0][0]);
  const turn = wrap(B - A), sgn = turn < 0 ? -1 : 1, sweep = Math.abs(turn);
  // el centro del giro, a un radio de la punta del tramo recto hacia el lado al que dobla
  const cx = P1[0] - Math.sin(A) * sgn * radiusPx, cy = P1[1] + Math.cos(A) * sgn * radiusPx;
  const arc = [], n = Math.max(1, Math.ceil(radiusPx * sweep / stepPx));
  for (let k = 1; k <= n; k++) {
    const th = A + sgn * sweep * k / n;
    arc.push([cx + Math.sin(th) * sgn * radiusPx, cy - Math.cos(th) * sgn * radiusPx]);
  }
  const Q = arc[arc.length - 1], dx = Q[0] - tail[0][0], dy = Q[1] - tail[0][1];
  return [P0, P1, ...arc, ...tail.slice(1).map(([x, y]) => [x + dx, y + dy])];
}

/**
 * La ruta de `f` (plana, px de mundo) con el zarpe limpio. `f.ang` es el eje de la rampa, `route[0]` el
 * reposo y `route[1]` la punta del tramo recto. Sin gancho, devuelve la misma ruta.
 *
 * DÓNDE SE UNE A LA LÍNEA: en el primer punto de la cola que deja un zarpe de UN solo giro. La línea de
 * Playa Naranjo arranca abriéndose 12° hacia un lado y a los 250 px dobla 38° hacia el otro; unida en su
 * primer punto, el ferry se hamacaba. Se prueban los puntos de la cola en orden (hasta `maxSkipPx`) y se
 * queda el primero cuyo zarpe no cambia de lado en `CHECK_PX`; si ninguno, el que menos gira.
 */
export function fixFerryStart(f, { radiusPx = ARC_R_PX, stepPx = STEP_PX, maxSkipPx = 480 } = {}) {
  if (!hasHook(f)) return f.route;
  const pts = pairs(f.route), total = lengthOf(pts);
  const [P0, P1] = pts, tail = pts.slice(2);
  let best = null, bestTurn = Infinity, skipped = 0;
  for (let k = 0; k + 1 < tail.length && skipped <= maxSkipPx; k++) {
    const route = candidate(P0, P1, f.ang, tail.slice(k), radiusPx, stepPx);
    const { flips, total: turned } = turnProfile(route);
    if (flips === 0) { best = route; break; }
    if (turned < bestTurn) { bestTurn = turned; best = route; }
    skipped += Math.hypot(tail[k + 1][0] - tail[k][0], tail[k + 1][1] - tail[k][1]);
  }
  return truncate(best, total).flat().map(Math.round);
}
