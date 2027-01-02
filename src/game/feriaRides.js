// LOS JUEGOS VIVOS DE LA FERIA: el movimiento de cada uno (`feriaMotion.js`), que comparten quien lo dibuja y quien se
// monta (`feriaVisit.js`).
import { hash01 } from "../render/c2d/primitives.js";
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import { FACING_OFFSET, contactR } from "./attractionContact.js";
import { PX_PER_M } from "../domain/units.js";
import { WORLD2D as W } from "../world2d/index.js";
import { toWorld } from "./feriaTrip.js";
import { SEATS, advanceMotion, steady } from "./feriaMotion.js";

const { sin, max, min } = Math;
const live = new Map();
/** Un juego del mundo con su forma: su registro, su radio en metros y su marco (px). null si no tiene asientos. */
export function rideAt(A) {
  const spec = FERIA[A.kind], V = spec?.view3d;
  if (!V?.form || !SEATS[V.form]) return null;
  const r = contactR(A), rot = A.ang != null ? A.ang + FACING_OFFSET[spec.facing || "+x"] : 0;
  return { A, V, form: V.form, S: SEATS[V.form], rM: r / PX_PER_M, rot, ride: V.ride };
}
/** Un punto de un juego o de la tarima, [u, v, alto] en METROS de su dibujo, en el mundo: [x px, y px, alto m]. Para las tomas de una grabación. */
export function spotOn(id, [u, v, h = 0]) {
  const A = W.ATTRACTIONS?.find((a) => a.id === id); if (!A) return null;
  const spec = FERIA[A.kind], [ou, ov] = (spec.view3d?.originK || [0, 0]).map((k) => k * contactR(A) / PX_PER_M);
  return toWorld({ A, rot: A.ang != null ? A.ang + FACING_OFFSET[spec.facing || "+x"] : 0 }, [u + ou, v + ov, h]);
}
const tops = new Map();
/** LA OTRA ESTACIÓN de un juego que lleva a otra parte (`view3d.top`): el mismo juego y el mismo movimiento, con sus propias puertas y su
 *  alto (`it.ride`). null si no tiene. */
export function topOf(A) {
  if (!FERIA[A.kind]?.view3d?.top) return null;
  if (tops.get(A.id)?.of !== A) { const it = { ...A, of: A, station: 1 }, ride = rideAt(A); it.ride = { ...ride, A: it, V: { ...ride.V, ...ride.V.top } }; tops.set(A.id, it); }
  return tops.get(A.id);
}
// La misma fase desde la primera vez que se ve o se oye el juego.
export const phaseOf = (A) => hash01(A.x * 0.013 + A.y * 0.017) * (2 * Math.PI);
/** El estado vivo de un juego, y su avance con el reloj del render: quien va montado lo avanza en su paso (`M.sim`). */
export function motionOf(A, V, t, ph = phaseOf(A)) {
  let M = live.get(A.id);
  if (!M) { live.set(A.id, M = { ...steady(V, t, ph), th: 0.3 * sin(ph), w: 0.4, t }); }
  const dt = max(0, min(0.1, t - M.t)); M.t = t;
  if (!M.sim && dt) advanceMotion(rideAt(A), M, dt);
  return M;
}
export const liveMotion = (A) => live.get(A.id);
/** ¿(x, y) px cae sobre la isla de un juego (`view3d.isle`), con `m` metros de margen? El ráster ahí dice agua: lo que navega
 *  pregunta aquí para no atravesarla. */
export function onIsle(x, y, list, m = 6) {
  for (const A of list) {
    const I = FERIA[A.kind]?.view3d?.isle?.shore; if (!I) continue;
    const { rot } = rideAt(A), c = Math.cos(rot), s = sin(rot), dx = (x - A.x) / PX_PER_M, dy = (y - A.y) / PX_PER_M;
    if (Math.hypot((dx * c + dy * s - I.at[0]) / (I.rM[0] + m), (dy * c - dx * s - I.at[1]) / (I.rM[1] + m)) < 1) return true;
  }
  return false;
}
