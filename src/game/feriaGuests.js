// LAS FILAS Y LAS TANDAS DE LA FERIA — cada juego tiene su fila junto a la puerta de entrada, con gente para llenarlo entero. Al
// terminar la tanda el juego para, se abren el portón de salida y las puertas de los carros y bajan TODOS; después entran los
// de la fila hasta llenarlo —vos de primero, si te vas a montar—, se cierra y arranca. Quien bajó no vuelve solo a la fila:
// sigue su paseo (`feriaLife.js`), y de ahí viene también la gente nueva.
//
// Tres formas de hacerlo: la tanda entera en una parada (`batch`), la rueda y el pulpo, de carro en carro (`wheel`), y el teleférico, que
// no espera tandas: para cuando una góndola con gente llega a una estación, y lo que se sube en una se baja en la otra (`cable`).
//
// Suben y bajan por el mismo camino y con los mismos gestos que vos (`feriaTrip.js`). El juego es de su fila: ella le pide parar y
// seguir, y abre y cierra todo. Tu viaje (`feriaVisit.js`) sólo pide turno (`takeTurn`) y espera a que le digan `may` "in" o "out".
import { WORLD2D as W } from "../world2d/index.js";
import { PX_PER_M as ppm } from "../domain/units.js";
import { SEATS, brakeTo, doorK, gateK, gateKey, release, seatCount, seatFrame, setDoor, setGate } from "./feriaMotion.js";
import { cabinS, cableLoop, stopRoom } from "./cableway.js";
import { forkOf, gatesOf, queueMarks } from "./feriaGates.js";
import { liveMotion, rideAt, topOf } from "./feriaRides.js";
import { RIDES, floorAt, follow, headingOf, sitDown, toRide, toWorld, wayIn } from "./feriaTrip.js";
import { state } from "./state.js";

const Q = RIDES.queue, { min, max, abs, hypot, atan2 } = Math, WALK = Q.walkMS / RIDES.walkMS;
const lines = new Map();
const turn = (a, b) => atan2(Math.sin(b - a), Math.cos(b - a));

// ── TU TURNO ──
/** Tu viaje se pone de primero en la fila de su juego. false mientras la fila no exista (la feria apenas abre). */
export function takeTurn(trip) { const f = lines.get(trip.id); if (f) f.you = trip; return !!f; }
export function dropTurn(trip) { const f = lines.get(trip.id); if (f?.you === trip) f.you = null; }
const waits = (you) => you?.stage === "walk", aboard = (you) => !!you && ["board", "ride"].includes(you.stage), ends = (you) => you?.stage === "brake";
// ¿va todavía entre su asiento y la plataforma?
const crossing = (you) => !!you && (["enter", "leave"].includes(you.stage) || (you.stage === "board" && you.k < 1) || (you.stage === "away" && you.leg.step < 3));
const seatYou = (M, you, seat) => { you.seat = M.mine = seat; };

// quien camina, para `feriaTrip.js`: la persona es su propio actor
const walker = (pe) => (pe.who ??= { actor: pe, get footHeightM() { return pe.foot; }, set footHeightM(h) { pe.foot = h; } });
// las plazas de la gente: todas, menos la que siempre se te guarda (el carrito de los chocones)
const guestSeats = ({ form, V, S }) => [...Array(seatCount(form, V)).keys()].filter((i) => i !== S.mine);
const seatOf = ({ form, V, rM }, M, i) => seatFrame(form, V, rM, M, i, form === "wheel");

function lineFor(ride, n, footing, hire, K, isle) {
  const ok = isle || ((p) => footing(...toWorld(ride, p).slice(0, 2)));
  const L = { ride, marks: queueMarks(ride.V, n, ok, K), queue: [], coming: 0 };
  hire(L.marks.length, ride.A).forEach((pe, i) => { const [x, y] = toWorld(ride, L.marks[i]); Object.assign(pe, { x, y, ang: L.marks[i][2] + ride.rot, inLine: true, queued: true }); L.queue.push(pe); });
  return L;
}
// `hire(n)`: `n` personas nuevas, ya en sus grupitos (`feriaLife.js`)
function create(ride, M, footing, hire, isleOk) {
  const { A, V, S } = ride, seats = guestSeats(ride), top = topOf(A);
  const f = { ...lineFor(ride, S.line ? Q.rowN : seats.length, footing, hire), seats, movers: [], todo: [], at: "run", t: Q.firstS + (A.x * 0.37 + A.y * 0.61) % Q.spreadS, you: null, rides: 0, last: -1e9 };
  if (top) f.top = lineFor(top.ride, Q.rowN, footing, hire, Q.top, isleOk);
  // al abrir va lleno; en el teleférico, una góndola de cada tantas. Su cuerpo lo pinta el juego hasta que se levantan
  M.seats = {};
  const on = S.line ? seats.filter((i) => (i >> 1) % Q.cableEvery === 0) : seats;
  hire(on.length, A).forEach((pe, k) => { pe.hidden = true; M.seats[on[k]] = pe; });
  return f;
}

// ── SUBIR Y BAJAR ──
const lengthOf = (path) => path.reduce((n, p, i) => i ? n + hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) : 0, 0);
const laneOf = ({ V, S }, i) => S.deckOf?.(V, i) ?? 0;
// ── TODOS EN FILA, Y VOS DE PRIMERO ──  `q`: cuánto le falta a cada quien para la salida (donde hay dos, hasta donde se separan)
const tailOfWay = (ride, path) => { const K = forkOf(ride.V), i = K ? path.findIndex((p) => hypot(p[0] - K.at[0], p[1] - K.at[1]) < 0.01) : -1; return i < 0 ? 0 : lengthOf(path.slice(i)); };
const restOf = (ride, actor, leg, path) => lengthOf([toRide(ride, actor), ...path.slice(leg.step)]) - tailOfWay(ride, path);
const unitOf = ({ S, V }, i) => S.unit?.(i, V) ?? i;
const walks = (o) => o.dir === "out" && o.k === 0;
/** ¿Se queda sentado todavía? Sale después de vos, y sin parársele adelante a quien ya viene caminando. */
function staysPut(f, m) {
  const you = f.you, { ride } = m, S = ride.S;
  if (you?.seat != null && (you.arrive || you.ride).A === ride.A) {
    if (["ride", "brake", "leave"].includes(you.stage) && (you.stage === "leave" || !(S.steps || S.line) || unitOf(ride, you.seat) === unitOf(ride, m.seat))) return true;
    if (you.stage === "away" && restOf(ride, state.parkWalk.actor, you.leg, you.path) + Q.behindM > m.q) return true;
  }
  return f.movers.some((o) => o !== m && walks(o) && o.ride === ride && laneOf(ride, o.seat) === laneOf(ride, m.seat) && o.q > m.q - 0.9 && o.q < m.q + Q.riseM);
}
const feetOf = (a, h) => floorAt(a.x, a.y) + (h || 0);
/** ¿Tiene a alguien adelante, a menos de un paso? Se espera detrás: también detrás de vos, aunque ya hayás terminado de salir. */
function behindSomeone(f, m) {
  const { pe, ride } = m, near = (a, gap) => hypot(a.x - pe.x, a.y - pe.y) < gap * ppm;
  if (f.movers.some((o) => o !== m && walks(o) && o.ride === ride && (o.q < m.q - 1e-3 || (Math.abs(o.q - m.q) <= 1e-3 && o.seat < m.seat)) && near(o.pe, Q.stepGapM))) return true;
  const walk = state.parkWalk, me = walk?.actor; if (!me || !near(me, Q.behindM) || Math.abs(feetOf(me, walk.footHeightM) - feetOf(pe, pe.foot)) > 1.5) return false;
  const you = f.you; if (you?.stage === "away" && you.ride.A === ride.A) return restOf(ride, me, you.leg, you.path) < m.q;
  const goal = toWorld(ride, m.path[m.leg.step] || m.path.at(-1)), d = hypot(me.x - pe.x, me.y - pe.y) || 1, l = hypot(goal[0] - pe.x, goal[1] - pe.y) || 1;
  return ((me.x - pe.x) * (goal[0] - pe.x) + (me.y - pe.y) * (goal[1] - pe.y)) / (d * l) > 0.2;
}
/** A qué paso podés ir por la salida (0…1): si alguien que ya venía bajando va adelante, detrás de él y sin pasarlo. */
export function exitPace(trip) {
  const f = lines.get(trip.id); if (!f || trip.stage !== "away") return 1;
  const me = state.parkWalk.actor, q = restOf(trip.ride, me, trip.leg, trip.path); let k = 1;
  for (const o of f.movers) if (walks(o) && o.ride.A === trip.ride.A && o.q < q) { const d = hypot(o.pe.x - me.x, o.pe.y - me.y) / ppm; k = min(k, max(0, (d - Q.stepGapM) / 1.2)); }
  return k;
}
/** Quienes van en `seats` se levantan, en fila: por el portón pasa uno cada `stepS`. */
function leaveSeats(ride, M, seats, isle) {
  const list = seats.filter((i) => M.seats[i]).map((seat) => {
    const pe = M.seats[seat], K = forkOf(ride.V); let path = wayIn(ride, seatOf(ride, M, seat), "out", Q.offM, M).reverse(), to = "feria";
    if (K && isle(pe, ride)) { path = [...path.slice(0, path.findIndex((p) => hypot(p[0] - K.at[0], p[1] - K.at[1]) < 0.01) + 1), ...K.to]; to = "isla"; } else if (ride.V.gates.outZ || ride.V.standZ) to = "isla";
    const len = lengthOf(path), after = tailOfWay(ride, path); return { dir: "out", ride, seat, pe, path, to, len, after, q: len - after, k: 1 };
  }).sort((a, b) => a.len - b.len), eta = {};
  for (const m of list) { const q = `${laneOf(ride, m.seat)}${m.to}`; m.wait = max(0, (eta[q] ?? -1e9) + Q.stepS - m.len / Q.walkMS); eta[q] = m.wait + m.len / Q.walkMS; }
  return list;
}
/** El primero de la fila va para la plaza `seat`. */
function enterSeat(L, M, seat, path = wayIn(L.ride, seatOf(L.ride, M, seat), "in", Q.offM, M)) {
  const pe = L.queue.shift(); pe.inLine = pe.queued = false; pe.spot = null;
  return { dir: "in", ride: L.ride, seat, pe, path, k: 0, wait: 0, leg: { step: 0, h: L.ride.V.standZ || 0 } };
}
const ready = (L) => L.queue[0]?.inLine;
/** Un paso de los que suben y bajan. `hold(m)`: a quién le toca esperar todavía. */
function move(f, M, dt, leave, hold = () => false) {
  for (const m of [...f.movers]) {
    const { ride, pe } = m, who = walker(pe), done = () => f.movers.splice(f.movers.indexOf(m), 1);
    if (hold(m)) continue;
    if (m.dir === "out" && m.k === 1 && staysPut(f, m)) { m.wait -= dt; continue; }
    if ((m.wait -= dt) > 0) continue;
    if (m.dir === "out") {
      if (m.k === 0) { m.q = restOf(ride, pe, m.leg, m.path); if (behindSomeone(f, m)) continue; }
      if (pe.hidden) { pe.hidden = false; M.seats[m.seat] = null; }
      if (m.k > 0) {
        m.k = max(0, m.k - dt / Q.boardS);
        Object.assign(pe, sitDown(who, ride, m.path[0], seatOf(ride, M, m.seat), m.k, headingOf(ride, m.path[0], m.path[1])));
        if (!m.k) { pe.rider = pe.basis = pe.reach = null; m.leg = { step: 1, h: m.path[0][2] }; }
      } else if (follow(who, ride, m.leg, m.path, dt, WALK)) { done(); if (m.to === "feria") pe.foot = 0; leave(pe, ride, m.to); }
    } else if (!m.up) { if (m.leg.step < (m.stopAt ?? 99) && follow(who, ride, m.leg, m.path, dt, WALK)) { m.up = true; m.facing = pe.ang; } }
    else {
      m.k = min(1, m.k + dt / Q.boardS);
      Object.assign(pe, sitDown(who, ride, m.path.at(-1), seatOf(ride, M, m.seat), m.k, m.facing));
      if (m.k < 1) continue;
      Object.assign(pe, { hidden: true, rider: null, basis: null, reach: null }); M.seats[m.seat] = pe; done();
    }
  }
}
// ya se levantó y va por la segunda mitad de su camino: el campo que deja se puede ocupar
const half = (m) => m.k === 0 && m.leg.step > m.path.length / 2;
// ya se paró y todavía va saliendo del carro
const rising = (m) => m.dir === "out" && m.k < 1 && (m.k > 0 || m.leg.step < 3);

/** LOS PORTONES Y LAS PUERTAS: abiertos mientras alguien los ocupe. `also(key)`: el portón que se pide además. */
function doors(f, M, also = {}) {
  for (const D of [M.gates, M.doors]) for (const d of Object.values(D || {})) d.on = false;
  const you = f.you, gate = (ride, key) => setGate(M, gateKey(ride, key), true);
  for (const key of ["in", "out"]) if (also[key]) gate(also[key], key);
  for (const m of f.movers) {
    gate(m.ride, m.dir);
    if (m.dir === "in" ? m.k < 0.6 : m.k > 0 || m.leg.step < 3) setDoor(m.ride, M, m.dir, m.seat);
  }
  if (!you || you.seat == null) return;
  const { ride, stage } = you, inward = (stage === "walk" || stage === "enter" || (stage === "board" && you.k < 0.6));
  if (inward) { gate(ride, "in"); setDoor(ride, M, "in", you.seat); }
  if (stage === "leave" || (stage === "away" && you.leg.step < 3) || (ends(you) && M.docked)) setDoor(ride, M, "out", you.seat);
  if (stage === "leave" || stage === "away" || (ends(you) && M.docked)) { gate(ride, "out"); }
}
const closed = (M) => Object.values(M.doors || {}).every((d) => d.k <= 0) && ["in", "topin"].every((k) => gateK(M, k) <= 0);
const wide = (M, ride, key) => gateK(M, gateKey(ride, key)) > 0.85;
function roll(f, M) { const you = f.you; release(M); if (aboard(you)) you.rolling = M.held = true; M.rest = 1e9; f.at = "run"; f.t = 0; f.rides++; }

// ── UNA TANDA: todos abajo, todos arriba ──
function batch(f, M, dt, { leave, isle }) {
  const { ride, you } = f, { V, rM, S } = ride, G = gatesOf(V), go = (at) => { f.at = at; f.t = 0; }, rim = S.dock === "rim";
  const every = [...Array(seatCount(ride.form, V)).keys()];
  // qué plaza te toca: la que el juego escoge, o la que queda más a mano
  const yours = (free) => {
    if (S.sides && !you.side) { if ((f.ask = (f.ask || 0) + dt) < Q.sideS) return null; you.side = Object.keys(S.sides)[0]; } f.ask = 0;
    const p = S.pick?.(V, rM, { ...M, seats: {} }, you.side); if (p != null) return free.includes(p) ? p : S.sides ? free.find((i) => laneOf(ride, i) === laneOf(ride, p)) ?? null : free[0] ?? null;
    return free.map((i) => [i, lengthOf(wayIn(ride, seatFrame(ride.form, V, rM, M, i), "in", 1, M))]).sort((a, b) => a[1] - b[1])[0]?.[0] ?? null;
  };
  const stop = (key) => {
    const pick = waits(you) && !(S.apart && key === "out") ? S.pick?.(V, rM, { ...M, seats: {} }, you.side) : null;
    brakeTo(ride, M, rim ? G[waits(you) && !S.apart ? "in" : key].a : S.dock, ends(you) ? you.seat : pick ?? every);
  };
  const fill = () => {
    f.todo = f.seats.filter((i) => !M.seats[i] && i !== M.mine && !f.movers.some((m) => m.dir === "in" && m.seat === i));
    const far = new Map(f.todo.map((i) => [i, lengthOf(wayIn(ride, seatOf(ride, M, i), "in", 1, M))]));
    f.todo.sort((a, b) => far.get(b) - far.get(a)); f.gap = f.idle = 0; go("ins");
  };
  f.t += dt; M.rush = waits(you);
  doors(f, M, { out: f.at === "outs" && M.docked && f.t < 1 && ride, in: f.at === "ins" && f.todo.length && f.idle < 1 && ride });
  switch (f.at) {
    case "run": {
      if (aboard(you)) return;
      const full = f.queue.length >= f.seats.length && ready(f);
      // el péndulo del martillo termina sus vueltas solo; el tren para cada vez que pasa por la estación; los demás, a su tiempo
      if (!(ends(you) || (waits(you) ? f.t > Q.youS || M.over : V.pendulum?.turns ? M.over && M.docked : ride.form === "coaster" ? f.t > Q.youS : f.t > Q.runS && (full || f.t > Q.runS + Q.fillS)))) return;
      stop("out"); go("stop"); return;
    }
    case "stop":
      if (!M.docked) return;
      f.movers = leaveSeats(ride, M, f.seats, isle); go("outs"); return;
    case "outs": {
      // vos salís de primero, y los demás detrás de vos (`staysPut`)
      if (ends(you) && wide(M, ride, "out")) you.may = "out";
      move(f, M, dt, leave, () => !wide(M, ride, "out"));
      if (ends(you) || crossing(you)) return;
      if (S.apart ? f.movers.length || you?.stage === "away" : !f.movers.every(half)) return;
      if (S.apart) go("shutOut"); else fill();
      return;
    }
    case "shutOut": if (closed(M) && gateK(M, "out") <= 0) { stop("in"); go("stopIn"); } return;
    case "stopIn": if (M.docked) fill(); return;
    case "ins": {
      if (waits(you)) {
        if (you.seat == null) { const i = yours(S.mine != null ? [S.mine] : f.todo); if (i != null) { seatYou(M, you, i); f.todo = f.todo.filter((q) => q !== i); f.gap = Q.leadS; } }
        if (you.seat != null && wide(M, ride, "in")) you.may = "in";
      } else f.gap -= dt;
      const next = f.todo.length - 1, first = waits(you) && (you.seat != null || (S.sides && !you.side && f.todo.length));   // (escogido el carro, si ya no tiene campo se sigue sin vos hasta la próxima vuelta)
      f.idle = next >= 0 && !ready(f) ? f.idle + dt : 0;
      if (!first && next >= 0 && ready(f) && f.gap <= 0 && wide(M, ride, "in")) { f.movers.push(enterSeat(f, M, f.todo.shift())); f.gap = Q.stepS / (S.deckOf ? 2 : 1); }
      move(f, M, dt, leave, (m) => !wide(M, ride, m.dir));
      if (first || f.movers.length || crossing(you) || (next >= 0 && f.idle < (f.queue.length + f.coming ? Q.waitS : 1))) return;
      f.todo = []; go("shut"); return;
    }
    case "shut": if (closed(M) && !crossing(you)) roll(f, M);
  }
}

// ── LA RUEDA Y EL PULPO: de góndola en góndola, por un lado bajan y por el otro suben ──
function wheel(f, M, dt, { leave, isle }) {
  const { ride, you } = f, { S } = ride, go = (at) => { f.at = at; f.t = 0; };
  const next = () => { const c = brakeTo(ride, M, S.dock, ends(you) ? you.seat : f.todo, f.rolling ? 0 : aboard(you) ? Q.turnS / Q.youK : Q.turnS); f.rolling = false; f.now = c; f.todo = f.todo.filter((i) => i !== c); go("turn"); };
  if (aboard(you)) dt *= Q.youK;   // con vos ya arriba, los demás se apuran
  f.t += dt; doors(f, M, f.at === "run" || f.at === "shut" ? {} : { in: ride, out: ride });
  // quien sigue ya va subiendo, y espera en la plataforma a que la góndola llegue y se desocupe
  const call = () => { if (!f.movers.some((m) => m.dir === "in") && ready(f) && f.path && !waits(you) && f.now !== M.mine) f.movers.push({ ...enterSeat(f, M, f.now, f.path), stopAt: f.path.length - (S.back || 1) }); };
  switch (f.at) {
    case "run":
      if (aboard(you)) return;
      if (!(ends(you) || (waits(you) ? f.t > Q.youS : f.t > Q.runS && (f.queue.length >= f.seats.length || f.t > Q.runS + Q.fillS)))) return;
      f.todo = [...f.seats]; f.rolling = true; next(); return;
    case "turn":
      call(); move(f, M, dt, leave);
      if (!M.docked) return;
      f.path = wayIn(ride, seatOf(ride, M, f.now), "in", Q.offM, M); f.movers.push(...leaveSeats(ride, M, [f.now], isle)); f.idle = 0; go("swap"); return;
    case "swap": {
      const own = (m) => m.dir === "out" && (m.k > 0 || m.leg.step < 3);
      // El portón queda abierto entre turnos pero la puerta de cada
      // cabina empieza cerrada. Esperar a que termine de plegarse.
      const clear = wide(M, ride, "out") && doorK(M, S.unit(f.now, ride.V)) >= 0.99;
      if (ends(you) && you.seat === f.now && clear && !f.movers.some(rising)) you.may = "out";
      if (waits(you) && you.seat == null && !f.movers.some((m) => m.dir === "in")) seatYou(M, you, f.now);
      const free = !f.movers.some(own) && !ends(you) && !crossing(you);
      if (waits(you) && you.seat != null && free && wide(M, ride, "in")) you.may = "in";
      call();
      for (const m of f.movers) if (m.dir === "in" && free && wide(M, ride, "in")) m.stopAt = 99;
      move(f, M, dt, leave, (m) => own(m) && !clear);
      f.idle = f.movers.some((m) => m.dir === "in") || waits(you) ? 0 : f.idle + dt;
      if (!free || f.idle < (M.seats[f.now] || M.mine === f.now || !f.queue.length ? 0.01 : Q.waitS / 2)) return;
      go("shutOne"); return;
    }
    case "shutOne":
      move(f, M, dt, leave);
      if (Object.values(M.doors || {}).some((d) => d.k > 0)) return;
      if (f.todo.length) next(); else go("shut");
      return;
    case "shut": move(f, M, dt, leave); if (!f.movers.length && closed(M)) roll(f, M);
  }
}

// ── EL TELEFÉRICO: dos estaciones y una sola línea ──
function cable(f, M, dt, { leave, isle, isleFull }) {
  const { ride, you } = f, { V } = ride, { L, docks } = cableLoop(V), N = V.line.cabins, wrap = (s) => ((s % L) + L) % L, stations = [f, f.top], go = (at) => { f.at = at; f.t = 0; };
  const full = (c) => M.seats[2 * c] || M.seats[2 * c + 1], mine = (c) => aboard(you) && you.seat >> 1 === c, at = you?.ride.A.station || 0;
  f.t += dt; const S = f.stops || [];
  doors(f, M, {}); if (f.at === "swap") for (const s of S) if (s.want) setGate(M, gateKey(s.ride, "in"), true);
  switch (f.at) {
    case "run": {
      if (!M.want) release(M);
      const gone = M.line - f.last, room = stopRoom(V, M); if (gone < 3) return;
      for (const s of [0, 1]) for (let c = 0; c < N; c++) {
        const left = wrap(docks[s] - cabinS(V, M, c)); if (left > room + 0.5 || left < room - 1.2) continue;
        const board = ready(stations[s]) && !aboard(you) && gone > (Q.cableEvery - 0.5) * L / N;
        if (!(full(c) || mine(c) || (waits(you) && at === s) || board)) continue;
        M.want = 0; M.docked = false; M.stop = { to: M.line + left }; go("stop"); return;
      }
      return;
    }
    case "stop": {
      if (!M.docked) return;
      // la que queda en cada estación (casi siempre una en cada una)
      f.stops = stations.flatMap((q, s) => { for (let c = 0; c < N; c++) { const d = wrap(docks[s] - cabinS(V, M, c)); if (min(d, L - d) < 1.3) return [{ ride: q.ride, line: q, s, c, want: !!ready(q) || (waits(you) && at === s), n: 0 }]; } return []; });
      for (const s of f.stops) f.movers.push(...leaveSeats(s.ride, M, [2 * s.c, 2 * s.c + 1], isle));
      go("swap"); return;
    }
    case "swap": {
      let busy = false;
      for (const s of S) {
        const here = f.movers.filter((m) => m.ride === s.ride), out = here.some((m) => m.dir === "out" && (m.k > 0 || m.leg.step < 3)), me = waits(you) && at === s.s;
        if (you?.stage === "ride" && mine(s.c)) { you.arrive = s.ride; busy = true; }
        if (ends(you) && you.seat >> 1 === s.c) { busy = true; if (wide(M, s.ride, "out") && !here.some(rising)) you.may = "out"; }
        if (me && you.seat == null) { seatYou(M, you, 2 * s.c + 1); s.n++; }
        const open = !out && wide(M, s.ride, "in") && !(ends(you) || you?.stage === "leave");
        if (me && you.seat != null) { busy = true; if (open) you.may = "in"; }
        // dos por góndola, uno detrás del otro; para arriba, uno solo si la isla ya tiene bastante gente
        const most = s.s || isleFull() < 0.7 ? 2 : 1;
        s.gap = (s.gap || 0) - dt;
        if (s.want && s.n < most && open && !me && s.gap <= 0 && ready(s.line) && (!you || !crossing(you) || you.stage === "board" || at !== s.s)) { const i = [2 * s.c + 1, 2 * s.c].find((i) => !M.seats[i] && i !== M.mine && !here.some((m) => m.dir === "in" && m.seat === i)); if (i != null) { f.movers.push(enterSeat(s.line, M, i)); s.n++; s.gap = Q.stepS; busy = true; } }
        if (s.want && s.n < most && ready(s.line)) busy = true; else if (!me && s.n >= most || !ready(s.line)) s.want = me;
      }
      move(f, M, dt, leave, (m) => !wide(M, m.ride, m.dir));
      if (busy || crossing(you) || f.movers.some((m) => m.dir === "in" || m.k > 0 || m.leg.step < 3)) return;
      go("shut"); return;
    }
    case "shut": move(f, M, dt, leave); if (closed(M)) { roll(f, M); f.last = M.line; }
  }
  if (f.at === "run") move(f, M, dt, leave);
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
function settle(L, dt) {
  L.queue.forEach((pe, i) => { const m = L.marks[min(i, L.marks.length - 1)], [x, y] = toWorld(L.ride, m); if (stepTo(pe, [x, y], m[2] + L.ride.rot, dt, inYourWay(pe), 1.25)) { pe.spot = i; pe.inLine = true; } else if (pe.spot !== i) pe.spot = null; if (L.ride.V.standZ) pe.foot = toWorld(L.ride, [0, 0, L.ride.V.standZ])[2] - floorAt(pe.x, pe.y); });
}

/** Un paso de todas las filas. `footing(x, y)`: si ahí se puede estar de pie; `on`: { hire, leave(persona, juego, "feria" | "isla"),
 *  isle(persona, juego): ¿sale a la isla?, isleFull(): qué tan llena va, isleOk([u, v] del teleférico): si en la terminal se puede hacer fila ahí }. */
export function advanceLines(dt, footing, on) {
  for (const A of W.ATTRACTIONS || []) {
    let f = lines.get(A.id);
    const M = liveMotion(A);
    if (!M) continue;
    if (!f) {
      const ride = rideAt(A);
      if (!ride?.V.ride || !ride.V.gates) continue;
      lines.set(A.id, f = create(ride, M, footing, on.hire, on.isleOk));
    }
    const { S } = f.ride; (S.line ? cable : S.steps ? wheel : batch)(f, M, dt, on);
    settle(f, dt); if (f.top) settle(f.top, dt);
  }
}
/** La feria quedó lejos: los juegos vuelven a la gente de siempre. */
export function closeLines() {
  for (const { ride } of lines.values()) { const M = liveMotion(ride.A); if (M && !M.sim) { delete M.seats; M.gates = {}; M.doors = {}; release(M); } }
  lines.clear();
}
/** Los juegos a cuya fila le caben `n` más, contando a los que ya vienen de camino. */
export const openTo = (n) => [...lines.values()].filter((f) => f.marks.length - f.queue.length - f.coming >= n);
/** Cuánta gente falta en todas las filas, de 0 (llenas) a 1. */
export function shortK() { let n = 0, on = 0; for (const f of lines.values()) { n += f.marks.length; on += min(f.marks.length, f.queue.length + f.coming); } return n ? 1 - on / n : 0; }
/** De dónde se entra a la fila: [x, y] px, por fuera de su último puesto. */
export function tailOf(f) {
  const last = f.marks[min(f.queue.length + f.coming, f.marks.length - 1)], ring = f.ride.V.gates.ringM, r = hypot(last[0], last[1]);
  const n = ring ? [last[0] / r, last[1] / r] : gatesOf(f.ride.V).in.n;
  return toWorld(f.ride, [last[0] + n[0] * Q.passM, last[1] + n[1] * Q.passM]).slice(0, 2);
}
export function joinLine(f, pe) { f.coming = max(0, f.coming - 1); pe.spot = null; pe.inLine = false; pe.queued = true; f.queue.push(pe); }
/** Cómo va la fila de un juego (para las pruebas). */
export const lineOf = (id) => lines.get(id);
export const lineList = () => [...lines.values()];
