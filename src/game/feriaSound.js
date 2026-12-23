// QUÉ JUEGOS SE OYEN DESDE DONDE UNO ESTÁ: los más cercanos, cada uno por su distancia, y el que uno va montado entero, con los
// demás más bajitos. La montaña rusa se oye desde donde va el TREN, así que pasa zumbando. A pie y al volante.
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import AUDIO from "../assets/audio.json" with { type: "json" };
import { WORLD2D as W } from "../world2d/index.js";
import { PX_PER_M as ppm } from "../domain/units.js";
import { liveMotion, rideAt } from "./feriaRides.js";
import { trainCar } from "./feriaMotion.js";
import { rideSound } from "./rideSounds.js";
import { isleVoices } from "./isleSound.js";
import { isleLevel, onIsle } from "./isleWalk.js";
import { nightLevel } from "./daynight.js";
import { sfx } from "./audio.js";

// el mismo reloj con que se pintan los animales
const ears = {}, isleClock = () => performance.now() / 1000;
/** LA ISLA, desde quien oye —a pie o en el tren—: suelta los sonidos de sus parlantes y devuelve cuánto se oye el DJ (0..1). */
export function isleSounds(p, dt, aboard = null) {
  let ear = null; const A = aboard && (W.ATTRACTIONS || []).find((a) => a.id === aboard);
  if (A) { const ride = rideAt(A); if (ride?.form === "coaster") { const q = trainCar(ride.V, liveMotion(A), 1).p; if (q[1] > ride.V.isle.cliff.v) ear = q; } }
  else if (p.isleZ != null || p.onIsle !== false) { const q = onIsle(p.x, p.y); if (q) ear = [...q, (p.isleZ ?? isleLevel()) - isleLevel()]; }
  const { dj, list, calls } = isleVoices(ear, nightLevel(), dt, ears, isleClock()); sfx.isle(list); for (const [cue, k] of calls) sfx.playAt(cue, k); return dj;
}

const CFG = AUDIO.voices.rides, memory = new Map();
let falling = false;
/** Un cuadro: `p` quien oye (px), `aboard` el id del juego en que va montado. */
export function feriaSounds(p, aboard = null) {
  const near = [];
  let fall = 0;
  for (const A of W.ATTRACTIONS || []) {
    if (!FERIA[A.kind]?.view3d?.ride || Math.hypot(A.x - p.x, A.y - p.y) > (CFG.reachM + 80) * ppm) continue;
    const ride = rideAt(A), M = liveMotion(A), K = CFG.forms[ride.form]; if (!M || !K) continue;
    let d = Math.hypot(A.x - p.x, A.y - p.y) / ppm - ride.rM;
    if (ride.form === "coaster") { const [u, v, z] = trainCar(ride.V, M, 1).p, c = Math.cos(ride.rot), s = Math.sin(ride.rot); d = Math.hypot(A.x + (u * c - v * s) * ppm - p.x, A.y + (u * s + v * c) * ppm - p.y, (z - 1.6) * ppm) / ppm; }
    // la cascada, con la voz de la fuente: quien va en el tren la oye venir, le pasa al lado y la deja atrás
    if (ride.V.isle) {
      const F = [ride.V.isle.spring.at[0], ride.V.isle.cliff.v - ride.V.isle.fall.outM], c = Math.cos(ride.rot), s = Math.sin(ride.rot), q = A.id === aboard ? trainCar(ride.V, M, 0).p : null;
      const away = q ? Math.hypot(q[0] - F[0], q[1] - F[1], q[2] - 2) : Math.hypot(A.x + (F[0] * c - F[1] * s) * ppm - p.x, A.y + (F[0] * s + F[1] * c) * ppm - p.y) / ppm;
      fall = Math.max(0, 1 - away / CFG.fallM) ** 1.5;
    }
    const level = A.id === aboard ? 1 : Math.max(0, Math.min(1, (CFG.reachM - d) / (CFG.reachM - CFG.nearM))) ** 2 * (aboard ? CFG.othersK : CFG.nearK);
    if (!memory.has(A.id)) memory.set(A.id, {});
    // la cuenta corre aunque no se alcance a oír: al acercarse no suenan de golpe los golpes atrasados
    const S = rideSound(ride, M, memory.get(A.id), K);
    if (level > 0.004) near.push({ id: A.id, form: ride.form, level, S });
  }
  if (fall > 0 || falling) sfx.fountain(fall);
  falling = fall > 0;
  near.sort((a, b) => b.level - a.level);
  sfx.rides(near.slice(0, CFG.voices));
}
