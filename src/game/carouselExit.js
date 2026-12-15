import { WORLD2D as W } from "../world2d/index.js";
import { offset } from "../content/seasons.js";
import { exitLane } from "../domain/carousel.js";
import { onPromenade } from "./strollers.js";

// Pasamos al oeste del túnel de luces y giramos al sur hasta entrar en el pasillo del parque.
const BEND_V = 7.5, TURN_U = -4, LANDING_V = 11.75;
const STRAIGHT_V = 10.35;
const park = W.CENTRO?.places.find(place => place.id === "mora");
const memo = new WeakMap();

function reachesPromenade(item) {
  if (!memo.has(item)) {
    const landing = offset(item, TURN_U, LANDING_V);
    memo.set(item, !!park && item.widthM / 2 + 1.45 < BEND_V && onPromenade(park, landing.x, landing.y));
  }
  return memo.get(item);
}

/** Cada tramo indica [centro, inicio, fin, ancho] sobre v, o sobre u cuando lleva un quinto campo. */
export function exitPaths(item, width) {
  const start = item.widthM / 2 - 0.88;
  if (!reachesPromenade(item)) return [[exitLane, start, STRAIGHT_V, width]];
  const half = width / 2;
  return [
    [exitLane, start, BEND_V + half, width],
    [BEND_V, TURN_U + half, exitLane - half, width, "u"],
    [TURN_U, BEND_V - half, LANDING_V, width],
  ];
}

/** Puntos que siguen los pasajeros desde el muelle hasta el pasillo. */
export function exitWaypoints(item) {
  const gate = offset(item, exitLane, item.widthM / 2 + 1.45);
  if (!reachesPromenade(item)) return [gate, offset(item, exitLane, STRAIGHT_V - 0.05)];
  return [
    gate,
    offset(item, exitLane, BEND_V),
    offset(item, TURN_U, BEND_V),
    offset(item, TURN_U, LANDING_V),
  ];
}
