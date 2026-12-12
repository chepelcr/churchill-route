// Un asiento en el mismo marco local para el modelo y para quien lo monta.
// El muelle de entrada apunta al norte, la salida al sureste.
export const mounts = ["ivory", "deer", "bay", "boat"];
export const TURN = 2 * Math.PI;
export const exitLane = 1.5;
export const exitAngle = radius => Math.acos(exitLane / radius);
export const saddleHeight = 1.86;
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

// La panga embarca a nivel. En los animales el pie exterior impulsa y la otra pierna pasa sobre la grupa.
export function transferPose(time, boat) {
  const t = Math.min(time, rideDuration - time);
  const walk = ease(t / 1.4), approach = ease((t - 1.45) / 0.8);
  const mount = ease((t - 2.15) / 1.12);
  const seated = ease((t - 2.52) / 0.8);
  return { walk, approach, mount, seated, swing: boat ? 0 : Math.sin(mount * Math.PI) };
}

export function seatPose(index, phase, radius = 4) {
  const angle = phase + index * TURN / mounts.length;
  const r = radius * 0.69;
  const lift = index === 3 ? 0 : 0.19 * (1 - Math.cos(phase * 3 + index * Math.PI));
  return { u: Math.cos(angle) * r, v: Math.sin(angle) * r, angle: angle + Math.PI / 2, lift };
}
