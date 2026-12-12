import { WORLD2D as W } from "../world2d/index.js";
import { reliefAt } from "../render/centroRelief.js";
import { villa, offset } from "../content/seasons.js";
import { PX_PER_M as ppm } from "../domain/units.js";
import { TURN, seatPose, exitAngle } from "../domain/carousel.js";
import { paradePath } from "./strollers.js";
import { economy } from "./economy.js";
import { state } from "./state.js";

const price = 25, rideTime = 30;
const ease = t => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) / ppm;
export const wishes = ["villa.hug", "villa.reunion", "villa.joy"];
export const parade = { path: [], angle: 0, beat: 0, x: 0, y: 0 };
let signature, next = 1;
export function advanceParade(dt, seconds) {
  const pack = villa();
  const key = pack?.key;
  if (signature !== key) {
    signature = key;
    parade.path = pack ? paradePath(pack.route) : [];
    if (parade.path.length) [parade.x, parade.y] = parade.path[0];
    next = 1;
  }
  if (parade.path.length < 2) return;
  parade.beat = (seconds - 0.08) / 0.508474;
  const [x, y] = parade.path[next], dx = x - parade.x, dy = y - parade.y;
  const length = Math.hypot(dx, dy), step = Math.min(length, dt * ppm * 1.32);
  const turn = Math.atan2(dy, dx) - parade.angle;
  parade.angle += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 9));
  parade.x += dx * step / (length || 1);
  parade.y += dy * step / (length || 1);
  if (step >= length) next = (next + 1) % parade.path.length;
}

export function musicLevel(actor) {
  const pack = villa();
  if (!pack) return 0;
  const nearest = Math.min(...pack.speakers.map(p => distance(p, actor)), parade.path.length ? distance(parade, actor) : Infinity);
  return ease((30 - nearest) / 25);
}

// Pasarelas rectas. Los mismos bordes definen el dibujo y el piso permitido.
export function paths(item) {
  if (item.kind === "carousel") return [[0, -10, -3.75, 2.5], [-3.1, 2.3, 14, 2.35]];
  if (item.kind === "christmas-mail") return [[0, 0, 5.8, 2.65]];
  return [];
}
function terrain(point) {
  return W.groundZAt(point.x, point.y) + reliefAt(point.x, point.y);
}
export function deckHeight(item, center, a, b, v) {
  const outer = Math.abs(a) > Math.abs(b) ? a : b;
  const delta = terrain(offset(item, center, outer)) - terrain(item);
  const t = Math.min(1, Math.abs(v - outer) / Math.min(3.3, b - a));
  const surface = terrain(offset(item, center, v)) - terrain(item);
  return 0.055 + Math.max(surface, delta * (1 - ease(t)));
}
export function boardwalkFloor(x, y) {
  for (const item of villa()?.fixtures ?? []) {
    if (item.kind !== "christmas-mail" && item.kind !== "carousel") continue;
    const dx = (x - item.x) / ppm, dy = (y - item.y) / ppm;
    const c = Math.cos(item.angle), s = Math.sin(item.angle);
    const u = dx * c + dy * s, v = dy * c - dx * s;
    for (const [center, a, b, width] of paths(item)) {
      if (Math.abs(u - center) <= width / 2 && v >= a && v <= b) {
        return Math.max(terrain({ x, y }), terrain(item) + deckHeight(item, center, a, b, v));
      }
    }
  }
  return null;
}
export function nearby(walk) {
  if (walk?.phase !== "walking" || walk.visit) return;
  return villa()?.fixtures.find(item => {
    if (item.kind === "carousel") return distance(walk.actor, offset(item, 0, -5)) < 1.55;
    if (item.kind === "christmas-mail") return distance(walk.actor, offset(item, 0, 1.2)) < 1.4;
    return false;
  });
}
export function visit(walk, choice) {
  const item = nearby(walk);
  if (!item || state.paused) return;
  const ride = item.kind === "carousel";
  if (ride && state.player?.avatar?.wheelchair?.enabled && choice !== 3) return;
  if (ride && (!Number.isInteger(choice) || choice < 0 || choice > 3 || !economy.spend(price))) return;
  if (!ride && !wishes.includes(choice)) return;
  const initial = ridePhase(item);
  walk.visit = { id: item.id, initial, choice, elapsed: 0, start: { ...walk.actor }, ride };
  walk.vx = walk.vy = 0;
}
export function ridePhase(item) {
  const trip = state.parkWalk?.visit;
  if (trip?.id !== item.id) return (state.villaClock || 0) * TURN / 15 + (state.carouselOffset || 0);
  const begin = -Math.PI / 2 - trip.choice * TURN / 4;
  if (trip.elapsed < 1.2) {
    const delta = Math.atan2(Math.sin(begin - trip.initial), Math.cos(begin - trip.initial));
    return trip.initial + delta * ease(trip.elapsed / 1.2);
  }
  const progress = Math.max(0, Math.min(1, (trip.elapsed - 1.2) / rideTime));
  // Dos vueltas con aceleración y frenada, luego se baja por la otra pasarela.
  const dock = ease((trip.elapsed - 1.2 - rideTime) / 4);
  // Rampa de velocidad corta en ambos extremos y velocidad constante entre ambos.
  const ramp = 0.1;
  const travel = progress < ramp ? progress ** 2 / (2 * ramp)
    : progress > 1 - ramp ? 1 - ramp - (1 - progress) ** 2 / (2 * ramp)
      : progress - ramp / 2;
  return begin + 2 * TURN * travel / (1 - ramp) + (exitAngle + Math.PI / 2) * dock;
}
export function updateVisit(walk, dt) {
  const trip = walk.visit;
  if (!trip) return false;
  const item = villa()?.fixtures.find(i => i.id === trip.id);
  const actor = walk.actor;
  if (!item) {
    Object.assign(actor, trip.start);
    walk.footHeightM = 0;
    delete walk.visit;
    return false;
  }
  trip.elapsed += dt;
  const t = trip.elapsed;
  let target = offset(item, -0.32, 1.05), end = trip.start;
  let angle = item.angle - Math.PI / 2, height = 0, duration = 3.6;
  if (trip.ride) {
    duration = rideTime + 2.4 + 4;
    const pose = seatPose(trip.choice, t < 1.2 ? -Math.PI / 2 - trip.choice * TURN / 4 : ridePhase(item), item.widthM / 2);
    trip.outward = pose.angle + item.angle - Math.PI / 2;
    trip.center = item;
    trip.base = terrain(item);
    const boat = trip.choice === 3;
    const along = boat ? (state.player?.avatar?.wheelchair?.enabled ? 0 : -0.67) : -0.06;
    target = offset(item, pose.u + Math.cos(pose.angle) * along, pose.v + Math.sin(pose.angle) * along);
    height = boat ? (state.player?.avatar?.wheelchair?.enabled ? 0.45 : 0.29) : 1.06 + pose.lift;
    angle = pose.angle + item.angle;
    end = offset(item, -3.1, 4.6);
  }
  const transfer = trip.ride ? 1.2 : 0.5;
  const blend = ease(t / transfer), leave = ease((t - duration + transfer) / transfer);
  for (const axis of ["x", "y"]) actor[axis] = (trip.start[axis] + (target[axis] - trip.start[axis]) * blend) * (1 - leave) + end[axis] * leave;
  if (trip.ride && trip.choice !== 3 && t >= 1.2 && !leave) {
    trip.reach = { R: [0.32, 1.04, 0.035], L: [0.32, 1.16, -0.035] };
  } else if (!trip.ride && t > 0.45 && t < 2.9) {
    const progress = ease((t - 0.55) / 1.05);
    const forward = 0.2 + progress * 0.24 + ease((t - 1.6) / 0.78) * 0.24 - ease((t - 2.15) / 0.65) * 0.52;
    trip.reach = { R: [forward, 1.39, 0.46] };
  } else trip.reach = null;
  actor.ang = angle;
  walk.footHeightM = (terrain(item) - terrain(actor) + height) * blend * (1 - leave);
  if (!trip.ride) trip.outward = item.angle + Math.PI / 2;
  if (t >= duration) {
    if (trip.ride) state.carouselOffset = ridePhase(item) - state.villaClock * TURN / 15;
    delete walk.visit;
    walk.cam = null;
  }
  return true;
}
export { price };
