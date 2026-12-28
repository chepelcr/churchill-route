// CÓMO SUENA CADA JUEGO DE LA FERIA. Sale de su MOVIMIENTO (`feriaMotion.js`), no de un reloj aparte: la cadena de la montaña
// rusa hace «clac» cada tantos metros de subida, el viento crece con la velocidad del brazo del martillo, y todo calla cuando el
// juego está parado. Puro: `rideSound` dice cuánto suenan el motor, el viento y el rodar, y qué golpes caen en este cuadro.
// Cuánto, a qué tono y con qué golpes, en `audio.json → voices.rides`; quien lo toca es `audio.js → rides`.
import { hash01 } from "../render/c2d/primitives.js";
import { coasterState, coasterTrack } from "./coasterTrack.js";

const TAU = Math.PI * 2, { abs, cos, floor, max, min, sin, sign } = Math;
const unit = (x) => max(0, min(1, x));

/** Lo que cada forma cuenta de sí misma: `drive` (el motor, 0..1), `air` (el viento), `roll`, `rub` (el roce del metal), `pitch` (lo que sube el tono),
 *  `beat` (un contador: cada vez que cambia de entero suena el golpe `K.beat`) y `cue` (golpes sueltos de este cuadro). */
const FORMS = {
  wheel: ({ V, M }) => ({ drive: M.power, air: M.power * 0.6, pitch: M.power, beat: M.spin / TAU * V.cabins }),
  carousel: ({ M }) => ({ drive: M.power, air: 0, roll: M.power, pitch: M.power, beat: M.spin / TAU * 8 }),
  teacups: ({ V, M }) => ({ drive: M.power, air: M.power * 0.5, roll: M.power, pitch: M.power, beat: M.spin / TAU * V.cups * 2 }),
  swings: ({ V, M }) => ({ drive: M.power, air: M.power * (0.75 + 0.25 * sin(M.clock * 0.8)), pitch: M.power, beat: M.spin / TAU * V.chairs / 2 }),
  tagada: ({ V, M }) => ({ drive: M.power, air: M.power * 0.4, roll: M.power, pitch: M.power * (0.7 + 0.3 * sin(M.clock * 0.6)), beat: M.power > 0.3 ? M.clock * V.tilt.speed * 4 : 0 }),
  // el aceite empuja los brazos: el motor canta más agudo cuando los sube
  octopus: ({ V, M }) => ({ drive: M.power, air: M.power * 0.6, pitch: M.power * (0.6 + 0.4 * sin(M.clock * V.lift.speed * TAU * 2)), beat: M.power > 0.3 ? M.clock * V.lift.speed * 2 : 0 }),
  // los péndulos silban por su velocidad, más fuerte abajo, que es donde pasa junto a uno; y crujen en cada vaivén
  hammer: ({ V, M, was }) => {
    const v = unit(abs(M.w) / V.pendulum.cruiseRadS), on = M.want > 0 && !M.over && v > 0.02;
    return { drive: on ? 0.45 + 0.55 * v : v * 0.25, air: v ** 1.6 * (0.72 + 0.28 * cos(M.th)), pitch: v, beat: (M.turns || 0), cue: [was.over === false && M.over && "ride_hiss", swung(M, was) && "ride_creak"] };
  },
  swingboat: ({ V, M, was }) => {
    const v = unit(abs(M.w) / V.pendulum.topRadS), up = M.w * M.th > 0, on = M.want > 0 && (M.held || M.clock % (V.pendulum.onS + V.pendulum.offS) < V.pendulum.onS);
    // el motor se oye esforzarse cuando lo sube; de bajada casi se calla, y lo que se oye es el viento
    return { drive: on ? (up ? 0.65 + 0.35 * v : 0.22) : 0, air: v ** 1.5 * (0.75 + 0.25 * cos(M.th)), pitch: on && up ? 0.35 + 0.65 * v : v * 0.6, beat: 0, cue: [swung(M, was) && "ride_creak"] };
  },
  // los carritos: el zumbido de la malla, que sube con el tuyo, y los topes — el tuyo cuando pega, y los ajenos de vez en cuando
  rink: ({ M, was, mem }) => {
    const mine = M.car ? Math.hypot(M.car.vu, M.car.vv) / 5 : 0.5, n = floor(M.clock / 1.9), other = n !== mem.other && hash01(n * 7.3) > 0.45;
    mem.other = n;
    return { drive: 0.7 + 0.3 * mine, air: 0, roll: 0.4 + 0.6 * mine, pitch: mine, beat: 0, cue: [M.car && M.car.hit > (was.hit || 0) + 0.02 && "ride_bump", other && ["ride_bump", 0.35]] };
  },
  // EL TELEFÉRICO: casi callado; el cable zumba y tac-tac al pasar por cada torre
  cableway: ({ V, M }) => { const v = unit((M.v || 0) / V.line.speedMS); return { drive: v * 0.6, air: v * 0.5, roll: v * 0.6, pitch: v, beat: (M.line || 0) / V.line.postEveryM, cue: [] }; },
  // LA TUCA LOCA: la cadena que la sube, el agua que corre siempre, la caída que chifla y el planazo contra la poza
  flume: ({ V, M, was, mem, K }) => {
    const { lift, top } = coasterState(V, M), v = unit((M.v || 0) / top), T = coasterTrack(V), slope = (T.at(M.s + 2).p[2] - T.at(M.s - 2).p[2]) / 4, up = lift && slope > 0.1 && (M.v || 0) > 0.2;
    if (up) mem.teeth = (mem.teeth || 0) + max(0, M.s - (mem.s ?? M.s)) / K.beatM; mem.s = M.s;
    const hit = M.splash != null && M.splash !== mem.splash && mem.splash !== undefined; mem.splash = M.splash ?? null;
    return { lift: up, drive: up ? 1 : 0.25, air: v ** 1.4, roll: 0.35 + 0.65 * v, pitch: v, beat: up ? mem.teeth : null, cue: [hit && "ride_splash", was.lift && !up && slope > -0.1 && "ride_release"] };
  },
  // LA MONTAÑA RUSA: la cadena la sube diente por diente, y en cada cuesta que sigue vuelve el traca-traca de los dientes que no la
  // dejan devolverse, más lento mientras más se frena; de bajada chifla el viento y se oye el roce de las ruedas en el riel
  coaster: ({ V, M, was, mem, K }) => {
    const { lift, left, top } = coasterState(V, M), v = unit((M.v || 0) / top), moving = (M.v || 0) > 0.2, T = coasterTrack(V), mid = M.s - V.cars * V.coaster.gapM / 2;
    const slope = (T.at(mid + 5).p[2] - T.at(mid - 5).p[2]) / 10, up = !lift && moving && T.loopK(mid) < 0.2 && slope > (was.up ? 0.08 : 0.16), down = unit(-slope * 1.6), braking = !lift && left < 26 && moving;
    mem.teeth = (mem.teeth || 0) + max(0, M.s - (mem.s ?? M.s)) / (lift ? K.beatM : max(K.beatM, (M.v || 0) / K.climbHz)); mem.s = M.s;
    const chain = moving && (lift || up);
    const release = !!was.chain && !chain;
    // Los dos ejes pasan la misma junta separados por la distancia entre
    // ruedas. En la subida domina la cadena. En bajada se oyen los dos golpes.
    const joint = floor(mid / K.jointM), rear = floor((mid - K.axleM) / K.jointM);
    const crossing = moving && !chain && !release && mem.joint != null;
    const frontHit = crossing && joint === mem.joint + 1;
    const rearHit = crossing && rear === mem.rear + 1;
    mem.joint = joint; mem.rear = rear;
    const curve = unit(bendOf(T, mid) * 9);
    const knock = (0.30 + 0.53 * v) * (0.8 + 0.2 * hash01(joint * 13.7));
    const pulse = 0.9 + 0.1 * cos(TAU * mid / V.coaster.gapM);
    return {
      chain, release, chainRate: max(0.66, min(1.65, (M.v || 0) / V.coaster.liftMS)),
      lift, up, drive: lift && moving ? 1 : up ? 0.75 : 0, air: lift ? 0 : up ? v ** 1.5 * 0.5 : v ** 1.3 * (0.6 + 0.5 * down), roll: moving ? pulse * (0.35 + 0.65 * unit(v + down * 0.25)) : 0, pitch: v, beat: lift || up ? mem.teeth : null,
      rub: moving ? v * (0.15 + 0.85 * curve + (braking ? 0.3 : 0)) : 0, braking,
      cue: [release && (was.lift ? "ride_release" : ["ride_hiss", 0.67]), braking && !release && !was.braking && "ride_hiss",
        frontHit && ["ride_joint", knock], rearHit && !frontHit && ["ride_joint", knock * 0.73]],
    };
  },
};
// cuánto dobla la vía ahí (1/m): en la curva las ruedas se arriman al riel y chilla más
const bendOf = (T, s) => { const a = T.at(s - 2.5).f, b = T.at(s + 2.5).f; return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 5; };
const swung = (M, was) => !!was.dir && sign(M.w) !== was.dir && abs(M.th) > 0.35;

/** Un cuadro de sonido de un juego. `mem`: lo que recuerda de un cuadro a otro (uno por juego). null si esa forma no suena. */
export function rideSound({ form, V }, M, mem, K) {
  const f = FORMS[form]; if (!f || !K) return null;
  const was = mem.was || {}, S = f({ V, M, was, mem, K }), cues = (S.cue || []).filter(Boolean).map((c) => (Array.isArray(c) ? c : [c, 1]));
  // Al pasar cada brazo o montura, primero se acerca el aire y luego
  // llega el golpe. El pulso sigue al juego incluso cuando está frenando.
  const beat = S.beat == null ? null : floor(S.beat);
  if (beat != null && !V.coaster && !V.pendulum && M.power > 0) {
    const pass = 0.5 + 0.5 * cos(TAU * S.beat);
    S.air *= 0.62 + 0.38 * pass;
    S.pitch *= 0.94 + 0.06 * pass;
    if (S.roll) S.roll *= 0.8 + 0.2 * pass;
  }
  if (K.beat && beat != null && was.beat != null && beat !== was.beat) cues.push([K.beat, K.beatLevel ?? 1]);
  // las puertas, y el freno de aire cuando queda en su sitio
  const gate = !!(M.gates?.in?.on || M.gates?.out?.on), docked = !!M.docked;
  if (mem.was && gate !== was.gate) cues.push(["ride_gate", 0.8]);
  if (mem.was && docked && !was.docked && form !== "coaster") cues.push(["ride_hiss", 0.7]);
  mem.was = { beat, gate, docked, over: !!M.over, dir: abs(M.w || 0) > 0.02 ? sign(M.w) : was.dir, hit: M.car?.hit, lift: S.lift, up: S.up, chain: S.chain, braking: S.braking };
  return { chainRate: S.chainRate ?? 1, release: !!S.release, drive: unit(S.drive || 0), air: unit(S.air || 0), roll: unit(S.roll || 0), rub: unit(S.rub || 0), pitch: unit(S.pitch || 0), cues };
}
export const RIDE_SOUND_FORMS = Object.freeze(Object.keys(FORMS));
