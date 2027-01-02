// Ejes del esqueleto en reposo: X al frente, Y arriba, Z a la derecha.
// Sólo se giran articulaciones. El largo de los brazos y la escala de la mano
// los conserva cada personaje, incluso cuando el asiento gira de cabeza.
import { BONES, curlHand, legBox } from "./index.js";

export const WAVE_RATE = 1.65;

const arms = ["R", "L"].map(side => {
  const offset = name => 3 * BONES.indexOf(name + side);
  return { side, sign: side === "R" ? -1 : 1, shoulder: offset("clavicle"),
    upper: offset("upperArm"), lower: offset("lowerArm"), hand: offset("hand") };
});

function turn(rot, i, x, y, z) {
  rot[i] = x;
  rot[i + 1] = y;
  rot[i + 2] = z;
}

const SPINE = 3 * BONES.indexOf("spine"), HEAD = 3 * BONES.indexOf("head");
const ease = x => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

// EL SALUDO. El codo queda abajo, abierto lo justo para que el antebrazo pase por FUERA del pelo (`tools/test-clear-head.mjs`), y la mano a la altura de la cara con la palma al frente: oscila el
// antebrazo, la muñeca llega tarde y el cuerpo se ladea un poquito hacia la mano. `k` va del brazo suelto (0) al saludo (1).
function wave(rot, phase, k = 1) {
  const a = arms[0], beat = phase * WAVE_RATE, sway = Math.sin(beat), late = Math.sin(beat - .75);
  // al subir, primero se dobla el codo y después se abre el brazo: derecho hacia el lado parecía un aspa
  const bend = Math.min(1, k * 1.9), open = Math.max(0, k * 1.25 - .25);
  const to = (i, x, y, z, n = k) => turn(rot, i, rot[i] + (x - rot[i]) * n, rot[i + 1] + (y - rot[i + 1]) * n, rot[i + 2] + (z - rot[i + 2]) * n);
  to(a.shoulder, -.12, 0, 0);
  to(a.upper, -1.24 - .03 * sway, 0, .52, open);
  to(a.lower, -1 + .25 * sway, -1.15, 0, bend);
  to(a.hand, 0, -.05, .24 * late, bend);
  rot[SPINE] += -.035 * k;
  rot[HEAD] += k * (.09 + .025 * late);
  curlHand(rot, "R", .3 - .26 * k);
}

/** SALUDAR COMO ALGUIEN QUE TE ESTABA ESPERANDO: levanta la mano, la mueve unas cuantas veces, la baja y al rato vuelve. */
export const GREET = { cycleS: 6.4, riseS: .75, waveS: 3.1, restRate: 4 };
/** La cara de quien saluda así: se ríe con la mano arriba y después se queda sonriendo. */
export const greetMood = (ph) => ((ph / GREET.restRate) % GREET.cycleS < GREET.riseS + GREET.waveS ? "joy" : "happy");
function greet(rot, ph) {
  const t = (ph / GREET.restRate) % GREET.cycleS, { riseS: up, waveS: hold } = GREET;
  const k = ease(t / up) * (1 - ease((t - up - hold) / (up * 1.25)));
  if (k > 0) wave(rot, (t - up) * 9.2 / WAVE_RATE, k);
  // al bajar la mano asiente una vez
  rot[HEAD + 2] -= .1 * Math.sin(Math.PI * ease((t - up - hold) / .9)) ** 2;
}

const legs = ["R", "L"].map(side => ({
  thigh: BONES.indexOf("thigh" + side), toe: BONES.indexOf("toe" + side),
}));
const acos = x => Math.acos(Math.max(-1, Math.min(1, x)));

// El índice entero es el centro de la huella. Cada pie queda apoyado
// mientras el otro pasa al siguiente escalón. Al retroceder se recorre
// el mismo arco, incluso si se invierte el sentido a media zancada.
function stepPose(pose, rig, { index, rise, run, offset, direction }) {
  const { rot, root } = pose, { hip, knee, ankle, cellM } = rig;
  const a = hip - knee, b = knee - ankle, length = a + b;
  let pelvis = length;
  const feet = legs.map((leg, side) => {
    const start = 2 * Math.floor((index + .5 - side) / 2) + side;
    const t = Math.max(0, index - start - .5);
    const delta = start + 2 * t * t * (3 - 2 * t) - index;
    const arc = Math.sin(Math.PI * t);
    const x = delta * run * direction / cellM;
    const y = (offset + delta * rise + .025 + arc * Math.min(.16, rise * .85)) / cellM;
    // Bajar la cadera lo que pide el pie de abajo, sin estirar la pierna.
    pelvis = Math.min(pelvis, y + Math.sqrt(Math.max(0, length * length - x * x)));
    return { ...leg, x, y };
  });
  root[1] = pelvis - length;
  rot[0] = rot[3] = 0;
  for (const { thigh, toe, x, y } of feet) {
    const h = pelvis - y, d = Math.max(.001, Math.hypot(x, h));
    const upper = Math.atan2(x, h) + acos((a * a + d * d - b * b) / (2 * a * d));
    const lower = acos((a * a + b * b - d * d) / (2 * a * b)) - Math.PI;
    turn(rot, thigh * 3, 0, 0, upper);
    turn(rot, (thigh + 1) * 3, 0, 0, lower);
    turn(rot, (thigh + 2) * 3, 0, 0, -upper - lower);
    rot[toe * 3 + 2] = 0;
    legBox(pose, rig, thigh, a, b, 0);
  }
}

/** SALUDAR SIN DEJAR DE HACER LO DEMÁS: en los tramos `[de, a]` (segundos) la mano sube, saluda y vuelve. `{ k, t }` para `gesturePose`. */
export function wavingAt(spans, time) {
  const S = spans.find(([from, to]) => time > from && time < to); if (!S) return null;
  return { k: ease((time - S[0]) / .7) * ease((S[1] - time) / .8), t: time - S[0] };
}

/**
 * TOCAR UN INSTRUMENTO (`domain/band.js`): el cuerpo se mece a un lado (`side`) y cede en las rodillas (`dip`), en celdas y con los pies plantados;
 * gira (`yaw`, hacia su derecha), se inclina sobre lo que toca (`lean`), alza o baja la cara (`head`) y lleva el compás con la punta del pie. Las manos las
 * pone después su `reach`.
 */
function playPose(pose, { side = 0, dip = 0, yaw = 0, lean = 0, head = 0, look = 0, beat = 0, tap: foot = 1, pedals }, rig) {
  if (pedals) return pedalPose(pose, { yaw, lean, head, look, pedals });
  const { rot, root } = pose, a = rig.hip - rig.knee, b = rig.knee - rig.ankle, L = a + b, tilt = Math.asin(Math.max(-.6, Math.min(.6, side / L)));
  // la pierna ladeada mide menos de alto: lo que falta también lo pone la cadera
  const drop = Math.max(0, dip + L * (1 - Math.cos(tilt))), bend = acos(Math.min(1, (L - drop) / (L * Math.cos(tilt))));
  root[1] = -drop; root[2] = side; rot[0] = rot[1] = rot[2] = 0;
  const tap = Math.max(0, Math.cos(2 * Math.PI * (beat - .5))) ** 2 * .3 * foot;
  legs.forEach(({ thigh }, i) => {
    turn(rot, thigh * 3, tilt, 0, bend); turn(rot, (thigh + 1) * 3, 0, 0, -2 * bend); turn(rot, (thigh + 2) * 3, -tilt, 0, bend + (i ? tap : 0));
    legBox(pose, rig, thigh, a, b, 0);
  });
  turn(rot, SPINE, 0, -yaw, -lean); turn(rot, HEAD, -tilt * .35, 0, head + lean * .5);
}

/** SENTADO, como el de la batería: las piernas las puso su asiento; aquí giran el cuerpo y la cara hacia lo que toca y cada pie levanta la punta de su pedal ([derecho, izquierdo]). */
function pedalPose({ rot }, { yaw, lean, head, look, pedals }) {
  turn(rot, SPINE, 0, -yaw, -lean); turn(rot, HEAD, 0, -look, head + lean * .5);
  legs.forEach(({ thigh }, i) => { rot[(thigh + 2) * 3 + 2] += pedals[i]; });
}

export function gesturePose(pose, { arms: action, ph = 0, rider, steps, waving, play }, rig) {
  const { rot } = pose;
  if (play) return playPose(pose, play, rig);
  if (steps && !rider) stepPose(pose, rig, steps);
  if (waving) return wave(rot, waving.t * 9.2 / WAVE_RATE, waving.k);
  if (action === "wave") return wave(rot, ph);
  if (action === "greet") return greet(rot, ph);
  if (rider?.armLift == null || !rider.seated) return;
  const k = rider.armLift;
  for (const a of arms) {
    const s = a.sign;
    // Al subir, las manos pasan por delante para no invadir el asiento vecino.
    // Al bajar, los antebrazos descansan cerca de los muslos.
    turn(rot, a.shoulder, s * .44 * k, 0, 0);
    turn(rot, a.upper, s * (.11 + 1.72 * k), 0, .13 + Math.sin(Math.PI * k) * 1.12);
    turn(rot, a.lower, s * .65 * k, s * .83 * k, .31 * (1 - k));
    turn(rot, a.hand, 0, s * .4 * k, 0);
    curlHand(rot, a.side, .18 - .13 * k);
  }
}
