// Un solo reloj para la rompiente del mapa, la espuma 3D y los efectos.
// Cada grupo de olas tiene una fuerza distinta. El golpe llega al final
// de la carrera hacia la playa y la espuma tarda más en retirarse.
import WATER from "../assets/water.json" with { type: "json" };

export function surfAt(seconds) {
  const t = seconds % 7200;
  const cycle = t / WATER.ink.shore.everyS + 0.07 * Math.sin(t * 0.51);
  const phase = cycle - Math.floor(cycle);
  const strength = 0.72 + 0.19 * Math.sin(t * 0.31) + 0.09 * Math.sin(t * 0.77);
  const k = phase < 0.3 ? phase / 0.3 : (1 - phase) / 0.7;
  const wash = k * k * (3 - 2 * k) * strength;
  return { phase, wash, march: (phase + 0.7) % 1 };
}

export function surfGain(distanceM, seconds, storm = 0) {
  const near = Math.max(0, Math.min(1, 1 - distanceM / 55));
  if (!near) return 0;
  return Math.min(1, near * (0.27 + 0.67 * surfAt(seconds).wash + 0.22 * storm));
}
