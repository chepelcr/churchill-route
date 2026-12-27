// LA GENTE QUE CAMINA LA ISLA — llega en el Teleférico, por el puente de la montaña rusa o por el muelle de la Tuca Loca. Cada quien
// agarra un sendero y en cada unión escoge otro al azar, se para a ver o a sacar una foto, y después de unos cuantos se va por el
// camino más corto a la terminal, hace su fila y baja a la feria en góndola: un viaje de ida y uno de vuelta, como vos. Quien se
// bajó de la Tuca Loca sale por el islote.
//
// Los senderos son los de la isla (`domain/isle.js → trails`): `net()` los parte en tramos de unión a unión. Cada quien va por su
// derecha y no se le mete a quien lleva adelante. Perillas: `simulation.json → feriaLife.isle`.
import SIM from "../content/simulation.json" with { type: "json" };
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import { PX_PER_M as ppm } from "../domain/units.js";
import { isleOf } from "../domain/isle.js";
import { standsAt } from "../domain/isleFooting.js";
import { toIsleM } from "./cableway.js";
import { state } from "./state.js";
import { joinLine, lineList } from "./feriaGuests.js";
import { floorAt } from "./feriaTrip.js";
import { fromIsle, isleLevel, toIsle } from "./isleWalk.js";
import { tuning } from "./tuning.js";

const V = FERIA.iriria.view3d, K = SIM.feriaLife.isle, { hypot, atan2, sin, cos, min, max, abs } = Math;
/** A cuánto se pasa junto a esta persona (metros); si llevan rato topados, rozando. */
export const roomFor = (pe) => (pe.trek.jam > K.jamS ? K.brushM : K.passM);
/** En silla de ruedas: sólo por rampa, y bien por su orilla para que quepa quien viene de frente. */
const chair = (pe) => !!pe._avatar?.wheelchair?.enabled;
const turn = (a, b) => atan2(sin(b - a), cos(b - a));

// ── LA RED DE SENDEROS ──
let NET = null;
/** { nodes: [{ p, out: [{ e, dir, to }] }], edges: [{ rows, a, b, id, len }], next(goal): por dónde seguir desde cada unión }. */
export function net() {
  if (NET) return NET;
  const G = isleOf(V), trails = G.trails.filter((t) => !K.skip.includes(t.id)), nodes = [], edges = [];
  const add = (p) => { if (!nodes.some((n) => hypot(n.p[0] - p[0], n.p[1] - p[1]) < 2.2 && abs(n.p[2] - p[2]) < 1.6)) nodes.push({ p, out: [] }); };
  for (const J of G.joints) add(J.p); for (const t of trails) { add(t.rows[0].p); add(t.rows.at(-1).p); }
  for (const t of trails) {
    const cuts = [];
    nodes.forEach((n, i) => { let best = null; t.rows.forEach((q, k) => { const d = hypot(q.p[0] - n.p[0], q.p[1] - n.p[1]); if (d < 2.3 && abs(q.p[2] - n.p[2]) < 1.7 && (!best || d < best.d)) best = { k, d, i }; }); if (best) cuts.push(best); });
    cuts.sort((a, b) => a.k - b.k);
    for (let i = 1; i < cuts.length; i++) {
      const a = cuts[i - 1], b = cuts[i], rows = t.rows.slice(a.k, b.k + 1); if (rows.length < 3) continue;
      const e = { rows, a: a.i, b: b.i, id: t.id, len: rows.length }; edges.push(e);
      nodes[a.i].out.push({ e, dir: 1, to: b.i }); nodes[b.i].out.push({ e, dir: -1, to: a.i });
    }
  }
  const at = (id, end) => { const p = trails.find((t) => t.id === id).rows.at(end).p; return nodes.findIndex((n) => hypot(n.p[0] - p[0], n.p[1] - p[1]) < 2.3 && abs(n.p[2] - p[2]) < 1.7); };
  // el camino más corto a cada salida: de cada unión, el tramo que sigue
  const toward = (goal) => {
    const d = nodes.map(() => Infinity), hop = nodes.map(() => null), open = new Set([goal]); d[goal] = 0;
    while (open.size) { const n = [...open].reduce((a, b) => (d[b] < d[a] ? b : a)); open.delete(n); for (const o of nodes[n].out) if (d[n] + o.e.len < d[o.to]) { d[o.to] = d[n] + o.e.len; hop[o.to] = nodes[o.to].out.find((q) => q.e === o.e && q.to === n); open.add(o.to); } }
    return { goal, hop, d };
  };
  return (NET = { nodes, edges, goals: { cable: toward(at("estacion", 0)), feria: toward(at("paso", 0)) } });
}

// ── CADA QUIEN ──
let people = [];
export const isleCrowd = () => people;
export const closeIsle = () => { people = []; };
const quota = () => tuning.quality().isleWalkers ?? K.walkers;
/** ¿Cabe más gente en la isla? 0 vacía, 1 llena. */
export const isleFull = () => people.length / (quota() * K.maxK);
/** ¿Se puede hacer fila en (u, v), en el marco del teleférico, sobre el muelle de la terminal? */
export const terminalOk = (p) => standsAt(...toIsleM(FERIA.teleferico.view3d, p).slice(0, 2), V.isle.cable.terminal.zM, 0.35, 0.45);
const topLine = () => lineList().find((f) => f.top)?.top;

// el alto se acomoda de a poco: donde un tablado empalma con otro nadie pega un brinco
function place(pe, dt = 9) {
  const T = pe.trek, [x, y] = fromIsle(T.u, T.v); T.z = isleOf(V).floorAt(T.u, T.v, T.z); T.h ??= T.z; T.h += max(-dt * 2.5, min(dt * 2.5, T.z - T.h)); pe.x = x; pe.y = y; pe.foot = isleLevel() + T.h - floorAt(x, y);
}
function take(pe, o, i = o.dir > 0 ? 0 : o.e.rows.length - 1) { Object.assign(pe.trek, { e: o.e, dir: o.dir, to: o.to, i }); }
/** Alguien que acaba de llegar a la isla, parado donde está: agarra el sendero que tiene ahí. `goal`: "feria" si ya va de salida. */
export function arrive(pe, rand, goal = null) {
  const N = net(), [u, v] = toIsle(pe.x, pe.y), z = pe.foot + floorAt(pe.x, pe.y) - isleLevel(); let best = null;
  for (const e of N.edges) if (!(chair(pe) && K.stairs.includes(e.id))) e.rows.forEach((q, i) => { const d = hypot(q.p[0] - u, q.p[1] - v) + abs(q.p[2] - z) * 2; if (!best || d < best.d) best = { e, i, d }; });
  const { e, i } = best, ends = [{ e, dir: 1, to: e.b }, { e, dir: -1, to: e.a }];
  pe.trek = { u, v, z, lane: K.laneM + (chair(pe) ? 0.12 : (pe.k - 0.5) * 0.3), left: K.legs[0] + Math.floor(rand() * (K.legs[1] - K.legs[0] + 1)), goal, wait: 0, since: 0 };
  // para donde haya más por andar: nunca a la punta por donde llegó
  const open = (o) => N.nodes[o.to].out.length > 1, o = goal ? ends.sort((a, b) => N.goals[goal].d[a.to] - N.goals[goal].d[b.to])[0] : ends.filter(open)[Math.floor(rand() * 2) % max(1, ends.filter(open).length)] || ends[0];
  take(pe, o, i); pe.loose = false; pe.still = false; people.push(pe); place(pe);
}
/** Gente que ya andaba por la isla al abrir la feria. */
export function seedIsle(hire, rand, at, wheels = () => {}) {
  const N = net(), open = N.edges.filter((e) => !K.oneWay.includes(e.id)), ramps = open.filter((e) => !K.stairs.includes(e.id));
  for (const [n, pe] of hire(quota(), at).entries()) {
    if (n < K.chairs) wheels(pe, n); const paths = chair(pe) ? ramps : open;
    const e = paths[Math.floor(rand() * paths.length)], i = Math.floor(rand() * e.rows.length), q = e.rows[i], [x, y] = fromIsle(q.p[0], q.p[1]);
    Object.assign(pe, { x, y, foot: isleLevel() + q.p[2] - floorAt(x, y) }); arrive(pe, rand); pe.trek.left = Math.floor(rand() * K.legs[1]);
  }
}
function choose(pe, rand) {
  const T = pe.trek, N = net(), node = N.nodes[T.to];
  if (!T.goal && --T.left <= 0 && !chair(pe)) { const L = topLine(); if (L && L.queue.length + L.coming < L.marks.length) { T.goal = "cable"; L.coming++; } }
  const hop = T.goal && N.goals[T.goal].hop[T.to]; if (hop) return take(pe, hop);
  const all = node.out.filter((o) => !K.oneWay.includes(o.e.id) && !(chair(pe) && K.stairs.includes(o.e.id))), on = all.filter((o) => o.e !== T.e), list = on.length ? on : all.length ? all : node.out;
  take(pe, list[Math.floor(rand() * list.length)]);
}
// a vos se te hace campo: se orilla del lado contrario al que llevás
function sideOf(q, T, me) { if (T.give == null || T.since - T.gave > 3) { const [u, v] = toIsle(me.x, me.y); T.give = (u - q.p[0]) * q.s[0] + (v - q.p[1]) * q.s[1] > 0 ? -1 : 1; T.gave = T.since; } return T.give; }
// a quien está parado a la orilla se le pasa por el medio; si en ese campo viene alguien de frente, uno se espera atrás y lo deja pasar
function beside(pe, q) {
  const T = pe.trek, was = T.aside, F = [q.f[0] * T.dir, q.f[1] * T.dir]; T.aside = T.hold = false; let stop = null, from = 9, met = 9;
  for (const o of people) {
    const Q = o.trek, a = Q.u - T.u, b = Q.v - T.v; if (o === pe || abs(a) > 7 || abs(b) > 7 || abs(Q.z - T.z) > 1.2) continue;
    const on = a * F[0] + b * F[1], off = ((Q.u - q.p[0]) * q.s[0] + (Q.v - q.p[1]) * q.s[1]) * T.dir; if (abs(off) > q.w) continue;
    if (Q.wait > 0) { if (off > 0 && on > -0.7 && on < 2.2 && on < from) { from = on; stop = o; } } else if (Q.e === T.e && Q.dir !== T.dir && on > 0) { met = min(met, on); if (Q.aside && on < 4.2 && !was) T.hold = true; }
  }
  if (!stop || T.hold) return null;
  if (!was && met < 6.5) { T.hold = from < 1.3; return null; }
  T.aside = true; return -0.05;
}
// por la salida de un juego se va en fila: detrás de vos, y detrás de quien ya está esperando. Si venís de frente, se orillan como siempre
function waitsBehind(pe, q, me) {
  const T = pe.trek, F = [q.f[0] * T.dir, q.f[1] * T.dir], front = (u, v, gap) => { const a = u - T.u, b = v - T.v; return a * F[0] + b * F[1] > 0.1 && hypot(a, b) < gap; };
  if (me) { const [u, v] = toIsle(me.x, me.y), w = state.parkWalk, z = (w.isleZ ?? isleLevel()) - isleLevel(), [x1, y1] = fromIsle(T.u + F[0], T.v + F[1]), [x0, y0] = fromIsle(T.u, T.v); if (abs(z - T.z) < 1.5 && front(u, v, K.exitGapM) && ((w.vx || 0) * (x1 - x0) + (w.vy || 0) * (y1 - y0)) / ppm / ppm > -0.3) return true; }
  return people.some((o) => o !== pe && o.trek.halt && o.trek.e === T.e && o.trek.dir === T.dir && front(o.trek.u, o.trek.v, 1));
}
/** Un paso de quienes andan por la isla. `home(persona)`: la que ya salió por el islote. */
export function advanceIsle(dt, rand, home) {
  const me = state.parkWalk?.actor;
  for (const pe of [...people]) {
    const T = pe.trek; T.since += dt; pe.pose = null;
    // parado casi en medio, y viene quien juega: sigue su camino, que ya sabe orillarse
    if (T.wait > 0 && me && hypot(me.x - pe.x, me.y - pe.y) < K.giveM * ppm) { const q = T.e.rows[max(0, min(T.e.rows.length - 1, T.i))]; if (abs((T.u - q.p[0]) * q.s[0] + (T.v - q.p[1]) * q.s[1]) < K.passM + 0.05) T.wait = 0; }
    if (T.wait > 0) {
      // parado a la orilla, mirando para afuera
      const q = T.e.rows[max(0, min(T.e.rows.length - 1, T.i))], s = (T.u - q.p[0]) * q.s[0] + (T.v - q.p[1]) * q.s[1], by = max(-dt * 0.5, min(dt * 0.5, (q.w - 0.36) * T.dir - s)); T.u += q.s[0] * by; T.v += q.s[1] * by; place(pe, dt);
      T.wait -= dt; pe.ang += turn(pe.ang, T.look) * min(1, dt * 4); pe.ph += dt; pe.pose = pe.k < 0.45 && T.wait > 1 ? { photo: true } : pe.k > 0.85 ? { arms: "wave" } : null;
      if (T.wait <= 0) T.since = 0;
      continue;
    }
    // a la terminal: al final de la fila
    const L = T.goal === "cable" && T.e.id === "estacion" && topLine();
    if (L) { const m = L.marks[min(L.queue.length, L.marks.length - 1)], p = toIsleM(FERIA.teleferico.view3d, m); if (hypot(p[0] - T.u, p[1] - T.v) < 2.6) { people.splice(people.indexOf(pe), 1); pe.trek = null; joinLine(L, pe); continue; } }
    const R = T.e.rows, ahead = T.i + T.dir * 2;
    if (ahead < 0 || ahead >= R.length) {
      if (T.goal === "feria" && net().goals.feria.goal === T.to) {
        // sale del islote: sigue derecho hasta pisar el tablado de la feria
        const q = R.at(ahead < 0 ? 0 : -1); T.u += q.f[0] * T.dir * pe.v * K.paceK * dt; T.v += q.f[1] * T.dir * pe.v * K.paceK * dt; const [x, y] = fromIsle(T.u, T.v), z = isleLevel() + T.z;
        T.off = (T.off || 0) + dt; pe.x = x; pe.y = y; pe.foot = z - floorAt(x, y); pe.ph += dt * 5;
        if (abs(pe.foot) < 0.3 || T.off > 6) { people.splice(people.indexOf(pe), 1); pe.trek = null; pe.foot = 0; home(pe); }
        continue;
      }
      choose(pe, rand); continue;
    }
    if (K.exits.includes(T.e.id) && (T.halt = waitsBehind(pe, R[ahead], me))) continue;
    T.halt = false;
    const q = R[ahead], near = me && hypot(me.x - pe.x, me.y - pe.y) < K.giveM * ppm, side = (near ? q.w - 0.38 : beside(pe, q) ?? min(q.w - 0.4, T.lane)) * (near ? sideOf(q, T, me) : T.dir), goal = [q.p[0] + q.s[0] * side, q.p[1] + q.s[1] * side], d = hypot(goal[0] - T.u, goal[1] - T.v);
    // no se le mete a quien lleva adelante
    const f = [(goal[0] - T.u) / (d || 1), (goal[1] - T.v) / (d || 1)]; let slow = !near && T.hold ? 0 : 1;
    for (const o of people) if (o !== pe && !(o.trek.wait > 0) && abs(o.trek.z - T.z) < 1.2) { const a = o.trek.u - T.u, b = o.trek.v - T.v, on = a * f[0] + b * f[1]; if (on > 0 && on < 1.3 && abs(a * f[1] - b * f[0]) < 0.5 && (o.trek.dir === T.dir || o.trek.e !== T.e)) slow = min(slow, max(0.05, (on - 0.8) * 2)); }
    const go = min(d, pe.v * K.paceK * slow * dt), u = T.u + f[0] * go, v = T.v + f[1] * go, [x, y] = fromIsle(u, v);
    if (me && hypot(x - me.x, y - me.y) < K.passM * ppm && hypot(x - me.x, y - me.y) < hypot(pe.x - me.x, pe.y - me.y)) {
      // topó con quien juega: se corre a su orilla. Si ya no hay para dónde, al rato se pasan rozando (`roomFor`)
      T.jam = (T.jam || 0) + dt;
      const [mu, mv] = toIsle(me.x, me.y), at = (a, b) => (a - q.p[0]) * q.s[0] + (b - q.p[1]) * q.s[1], mine = at(T.u, T.v), to = mine >= at(mu, mv) ? 1 : -1, by = pe.v * K.paceK * dt;
      if (abs(mine + to * by) < q.w - 0.3) { T.u += q.s[0] * to * by; T.v += q.s[1] * to * by; place(pe, dt); }
      continue;
    }
    T.jam = 0;
    const was = [pe.x, pe.y]; T.u = u; T.v = v; T.z += (q.p[2] - T.z) * min(1, go / max(0.5, d)); place(pe, dt);
    pe.ang += turn(pe.ang, atan2(pe.y - was[1], pe.x - was[0])) * min(1, dt * 7); pe.ph += dt * 5;
    if (d < 0.9) T.i += T.dir;
    if (!T.goal && T.since > K.restEveryS && rand() < dt * 0.12 && (q.kind === "ground" || q.kind === "bridge") && !q.pad) { T.wait = K.restS[0] + rand() * (K.restS[1] - K.restS[0]); const s = [q.s[0] * T.dir, q.s[1] * T.dir], [ax, ay] = fromIsle(T.u + s[0], T.v + s[1]); T.look = atan2(ay - pe.y, ax - pe.x); }
  }
}
