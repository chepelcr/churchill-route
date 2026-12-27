// World-entity spawning for the streamed 2-D world (WORLD2D). Because only the
// tiles around the camera are resident, ambient life (traffic, pedestrians,
// vendors, animals, gulls, boats) is maintained *camera-local*: entities are
// spawned near the camera on resident surfaces, advance by heading each frame,
// and are recycled when they hit a wall or drift out of range. This replaces the
// old global arclength model (place-once across the whole corridor via ROADS +
// roadPointAt), which cannot work when most of the map isn't loaded.
import { onIsle } from "./feriaRides.js";
import { lookFor } from "../avatar/index.js";
import { WORLD2D as W } from "../world2d/index.js";
import { state, traffic, pedestrians, gulls, boats, parked, vendors, animals, trains, schools, beachGames, gullFlocks } from "./state.js";
import { VEHICLES, VEHICLE_SIZE_K } from "./vehicles.js";
import { SURFACE } from "./surfaces.js";
import { ROAD_ROLE } from "../domain/vocabulary.generated.js";
import { onFaroIsle } from "./faroPlay.js";
import { npcCrowdSize, npcMayStand, npcSpeed, npcSurfaceClasses, npcType } from "./npcs.js";
import { roamOf, watchMatch } from "./matches.js";
import { newFlock, newLoner, scaleGulls } from "./gulls.js";
import { clearToCross, makeSidewalks } from "./sidewalks.js";
import { makeSignals } from "./signals.js";
import { hitsCoastRail } from "./coastRails.js";
import { inStrollPlace, maintainStrollers } from "./strollers.js";
import { inParkVisit, parkFooting } from "./parkWalk.js";
import { tunnelAt, tunnelHalfWidth } from "./municipalTunnel.js";
import SIM from "../content/simulation.json" with { type: "json" };
import ACTORS_REG from "../assets/actors.json" with { type: "json" };

const TRAFFIC_KINDS = ACTORS_REG.actors.traffic.kinds;
const BUS_COLOR = TRAFFIC_KINDS.bus.paint;

// The sidewalk's depth is a WORLD knob (ACERA_CELLS): the accessor resolves it
// from the manifest and owns the single legacy default, so the sim and the
// renderers can no longer fall back to different kerbs.
const ACERA_PX = W.ACERA_PX;
// how far from the camera we keep life alive / spawn it (world px)
// HOW MUCH LIFE THERE IS, AND HOW FAR OUT IT LIVES — `src/content/simulation.json`.
// The algorithms stay here: the surface sampler, the rails, the advancers. These
// are the numbers that decide how the town feels, and they are exactly what a
// designer expects to change without opening this file.
const KEEP_R = SIM.streaming.keepRadius;
const SPAWN_R = SIM.streaming.spawnRadius;
const SPAWN_MIN = SIM.streaming.spawnMin;
// target populations near the camera (tuned to the corridor build's feel:
// sidewalks full of people, streets with light town traffic)
// The walker count comes from the REGISTRY (npcTypes.json), because "how many
// people are on the sidewalk" is a thing the editor is meant to be able to
// change; the rest are still tuned here.
// The walker count comes from the NPC REGISTRY, not from here: "how many
// people are on the sidewalk" belongs with the type the editor already
// authors. Everything else is the population table.
const TARGET = { ...SIM.population, pedestrians: npcType("walker").density?.target || 64 };
delete TARGET.buses;
// how many of that traffic are buses on the ruta urbana (see buses.js)
const BUSES_WANTED = SIM.population.buses;
const CAR_PALETTE = ["#9bc4d4", "#f4d77a", "#e85d75", "#6fbf99", "#caa089", "#fff", "#3a3a48", "#f08a5d"];

// the camera the maintenance centres on (set each frame by physics)
const _cam = { x: 0, y: 0 };
export function setSpawnCamera(x, y) { _cam.x = x; _cam.y = y; }

// --- surface sampling among resident tiles -------------------------------
// A random world point near (cx,cy) whose surface class is in `classes`.
function sampleNear(cx, cy, classes, rMin, rMax) {
  for (let i = 0; i < 48; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = rMin + Math.sqrt(Math.random()) * (rMax - rMin);
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (classes.includes(W.surfaceAt(x, y))) return { x, y };
  }
  return null;
}
const far = (e) => Math.hypot(e.x - _cam.x, e.y - _cam.y) > KEEP_R;

// --- traffic: lane-following along the road POLYLINES ---------------------
// Cars ride the per-tile road centerlines (arclength advance + a lane offset
// to their driving side) instead of wandering the surface grid, so they stay
// aligned with the street and never cut across junctions diagonally.
// Where ambient traffic may run at main-road speed. From the generated
// vocabulary, and deliberately NOT the builder's "never yields" set: that one
// includes the Paseo, which is a road you stop for and also a promenade nobody
// crosses town on. Two names for two questions (enums/features.py says why).
const MAIN_ROAD = new Set(ROAD_ROLE.TRAFFIC_MAIN);

// Interpolated point + tangent angle at arclength s along a prepped road.
function roadPointAt(r, s) {
  const pts = r.pts, cum = r.cum;
  let i = 1;
  while (i < cum.length - 1 && cum[i] < s) i++;
  const s0 = cum[i - 1], seg = cum[i] - s0 || 1;
  const t = Math.max(0, Math.min(1, (s - s0) / seg));
  const x0 = pts[(i - 1) * 2], y0 = pts[(i - 1) * 2 + 1];
  const x1 = pts[i * 2], y1 = pts[i * 2 + 1];
  return { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, ang: Math.atan2(y1 - y0, x1 - x0) };
}
// UNA CALZADA DE UNA AVENIDA DIVIDIDA NO ES UNA CALLE DE DOBLE SENTIDO. El Paseo León Cortés viene de
// OSM como DOS polilíneas, una por sentido, a ~22 px una de otra con la mediana arbolada en medio — y
// cada una se estampa con el ancho entero de la avenida (81 px). El tráfico las trataba como calles
// sueltas: sentido al azar y `w/4` a la derecha, así que la mitad de los carros quedaba corrida justo
// ENCIMA de la mediana, pasando por los árboles. La calzada se reconoce porque tiene una mediana del
// mundo (`tile.medians`) a UN lado de su eje y no encima: en el Paseo de los Turistas, que es una sola
// polilínea de doble sentido con la mediana al centro, el promedio da ~0 px y no cambia nada; en las
// dos calzadas de León Cortés, de 5 a 11 px. Devuelve de qué lado de la marcha HACIA ADELANTE de la
// polilínea queda la mediana (+1 la derecha, -1 la izquierda) o 0 si no es una calzada.
const MEDIAN_SIDE_MIN_PX = 3;   // por debajo, la mediana va sobre el eje: calle de doble sentido
function medianSide(r) {
  if (r._medianSide !== undefined) return r._medianSide;
  const p = r.pts, n = p.length / 2, reach = r.w / 2;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < p.length; i += 2) {
    x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]);
  }
  const medians = [];
  for (const t of W.visibleTiles(x0 - reach, y0 - reach, x1 + reach, y1 + reach))
    for (const m of t.medians || []) if (!medians.includes(m)) medians.push(m);
  let sum = 0, hits = 0;
  if (medians.length) for (let k = 0; k + 1 < n; k++) {
    const ax = p[k * 2], ay = p[k * 2 + 1], bx = p[k * 2 + 2], by = p[k * 2 + 3];
    const mx = (ax + bx) / 2, my = (ay + by) / 2, L = Math.hypot(bx - ax, by - ay) || 1;
    const nx = -(by - ay) / L, ny = (bx - ax) / L;   // la derecha de la marcha (y crece hacia abajo)
    let best = Infinity, off = 0;
    for (const m of medians) {
      const q = m.pts;
      for (let i = 0; i + 3 < q.length; i += 2) {
        const dx = q[i + 2] - q[i], dy = q[i + 3] - q[i + 1], l2 = dx * dx + dy * dy || 1;
        const u = Math.max(0, Math.min(1, ((mx - q[i]) * dx + (my - q[i + 1]) * dy) / l2));
        const cx = q[i] + dx * u - mx, cy = q[i + 1] + dy * u - my, d = Math.hypot(cx, cy);
        if (d < best) { best = d; off = cx * nx + cy * ny; }
      }
    }
    if (best < reach) { sum += off; hits++; }
  }
  const avg = hits ? sum / hits : 0;
  return (r._medianSide = Math.abs(avg) > MEDIAN_SIDE_MIN_PX ? Math.sign(avg) : 0);
}
// el sentido que una calzada permite: el que deja la mediana a la IZQUIERDA (se maneja por la derecha)
const carriagewayDir = (r) => -medianSide(r);

// Place the car at its (road, s, dir, lane): right-hand side of travel — and
// on a carriageway, always AWAY from the median, whatever way the car points.
function placeCarOnRoad(c) {
  const pt = roadPointAt(c.road, c.s);
  const a = c.dir > 0 ? pt.ang : pt.ang + Math.PI;
  const side = medianSide(c.road);
  const n = side ? pt.ang + Math.PI / 2 : a + Math.PI / 2, lane = side ? -side * c.lane : c.lane;
  c.x = pt.x + Math.cos(n) * lane;
  c.y = pt.y + Math.sin(n) * lane;
  c.ang = a;
}
// Roads end at OSM way ends — i.e. intersections, which are constantly
// on-screen (the view is only ~400 world px wide). Cars must never die there:
// they hand off to a connecting way, or U-turn at a true dead end, and are
// only ever recycled by the far() cull.
const EPS_JOIN = 3; // ways share exact integer endpoints; min road spacing is 20px
function roadEndpoint(r, atStart) {
  const p = r.pts;
  return atStart ? { x: p[0], y: p[1] } : { x: p[p.length - 2], y: p[p.length - 1] };
}
// A road spanning tiles is duplicated whole into each tile: same geometry,
// distinct objects. Same length + same endpoints = the same way.
function sameRoadGeometry(a, b) {
  if (Math.abs(a.len - b.len) > EPS_JOIN) return false;
  const a0 = roadEndpoint(a, true), a1 = roadEndpoint(a, false);
  const b0 = roadEndpoint(b, true), b1 = roadEndpoint(b, false);
  return Math.hypot(a0.x - b0.x, a0.y - b0.y) <= EPS_JOIN &&
         Math.hypot(a1.x - b1.x, a1.y - b1.y) <= EPS_JOIN;
}
// Connecting ways at the endpoint the car is exiting through. No minimum
// length here: short *_link stubs are exactly what joins roads up.
function findNextRoad(c) {
  const E = roadEndpoint(c.road, c.dir < 0);
  const tiles = W.visibleTiles(E.x - 8, E.y - 8, E.x + 8, E.y + 8);
  const cands = [];
  const seen = (r2) => cands.some((k) => sameRoadGeometry(k.road, r2));
  for (const t of tiles)
    for (const r2 of t.roads) {
      if (r2 === c.road || r2.cls === "pedestrian") continue;
      if (sameRoadGeometry(r2, c.road) || seen(r2)) continue;
      const b0 = roadEndpoint(r2, true), b1 = roadEndpoint(r2, false);
      if (Math.hypot(b0.x - E.x, b0.y - E.y) <= EPS_JOIN) cands.push({ road: r2, dir: 1 });
      else if (Math.hypot(b1.x - E.x, b1.y - E.y) <= EPS_JOIN) cands.push({ road: r2, dir: -1 });
    }
  if (!cands.length) return null;
  // una calzada se toma sólo en su sentido; si no queda otra salida, cualquiera (mejor eso que morir)
  const legal = cands.filter((k) => !medianSide(k.road) || k.dir === carriagewayDir(k.road));
  if (legal.length) cands.splice(0, cands.length, ...legal);
  // UN CARRO CUALQUIERA DOBLA AL AZAR; UNO CON RUMBO, HACIA SU DESTINO. `aim`
  // es el punto al que este vehículo va — hoy lo pone el bus con su próxima
  // parada. No es una búsqueda de camino: el cliente no tiene el grafo de
  // calles, sólo los tramos del tile que está mirando. Es una elección VORAZ en
  // cada cruce, que es suficiente para que un bus se lea yendo de una parada a
  // la otra en vez de vagando, y que degrada sola cuando el destino queda
  // detrás de una manzana.
  const aim = c.aim;
  if (!aim) return cands[(Math.random() * cands.length) | 0];
  let best = null, bestD = Infinity;
  for (const cand of cands) {
    const far = roadEndpoint(cand.road, cand.dir < 0);
    const d = Math.hypot(far.x - aim.x, far.y - aim.y);
    if (d < bestD) { bestD = d; best = cand; }
  }
  return best;
}
export function advanceCarOnRoad(c, dt) {
  if (!c.road) { c.dead = true; return; }
  // `go`: cuánto de su velocidad lleva, si frenó por alguien que tiene adelante (`physics.js → yieldFor`)
  c.s += c.v * (c.go ?? 1) * dt * c.dir;
  if (c.s <= 0 || c.s >= c.road.len) {
    const over = c.s <= 0 ? -c.s : c.s - c.road.len;
    const next = findNextRoad(c);
    if (next) {
      c.road = next.road; c.dir = next.dir;
      c.s = next.dir > 0 ? Math.min(next.road.len, over)
                         : Math.max(0, next.road.len - over);
      c.lane = next.road.w >= 30 ? next.road.w / 4 : 0;
      if (!MAIN_ROAD.has(next.road.cls) && c.v > 76) c.v = 48 + Math.random() * 28;
    } else {
      c.dir *= -1; // true dead end: ping-pong like the train
      c.s = Math.max(0, Math.min(c.road.len, c.s));
    }
  }
  placeCarOnRoad(c);
}

// Semantic editor routes are deliberately simpler than the OSM road graph:
// an authored vehicle walks the exact polyline and optionally loops it.
export function advanceEditorRoute(c, dt) {
  const points = c.editorRoute;
  if (!Array.isArray(points) || points.length < 2) return;
  let target = points[c.routeIndex || 1];
  const dx = target[0] - c.x, dy = target[1] - c.y;
  const d = Math.hypot(dx, dy);
  const step = c.v * dt;
  if (d <= Math.max(1, step)) {
    c.x = target[0]; c.y = target[1];
    c.routeIndex = (c.routeIndex || 1) + 1;
    if (c.routeIndex >= points.length) c.routeIndex = c.routeLoop === false ? points.length - 1 : 0;
    target = points[c.routeIndex];
  }
  const ndx = target[0] - c.x, ndy = target[1] - c.y;
  const nd = Math.hypot(ndx, ndy) || 1;
  c.ang = Math.atan2(ndy, ndx);
  c.x += ndx / nd * Math.min(step, nd);
  c.y += ndy / nd * Math.min(step, nd);
}

const MOTO_SHARE = SIM.population.motoShare ?? 0;
function spawnOneCar() {
  // candidate roads on resident tiles near the camera (skip footpaths/stubs)
  const tiles = W.visibleTiles(_cam.x - SPAWN_R, _cam.y - SPAWN_R, _cam.x + SPAWN_R, _cam.y + SPAWN_R);
  const cand = [];
  for (const t of tiles)
    for (const r of t.roads) {
      if (r.cls === "pedestrian" || r.len < 140) continue;
      cand.push(r);
    }
  if (!cand.length) return null;
  const r = cand[(Math.random() * cand.length) | 0];
  const main = MAIN_ROAD.has(r.cls);
  const car = {
    road: r, s: 20 + Math.random() * (r.len - 40),
    dir: carriagewayDir(r) || (Math.random() < 0.5 ? 1 : -1),
    lane: r.w >= 30 ? r.w / 4 : 0, // wide street: keep to your side; narrow: center
    v: main ? 70 + Math.random() * 40 : 48 + Math.random() * 28,
    color: CAR_PALETTE[(Math.random() * CAR_PALETTE.length) | 0],
    kind: "car",
    x: 0, y: 0, ang: 0,
  };
  if (main) {
    // The ruta urbana is a FLOOR, not a dice roll: at 9% of main-road spawns a
    // bus was rare enough that the paradas it now serves (buses.js) would go
    // unvisited for minutes at a time. Keep two on the streets near the camera,
    // and roll for the rest of the heavy traffic as before.
    let nbus = 0;
    for (const t of traffic) if (t.kind === "bus") nbus++;
    const roll = Math.random();
    if (nbus < BUSES_WANTED) { car.kind = "bus"; car.color = BUS_COLOR; car.v *= 0.85; }
    else if (roll < 0.15) car.kind = "truck";
  }
  // LAS MOTOS: una de cada cinco que no es bus ni camión, con quien la maneja a la vista
  if (car.kind === "car" && Math.random() < MOTO_SHARE) { car.kind = "moto"; car.v *= 1.08; }
  // EL TAMAÑO DE JUEGO DE SU TIPO (`actors.json → traffic.kinds.<tipo>.gameM`, en metros) por la perilla de todos
  // los vehículos (`vehicles.json → sizeK`)
  {
    const K = TRAFFIC_KINDS[car.kind] || TRAFFIC_KINDS.car, size = (!main && K.narrowGameM) || K.gameM;
    car.w = size[0] * W.PX_PER_M * VEHICLE_SIZE_K;
    car.h = size[1] * W.PX_PER_M * VEHICLE_SIZE_K;
  }
  car.seed = (Math.random() * 1e9) | 0; // quién maneja (`entities.js → drawCar`): la misma persona toda la vuelta
  placeCarOnRoad(car);
  // NO NACE ENCIMA DE OTRO (`simulation.json → trafficQueue.spawnClearM`)
  const clear = SIM.trafficQueue.spawnClearM * W.PX_PER_M;
  for (const t of traffic) if (Math.hypot(t.x - car.x, t.y - car.y) < clear) return null;
  // Off-range OR on-screen (view half-diagonal ≈ 230): never materialize in view.
  const d = Math.hypot(car.x - _cam.x, car.y - _cam.y);
  if (d > SPAWN_R || d < SPAWN_MIN) return null;
  return car;
}
// Pedestrians walk the aceras ALONG the streets (the corridor build's model):
// pick a road near the camera, offset to the mid-acera beside it, and walk
// parallel to it. Random-point sampling can't find the thin acera fringe.
// Pedestrians are RAIL-BOUND to a road (main-branch model): they walk its
// arclength at a fixed mid-acera offset and occasionally cross to the other
// sidewalk. Position is always road + perpendicular offset, so they never
// wander into a cuadra interior (the free-surface wander did).
function spawnOnePed(available) {
  const tiles = W.visibleTiles(_cam.x - SPAWN_R, _cam.y - SPAWN_R, _cam.x + SPAWN_R, _cam.y + SPAWN_R);
  const cand = [];
  for (const t of tiles)
    for (const r of t.roads) {
      if (r.cls === "bridge" || r.len < 80) continue;
      cand.push(r);
    }
  if (!cand.length) return null;
  const r = cand[(Math.random() * cand.length) | 0];
  const s = 20 + Math.random() * (r.len - 40);
  const pt = roadPointAt(r, s);
  // MID-acera, whatever the acera is: the depth is a world knob (ACERA_CELLS)
  // and a hardcoded 10 px put walkers on the outer edge once it narrowed.
  const baseOff = r.w / 2 + Math.max(4, ACERA_PX * 0.5);
  for (const side of Math.random() < 0.5 ? [1, -1] : [-1, 1]) {
    const x = pt.x - Math.sin(pt.ang) * baseOff * side;
    const y = pt.y + Math.cos(pt.ang) * baseOff * side;
    if (W.surfaceAt(x, y) !== SURFACE.ACERA) continue; // that side has no sidewalk here
    if (acerasRun(r, s, side * baseOff, 90) < 80) continue;
    if (Math.hypot(x - _cam.x, y - _cam.y) > SPAWN_R) return null;
    const pe = {
      road: r, s, side, baseOff, off: side * baseOff,
      v: (Math.random() < 0.5 ? 1 : -1) * npcSpeed("walker"),
      crossing: false, stuck: 0, pause: 0, nextPause: between(STROLL.pauseEveryS),
      x, y, hue: (Math.random() * 360) | 0, ph: Math.random() * Math.PI * 2,
    };
    // EN PAREJA, lado a lado: la segunda persona va hacia el lado de la acera que tenga suelo
    if (available >= 2 && Math.random() < (STROLL.pairs || 0)) {
      const gap = (STROLL.pairGapM || 0.9) * W.PX_PER_M;
      const k = [1, -1].find((d) => onAcera(r, s, pe.off + d * side * gap));
      if (k) {
        const mate = { ...pe, lead: pe, flank: k * side, pairOff: k * side * gap, pairSide: side, hue: (pe.hue + 90 + Math.random() * 180) % 360, ph: pe.ph + 1.7 };
        mate.off = pe.off + mate.pairOff;
        mate.x = pt.x - Math.sin(pt.ang) * mate.off;
        mate.y = pt.y + Math.cos(pt.ang) * mate.off;
        pe.mate = mate;
        return [pe, mate];
      }
    }
    return pe;
  }
  return null;
}
const WALKER_GROUND = npcSurfaceClasses("walker");
//: la acera a paso de paseo (`npcTypes.json → walker.stroll`)
const STROLL = npcType("walker").stroll || {};
const between = ([lo, hi] = [0, 0]) => lo + Math.random() * Math.max(0, hi - lo);
//: la cadencia sale de lo que se camina: un ciclo de dos pasos cada ~1,4 m (antes 6 rad/s fijos, que a paso de
//: paseo eran piernas pedaleando en el sitio)
const stepPhase = (pe, dt) => Math.abs(pe.v || 0) * dt / W.PX_PER_M * (2 * Math.PI / 1.4);
function onAcera(r, s, off) {
  const pt = roadPointAt(r, s);
  const x = pt.x - Math.sin(pt.ang) * off, y = pt.y + Math.cos(pt.ang) * off;
  return walkable(x, y);
}
// LA GENTE VA A ALGÚN LADO (`sidewalks.js`): camina por su acera, en la esquina dobla o cruza hacia donde va, respeta el semáforo y no se
// lanza a media cuadra. `state.p` cuenta como un carro más mientras se maneja
const OFF_OF = (r) => r.w / 2 + Math.max(4, ACERA_PX * 0.5);
// cuánta acera seguida tiene ese punto (px, hasta `most`): donde es un pedacito no se pone a nadie, que se devolvería a cada paso
function acerasRun(r, s, off, most) {
  let run = 0; for (const d of [-1, 1]) for (let q = 8; q <= most && s + q * d > 4 && s + q * d < r.len - 4 && onAcera(r, s + q * d, off); q += 8) run += 8;
  return run;
}
const walkable = (x, y) => WALKER_GROUND.includes(W.surfaceAt(x, y)) && !onFaroIsle(x, y, 0.3) && !hitsCoastRail(x, y, 0.58);
const SIDEWALKS = makeSidewalks({ offOf: OFF_OF, walk: walkable, roads: (x0, y0, x1, y1) => { const out = new Set(); for (const t of W.visibleTiles(x0, y0, x1, y1)) for (const r of t.roads) out.add(r); return out; } });
let _signals = null;
/** Los semáforos del mundo (`signals.js`), armados la primera vez que hay calles alrededor. */
export function streetSignals() {
  if (!_signals || _signals.of !== W.SIGNS) {
    const list = (W.SIGNS || []).filter((q) => /^semaforo/.test(q.kind || ""));
    _signals = { of: W.SIGNS, tiles: -1, list, api: makeSignals(SIM.signals, [], () => null) };
  }
  // la esquina de cada uno sale de las calles de su tile, que llegan de a pocos
  const ready = _signals.list.filter((q) => W.tileResident(q.x, q.y));
  if (ready.length > _signals.tiles) {
    _signals.tiles = ready.length;
    const t = _signals.t || 0, R = 40 * W.PX_PER_M;
    _signals.api = makeSignals(SIM.signals, ready, (x, y) => {
      let best = null, d = R;
      for (const tile of W.visibleTiles(x - R, y - R, x + R, y + R)) for (const r of tile.roads) for (const q of SIDEWALKS.stops(r)) {
        const e = Math.hypot(q.x - x, q.y - y); if (e >= d) continue;
        const c = SIDEWALKS.cornerAt(q.x, q.y); if (c.arms.length > 2) { best = c; d = e; }
      }
      return best;
    });
    _signals.api.advance(t);
  }
  return _signals.api;
}
export function advanceSignals(dt) { streetSignals().advance(dt); _signals.t = (_signals.t || 0) + dt; }

const newAim = (pe) => { const a = Math.random() * TAU, d = between(STROLL.tripM || [90, 260]) * W.PX_PER_M; return [pe.x + Math.cos(a) * d, pe.y + Math.sin(a) * d]; };
const turnTo = (pe, ang, dt) => { const d = Math.atan2(Math.sin(ang - (pe.ang ?? ang)), Math.cos(ang - (pe.ang ?? ang))), k = Math.min(1, dt * 7); pe.ang = (pe.ang ?? ang) + d * k; };
// por la derecha de su acera: los que van y los que vienen no se topan de frente
const laneOf = (pe) => pe.side * pe.baseOff + Math.sign(pe.v || 1) * ACERA_PX * (STROLL.keepRightK || 0);
/** Quien acompaña va a la par del que lleva el paso, del lado que tenga acera; si no cabe, un paso atrás. */
function followLead(pe, L, dt) {
  const gap = (STROLL.pairGapM || 0.9) * W.PX_PER_M, c = Math.cos(L.ang || 0), n = Math.sin(L.ang || 0); pe.flank ??= Math.sign(pe.pairOff) || 1;
  const at = (k) => [L.x - n * gap * k, L.y + c * gap * k]; let to = null;
  for (const k of [pe.flank, -pe.flank]) { const q = at(k); if (L.crossing || walkable(...q)) { to = q; pe.flank = k; break; } }
  to ||= [L.x - c * gap, L.y - n * gap];
  const dx = to[0] - pe.x, dy = to[1] - pe.y, d = Math.hypot(dx, dy), step = Math.min(d, Math.abs(L.v || 4) * 1.6 * dt);
  if (d > 0.01) { pe.x += dx / d * step; pe.y += dy / d * step; }
  pe.crossing = L.crossing; pe.side = L.side; pe.v = L.v; pe.pause = L.pause; pe.curb = null;
  pe.ph += step > 0.02 * dt * 60 * 0.2 ? stepPhase(L, dt) : 0; turnTo(pe, L.ang || 0, dt);
}
/** En la orilla, esperando: `true` cuando ya puede cruzar. Los carros que lo ven le paran (`physics.js → peopleOnTheRoad` lee `curb`). */
function mayCross(pe, turn, dt) {
  const A = turn.pts[turn.cross - 1] || [pe.x, pe.y], B = turn.pts[turn.cross], S = STROLL.cross, ppm = W.PX_PER_M, need = Math.hypot(B[0] - A[0], B[1] - A[1]) / (Math.abs(pe.v) * S.hurryK);
  turn.wait = (turn.wait || 0) + dt;
  const green = streetSignals().walkS(turn.c, turn.armAng), lit = Number.isFinite(green);
  pe.curb = lit && green < need ? null : [A, B];
  if (lit && green < need * 0.9) return false;
  const p = state.p, cars = state.parkWalk || !state.veh ? traffic : [...traffic, { x: p.x, y: p.y, ang: Math.atan2(p.vy, p.vx), v: Math.hypot(p.vx, p.vy), w: state.veh.w, h: state.veh.h }];
  if (turn.wait < S.lookS) return false;
  return clearToCross(A, B, cars, { leadS: S.leadS, bodyPx: S.bodyM * ppm, mind: turn.wait < S.patienceS });
}
/** Se devuelve desde donde de verdad hay acera: a unos pasos atrás, y se queda un momento como quien se acordó de algo. */
function goBack(pe, r, dir) {
  let back = 0; while (back < 90 && !onAcera(r, pe.s - dir * back, pe.side * pe.baseOff)) back += 3;
  if (back >= 90 || ++pe.stuck > 3) { pe.dead = true; return; }
  pe.s = Math.max(4, Math.min(r.len - 4, pe.s - dir * (back + 3))); pe.v = -pe.v; pe.next = null; pe.aim = newAim(pe); pe.pause = between([0.6, 1.8]);
}
export function advancePed(pe, dt) {
  const r = pe.road;
  if (!r) { pe.dead = true; return; }
  if (pe.lead) {
    if (pe.lead.dead) { pe.dead = true; return; }
    return followLead(pe, pe.lead, dt);
  }
  // UNA PAUSA de paseo: se quedan quietos un rato y siguen
  if (pe.pause > 0) { pe.pause -= dt; return; }
  pe.nextPause = (pe.nextPause ?? between(STROLL.pauseEveryS)) - dt;
  if (!pe.turn && pe.nextPause <= 0 && STROLL.pauseS) {
    pe.pause = between(STROLL.pauseS); pe.nextPause = between(STROLL.pauseEveryS); return;
  }
  const speed = Math.abs(pe.v || 4);
  // EN LA ESQUINA: de cuadro en cuadro, esperando antes del que pisa la calle
  if (pe.turn) {
    const T = pe.turn, [tx, ty] = T.pts[T.k], dx = tx - pe.x, dy = ty - pe.y, d = Math.hypot(dx, dy);
    if (T.k === T.cross && !pe.crossing) {
      turnTo(pe, Math.atan2(dy, dx), dt);
      if (!mayCross(pe, T, dt)) return;
      pe.crossing = true; pe.curb = null;
    }
    const step = speed * (pe.crossing ? STROLL.cross.hurryK : 1) * dt; pe.ph += stepPhase(pe, dt) * (pe.crossing ? STROLL.cross.hurryK : 1);
    if (d > step) { pe.x += dx / d * step; pe.y += dy / d * step; turnTo(pe, Math.atan2(dy, dx), dt); return; }
    pe.x = tx; pe.y = ty; if (T.k === T.cross) pe.crossing = false;
    if (++T.k < T.pts.length) return;
    const w = T.way; pe.turn = null; pe.road = w.road; pe.s = w.s; pe.side = w.side; pe.baseOff = OFF_OF(w.road); pe.v = w.dir * speed; pe.off = laneOf(pe); pe.next = null; pe.stuck = 0;
    return;
  }
  const dir = Math.sign(pe.v || 1); pe.ph += stepPhase(pe, dt); pe.crossing = false;
  if (!pe.next) {
    pe.aim ||= newAim(pe); pe.next = SIDEWALKS.ahead(r, pe.s, dir) || { none: true };
    const N = pe.next; if (!N.none) N.end = N.s - dir * SIDEWALKS.reach(N.c, N.i, SIDEWALKS.gapOf(N.c, N.i, pe.side));
  }
  pe.off = laneOf(pe);
  const N = pe.next, end = N.none ? (dir > 0 ? r.len - 4 : 4) : N.end;
  pe.s += pe.v * dt;
  if ((end - pe.s) * dir <= 0) {
    if (Math.hypot(pe.aim[0] - pe.x, pe.aim[1] - pe.y) < 40 * W.PX_PER_M) pe.aim = newAim(pe);
    const way = N.none ? null : SIDEWALKS.choose(N.c, N.i, pe.side, pe.aim);
    if (way) {
      const g = N.c.gaps, q = roadPointAt(way.road, way.s), o = way.side * OFF_OF(way.road) + way.dir * ACERA_PX * (STROLL.keepRightK || 0), out = [q.x - Math.sin(q.ang) * o, q.y + Math.cos(q.ang) * o];
      const pts = way.cross == null ? [out] : [[g[way.from].x, g[way.from].y], [g[way.to].x, g[way.to].y], out];
      pe.turn = { way, c: N.c, k: 0, pts, cross: way.cross == null ? -1 : 1, armAng: way.cross == null ? 0 : N.c.arms[way.cross].ang };
    } else goBack(pe, r, dir);
    return;
  }
  // LA ACERA SE ACABA Y EL CAMINANTE SE DEVUELVE. Sólo se comprobaba al nacer: después caminaba
  // el largo ENTERO de su calle a la misma distancia, y donde un costado deja de tener acera —una
  // plaza, un lote, el final de una cuadra— seguía de largo por dentro de la manzana.
  // su derecha, si ahí hay acera; si se angosta, por el medio
  if (!onAcera(r, pe.s, pe.off)) pe.off = pe.side * pe.baseOff;
  if (!onAcera(r, pe.s, pe.off)) {
    goBack(pe, r, dir);
  } else if (Math.abs(pe.s - (pe.okS ?? -1e9)) > 30) { pe.okS = pe.s; pe.stuck = 0; }
  const pt = roadPointAt(r, pe.s);
  // sin salto al empezar un tramo: se arrima a su línea
  const x = pt.x - Math.sin(pt.ang) * pe.off, y = pt.y + Math.cos(pt.ang) * pe.off, ex = x - pe.x, ey = y - pe.y, e = Math.hypot(ex, ey), most = speed * 1.5 * dt;
  if (e > most && e < 30) { pe.x += ex / e * most; pe.y += ey / e * most; } else { pe.x = x; pe.y = y; }
  turnTo(pe, dir >= 0 ? pt.ang : pt.ang + Math.PI, dt);
}
function spawnOneVendor() {
  const pt = sampleNear(_cam.x, _cam.y, [6, 2], 150, SPAWN_R); // acera or beach apron
  if (!pt) return null;
  return { x: pt.x, y: pt.y, hue: 10 + ((Math.random() * 320) | 0), ph: Math.random() * 6 };
}
// LOS ANIMALES DE LA CALLE (`simulation.json → pets`): muchos gatos en el malecón y el paseo, perros y gatos en la acera
const PETS = SIM.pets;
const PASEO_CLS = PETS.paseoSurfaces.map((n) => SURFACE[n]), STREET_CLS = PETS.streetSurfaces.map((n) => SURFACE[n]);
function spawnOneAnimal() {
  const onPaseo = Math.random() < PETS.paseoShare;
  const cls = onPaseo ? PASEO_CLS : STREET_CLS;
  const pt = sampleNear(_cam.x, _cam.y, cls, 120, SPAWN_R) || (onPaseo ? sampleNear(_cam.x, _cam.y, STREET_CLS, 120, SPAWN_R) : null);
  if (!pt) return null;
  const paseo = cls.includes(W.surfaceAt(pt.x, pt.y)) && onPaseo;
  const [p0, p1] = paseo ? PETS.paseoPauseS : [0, 3];
  const pet = { x: pt.x, y: pt.y, ang: Math.random() * Math.PI * 2, pause: p0 + Math.random() * (p1 - p0),
           cat: Math.random() < (paseo ? PETS.paseoCatShare : PETS.streetCatShare), ph: Math.random() * 6, v: 0, pet: true,
           cls: paseo ? PASEO_CLS : STREET_CLS, lazy: paseo, seed: (Math.random() * 1e9) | 0 };
  // no nace en la zanja del túnel ni sobre una isla del parque (`petFree`)
  return petFree(pet, pt.x, pt.y) ? pet : null;
}
// --- trains on the old Ferrocarril rails ---------------------------------
// A little heritage train (loco + 2 wagons) runs the disused rail line.
// Rails are per-tile polylines without arclength tables — build them lazily.
const WAGON_GAP = 40;
function railPrep(rl) {
  if (rl.cum) return rl;
  const p = rl.pts, cum = [0];
  for (let i = 2; i < p.length; i += 2) {
    cum.push(cum[cum.length - 1] + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]));
  }
  rl.cum = cum; rl.len = cum[cum.length - 1];
  return rl;
}
function spawnOneTrain() {
  const tiles = W.visibleTiles(_cam.x - SPAWN_R, _cam.y - SPAWN_R, _cam.x + SPAWN_R, _cam.y + SPAWN_R);
  const cand = [];
  for (const t of tiles) for (const rl of t.rails || []) {
    if (railPrep(rl).len > 500) cand.push(rl);
  }
  if (!cand.length) return null;
  const rl = cand[(Math.random() * cand.length) | 0];
  const tr = {
    rail: rl,
    s: WAGON_GAP * 2 + Math.random() * (rl.len - WAGON_GAP * 4),
    dir: Math.random() < 0.5 ? 1 : -1,
    v: 52 + Math.random() * 16,
    cars: [], x: 0, y: 0,
  };
  poseTrain(tr);
  if (Math.hypot(tr.x - _cam.x, tr.y - _cam.y) > SPAWN_R + 200) return null;
  return tr;
}
function poseTrain(tr) {
  tr.cars.length = 0;
  for (let k = 0; k < 3; k++) {
    const s = Math.max(0, Math.min(tr.rail.len, tr.s - tr.dir * WAGON_GAP * k));
    const pt = roadPointAt(tr.rail, s);
    tr.cars.push({ x: pt.x, y: pt.y, ang: tr.dir > 0 ? pt.ang : pt.ang + Math.PI });
  }
  tr.x = tr.cars[0].x; tr.y = tr.cars[0].y;
}
export function advanceTrain(tr, dt) {
  tr.s += tr.v * dt * tr.dir;
  if (tr.s >= tr.rail.len || tr.s <= 0) {
    tr.dir *= -1;                       // ping-pong the line, never vanish mid-view
    tr.s = Math.max(0, Math.min(tr.rail.len, tr.s));
  }
  poseTrain(tr);
}

scaleGulls(W.PX_PER_M);
function spawnOneGull() {
  const pt = sampleNear(_cam.x, _cam.y, [SURFACE.WATER, SURFACE.BEACH], 200, KEEP_R);
  return pt && newLoner(pt.x, pt.y);
}

// UNA BANDADA posada en el arenal o la calle, que es donde de verdad se paran a comer: hay que rodearla. Es UNA entidad con su
// centro y los pájaros son suyos. La suelta no sirve para esto: vive sobre el agua.
const FLOCK_CLASSES = [SURFACE.BEACH, SURFACE.ROAD, SURFACE.BARRO, SURFACE.MALECON];
function spawnOneFlock() {
  const pt = sampleNear(_cam.x, _cam.y, FLOCK_CLASSES, 260, KEEP_R);
  return pt && newFlock(pt.x, pt.y);
}
/** A dónde se va a posar la bandada que alzó el vuelo. */
export function flockSpot(f) {
  const [a, b] = SIM.gulls.flock.moveM;
  return sampleNear(f.x, f.y, FLOCK_CLASSES, a * W.PX_PER_M, b * W.PX_PER_M);
}
function spawnOneBoat() {
  const pt = sampleNear(_cam.x, _cam.y, [0], 300, KEEP_R);
  if (!pt || onIsle(pt.x, pt.y, W.ATTRACTIONS)) return null;
  return { x: pt.x, y: pt.y, vx: (Math.random() < 0.5 ? 1 : -1) * (10 + Math.random() * 14),
           kind: Math.random() < 0.2 ? "ferry" : "panga", wake: 0 };
}
// UN BANCO DE ATÚN. Out in the gulf a school working the surface is visible
// from a long way off — the water boils, the birds pile in above it, and every
// panga within sight converges on it. That whole picture is one entity here:
// the shoal drifts, the boats turn around its EDGE (nobody drives through the
// fish), and the gulls belong to it rather than to the ambient flock, so the
// three things can never drift apart into a school with no boats and boats
// circling nothing.
function spawnOneSchool() {
  const pt = sampleNear(_cam.x, _cam.y, [0], 520, KEEP_R);
  if (!pt || onIsle(pt.x, pt.y, W.ATTRACTIONS, 60)) return null;
  // …and it has to be OPEN water, not a slot between two piers: sample the
  // ring around it before committing, or a school lands in the harbour and its
  // fleet orbits through the muelle.
  const r = 46 + Math.random() * 46;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    if (W.surfaceAt(pt.x + Math.cos(a) * (r + 70), pt.y + Math.sin(a) * (r + 70)) !== SURFACE.WATER) return null;
  }
  const fleet = [];
  const n = 2 + ((Math.random() * 2) | 0);
  for (let i = 0; i < n; i++) {
    fleet.push({
      ang: Math.random() * Math.PI * 2,
      rad: r + 26 + Math.random() * 30,
      v: (Math.random() < 0.5 ? -1 : 1) * (0.16 + Math.random() * 0.16),
      hue: 20 + Math.random() * 40,
      ph: Math.random() * Math.PI * 2,
    });
  }
  return {
    x: pt.x, y: pt.y, r, ph: Math.random() * Math.PI * 2,
    vx: (Math.random() - 0.5) * 9, vy: (Math.random() - 0.5) * 9,
    fleet, taken: false,
  };
}

// LOS MUELLEROS — the people who used to fish off the Muelle de Cruceros.
//
// They are an EASTER EGG, not ambience: drive out to the end of the muelle and
// they are there, leaning on the rail with a caña over the side, the way the
// muelle was used before it was closed to it. That is the whole reason the
// pier is 630 px long and has nothing on it.
//
// Seeded per pier and only while the camera is near, like the balneario's
// swimmers — there are two muelles in the world and no reason to carry their
// people across the other 60 km of it.
const PIER_FISHER_GAP = 46;          // px of deck between them
//: aprons and ramps are not muelles. A bajada is a slope onto the sand and the
//: lancha's berth is a working pier; the two the people fish off are the ones
//: with a rail to lean on, which is exactly the styles that draw one.
const FISHABLE_PIER = new Set(["concrete", "timber"]);

function maintainPierFishers() {
  for (const P of W.PIERS || []) {
    if (!FISHABLE_PIER.has(P.style)) continue;
    const pts = P.pts;
    const mx = (pts[0] + pts[pts.length - 2]) / 2;
    const my = (pts[1] + pts[pts.length - 1]) / 2;
    const near = Math.hypot(mx - _cam.x, my - _cam.y) < SPAWN_R + 700;
    const seeded = pedestrians.some((pe) => pe.pier === P.id);
    if (near && !seeded) seedPierFishers(P);
    else if (!near && seeded) {
      for (let i = pedestrians.length - 1; i >= 0; i--) {
        if (pedestrians[i].pier === P.id) pedestrians.splice(i, 1);
      }
    }
  }
}

function seedPierFishers(P) {
  const pts = P.pts, half = P.w / 2;
  // Walk the deck's arclength so a muelle that bends (the faro's does, at 45°)
  // spaces them along the deck rather than along the screen.
  let side = 1;
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const ax = pts[i], ay = pts[i + 1], bx = pts[i + 2], by = pts[i + 3];
    const seg = Math.hypot(bx - ax, by - ay);
    if (seg < 1) continue;
    const ux = (bx - ax) / seg, uy = (by - ay) / seg;
    // THE LANDWARD END IS THE BUSY END OF A PIER IN A GAME — but it is also
    // where the connector road and the apron are, so start clear of it and let
    // them thin out toward the sea end, which is where you are heading.
    for (let s = 90; s < seg - 40; s += PIER_FISHER_GAP) {
      side = -side;
      const t = s / seg;
      // out to the edge, but inside the rail
      const ex = -uy * side * (half - 7), ey = ux * side * (half - 7);
      const x = ax + ux * s + ex, y = ay + uy * s + ey;
      if (W.surfaceAt(x, y) !== SURFACE.BRIDGE) continue;  // still on the deck
      pedestrians.push({
        x, y, ang: 0, v: 0,
        hue: 20 + ((s * 7) % 40),
        ph: (s * 0.13) % (Math.PI * 2),
        kind: "muellero", stationary: true, pier: P.id,
        // which way the caña goes: outboard, away from the deck's centreline
        face: side, nx: -uy * side, ny: ux * side,
      });
    }
  }
}

/** Drift a school and turn its fleet around it. */
export function advanceSchool(sc, dt) {
  sc.ph += dt * 1.1;
  sc.x += sc.vx * dt; sc.y += sc.vy * dt;
  // A shoal that drifted onto the beach would be a shoal on the beach. Turn it
  // back at the shore instead of letting the pool cull it — the school is rare
  // enough that losing one to the coastline reads as them never existing.
  if (W.surfaceAt(sc.x + sc.vx, sc.y + sc.vy) !== SURFACE.WATER) { sc.vx *= -1; sc.vy *= -1; }
  for (const b of sc.fleet) {
    b.ang += b.v * dt;
    b.x = sc.x + Math.cos(b.ang) * b.rad;
    b.y = sc.y + Math.sin(b.ang) * b.rad;
    // tangent, so she is drawn going the way she is actually turning
    b.a = b.ang + (b.v > 0 ? Math.PI / 2 : -Math.PI / 2);
  }
}

// Recycle far/dead entities and top each pool back up near the camera. Called
// each frame (cheap: a few samples). Arrays are the same shared state arrays.
// `mine` cuenta sólo lo que esta llamada repone: la piscina de peatones es UNA para caminantes,
// hinchas, bañistas y pasajeros, y contada entera la densidad de caminantes dependía de cuántos
// hinchas hubiera cerca — junto a la feria no salía ninguno.
function topUp(arr, target, make, isDead, mine = null) {
  for (let i = arr.length - 1; i >= 0; i--) if (isDead(arr[i])) arr.splice(i, 1);
  let have = mine ? arr.reduce((n, e) => n + (mine(e) ? 1 : 0), 0) : arr.length;
  let guard = 0;
  while (have < target && guard++ < target * 3) {
    const spawned = make(target - have);
    if (!spawned) continue;
    if (Array.isArray(spawned)) {
      arr.push(...spawned);
      have += spawned.length;
    } else {
      arr.push(spawned);
      have++;
    }
  }
}
// Stadium spectators (kind "fan"), CONTAINED so they never spill onto the
// streets or wander the city like ordinary peds. They WANDER THE PITCH, well
// inside it — never the perimeter.
//
// The perimeter walk this replaced put fans on the touchlines and among the
// goals. FIELD_INSET is measured from the actual pitch footprint, keeping the
// crowd visibly on the grass and clear of the field markings.
const FAN = npcType("fan");
const FIELD_INSET = FAN.inset ?? 26;   // px of clearance from the pitch edge
// HOW FAR APART A CROWD STANDS. A fan is drawn ~9 px wide with its shadow, so
// two of them within this read as one smudge — which is what a crowd packed
// onto a small cancha looked like. It is enforced twice, because once is not
// enough: at SPAWN time (a candidate point too near a neighbour is rejected)
// and while they WANDER, where they would otherwise drift into each other
// however well they were placed.
const FAN_GAP = FAN.gap ?? 17;
// Point-in-polygon on a flat [x,y,...] ring.
function inPoly(x, y, f) {
  let inside = false;
  for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) {
    const xi = f[i], yi = f[i + 1], xj = f[j], yj = f[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
// Distance from (x,y) to the nearest edge of a flat [x,y,…] ring. A traced
// pitch is a staircase of many short segments, so "inside by `m` px" has to be
// a real distance test — shrinking the bbox would not follow a diagonal cuadra.
function distToPoly(x, y, f) {
  let best = Infinity;
  for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) {
    const ax = f[j], ay = f[j + 1], bx = f[i], by = f[i + 1];
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
    let t = ((x - ax) * dx + (y - ay) * dy) / L2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const d = Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
    if (d < best) best = d;
  }
  return best;
}
// True when the point is inside the pitch AND at least `m` px clear of its edge.
function deepInside(x, y, f, m) {
  return inPoly(x, y, f) && distToPoly(x, y, f) >= m;
}
// A random point WELL INSIDE the footprint (rejection-sampled on its bbox) and
// clear of everyone already standing there. Falls back through shallower insets
// AND a shrinking gap, so a small pitch still gets its crowd rather than none:
// the spacing is what a field can afford, not an absolute.
function fieldPoint(S) {
  for (const m of [FIELD_INSET, FIELD_INSET / 2, 0]) {
    for (const gap of [FAN_GAP, FAN_GAP * 0.6, 0]) {
      for (let i = 0; i < 40; i++) {
        const x = S.x0 + Math.random() * (S.x1 - S.x0);
        const y = S.y0 + Math.random() * (S.y1 - S.y0);
        if (!deepInside(x, y, roamOf(S), m)) continue;
        if (gap && crowded(x, y, S, gap)) continue;
        return { x, y };
      }
    }
  }
  return { x: S.cx, y: S.cy };
}
// Is somebody already standing within `gap` of here, on this field?
function crowded(x, y, S, gap) {
  const g2 = gap * gap;
  for (const pe of pedestrians) {
    if (pe.stadium !== S) continue;
    const dx = pe.x - x, dy = pe.y - y;
    if (dx * dx + dy * dy < g2) return true;
  }
  return false;
}
// HOW MANY a field holds. A cancha de barrio is 60 px across and Lito Pérez
// 210: twelve people on the first is a scrum and on the second is empty. The
// count comes from the room there actually is, at one person per FAN_GAP box.
//: QUIÉN ESTÁ EN ESTA CANCHA, cuando el mundo no lo dice. Antes `"fan"` estaba
//: escrito cuatro veces acá, así que TODA cancha del mundo recibía la misma
//: multitud y no había forma de quitársela a una. Ahora el bloque lo autora en
//: `content/world/blocks.json`; esto es sólo lo que pasa si no dijo nada.
const DEFAULT_CROWD = [{ type: "fan" }];
const fieldCrowd = (S) => (Array.isArray(S.crowd) ? S.crowd : DEFAULT_CROWD);
function crowdSize(S, type = "fan", want) {
  // `count` de la instancia gana: una mascota es UNA, no una densidad.
  return want ?? npcCrowdSize(type, (S.x1 - S.x0) * (S.y1 - S.y0));
}
// Wander inside the field, turning back at the edge instead of leaving it. The
// turn-back happens at FIELD_INSET, not at the outline, so a fan never walks
// out onto the acera band the renderer draws over the block edge.
export function advanceFieldPed(pe, dt) {
  const S = pe.stadium;
  if (watchMatch(pe, dt)) return;      // hay partido: a la raya, a mirarlo (`matches.js`)
  pe.ph += dt * 6;
  const nx = pe.x + Math.cos(pe.ang) * pe.v * dt;
  const ny = pe.y + Math.sin(pe.ang) * pe.v * dt;
  if (deepInside(nx, ny, roamOf(S), pe.inset || 0)) { pe.x = nx; pe.y = ny; }
  else pe.ang += Math.PI * (0.6 + Math.random() * 0.8);
  if (Math.random() < 0.02) pe.ang += (Math.random() - 0.5) * 0.9;
  // KEEP APART. Spacing them at spawn is not enough — they wander, and two
  // random walks on one pitch meet. A gentle shove along the line between them
  // keeps the crowd legible without making it look choreographed.
  for (const other of pedestrians) {
    if (other === pe || other.stadium !== S) continue;
    const dx = pe.x - other.x, dy = pe.y - other.y;
    const d2 = dx * dx + dy * dy;
    if (d2 >= FAN_GAP * FAN_GAP || d2 < 1e-6) continue;
    // SUAVE, y por tiempo: media superposición de golpe en cada cuadro hacía que dos que caminan uno
    // hacia el otro se empujaran y volvieran cuadro a cuadro — en la cancha se veían temblar.
    const d = Math.sqrt(d2), push = (FAN_GAP - d) * Math.min(0.5, dt * 2.5);
    const px = pe.x + (dx / d) * push, py = pe.y + (dy / d) * push;
    if (deepInside(px, py, roamOf(S), pe.inset || 0)) { pe.x = px; pe.y = py; }
    else pe.ang = Math.atan2(-dy, -dx);   // pinned against the edge: turn away
  }
}


function maintainStadiumPeds() {
  const arr = W.FIELDS;
  if (!arr || !arr.length) return;
  for (const S of arr) {
    if (Math.hypot(S.cx - _cam.x, S.cy - _cam.y) > SPAWN_R + 400) continue;
    if (!S.footprint || S.footprint.length < 6) continue;
    // Una lista vacía significa SIN GENTE — borrarle la multitud a esta plaza
    // es una fila del JSON, no una rama acá.
    for (const entry of fieldCrowd(S)) {
      const type = entry.type;
      let n = 0;
      for (const pe of pedestrians) if (pe.stadium === S && pe.kind === type) n++;
      const want = crowdSize(S, type, entry.count);
      let guard = 0;
      while (n < want && guard++ < want * 3) {
        // real position NOW, or far() culls it before it is ever placed
        const q = fieldPoint(S);
        // the inset a fan RESPECTS is the one it actually spawned at — on a
        // small pitch fieldPoint falls back to a shallower one, and holding it
        // to FIELD_INSET afterwards would freeze it on the spot
        const inset = Math.min(FIELD_INSET, distToPoly(q.x, q.y, S.footprint));
        pedestrians.push({
          x: q.x, y: q.y, ang: Math.random() * Math.PI * 2, v: npcSpeed(type),
          hue: (Math.random() * 360) | 0, ph: Math.random() * Math.PI * 2,
          stadium: S, field: true, inset, kind: type,
        });
        n++;
      }
    }
  }
}

// Balneario Municipal: a sea-water inlet. Swimmers (kind "swimmer") bob inside
// its bbox and a leisure boat drifts back and forth — both CONTAINED, another
// NPC type distinct from city walkers and stadium fans.
const BALNEARIO_SWIMMERS = npcCrowdSize("swimmer", 0);
function maintainBalneario() {
  const B = W.BALNEARIO;
  if (!B) return;
  if (Math.hypot(B.cx - _cam.x, B.cy - _cam.y) > SPAWN_R + 400) return;
  let n = 0;
  for (const pe of pedestrians) if (pe.balneario) n++;
  let guard = 0;
  while (n < BALNEARIO_SWIMMERS && guard++ < BALNEARIO_SWIMMERS * 8) {
    const x = B.x0 + 8 + Math.random() * Math.max(1, B.x1 - B.x0 - 16);
    const y = B.y0 + 8 + Math.random() * Math.max(1, B.y1 - B.y0 - 16);
    if (!swimmerWater(x, y)) continue;        // in the water with the body clear of the kerb
    pedestrians.push({
      x, y, ang: Math.random() * Math.PI * 2, v: npcSpeed("swimmer"),
      hue: (Math.random() * 360) | 0, ph: Math.random() * Math.PI * 2,
      balneario: B, swim: true, kind: "swimmer",
    });
    n++;
  }
  let hasBoat = false;
  for (const b of boats) if (b.balneario) hasBoat = true;
  if (!hasBoat && W.surfaceAt(B.cx, B.cy) === SURFACE.WATER) {
    boats.push({
      x: B.cx, y: B.cy,
      vx: (Math.random() < 0.5 ? 1 : -1) * (6 + Math.random() * 4), vy: 0,
      kind: "panga", wake: 0, balneario: B, s: 0.7,
    });
  }
}
// LAS PISCINAS DEL FARO. Su agua no es agua del ráster —es una lámina dibujada sobre la explanada—,
// así que el bañista no pregunta a `surfaceAt` sino al CONTORNO de su piscina (`W.PUNTA.pools`), con
// el cuerpo entero adentro y FUERA de los islotes (`W.PUNTA.islands`: el macetero de palmeras), igual
// que `swimmerWater` hace en el Balneario Municipal.
function poolWater(pool, x, y) {
  const r = SWIM_R, P = pool.pts;
  const wet = (px, py) => inPoly(px, py, P) && !(W.PUNTA.islands || []).some((I) => inPoly(px, py, I.pts));
  return wet(x, y) && wet(x + r, y) && wet(x - r, y) && wet(x, y + r) && wet(x, y - r);
}
function maintainPuntaPools() {
  const pools = W.PUNTA?.pools;
  if (!pools) return;
  const C = SIM.crowds.puntaPools, ppm = W.PX_PER_M;
  for (const pool of pools) {
    if (pool.zone || !pool.pts || pool.pts.length < 6) continue;
    if (!pool._box) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, a = 0;
      const P = pool.pts, n = P.length;
      for (let i = 0; i < n; i += 2) {
        x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]);
        const j = (i + 2) % n; a += P[i] * P[j + 1] - P[j] * P[i + 1];
      }
      const m2 = Math.abs(a) / 2 / (ppm * ppm);
      pool._box = { x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2,
        want: Math.max(C.min, Math.min(C.max, Math.round(m2 / C.areaPerSwimmerM2))) };
    }
    const B = pool._box;
    if (Math.hypot(B.cx - _cam.x, B.cy - _cam.y) > SPAWN_R + 400) continue;
    let n = 0;
    for (const pe of pedestrians) if (pe.pool === pool) n++;
    let guard = 0;
    while (n < B.want && guard++ < B.want * 12) {
      const x = B.x0 + Math.random() * (B.x1 - B.x0), y = B.y0 + Math.random() * (B.y1 - B.y0);
      if (!poolWater(pool, x, y)) continue;
      pedestrians.push({
        x, y, ang: Math.random() * Math.PI * 2, v: npcSpeed("swimmer"),
        hue: (Math.random() * 360) | 0, ph: Math.random() * Math.PI * 2,
        pool, swim: true, kind: "swimmer",
      });
      n++;
    }
  }
}

// Advance a swimmer: slow drift that stays on ACTUAL water (SURFACE.WATER),
// so it follows the inlet's real shape instead of the rectangular bbox — no
// more swimmers wandering onto the streets at the block corners.
// A swimmer's BODY has to clear the kerb, not just its centre point — testing
// the centre alone let them ride half-on the balneario's inner acera.
const SWIM_R = npcType("swimmer").radius ?? 6;
export function swimmerWater(x, y) {
  const wet = (px, py) => W.surfaceAt(px, py) === SURFACE.WATER;
  return wet(x, y) && wet(x + SWIM_R, y) && wet(x - SWIM_R, y) &&
         wet(x, y + SWIM_R) && wet(x, y - SWIM_R);
}
export function advanceSwimmer(pe, dt) {
  pe.ph += dt * 4;
  const nx = pe.x + Math.cos(pe.ang) * pe.v * dt;
  const ny = pe.y + Math.sin(pe.ang) * pe.v * dt;
  if (pe.pool ? poolWater(pe.pool, nx, ny) : swimmerWater(nx, ny)) { pe.x = nx; pe.y = ny; }
  else pe.ang += Math.PI * (0.6 + Math.random() * 0.8);   // hit the shore → turn back into the water
  if (Math.random() < 0.02) pe.ang += (Math.random() - 0.5) * 0.8;
}

// ---- LA VIDA DE LA PLAYA Y DEL MALECÓN -----------------------------------
//
// Three crowds that all live on a SURFACE rather than inside a footprint, so
// they share one maintainer: where a type may stand comes from the registry
// (`npcSurfaceClasses`), and the sampler finds that ground near the camera the
// same way the vendors and the animals already do. That is what makes them
// world-wide for free — playeros turn up on Playitas and Caldera, not only on
// the Paseo, because the rule is "sand", not "the Paseo's sand".
const TAU = Math.PI * 2;
// kind, how many near the camera, how many of them are sitting still. The
// COUNT is the NPC registry's (it belongs to the type); the SITTING FRACTION is
// simulation.json's, and it is the whole trick — a beach where everybody is
// walking reads as a corridor.
//
// UNA MULTITUD ES UN TIPO DEL REGISTRO CON SU `sitting`, Y NADA MÁS. `crowds` también guarda la
// configuración de otras multitudes (`feriaAudience`, `puntaPools`), que NO son tipos: leídas como
// tipo, `npcType` caía al `walker` y cada una sembraba SESENTA Y CUATRO caminantes al azar sobre
// cualquier acera — también las cuñas que `detect_blocks` pavimenta DENTRO de una cuadra. Eran 128
// figuras vagando por las manzanas, y además llenaban la piscina de peatones hasta que los
// caminantes de acera de verdad no cabían.
const SURFACE_CROWDS = Object.entries(SIM.crowds)
  .filter(([kind, c]) => !kind.startsWith("_") && typeof c?.sitting === "number" && npcType(kind).id === kind)
  .map(([kind, c]) => [kind, npcType(kind).density?.target ?? 16, c.sitting]);
function maintainSurfaceCrowds() {
  for (const [kind, target, sitting] of SURFACE_CROWDS) {
    let n = 0;
    for (const pe of pedestrians) {
      if (pe.kind !== kind || pe.stroll || pe.villaGuest) continue;
      // al azar no se entra a un lugar con paseantes: ahí se camina por los senderos
      if (inStrollPlace(pe.x, pe.y)) { pe.dead = true; continue; }
      n++;
    }
    if (n >= target) continue;
    const classes = npcSurfaceClasses(kind);
    let guard = 0;
    while (n < target && guard++ < target * 3) {
      const p = sampleNear(_cam.x, _cam.y, classes, SPAWN_MIN, SPAWN_R);
      if (!p) break;          // no such ground near the camera: nowhere to be
      if (inStrollPlace(p.x, p.y) || hitsCoastRail(p.x, p.y, 0.58)) continue;
      // A THIRD OF THEM ARE NOT GOING ANYWHERE. A beach where everybody is
      // walking reads as a corridor; the towels and the people sitting on the
      // bancas are what make it read as a place people are AT.
      const still = Math.random() < sitting;
      pedestrians.push({
        x: p.x, y: p.y, ang: Math.random() * TAU,
        v: still ? 0 : npcSpeed(kind),
        hue: (Math.random() * 360) | 0, ph: Math.random() * TAU,
        kind, cls: classes, stationary: still,
      });
      n++;
    }
  }
}

// LA MEJENGA. A cluster of `jugador` on the sand around a ball, and the ball is
// the point: fans wander, and a group of people wandering on a beach is a
// crowd, not a game. Everyone runs at the ball and whoever reaches it kicks it
// somewhere else, which is enough to read as fútbol playa from above.
const GAME_R = SIM.beachGames.radiusPx;  // px: the pitch they mark out
const GAMES_WANTED = SIM.beachGames.wanted;  // one in sight is an event; three is a tournament
function maintainBeachGames() {
  for (let i = beachGames.length - 1; i >= 0; i--) {
    const G = beachGames[i];
    if (Math.hypot(G.x - _cam.x, G.y - _cam.y) <= KEEP_R) continue;
    G.dead = true;                       // …and its players go with it
    for (const pe of pedestrians) if (pe.game === G) pe.dead = true;
    beachGames.splice(i, 1);
  }
  if (beachGames.length >= GAMES_WANTED) return;
  const p = sampleNear(_cam.x, _cam.y, [SURFACE.BEACH], SPAWN_MIN, SPAWN_R);
  if (!p) return;
  // THE WHOLE PITCH HAS TO BE SAND. A game started on a 20 px spit of beach
  // spends its life with the ball in the sea and the players against the kerb.
  for (const [dx, dy] of [[GAME_R, 0], [-GAME_R, 0], [0, GAME_R], [0, -GAME_R]]) {
    if (W.surfaceAt(p.x + dx, p.y + dy) !== SURFACE.BEACH) return;
  }
  const G = { x: p.x, y: p.y, r: GAME_R, ball: { x: p.x, y: p.y, vx: 0, vy: 0, ph: 0 } };
  beachGames.push(G);
  const n = npcCrowdSize("jugador", Math.PI * GAME_R * GAME_R);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, d = GAME_R * (0.35 + Math.random() * 0.5);
    pedestrians.push({
      x: G.x + Math.cos(a) * d, y: G.y + Math.sin(a) * d, ang: a + Math.PI,
      v: npcSpeed("jugador"), hue: (Math.random() * 360) | 0,
      ph: Math.random() * TAU, kind: "jugador", game: G,
    });
  }
}
// One player: run at the ball, and kick it when you get there. Contained by the
// game's own circle rather than by the sand, so a mejenga never drifts into the
// sea one player at a time.
export function advanceBeachPlayer(pe, dt) {
  const G = pe.game;
  if (!G || G.dead) { pe.dead = true; return; }
  pe.ph += dt * 8;
  const b = G.ball;
  const dx = b.x - pe.x, dy = b.y - pe.y;
  const d = Math.hypot(dx, dy) || 1;
  pe.ang = Math.atan2(dy, dx);
  if (d > 14) {
    const nx = pe.x + (dx / d) * pe.v * dt, ny = pe.y + (dy / d) * pe.v * dt;
    if (Math.hypot(nx - G.x, ny - G.y) < G.r) { pe.x = nx; pe.y = ny; }
  } else if (Math.random() < 0.3) {
    const a = Math.random() * TAU, kick = 90 + Math.random() * 70;
    b.vx = Math.cos(a) * kick; b.vy = Math.sin(a) * kick;
  }
}
// The ball itself, per game — it is not a pedestrian and has no advancer of its
// own in the ped loop.
export function advanceBeachGames(dt) {
  for (const G of beachGames) {
    const b = G.ball;
    b.x += b.vx * dt; b.y += b.vy * dt;
    const k = Math.max(0, 1 - 2.2 * dt);      // sand stops a ball fast
    b.vx *= k; b.vy *= k;
    const dx = b.x - G.x, dy = b.y - G.y, d = Math.hypot(dx, dy) || 1;
    if (d > G.r * 0.9) {
      b.x = G.x + (dx / d) * G.r * 0.9; b.y = G.y + (dy / d) * G.r * 0.9;
      b.vx = -b.vx * 0.6; b.vy = -b.vy * 0.6;
    }
    b.ph += Math.hypot(b.vx, b.vy) * dt * 0.06;
  }
}

export function maintainStreaming() {
  topUp(traffic, TARGET.traffic, spawnOneCar, (e) => e.dead || (!e.persistent && far(e)));
  // los paseantes del parque y de la Catedral, por sus senderos (`strollers.js`)
  maintainStrollers(pedestrians, _cam, SPAWN_R);
  maintainStadiumPeds();
  maintainBalneario();
  maintainPuntaPools();
  maintainPierFishers();
  maintainSurfaceCrowds();
  maintainBeachGames();
  topUp(trains, TARGET.trains, spawnOneTrain, (e) => Math.hypot(e.x - _cam.x, e.y - _cam.y) > KEEP_R + 600);
  const discardPed = (e) => {
    const lead = e.lead ?? e;
    return e.dead || lead.dead || (e.lead && !lead.road) || (!e.persistent && far(lead));
  };
  topUp(pedestrians, TARGET.pedestrians, spawnOnePed, discardPed, (e) => !!e.road);
  topUp(vendors, TARGET.vendors, spawnOneVendor, far);
  topUp(animals, TARGET.animals, spawnOneAnimal, (e) => e.dead || far(e));
  topUp(gulls, TARGET.gulls, spawnOneGull, (g) => far(g.home));
  // …y las ordas. Cuántas hay es del REGISTRO y una etapa manda sobre el
  // registro — no al revés. Estaba escrito `state.stage?.hazards?.gullFlocks
  // || 0`, y Recorrer no tiene etapa: en el mundo abierto, que es donde más se
  // anda, no salía ni una. El `??` es lo que
  // hace la diferencia: una etapa que pide 0 se queda sin ordas a propósito,
  // que es como sigue siendo una decisión y no una omisión.
  const wantFlocks = state.stage?.hazards?.gullFlocks ?? (TARGET.gullFlocks || 0);
  if (wantFlocks) topUp(gullFlocks, wantFlocks, spawnOneFlock, far);
  else if (gullFlocks.length) gullFlocks.length = 0;
  topUp(boats, TARGET.boats, spawnOneBoat, (e) => e.dead || Math.hypot(e.x - _cam.x, e.y - _cam.y) > KEEP_R + 400);
  topUp(schools, TARGET.schools, spawnOneSchool, (e) => Math.hypot(e.x - _cam.x, e.y - _cam.y) > KEEP_R + 600);
}

// Advance an entity along its heading, keeping it on one of `classes`. Turns at
// walls (tries ±90°, then 180°); marks it dead (recycled next maintain) if
// boxed in. Used by physics for traffic + pedestrians.
// QUIEN PASEA POR EL MALECÓN O LA PLAYA VA A LO LARGO DEL MAR, no de aquí para allá: su rumbo es el de la calle más cercana, que corre con
// la costa. Bordea lo que topa doblando de a poco y, si no hay paso, se devuelve
function shoreLine(x, y) {
  const R = 90 * W.PX_PER_M; let best = R, ang = null;
  for (const t of W.visibleTiles(x - R, y - R, x + R, y + R)) for (const r of t.roads) {
    if (r.len < 60 * W.PX_PER_M) continue; const p = r.pts;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const dx = p[i + 2] - p[i], dy = p[i + 3] - p[i + 1], u = Math.max(0, Math.min(1, ((x - p[i]) * dx + (y - p[i + 1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(p[i] + dx * u - x, p[i + 1] + dy * u - y);
      if (d < best) { best = d; ang = Math.atan2(dy, dx); }
    }
  }
  return ang;
}
const BEARINGS = [0, 0.35, -0.35, 0.7, -0.7, 1.2, -1.2, 1.7, -1.7];
export function advancePromenade(pe, dt, classes) {
  const free = (x, y) => classes.includes(W.surfaceAt(x, y)) && !onFaroIsle(x, y, 0.3) && !hitsCoastRail(x, y, 0.58), look = 2.2 * W.PX_PER_M;
  pe.lineT = (pe.lineT ?? 0) - dt;
  if (pe.lineT <= 0) {   // cada tanto se vuelve a mirar hacia dónde corre la costa, sin cambiar de sentido
    pe.lineT = 6 + Math.random() * 6; const a = shoreLine(pe.x, pe.y) ?? pe.line ?? pe.ang; pe.way ??= Math.random() < 0.5 ? 1 : -1;
    pe.line = Math.cos(a - (pe.line ?? (pe.way > 0 ? a : a + Math.PI))) >= 0 ? a : a + Math.PI;
  }
  const side = pe.bend || 1, ang = BEARINGS.map((b) => pe.line + b * side).find((a) => free(pe.x + Math.cos(a) * look, pe.y + Math.sin(a) * look) && free(pe.x + Math.cos(a) * look * 0.5, pe.y + Math.sin(a) * look * 0.5));
  if (ang === undefined) { pe.line += Math.PI; pe.bend = -side; turnTo(pe, pe.line, dt); if ((pe.lost = (pe.lost || 0) + dt) > 3) pe.dead = true; return; }
  turnTo(pe, ang, dt); pe.ph += stepPhase(pe, dt);
  const nx = pe.x + Math.cos(pe.ang) * pe.v * dt, ny = pe.y + Math.sin(pe.ang) * pe.v * dt;
  if (free(nx, ny)) { pe.x = nx; pe.y = ny; pe.lost = 0; } else if ((pe.lost = (pe.lost || 0) + dt) > 3) pe.dead = true;
}
export function advanceOnSurface(e, dt, classes, turnChance = 0.01) {
  const step = e.v * dt;
  const nx = e.x + Math.cos(e.ang) * step, ny = e.y + Math.sin(e.ang) * step;
  const free = (x, y) => classes.includes(W.surfaceAt(x, y)) && !(e.kind && onFaroIsle(x, y, 0.3)) && !hitsCoastRail(x, y, 0.58);
  if (free(nx, ny)) {
    e.x = nx; e.y = ny;
    if (Math.random() < turnChance) e.ang += (Math.random() - 0.5) * 0.6;
    return true;
  }
  for (const d of [Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const a = e.ang + d, mx = e.x + Math.cos(a) * step, my = e.y + Math.sin(a) * step;
    if (free(mx, my)) { e.ang = a; e.x = mx; e.y = my; return true; }
  }
  e.dead = true;
  return false;
}

// LOS ANIMALES PASEAN (`simulation.json → pets.motion`): un paso de animal, arrancar y frenar con calma, doblar poco a
// poco hacia un rumbo que vaga despacio, y echarse un rato de vez en cuando. Al topar con lo que no es su suelo, dan la
// vuelta girando, no de un salto. `a.ph` avanza con la DISTANCIA, así que las patas no patinan. Se reciclan lejos.
const MOTION = PETS.motion;
const TURN = MOTION.turnDegS * Math.PI / 180, WANDER = MOTION.wanderDegS * Math.PI / 180;
function petPause(a) {
  const [p0, p1] = a.lazy ? PETS.paseoPauseS : MOTION.pauseS;
  return p0 + Math.random() * (p1 - p0);
}
// DÓNDE PUEDE PARARSE UN ANIMAL: su suelo (`cls`), y además lo que el suelo no sabe. El túnel de la Municipalidad es
// calzada en el ráster, pero sus rampas son una zanja y su tramo cubierto va bajo el edificio: un gato ahí se veía
// metido en la pared de la rampa. Y en el Parque Mora y Cañas el adoquín sigue debajo de las islas de césped, de las
// lomas, del tanque y de las cercas: ahí manda el mismo piso que pisa la gente a pie (`parkFooting`).
const TUNNEL_PAD = 1.2;
export function petFree(a, x, y) {
  if (!(a.cls || STREET_CLS).includes(W.surfaceAt(x, y))) return false;
  const t = tunnelAt(x, y);
  if (t && t.distance <= tunnelHalfWidth + TUNNEL_PAD * W.PX_PER_M) return false;
  return !inParkVisit(x, y) || parkFooting(x, y);
}
// el rumbo libre más parecido al que lleva: a cuánto se mira para decidir y en qué orden se prueban los giros
const LOOK_M = 0.6, TURNS = [0.5, -0.5, 1, -1, 1.5, -1.5, 2].map((k) => k * Math.PI / 2);
function freeHeading(a, ang) {
  const look = LOOK_M * W.PX_PER_M;
  for (const d of TURNS) {
    const h = ang + d;
    if (petFree(a, a.x + Math.cos(h) * look, a.y + Math.sin(h) * look)
      && petFree(a, a.x + Math.cos(h) * look * 0.5, a.y + Math.sin(h) * look * 0.5)) return h;
  }
  return null;
}
// el punto libre más cercano, en anillos de medio metro hasta `maxM`: para quien quedó fuera de su suelo
function nearestFree(a, maxM = 4) {
  const ppm = W.PX_PER_M;
  for (let r = 0.5; r <= maxM; r += 0.5) {
    const n = Math.ceil(r * 8);
    for (let i = 0; i < n; i++) {
      const h = (i / n) * Math.PI * 2, x = a.x + Math.cos(h) * r * ppm, y = a.y + Math.sin(h) * r * ppm;
      if (petFree(a, x, y)) return { x, y };
    }
  }
  return null;
}
export function updateAnimals(dt) {
  const ppm = W.PX_PER_M;
  for (const a of animals) {
    a.cruise ??= MOTION.walkMS[a.cat ? "cat" : "dog"] * (1 + (Math.random() - 0.5) * 2 * MOTION.varyK);
    a.goal ??= a.ang;
    a.v = Math.max(0, a.v || 0);
    // FUERA DE SU SUELO (lo empujó la gente, nació al borde, el suelo cambió debajo con la temporada): camina derecho
    // al punto libre más cercano, sin preguntar en el camino. Si no hay ninguno cerca, se recicla
    if (!a.home && !petFree(a, a.x, a.y)) {
      const to = nearestFree(a);
      if (!to) { a.dead = true; continue; }
      a.home = to;
    }
    if (a.home) {
      const dx = a.home.x - a.x, dy = a.home.y - a.y, d = Math.hypot(dx, dy), step = a.cruise * ppm * dt;
      a.ang = Math.atan2(dy, dx); a.goal = a.ang; a.pause = 0;
      a.v = a.cruise * ppm;
      if (d <= step) { a.x = a.home.x; a.y = a.home.y; a.home = null; }
      else { a.x += dx / d * step; a.y += dy / d * step; }
      a.ph = (a.ph || 0) + Math.min(d, step) / (MOTION.strideM * ppm);
      continue;
    }
    if (a.pause > 0) {
      a.pause -= dt;
      a.v = Math.max(0, a.v - MOTION.accelMS2 * ppm * dt);
    } else {
      // el rumbo deseado vaga despacio; el cuerpo lo sigue a lo sumo `turnDegS`
      if (!(a.turning > 0)) a.goal += (Math.random() - 0.5) * 2 * WANDER * dt;
      let d = Math.atan2(Math.sin(a.goal - a.ang), Math.cos(a.goal - a.ang));
      a.ang += Math.max(-TURN * dt, Math.min(TURN * dt, d));
      a.turning = Math.max(0, (a.turning || 0) - dt);
      // dobla más despacio de lo que camina: en una vuelta cerrada baja el paso
      const target = a.cruise * ppm * (0.45 + 0.55 * Math.max(0, Math.cos(d)));
      a.v += Math.max(-MOTION.accelMS2 * ppm * dt, Math.min(MOTION.accelMS2 * ppm * dt, target - a.v));
      // se echa, en promedio, cada `pauseEveryS` segundos de caminata
      if (Math.random() < dt / MOTION.pauseEveryS) a.pause = petPause(a);
    }
    // MIRA ADELANTE, no sólo el paso de este cuadro: al ver el borde a `LOOK_M` escoge UNA vez el rumbo libre más
    // parecido y lo sostiene mientras gira. Antes sorteaba otro cada cuadro que tocaba el borde y frenaba a la mitad
    // cada vez, así que en una esquina o en la orilla de una isla quedaba temblando quieto, pegado
    const look = LOOK_M * ppm;
    if (!(a.turning > 0) && !petFree(a, a.x + Math.cos(a.ang) * look, a.y + Math.sin(a.ang) * look)) {
      const h = freeHeading(a, a.ang);
      if (h !== null) { a.goal = h; a.turning = Math.abs(Math.atan2(Math.sin(h - a.ang), Math.cos(h - a.ang))) / TURN + 0.3; }
    }
    if (a.v <= 0.01) continue;
    const step = a.v * dt, nx = a.x + Math.cos(a.ang) * step, ny = a.y + Math.sin(a.ang) * step;
    if (petFree(a, nx, ny)) {
      a.x = nx; a.y = ny;
      a.ph = (a.ph || 0) + step / (MOTION.strideM * ppm);
      a.stuck = 0;
    } else {
      // el borde a un paso: se queda donde está y gira en el sitio hacia lo libre
      a.v *= 0.5;
      a.stuck = (a.stuck || 0) + dt;
      if (!(a.turning > 0)) {
        const h = freeHeading(a, a.ang);
        if (h !== null) { a.goal = h; a.turning = 0.6; }
      }
      // encajonado de verdad: lejos de la vista se recicla; a la vista, busca el punto libre más cercano
      if (a.stuck > 4) {
        a.stuck = 0;
        const to = nearestFree({ ...a, x: a.x + Math.cos(a.ang + Math.PI) * ppm, y: a.y + Math.sin(a.ang + Math.PI) * ppm });
        if (to) a.home = to; else a.dead = true;
      }
    }
  }
}

// Mode-start hooks: clear the pools; maintainStreaming refills them near the
// camera on the first frames. Kept as named exports so modes.js/index.js don't
// need to change their call sites.
export function spawnTraffic() { traffic.length = 0; trains.length = 0; }
export function spawnPedestrians() { pedestrians.length = 0; spawnAmbient(); }
export function spawnAmbient() {
  parked.length = 0;
  const routes = new Map(
    W.EDITOR_FEATURES
      .filter((feature) => feature.type === "route" && feature.geometry?.kind === "line")
      .map((feature) => [feature.id, feature.geometry.points]),
  );
  for (const feature of W.EDITOR_FEATURES) {
    if (feature.type !== "placed-vehicle" || feature.geometry?.kind !== "point") continue;
    const properties = feature.properties || {};
    const vehicle = VEHICLES[properties.vehicleKey] || VEHICLES.scooter;
    const record = {
      editorId: feature.id,
      persistent: true,
      x: feature.geometry.point[0],
      y: feature.geometry.point[1],
      ang: (Number(properties.angle) || 0) * Math.PI / 180,
      color: feature.style?.color || vehicle.color,
      roof: vehicle.roof,
      w: vehicle.w,
      h: vehicle.h,
      kind: vehicle.kind,
      vehicleKey: properties.vehicleKey || "scooter",
    };
    if (properties.vehicleBehavior === "traffic" && routes.has(properties.routeId)) {
      const route = routes.get(properties.routeId);
      traffic.push({
        ...record,
        x: route[0][0],
        y: route[0][1],
        v: Number(properties.speed) || Math.min(vehicle.top, 90),
        editorRoute: route,
        routeIndex: 1,
        routeLoop: properties.routeLoop !== false,
      });
    } else {
      parked.push({ ...record, parked: true });
    }
  }
  // LOS ESTACIONADOS DEL MUNDO: los carros de un parqueo autorado —el del Palacio Municipal, `content/world/centro.json →
  // parking`—, quietos en su cajón como los que pone el editor
  for (const place of W.CENTRO?.places || []) for (const car of place.parked || []) parked.push({ ...car, persistent: true, parked: true });
  for (const feature of W.NPCS || []) {
    const properties = feature.properties || {};
    const type = npcType(properties.npcType || "resident");
    // WHERE IT MAY STAND, checked once more at spawn. The build already refused
    // an impossible placement, but the world can be rebuilt under an authored
    // point — a cuadra becomes water, a parcel changes use — and a swimmer
    // standing on asphalt is worse than one who never appeared.
    const [x0, y0] = feature.geometry.point;
    const standing = npcMayStand(type.id, W.surfaceAt(x0, y0), properties.host);
    if (!standing.ok) continue;
    // The MOVEMENT is the type's; the feature may still say "this particular
    // one is standing still" by choosing the stationary movement itself.
    const movement = properties.npcMovement || type.movement || "stationary";
    const route = routes.get(properties.routeId);
    const npc = {
      editorId: feature.id,
      persistent: true,
      x: x0,
      y: y0,
      ang: (Number(properties.angle) || 0) * Math.PI / 180,
      v: movement === "stationary" ? 0 : Number(properties.speed) || npcSpeed(type.id),
      hue: Number(properties.hue) || 28,
      ph: Math.random() * Math.PI * 2,
      // WHERE IT MAY WANDER is where it may STAND: the type's surface hosts,
      // so a vecino placed on the acera cannot drift into the road.
      cls: Array.isArray(properties.surfaceClasses) ? properties.surfaceClasses : npcSurfaceClasses(type.id),
      editorNpc: true,
      npcType: type.id,
      drawStyle: properties.drawStyle || type.art || "person",
      color: feature.style?.color || properties.color || "#e85d75",
      scale: Number(properties.scale) || 1,
      stationary: movement === "stationary",
    };
    if (movement === "route" && route?.length >= 2) {
      npc.x = route[0][0]; npc.y = route[0][1];
      npc.editorRoute = route;
      npc.routeIndex = 1;
      npc.routeLoop = properties.routeLoop !== false;
    }
    pedestrians.push(npc);
  }
  vendors.length = 0;
  animals.length = 0;
}
export function spawnGulls() { gulls.length = gullFlocks.length = 0; state.gullRaid = null; }
export function spawnBoats() { boats.length = 0; }
