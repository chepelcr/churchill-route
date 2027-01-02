// LA VIDA DE LA FERIA — nadie se queda plantado en un sitio: la gente anda sola, en pareja o en grupito, y va de una cosa a
// otra. Hace fila y se monta en un juego (`feriaGuests.js`), compra algo en un puesto y se lo come caminando, baila un rato
// frente a la tarima, juega, se para a ver un juego o a conversar, y sigue. Los que bailan, los de las filas y los que van
// montados son LA MISMA gente: quien se baja de un juego se va a lo siguiente y otro llega a la fila.
//
// Qué tan seguido hace cada cosa, cuánto tarda y qué lleva en la mano: `simulation.json → feriaLife`; cuántos, según la
// calidad gráfica (`effects.json → quality.<nivel>.feriaWalkers`). Todo sale de una semilla: sin `Math.random`.
import SIM from "../content/simulation.json" with { type: "json" };
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import { WORLD2D as W } from "../world2d/index.js";
import { lookFor } from "../avatar/people.js";
import { PX_PER_M as ppm } from "../domain/units.js";
import { FACING_OFFSET, attractionContact, contactR } from "./attractionContact.js";
import { standsIn } from "../domain/feriaPosts.js";
import { advanceLines, closeLines, joinLine, openTo, shortK, stepTo, tailOf } from "./feriaGuests.js";
import { beyond, gatesOf } from "./feriaGates.js";
import { RIDES, floorAt, toWorld } from "./feriaTrip.js";
import { advanceIsle, arrive, closeIsle, isleFull, seedIsle, terminalOk } from "./isleLife.js";
import { advanceRaver, applaud, followRhythm, raveSpots } from "./rave.js";
import { buildOf, comeTogether, coupleAt, inSkirt, matched } from "./couples.js";
import { stageBeat } from "./stageMusic.js";
import { pedestrians, state } from "./state.js";
import { tuning } from "./tuning.js";
import { cellAt, centre, makeGrid, nearestCell, route } from "./walkGrid.js";

// cuando la canción trae su ritmo —la orquesta siempre, y Urtech en la fiesta de fin de año— la pista baila ése (`newYearShow.djParty`); con el set de siempre, un rave
const PARTY = { ...SIM.crowds.feriaAudience, ...SIM.newYearShow.djParty }, PAIR = SIM.newYearShow.party.couples;
const SPOT_M = SIM.personalSpace.you.spotM, L = SIM.feriaLife, AU = SIM.crowds.feriaAudience, TAU = Math.PI * 2, { min, max, hypot, atan2, cos, sin } = Math;
const turn = (a, b) => atan2(sin(b - a), cos(b - a)), span = ([a, b], k) => a + (b - a) * k;
let life = null;

// ── QUIÉN ES CADA QUIEN ──
const rand = () => { life.seed = (Math.imul(life.seed, 1664525) + 1013904223) >>> 0; return life.seed / 4294967296; };
const of = (list) => list[Math.floor(rand() * list.length)];
/** De unos cuantos al azar, el que le queda más cerca al grupito: nadie cruza la feria entera por cada cosa. */
function handy(g, list, at = (o) => o) {
  let best = null, near = Infinity;
  for (let k = 0; k < L.choices; k++) { const o = of(list), p = at(o), d = hypot(p.x - g.people[0].x, p.y - g.people[0].y); if (d < near) { near = d; best = o; } }
  return best;
}
/** `n` personas nuevas, repartidas en grupitos: solas, en pareja o de tres. */
const afoot = new WeakMap(), onFoot = (A) => { if (!A.wheelchair?.enabled) return A; if (!afoot.has(A)) afoot.set(A, { ...A, wheelchair: { ...A.wheelchair, enabled: false } }); return afoot.get(A); };
// la misma persona, pero en silla: así van algunos por las rampas de la isla (`isleLife.js`)
const wheeled = new WeakMap(), onWheels = (pe, n) => { const A = pe._avatar; if (!wheeled.has(A)) wheeled.set(A, { ...A, wheelchair: { ...A.wheelchair, enabled: true, model: n % 2 ? "sport" : "classic", color: A.wheelchair?.color || "#2b2f36" } }); pe._avatar = wheeled.get(A); };
// quien hace fila en un juego va a pie (`walks`); en silla de ruedas se anda por la plaza y por la isla
function hire(n, at, walks = true) {
  const out = [];
  while (out.length < n) {
    const r = rand(), size = min(n - out.length, r < L.pairs ? 2 : r < L.pairs + L.trios ? 3 : 1), g = { people: [], at: "ride", t: 0, last: null };
    for (let i = 0; i < size; i++) {
      const id = life.people.length, pe = {
        kind: "paseante", feriaGuest: true, persistent: true, group: g, _avatar: (walks ? onFoot : (A) => A)(lookFor(of(L.wardrobes), `feria:${id % L.looks}`)), x: at.x, y: at.y, foot: 0, ang: rand() * TAU,
        v: span(L.speedMS, rand()), ph: rand() * TAU, hue: Math.floor(rand() * 360), k: rand(), side: i % 2 ? 1 : -1, back: i > 1,
      };
      g.people.push(pe); life.people.push(pe); pedestrians.push(pe); out.push(pe);
    }
    life.groups.push(g);
  }
  return out;
}

// ── EL LUGAR ──
function open(footing) {
  const F = W.FERIA[0], cell = L.cellM * ppm, x0 = F.x0, y0 = F.y0, cols = Math.ceil((F.x1 - x0) / cell), rows = Math.ceil((F.y1 - y0) / cell);
  // la casilla que toca un poste o un parlante no se pisa: los caminos le pasan por un lado
  life = { seed: 90210, people: [], groups: [], clock: 0, stalls: [], spots: [], grid: makeGrid({ x0, y0, cols, rows, cell }, (x, y) => footing(x, y) && !standsIn(F, W.ATTRACTIONS, x, y, 0.8 * cell)) };
  const G = life.grid; G.cost = new Float32Array(cols * rows); G.open = [];
  for (const A of W.ATTRACTIONS || []) {
    if (A.kind === "dj") {
      // los lugares del rave; quien no va a bailar los rodea
      life.stage = A;
      life.spots.push(...raveSpots({ x: A.x, y: A.y, ang: A.ang || 0 }, contactR(A), ppm, Math.round((A.audience || 0) * AU.crowdK), AU, (x, y) => cellAt(G, x, y) >= 0 && G.clear[cellAt(G, x, y)] > 0));
    } else if (L.stalls[A.kind]) {
      const spec = FERIA[A.kind], rot = (A.ang || 0) + FACING_OFFSET[spec.facing || "+x"], K = L.stalls[A.kind], n = [-sin(rot), cos(rot)];
      life.stalls.push({ A, does: K.does, look: rot + Math.PI / 2 + Math.PI, slots: K.atM.map((u) => ({ x: A.x + (n[0] * K.outM + cos(rot) * u) * ppm, y: A.y + (n[1] * K.outM + sin(rot) * u) * ppm, pe: null })) });
    }
  }
  const wide = L.raveClearM * ppm;
  for (let i = 0; i < G.clear.length; i++) {
    if (!G.clear[i]) continue;
    const [x, y] = centre(G, i), near = life.spots.some((s) => hypot(s.x - x, s.y - y) < wide);
    if (near) G.cost[i] = L.raveCost; else if (G.clear[i] >= L.clearCells) G.open.push(i);
  }
}
function close() {
  for (const pe of life.people) pe.dead = true;
  closeLines(); closeIsle(); life = null;
}

// ── QUÉ HACE AHORA ──  un plan: { does, at: [x, y] (adónde camina el grupo), spots: uno por persona, s: cuánto se queda }
const free = (slots) => slots.filter((s) => !s.pe);
const around = (x, y, n, r) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU + rand() * 0.6; return { x: x + cos(a) * r * ppm, y: y + sin(a) * r * ppm, ang: a + Math.PI }; });
const clearAt = (x, y) => { const c = cellAt(life.grid, x, y); return c >= 0 && life.grid.clear[c] > 0; };
const somewhere = (g) => centre(life.grid, handy(g, life.grid.open, (i) => { const [x, y] = centre(life.grid, i); return { x, y }; }));
const PLANS = {
  ride(g) {
    if (g.people.some((pe) => pe.food || pe._avatar.wheelchair?.enabled)) return null;
    const list = openTo(g.people.length).filter((f) => f.ride.A.id !== g.last);
    if (!list.length) return null;
    const f = handy(g, list, (f) => f.ride.A); f.coming += g.people.length;
    return rideFor(g, f);
  },
  stall(g, does) {
    const n = g.people.length, list = life.stalls.filter((s) => s.does === does && s.A.id !== g.last && free(s.slots).length >= n);
    if (!list.length || (does === "eat" && g.people.some((pe) => pe.food))) return null;
    const s = handy(g, list, (s) => s.A), slots = free(s.slots).slice(0, n), out = life.grid, c = nearestCell(out, slots[0].x, slots[0].y, 1, 10);
    if (c < 0) return null;
    return { id: s.A.id, stall: s, at: centre(out, c), slots, spots: slots.map((q) => ({ x: q.x, y: q.y, ang: s.look })) };
  },
  eat: (g) => PLANS.stall(g, "eat"),
  play: (g) => PLANS.stall(g, "play"),
  dance(g) {
    const n = g.people.length, me = state.parkWalk?.actor, first = free(life.spots).filter((s) => !me || hypot(s.x - me.x, s.y - me.y) > SPOT_M * ppm);   // encima tuyo nadie viene a bailar
    if (first.length < n) return null;
    // los del grupito, uno al lado del otro
    const a = of(first), slots = first.sort((p, q) => hypot(p.x - a.x, p.y - a.y) - hypot(q.x - a.x, q.y - a.y)).slice(0, n);
    if (n !== 2 || !stageBeat().rhythm || g.people.some((pe) => pe._avatar.wheelchair?.enabled) || !matched(g.people[0]._avatar, g.people[1]._avatar, PAIR)) return { at: [a.x, a.y], slots, spots: slots };
    // EN PAREJA, de frente los dos; lo que queda a un paso de ellos no se ofrece, que las vueltas piden campo
    const [p, q] = slots, x = (p.x + q.x) / 2, y = (p.y + q.y) / 2, ang = atan2(q.y - p.y, q.x - p.x), h = PAIR.apartM * ppm / 2, room = (PAIR.spinApartM / 2 + 0.8) * ppm;
    const couple = { x, y, ang, k: rand(), size: g.people.map((pe) => buildOf(pe._avatar)), skirts: g.people.map((pe) => inSkirt(pe._avatar)) };
    return { at: [x, y], couple, slots: [p, q, ...first.filter((s) => s !== p && s !== q && hypot(s.x - x, s.y - y) < room)],
      spots: [-1, 1].map((s) => ({ x: x + cos(ang) * h * s, y: y + sin(ang) * h * s, ang: ang + (s > 0 ? Math.PI : 0) })) };
  },
  watch(g) {
    const A = handy(g, W.ATTRACTIONS.filter((A) => FERIA[A.kind]?.view3d?.ride && A.id !== g.last)), G = life.grid;
    for (let k = 0; k < 24; k++) {
      const a = rand() * TAU; let r = contactR(A) * 0.6;
      while (r < 45 * ppm && attractionContact(A, { x: A.x + cos(a) * r, y: A.y + sin(a) * r }, 0, ppm)) r += ppm;
      r += span(L.watchM, rand()) * ppm;
      const x = A.x + cos(a) * r, y = A.y + sin(a) * r, c = cellAt(G, x, y);
      if (c < 0 || G.clear[c] < L.clearCells || G.cost[c]) continue;
      const look = a + Math.PI, spots = g.people.map((_, i) => { const u = (i - (g.people.length - 1) / 2) * L.gapM * ppm; return { x: x - sin(look) * u, y: y + cos(look) * u, ang: look }; });
      if (spots.every((s) => clearAt(s.x, s.y))) return { id: A.id, at: [x, y], spots };
    }
    return null;
  },
  chat(g) {
    const [x, y] = somewhere(g), n = g.people.length;
    return { at: [x, y], spots: n > 1 ? around(x, y, n, L.chatM) : [{ x, y, ang: rand() * TAU }] };
  },
  stroll: (g) => ({ at: somewhere(g) }),
};
const begin = (g, plan, does) => { plan.does = does; plan.s = L.stayS[does] ? span(L.stayS[does], rand()) : 0; plan.slots?.forEach((s, i) => { s.pe = g.people[i] || g.people[0]; }); Object.assign(g, { plan, does, last: plan.id ?? g.last, path: null, at: "path", t: 0 }); };
/** A UNA FILA CORTA SE LE LLAMA GENTE: el grupito más cercano que sólo anda paseando, viendo o conversando se va para allá. Así
 *  cada tanda sale llena. */
function callLines(dt) {
  if ((life.call = (life.call || 0) - dt) > 0) return; life.call = L.callS;
  const need = (f) => (f.queue.length + f.coming) / f.marks.length, f = openTo(1).sort((a, b) => need(a) - need(b))[0]; if (!f) return;
  const room = f.marks.length - f.queue.length - f.coming, idle = (g) => g.at === "idle" || (L.callFrom.includes(g.does) && ["path", "go", "settle", "do"].includes(g.at));
  let best = null;
  for (const g of life.groups) {
    if (g.people.length > room || g.last === f.ride.A.id || !idle(g) || g.people.some((pe) => !pe.loose || pe.food || pe._avatar.wheelchair?.enabled)) continue;
    const d = hypot(g.people[0].x - f.ride.A.x, g.people[0].y - f.ride.A.y); if (!best || d < best.d) best = { g, d };
  }
  if (!best) return;
  const { g } = best; if (g.plan) finish(g); f.coming += g.people.length; begin(g, rideFor(g, f), "ride");
}
const rideFor = (g, f) => ({ line: f, id: f.ride.A.id, at: tailOf(f), drop: () => { f.coming = max(0, f.coming - g.people.length); } });
function next(g) {
  // el baile llama más cuando la pista se está vaciando, y los juegos cuando su fila está corta
  const empty = life.spots.length ? free(life.spots).length / life.spots.length : 0, want = { ...L.weights, ride: L.weights.ride * (0.4 + shortK() * L.rideCall), dance: L.weights.dance * (0.2 + empty ** 1.5 * L.danceCall) };
  if (g.does) want[g.does] *= L.againK;
  for (let k = 0; k < 8; k++) {
    let r = rand() * Object.values(want).reduce((a, b) => a + b, 0), does = "stroll";
    for (const [key, w] of Object.entries(want)) if ((r -= w) < 0) { does = key; break; }
    const plan = PLANS[does](g);
    if (!plan) { want[does] = 0; continue; }
    begin(g, plan, does); return;
  }
  g.t = 2;
}
const leaveSpot = (g) => { for (const s of g.plan?.slots || []) s.pe = null; };
function finish(g) {
  leaveSpot(g);
  for (const pe of g.people) { pe.dance = pe.pose = pe.rave = pe.reach = null; pe.still = false; }
  g.plan = null; g.at = "idle"; g.t = 0;
}
/** Los de `some` se apartan de su grupito. */
function split(some) {
  const g = some[0].group; if (some.length === g.people.length) return g;
  const n = { ...g, people: some, plan: null, t: 0, isle: undefined }; g.people = g.people.filter((pe) => !some.includes(pe)); for (const pe of some) pe.group = n; life.groups.push(n); return n;
}
// quien terminó su vuelta sale a la plaza a esperar a los suyos (a los que todavía hacen fila, no)
function backFromRide(pe, ride, to) {
  // a la isla va cada quien por su lado; de la Tuca Loca, derecho a la feria por el islote
  if (to === "isla") { split([pe]).at = "isle"; arrive(pe, rand, ride.form === "flume" ? "feria" : null); return; }
  const late = pe.group.people.filter((o) => o.queued); if (late.length) split(late);
  const g = pe.group, i = g.people.indexOf(pe), n = gatesOf(ride.V).out.n;
  if (!g.people.some((o) => o !== pe && (o.meet || o.loose))) g.meetAt = null;
  const at = (g.meetAt ??= meetSpot(g, ride)); pe.loose = true; pe.meet = null; if (!at) return;
  const [x, y] = toWorld(ride, [at[0] - n[1] * (i - 1) * L.gapM, at[1] + n[0] * (i - 1) * L.gapM]);
  if (clearAt(x, y)) pe.meet = [x, y];
}
/** Dónde se espera cada grupito al salir de un juego: en abanico frente a la puerta, el puesto más lejos de los demás. Todos en el
 *  mismo punto eran un molote encima de la salida. */
function meetSpot(g, ride) {
  const { out: door } = gatesOf(ride.V), n = door.n, [near, far] = L.meetOutM; let best = null, top = -1;
  const busy = life.groups.filter((o) => o !== g).flatMap((o) => (o.meetAt && o.people.some((q) => q.meet) ? [o.meetAt] : [])), folk = life.groups.flatMap((o) => (o === g ? [] : o.people.filter((q) => q.loose)));
  for (let r = near; r <= far; r += 1.8) for (let w = -L.meetWideM; w <= L.meetWideM; w += 2) {
    if (Math.abs(w) < 1.4) continue;   // el paso de quien sale queda libre
    const out = beyond(door, RIDES.queue.offM + r), p = [out[0] - n[1] * w, out[1] + n[0] * w], [x, y] = toWorld(ride, p); if (!clearAt(x, y)) continue;
    let d = 6; for (const q of busy) d = min(d, hypot(q[0] - p[0], q[1] - p[1])); for (const q of folk) d = min(d, hypot(q.x - x, q.y - y) / ppm);
    if (d - r * 0.05 > top) { top = d - r * 0.05; best = p; }
  }
  return best;
}

// ── CADA PASO ──
// la orilla del tablado: por ahí no se corta camino, que abajo está la playa (sólo se mide fuera de lo despejado)
const edge = (pe, x, y) => !clearAt(x, y) && Math.abs(floorAt(x, y) - floorAt(pe.x, pe.y)) > 0.5;
const blocked = (pe) => (x, y) => edge(pe, x, y);
/** De camino por entre los que bailan: se les hace a un lado. */
function weave(pe, dt) {
  for (const s of life.spots) {
    const o = s.pe; if (!o || o === pe || !o.rave) continue;
    const dx = pe.x - o.x, dy = pe.y - o.y, d = hypot(dx, dy), gap = L.weaveM * ppm;
    if (d < gap && d > 1e-3) { const k = min(gap - d, dt * L.weaveMS * ppm) / d, x = pe.x + dx * k, y = pe.y + dy * k; if (!edge(pe, x, y)) { pe.x = x; pe.y = y; } }
  }
}
function follow(g, lead, dt) {
  for (const pe of g.people) {
    if (pe === lead) continue;
    // a su lado; si por ahí no se pisa, atrás
    const gap = L.gapM * ppm, back = pe.back ? 1 : 0.15, c = cos(lead.ang), s = sin(lead.ang);
    let x = lead.x - s * gap * pe.side - c * gap * back, y = lead.y + c * gap * pe.side - s * gap * back;
    if (!clearAt(x, y)) { x = lead.x - c * gap * (pe.back ? 2 : 1); y = lead.y - s * gap * (pe.back ? 2 : 1); }
    const far = hypot(x - pe.x, y - pe.y) / ppm;
    if (far > 0.06) stepTo(pe, [x, y], lead.ang, dt, blocked(pe), min(2.2, lead.v / pe.v * (0.55 + far)));
    else pe.ang += turn(pe.ang, lead.ang) * min(1, dt * 5);
    weave(pe, dt);
  }
}
function advanceGroup(g, dt) {
  g.t += dt;
  const [lead] = g.people;
  if (g.at === "isle") { if (g.people[0].queued || g.people[0].hidden) g.at = "ride"; return; }
  if (g.at === "ride") {
    // cada quien se baja a su turno; los que ya bajaron esperan a los demás
    let all = true;
    for (const pe of g.people) { if (!pe.loose) all = false; else if (pe.meet && stepTo(pe, pe.meet, null, dt, blocked(pe))) pe.meet = null; }
    if (all && g.people.every((pe) => !pe.meet)) { g.plan = null; g.at = "idle"; g.t = -rand() * 2; }
    return;
  }
  if (g.at === "idle") { if (g.t > 0) next(g); return; }
  if (g.at === "path") {
    // un camino por cuadro entre toda la feria
    if (life.routed) return;
    life.routed = true;
    const G = life.grid, a = nearestCell(G, lead.x, lead.y), b = nearestCell(G, ...g.plan.at), path = a >= 0 && b >= 0 ? route(G, a, b, L) : null;
    if (!path) { g.plan.drop?.(); finish(g); g.t = -1; return; }
    g.path = path; g.i = 1; g.at = "go"; g.t = 0; g.stuck = 0;
    return;
  }
  if (g.at === "go") {
    const goal = g.path[g.i], was = [lead.x, lead.y];
    if (!goal || stepTo(lead, goal, null, dt, blocked(lead))) { if (++g.i >= g.path.length) { g.at = "settle"; g.t = 0; } }
    weave(lead, dt); follow(g, lead, dt);
    // trabado (un tumulto, o no hay por dónde rodearte): otro camino
    g.stuck = hypot(lead.x - was[0], lead.y - was[1]) < lead.v * ppm * dt * 0.2 ? g.stuck + dt : 0;
    if (g.stuck > L.stuckS) g.at = "path";
    return;
  }
  const P = g.plan;
  if (g.at === "settle") {
    if (P.line) { for (const pe of g.people) { pe.loose = false; joinLine(P.line, pe); } g.at = "ride"; return; }
    if (!P.spots) { finish(g); return; }
    let all = true;
    g.people.forEach((pe, i) => { if (pe.still) return; const s = P.spots[i]; if (stepTo(pe, [s.x, s.y], s.ang, dt, blocked(pe), 0.85)) { pe.still = true; pe.since = 0; } else { weave(pe, dt); all = false; } });
    if (all || g.t > L.settleS) { g.at = "do"; g.t = 0; }
  }
  if (g.at === "do" && g.t > P.s) {
    if (P.does === "eat") for (const pe of g.people) { const F = L.hand[P.stall.A.food]; pe.food = { form: F.form, ink: of(F.inks), base: F.base }; pe.foodS = span(L.eatS, rand()); }
    finish(g);
  }
}
/** Lo que hace cada quien con el cuerpo donde está parado. `stage`: el compás de la tarima ({ beat, rhythm, rest (entre una canción y la otra) }). */
function act(pe, g, dt, { beat, rhythm, rest }) {
  if (pe.food) {
    pe.foodS -= dt; pe.chew = (pe.chew || pe.k * 4) + dt;
    const c = pe.chew % L.biteS; pe.bite = c < 1.5 ? sin(c / 1.5 * Math.PI) ** 2 : 0;
    if (pe.foodS < 0 && !pe.bite) pe.food = null;
  }
  if (!pe.still || !g.plan) return;
  const does = g.plan.does, s = g.plan.spots[g.people.indexOf(pe)];
  pe.since += dt;
  if (does === "dance") {
    pe.rave ??= { x: s.x, y: s.y, ang: s.ang, k: pe.k };
    pe.skirt = inSkirt(pe._avatar);
    // entra al baile de a poco, desde donde se paró
    const a0 = pe.ang, k = min(1, pe.since / 1.5), D = g.plan.couple, look = atan2(life.stage.y - pe.y, life.stage.x - pe.x);
    if (D && g.people.every((o) => o.still && o.since > 1)) {
      const n = beat / Math.PI + Math.floor(D.k * 8) * 8, f = Math.floor(n / PARTY.counts), B = followRhythm(D.beat ??= {}, rhythm in PARTY.rhythms ? rhythm : "cumbia", f), R = PARTY.rhythms;
      // se buscan desde donde cada quien está, también después de los aplausos, y las vueltas empiezan en la frase que sigue
      D.since ??= f; if (rest) D.rest = true; else if (D.rest) { D.rest = false; D.since = f; }
      const from = pe.rave.from ??= [pe.x, pe.y, pe.ang]; pe.rave.held = (pe.rave.held || 0) + dt;
      Object.assign(pe, comeTogether(from, coupleAt(D, n, PAIR, ppm, R[B.now], B.since === f ? R[B.was] : R[B.now])[g.people.indexOf(pe)], pe.rave.held, PAIR));
      // al terminar la canción se sueltan, aplauden de frente a la tarima y se vuelven a buscar
      const w = pe.rave.calm = max(0, min(1, (pe.rave.calm || 0) + (rest ? dt : -dt) / 0.7)), e = w * w * (3 - 2 * w), ang = pe.ang; if (!w) return;
      pe.x += (s.x - pe.x) * e; pe.y += (s.y - pe.y) * e; if (rest || w > 0.5) applaud(pe, look, life.clock, 0);
      pe.ang = ang + turn(ang, look) * e; return;
    }
    if (rest) { applaud(pe, look, life.clock, dt); return; }
    advanceRaver(pe, beat, rhythm ? PARTY : AU, ppm, rhythm);
    pe.x = s.x + (pe.x - s.x) * k; pe.y = s.y + (pe.y - s.y) * k; pe.ang = a0 + turn(a0, pe.ang) * min(1, dt * 6);
    return;
  }
  pe.ang += turn(pe.ang, s.ang) * min(1, dt * 5); pe.ph += dt * 2;
  const q = pe.since + pe.k * 5, H = L.hands;
  if (pe.food) pe.pose = null;
  else if (does === "watch") pe.pose = pe.k < L.photoChance && q % 9 < 4.5 ? { photo: true } : pe.k > 0.8 && q % 7 < 2 ? { arms: "wave" } : null;
  else if (does === "play") pe.pose = g.t > g.plan.s - 2.2 && pe.k > 0.4 ? { arms: "raised", jump: 0.35 } : { reach: H.aim };
  else if (does === "chat") {
    if (g.people.length === 1) { pe.pose = pe.k < 0.6 ? { arms: "phone" } : null; return; }
    // habla uno a la vez, moviendo las manos
    const talking = Math.floor(g.t / L.talkS) % g.people.length === g.people.indexOf(pe), w = sin(q * 4.2), [f, h, o] = H.talk;
    pe.pose = talking ? { reach: { R: [f + 0.08 * w, h + 0.16 * w, o], L: [f - 0.06 * w, h - 0.12 * w, -o] } } : null;
  }
}

// AL ABRIR, LA FERIA YA VA ANDANDO: unos bailando, otros en lo suyo y el resto de camino
function settleIn(cam) {
  const at = { x: cam.x, y: cam.y }, dancers = Math.round(life.spots.length * L.danceStart);
  const from = life.groups.length;
  hire(dancers + (tuning.quality().feriaWalkers ?? L.walkers), at, false);
  let left = dancers;
  for (const g of life.groups.slice(from)) {
    for (const pe of g.people) pe.loose = true;
    const does = left > 0 ? "dance" : of(["eat", "watch", "chat", "play", "stroll", "stroll"]), plan = PLANS[does](g) || PLANS.stroll(g);
    left -= g.people.length;
    plan.does = PLANS[does] && plan.spots ? does : "stroll"; plan.s = plan.spots ? span(L.stayS[plan.does], rand()) : 0;
    plan.slots?.forEach((s, i) => { s.pe = g.people[i] || g.people[0]; });
    const [x, y] = plan.at;
    g.people.forEach((pe, i) => { const s = plan.spots?.[i] || { x: x + i * L.gapM * ppm, y, ang: pe.ang }; Object.assign(pe, { x: s.x, y: s.y, ang: s.ang, still: !!plan.spots, since: 9 }); });
    if (plan.spots) Object.assign(g, { plan, does: plan.does, last: plan.id ?? null, at: "do", t: rand() * plan.s }); else Object.assign(g, { at: "idle", t: -rand() * 4 });
  }
}
/** Un paso de toda la gente de la feria. `footing(x, y)`: si ahí se puede estar de pie (`parkWalk.js → feriaFooting`). */
export function advanceFeriaLife(dt, footing, cam) {
  const F = W.FERIA?.[0]; if (!F) return;
  const far = RIDES.queue.nearM * ppm, near = cam.x > F.x0 - far && cam.x < F.x1 + far && cam.y > F.y0 - far && cam.y < F.y1 + far;
  if (life && (!near || !pedestrians.includes(life.people[0]))) close();
  if (!near) return;
  const fresh = !life;
  if (fresh) {
    if (![F.x0, F.cx, F.x1].every((x) => W.tileResident(x, F.y0) && W.tileResident(x, F.y1))) return;
    open(footing);
  }
  life.clock += dt; life.routed = false; if (!fresh) callLines(dt);
  advanceLines(dt, footing, { hire, leave: backFromRide, isle: (pe) => (pe.group.isle ??= rand() < RIDES.queue.isleK) && isleFull() < 1, isleOk: terminalOk, isleFull });
  if (fresh) { settleIn(F.entrance); const from = life.groups.length; seedIsle(hire, rand, F.entrance, onWheels); for (const g of life.groups.slice(from)) { for (const pe of [...g.people]) split([pe]).at = "isle"; g.at = "isle"; } }
  advanceIsle(dt, rand, (pe) => { pe.group.at = "ride"; pe.group.t = 0; pe.loose = true; pe.meet = null; });
  const { beats, rhythm, over, hush } = stageBeat(), stage = { beat: beats * Math.PI, rhythm, rest: over > 0 || !!hush };      // el mismo compás de la tarima
  for (const g of life.groups) { advanceGroup(g, dt); for (const pe of g.people) if (pe.loose) act(pe, g, dt, stage); }
}
/** ¿Se corre para dejar pasar? (`crowd.js`) Quien baila o está en lo suyo, no; quien va de camino, sí. */
export function fairRole(pe) {
  if (pe.hidden || pe.trek || pe.rider || pe.foot || pe.rave || pe.group?.plan?.does === "dance") return null;
  return pe.loose && !pe.still ? "move" : "fixed";
}
export const fairFree = (pe, x, y) => !!life && clearAt(x, y);
/** Para las pruebas. */
export const feriaLife = () => life;
