// Quienes hacen la fila son los mismos paseantes que bajan, recorren el parque y vuelven.
// Su reloj depende de la simulación, no de la cámara ni de la distancia al jugador.
import { offset, villa } from "../content/seasons.js";
import { boarding, berth, exitAngle, mounts, rideDuration, TURN } from "../domain/carousel.js";
import { PX_PER_M as ppm } from "../domain/units.js";
import { pedestrians, state } from "./state.js";
import { parkRoute } from "./strollers.js";
import { exitWaypoints } from "./carouselExit.js";

let fair;
export const occupied = slot => !!fair?.riders.some(p => p.slot === slot);
export const automaticPhase = () => fair?.angle ?? 0;
export const changingSeats = () => !!fair?.transfer;
export const passengerGate = () => fair?.transfer?.visitor;
export const guestAt = item => fair?.guests.find(p => p.activity === item.kind && p.wait > 0
  && Math.hypot(p.x - item.x, p.y - item.y) < 2 * ppm);
export function resumeRide(angle) {
  if (!fair) return;
  fair.angle = angle % TURN;
  fair.time = 0;
  fair.mode = "travel";
  fair.duration = 7;
}
const QUEUE_U = 2.05, QUEUE_HEAD_V = -9.4, QUEUE_TAIL_V = -13.6, MOUTH = [0.15, -9.05];
const separation = (p, q) => Math.hypot(q.x - p.x, q.y - p.y) / ppm;
const turn = a => Math.atan2(Math.sin(a), Math.cos(a));

// Las calles se enlazan con A*. En la tarima se sube por la escalera y se baja por el otro lado.
function itineraries(pack, ride) {
  const find = kind => pack.fixtures.find(item => item.kind === kind);
  // LA FILA VA A UN COSTADO DE LA RAMPA, no frente a ella: a `QUEUE_U` del eje queda más lejos que el espacio personal
  // del jugador (1,22 m a pie, 1,52 en silla), así que quien hace fila no le tapa la subida. Se forma en hilera desde
  // la cola (`entry`) hasta la cabeza (`line`); quien sigue aborda caminando primero al pie de la rampa (`MOUTH`)
  const entry = offset(ride, QUEUE_U, QUEUE_TAIL_V);
  const line = offset(ride, QUEUE_U, QUEUE_HEAD_V);
  const exit = exitWaypoints(ride);
  const routes = [];
  const add = (stops) => {
    const path = [...exit];
    for (const [start, visit] of [...stops, [entry, [line]]]) {
      const link = parkRoute(path.at(-1), start);
      if (!link) return;
      path.push(...link, ...visit);
    }
    routes.push(path);
  };
  const scene = pack.nativity;
  if (scene) {
    const here = (u,v,wait=0) => ({ ...offset(scene,u,v), wait, face: scene.angle - Math.PI / 2 });
    add([[here(-0.94,16.5), [
      here(-0.94,8.1,2), here(-0.94,5.3), here(-0.94,-2.9), here(-0.8,-5.62,5),
      here(1.17,-4.86,2), here(1.17,-2.94), here(1.17,5.24),
      here(1.02,7.4,2), here(1.02,16.3),
    ]]]);
  }
  const shops = ["lantern-workshop","christmas-mail"].map(find).filter(Boolean).map(item => {
    const door = offset(item, 0, 4.3);
    const counter = item.kind === "christmas-mail" ? offset(item, -0.25, 1.05) : offset(item, 0.53, 1.41);
    return [door, [{ ...counter, wait: 4, face: item.angle - Math.PI / 2, activity: item.kind }, door]];
  });
  if (shops.length) add(shops);
  add([]);
  return routes;
}

function createFair(pack, ride) {
  const routes = itineraries(pack, ride);
  const riders = [], guests = [];
  const initial = [1, 4, 7];
  for (let i = 0; i < (routes.length ? 11 : initial.length); i++) {
    const pe = { kind: "paseante", villaGuest: true, persistent: true, seed: 5101 + i * 31,
      v: 1.16 + (i % 4) * 0.095, ph: i * 1.7, hue: i * 43 % 360, ang: ride.angle + Math.PI / 2,
      x: ride.x, y: ride.y, wait: 0 };
    if (i < initial.length) {
      pe.slot = initial[i];
      riders.push(pe);
    } else {
      pe.path = routes[(i - initial.length) % routes.length];
      pe.next = i === 3 ? pe.path.length : i === 4 ? pe.path.length - 1
        : 1 + Math.floor((pe.path.length - 2) * ((i * 0.382) % 1));
      const point = pe.path[pe.next - 1];
      pe.x = point.x; pe.y = point.y;
    }
    guests.push(pe);
    pedestrians.push(pe);
  }
  return { key: pack.key, guests, riders, routes, cycle: 0, angle: 0, mode: "travel", time: 0, duration: 12 };
}

function walkRoute(pe, dt, guests) {
  if (pe.wait > 0) {
    pe.wait = Math.max(0, pe.wait - dt);
    pe.ph += dt;
    return;
  }
  pe.activity = null;
  const target = pe.path[pe.next];
  if (!target) return;
  const d = separation(pe, target), t = Math.min(1, pe.v * dt / (d || 1e-6));
  const next = { x: pe.x + (target.x - pe.x) * t, y: pe.y + (target.y - pe.y) * t };
  const blocks = p => p && separation(p, next) < 1.14 && separation(p, next) < separation(p, pe);
  // Dejar el lado izquierdo de la pasarela al jugador. Al converger los senderos,
  // dar paso a quien ya esté más cerca de la cabecera de la fila.
  const line = pe.path.at(-1);
  const remaining = separation(pe, line);
  const ahead = p => p.next === p.path.length || (p.path === pe.path && p.next > pe.next)
    || (remaining < 9 && separation(p, line) < remaining);
  // quien está abordando sigue parado ahí (o caminando al pie de la rampa) mientras el carrusel se alinea: tiene
  // asiento, pero todavía estorba — sin esto el siguiente de la fila caminaba hasta su mismo punto y se le paraba encima
  const boarding = p => p.slot != null && fair?.transfer?.visitor === p && fair.transfer.entering;
  if (blocks(state.parkWalk?.actor) || guests.some(p => p !== pe && (p.slot == null ? ahead(p) : boarding(p)) && blocks(p))) return;
  pe.ang += turn(Math.atan2(target.y - pe.y, target.x - pe.x) - pe.ang) * Math.min(1, dt * 7);
  Object.assign(pe, next);
  pe.ph += d * t * 4.4;
  if (t === 1) {
    pe.next++;
    pe.wait = target.wait || 0;
    pe.activity = target.activity;
    if (pe.wait) pe.ang = target.face;
  }
}

function align(f, target) {
  f.mode = "align";
  f.start = f.angle;
  f.delta = turn(target - f.angle);
  f.duration = Math.max(1.2, Math.abs(f.delta) * 1.75);
  f.time = 0;
}

function startTrip(f) {
  f.mode = "travel";
  f.time = 0;
  f.duration = [19, 23, 16][f.cycle++ % 3];
}

function loadNext(f) {
  const pe = f.guests.find(p => p.slot == null && p.next === p.path.length);
  if (!pe || f.riders.length >= 4) return startTrip(f);
  // Siempre queda un trineo libre para quien llega en silla.
  for (let i = 0; i < mounts.length; i++) {
    const slot = (f.cycle * 3 + i) % mounts.length;
    if (f.riders.some(p => mounts[p.slot] === mounts[slot])) continue;
    pe.slot = slot;
    pe.start = { x: pe.x, y: pe.y, ang: pe.ang };
    f.riders.push(pe);
    // antes de subir, del costado de la fila al pie de la rampa; sube por la rampa, no en diagonal por la baranda
    f.transfer = { visitor: pe, entering: true, ready: false };
    align(f, berth(slot));
    return;
  }
  startTrip(f);
}

function tick(f, item, dt) {
  f.time += dt;
  if (f.mode === "travel") {
    const speed = Math.max(0, Math.min(1, f.time / 2, (f.duration - f.time) / 2));
    f.angle = (f.angle + dt * speed * TURN / 15) % TURN;
    if (f.time < f.duration) return;
    if (f.riders.length < 3 || !f.routes.length) return loadNext(f);
    const visitor = f.riders[0];
    f.transfer = { visitor, entering: false };
    align(f, berth(visitor.slot) + Math.PI / 2 + exitAngle(item.widthM / 2));
  } else if (f.mode === "align") {
    const t = Math.min(1, f.time / f.duration);
    f.angle = f.start + f.delta * t * t * (3 - 2 * t);
    // el pasajero que entra tiene que estar ya al pie de la rampa
    if (t === 1 && !(f.transfer?.entering && f.transfer.visitor.villaGuest && !f.transfer.ready)) { f.time = 0; f.mode = "stop"; }
  } else if (f.time >= boarding) {
    const { visitor: pe, entering } = f.transfer;
    f.transfer = null;
    if (entering) return startTrip(f);
    f.riders.shift();
    pe.path = f.routes[f.cycle % f.routes.length];
    pe.next = 1;
    pe.slot = pe.rider = pe.reach = pe.center = null;
    if (state.parkWalk?.visit?.ride) startTrip(f);
    else loadNext(f);
  }
}

export function advanceGuests(dt, phaseOf, positionRider, floorAt, terrain) {
  const pack = villa(), item = pack?.fixtures.find(p => p.kind === "carousel");
  if (fair && (!item || fair.key !== pack.key || !pedestrians.includes(fair.guests[0]))) {
    for (const pe of fair.guests) pe.dead = true;
    fair = null;
  }
  if (!item) return;
  fair ??= createFair(pack, item);
  const f = fair;
  const player = state.parkWalk?.visit;
  if (!player?.ride || player.pending) tick(f, item, dt);
  const phase = phaseOf(item);
  for (const pe of f.guests) {
    if (pe.slot == null) {
      walkRoute(pe, dt, f.guests);
      // Lejos del parque las baldosas se descargan. La ruta y el reloj siguen activos.
      pe.baseM = floorAt(pe.x, pe.y) - terrain(pe);
      continue;
    }
    const moving = f.transfer?.visitor === pe;
    if (moving && f.transfer.entering && !f.transfer.ready) {
      // al pie de la rampa, a su paso, mirando hacia donde va
      const mouth = offset(item, MOUTH[0], MOUTH[1]), d = separation(pe, mouth), k = Math.min(1, pe.v * dt / (d || 1e-6));
      if (d > 0.02) {
        pe.ang += turn(Math.atan2(mouth.y - pe.y, mouth.x - pe.x) - pe.ang) * Math.min(1, dt * 7);
        pe.x += (mouth.x - pe.x) * k; pe.y += (mouth.y - pe.y) * k;
        pe.ph += d * k * 4.4;
      }
      if (k === 1 || d <= 0.02) f.transfer.ready = true;
      pe.start = { x: pe.x, y: pe.y, ang: pe.ang };
      pe.rider = null;
      pe.baseM = floorAt(pe.x, pe.y) - terrain(pe);
      continue;
    }
    const t = f.mode === "stop" ? f.time : 0;
    pe.elapsed = moving ? (f.transfer.entering ? t : rideDuration - boarding + t) : boarding;
    pe.start ??= { x: pe.x, y: pe.y, ang: pe.ang };
    pe.baseM = positionRider(pe, item, pe, phase, false);
  }
}
