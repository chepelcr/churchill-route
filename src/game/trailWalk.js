// EL RESTO DE LA SALIDA — hay juegos cuya puerta da a un sendero de la isla (el puente de la montaña rusa, el muelle de la Tuca Loca).
// Al bajarse uno sigue caminando solo por él, delante de los demás, hasta donde el sendero se junta con los otros. Mientras tanto la
// cámara se le acomoda atrás. El pasillo es parte de la salida, con su portón al final (`domain/isleExits.js`): la perilla manda al llegar.
// Qué sendero es: `feriaAssets.json → <juego>.view3d` (`gates.trail`, `landing.bridge.isle.trail`); perillas, `$rides.trail`.
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import { PX_PER_M as ppm } from "../domain/units.js";
import { isleOf } from "../domain/isle.js";
import { fromIsle, toIsle } from "./isleWalk.js";

const K = FERIA.$rides.trail, { hypot, atan2, sin, cos, min, max, exp } = Math;
const turn = (a, b) => atan2(sin(b - a), cos(b - a));

export function startTrail(walk, id, lookedS = 9) {
  const rows = isleOf(FERIA.iriria.view3d).trails.find((t) => t.id === id).rows.map((r) => r.p);
  walk.vx = cos(walk.actor.ang) * K.walkMS * ppm; walk.vy = sin(walk.actor.ang) * K.walkMS * ppm;   // sin frenar en el empalme
  walk.trail = { rows, i: 0, turn: 0, stuckS: 0, was: null }; walk.lookedS = lookedS;
}
/** Un paso: hacia dónde y a qué velocidad, o null si ya llegó. */
export function followTrail(walk, dt) {
  const T = walk.trail, { actor } = walk, p = toIsle(actor.x, actor.y), last = T.rows.length - 1, far = (i) => hypot(T.rows[i][0] - p[0], T.rows[i][1] - p[1]);
  while (T.i < last && far(T.i + 1) <= far(T.i)) T.i++;
  // topado con alguien o con algo: al rato sigue por el puro medio del sendero, que siempre pasa
  T.stuckS = T.was && hypot(p[0] - T.was[0], p[1] - T.was[1]) < K.walkMS * dt * 0.1 ? T.stuckS + dt : 0; T.was = p;
  if (T.i === last && far(last) < 0.45) { walk.trail = null; return null; }
  const to = fromIsle(...T.rows[min(last, T.i + K.aheadRows)]), direction = atan2(to[1] - actor.y, to[0] - actor.x);
  if (T.stuckS > K.stuckS) { const l = hypot(to[0] - actor.x, to[1] - actor.y) || 1, go = K.walkMS * ppm * dt; actor.x += (to[0] - actor.x) / l * go; actor.y += (to[1] - actor.y) / l * go; T.stuckS = K.stuckS; T.was = null; }
  if ((walk.lookedS ?? 9) > K.lookS) {
    const v = max(-K.turnRS, min(K.turnRS, turn(walk.lookYaw, direction) * K.turnK)); T.turn += (v - T.turn) * (1 - exp(-dt * 4)); walk.lookYaw += T.turn * dt;
  } else T.turn = 0;
  return { direction, speedMS: K.walkMS };
}
