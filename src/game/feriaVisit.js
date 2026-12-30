// MONTARSE EN UN JUEGO DE LA FERIA — a pie, como el carrusel de la villa: se paga, el juego frena con un asiento frente a
// vos, caminás hasta la entrada, te sentás, da su vuelta con vos encima y te devuelve al tablado.
//
// El juego y su movimiento son los de siempre (`feriaRides.js`, `feriaMotion.js`): mientras vas montado los avanza ESTE
// paso y no el reloj del render, así que la pausa también lo detiene. Los chocones se manejan. Perillas:
// `feriaAssets.json → $rides` y `<juego>.view3d.ride`.
import { study } from "../app/phaseZero.js";
import EFFECTS from "../assets/effects.json" with { type: "json" };
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import { WORLD2D as W } from "../world2d/index.js";
import { PX_PER_M as ppm } from "../domain/units.js";
import { attractionContact } from "./attractionContact.js";
import { advanceMotion, gateK, rinkCar, seatFrame } from "./feriaMotion.js";
import { motionOf, rideAt, topOf } from "./feriaRides.js";
import { beyond, forkOf, gatesOf, wayAround } from "./feriaGates.js";
import { dropTurn, exitPace, takeTurn } from "./feriaGuests.js";
import { RIDES, dirToWorld, floorAt, follow, headingOf, sitDown, toRide, toWorld, wayIn } from "./feriaTrip.js";
import { startTrail } from "./trailWalk.js";
import { economy } from "./economy.js";
import { state } from "./state.js";

export { RIDES, dirToWorld, toRide, toWorld };
const { cos, sin, hypot, atan2, min, max } = Math;
//: a cuántos metros de la puerta se llega y se queda, por fuera
const GATE_OUT = 1.3;
const clamp = (n, a, b) => max(a, min(b, n));

/** Todos los juegos en los que uno se monta: a los que alcanza un pase gratis. */
export const rideIds = () => (W.ATTRACTIONS || []).filter((A) => FERIA[A.kind]?.view3d?.ride).map((A) => A.id);

/** El juego al que se le puede entrar desde donde uno está: SÓLO junto a su puerta de entrada. null si ninguno. */
export function rideOffer(walk) {
  let best = null;
  if (free(walk)) for (const { A, near, exit } of ridesAround(walk)) if (near <= (A.station ? RIDES.gateReachM * 0.7 : RIDES.gateReachM) && near < exit && (!best || near < best.near)) best = { A, near };
  return best?.A ?? null;
}
/** El juego que uno tiene al lado sin estar en su entrada (también frente a la salida): para decirle por dónde es. */
export function entranceHint(walk) {
  if (!free(walk) || rideOffer(walk)) return null;
  const p = { ...walk.actor };
  return ridesAround(walk).filter(({ A, exit }) => exit <= RIDES.gateReachM || attractionContact(A, p, RIDES.reachM * ppm, ppm)).sort((a, b) => Math.min(a.near, a.exit) - Math.min(b.near, b.exit))[0]?.A ?? null;
}
const free = (walk) => walk?.phase === "walking" && walk.place === "feria" && !walk.visit && !walk.photo && !walk.library;
// cada juego con vuelta y a cuántos metros quedan sus dos puertas
function ridesAround(walk) {
  const out = [];
  for (const A of W.ATTRACTIONS || []) {
    const up = topOf(A); if (up && walk.isleZ != null && Math.abs(walk.isleZ - toWorld(rideAt(A), [0, 0, up.ride.V.standZ])[2]) < 2.5) { const p = toRide(up.ride, walk.actor), G = gatesOf(up.ride.V), to = (g) => hypot(p[0] - g.p[0], p[1] - g.p[1]); out.push({ A: up, near: to(G.in), exit: to(G.out) }); }
    if (!FERIA[A.kind]?.view3d?.ride || hypot(A.x - walk.actor.x, A.y - walk.actor.y) > 60 * ppm) continue;
    const ride = rideAt(A), p = toRide(ride, walk.actor), G = gatesOf(ride.V), to = (g) => hypot(p[0] - g.p[0], p[1] - g.p[1]);
    out.push({ A, near: to(G.in), exit: to(G.out) });
  }
  return out;
}

export function mountRide(walk, footing = () => true) {
  const A = rideOffer(walk);
  if (!A || state.paused || !economy.payRide(A.id, RIDES.price)) return false;
  const ride = A.ride || rideAt(A), { V, rM, S } = ride, M = motionOf(A, V, 0, 0), G = gatesOf(V), from = toRide(ride, walk.actor);
  // hasta la puerta de ENTRADA por fuera del juego, y ahí se espera el turno (`feriaGuests.js`): cuando la tanda baja, uno sube de primero
  const ok = (p) => footing(...toWorld(ride, p).slice(0, 2));
  walk.visit = {
    feria: true, id: A.id, kind: A.kind, ride, M, seat: null, side: null, may: null, rolling: false, gates: G, drive: !!S.drive, line: !!S.line,
    path: A.station ? [[...beyond(G.in, 0.4), V.standZ]] : [from, ...wayAround(V, rM, from, beyond(G.in, GATE_OUT), GATE_OUT, ok)], leg: { step: 0, h: V.standZ || 0 },
    stage: "walk", elapsed: 0, k: 0, view: "seat", out: 0, inside: 0, look: { yaw: 0, pitch: 0 }, wait: { yaw: 0, pitch: 0 }, orbit: { yaw: 0, pitch: 0 }, exit: { yaw: 0, pitch: 0, idleS: 9 }, start: { ...walk.actor },
    away: outsideYaw(ride, atan2(G.in.p[1], G.in.p[0]) + ride.rot),
  };
  study?.ride();
  walk.vx = walk.vy = 0; walk.isleZ = null;
  return true;
}
// desde dónde se mira de afuera: del lado de la entrada, corrido hasta que el ojo no caiga adentro de otro juego
function outsideYaw({ A, V }, yaw) {
  for (const d of [0.35, -0.35, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.5, -2.5, Math.PI]) {
    const at = { x: A.x + cos(yaw + d) * V.ride.viewM * ppm, y: A.y + sin(yaw + d) * V.ride.viewM * ppm };
    if (!(W.ATTRACTIONS || []).some((B) => B !== A && (FERIA[B.kind]?.view3d?.topM || 0) > V.ride.viewUpM && attractionContact(B, at, 3 * ppm, ppm))) return yaw + d;
  }
  return yaw + 0.35;
}

/** Bajándose o caminando a la salida. */
export const leavingRide = (trip) => trip?.stage === "away" || trip?.stage === "leave";
export function lookFromRide(trip, dx, dy) {
  // al bajarse y salir, el dedo gira la cámara alrededor de uno (`cameras/index.js → feriaPose`); quieta un rato, vuelve detrás
  if (leavingRide(trip)) { const E = trip.exit; E.yaw -= dx * 0.008; E.pitch = clamp(E.pitch + dy * 0.007, -0.95, 0.9); E.idleS = 0; return; }
  const seat = trip.view === "seat" && !trip.fixed && trip.stage !== "walk", L = trip.stage === "walk" ? trip.wait : seat ? trip.look : trip.orbit;
  L.yaw = seat ? clamp(L.yaw - dx * 0.006, -2.4, 2.4) : L.yaw - dx * 0.008;
  L.pitch = clamp(L.pitch - dy * 0.005 * (seat ? 1 : -1), seat ? -1.1 : -0.35, seat ? 1.1 : 0.9);
}
/** ¿Le toca escoger el carro? (el martillo: el de la izquierda o el de la derecha), mientras espera. */
export const sideChoice = (trip) => (trip?.feria && trip.stage === "walk" && trip.seat == null && !trip.side && trip.ride.S.sides ? Object.keys(trip.ride.S.sides) : null);
export function chooseSide(walk, side) { const trip = walk?.visit; if (sideChoice(trip)?.includes(side)) trip.side = side; }
/** «Bajar»: el juego termina la vuelta ahí mismo y frena. */
export function leaveFeriaRide(walk) { const trip = walk?.visit; if (trip?.feria && trip.stage === "ride" && !trip.line) trip.leave = true; }

/** ¿Le toca escoger por dónde sale? (la montaña rusa: la rampa de la feria o el puente colgante a la isla) */
export const exitChoice = (trip) => !!trip?.feria && !trip.to && !!forkOf(trip.ride.V) && ["brake", "leave", "away"].includes(trip.stage);
/** `to`: "feria" o "isla". */
export function chooseExit(walk, to) { const trip = walk?.visit; if (exitChoice(trip)) trip.to = to; }
// arriba del puente: sigue a la rampa, toma el puente a la isla, o espera a que escoja. false mientras espera
function atFork(trip) {
  const K = forkOf(trip.ride.V), { path, leg } = trip; if (!K) return true;
  const i = path.findIndex((p) => hypot(p[0] - K.at[0], p[1] - K.at[1]) < 0.01); if (leg.step <= i || trip.forked) return true;
  if (!trip.to) return false;
  trip.forked = true;
  if (trip.to === "isla") { trip.path = [...path.slice(0, i + 1), ...K.to]; trip.isle = K.to.at(-1)[2]; }
  return true;
}
// EL CARRITO CHOCÓN: la perilla (o las teclas) dice hacia dónde; el carrito gira hacia ahí y rebota contra lo que toque
function driveCar(trip, dt, [right, ahead]) {
  const { ride: { V, rM }, M } = trip, D = V.ride, C = M.car, pull = min(1, hypot(right, ahead));
  if (pull > 0.12) {
    const back = ahead < -0.55 * pull && Math.abs(right) < 0.6 * pull;
    if (!back) C.ang += clamp(atan2(right, max(ahead, 0.05)), -1, 1) * D.turnRS * dt * pull;
    const go = back ? -0.55 : pull;
    C.vu += (cos(C.ang) * D.speedMS * go - C.vu) * min(1, dt * D.accelMS2 / D.speedMS * 1.8);
    C.vv += (sin(C.ang) * D.speedMS * go - C.vv) * min(1, dt * D.accelMS2 / D.speedMS * 1.8);
  } else { const k = Math.exp(-dt * 1.6); C.vu *= k; C.vv *= k; }
  C.u += C.vu * dt; C.v += C.vv * dt; C.hit = max(0, C.hit - dt);
  const hw = V.halfK[0] * V.innerK * rM - D.bodyM, hh = V.halfK[1] * V.innerK * rM - D.bodyM, was = C.hit;
  if (Math.abs(C.u) > hw) { C.u = Math.sign(C.u) * hw; if (C.vu * C.u > 0) { C.hit = min(0.3, Math.abs(C.vu) * 0.08); C.vu *= -D.bounce; } }
  if (Math.abs(C.v) > hh) { C.v = Math.sign(C.v) * hh; if (C.vv * C.v > 0) { C.hit = min(0.3, Math.abs(C.vv) * 0.08); C.vv *= -D.bounce; } }
  for (let i = 1; i < V.drive.n; i++) {
    const o = rinkCar(V, rM, M, i).p, du = C.u - o[0], dv = C.v - o[1], d = hypot(du, dv) || 0.01, over = D.bodyM * 2 - d;
    if (over <= 0) continue;
    const nu = du / d, nv = dv / d, into = -(C.vu * nu + C.vv * nv), b = (M.bumps ??= {})[i] ??= [0, 0];
    C.u += nu * over * 0.5; C.v += nv * over * 0.5; b[0] -= nu * over * 0.5; b[1] -= nv * over * 0.5;
    const push = max(1.2, into * (1 + D.bounce));
    C.vu += nu * push; C.vv += nv * push; b[0] -= nu * push * 0.12; b[1] -= nv * push * 0.12;
    // ni a él lo saca de la pista
    b[0] = clamp(b[0], -2.5, 2.5); b[1] = clamp(b[1], -2, 2); C.hit = 0.3;
  }
  if (C.hit > was + 0.15) trip.bumped = (trip.bumped || 0) + 1;
}

function sit(walk, trip, F, k) {
  trip.seatFrame = F;
  Object.assign(trip, sitDown(walk, trip.ride, trip.stand, F, k, trip.facing));
}

/** Un cuadro de la vuelta. `want`: la perilla o las teclas, [derecha, adelante]. Devuelve true mientras dure. */
export function updateFeriaVisit(walk, dt, want) {
  const trip = walk.visit;
  if (!trip?.feria) return false;
  const { ride, M } = trip, { V, rM, form, S } = ride;
  takeTurn(trip);
  // mientras uno va adentro, el juego lo avanza ESTE paso; antes, su reloj de siempre
  if (trip.stage !== "walk") M.sim = true;
  if (M.sim) advanceMotion(ride, M, dt);
  const { seat } = trip, F = () => seatFrame(form, V, rM, M, seat);
  trip.basis = trip.rider = trip.reach = null;
  if (trip.stage === "walk") {
    // hasta el portón, y ahí se espera de cara al juego
    trip.there = follow(walk, ride, trip.leg, trip.path, dt);
    if (trip.there) { const n = trip.gates.in.n, to = atan2(-n[1], -n[0]) + ride.rot; walk.actor.ang += atan2(sin(to - walk.actor.ang), cos(to - walk.actor.ang)) * min(1, dt * 7); }
    if (trip.there && trip.may === "in") { trip.path = wayIn(ride, F(), "in", GATE_OUT, M); trip.leg.step = 0; trip.stage = "enter"; }
  } else if (trip.stage === "enter") {
    if (follow(walk, ride, trip.leg, trip.path, dt, RIDES.innerK)) { trip.stage = "board"; trip.k = 0; trip.stand = trip.path.at(-1); trip.facing = walk.actor.ang; }
  } else if (trip.stage === "board") {
    trip.k = min(1, trip.k + dt / RIDES.boardS);
    sit(walk, trip, F(), trip.k);
    // el juego arranca con todos arriba y todo cerrado
    if (trip.k >= 1 && trip.rolling) {
      trip.stage = "ride"; trip.elapsed = 0;
      if (trip.drive) { const c = rinkCar(V, rM, M, seat); M.car = { u: c.p[0], v: c.p[1], ang: atan2(c.f[1], c.f[0]), vu: 0, vv: 0, hit: 0 }; }
    }
  } else if (trip.stage === "ride") {
    trip.elapsed += dt;
    if (trip.drive) driveCar(trip, dt, want);
    sit(walk, trip, F(), 1);
    // EL TELEFÉRICO lleva hasta la otra estación, y ahí se baja todo el mundo
    if (trip.arrive && trip.arrive.A !== ride.A) {
      study?.arrival(false);
      trip.stage = "brake"; trip.leave = trip.off = true; trip.ride = trip.arrive; trip.gates = gatesOf(trip.ride.V);
    } else if (!trip.line && (trip.leave || M.over || trip.elapsed >= V.ride.cycleS)) {
      // Al frenar siempre queda leave=true. Guardar primero la causa de la salida.
      study?.arrival(!!trip.leave);
      trip.stage = "brake"; trip.leave = true;
    }
  } else if (trip.stage === "brake") {
    if (trip.drive) { const k = Math.exp(-dt * 3); M.car.vu *= k; M.car.vv *= k; driveCar(trip, dt, [0, 0]); }
    sit(walk, trip, F(), 1);
    if (M.docked && trip.may === "out") {
      trip.stage = "leave"; trip.k = 1;
      trip.path = wayIn(ride, F(), "out", GATE_OUT, M).reverse();
      trip.stand = trip.path[0]; trip.facing = headingOf(ride, trip.stand, trip.path[1]); trip.leg = { step: 1, h: trip.stand[2] };
    }
  } else if (trip.stage === "leave") {
    trip.k = max(0, trip.k - dt / RIDES.boardS);
    sit(walk, trip, F(), trip.k);
    if (!trip.k) { trip.stage = "away"; trip.leg = { step: 1, h: trip.stand[2] }; trip.rider = trip.basis = null; M.mine = null; }
  } else if (atFork(trip) && follow(walk, ride, trip.leg, trip.path, dt, RIDES.innerK * exitPace(trip))) {
    dropFeriaVisit(walk);
    walk.footHeightM = 0; walk.cam = null; walk.checkPath = true;
    // en la otra estación, en el muelle de la Tuca Loca y en el puente colgante, los pies quedan en la isla
    const high = V.standZ || trip.isle || V.gates.outZ; if (high) { walk.isleZ = toWorld(ride, [0, 0, high])[2]; walk.footHeightM = walk.isleZ - floorAt(walk.actor.x, walk.actor.y); }
    const arm = trip.shown || trip.cam; walk.lookYaw = walk.cameraFacing = arm?.yaw ?? walk.actor.ang;
    if (arm && !trip.fixed) walk.handoff = { arm: { ...trip.cam, ...arm }, k: 0 };
    // y si la puerta da a un sendero, uno sigue caminando hasta donde ese sendero termina
    const on = trip.isle ? V.landing.bridge.isle.trail : V.gates.trail; if (on) startTrail(walk, on, trip.exit.idleS);
    delete walk.visit;
    return true;
  }
  // la cámara (`render/cameras/rideCamera.js`): `inside` entra a los ojos de quien ya se sentó, y al bajar sale antes
  // de que se pare; `out` se va a la vista de afuera. Con movimiento reducido, de afuera todo el rato
  const C = EFFECTS.view3d.cameras.mount, aboard = trip.stage === "ride" || trip.stage === "brake" || (trip.stage === "board" && trip.k >= 1);
  const ease = (v, on, s) => clamp(v + (on ? dt : -dt) / s, 0, 1);
  // (de una vista a la otra, las dos a la misma velocidad: juntas suman siempre una)
  const swap = aboard && !trip.fixed && (trip.view === "seat" ? trip.out : trip.inside) > 0;
  trip.out = ease(trip.out, trip.fixed ? trip.stage !== "away" : aboard && trip.view !== "seat", swap ? C.swapS : C.outS);
  trip.inside = ease(trip.inside, trip.view === "seat" && !trip.fixed && aboard, swap ? C.swapS : C.insideS);
  return true;
}
/** Si se corta el paseo (salir al menú), el juego sigue con la gente de su fila. */
export function dropFeriaVisit(walk) {
  const trip = walk?.visit;
  if (!trip?.feria) return;
  dropTurn(trip); trip.M.sim = false; trip.M.mine = null;
}
