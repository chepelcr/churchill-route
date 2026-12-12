// Un asiento en el mismo marco local para el modelo y para quien lo monta.
// El muelle de entrada apunta al norte, la salida al suroeste.
export const mounts = ["ivory", "deer", "bay", "boat"];
export const TURN = 2 * Math.PI;
export const exitAngle = Math.atan2(2.55, -3.1);

export function seatPose(index, phase, radius = 4) {
  const angle = phase + index * TURN / mounts.length;
  const r = radius * 0.69;
  const lift = index === 3 ? 0 : 0.19 * (1 - Math.cos(phase * 3 + index * Math.PI));
  return { u: Math.cos(angle) * r, v: Math.sin(angle) * r, angle: angle + Math.PI / 2, lift };
}
