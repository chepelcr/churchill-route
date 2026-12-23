// LAS FILAS DE LA FERIA — cada juego tiene la suya junto a la puerta de entrada. Al terminar la tanda se abre el portón de
// salida y bajan los que ya dieron sus vueltas (`swapN` a la vez, uno detrás de otro por las gradas); se cierra, se abre el
// de entrada, sube la misma cantidad de la fila, se sientan, se cierra todo y el juego arranca. Quien bajó ya no vuelve
// solo a la fila: sigue su paseo (`feriaLife.js`), y de ahí viene también la gente nueva.
//
// Suben y bajan por el mismo camino y con los mismos gestos que vos (`feriaTrip.js`). El juego se mueve con su reloj de
// siempre (`feriaRides.js → motionOf`): acá sólo se le pide que pare y que siga. Cuando vas a montarte vos, el turno es
// tuyo (`claimRide`): quien ya iba en las gradas termina, y la fila espera.
import { WORLD2D as W } from "../world2d/index.js";
import { PX_PER_M as ppm } from "../domain/units.js";
import { SEATS, brakeTo, gateK, occupied, openGate, release, seatCount, seatFrame } from "./feriaMotion.js";
import { gatesOf, guestDoor, queueMarks } from "./feriaGates.js";
import { liveMotion, rideAt } from "./feriaRides.js";
import { RIDES, follow, headingOf, sitDown, toWorld, wayIn } from "./feriaTrip.js";
import { state } from "./state.js";
import { tuning } from "./tuning.js";

const Q = RIDES.queue, { min, max, hypot, atan2 } = Math;
const lines = new Map();
const turn = (a, b) => atan2(Math.sin(b - a), Math.cos(b - a));

/** ¿Hay alguien subiendo o bajando? */
const busy = (f) => f && !["run", "stopOut", "stopIn"].includes(f.at);
/** El turno del jugador: true cuando el juego ya es suyo. */
export function claimRide(ride, M) {
  const f = lines.get(ride.A.id);
  if (f) { f.claimed = true; if (busy(f)) return false; f.at = "run"; f.t = 0; f.outs = []; f.ins = []; }
  return !M.gates || (gateK(M, "in") <= 0 && gateK(M, "out") <= 0);
}
export function unclaimRide(ride) { const f = lines.get(ride.A.id); if (!f) return; const M = liveMotion(ride.A); f.claimed = false; f.at = "run"; f.t = 0; if (M && !M.sim) release(M); }

// quien camina, para `feriaTrip.js`: la persona es su propio actor
const walker = (pe) => (pe.who ??= { actor: pe, get footHeightM() { return pe.foot; }, set footHeightM(h) { pe.foot = h; } });

// `hire(n)`: `n` personas nuevas, ya en sus grupitos (`feriaLife.js`)
function create(ride, M, footing, hire) {
  const { A, V, form } = ride, marks = queueMarks(V, Q.max, (p) => footing(...toWorld(ride, p).slice(0, 2)));
  const f = { ride, marks, queue: [], movers: [], outs: [], ins: [], free: [], coming: 0, at: "run", t: Q.firstS + (A.x * 0.37 + A.y * 0.61) % Q.spreadS, turn: 0 };
  // los que ya van montados son los de siempre; su cuerpo lo pinta el juego hasta que se levantan
  M.seats = {};
  const on = [...Array(seatCount(form, V)).keys()].filter((i) => occupied(form, V, i));
  hire(on.length, A).forEach((pe, k) => { pe.hidden = true; pe.since = -on[k]; M.seats[on[k]] = pe; });
  hire(min(marks.length, tuning.quality().feriaQueue ?? Q.n), A).forEach((pe, i) => { const [x, y] = toWorld(ride, marks[i]); Object.assign(pe, { x, y, ang: marks[i][2] + ride.rot }); f.queue.push(pe); });
  return f;
}
// las plazas que se atienden en la misma parada: el mismo carro frente a la misma puerta
const berth = ({ V, rM, S }, i) => `${S.unit(i, V)}:${S.dock == null ? "" : S.angle(V, i, rM).toFixed(3)}`;
function parcel(ride, seats) {
  const by = new Map();
  for (const i of seats) { const k = berth(ride, i); if (!by.has(k)) by.set(k, []); by.get(k).push(i); }
  return [...by.values()].slice(0, Q.stops);
}
// a quién le toca bajarse: quien lleva más vueltas; en la pista, el carrito que quedó más cerca de la salida
function nextOut({ ride, ride: { form, V, rM, S } }, M, n) {
  const on = Object.keys(M.seats).map(Number).filter((i) => M.seats[i] && (!S.reach || S.reach(i, V)));
  if (S.drive) { const g = gatesOf(V).out.p, d = (i) => { const p = seatFrame(form, V, rM, M, i).p; return hypot(p[0] - g[0], p[1] - g[1]); }; on.sort((a, b) => d(a) - d(b)); }
  // en el teleférico, la góndola que viene llegando
  else if (S.left) on.sort((a, b) => S.left(ride, M, a) - S.left(ride, M, b));
  else on.sort((a, b) => M.seats[a].since - M.seats[b].since);
  return on.slice(0, n);
}
const readyN = (f) => { let n = 0; while (n < f.queue.length && f.queue[n].spot === n) n++; return n; };
const lengthOf = (path) => path.reduce((n, p, i) => i ? n + hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) : 0, 0);

function tick(f, M, dt, leave) {
  const { ride } = f, { V, rM, form, S } = ride, G = gatesOf(V), OUT = guestDoor(V), swap = S.swapN ?? Q.swapN, pace = f.claimed ? 1.6 : 1, walk = RIDES.innerK * Q.walkMS / RIDES.walkMS * pace;
  const seatOf = (i) => seatFrame(form, V, rM, M, i, form === "wheel"), stop = (key, i) => brakeTo(ride, M, S.dock === "rim" ? G[key].a : S.dock, i);
  const go = (at) => { f.at = at; f.t = 0; };
  // los que suben o bajan juntos van en fila: por el portón pasa uno cada `stepS`
  const file = (key) => {
    const speed = RIDES.innerK * Q.walkMS, out = key === "out";
    const list = f.batch.map((seat) => { const path = wayIn(ride, seatOf(seat), out ? OUT : key, Q.offM, M); if (out) path.reverse(); return { seat, path, len: lengthOf(path) }; }).sort((a, b) => out ? a.len - b.len : b.len - a.len);
    let eta = -Infinity;
    for (const m of list) { m.wait = out ? max(0, eta + Q.stepS - m.len / speed) : max(0, eta + Q.stepS); eta = m.wait + (out ? m.len / speed : 0); }
    return list;
  };
  const inside = () => {
    if (S.left) f.free.sort((a, b) => S.left(ride, M, a, true) - S.left(ride, M, b, true));
    const n = min(f.free.length, readyN(f), swap);
    f.ins = n && !f.claimed ? parcel(ride, f.free.slice(0, n)) : [];
    if (f.ins.length) { f.batch = f.ins.shift(); stop("in", f.batch[0]); go("stopIn"); } else { if (!f.claimed) release(M); go("run"); }
  };
  f.t += dt;
  switch (f.at) {
    case "run": {
      if (f.claimed || !f.marks.length) return;
      // los péndulos terminan su tanda solos; los demás, a su tiempo
      if (V.pendulum?.turns ? !(M.over && M.docked) : f.t < Q.runS) return;
      const ready = readyN(f), n = min(swap, ready ? ready - f.free.length : f.free.length < swap ? 1 : 0);
      f.outs = n > 0 ? parcel(ride, nextOut(f, M, n)) : [];
      if (f.outs.length) { f.batch = f.outs.shift(); stop("out", f.batch[0]); go("stopOut"); }
      else if (ready && f.free.length) inside();
      else f.t = Q.runS - Q.retryS;
      return;
    }
    case "stopOut":
      if (!M.docked) return;
      openGate(ride, M, OUT, f.batch[0]); go("openOut"); return;
    case "openOut":
      if (gateK(M, OUT) < 0.85) return;
      f.movers = file("out").map((m) => ({ ...m, k: 1 })); go("outs"); return;
    case "outs":
      for (const m of [...f.movers]) {
        if ((m.wait -= dt) > 0) continue;
        if (!m.pe) { m.pe = M.seats[m.seat]; m.pe.hidden = false; M.seats[m.seat] = null; f.free.push(m.seat); }
        if (m.k > 0) {
          m.k = max(0, m.k - dt * pace / RIDES.boardS);
          Object.assign(m.pe, sitDown(walker(m.pe), ride, m.path[0], seatOf(m.seat), m.k, headingOf(ride, m.path[0], m.path[1])));
          if (!m.k) { m.pe.rider = m.pe.basis = m.pe.reach = null; m.leg = { step: 1, h: m.path[0][2] }; }
        } else if (follow(walker(m.pe), ride, m.leg, m.path, dt, walk)) { m.pe.foot = 0; f.movers.splice(f.movers.indexOf(m), 1); leave(m.pe, ride); }
      }
      if (!f.movers.length) { openGate(ride, M, OUT, f.batch[0], false); go("closeOut"); }
      return;
    case "closeOut":
      if (gateK(M, OUT) > 0) return;
      if (f.outs.length && !f.claimed) { f.batch = f.outs.shift(); stop("out", f.batch[0]); go("stopOut"); } else inside();
      return;
    case "stopIn":
      if (!M.docked) return;
      openGate(ride, M, "in", f.batch[0]); go("openIn"); return;
    case "openIn":
      if (gateK(M, "in") < 0.85) return;
      f.movers = file("in").map((m) => ({ ...m, k: 0, pe: f.queue.shift(), leg: { step: 0, h: 0 } })).filter((m) => m.pe);
      for (const m of f.movers) f.free.splice(f.free.indexOf(m.seat), 1);
      go("ins"); return;
    case "ins":
      for (const m of [...f.movers]) {
        if ((m.wait -= dt) > 0) continue;
        if (!m.up) { if (follow(walker(m.pe), ride, m.leg, m.path, dt, walk)) { m.up = true; m.facing = m.pe.ang; } continue; }
        m.k = min(1, m.k + dt * pace / RIDES.boardS);
        Object.assign(m.pe, sitDown(walker(m.pe), ride, m.path.at(-1), seatOf(m.seat), m.k, m.facing));
        if (m.k < 1) continue;
        Object.assign(m.pe, { hidden: true, since: ++f.turn, spot: null, rider: null, basis: null, reach: null });
        M.seats[m.seat] = m.pe; f.movers.splice(f.movers.indexOf(m), 1);
      }
      if (!f.movers.length) { openGate(ride, M, "in", f.batch[0], false); go("closeIn"); }
      return;
    case "closeIn":
      if (gateK(M, "in") > 0) return;
      if (f.ins.length && !f.claimed) { f.batch = f.ins.shift(); stop("in", f.batch[0]); go("stopIn"); return; }
      if (!f.claimed) release(M);
      go("run");
  }
}
/** Un paso hacia `goal` (px), mirando a donde va y, al llegar, a `look`. true al llegar. `blocked(x, y)`: si ahí no puede. */
export function stepTo(pe, goal, look, dt, blocked, paceK = 1) {
  const dx = goal[0] - pe.x, dy = goal[1] - pe.y, d = hypot(dx, dy), go = pe.v * paceK * ppm * dt;
  if (d <= go) { pe.x = goal[0]; pe.y = goal[1]; if (look != null) pe.ang += turn(pe.ang, look) * min(1, dt * 6); return true; }
  const x = pe.x + dx / d * go, y = pe.y + dy / d * go;
  if (blocked?.(x, y)) return false;
  pe.x = x; pe.y = y; pe.ang += turn(pe.ang, atan2(dy, dx)) * min(1, dt * 7); pe.ph += dt * 5;
  return false;
}
/** Nadie le pasa por encima a tu personaje. */
export const inYourWay = (pe) => {
  const me = state.parkWalk?.actor;
  return me ? (x, y) => { const d = hypot(x - me.x, y - me.y); return d < 1.05 * ppm && d < hypot(pe.x - me.x, pe.y - me.y); } : null;
};

/** Un paso de todas las filas. `footing(x, y)`: si ahí se puede estar de pie; `leave(persona, juego)`: quien ya se bajó. */
export function advanceLines(dt, footing, hire, leave) {
  for (const A of W.ATTRACTIONS || []) {
    let f = lines.get(A.id);
    const M = liveMotion(A);
    if (!M) continue;
    if (!f) {
      const ride = rideAt(A);
      if (!ride?.V.ride || !ride.V.gates || M.sim) continue;
      lines.set(A.id, f = create(ride, M, footing, hire));
    }
    if (!M.sim) tick(f, M, dt, leave);
    f.queue.forEach((pe, i) => { const m = f.marks[min(i, f.marks.length - 1)], [x, y] = toWorld(f.ride, m); if (stepTo(pe, [x, y], m[2] + f.ride.rot, dt, inYourWay(pe))) pe.spot = i; else if (pe.spot !== i) pe.spot = null; });
  }
}
/** La feria quedó lejos: los juegos vuelven a la gente de siempre. */
export function closeLines() {
  for (const { ride } of lines.values()) { const M = liveMotion(ride.A); if (M && !M.sim) delete M.seats; }
  lines.clear();
}
/** Los juegos a cuya fila le caben `n` más, contando a los que ya vienen de camino. */
export const openTo = (n) => [...lines.values()].filter((f) => f.marks.length - f.queue.length - f.coming >= n);
/** De dónde se entra a la fila: [x, y] px, por fuera de su último puesto. */
export function tailOf(f) {
  const last = f.marks[min(f.queue.length, f.marks.length - 1)], ring = f.ride.V.gates.ringM, r = hypot(last[0], last[1]);
  const n = ring ? [last[0] / r, last[1] / r] : gatesOf(f.ride.V).in.n;
  return toWorld(f.ride, [last[0] + n[0] * Q.passM, last[1] + n[1] * Q.passM]).slice(0, 2);
}
export function joinLine(f, pe) { f.coming = max(0, f.coming - 1); pe.spot = null; f.queue.push(pe); }
/** Cómo va la fila de un juego (para las pruebas). */
export const lineOf = (id) => lines.get(id);
