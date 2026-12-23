// LOS JUEGOS VIVOS DE LA FERIA: el movimiento de cada uno (`feriaMotion.js`), que comparten quien lo dibuja y quien se
// monta (`feriaVisit.js`).
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import { FACING_OFFSET, contactR } from "./attractionContact.js";
import { PX_PER_M } from "../domain/units.js";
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
/** El estado vivo de un juego, y su avance con el reloj del render: quien va montado lo avanza en su paso (`M.sim`). */
export function motionOf(A, V, t, ph) {
  let M = live.get(A.id);
  if (!M) { live.set(A.id, M = { ...steady(V, t, ph), th: 0.3 * sin(ph), w: 0.4, t }); }
  const dt = max(0, min(0.1, t - M.t)); M.t = t;
  if (!M.sim && dt) advanceMotion(rideAt(A), M, dt);
  return M;
}
export const liveMotion = (A) => live.get(A.id);
