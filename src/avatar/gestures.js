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

// El codo sale hacia el costado. La palma mira al frente y el saludo
// oscila de lado a lado desde el codo, con un pequeño retraso de la muñeca.
function wave(rot, phase) {
  const a = arms[0], beat = phase * WAVE_RATE;
  turn(rot, a.shoulder, -.18, 0, 0);
  turn(rot, a.upper, -1.56, 0, .36);
  turn(rot, a.lower, -1.09 + .23 * Math.sin(beat), -1.08, 0);
  turn(rot, a.hand, 0, -.46, .13 * Math.sin(beat - .55));
  curlHand(rot, "R", .02);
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

export function gesturePose(pose, { arms: action, ph = 0, rider, steps }, rig) {
  const { rot } = pose;
  if (steps && !rider) stepPose(pose, rig, steps);
  if (action === "wave") return wave(rot, ph);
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
