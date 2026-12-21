// Quienes hacen la fila son los mismos paseantes que bajan, recorren el parque y vuelven.
// Su reloj depende de la simulación, no de la cámara ni de la distancia al jugador.
import { offset, villa } from "../content/seasons.js";
import { boarding, boardingEdge, berth, exitAngle, mounts, rideDuration, TURN } from "../domain/carousel.js";
import { entryLane } from "../domain/villaAccess.js";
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
const queueGap = 1.5;

// Del pie de la rampa al túnel oeste. La curva ocupa solo la mitad del sendero
// que da al carrusel. Queda libre la izquierda de la rampa, incluso para la silla.
function queueMarks(ride) {
  const [, bottom] = entryLane(ride.widthM / 2);
  const head = bottom - 0.75;
  return [
    offset(ride, 1.05, head), offset(ride, 1.2, head - 1.62),
    ...Array.from({ length: 6 }, (_, i) => offset(ride, 2.5 + i * 1.65, head - 2.65)),
  ];
}
const separation = (p, q) => Math.hypot(q.x - p.x, q.y - p.y) / ppm;
const turn = a => Math.atan2(Math.sin(a), Math.cos(a));

// Los tres paseos convergen en la misma cola. El turno se toma al llegar.
function itineraries(pack, ride, tail) {
  const find = kind => pack.fixtures.find(item => item.kind === kind);
  const exit = exitWaypoints(ride);
  const routes = [];
  const add = (stops) => {
    const path = [...exit];
    for (const [start, visit] of [...stops, [tail, []]]) {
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
  const marks = queueMarks(ride), queue = [];
  const routes = itineraries(pack, ride, marks.at(-1));
  const riders = [], guests = [];
  const initial = [1, 4, 7];
  for (let i = 0; i < initial.length + (routes.length ? marks.length : 0); i++) {
    const pe = { kind: "paseante", villaGuest: true, persistent: true, seed: 5101 + i * 31,
      v: 1.16 + (i % 4) * 0.095, ph: i * 1.7, hue: i * 43 % 360, ang: ride.angle + Math.PI / 2,
      x: ride.x, y: ride.y, wait: 0 };
    if (i < initial.length) {
      pe.slot = initial[i];
      riders.push(pe);
    } else {
      const j = i - initial.length;
      pe.path = routes[j % routes.length];
      if (j < 5) {
        pe.next = pe.path.length;
        pe.queueIndex = j;
        queue.push(pe);
        const point = marks[j], ahead = marks[j - 1] || ride;
        pe.x = point.x; pe.y = point.y;
        pe.ang = Math.atan2(ahead.y - pe.y, ahead.x - pe.x);
      } else {
        pe.next = 1 + Math.floor((pe.path.length - 2) * ((i * 0.382) % 1));
        const point = pe.path[pe.next - 1];
        pe.x = point.x; pe.y = point.y;
      }
    }
    guests.push(pe);
    pedestrians.push(pe);
  }
  const top = offset(ride, 0, -boardingEdge(ride.widthM / 2));
  return { key: pack.key, guests, riders, routes, marks, queue, top, cycle: 0, angle: 0, mode: "travel", time: 0, duration: 12 };
}

// El mismo paso durante el paseo, al doblar en el túnel y al subir.
function walkTo(pe, target, dt, blocked) {
  const d = separation(pe, target), t = Math.min(1, pe.v * dt / (d || 1e-6));
  const next = { x: pe.x + (target.x - pe.x) * t, y: pe.y + (target.y - pe.y) * t };
  if (blocked?.(next)) return false;
  if (d > 0.001) pe.ang += turn(Math.atan2(target.y - pe.y, target.x - pe.x) - pe.ang) * Math.min(1, dt * 7);
  Object.assign(pe, next);
  pe.ph += d * t * 4.4;
  return t === 1;
}

function walkRoute(pe, dt, f) {
  const blocks = (p, next, gap) => p && separation(p, next) < gap && separation(p, next) < separation(p, pe);
  const player = state.parkWalk?.actor;
  if (pe.queueIndex != null) {
    const rank = f.queue.indexOf(pe);
    if (pe.queueIndex <= rank) {
      const ahead = f.marks[rank - 1] || f.top;
      pe.ang += turn(Math.atan2(ahead.y - pe.y, ahead.x - pe.x) - pe.ang) * Math.min(1, dt * 7);
      return;
    }
    const leader = f.queue[rank - 1];
    const blocked = next => blocks(player, next, 1.14) || blocks(leader, next, queueGap);
    if (walkTo(pe, f.marks[pe.queueIndex - 1], dt, blocked)) pe.queueIndex--;
    return;
  }
  if (pe.wait > 0) {
    pe.wait = Math.max(0, pe.wait - dt);
    pe.ph += dt;
    return;
  }
  pe.activity = null;
  const target = pe.path[pe.next];
  const tail = f.marks.at(-1), remaining = separation(pe, tail);
  // Antes de llegar a la cola ya hay que reservar espacio para el giro.
  const merging = remaining < 9;
  const ahead = p => p.queueIndex != null || (p.path === pe.path && p.next > pe.next)
    || (merging && separation(p, tail) < remaining);
  const blocked = next => blocks(player, next, 1.14) || f.guests.some(p => p !== pe && p.slot == null
    && ahead(p) && blocks(p, next, merging ? queueGap + 0.3 : 1.14));
  if (walkTo(pe, target, dt, blocked)) {
    pe.next++;
    pe.wait = target.wait || 0;
    pe.activity = target.activity;
    if (pe.wait) pe.ang = target.face;
    if (pe.next === pe.path.length) {
      pe.queueIndex = f.marks.length - 1;
      f.queue.push(pe);
    }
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
  const pe = f.queue[0];
  if (pe?.queueIndex !== 0 || f.riders.length >= 4) return startTrip(f);
  // Si el jugador ya va subiendo, dejarle este turno.
  const player = state.parkWalk?.actor;
  if (player) {
    const dx = f.top.x - pe.x, dy = f.top.y - pe.y;
    const t = Math.max(0, Math.min(1, ((player.x - pe.x) * dx + (player.y - pe.y) * dy) / (dx * dx + dy * dy)));
    if (separation(player, { x: pe.x + dx * t, y: pe.y + dy * t }) < 1.22) return startTrip(f);
  }
  // Siempre queda un trineo libre para quien llega en silla.
  for (let i = 0; i < mounts.length; i++) {
    const slot = (f.cycle * 3 + i) % mounts.length;
    if (f.riders.some(p => mounts[p.slot] === mounts[slot])) continue;
    pe.slot = slot;
    f.riders.push(pe);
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
    // El muelle y el pasajero deben estar listos antes de abrir el acceso.
    if (t === 1 && (!f.transfer.entering || f.transfer.ready)) { f.time = 0; f.mode = "stop"; }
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
      walkRoute(pe, dt, f);
      // Lejos del parque las baldosas se descargan. La ruta y el reloj siguen activos.
      pe.baseM = floorAt(pe.x, pe.y) - terrain(pe);
      continue;
    }
    const moving = f.transfer?.visitor === pe;
    if (moving && f.transfer.entering && !f.transfer.ready) {
      // Reservar asiento no cambia la altura ni libera el primer puesto.
      // Solo al llegar arriba se mueve la fila. Aquí espera mientras se alinea
      // la montura y durante la apertura, ya sin volver al pie de la rampa.
      if (walkTo(pe, f.top, dt)) {
        pe.ang = item.angle + Math.PI / 2;
        pe.start = { x: pe.x, y: pe.y, ang: pe.ang };
        f.transfer.ready = true;
        f.queue.shift();
        pe.queueIndex = null;
      }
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
