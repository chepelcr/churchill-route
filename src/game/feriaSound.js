// QUÉ JUEGOS SE OYEN DESDE DONDE UNO ESTÁ: los más cercanos, cada uno por su distancia, y el que uno va montado entero, con los
// demás más bajitos. La montaña rusa se oye desde donde va el TREN, así que pasa zumbando. A pie y al volante.
import { cabinAt, toIsleM } from "./cableway.js";
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import AUDIO from "../assets/audio.json" with { type: "json" };
import { WORLD2D as W } from "../world2d/index.js";
import { PX_PER_M as ppm } from "../domain/units.js";
import { liveMotion, motionOf, rideAt } from "./feriaRides.js";
import { trainCar, tucaLog } from "./feriaMotion.js";
import { rideSound } from "./rideSounds.js";
import { isleVoices } from "./isleSound.js";
import { isleLevel, onIsle } from "./isleWalk.js";
import { nightLevel } from "./daynight.js";
import { sfx } from "./audio.js";

// el mismo reloj con que se pintan los animales
const ears = {}, isleClock = () => performance.now() / 1000;
/** LA ISLA, desde quien oye —a pie o en el tren—: suelta los sonidos de sus parlantes y devuelve cuánto se oye el DJ (0..1). */
export function isleSounds(p, dt, aboard = null) {
  let ear = null;
  const A = aboard && (W.ATTRACTIONS || []).find((a) => a.id === aboard);
  const ride = A && rideAt(A), M = A && liveMotion(A);
  if (ride?.form === "coaster" && M) {
    const q = trainCar(ride.V, M, (M.mine ?? 0) + 1).p;
    if (q[1] > ride.V.isle.cliff.v) ear = q;
  } else if (ride?.V.line && M) {
    const q = toIsleM(ride.V, cabinAt(ride.V, M, (M.mine ?? 0) >> 1).p);
    if (q[2] > 3) ear = q;
  } else if (ride?.form === "flume" && M) {
    const [u, v] = FERIA.iriria.view3d.isle.flume.at, [x, y, z] = tucaLog(ride.V, M).p;
    ear = [u - y, v + x, z];
  } else if (!A && p.onIsle !== false) {
    const q = onIsle(p.x, p.y);
    if (q) ear = [...q, p.isleZ == null ? 0 : p.isleZ - isleLevel()];
  }
  const { dj, list, calls } = isleVoices(ear, nightLevel(), dt, ears, isleClock(), A ? AUDIO.voices.isle.aboardK : 1); sfx.isle(list); for (const [cue, k] of calls) sfx.playAt(cue, k); return dj;
}

const CFG = AUDIO.voices.rides, memory = new Map();
let water = 0;
/** A cuántos metros le pasa el tren a quien oye: hasta el carro más cercano, contando la altura (un túnel abajo no es al lado). */
function trainAway(A, ride, M, p) {
  const c = Math.cos(ride.rot), s = Math.sin(ride.rot); let best = Infinity;
  for (let i = 0; i <= (ride.V.cars ?? 0); i++) { const [u, v, z] = (ride.form === "flume" ? tucaLog(ride.V, M) : trainCar(ride.V, M, i)).p; best = Math.min(best, Math.hypot(A.x + (u * c - v * s) * ppm - p.x, A.y + (u * s + v * c) * ppm - p.y, (z - (p.up || 0) - 1.6) * ppm) / ppm); }
  return best;
}
/** Un cuadro: `p` quien oye (px, y `up` metros sobre el tablado), `aboard` el id del juego en que va montado. */
export function feriaSounds(p, dt, aboard = null, frameTime) {
  const near = [];
  const mounted = aboard && W.ATTRACTIONS.find((a) => a.id === aboard);
  const open = mounted && !CFG.forms[rideAt(mounted)?.form]?.quiet;
  let fall = 0;
  for (const A of W.ATTRACTIONS || []) {
    const V = FERIA[A.kind]?.view3d;
    // El tren puede pasar junto al oyente a más de 160 m de la estación.
    if (!V?.ride) continue;
    const radius = CFG.forms[V.form]?.reachM ?? CFG.reachM;
    if (A !== mounted && Math.hypot(A.x - p.x, A.y - p.y) > (radius + 80 + (V.spreadM || 0)) * ppm) continue;
    const ride = rideAt(A), K = CFG.forms[ride?.form]; if (!K) continue;
    // Fuera de cámara el tren sigue su marcha. Con el mismo tiempo del render,
    // motionOf lo avanza una sola vez aunque haya varios pasos de física.
    const M = V.coaster && frameTime != null ? motionOf(A, V, frameTime) : liveMotion(A);
    if (!M) continue;
    let d = Math.hypot(A.x - p.x, A.y - p.y) / ppm - ride.rM;
    if (ride.V.coaster) d = A === mounted ? 0 : trainAway(A, ride, M, p);
    // la cascada, con la voz de la fuente: quien va en el tren la oye venir, le pasa al lado y la deja atrás
    if (ride.V.isle) {
      const F = [ride.V.isle.spring.at[0], ride.V.isle.cliff.v - ride.V.isle.fall.outM], c = Math.cos(ride.rot), s = Math.sin(ride.rot), q = A.id === aboard ? trainCar(ride.V, M, 0).p : null;
      const away = q ? Math.hypot(q[0] - F[0], q[1] - F[1], q[2] - 2) : Math.hypot(A.x + (F[0] * c - F[1] * s) * ppm - p.x, A.y + (F[0] * s + F[1] * c) * ppm - p.y) / ppm;
      fall = Math.max(0, 1 - away / CFG.fallM) ** 2 * CFG.fallTop[aboard ? 1 : 0];
    }
    const reach = radius, near1 = K.nearM ?? CFG.nearM;
    const level = A.id === aboard ? 1 : Math.max(0, Math.min(1, (reach - d) / (reach - near1))) ** 2 * (open ? CFG.othersK : K.nearK ?? CFG.nearK);
    if (!memory.has(A.id)) memory.set(A.id, {});
    // EL TONO DE LO QUE PASA: más agudo mientras se acerca, más grave al alejarse (`passK` por cada m/s)
    const mem = memory.get(A.id), rate = dt > 0 && mem.d != null ? Math.max(-25, Math.min(25, (d - mem.d) / dt)) : 0; mem.d = d;
    mem.bend = (mem.bend ?? 1) + ((K.passK && A.id !== aboard ? 1 - rate * K.passK : 1) - (mem.bend ?? 1)) * (1 - Math.exp(-dt * 8));
    // la cuenta corre aunque no se alcance a oír: al acercarse no suenan de golpe los golpes atrasados
    const S = rideSound(ride, M, memory.get(A.id), K);
    if (S) S.bend = mem.bend;
    if (level > 0.004) near.push({ id: A.id, form: ride.form, level, S });
  }
  const heard = water > 0; water += (fall - water) * (1 - Math.exp(-dt / CFG.fallEaseS[aboard ? 1 : 0])); if (fall === 0 && water < 0.002) water = 0;
  if (water > 0 || heard) sfx.fountain(water);
  near.sort((a, b) => Number(b.id === aboard) - Number(a.id === aboard) || b.level - a.level);
  sfx.rides(near.slice(0, CFG.voices));
}
