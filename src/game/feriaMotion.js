// CÓMO SE MUEVE CADA JUEGO DE LA FERIA, Y DÓNDE QUEDA CADA ASIENTO.
//
// Una sola cuenta para tres lectores: la forma que lo dibuja (`c2d/feriaRigs.js`, `c2d/feriaRides.js`), la gente que va
// montada y vos cuando te subís (`feriaVisit.js`). Puro: sin lienzo y sin `window`. Las medidas son del registro
// (`feriaAssets.json → <juego>.view3d`), en metros o en fracciones de su radio (`K`).
//
// EL MOVIMIENTO es un estado y no una función del reloj, porque un juego al que uno se sube tiene que FRENAR con el
// asiento frente a uno: `spin` (la vuelta, radianes), `power` (0 parado, 1 andando: con él crecen la inclinación, la
// altura de los brazos o lo que abren las sillas), `clock` (su propio reloj, que se detiene con él) y, en los péndulos
// (martillo y barco), `th` y `w`: el ángulo y su velocidad, integrados con la gravedad y un motor que empuja a favor.
//
// UN MARCO `{ p, f, up, s }` es una pieza rígida en metros del juego: dónde está, hacia dónde mira, su arriba y su
// derecha. El de un asiento tiene `p` en los PIES de quien va sentado.
import { cabinAt, cableBrake, cableStep } from "./cableway.js";
import { coasterStep, coasterTrack } from "./coasterTrack.js";
import { GATE, climb, gatesOf, landingOf, twinV } from "./feriaGates.js";
import { seatPose, mounts, orbit, saddle } from "../domain/carousel.js";
import MATERIALS from "../assets/materials.json" with { type: "json" };
import { cartFloor, rampHinge, rampRun } from "../domain/carreta.js";
import { toReach, wheelGrips } from "../domain/steering.js";

const CART = MATERIALS.carousels.rides.cart, rampY = -rampHinge[1], rampFoot = rampHinge[0] + rampRun + 0.2;

const TAU = Math.PI * 2, { cos, sin, max, min, hypot } = Math;
const mix = (a, b, k) => a + (b - a) * k;
export const smooth = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const frame = (p, f = [1, 0, 0], up = [0, 0, 1]) => ({ p, f, up, s: cross(up, f) });
export const aim = (F, [x, y, z]) => [0, 1, 2].map((i) => F.f[i] * x + F.s[i] * y + F.up[i] * z);
export const put = (F, q) => { const v = aim(F, q); return [F.p[0] + v[0], F.p[1] + v[1], F.p[2] + v[2]]; };
export const inside = (F, G) => ({ p: put(F, G.p), f: aim(F, G.f), up: aim(F, G.up), s: aim(F, G.s) });
export const turned = (a, p = [0, 0, 0]) => frame(p, [cos(a), sin(a), 0]);
/** Girado `spin` y ladeado `a` radianes hacia `dir`. */
export function tilted(p, spin, dir, a) {
  const f = [cos(spin), sin(spin), 0], k = [-sin(dir), cos(dir), 0], c = cos(a), s = sin(a), d = (k[0] * f[0] + k[1] * f[1]) * (1 - c), x = cross(k, f);
  return frame(p, [0, 1, 2].map((i) => f[i] * c + x[i] * s + k[i] * d), [cos(dir) * s, sin(dir) * s, c]);
}
/** ¿Va alguien en la plaza `i` de `n`? Repartidos parejo. */
export const taken = (i, n, riders) => (i * riders) % n < riders;

// ── DÓNDE ESTÁ CADA PIEZA ──
/** La góndola `i` de la rueda: cuelga derecha de su eje. */
export function wheelCabin(V, rM, M, i) {
  const r = V.wheelK * rM, a = M.spin + i / V.cabins * TAU;
  return frame([cos(a) * r, 0, r + V.clearM + sin(a) * r]);
}
export const hammerHub = (V, rM) => V.armK * rM + V.cabM[2] / 2 + V.clearM + V.baseM[2];
/** La cabina del brazo `k` del martillo: su piso siempre mira hacia afuera del eje. Los dos brazos van en espejo. */
export function hammerCabin(V, rM, M, k) {
  const side = k ? -1 : 1, th = M.th * side, L = V.armK * rM;
  return frame([sin(th) * L, side * V.armOutM, hammerHub(V, rM) - cos(th) * L], [cos(th), 0, sin(th)], [-sin(th), 0, cos(th)]);
}
/** Las puertas de media cabina, de la fila de adentro a la de la punta: [de dónde, a dónde], sobre su x. */
export const hammerDoors = (V) => [V.doorM, V.door2M];
/** Una mitad de la cabina: va doblada al medio, `e` 1 o -1. Su x siempre apunta a la punta; el doblez está en el techo. */
export function hammerHalf(V, C, e) {
  const a = V.bendDeg * Math.PI / 180, c = cos(a), n = sin(a), top = V.cabM[2] / 2;
  return inside(C, frame([e * n * top, 0, top - c * top], [e * c, 0, n], [-e * n, 0, c]));
}
export function shipHull(V, rM, M) {
  const r = V.pivotK * rM, a = M.th;
  return frame([r * sin(a), 0, r + V.clearM - r * cos(a)], [cos(a), 0, sin(a)], [-sin(a), 0, cos(a)]);
}
/** Lo que levanta la cubierta del barco a `x` metros del centro, y su medio ancho. */
export function shipDeck(V, rM, x) {
  const q = x / (V.lengthK * rM / 2);
  return { z: V.sheerM * q * q, half: V.beamM / 2 * max(0, 1 - Math.abs(q) ** 2.4) ** 0.55 };
}
//: dónde se abre la borda del barco, a cada lado (entre dos bancas)
export const SHIP_DOOR = [0.555, 1.665];
export const shipBench = (V, rM, b) => (b / (V.benches - 1) * 2 - 1) * V.lengthK * rM * V.benchK / 2;
export function tagadaDish(V, rM, M) {
  const dir = M.clock * V.tilt.speed * TAU + M.ph, live = 0.55 + 0.45 * sin(M.clock * 0.6 + M.ph);
  return tilted([0, 0, mix(V.restM, V.hubM, M.power) + M.power * V.tilt.hopM * Math.abs(sin(M.clock * V.tilt.speed * TAU * 2 + M.ph))], M.spin, dir, V.tilt.deg * Math.PI / 180 * live * M.power);
}
/** El brazo `i` del pulpo: su ángulo, su elevación, y su carro, parado ENCIMA de la punta. El brazo es un cuello de cisne
 *  (`armPath`, en su propio marco: [fracción del largo, metros de alto]) que gira en la columna; quieto, el que queda
 *  frente a la plataforma baja hasta dejar su carro a ras de ella y los demás esperan en alto (`parkK`), y andando el carro se ladea con él (`tiltK`). */
export function octopusArm(V, rM, M, i) {
  const L = V.armK * rM, a = i / V.arms * TAU + M.spin, tip = V.armPath.at(-1)[1] + V.postM, r = Math.hypot(L, tip);
  const low = Math.asin(max(-0.9, min(0.9, (V.baseM + 0.15 - V.hubM) / r))) - Math.atan2(tip, L);
  const live = (V.lift.deg + V.lift.swingDeg * sin(M.clock * V.lift.speed * TAU + i * TAU / V.arms * 3 + M.ph)) * Math.PI / 180;
  const d = a - SEATS.octopus.dock, rest = mix(low, V.lift.deg * V.lift.parkK * Math.PI / 180, smooth(Math.abs(Math.atan2(sin(d), cos(d))) * V.arms / TAU)), el = mix(rest, live, M.power);
  const out = L * cos(el) - tip * sin(el), end = [cos(a) * out, sin(a) * out, V.hubM + L * sin(el) + tip * cos(el)];
  return { a, el, car: tilted(end, a + Math.PI / 2 + M.power * sin(M.clock * V.carSpin * TAU + i) * V.carSwing, a, -el * V.tiltK * M.power) };
}
export function swingsCrown(V, rM, M) {
  return tilted([0, 0, mix(V.chainM + V.restM, V.crownM, M.power)], M.spin, M.clock * 0.35 + M.ph, V.tiltDeg * Math.PI / 180 * M.power);
}
/** La silla `i`: de dónde cuelga y su marco (el asiento, inclinado con sus cadenas). */
export function swingsChair(V, rM, M, i, crown = swingsCrown(V, rM, M)) {
  const q = i / V.chairs * TAU, k = V.crownK * rM * 0.9, top = put(crown, [cos(q) * k, sin(q) * k, -0.05]);
  const a = q + M.spin, l = chairLine(V, i), c = cos(a), s = sin(a), [o, p] = M.fly?.[i] ?? [flightAt(k, l, (V.spin || 0) * TAU * M.power), 0];
  // `o` lo que se abre hacia afuera, `p` lo que se adelanta o se atrasa del giro
  const out = sin(o) * cos(p), along = sin(p), up = [-c * out + s * along, -s * out - c * along, cos(o) * cos(p)];
  const f = [-s, c, 0], d = f[0] * up[0] + f[1] * up[1], g = f.map((n, j) => n - up[j] * d), m = hypot(...g);
  return { top, seat: frame(top.map((n, j) => n - up[j] * l), g.map((n) => n / m), up) };
}
/** Lo que mide la silla `i` de la copa al asiento: una sí y una no, más corta. */
export const chairLine = (V, i) => V.chainM * (i % 2 ? 1 : V.shortK);
/** Cuánto se abre un péndulo de largo `l` colgado a `k` metros del eje que gira a `w` rad/s: donde el giro y la gravedad empatan. */
function flightAt(k, l, w) { let o = 0; for (let n = 0; n < 24; n++) o = (o + Math.atan(w * w * (k + l * sin(o)) / G)) / 2; return o; }
/** EL VUELO DE LAS SILLAS: el giro las abre, la gravedad las baja y el aire las frena; si el juego acelera o frena, se atrasan o
 *  se adelantan. `M.fly[i]` = [abierta, adelantada, y sus velocidades]. */
function flySwings({ V, rM }, M, was, dt) {
  const w = (M.spin - was) / dt, a = M.wFly == null ? 0 : (w - M.wFly) / dt, k = V.crownK * rM * 0.9, F = V.flight, tilt = V.tiltDeg * Math.PI / 180 * M.power, turnBy = M.clock * 0.35 + M.ph;
  M.fly ??= Array.from({ length: V.chairs }, (_, i) => [flightAt(k, chairLine(V, i), w), 0, 0, 0]); M.wFly = w;
  const n = max(1, Math.ceil(dt * 90)), h = dt / n, drag = F.drag + (1 - M.power) * F.handDrag;
  M.fly.forEach((q, i) => {
    // la copa va ladeada: el gancho sube y baja en cada vuelta, y eso la mece
    const l = chairLine(V, i), lift = -k * sin(tilt) * (w - 0.35 * M.power) ** 2 * cos(i / V.chairs * TAU + M.spin - turnBy), g = G + lift;
    for (let e = 0; e < n; e++) {
      q[2] += ((w * w * (k + l * sin(q[0])) * cos(q[0]) - g * sin(q[0])) / l - drag * q[2]) * h;
      q[3] += (-(g * sin(q[1]) + a * (k + l * sin(q[0]))) / l - drag * q[3]) * h;
      q[0] += q[2] * h; q[1] += q[3] * h;
    }
  });
  if (M.docked && M.fly.some((q) => max(Math.abs(q[0]), Math.abs(q[1])) > F.dockDeg * Math.PI / 180 || max(Math.abs(q[2]), Math.abs(q[3])) > 0.06)) M.docked = false;
}
/** El carro `i` del tren de la montaña rusa (0 es la danta): el piso, un poco sobre el riel, con su peralte. */
export function trainCar(V, M, i) {
  const F = coasterTrack(V).at(M.s - i * V.coaster.gapM);
  return { ...F, p: put(F, [0, 0, 0.18]) };
}
/** LA TUCA: un tronco rígido apoyado en dos puntos del canal, a `gripM` del medio: en el filo de la caída y en la poza se inclina
 *  entera, y todos los que van en ella con ella. `p`, en el agua, sobre la vía. */
export function tucaLog(V, M) {
  const T = coasterTrack(V), g = V.log.gripM, a = T.at(M.s - g).p, b = T.at(M.s + g).p, d = b.map((x, i) => x - a[i]), l = hypot(...d), f = d.map((x) => x / l), h = hypot(f[0], f[1]);
  return frame(a.map((x, i) => (x + b[i]) / 2), f, [-f[0] * f[2] / h, -f[1] * f[2] / h, h]);
}
/** El carrito chocón `i`: su recorrido de siempre, o donde lo dejó quien lo maneja (`M.car`), más el empujón que le dieron. */
export function rinkCar(V, rM, M, i) {
  const D = V.drive;
  // el primero es el que se ofrece: vacío y arrimado al borde, o donde lo dejó quien lo maneja
  if (i === 0) return M.car ? turned(M.car.ang, [M.car.u, M.car.v, V.floorM + 0.03]) : turned(D.parkAt[2], [D.parkAt[0] * rM, D.parkAt[1] * rM, V.floorM + 0.03]);
  // los demás dan vueltas a la pista repartidos parejo, cada uno abriéndose y cerrándose a su aire: nunca se atraviesan
  const b = M.bumps?.[i], w = D.areaK[0] * rM * 0.4, h = D.areaK[1] * rM * 0.4, s = i * 2.4 + M.ph;
  const at = (t) => { const a = (i - 1) / (D.n - 1) * TAU + t * D.speed + M.ph + 0.16 * sin(t * D.speed * 2.3 + s), k = 0.8 + 0.2 * sin(t * D.speed * 1.7 + s); return [cos(a) * w * k, sin(a) * h * k]; };
  const [u, v] = at(M.clock), [u2, v2] = at(M.clock + 0.1);
  return turned(Math.atan2(v2 - v, u2 - u), [u + (b?.[0] || 0), v + (b?.[1] || 0), V.floorM + 0.03]);
}
/** La taza `i`: recorre la órbita y además gira sobre sí misma, `turnsK` vueltas por cada una de la plataforma. Su puerta (−y de su
 *  marco) queda hacia afuera frente a la entrada Y a la salida: por eso `turnsK` es entero y deja resto 1 al dividirlo entre 4,
 *  con las dos puertas a 90° una de otra. */
const cupTurn = (V, a, a0) => V.turnsK * (a - a0) + a0 + Math.PI / 2;
/** Lo que hay que sumarle a cada taza para que, con la plataforma en `spin`, TODAS queden con la puerta hacia afuera. */
function cupsOut(V, spin, off) {
  return Array.from({ length: V.cups }, (_, i) => { const a = i / V.cups * TAU + spin, now = cupTurn(V, a, V.gates.inDeg * Math.PI / 180) + off[i], d = a + Math.PI / 2 - now; return off[i] + Math.atan2(sin(d), cos(d)); });
}
export function teacup(V, rM, M, i) {
  const a = i / V.cups * TAU + M.spin, a0 = V.gates.inDeg * Math.PI / 180, r = V.orbitK * rM;
  return turned(cupTurn(V, a, a0) + (M.cupOff?.[i] || 0), [cos(a) * r, sin(a) * r, V.deckM + 0.26]);
}
/** ¿La plaza `i` del carrusel es una carreta? Lo dice su tema (`materials.json → carousels.<tema>.seats`). */
export const isCart = (V, i) => { const S = MATERIALS.carousels[V.theme].seats; return S[i % S.length].startsWith("carreta"); };
/** La montura `i` del carrusel (`domain/carousel.js`): la órbita del de la villa; los bueyes cabecean despacio con su barra. */
export function carouselMount(V, rM, M, i) {
  const { u, v, angle } = seatPose(i, M.spin, rM);
  return { F: turned(angle, [u, v, 0]), lift: isCart(V, i) ? 0 : MATERIALS.carousels.rides.ox.bobM * (1 - cos(4 * M.spin + i)) };
}

// ── LOS ASIENTOS ──  `n` cuántos, `dock` a qué ángulo del juego se embarca ("rim": frente a la puerta), `angle(i)` qué
// ángulo del juego queda ahí con la vuelta en cero, `seat(i)` su marco, `pick` la plaza que se ofrece, `reach(i)` si a esa
// plaza se llega desde la plataforma, `unit(i)` en qué carro va (el que abre su puerta).
// `all`: la tanda entera sube y baja en la misma parada; `steps`, de carro en carro; `apart`, si la entrada y la salida piden dos paradas
// `way`: por dónde se camina de la plataforma `L` (`feriaGates.js → landingOf`) hasta la plaza, y `stand` dónde se para uno
// para sentarse: por omisión, de espaldas al asiento, un paso adelante de él. `hop`: se sube de un impulso (caballos, carritos)
const BENCH = 0.41;   // lo que levanta el asiento sobre los pies (`gait.js`)
const facing = (F, x, y, z, back = false) => inside(F, frame([x, y, z - BENCH], [back ? -1 : 1, 0, 0]));

// El asiento y los dos puños del mismo aro, tanto para el jugador como para
// el resto de la pista. Los puntos son locales al carro, incluso al chocar.
const grips = new WeakMap();
export function bumperSeat(car, frame) {
  const [x, z] = car.driverAtM;
  const seat = facing(frame, x, 0, z);
  if (!grips.has(car)) grips.set(car, toReach(wheelGrips(car.wheel.at, car.wheel), [x, 0, z - BENCH]));
  seat.reach = grips.get(car);
  return seat;
}
const polar = (a, r, z) => [cos(a) * r, sin(a) * r, z];
/** De un rumbo a otro por el contorno, por el lado más corto. */
const around = (a, b, r, z, step = 0.3) => { const d = Math.atan2(sin(b - a), cos(b - a)), n = Math.ceil(Math.abs(d) / step); return Array.from({ length: n + 1 }, (_, i) => polar(a + d * i / max(1, n), r, z)); };
const bearing = (F) => Math.atan2(F.p[1], F.p[0]);
const every = (n) => Array.from({ length: n }, (_, i) => i);
// AL LADO DE UN CARRITO CHOCÓN: `at(x, y, z)` en su marco, con `y` hacia el costado `e`; los otros carros; y por cuál costado
// se sube o se baja — el que da a la puerta, si no queda contra el borde ni contra otro carro
const rinkBeside = (V, F, e) => (x, y, z = V.floorM) => [0, 1].map((i) => F.p[i] + F.f[i] * (x - V.car.driverAtM[0]) + F.s[i] * e * y).concat(z);
const rinkOthers = (V, rM, F, M) => (M ? [...Array(V.drive.n).keys()].map((i) => rinkCar(V, rM, M, i).p) : []).filter((o) => hypot(o[0] - F.p[0], o[1] - F.p[1]) > 0.9);
// a cuánto del carrito se camina: por fuera de su puerta abierta
const RINK_LANE = 2.35;
function rinkSide(V, rM, F, L, M) {
  const g = L.at(L.x, L.top - 1), hw = V.halfK[0] * V.innerK * rM - 0.45, hh = V.halfK[1] * V.innerK * rM - 0.45;
  const cost = (e) => { const p = rinkBeside(V, F, e)(0, RINK_LANE); return hypot(p[0] - g[0], p[1] - g[1]) + (Math.abs(p[0]) > hw || Math.abs(p[1]) > hh ? 200 : 0) + (rinkOthers(V, rM, F, M).some((o) => hypot(o[0] - p[0], o[1] - p[1]) < 2.2) ? 100 : 0); };
  return cost(-1) < cost(1) ? -1 : 1;
}
export const SEATS = {
  wheel: {
    dock: -Math.PI / 2, steps: true, n: (V) => V.cabins, angle: (V, i) => i / V.cabins * TAU,
    seat: (V, rM, M, i, other) => facing(wheelCabin(V, rM, M, i), (other ? 1 : -1) * V.cabinM[0] * 0.26, 0, V.benchM - V.hangM - V.cabinM[2], other),
    unit: (i) => i, way: (V, rM, F, L) => [0.75, -0.55].map((d) => [0, L.g.n[1] * (V.cabinM[1] / 2 + d), L.h]),
  },
  hammer: {
    // filas de dos, espalda con espalda desde el medio: 0 y 1 miran adelante, 2 y 3 atrás, y las de afuera después. Cada fila
    // tiene su puerta (`doorM`, `door2M`), que da a la plataforma de su cabina: `side` 1 la de +v, a la derecha de quien entra
    n: (V) => V.arms.length * V.rowsM.length * 4, sides: { izquierda: 1, derecha: 0 }, pick: (V, rM, M, side) => (SEATS.hammer.sides[side] ?? 0) * V.rowsM.length * 4, deckOf: (V, i) => (Math.floor(i / (V.rowsM.length * 4)) ? -1 : 1), unit: (i) => i >> 1, side: (V, rM, F) => SEATS.hammer.deckOf(V, F.i), standM: 0.6,
    seat: (V, rM, M, i) => { const n = V.rowsM.length * 4, j = i % n; return facing(hammerHalf(V, hammerCabin(V, rM, M, Math.floor(i / n)), i & 2 ? -1 : 1), V.rowsM[j >> 2], (i & 1 ? -1 : 1) * V.sideM, V.seatHM); },
    way: (V, rM, F, L) => {
      const n = V.rowsM.length * 4, j = F.i % n, e = SEATS.hammer.deckOf(V, F.i), h = j & 2 ? -1 : 1, D = hammerDoors(V)[j >> 2], half = hammerHalf(V, frame([0, 0, 0], [1, 0, 0]), h), mid = (z) => put(half, [(D[0] + D[1]) / 2, 0, z]), p = [mid(V.seatHM + 0.7)[0], 0, mid(V.seatHM - BENCH)[2]];   // (el vano va ladeado: se pasa por su medio, a la altura del pecho)
      return [[p[0], e * (twinV(V) + 0.25), L.h], [p[0], e * (L.edgeM + 0.35), L.h], [p[0], e * (V.armOutM + V.cabM[1] * 0.3), hammerHub(V, rM) - V.armK * rM + p[2]]];
    },
  },
  swingboat: {
    // dos por banca, mirando al centro del barco; se embarca en la punta, que es donde más se siente
    n: (V) => V.benches * 2, pick: (V, rM, M) => [...Array(V.benches * 2).keys()].find((i) => !occupied("swingboat", V, i, M)), unit: () => 0,
    seat: (V, rM, M, i) => { const b = i >> 1, x = shipBench(V, rM, b), D = shipDeck(V, rM, x); return facing(shipHull(V, rM, M), x, (i & 1 ? -1 : 1) * D.half * 0.5, D.z + V.benchHM, b > (V.benches - 1) / 2); },
    way: (V, rM, F, L) => {
      const x = (SHIP_DOOR[0] + SHIP_DOOR[1]) / 2, to = F.p[0] + F.f[0] * 0.5, z = (u) => V.clearM + shipDeck(V, rM, u).z, n = L.g.n[1];
      return [[x, n * (L.edgeM + 0.35), L.h], [x, n * V.beamM * 0.3, z(x)], [x, 0, z(x)], [to, 0, z(to)]];
    },
  },
  tagada: {
    // se entra por la puerta del borde y se cruza el plato hasta el asiento
    dock: "rim", apart: true, n: (V) => V.seats, angle: (V) => V.doorDeg * Math.PI / 180, unit: () => 0,
    seat: (V, rM, M, i) => { const q = i / V.seats * TAU, k = V.dishK * rM * 0.88; return inside(tagadaDish(V, rM, M), frame([cos(q) * k, sin(q) * k, V.benchM - BENCH], [-cos(q), -sin(q), 0])); },
    way: (V, rM, F, L) => [polar(L.g.a, L.edgeM + 0.3, L.h), polar(L.g.a, V.dishK * rM * 0.92, V.restM), polar(L.g.a, V.dishK * rM * 0.66, V.restM)],
  },
  octopus: {
    // de carrito en carrito, a media plataforma: se llega por la escalera de la entrada y se sigue a la de la salida
    dock: -Math.PI / 2, steps: true, back: 3, n: (V) => V.arms, angle: (V, i) => i / V.arms * TAU, unit: (i) => i,
    seat: (V, rM, M, i) => facing(octopusArm(V, rM, M, i).car, -V.carM[0] * 0.12, 0, V.carM[2] * 0.2 + BENCH + 0.02),
    // El asiento está desplazado hacia atrás. Se entra por el centro de la
    // puerta y se sigue el arco en tramos cortos para que los hombros pasen
    // entre la hoja abierta y la baranda exterior en ambos sentidos.
    stand: (V, rM, F) => put(F, [V.carM[0] * 0.12, 0, 0]),
    way: (V, rM, F, L) => {
      const a = Math.atan2(-F.f[0], F.f[1]);
      return [...around(L.g.a, a, L.edgeM + L.depthM * 0.54, L.h, 0.05), polar(a, L.edgeM + 0.2, L.h)];
    },
  },
  swings: {
    dock: "rim", n: (V) => V.chairs, angle: (V, i) => i / V.chairs * TAU, unit: (i) => i, standM: 0.95,
    seat: (V, rM, M, i) => facing(swingsChair(V, rM, M, i).seat, 0, 0, 0.08),
    // por el suelo, alrededor de la tarima, y se sube por su grada frente a la silla de uno
    way: (V, rM, F, L) => { const r = V.baseK * rM, [w, h] = L.stepM, a = bearing(F); return [...around(L.g.a, a, r + w + 0.75, 0), polar(a, r + w * 0.5, h), polar(a, r - 0.35, L.h)]; }, floor: (V) => V.baseM, ground: true,
  },
  teacups: {
    // dos por taza, una frente a la otra con el volante en medio
    dock: "rim", n: (V) => V.cups * 2, angle: (V, i) => (i >> 1) / V.cups * TAU, unit: (i) => i >> 1, standM: 0.62,
    seat: (V, rM, M, i) => facing(teacup(V, rM, M, i >> 1), (i & 1 ? 1 : -1) * V.cup.seatR, 0, V.cup.benchM, !!(i & 1)),
    way: (V, rM, F, L) => { const o = V.orbitK * rM, z = F.p[2]; const a = bearing({ p: put(F, [V.cup.seatR, 0, 0]) }); return [...around(L.g.a, a, L.edgeM + L.depthM * 0.52, L.h), polar(a, L.edgeM + 0.2, L.h), polar(a, o + V.cup.lipR * 0.62, z)]; },
  },
  coaster: {
    n: (V) => V.cars, pick: (V, rM, M) => [...Array(V.cars).keys()].find((i) => !occupied("coaster", V, i, M)), unit: (i) => i + 1, standM: 0.26,
    seat: (V, rM, M, i) => facing(trainCar(V, M, i + 1), -0.1, 0, V.floorM + BENCH),
    // la plataforma queda al ras del piso del carro: se entra caminando derecho por el vano de su puerta
    // se anda por la orilla de la plataforma (`laneM`), que por el borde abren las puertas
    way: (V, rM, F, L) => [V.landing.laneM, 0.55].map((d) => [F.p[0] + F.f[0] * 0.26, (L.g.n[1] < -0.5 ? -1 : 1) * (L.edgeM + d), V.landing.hM]),
  },
  flume: {
    // en fila dentro del tronco, cada quien con su portillo; de la feria se bajan las gradas (`dock`) hasta el muelle, que queda al ras del borde de la tuca
    n: (V) => V.log.seatsM.length, pick: (V, rM, M) => [...Array(V.log.seatsM.length).keys()].find((i) => !occupied("flume", V, i, M)), unit: (i) => i, standM: 0.32,
    seat: (V, rM, M, i) => facing(tucaLog(V, M), V.log.seatsM[i], 0, V.log.floorM + BENCH),
    way: (V, rM, F, L) => { const D = V.dock, n = Math.round(-D.hM / D.stepM), by = [F.p[0] + F.f[0] * 0.32, D.edgeV + 1.05, D.hM]; if (L.key === "out") return [by]; return [L.at(L.x, D.topV, 0), ...Array.from({ length: n - 1 }, (_, i) => L.at(L.x, D.topV + (D.footV - D.topV) * (i + 0.5) / n, D.hM * (i + 1) / n)), L.at(L.x, D.footV, D.hM), by]; },
  },
  carousel: {
    dock: "rim", n: () => mounts.length, hop: true, unit: (i) => i,
    // la carreta se escoge por su pinta (`sides`); los demás, la primera que pase, y si van todas llenas, un buey
    sides: Object.fromEntries(MATERIALS.carousels.feria.seats.flatMap((k, i) => (k.startsWith("carreta:") ? [[k.slice(8), i]] : []))),
    pick: (V, rM, M, side) => { if (side) return SEATS.carousel.sides[side] ?? null; const n = mounts.length, from = Math.floor(M.clock); for (let k = 0; k < n; k++) { const i = (from + k) % n; if (isCart(V, i) && !occupied("carousel", V, i, M)) return i; } return null; },
    // a la carreta se sube por el frente: lo que para ante la puerta es el pie de su rampa, no ella
    angle: (V, i, rM) => i / mounts.length * TAU + (isCart(V, i) ? Math.atan2(rampFoot, rM * orbit) : 0),
    seat: (V, rM, M, i) => {
      const { F, lift } = carouselMount(V, rM, M, i), cart = isCart(V, i);
      return { ...inside(F, frame(cart ? [CART.benchM.xM, 0, cartFloor] : [-0.08, 0, saddle - 0.35 + lift])), astride: !cart };
    },
    way: (V, rM, F, L) => { const at = (x, z) => put(F, [x - CART.benchM.xM, -rampY, z - cartFloor]); const foot = at(rampFoot, L.h), a = F.astride ? bearing(F) : Math.atan2(foot[1], foot[0]); return [...around(L.g.a, a, L.edgeM + L.depthM * 0.52, L.h), polar(a, rM * 0.8, L.h), ...(F.astride ? [] : Array.from({ length: 5 }, (_, i) => at(mix(rampFoot, rampHinge[0], i / 4), mix(L.h, cartFloor, i / 4))))]; },
    stand: (V, rM, F, L) => (F.astride ? polar(bearing(F), rM * 0.79, L.h) : put(F, [0.62, 0, 0])),
  },
  cableway: {
    // dos por góndola, una frente a la otra; se sube y se baja por la puerta de afuera, con la góndola a media vuelta de la rueda
    dock: 0, line: true, n: (V) => V.line.cabins * 2, angle: (V, i) => i >> 1, unit: (i) => i >> 1, standM: 0.66,
    seat: (V, rM, M, i) => { const C = cabinAt(V, M, i >> 1); return { ...facing(C, (i & 1 ? 1 : -1) * V.cabin.seatM, 0, V.cabin.benchM, !!(i & 1)), cab: C }; },
    way: (V, rM, F, L) => { const w = V.cabin.halfM[1], z = V.standZ ?? V.cabin.stepM, out = put(F.cab, [0, w + 0.95, 0]); return [...(L.key === "out" && V.standZ == null ? V.cabin.aroundM : []).map(([u, v]) => [u, v, z]), [out[0], out[1], z], put(F.cab, [0, w * 0.35, 0])]; },
    brake: ({ V }, M, dock, only) => cableBrake(V, M, dock, only, (i) => occupied("cableway", V, i, M)),
  },
  rink: {
    // el primero espera vacío: es el que manejás vos
    n: (V) => V.drive.n, pick: () => 0, drive: true, mine: 0, unit: (i) => i,
    seat: (V, rM, M, i) => bumperSeat(V.car, rinkCar(V, rM, M, i)),
    // el carrito queda donde queda: se camina por la pista hasta su puerta, rodeando los demás; estribo, hule y adentro
    way: (V, rM, F, L, M) => {
      const C = V.car, e = rinkSide(V, rM, F, L, M), at = rinkBeside(V, F, e), x = (C.doorM[0] + C.doorM[1]) / 2, g = L.at(L.x, L.top - 1, L.h), c = at(0, 0);
      const rel = [0, 1].map((i) => g[i] - c[i]), along = rel[0] * F.f[0] + rel[1] * F.f[1], w = along < 0 ? -1 : 1, lat = (rel[0] * F.s[0] + rel[1] * F.s[1]) * e;
      // (con otro carrito encima, un poco más pegado al suyo)
      const lane = [RINK_LANE, 2.1, 1.95].find((y) => rinkOthers(V, rM, F, M).every((o) => [at(x, y), at(w * 2.6, y)].every((p) => hypot(o[0] - p[0], o[1] - p[1]) > 2.2))) || 1.95, end = at(x, lane);
      const walk = [g, ...(lat < -1.5 ? [at(w * 2.6, -1.95)] : []), ...(lat < 1.5 || Math.abs(along) > 2.6 ? [at(w * 2.6, lane)] : []), end], out = [g];
      for (let k = 1; k < walk.length; k++) {
        const a = walk[k - 1], b = walk[k], d = hypot(b[0] - a[0], b[1] - a[1]) || 1;
        for (const q of rinkOthers(V, rM, F, M).map((o) => ({ o, q: ((o[0] - a[0]) * (b[0] - a[0]) + (o[1] - a[1]) * (b[1] - a[1])) / d })).sort((m, n) => m.q - n.q)) {
          if (q.q < 0 || q.q > d) continue;
          const n = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d], off = (a[0] - q.o[0]) * n[0] + (a[1] - q.o[1]) * n[1], sg = off < 0 ? -1 : 1;
          if (Math.abs(off) < 2.5) out.push([q.o[0] + n[0] * sg * 2.8, q.o[1] + n[1] * sg * 2.8, V.floorM]);
        }
        out.push(b);
      }
      const z = V.floorM + 0.03;
      return [...out, at(x, C.bumperM[1] / 2 + C.stepM[1] / 2, z + C.stepM[0]), at(x, C.bumperM[1] / 2 - 0.12, z + C.bumperHM), at(x, 0.35, F.p[2])];
    },
    side: (V, rM, F, L, M) => rinkSide(V, rM, F, L, M),
  },
};
/** De afuera de la puerta `key` hasta quedar de pie frente a la plaza `i`, con el juego ya parado: [[u, v, alto]…]. */
export function boardWay({ form, V, rM }, F, key, outM, M = null) {
  const S = SEATS[form], L = landingOf(V, key), d = S.standM ?? 0.5;
  const stand = S.stand ? S.stand(V, rM, F, L) : [F.p[0] + F.f[0] * d, F.p[1] + F.f[1] * d, S.floor ? S.floor(V) : F.p[2]];
  const up = climb(V, key, outM, S.deckOf?.(V, F.i)); if (S.ground) up.length = 2;   // hasta el portón: lo demás va por el suelo
  return [...up.map(([u, v, z]) => [u, v, (z || 0) + (V.standZ || 0) + ((key === "out" && V.gates.outZ) || 0)]), ...S.way(V, rM, F, L, M), stand];
}

// ── LAS PUERTAS ──  `M.gates`: cuánto va abierto cada portón (`in`, `out`, los de la otra estación, `topin` y `topout`, y el del puente a
// la isla, `isle`); `M.doors`: la de cada carro, y de qué lado da. Se abren y se cierran con el paso del juego (`advanceMotion`)
export const gateKey = (ride, key) => (ride.A?.station ? `top${key}` : key);
/** El portón `key` queda abierto mientras alguien lo pida: se dice cada paso. */
export function setGate(M, key, on) { const g = ((M.gates ??= {})[key] ??= { k: 0, on: false }); g.on = on; }
/** Abre o cierra la puerta del carro de la plaza `seat`, del lado del portón `key`. */
export function setDoor(ride, M, key, seat, on = true) {
  const { V, rM } = ride, S = SEATS[ride.form], u = S.unit(seat, V), D = (M.doors ??= {});
  if (!on) { for (const d of Object.values(D)) if (d.u === u) d.on = false; return; }
  const side = S.side ? S.side(V, rM, seatFrame(ride.form, V, rM, M, seat), landingOf(V, key), M) : gatesOf(V)[key].n[1] < 0 ? -1 : 1, d = (D[`${u}:${side}`] ??= { u, side, k: 0 }); d.on = true;
}
export const gateK = (M, key) => M.gates?.[key]?.k || 0;
/** Cuánto va abierta la puerta del carro `u` (del lado `side`, si tiene dos): 0 cerrada, 1 abierta. */
export function doorK(M, u, side = null) { let k = 0; if (M.doors) for (const id in M.doors) { const d = M.doors[id]; if (d.u === u && (side == null || side === d.side)) k = max(k, d.k); } return smooth(k); }
/** ¿Está todo cerrado? */
export const shut = (M) => ![...Object.values(M.gates || {}), ...Object.values(M.doors || {})].some((d) => d.k > 0 || d.on);
function advanceDoors(M, dt) {
  for (const L of [M.gates, M.doors]) for (const id in L) { const D = L[id]; D.k = max(0, min(1, D.k + (D.on ? dt : -dt) / GATE.openS)); }
}
/** Una hoja con su bisagra en `at` del marco `F`: su largo va hacia `dir` (±1) y se abre hacia `side`. */
export const hinge = (F, at, dir, side, k, angle = 1.75) => { const a = k * angle; return inside(F, frame(at, [dir * cos(a), side * sin(a), 0])); };

/** ¿Va gente en la plaza `i`? En un juego vivo, quien se subió (`M.seats`, `feriaGuests.js`); si no, los del registro. */
export function occupied(form, V, i, M = null) {
  if (M?.seats) return !!M.seats[i];
  const S = SEATS[form], n = S.n(V);
  if (S.drive) return i > 0;   // los carritos van todos con gente, menos el que se ofrece
  if (V.riderSeats) return V.riderSeats.includes(i);
  return taken(i, n, V.riders || 0);
}
// El gesto sigue el movimiento real de la atracción. Al detenerse en el
// andén, ni el reloj de la feria ni el de la cámara pueden levantar los brazos.
export function armLift(form, M, i) {
  if (form === "rink") return undefined;
  if (M.docked || form === "cableway") return 0;
  const phase = (M.clock || 0) * 1.45 + i * 2.4;
  if (form === "coaster" || form === "flume") {
    return smooth(((M.v || 0) - .4) / 3.6) * (.96 + .04 * sin(phase));
  }
  const swing = form === "hammer" || form === "swingboat";
  const motion = swing ? Math.hypot(M.th || 0, M.w || 0) : M.power || 0;
  const lift = smooth(motion / .7);
  // En los juegos tranquilos alternan el saludo y el descanso. En los
  // rápidos se mantienen arriba, con un ritmo distinto en cada asiento.
  if (form === "wheel" || form === "carousel") return lift * smooth(sin(phase * .55) + .25);
  return lift * (.86 + .14 * sin(phase));
}

export function seatFrame(form, V, rM, M, i, other) {
  const seat = SEATS[form].seat(V, rM, M, i, other);
  seat.i = i;
  seat.armLift = armLift(form, M, i);
  return seat;
}
export const seatCount = (form, V) => SEATS[form].n(V);

// ── EL MOVIMIENTO ──
/** El de siempre, sin nadie encima, como función del reloj: lo que usan la hoja de arte y las pruebas. */
export function steady(V, t, ph = 0) {
  return { spin: t * (V.spin || 0) * TAU + ph, power: 1, clock: t, ph, ...(V.coaster && { s: V.coaster.dockM + t * 6, v: 0 }), ...(V.line && { line: t * V.line.speedMS, v: V.line.speedMS }), th: V.pendulum ? sin(t * 1.1 + ph) * V.pendulum.showRad : 0, w: 0, want: 1 };
}
const G = 9.8;
/** Lo que vale g/L en el péndulo del juego (1/s²). Con contrapeso (`massK`, a `counterK` del brazo, del otro lado del eje)
 *  el momento se resta y la inercia se suma: (m·L − M·Lc)·g / (m·L² + M·Lc²). */
export function pendulumK({ form, V, rM }) {
  const L = (form === "hammer" ? V.armK : V.pivotK) * rM, m = V.pendulum.massK || 0, c = V.counterK || 0;
  return G / L * (1 - m * c) / (1 + m * c * c);
}
function swingStep(P, k, M, dt) {
  const energy = 0.5 * M.w * M.w + k * (1 - cos(M.th)), way = M.way || 1;
  let on = M.want > 0, room;
  if (P.turns) {
    // la tanda: vueltas contadas, y a soltarlo
    if (on && (M.turns || 0) >= P.turns) { M.over = true; on = false; }
    room = energy < 0.5 * P.cruiseRadS ** 2;
    if (M.over && M.want > 0 && !M.held && M.docked && (M.rest = (M.rest || 0) + dt) > P.restS) { M.over = M.docked = false; M.turns = M.rest = 0; M.way = -way; }
  } else {
    if (on && !M.held) on = M.clock % (P.onS + P.offS) < P.onS;
    room = energy < 2 * k * P.topK;
  }
  if (on && room) M.w += (M.w * way < -1e-4 ? -way : way) * P.motor * (M.w * M.th < 0 ? P.downK ?? 1 : 1) * dt;
  else if (!on) M.w *= Math.exp(-dt * (energy < k * (1 - cos(P.brakeRad)) && (M.want === 0 || M.over) ? P.brake : P.coast));
  M.w -= k * sin(M.th) * dt;
  M.th += M.w * dt;
  if (Math.abs(M.th) > Math.PI) { M.th -= Math.sign(M.th) * TAU; M.turns = (M.turns || 0) + 1; }
  if ((M.want === 0 || M.over) && Math.abs(M.th) < 0.07 && Math.abs(M.w) < 0.14) { M.th *= Math.exp(-dt * 6); M.w *= Math.exp(-dt * 6); M.docked = Math.abs(M.th) < 0.012; }
}
/** Avanza un juego `dt` segundos. `M.want` 0 lo frena, 1 lo pone a andar; `M.stop` es el frenado que deja un asiento en su sitio. */
export function advanceMotion(ride, M, dt) {
  advanceDoors(M, dt);
  if (ride.V.line) { cableStep(ride.V, M, dt); return; }
  if (ride.V.coaster) {
    const was = M.s; M.clock += dt; coasterStep(ride.V, M, dt);
    // la tuca cae a la poza: desde ahí se cuenta el salpicón
    if (ride.V.pool) { const T = coasterTrack(ride.V), at = (T.pool ??= T.rows.findIndex((r, i) => i / T.N * T.L > T.top + 6 && r.p[2] < ride.V.coaster.points[0][2] + 0.3) / T.N * T.L) - ride.V.log.gripM; if (Math.floor((was - at) / T.L) !== Math.floor((M.s - at) / T.L)) M.splash = M.clock; }
    return;
  }
  const { V, rM } = ride, ramp = V.ride?.rampS || 3, was = M.spin;
  if (M.stop) {
    const S = M.stop; S.e = min(S.T, S.e + dt);
    const k = S.e / S.T, k2 = k * k, k3 = k2 * k;
    M.spin = S.from * (2 * k3 - 3 * k2 + 1) + S.v0 * S.T * (k3 - 2 * k2 + k) + S.to * (3 * k2 - 2 * k3);
    M.power = S.p0 * (1 - smooth(k));
    if (S.cups) M.cupOff = S.cups.map((c, i) => S.cups0[i] + (c - S.cups0[i]) * smooth(k));
    if (k >= 1) M.docked = true;
  } else {
    M.power = max(0, min(1, M.power + (M.want ? 1 : -1) * dt / ramp));
    M.spin += (V.spin || 0) * TAU * M.power * (M.held ? V.ride?.spinK || 1 : 1) * dt;
    if (!M.want && !V.pendulum && !M.power) M.docked = true;
  }
  M.clock += dt * M.power;
  if (V.flight && dt > 0) flySwings(ride, M, was, dt);
  // las barras del barco: bajan cuando arranca y suben cuando ya paró
  if (V.barM) M.bar = max(0, min(1, (M.bar ?? (M.docked ? 0 : 1)) + (M.docked ? -dt : dt) / 0.8));
  if (V.pendulum) {
    const n = max(1, Math.ceil(dt * 120)), k = pendulumK(ride);
    for (let i = 0; i < n; i++) swingStep(V.pendulum, k, M, dt / n);
  }
  for (const b of Object.values(M.bumps || {})) { b[0] *= Math.exp(-dt * 0.5); b[1] *= Math.exp(-dt * 0.5); }
}
/** Pide que pare con una plaza libre frente a `angle` (el del juego): escoge la que antes llega, y la devuelve. */
export function brakeTo(ride, M, angle, only = null, quickS = 0) {
  const { V, rM, form } = ride, S = SEATS[form];
  M.want = 0; M.docked = false; M.rush = !M.held;
  if (S.brake) return S.brake(ride, M, angle, only);
  if (S.dock == null) return Array.isArray(only) ? only[0] : only;
  const v0 = (V.spin || 0) * TAU * M.power * (M.held ? V.ride?.spinK || 1 : 1), T = V.ride?.stopS || 4, least = M.spin + v0 * T * 0.42;
  let best = null;
  for (let i = 0; i < S.n(V); i++) {
    if (Array.isArray(only) ? !only.includes(i) : only != null ? i !== only : occupied(form, V, i, M)) continue;
    const want = angle - S.angle(V, i, rM), to = want + Math.ceil((least - want) / TAU - 1e-6) * TAU;
    if (!best || to < best.to) best = { i, to };
  }
  // lo que le falta girar después de frenar solo lo recorre a su paso: el freno dura más (y si es mucho, se apura un poco)
  const extra = v0 > 0.01 ? (best.to - least) / v0 : (best.to - least) / 0.9;
  M.stop = { from: M.spin, v0, to: best.to, T: quickS || min(T + extra * 1.3, 7 + (best.to - M.spin) * 1.2), e: 0, p0: M.power };
  if (V.cups) { M.stop.cups0 = M.cupOff ?? every(V.cups).map(() => 0); M.stop.cups = cupsOut(V, best.to, M.stop.cups0); }
  return best.i;
}
export function release(M) { M.want = 1; M.docked = M.over = false; M.turns = M.rest = 0; delete M.stop; M.held = false; }
