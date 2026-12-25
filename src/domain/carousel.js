// Un asiento en el mismo marco local para el modelo y para quien lo monta.
// El muelle de entrada apunta al norte, la salida al sureste.
// Dos juegos enfrentados. Cada plaza tiene su propio número.
// (qué montura se VE en cada plaza es del tema: `materials.json → carousels.<tema>.seats`)
export const choices = ["snow", "deer", "chestnut", "sleigh"];
export const mounts = [...choices, ...choices];
export const platform = 0.81, orbit = 0.66, saddle = platform + 1.51;
export const sleighFloor = platform + 0.14, benchM = 0.62, bench = sleighFloor + benchM;
// EL TRINEO, a la medida de quien lo monta: `sleighK` agranda el cajón a lo largo y a lo ancho, `sleighHK` a lo alto. El banco
// (`benchM`, sobre su piso) llega a la canilla de la persona más alta: el muslo queda a nivel y a nadie le suben las rodillas
export const sleighK = 1.2, sleighHK = 1.36, sleighSeatU = -0.44 * sleighK;
// EL VENADO: `deerSlimK` le angosta el tronco (es un venado, no un buey) y `girthM` es la mitad de su ancho con la manta puesta:
// por fuera de ahí caen las piernas de quien lo monta (`avatar/index.js → astride`)
// `stirrup` es el alto del estribo (sobre el suelo, como `saddle`): ahí apoyan
export const deerSlimK = 0.64, girthM = 0.36, stirrup = platform + 1.27;
export const roofLift = 1.2;
export const rideHeight = width => 5.93 + roofLift + width * 0.45;
export const rimRadius = radius => radius * 0.845;
export const dockEdge = (radius,u) => Math.sqrt(Math.max(0, (rimRadius(radius)-0.064)**2-u*u));
export const isSleigh = i => mounts[i] === "sleigh";
export const TURN = 2 * Math.PI;
export const mirrorCount = 12;
// LOS ESPEJOS DEL CENTRO SUBEN HASTA LA FRANJA DE LAS LUCES: el arco remata `shieldM` bajo el alero (`canopyBase`), y
// en esa franja —donde antes una banda de bronce tapaba la parte de arriba de los espejos— va el escudo de luz de
// cada ventana.
export const canopyBase = 4.95 + roofLift;
export const shieldM = 1.2;
export function mirrorLayout(radius) {
  const center = radius * 0.255;
  const halfWidth = center * Math.tan(Math.PI / mirrorCount) * 0.9;
  const high = canopyBase - shieldM, spring = high - halfWidth;
  return { center, distance: center + 0.036, halfWidth, low: 1.01, spring, high };
}
export const boardingEdge = radius => radius + 0.45;
export const exitLane = 1.5;
export const exitAngle = radius => Math.acos(Math.min(1, exitLane / radius));

export const boarding = 3.4, spinning = 30, docking = 4, rideDuration = boarding * 2 + spinning + docking;
export const berth = (index) => -Math.PI / 2 - index * TURN / mounts.length;
const ease = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);

// La montura se detiene frente a la entrada antes de que el pasajero cruce el plato.
export function rideAngle(index, initial, elapsed, radius = 4) {
  const start = berth(index);
  if (elapsed < 1.45) {
    const delta = Math.atan2(Math.sin(start - initial), Math.cos(start - initial));
    return initial + delta * ease(elapsed / 1.45);
  }
  const progress = Math.max(0, Math.min(1, (elapsed - boarding) / spinning));
  const ramp = 0.1;
  const travel = progress < ramp ? progress ** 2 / (2 * ramp)
    : progress > 1 - ramp ? 1 - ramp - (1 - progress) ** 2 / (2 * ramp)
      : progress - ramp / 2;
  const dock = ease((elapsed - boarding - spinning) / docking);
  return start + 2 * TURN * travel / (1 - ramp) + (exitAngle(radius) + Math.PI / 2) * dock;
}

// El trineo embarca por el costado. En los animales el pie exterior impulsa y la otra pierna pasa sobre la grupa.
export function transferPose(time, sleigh) {
  const t = Math.min(time, rideDuration - time);
  const walk = ease(t / 1.4), approach = ease((t - 1.45) / 0.8);
  const mount = ease((t - 2.15) / 1.12);
  const seated = ease((t - 2.52) / 0.8);
  return { walk, approach, mount, seated, swing: sleigh ? 0 : Math.sin(mount * Math.PI) };
}

export function seatPose(index, phase, radius = 4) {
  const angle = phase + index * TURN / mounts.length;
  const r = radius * orbit;
  const lift = isSleigh(index) ? 0 : 0.17 * (1 - Math.cos(4 * angle));
  return { u: Math.cos(angle) * r, v: Math.sin(angle) * r, angle: angle + Math.PI / 2, lift };
}
