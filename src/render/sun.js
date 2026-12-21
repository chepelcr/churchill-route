// La bóveda, el lienzo y Three comparten los ejes del mundo (este, sur, arriba).
// El rayo apunta HACIA la luz. Su proyección en el suelo va en sentido contrario.
import EFFECTS from "../assets/effects.json" with { type: "json" };
import { moonPhase, skyBlend } from "../game/daynight.js";
import { skyHour, skyLight, solarDay, sunPosition } from "../game/sky.js";

const SUN = EFFECTS.sunShadow;

/** Cuánta luz directa deja pasar el cielo según la fase y la tormenta. */
export function sunlight() {
  const L = SUN.phaseLight;
  const { from, to, k, storm = 0 } = skyBlend();
  const w = (phase) => L[phase] ?? 1;
  const base = w(from) + (w(to) - w(from)) * k;
  return base + (w("storm") - base) * storm;
}

/** Fracción de sombra que queda en los últimos grados sobre el horizonte. */
export function sunVisibility(sun = sunPosition()) {
  return Math.max(0, Math.min(1, sun.z / SUN.horizonFade));
}

// Árboles, edificios y actores piden el mismo rayo miles de veces por cuadro.
// También cambia con el cielo fijo, la fecha del aparato o un salto del reloj.
let cached;
export function sunDirection3() {
  const u = skyHour(), day = solarDay().dayOfYear, phase = moonPhase(), light = sunlight();
  if (cached && cached.u === u && cached.day === day && cached.phase === phase && cached.light === light) {
    return cached.ray;
  }
  const sun = sunPosition(u);
  const { x, y, z } = skyLight(sun);
  const horizontal = Math.hypot(x, y);
  const opacity = SUN.alphaAtDusk + Math.max(0, sun.z) * (SUN.alphaAtNoon - SUN.alphaAtDusk);
  const direct = light * sunVisibility(sun);
  const ray = {
    x,
    y,
    z,
    reach: horizontal / z,
    direct,
    shadowAlpha: opacity * direct,
    elevationRad: Math.atan2(z, horizontal),
  };
  cached = { u, day, phase, light, ray };
  return ray;
}

/** De la punta de un objeto vertical al suelo, en píxeles de mundo antes de girar la cámara. */
export function sunShadow2(heightM, pxPerM) {
  const ray = sunDirection3();
  const scale = heightM * pxPerM / ray.z;
  return {
    dx: -ray.x * scale,
    dy: -ray.y * scale,
    alpha: ray.shadowAlpha,
  };
}
