// LO QUE TAPA LA CÁMARA DEL CARRUSEL. Montado, el ojo da vueltas por fuera del alero mirando al plato
// (`cameras/index.js → parkWalkPose`, que deja su posición en `trip.eye`). Se esconde sólo lo que se le mete al ojo o
// queda entre él y el plato; lo demás —los arcos, los túneles y los árboles del otro lado del parque— se sigue viendo.
// Antes se escondía todo arco a 17 m del carrusel y todo árbol junto al plato, y desde arriba de un venado el parque
// se quedaba vacío.
import { state } from "../game/state.js";
import { PX_PER_M } from "../domain/units.js";

const SAMPLES = 12;

// Montado y con el ojo ya puesto por la cámara; si no, nada tapa nada.
function sight() {
  const trip = state.parkWalk?.visit;
  if (!trip?.ride || !trip.center || !trip.eye) return null;
  return trip;
}

/** ¿Hay una vuelta en curso con la cámara puesta? Para no armar la pregunta de cada árbol fuera del carrusel. */
export const riding = () => !!sight();

/**
 * ¿Algo que ocupa `shape(x, y) → distancia en px a su huella` tapa la vista montada? `reachPx`: cuánto aire le
 * dejamos al ojo y a la línea de vista.
 */
export function blocksRide(distanceTo, reachPx) {
  const trip = sight();
  if (!trip) return false;
  const { eye, center } = trip;
  // la línea de vista va del ojo al borde del plato: adentro del plato no hay nada que esconder
  const rim = center.widthM / 2 * PX_PER_M;
  const dx = center.x - eye.x, dy = center.y - eye.y, d = Math.hypot(dx, dy) || 1;
  const reach = Math.max(0, d - rim);
  for (let i = 0; i <= SAMPLES; i++) {
    const t = reach * i / SAMPLES / d;
    if (distanceTo(eye.x + dx * t, eye.y + dy * t) < reachPx) return true;
  }
  return false;
}

/** Un punto con su radio (un árbol): la distancia de (x, y) a su disco. */
export const disc = (cx, cy, r) => (x, y) => Math.max(0, Math.hypot(x - cx, y - cy) - r);

/** Un rectángulo girado (un arco, un túnel): la distancia de (x, y) a su huella. */
export const box = (cx, cy, angle, halfWidth, halfDepth) => {
  const c = Math.cos(angle), s = Math.sin(angle);
  return (x, y) => {
    const dx = x - cx, dy = y - cy;
    const u = Math.max(0, Math.abs(dx * c + dy * s) - halfWidth), v = Math.max(0, Math.abs(dy * c - dx * s) - halfDepth);
    return Math.hypot(u, v);
  };
};
