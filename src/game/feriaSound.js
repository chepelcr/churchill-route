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
// Trabajar en el marco de quien escucha. A bordo se oye el propio asiento
// centrado. A pie se sigue el vagón, la tuca o la góndola que pasa más cerca.
function source(ride, M, p, aboard) {
  const { A, V, rot, form } = ride, c = Math.cos(rot), s = Math.sin(rot);
  const x = (A.x - p.x) / ppm, y = (A.y - p.y) / ppm, z = (p.up || 0) + 1.6;
  let dx = x, dy = y, d = Math.max(0, Math.hypot(x, y) - ride.rM), vault = 0, closing = 0;
  if (V.coaster) d = Infinity;
  const at = ({ p: [u, v, h], f }) => {
    const a = x + u * c - v * s, b = y + u * s + v * c;
    const dist = Math.hypot(a, b, h - z);
    if (dist >= d) return;
    dx = a; dy = b; d = dist;
    if (form !== "coaster") return;
    // Velocidad radial del vagón. No depende de cuántos pasos de física
    // se hagan entre dos cuadros, ni de un cambio de vagón o de cámara.
    const radial = a * (f[0] * c - f[1] * s) + b * (f[0] * s + f[1] * c) + (h - z) * f[2];
    closing = -(M.v || 0) * radial / Math.max(3, d);
    const H = V.isle.hollow, r = Math.hypot((u - H.at[0]) / H.rM[0], (v - H.at[1]) / H.rM[1]);
    vault = h < H.floorM + H.wallM ? Math.min(1, Math.max(0, (1.05 - r) / 0.24)) : 0;
  };
  if (form === "coaster") {
    if (aboard) at(trainCar(V, M, (M.mine ?? 0) + 1));
    else for (let i = 0; i <= V.cars; i++) at(trainCar(V, M, i));
  } else if (form === "flume") at(tucaLog(V, M));
  else if (V.line && !aboard) for (let i = 0; i < V.line.cabins; i++) at(cabinAt(V, M, i));
  if (aboard) return { d: 0, pan: 0, closing: 0, vault };
  const yaw = p.yaw ?? -Math.PI / 2;
  const side = dy * Math.cos(yaw) - dx * Math.sin(yaw);
  return { d, pan: CFG.panK * side / Math.hypot(dx, dy, 4), closing, vault };
}
/** Mezcla los juegos y devuelve el factor de volumen del DJ.
 * `p` lleva la posición en px, `up` en metros sobre el tablado y `yaw` en radianes. */
export function feriaSounds(p, dt, aboard = null, frameTime) {
  const near = [];
  const mounted = aboard && W.ATTRACTIONS.find((a) => a.id === aboard);
  const open = mounted && !CFG.forms[rideAt(mounted)?.form]?.quiet;
  let fall = 0;
  for (const A of W.ATTRACTIONS || []) {
    const V = FERIA[A.kind]?.view3d;
    // El tren puede pasar junto al oyente a más de 160 m de la estación.
    if (!V?.ride) continue;
    const K = CFG.forms[V.form]; if (!K) continue;
    const radius = K.reachM ?? CFG.reachM;
    if (A !== mounted && Math.hypot(A.x - p.x, A.y - p.y) > ((K.farM ?? radius) + 80 + (V.spreadM || 0)) * ppm) continue;
    const ride = rideAt(A); if (!ride) continue;
    // Fuera de cámara el tren sigue su marcha. Con el mismo tiempo del render,
    // motionOf lo avanza una sola vez aunque haya varios pasos de física.
    const M = frameTime != null ? motionOf(A, V, frameTime) : liveMotion(A);
    if (!M) continue;
    const { d, pan, closing, vault } = source(ride, M, p, A === mounted);
    // la cascada, con la voz de la fuente: quien va en el tren la oye venir, le pasa al lado y la deja atrás
    if (ride.V.isle) {
      const F = [ride.V.isle.spring.at[0], ride.V.isle.cliff.v - ride.V.isle.fall.outM], c = Math.cos(ride.rot), s = Math.sin(ride.rot), q = A.id === aboard ? trainCar(ride.V, M, (M.mine ?? 0) + 1).p : null;
      const away = q ? Math.hypot(q[0] - F[0], q[1] - F[1], q[2] - 2) : Math.hypot(A.x + (F[0] * c - F[1] * s) * ppm - p.x, A.y + (F[0] * s + F[1] * c) * ppm - p.y) / ppm;
      fall = Math.max(0, 1 - away / CFG.fallM) ** 2 * CFG.fallTop[aboard ? 1 : 0];
    }
    const near1 = K.nearM ?? CFG.nearM;
    const falloff = (reach) => Math.max(0, Math.min(1, (reach - d) / (reach - near1))) ** 2;
    // A lo lejos persiste la rodadura grave. Al acercarse se abre el filtro.
    const body = K.farM ? 0.82 * falloff(radius) + 0.18 * falloff(K.farM) : falloff(radius);
    const level = A === mounted ? 1 : body * (open ? CFG.othersK : K.nearK ?? CFG.nearK);
    if (!memory.has(A.id)) memory.set(A.id, {});
    const mem = memory.get(A.id);
    const bend = 1 + closing * (K.passK ?? 0);
    mem.bend = (mem.bend ?? 1) + (bend - (mem.bend ?? 1)) * (1 - Math.exp(-dt * 8));
    // la cuenta corre aunque no se alcance a oír: al acercarse no suenan de golpe los golpes atrasados
    const S = rideSound(ride, M, mem, K);
    if (S) S.bend = mem.bend;
    if (S && level > 0.004 && (S.drive || S.air || S.roll || S.rub || S.cues.length)) {
      near.push({ id: A.id, form: ride.form, level, pan, vault, distance: Math.min(1, d / radius), S });
    }
  }
  const heard = water > 0; water += (fall - water) * (1 - Math.exp(-dt / CFG.fallEaseS[aboard ? 1 : 0])); if (fall === 0 && water < 0.002) water = 0;
  if (water > 0 || heard) sfx.fountain(water);
  near.sort((a, b) => Number(b.id === aboard) - Number(a.id === aboard) || b.level - a.level);
  const audible = near.slice(0, CFG.voices);
  sfx.rides(audible);
  // Hacerle campo al juego sin cambiar la distancia musical ni los controles.
  let strong = 0;
  for (const { form, level, S } of audible) {
    if (!CFG.forms[form].quiet) strong = Math.max(strong, level * Math.max(S.air, S.roll, S.drive));
  }
  return 1 - CFG.djDuck * strong * sfx.sfxVolume;
}
