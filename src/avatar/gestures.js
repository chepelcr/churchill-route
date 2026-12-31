// Ejes del esqueleto en reposo: X al frente, Y arriba, Z a la derecha.
// Sólo se giran articulaciones. El largo de los brazos y la escala de la mano
// los conserva cada personaje, incluso cuando el asiento gira de cabeza.
import { BONES, curlHand } from "./index.js";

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

export function gesturePose({ rot }, { arms: action, ph = 0, rider }) {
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
