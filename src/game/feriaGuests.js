// LA GENTE QUE HACE FILA EN LA FERIA — como en el carrusel de la villa: cada juego tiene su fila junto a la puerta de
// entrada; cuando termina la tanda, el portón de salida se abre y alguien se levanta, baja las gradas y se va; después se
// abre el de entrada, la primera persona de la fila sube, se sienta, se cierra todo y el juego arranca. Quien bajó da la
// vuelta por fuera y se pone al final de la fila.
//
// Suben y bajan por el mismo camino y con los mismos gestos que vos (`feriaTrip.js`). El juego se mueve con su reloj de
// siempre (`feriaRides.js → motionOf`): acá sólo se le pide que pare y que siga. Cuando vas a montarte vos, el turno es
// tuyo (`claimRide`): quien ya iba en las gradas termina, y la fila espera.
import { WORLD2D as W } from "../world2d/index.js";
import { lookFor } from "../avatar/people.js";
import { PX_PER_M as ppm } from "../domain/units.js";
import { SEATS, brakeTo, gateK, occupied, openGate, release, seatCount, seatFrame } from "./feriaMotion.js";
import { gatesOf, queueMarks, wayAround } from "./feriaGates.js";
import { liveMotion, rideAt } from "./feriaRides.js";
import { RIDES, follow, headingOf, sitDown, toRide, toWorld, wayIn } from "./feriaTrip.js";
import { pedestrians, state } from "./state.js";
import { tuning } from "./tuning.js";

const Q = RIDES.queue, { min, max, hypot, atan2 } = Math;
const fairs = new Map();
const turn = (a, b) => atan2(Math.sin(b - a), Math.cos(b - a));

/** ¿Hay alguien subiendo o bajando? */
const busy = (f) => f && !["run", "stopOut", "stopIn"].includes(f.at);
/** El turno del jugador: true cuando el juego ya es suyo. */
export function claimRide(ride, M) {
  const f = fairs.get(ride.A.id);
  if (f) { f.claimed = true; if (busy(f)) return false; f.at = "run"; f.t = 0; }
  return !M.gates || (gateK(M, "in") <= 0 && gateK(M, "out") <= 0);
}
export function unclaimRide(ride) { const f = fairs.get(ride.A.id); if (!f) return; const M = liveMotion(ride.A); f.claimed = false; f.at = "run"; f.t = 0; if (M && !M.sim) release(M); }

const person = (A, V, n) => ({
  kind: "paseante", feriaGuest: A.id, persistent: true, _avatar: lookFor((V.person || V.car.person).wardrobe, `${A.id}:fila:${n}`),
  v: Q.walkMS * (0.92 + (n * 0.37 % 1) * 0.2), ph: n * 1.7, hue: n * 47 % 360, ang: 0, x: A.x, y: A.y, foot: 0,
});
// quien camina, para `feriaTrip.js`: la persona es su propio actor
const walker = (pe) => (pe.who ??= { actor: pe, get footHeightM() { return pe.foot; }, set footHeightM(h) { pe.foot = h; } });

function create(ride, M, footing) {
  const { A, V, form } = ride, want = tuning.quality().feriaQueue ?? Q.n;
  const marks = queueMarks(V, want, (p) => footing(...toWorld(ride, p).slice(0, 2)));
  const f = { ride, marks, people: [], queue: [], walking: [], at: "run", t: Q.firstS + (A.x * 0.37 + A.y * 0.61) % Q.spreadS, empty: null };
  const join = (pe) => { f.people.push(pe); pedestrians.push(pe); };
  let n = 0;
  // los que ya van montados son los de siempre; su cuerpo lo pinta el juego hasta que se levantan
  M.seats = {};
  for (let i = 0; i < seatCount(form, V); i++) if (occupied(form, V, i)) { const pe = person(A, V, n++); pe.hidden = true; pe.since = -i; M.seats[i] = pe; join(pe); }
  if (marks.length) for (const m of marks) { const pe = person(A, V, n++), [x, y] = toWorld(ride, m); Object.assign(pe, { x, y, ang: m[2] + ride.rot }); f.queue.push(pe); join(pe); }
  return f;
}
function drop(f, M) {
  for (const pe of f.people) pe.dead = true;
  if (M && !M.sim) delete M.seats;
}
const reachable = ({ S, V }, i) => !S.reach || S.reach(i, V);
// a quién le toca bajarse: quien lleva más vueltas; en la pista, el carrito que quedó más cerca de la salida
function nextOut({ ride, ride: { form, V, rM, S } }, M) {
  const on = Object.keys(M.seats).map(Number).filter((i) => M.seats[i] && reachable(ride, i));
  if (S.drive) { const g = gatesOf(V).out.p, d = (i) => { const p = seatFrame(form, V, rM, M, i).p; return hypot(p[0] - g[0], p[1] - g[1]); }; return on.sort((a, b) => d(a) - d(b))[0]; }
  return on.sort((a, b) => M.seats[a].since - M.seats[b].since)[0];
}

function tick(f, M, dt, footing) {
  const { ride } = f, { V, rM, form, S } = ride, G = gatesOf(V), rim = S.dock === "rim", pace = f.claimed ? 1.6 : 1;
  const F = () => seatFrame(form, V, rM, M, f.seat, form === "wheel"), stop = (key) => brakeTo(ride, M, rim ? G[key].a : S.dock, f.seat);
  const go = (at) => { f.at = at; f.t = 0; };
  f.t += dt;
  switch (f.at) {
    case "run": {
      if (f.claimed || !f.marks.length) return;
      // los péndulos terminan su tanda solos; los demás, a su tiempo
      if (V.pendulum?.turns ? !(M.over && M.docked) : f.t < Q.runS) return;
      if (f.empty == null) { f.seat = nextOut(f, M); if (f.seat == null) return; stop("out"); go("stopOut"); }
      else if (ready(f)) { f.seat = f.empty; stop("in"); go("stopIn"); }
      return;
    }
    case "stopOut":
      if (!M.docked) return;
      openGate(ride, M, "out", f.seat); go("openOut"); return;
    case "openOut":
      if (gateK(M, "out") < 0.85) return;
      f.who = M.seats[f.seat]; f.who.hidden = false; M.seats[f.seat] = null; f.empty = f.seat;
      f.path = wayIn(ride, F(), "out", Q.offM, M).reverse(); f.k = 1; go("rise");
      // falls through
    case "rise":
      f.k = max(0, f.k - dt * pace / RIDES.boardS);
      Object.assign(f.who, sitDown(walker(f.who), ride, f.path[0], F(), f.k, headingOf(ride, f.path[0], f.path[1])));
      if (!f.k) { f.who.rider = f.who.basis = f.who.reach = null; f.leg = { step: 1, h: f.path[0][2] }; go("goOut"); }
      return;
    case "goOut":
      if (!follow(walker(f.who), ride, f.leg, f.path, dt, RIDES.innerK * Q.walkMS / RIDES.walkMS * pace)) return;
      // afuera: da la vuelta por detrás de la fila y se pone al final
      f.who.foot = 0; openGate(ride, M, "out", f.seat, false);
      back(f, f.who, footing); f.who = null; go("closeOut"); return;
    case "closeOut":
      if (gateK(M, "out") > 0) return;
      if (f.claimed) { go("run"); return; }
      if (!ready(f)) { if (f.t > Q.giveUpS) { release(M); go("run"); } return; }
      stop("in"); go("stopIn"); return;
    case "stopIn":
      if (!M.docked) return;
      openGate(ride, M, "in", f.seat); go("openIn"); return;
    case "openIn":
      if (gateK(M, "in") < 0.85) return;
      f.who = f.queue.shift(); f.path = wayIn(ride, F(), "in", Q.offM, M); f.leg = { step: 0, h: 0 }; go("goIn"); return;
    case "goIn":
      if (!follow(walker(f.who), ride, f.leg, f.path, dt, RIDES.innerK * Q.walkMS / RIDES.walkMS * pace)) return;
      f.k = 0; f.facing = f.who.ang; go("sit"); return;
    case "sit":
      f.k = min(1, f.k + dt * pace / RIDES.boardS);
      Object.assign(f.who, sitDown(walker(f.who), ride, f.path.at(-1), F(), f.k, f.facing));
      if (f.k < 1) return;
      f.who.hidden = true; f.who.since = (f.turn = (f.turn || 0) + 1); f.who.rider = f.who.basis = f.who.reach = null;
      M.seats[f.seat] = f.who; f.who = null; f.empty = null; openGate(ride, M, "in", f.seat, false); go("closeIn"); return;
    case "closeIn":
      if (gateK(M, "in") > 0) return;
      if (!f.claimed) release(M);
      go("run");
  }
}
const ready = (f) => f.queue.length > 0 && f.queue[0].spot === 0;
// de la salida al final de la fila, por fuera
function back(f, pe, footing) {
  const { ride } = f, from = toRide(ride, pe), last = f.marks.at(-1), wide = Q.offM + Q.passM, ring = ride.V.gates.ringM;
  // el último puesto visto desde afuera, para no atravesar la fila
  const n = ring ? [last[0] / hypot(last[0], last[1]), last[1] / hypot(last[0], last[1])] : gatesOf(ride.V).in.n;
  const side = [last[0] + n[0] * Q.passM, last[1] + n[1] * Q.passM], ok = (p) => footing(...toWorld(ride, p).slice(0, 2));
  pe.path = [...wayAround(ride.V, ride.rM, from, side, wide, ok), last.slice(0, 2)]; pe.leg = { step: 0, h: 0 };
  f.walking.push(pe);
}
function step(pe, goal, look, dt, blocked) {
  const dx = goal[0] - pe.x, dy = goal[1] - pe.y, d = hypot(dx, dy), go = pe.v * ppm * dt;
  if (d <= go) { pe.x = goal[0]; pe.y = goal[1]; if (look != null) pe.ang += turn(pe.ang, look) * min(1, dt * 6); return true; }
  const x = pe.x + dx / d * go, y = pe.y + dy / d * go;
  if (blocked?.(x, y)) return false;
  pe.x = x; pe.y = y; pe.ang += turn(pe.ang, atan2(dy, dx)) * min(1, dt * 7); pe.ph += dt * 5;
  return false;
}
function crowd(f, dt) {
  const { ride } = f, me = state.parkWalk?.actor;
  // nadie le pasa por encima a tu personaje
  const inWay = (pe) => (x, y) => me && hypot(x - me.x, y - me.y) < 1.05 * ppm && hypot(x - me.x, y - me.y) < hypot(pe.x - me.x, pe.y - me.y);
  f.queue.forEach((pe, i) => { const m = f.marks[min(i, f.marks.length - 1)], [x, y] = toWorld(ride, m); if (step(pe, [x, y], m[2] + ride.rot, dt, inWay(pe))) pe.spot = i; });
  for (const pe of [...f.walking]) {
    const goal = pe.path[pe.leg.step], [x, y] = toWorld(ride, goal);
    if (step(pe, [x, y], null, dt, inWay(pe)) && ++pe.leg.step >= pe.path.length) { pe.spot = null; f.walking.splice(f.walking.indexOf(pe), 1); f.queue.push(pe); }
  }
}

/** Un paso de todas las filas. `footing(x, y)`: si ahí se puede estar de pie (`parkWalk.js → feriaFooting`). */
export function advanceFeriaGuests(dt, footing, cam) {
  for (const A of W.ATTRACTIONS || []) {
    let f = fairs.get(A.id);
    const M = liveMotion(A), near = M && hypot(A.x - cam.x, A.y - cam.y) < Q.nearM * ppm;
    if (f && (!near || !pedestrians.includes(f.people[0]))) { drop(f, M); fairs.delete(A.id); f = null; }
    if (!near) continue;
    if (!f) {
      const ride = rideAt(A);
      if (!ride?.V.ride || !ride.V.gates || M.sim || !W.tileResident(A.x, A.y)) continue;
      fairs.set(A.id, f = create(ride, M, footing));
      if (!f.people.length) continue;
    }
    if (!M.sim) tick(f, M, dt, footing);
    crowd(f, dt);
  }
}
/** Cómo va la fila de un juego (para las pruebas). */
export const fairOf = (id) => fairs.get(id);
