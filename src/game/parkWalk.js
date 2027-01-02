import MATERIALS from "../assets/materials.json" with { type: "json" };
import { deckRise, inIslet } from "../domain/feriaDeck.js";
import { attractionContact, contactR } from "./attractionContact.js";
import { followRhythm, onDanceFloor } from "./rave.js";
import { stageBeat } from "./stageMusic.js";
import { advanceLift } from "./stairLifts.js";
import { discover, isleCameraClear, isleFloor, isleFooting, isleRise, isletFooting, onIsle, stairHeading, wellSteps } from "./isleWalk.js";
import { celebrating } from "./newYear.js";
import { bodyRoom, pushing, squeezed } from "./makeWay.js";
import { standsIn, stepAround } from "../domain/feriaPosts.js";
import { dropFaroPlay, faroSolid, updateFaroPlay } from "./faroPlay.js";
import { FARO_DESTINATION, faroCameraClear, faroDistanceM, faroFooting } from "./faroWalk.js";
import { stairFrame, tankCameraClear, tankFooting, towerFloor, towerSteps } from "./towerWalk.js";
import { parkObstacle } from "./parkObstacles.js";
import { onPromenade } from "./strollers.js";
import { roomFor } from "./isleLife.js";
import { dropFeriaVisit, lookFromRide, updateFeriaVisit } from "./feriaVisit.js";
import { followTrail } from "./trailWalk.js";
import { updateBell, updateVisit, boardwalkFloor, railBlocked, parade, lighting } from "./villa.js";
import { WORLD2D as W } from "../world2d/index.js";
import { EXPLORE_REALM, GAME_MODE, VEHICLE_KIND } from "../domain/vocabulary.generated.js";
import { state, parked, pedestrians, traffic } from "./state.js";
import { input, keys, pad } from "./input.js";
import { SURFACE } from "./surfaces.js";
import { activeNativity, seasonSolids, offset, villa } from "../content/seasons.js";
import { NATIVITY, nativityBlocked, nativityHeight } from "../domain/nativity.js";
import { reliefAt } from "../render/centroRelief.js";
import { t } from "../i18n/index.js";
import SIM from "../content/simulation.json" with { type: "json" };
import EFFECTS from "../assets/effects.json" with { type: "json" };
import { dressForVilla } from "../avatar/holiday.js";
import { TUNING, FREE_K, isPhrase, advanceGait, newGait, modelFor, hipRows, statureOf } from "../avatar/index.js";

//: el parque que se recorre a pie: `W.CENTRO.places`, por su id
export const PARK_DESTINATION = "mora";
const park = W.CENTRO?.places.find((place) => place.id === PARK_DESTINATION);
//: EL CAMPO FERIAL también se recorre a pie: por el tablado, sin atravesar los juegos ni la baranda
const feria = W.FERIA?.[0];
export const FERIA_DESTINATION = "feria";
const ppm = W.PX_PER_M;
/** El lugar que se está recorriendo, o el que se ofrece: `mora` o `feria`. */
const here = () => state.parkWalk?.place ?? state.parkPlace;
/** ¿Se puede pisar (x, y) en el lugar que toca? */
const footing = (x, y, clear = false) => { const at = here(); return at === FERIA_DESTINATION ? feriaFooting(x, y, clear) : at === FARO_DESTINATION ? faroGround(x, y, clear) : parkFooting(x, y, clear); };
const faroGround = (x, y, clear) => faroFooting(x, y, feetZ() ?? groundAt(x, y), ON_FOOT.bodyRadiusM, inChair()) && !W.buildingsNear(x, y).some((b) => inPolygon(x, y, b.pts)) && !(groundAt(x, y) + 2 > (feetZ() ?? 0) && faroSolid(x, y, ON_FOOT.bodyRadiusM * 0.6)) && !seasonSolids(x, y, bodyPx).length && (!clear || clearOfOthers(x, y));
/** La copia de cada lugar: `park.walk`, y `park.walk.feria` en la feria. */
export const placeCopy = (key) => [FERIA_DESTINATION, FARO_DESTINATION].includes(here()) ? `${key}.${here()}` : key;
const margin = 16 * ppm;
const approach = 2.6 * ppm;
//: el ritmo con que se normaliza la cadencia del paso (la animación; las velocidades son de `onFoot`)
const gaitPace = 2.2 * ppm;
//: las perillas de bajarse (`simulation.json → onFoot`), en METROS y METROS POR SEGUNDO
const ON_FOOT = SIM.onFoot;
const stopPx = ON_FOOT.stopSpeedMS * ppm;
const bodyPx = ON_FOOT.bodyRadiusM * ppm;
//: hasta dónde llega la perilla, en radios del recorrido interior: el borde es 1 y el aro de correr, esto
export const STICK_MAX = 1 + ON_FOOT.stickRunK / ON_FOOT.stickInnerK;
const WALK_CAM = EFFECTS.view3d.cameras.walk, ENTRANCE = EFFECTS.view3d.cameras.entrance;
const approachRate = (dt, rate) => 1 - Math.exp(-dt * rate);
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const mix = (a, b, n) => a + (b - a) * n;
//: la cadera del caminante, en metros: su personaje a la estatura de la cámara a pie (`TUNING.gait.scale` del paquete)
const HIP_M = TUNING.gait.scale.walkTopM * TUNING.gait.scale.hipK;
/** La cadera de TU personaje (alto, zancada larga; bajo, corta), en cuanto su modelo está tallado. */
function walkerHipM() {
  const carved = state.player?.avatar && modelFor(state.player.avatar);
  return carved ? hipRows(carved) / carved.crown * TUNING.gait.scale.walkTopM * statureOf(state.player.avatar) : HIP_M;
}
/** De los pies a lo más alto del pelo o del sombrero, en metros: lo que la cámara a pie tiene que encuadrar. */
export function walkerTopM() {
  const A = dressForVilla(state.player?.avatar, state.progress?.holiday?.gear), carved = A && modelFor(A), topM = TUNING.gait.scale.walkTopM;
  return (carved ? carved.tall / carved.crown * topM * statureOf(A) : topM) * (A?.wheelchair?.enabled ? 0.78 : 1);
}
const REACH = new WeakMap();
/** A cuántos metros de su centro llega tu personaje, con el pelo, la contextura y lo que lleva puesto: de ahí para adentro la cámara no lo ve. */
export function walkerReachM() {
  const A = dressForVilla(state.player?.avatar, state.progress?.holiday?.gear), carved = A && modelFor(A), cellM = carved ? TUNING.gait.scale.walkTopM * statureOf(A) / carved.crown : 0;
  if (!carved?.positions) return 0.7;
  if (!REACH.has(carved)) { let r = 0; for (let i = 0; i < carved.positions.length; i += 3) r = Math.max(r, Math.hypot(carved.positions[i], carved.positions[i + 2])); REACH.set(carved, r); }
  return REACH.get(carved) * cellM;
}
const smooth = (n) => n * n * (3 - 2 * n);
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const groundAt = (x, y) => W.groundZAt(x, y) + reliefAt(x, y) + deckRise(x, y);

function nativityLocal(x, y, scene) {
  const dx = (x - scene.x) / ppm, dy = (y - scene.y) / ppm;
  const c = Math.cos(scene.angle), s = Math.sin(scene.angle);
  return { u: dx * c + dy * s, v: dy * c - dx * s, c, s };
}

//: a qué alto absoluto tiene los pies quien camina: en la isla, un mismo punto puede tener varios pisos
const feetZ = () => { const w = state.parkWalk; return w?.isleZ ?? w?.towerZ ?? (w ? groundAt(w.actor.x, w.actor.y) + (w.footHeightM || 0) : undefined); };

export function parkWalkFloor(x, y, z = feetZ()) {
  const isle = isleFloor(x, y, z);
  if (isle !== null) return isle;
  const tower = towerFloor(x, y, z);
  if (tower !== null) return tower;
  const deck = boardwalkFloor(x, y);
  if (deck !== null) return deck;
  const ground = groundAt(x, y), scene = activeNativity();
  if (!scene || Math.hypot(x - scene.x, y - scene.y) > ppm * 18) return ground;
  const { u, v, c, s } = nativityLocal(x, y, scene);
  const base = groundAt(scene.x, scene.y);
  const end = NATIVITY.entry.front * ppm;
  const foot = nativityHeight(u, v, groundAt(scene.x - s * end, scene.y + c * end) - base);
  return foot === null ? ground : Math.max(ground, base + foot);
}

// Tiempo, salida longitudinal, altura al pasar el asiento y cadencia del paso.
const exits = {
  bici: { time: 1.42, forward: -0.85, lift: 0.34, swing: 0.66 },
  chopper: { time: 1.46, forward: -0.8, lift: 0.36, swing: 0.7 },
  scooter: { time: 1.56, forward: -0.45, lift: 0.48, swing: 0.82 },
  tuktuk: { time: 1.62, forward: 0.08, lift: 0.18, swing: 0.52 },
  cart: { time: 1.6, forward: 1.3, lift: 0.18, swing: 0.5 },
  pickup: { time: 1.8, forward: 0.05, lift: 0.24, swing: 0.54 },
  jeep: { time: 1.75, forward: 0.2, lift: 0.32, swing: 0.56 },
  turbo: { time: 1.5, forward: -0.32, lift: 0.44, swing: 0.7 },
};

export function inParkVisit(x, y) {
  return !!park && x >= park.x0 - margin && x <= park.x1 + margin && y >= park.y0 - margin && y <= park.y1 + margin;
}

function inPolygon(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const wallGap = 1.7;
//: ¿(x, y) está en la boca de un portón? Ahí no hay cerca ni césped: el pie de su murete es tierra, y sin esto el
//: portón abierto del Antiguo Palacio era una pared más
const atGate = (x, y, k = 0.5) => (park.fences ?? []).some((fence) =>
  fence.gates?.some((gate) => Math.hypot(x - gate.x, y - gate.y) < gate.w * k));
function nearFence(x, y) {
  for (const fence of park.fences ?? []) {
    if (fence.gates?.some((gate) => Math.hypot(x - gate.x, y - gate.y) < gate.w * 0.32)) continue;
    const ring = fence.pts;
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const dx = ring[i] - ring[j], dy = ring[i + 1] - ring[j + 1];
      const fraction = clamp(((x - ring[j]) * dx + (y - ring[j + 1]) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      if (Math.hypot(x - ring[j] - fraction * dx, y - ring[j + 1] - fraction * dy) < wallGap) return true;
    }
  }
  return false;
}

// EL VEHÍCULO ESTACIONADO CHOCA CON EL TAMAÑO CON QUE SE DIBUJA. A pie la cámara es libre y el vehículo toma sus
// proporciones de verdad (`realM` × `FREE_K`, `entities.js → paintPlayer3d`); la caja de choque seguía
// siendo la del arte de juego —la bici bloqueaba ±2,9 × ±1,9 m dibujada en ±1,6 × ±0,54—, y el peatón se
// frenaba contra aire al pasarle por al lado.
function parkedHalfExtents() {
  const veh = state.veh, pad = (inChair() ? 0.87 : 0.68) * ppm;
  if (!veh.realM) return [veh.w * 0.45, veh.h * 0.46];
  const K = FREE_K;
  return [veh.realM[0] * K / 2 * ppm + pad, veh.realM[1] * K / 2 * ppm + pad];
}

export function parkFooting(x, y, keepClearOfVehicle = false) {
  if (!inParkVisit(x, y) || !W.tileResident(x, y)) return false;
  const tank = tankFooting(x, y, feetZ() ?? groundAt(x, y), ON_FOOT.bodyRadiusM, inChair()); if (tank !== undefined) return tank && (!keepClearOfVehicle || clearOfOthers(x, y));
  const surface = W.surfaceAt(x, y);
  if (surface === SURFACE.WATER || (surface === SURFACE.LAND && !inPolygon(x, y, park.own))) return false;
  if (W.buildingsNear(x, y).some((building) => inPolygon(x, y, building.pts))) return false;
  if (railBlocked(x, y, ON_FOOT.bodyRadiusM)) return false;
  if (parkObstacle(park, x, y, bodyPx + (inChair() ? 0.32 : 0.18) * ppm) || nearFence(x, y)) return false;
  const scene = activeNativity();
  if (scene) {
    const { u, v } = nativityLocal(x, y, scene);
    if (nativityBlocked(u, v, ON_FOOT.bodyRadiusM)) return false;
  }
  // EL CÉSPED SE RODEA; LA ACERA NO. `mora.own` va de eje a eje de calle, así que adentro caen también sus aceras,
  // media calzada y el adoquín de las bocas. Preguntar «¿es sendero?» a todo eso cerraba la acera alrededor del
  // parque y la explanada del Antiguo Palacio por fuera de su portón. Sólo la tierra (el césped) pide sendero
  if (surface === SURFACE.LAND && inPolygon(x, y, park.own) && !onPromenade(park, x, y) && boardwalkFloor(x, y) === null
      && !atGate(x, y)) {
    if (!scene) return false;
    const { u, v } = nativityLocal(x, y, scene);
    if (nativityHeight(u, v, 0) === null) return false;
  }
  // el árbol de Navidad (y lo que la temporada ponga sólido): ni el pie ni el cuerpo adentro de la copa
  if (seasonSolids(x, y, bodyPx).length) return false;
  return !keepClearOfVehicle || clearOfOthers(x, y);
}

// ni encima de otra persona ni adentro del vehículo que dejaste estacionado
function clearOfOthers(x, y) {
  if (crowded(x, y, state.parkWalk?.actor, bodyRoom(state.parkWalk, inChair()) * ppm)) return false;
  if (state.parkWalk?.direct) return true;
  const p = state.p, c = Math.cos(p.a), s = Math.sin(p.a), dx = x - p.x, dy = y - p.y, [hl, hw] = parkedHalfExtents();
  return Math.abs(dx * c + dy * s) >= hl || Math.abs(dy * c - dx * s) >= hw;
}

// a cuántos px está (x, y) del segmento a→b
function segmentPx(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, f = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(x - ax - f * dx, y - ay - f * dy);
}
const RAIL = MATERIALS.feria.deck.rail3d;
// LA BARANDA DEL TABLADO: el borde del campo, abierto en la boca de la entrada, y los dos costados de la rampa — la misma
// que se dibuja (`attractions.js → drawFeriaRail3d`)
function nearFeriaRail(x, y) {
  // la baranda va `insetM` adentro del canto, y el cuerpo se queda a `railGapM` de ella
  const gate = feria.entrance, gap = ON_FOOT.railGapM * ppm, reach = gap + RAIL.insetM * ppm;
  if (gate) {
    const tx = Math.cos(feria.ang || 0), ty = Math.sin(feria.ang || 0), [sx, sy] = feria.sea || [0, 1], len = gate.len * 0.7;
    for (const e of [-1, 1]) {
      const ax = gate.x + tx * e * gate.w / 2, ay = gate.y + ty * e * gate.w / 2;
      if (segmentPx(x, y, ax, ay, ax - sx * len, ay - sy * len) < gap) return true;
    }
    if (Math.abs((x - gate.x) * tx + (y - gate.y) * ty) < gate.w / 2 - gap) {
      if (Math.abs((x - gate.x) * sx + (y - gate.y) * sy) < 6 * ppm) return false;
    }
  }
  // cada boca del islote: entre sus dos postes se pasa derecho, de un lado al otro del canto
  if (feria.mouths?.some((m) => Math.abs(x - m.x) < m.w / 2 + ppm * 0.3 - bodyPx && Math.abs(y - m.y) < reach + ppm)) return false;
  return feria.polys.some((ring) => {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) if (segmentPx(x, y, ring[j], ring[j + 1], ring[i], ring[i + 1]) < reach) return true;
    return false;
  });
}
/** El alto de los pies de quien camina. */
export const parkWalkFeet = () => feetZ();
const nearFeria = (x, y) => !!feria && x >= feria.x0 - margin && x <= feria.x1 + margin && y >= feria.y0 - margin - feria.entrance.len && y <= feria.y1 + margin;

/** A cuánto de un poste, de una torre de parlantes o de una pata (`domain/feriaPosts.js`) queda el centro de quien camina (px). */
const postGap = () => bodyPx + (inChair() ? 0.3 * ppm : 0);
export function feriaFooting(x, y, keepClearOfVehicle = false) {
  const z = feetZ() ?? groundAt(x, y), isle = isleFooting(x, y, z, ON_FOOT.bodyRadiusM);
  // de un puente de la isla que pasa por encima del tablado no se salta
  if (isle === undefined && state.parkWalk?.isleZ != null && z - groundAt(x, y) > 1.2) return false;
  if (isle !== undefined) return isle && (!keepClearOfVehicle || clearOfOthers(x, y));
  if (!nearFeria(x, y) || !W.tileResident(x, y)) return false;
  const surface = W.surfaceAt(x, y);
  if ((surface === SURFACE.WATER || surface === SURFACE.LAND) && !inIslet(feria, x, y)) return false;
  if (W.buildingsNear(x, y).some((building) => inPolygon(x, y, building.pts))) return false;
  const at = { x, y }, body = bodyPx + (inChair() ? 0.32 : 0.12) * ppm;
  if ((W.ATTRACTIONS || []).some((A) => attractionContact(A, at, body, ppm)) || standsIn(feria, W.ATTRACTIONS, x, y, postGap()) || nearFeriaRail(x, y) || !isletFooting(x, y, ON_FOOT.bodyRadiusM)) return false;
  return !keepClearOfVehicle || clearOfOthers(x, y);
}

const tallStructures = park?.structures.flatMap(({ tiers }) => tiers.filter((tier) =>
  !tier.facet && tier.pts && tier.z1 > 2.4).map(({ pts }) => pts)) ?? [];
/**
 * ¿Puede estar la CÁMARA a pie en (x, y)? Sólo la tapa lo ALTO: edificios, cuerpos del parque que pasan la
 * altura del ojo, el pesebre y el árbol de la temporada. Una banca o una cerca no — el ojo va por encima, y
 * frenar la cámara contra ellas la hacía saltar al pasar al lado. `eyeZ`: a qué alto va el ojo (en la isla, el cerro lo tapa).
 */
export function parkCameraClear(x, y, eyeZ = Infinity) {
  const isle = here() === FERIA_DESTINATION ? isleCameraClear(x, y, eyeZ, feetZ()) : null;
  if (isle !== null) return isle;
  const tower = state.parkWalk && here() === FARO_DESTINATION ? faroCameraClear(x, y, eyeZ, feetZ(), state.parkWalk.actor) : null;
  if (tower !== null) return tower;
  const tank = tankCameraClear(x, y, eyeZ, state.parkWalk); if (tank !== null) return tank;
  if (!W.tileResident(x, y)) return true;
  if (W.buildingsNear(x, y).some((building) => inPolygon(x, y, building.pts))) return false;
  if (nearFeria(x, y) && ((W.ATTRACTIONS || []).some((A) => attractionContact(A, { x, y }, 0.4 * ppm, ppm)) || standsIn(feria, W.ATTRACTIONS, x, y, 0.3 * ppm, ppm))) return false;   // una torre de parlantes tapa; un poste no
  if (tallStructures.some((pts) => inPolygon(x, y, pts))) return false;
  const scene = activeNativity();
  if (scene) {
    const { u, v } = nativityLocal(x, y, scene);
    if (nativityBlocked(u, v)) return false;
  }
  return !seasonSolids(x, y, 0).length;
}

/** Metros desde (x, y) hasta el suelo del parque (`mora.own`) o del campo ferial; 0 adentro. */
export function parkDistanceM(x, y, place = PARK_DESTINATION) {
  if (place === FARO_DESTINATION) return faroDistanceM(x, y);
  const pts = place === FERIA_DESTINATION ? feria?.polys[0] : park?.own;
  if (!pts) return Infinity;
  if (inPolygon(x, y, pts)) return 0;
  let best = Infinity;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const ax = pts[j], ay = pts[j + 1], dx = pts[i] - ax, dy = pts[i + 1] - ay;
    const f = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    best = Math.min(best, Math.hypot(x - ax - f * dx, y - ay - f * dy));
  }
  return best / ppm;
}

/**
 * BAJARSE A RECORRER EL PARQUE NACE DEL MUNDO. En Recorrer ciudad, al acercarse al Parque Mora y Cañas
 * (`onFoot.offerEnterM`, con histéresis hasta `offerLeaveM`) y parado, se ofrece bajarse. La sugerencia
 * de parar sale una sola vez por partida, al ENTRAR a la zona (un flanco, como la puerta del muelle):
 * repetirla en cada vuelta a la cuadra sería un estorbo.
 *
 * El sim sólo LEVANTA la oferta; contestarla es de la UI (`ParkWalkControls`). Con un pedido encima no
 * se ofrece: a pie no corre el derretido, y bajarse sería congelar el reloj del churchill.
 */
export function maintainParkOffer(p) {
  const eligible = state.running && state.mode === GAME_MODE.EXPLORE
    && state.exploreRealm !== EXPLORE_REALM.ESTERO && !!exits[state.vehicleKey];
  if (!eligible) { state.parkZone = false; state.parkOffer = false; return; }
  const far = { [PARK_DESTINATION]: parkDistanceM(p.x, p.y), [FERIA_DESTINATION]: parkDistanceM(p.x, p.y, FERIA_DESTINATION), [FARO_DESTINATION]: faroDistanceM(p.x, p.y) };
  const place = Object.keys(far).reduce((a, b) => (far[b] < far[a] ? b : a));
  if (place !== state.parkPlace) { state.parkPlace = place; state.parkZone = false; state.parkOfferHinted = false; }
  const d = far[place], was = state.parkZone;
  state.parkZone = d <= (was ? ON_FOOT.offerLeaveM : ON_FOOT.offerEnterM);
  const stopped = Math.hypot(p.vx || 0, p.vy || 0) <= stopPx;
  if (state.parkZone && !was && !state.parkOfferHinted && (state.carrying || !stopped)) {
    state.storyTip = t(placeCopy(state.carrying ? "park.offerBusy" : "park.offer"));
    state.parkOfferHinted = true;
  }
  state.parkOffer = state.parkZone && stopped && !state.carrying;
}

export function parkWalkAvailable() {
  return !!state.parkOffer;
}

function stopVehicle() {
  Object.assign(state.p, { vx: 0, vy: 0, speed: 0, drift: 0 });
}

const space = () => (inChair() ? 1.52 : 1.22) * ppm;
// ¿Hay alguien a menos de `room` px? Con `from` (el paso de quien camina) sólo estorba aquél a quien se le acerca más: de
// los demás se está saliendo. La gente te abre paso, y si empujás su cuerpo se encoge (`makeWay.js`): nadie te encierra
function crowded(x, y, from, room = space()) {
  const overlaps = (person, radius) => {
    const d = (person.x - x) ** 2 + (person.y - y) ** 2;
    return d < radius ** 2 && (!from || d <= (person.x - from.x) ** 2 + (person.y - from.y) ** 2);
  };
  if (here() === FARO_DESTINATION && celebrating().some(pe => overlaps(pe, room))) return true;   // los que celebran el Año Nuevo
  return pedestrians.some(pe => !pe.dead && !pe.swim && !pe.hidden && overlaps(pe, pe.trek ? (from ? squeezed(state.parkWalk, roomFor(pe)) : roomFor(pe)) * ppm : room))   // por un sendero de la isla se pasa de lado
    || (parade.path.length > 1 && overlaps(parade, room + 0.35 * ppm));
}

// Se usa la misma escala que paintPlayer3d con la cámara a pie.
function parkingSpots() {
  const car = state.p, veh = state.veh, driver = veh.driver;
  const c = Math.cos(car.a), s = Math.sin(car.a);
  const at = (u, v) => ({ x: car.x + u * c - v * s, y: car.y + u * s + v * c });
  const animation = exits[state.vehicleKey];
  const hl = veh.realM ? veh.realM[0] * FREE_K * ppm / 2 : veh.w / 2;
  const hw = veh.realM ? veh.realM[1] * FREE_K * ppm / 2 : veh.h / 2;
  const seat = at((driver?.at?.[0] ?? 0) * hl, (driver?.at?.[1] ?? 0) * hw);
  const steps = [-1, 1].map(side => ({
    side, facing: car.a + side * Math.PI / 2,
    step: at(animation.forward * ppm, side * (hw + (inChair() ? 1.35 : 1.02) * ppm)),
  }));
  return { seat, animation, steps };
}

// Sendero entre el taller y el correo, mirando a la campana y al tanque.
export async function villaEntrance() {
  const bell = villa()?.fixtures.find(item => item.kind === "villa-bell");
  if (!bell) return null;
  await W.ready(bell.x, bell.y, 1600, 1400);
  if (!villa()) return null;
  for (const v of [15, 14, 17, 12]) for (const u of [-1.8, -3.3, 0, 1.4]) {
    const { x, y } = offset(bell, u, v);
    if (parkFooting(x, y) && !crowded(x, y)) return { x, y, angle: Math.atan2(bell.y-y, bell.x-x) };
  }
  return null;
}

/** La entrada de la feria: unos pasos adentro de la rampa, mirando a la tarima del DJ. */
export async function feriaEntrance() {
  if (!feria) return null;
  const g = feria.entrance, dj = (W.ATTRACTIONS || []).find((A) => A.kind === "dj");
  await W.ready(g.x, g.y, 1600, 1400);
  state.parkPlace = FERIA_DESTINATION;   // `crowded` y el pie preguntan por este lugar
  for (const v of [12, 9, 16, 20]) for (const u of [0, -2, 2, -4, 4]) {
    const x = g.x + u * ppm, y = g.y + v * ppm;
    if (feriaFooting(x, y) && !crowded(x, y)) return { x, y, angle: dj ? Math.atan2(dj.y - y, dj.x - x) : Math.PI / 2 };
  }
  return null;
}

/** La fiesta de la playa del Faro: a un lado de la torre, mirando al año en luces. */
export async function faroEntrance() {
  const f = W.landmarkById("faro"); if (!f) return null;
  await W.ready(f.x, f.y, 1600, 1400);
  state.parkPlace = FARO_DESTINATION;
  for (const [u, v] of [[-7.5, 15], [-6, 16.5], [-4, 15], [-7.5, -15], [-4, -15], [2, 14]]) {
    const x = f.x + u * ppm, y = f.y + v * ppm;
    if (faroGround(x, y) && !crowded(x, y)) return { x, y, angle: Math.atan2(f.y - y, f.x - 9 * ppm - x) };
  }
  return null;
}

/**
 * HISTORIA EMPIEZA A PIE EN LA EXPLANADA DEL FARO, y el vehículo lo espera parqueado en la calle, arrimado a su acera: se camina
 * hasta él y se sube como siempre. Sin dónde parquearlo, se sigue a pie y se escoge vehículo desde la pausa.
 */
export function parkNearFaro() {
  const walk = state.parkWalk, f = W.landmarkById("faro"), veh = state.veh, animation = exits[state.vehicleKey];
  if (!walk?.direct || !f || !veh || !animation) return false;
  const half = (veh.realM ? veh.realM[1] * FREE_K : veh.h / ppm) / 2, was = { ...state.p };
  const asphalt = (x, y) => W.surfaceAt(x, y) === SURFACE.ROAD;
  const run = (x, y, a, top) => { let d = 0; while (d < top && asphalt(x + Math.cos(a) * (d + 0.25) * ppm, y + Math.sin(a) * (d + 0.25) * ppm)) d += 0.25; return d; };
  const spots = [];
  for (let u = 14; u <= 44; u += 0.75) for (let v = -32; v <= 32; v += 1.5) {
    const x = f.x + u * ppm, y = f.y + v * ppm;
    if (asphalt(x, y)) spots.push({ x, y, d: Math.hypot(x - walk.actor.x, y - walk.actor.y) });
  }
  for (const { x, y } of spots.sort((a, b) => a.d - b.d)) {
    // a lo largo de la calle: el rumbo con más asfalto libre para los dos lados
    let a = 0, best = 0;
    for (let i = 0; i < 24; i++) { const k = i * Math.PI / 24, free = Math.min(run(x, y, k, 9), run(x, y, k + Math.PI, 9)); if (free > best) { best = free; a = k; } }
    if (best < 6) continue;
    for (const ang of [a, a + Math.PI]) {
      const kerb = run(x, y, ang + Math.PI / 2, 6);      // la acera, a la derecha de quien maneja
      if (kerb < half + 0.2 || kerb > half + 1) continue;
      if ([...traffic, ...parked].some((c) => !c.dead && Math.hypot(c.x - x, c.y - y) < 7 * ppm)) continue;
      Object.assign(state.p, { x, y, a: ang, vx: 0, vy: 0, speed: 0, drift: 0 });
      const { seat, steps } = parkingSpots(), door = steps.find((p) => p.side === 1);
      if (!doorClear(seat, door.step)) continue;
      Object.assign(walk, { direct: false, seat, step: door.step, side: 1, animation, facing: door.facing, driveView: { x, y } });
      return true;
    }
  }
  state.p = was;
  return false;
}

/** Entrar directo a pie, sin vehículo: a la villa, a la feria o al Faro (`place`). */
export function startDirectWalk({ place = PARK_DESTINATION, intro = null } = {}) {
  const { x, y, a } = state.p;
  state.storyTip = null;
  state.parkPlace = place;
  state.parkWalk = {
    place, direct: true, phase: "walking", progress: 1, actor: { x, y, ang: a, ph: 0 },
    footHeightM: parkWalkFloor(x,y) - groundAt(x,y), stride: 0, gait: 0, vx: 0, vy: 0, gaitState: newGait(),
    cameraFacing: a, cameraPitch: 0.16, lookYaw: a, lookPitch: 0.16,
    ...(ENTRANCE[intro] ? { intro: { elapsed: 0, duration: ENTRANCE[intro].durationS, ...ENTRANCE[intro] } } : {}),
  };
}

export function beginParkWalk() {
  if (!parkWalkAvailable() || state.paused || state.parkWalk || Math.hypot(state.p.vx || 0, state.p.vy || 0) > stopPx) return false;
  const car = state.p, { seat, animation, steps } = parkingSpots();
  for (const { side, step } of steps) {
    if (!doorClear(seat, step)) continue;
    // Mirar a lo largo del carro por el lado más próximo al norte de la
    // pantalla. Quien se baja puede girarse sin arrastrar la cámara.
    const north = -Math.PI / 2 - (state.cam.rot || 0);
    const yaw = car.a + (Math.cos(car.a - north) < 0 ? Math.PI : 0);
    stopVehicle();
    state.storyTip = null;
    state.parkWalk = {
      place: here(), phase: "leaving", progress: 0, actor: { ...seat, ang: car.a, ph: 0 },
      driveView: { x: state.cam.x, y: state.cam.y },
      seat, step, side, animation, facing: car.a + side * Math.PI / 2,
      footHeightM: 0, stride: 0, gait: 0, vx: 0, vy: 0, gaitState: newGait(),
      cameraFacing: yaw, cameraPitch: 0.33, lookYaw: yaw, lookPitch: 0.33,
    };
    return true;
  }
  return false;
}

// También debe estar libre el espacio entre el estribo y el último paso.
// Dentro del radio de choque del propio carro sólo se comprueba el entorno.
function doorClear(seat, step) {
  if (!footing(step.x, step.y, true)) return false;
  const length = Math.hypot(step.x - seat.x, step.y - seat.y) / ppm;
  for (let d = .15; d < Math.min(length, inChair() ? 1.35 : 1.02); d += .15) {
    const x = mix(step.x, seat.x, d / length), y = mix(step.y, seat.y, d / length);
    if (!footing(x, y) || crowded(x, y, state.parkWalk?.actor, bodyRoom(null, inChair()) * ppm)) return false;
  }
  return true;
}

function boardingSide() {
  const walk = state.parkWalk;
  if (walk?.phase !== "walking" || walk.direct || walk.play || walk.visit || walk.photo || walk.library) return null;
  const { actor } = walk, car = state.p;
  const lateral = (actor.y - car.y) * Math.cos(car.a) - (actor.x - car.x) * Math.sin(car.a);
  const candidate = parkingSpots().steps.find(p => p.side * lateral > 0);
  if (!candidate) return null;
  const { step } = candidate;
  const d = Math.hypot(step.x - actor.x, step.y - actor.y);
  if (d > approach || !doorClear(walk.seat, step)) return null;
  // No atravesar una esquina del vehículo, un poste o a una persona para alcanzar la puerta.
  const count = Math.max(1, Math.ceil(d / (0.2 * ppm)));
  for (let i = 1; i <= count; i++) {
    if (!footing(mix(actor.x, step.x, i / count), mix(actor.y, step.y, i / count), true)) return null;
  }
  return candidate;
}
export function parkWalkNearVehicle() { return !!boardingSide(); }

export function returnToParkVehicle() {
  const walk = state.parkWalk, door = boardingSide();
  if (state.paused || !door) return false;
  Object.assign(walk, door);
  walk.phase = "boarding";
  walk.doorTurn = null;
  walk.start = { ...walk.actor };
  walk.progress = 1;
  const d = Math.hypot(door.step.x - walk.actor.x, door.step.y - walk.actor.y);
  if (d > .05 * ppm) walk.approach = { elapsed: 0, duration: d / gaitPace };
  return true;
}

// BAILAR EN LA PISTA DE LA TARIMA: el botón sale al pisarla; se baila en el puesto, al compás de los parlantes, y al moverse se
// sigue caminando. Los pasos son los del público (`simulation.json → crowds.feriaAudience.dances`)
const AU = SIM.crowds.feriaAudience, STEPS = [...new Set(AU.dances)], PARTY = SIM.newYearShow.djParty;
/** Los pasos que hay para bailar lo que suena: los del ritmo de la canción; el set de siempre de Urtech no tiene. */
const stepsOf = (rhythm) => (rhythm ? (PARTY.rhythms[rhythm] || PARTY.rhythms.cumbia).you : STEPS);
/** ¿Se le ofrece bailar a quien camina? */
export function danceOffer(walk) {
  if (walk?.phase !== "walking" || walk.place !== FERIA_DESTINATION || walk.visit || walk.photo || walk.library || walk.isleZ != null) return false;
  const { x, y } = walk.actor;
  return (W.ATTRACTIONS || []).some((A) => A.kind === "dj" && onDanceFloor({ x: A.x, y: A.y, ang: A.ang || 0 }, contactR(A), AU, x, y));
}
/** Se pone a bailar, o cambia de paso si ya baila. */
export function dance(walk) {
  if (!danceOffer(walk)) return;
  setParkWalkStick(0, 0);
  const was = walk.dance, beat = was?.beat || { now: stageBeat().rhythm }, steps = stepsOf(beat.now), at = was ? steps.indexOf(was.arms) + 1 : 0;
  walk.dance = { arms: steps[at % steps.length], ph: was?.ph || 0, ang: was?.ang ?? walk.actor.ang, beat };
}
export function stopDancing(walk) { if (walk?.dance) { walk.actor.ang = walk.dance.ang; walk.dance = null; } }

let stick = [0, 0];
/** La perilla en radios del recorrido interior: el borde es 1, y hasta `STICK_MAX` se corre. */
export function setParkWalkStick(x, y) {
  const m = Math.hypot(x, y), k = m > STICK_MAX ? STICK_MAX / m : 1;
  stick = [x * k, y * k];
}

// La orientación y el zoom del paseo sobreviven a ambos modos de foto.
// LA FOTO SALE CON LA MISMA CÁMARA CON LA QUE SE CAMINA: abrir la cámara no cambia la vista, así que lo que está en
// pantalla es lo que se guarda. «Paisaje» es esa vista tal cual; «Retrato» voltea al personaje hacia la cámara.
export function openPhoto(walk) {
  if (walk?.phase !== "walking" || walk.visit || walk.photo || walk.library || lighting()?.view) return;
  setParkWalkStick(0, 0);
  walk.photo = { subject: false, yaw: walk.lookYaw, pitch: walk.lookPitch, angle: walk.actor.ang, zoom: state.walkZoom };
}

/** Cambia entre «Paisaje» (la vista de caminar) y «Retrato» (el personaje de frente a la cámara). */
export function framePhoto(walk, subject) {
  const p = walk.photo;
  if (!p) return;
  p.subject = subject;
  walk.actor.ang = subject ? walk.cameraFacing + Math.PI : p.angle;
  walk.cameraPitch = walk.lookPitch = subject ? 0.08 : p.pitch;
  walk.cam = null;
}

/** «Centrar cámara»: vuelve a la vista con la que se abrió la cámara. */
export function resetPhoto(walk) {
  const p = walk.photo;
  if (!p) return;
  walk.cameraFacing = walk.lookYaw = p.yaw;
  walk.cameraPitch = walk.lookPitch = p.subject ? 0.08 : p.pitch;
  walk.actor.ang = p.subject ? p.yaw + Math.PI : p.angle;
  walk.cam = null;
  state.walkZoom = p.zoom;
}

export function closePhoto(walk) {
  const p = walk.photo;
  if (!p) return;
  walk.lookYaw = walk.cameraFacing = p.yaw;
  walk.lookPitch = walk.cameraPitch = p.pitch;
  walk.actor.ang = p.angle;
  state.walkZoom = p.zoom;
  walk.cam = null;
  delete walk.photo;
}

/** El pellizco y la rueda: `factor` > 1 acerca. Vale para esta partida; el ajuste de zoom no se toca. */
export function zoomParkWalk(factor) {
  if (!Number.isFinite(factor) || factor <= 0) return;
  const zoom = (state.walkZoom || 1) * factor;
  state.walkZoom = clamp(zoom, WALK_CAM.zoomMin, WALK_CAM.zoomMax);
}

export function orbitParkWalk(dx, dy) {
  const walk = state.parkWalk;
  if (walk?.visit?.feria && !state.paused) return lookFromRide(walk.visit, dx, dy);
  if (walk?.visit || state.paused || walk?.phase !== "walking") return;
  walk.lookYaw -= dx * 0.008; walk.lookedS = 0;
  const pitch = walk.lookPitch + dy * 0.007;
  walk.lookPitch = clamp(pitch, -1.02, 1.19);
}

export function resetParkWalk() {
  if (state.parkWalk?.photo) closePhoto(state.parkWalk);
  dropFeriaVisit(state.parkWalk); dropFaroPlay(state.parkWalk);
  state.parkWalk = null;
  state.parkWalkLoading = false;
  state.parkZone = false; state.parkOffer = false; state.parkOfferHinted = false;
  state.walkZoom = 1;
  setParkWalkStick(0, 0);
}

// Un tramo del paso: el tramo entero si está libre; si no, el primero libre a lo largo del obstáculo. Un
// peldaño se sube (0,29 m); el canto de una terraza alta obliga a usar el acceso.
// de frente contra una pared no hay deslizamiento: a ±90° el peatón se iría paseando por la pared solo
const SLIDES = [0, Math.PI / 6, -Math.PI / 6, Math.PI / 3, -Math.PI / 3];
/** ¿Tu personaje va en silla de ruedas? (`profile.js` → `state.player`) */
const inChair = () => !!state.player?.avatar?.wheelchair?.enabled;

// UN CARRO ES SÓLIDO: no se lo atraviesa caminando (él, por su parte, frena: `physics.js → yieldFor`). Si uno ya
// quedó encima —se le cruzó a último momento—, se puede salir, pero no meterse más.
function inCar(x, y) {
  for (const c of traffic) {
    const dx = x - c.x, dy = y - c.y;
    if (Math.abs(dx) > 60 || Math.abs(dy) > 60) continue;
    const cos = Math.cos(c.ang), sin = Math.sin(c.ang);
    if (Math.abs(dx * cos + dy * sin) < (c.w || 24) / 2 + bodyPx && Math.abs(dy * cos - dx * sin) < (c.h || 12) / 2 + bodyPx) return true;
  }
  return false;
}

function freeStep(actor, sx, sy) {
  const floor = parkWalkFloor(actor.x, actor.y), trapped = inCar(actor.x, actor.y);
  // a pie se sube un escalón; en silla, sólo lo que una rampa sube en un tramo (`onFoot.chair.stepM`)
  const rise = Math.max(inChair() ? ON_FOOT.chair.stepM : 0.29, isleRise(actor.x, actor.y));
  for (const a of SLIDES) {
    const c = Math.cos(a), sn = Math.sin(a), k = c;
    const dx = (sx * c - sy * sn) * k, dy = (sx * sn + sy * c) * k;
    const x = actor.x + dx, y = actor.y + dy;
    if (footing(x, y, true) && Math.abs(parkWalkFloor(x, y) - floor) <= rise && (trapped || !inCar(x, y))) return [dx, dy];
  }
  // de frente contra un poste no se queda pegado: le da la vuelta
  if (here() === FERIA_DESTINATION) {
    const [x, y] = stepAround(feria, W.ATTRACTIONS, actor.x, actor.y, sx, sy, postGap());
    if ((x !== actor.x + sx || y !== actor.y + sy) && footing(x, y, true) && Math.abs(parkWalkFloor(x, y) - floor) <= rise) return [x - actor.x, y - actor.y];
  }
  return null;
}

// Si termina la temporada con el jugador sobre una pasarela, el césped
// vuelve a cerrarse. Buscar el sendero más próximo antes de aceptar otro paso.
function recoverPath(walk) {
  delete walk.checkPath;
  const actor = walk.actor;
  if (footing(actor.x, actor.y)) return;
  for (let radius = 0.5; radius <= 22; radius += 0.5) {
    for (let i = 0; i < 32; i++) {
      const a = i * Math.PI / 16;
      const x = actor.x + radius * ppm * Math.cos(a);
      const y = actor.y + radius * ppm * Math.sin(a);
      if (!footing(x, y, true)) continue;
      actor.x = x;
      actor.y = y;
      walk.footHeightM = parkWalkFloor(x,y) - groundAt(x,y);
      walk.cam = null;
      walk.vx = walk.vy = 0;
      return;
    }
  }
}

/** Un cuadro de bajarse (`leaving`) o de subirse (`boarding`): del asiento a la puerta y de ahí a su lugar. Devuelve
 *  true al quedar sentado. Lo usa también la tanda de penales (`shootout.js`). */
export function passDoor(walk, dt) {
  const actor = walk.actor;
  const exiting = walk.phase === "leaving";
  // Acercarse a pie antes de sentarse. La distancia a la puerta no
  // tiene que recorrerse en la fracción de segundo que dura el giro.
  if (walk.approach) {
    const a = walk.approach;
    a.elapsed += dt;
    const k = smooth(Math.min(1, a.elapsed / a.duration));
    for (const axis of ["x", "y"]) actor[axis] = mix(walk.start[axis], walk.step[axis], k);
    actor.ang = walk.start.ang + turn(walk.start.ang, walk.facing) * k;
    if (k === 1) { walk.start = { ...actor }; delete walk.approach; }
    return false;
  }
  walk.progress = clamp(walk.progress + dt / walk.animation.time * (exiting ? 1 : -1), 0, 1);
  const u = walk.progress, move = smooth(clamp((u - 0.2) / 0.48, 0, 1));
  const covered = state.veh.driver?.roofM != null;
  const stood = covered ? .88 : .68;
  const step = smooth(clamp((u - stood) / (1 - stood), 0, 1));
  const door = walk.step, foot = exiting ? door : walk.start;
  const twoWheels = state.veh.kind === VEHICLE_KIND.BIKE;
  const swing = twoWheels && !inChair() ? Math.sin(move * Math.PI) : 0;
  for (const k of ["x", "y"]) actor[k] = mix(mix(walk.seat[k], door[k], move), foot[k], step);
  const stepAngle = twoWheels ? smooth(move) : smooth(clamp((u - .2) / .31, 0, 1));
  actor.ang = state.p.a + turn(state.p.a, walk.facing) * stepAngle;
  if (!exiting) actor.ang += turn(actor.ang, foot.ang) * step;
  const seatZ = (state.veh.driver?.seatM || 0) * FREE_K;
  // Con techo se sale de lado sentado y se apoya el pie fuera antes de
  // enderezarse. Al volver, la misma trayectoria se recorre al revés.
  const rise = covered ? .68 : .24;
  const seated = 1 - smooth(clamp((u - rise) / (stood - rise), 0, 1));
  walk.transfer = !inChair() && u < stood && !state.veh.driver?.standing ? {
    seated, swing, side: -walk.side, bench: !twoWheels,
    reach: twoWheels && move < 0.55 ? { R: [0.59, 0.8, 0.32], L: [0.59, 0.8, -0.32] } : null,
  } : null;
  walk.footHeightM = (covered ? seatZ - .41 : Math.max(0, seatZ - (inChair() ? 0 : .41))) * (1 - move)
    + (inChair() || covered ? 0 : Math.sin(move * Math.PI) * walk.animation.lift);
  walk.cabin = covered ? seated : 0;
  walk.stride = Math.sin(move * Math.PI) * walk.animation.swing;
  walk.gait = Math.sin(move * Math.PI * 2);
  if (exiting && u >= 1) {
    walk.phase = "walking";
    walk.lookYaw = walk.cameraFacing;
  }
  return !exiting && u <= 0;
}

/** La puerta del vehículo del lado que queda más cerca de (x, y). Con la vista del juego el vehículo se ve a su tamaño
 *  de juego, así que se pisa afuera de ese ancho. */
export function doorTowards(x, y) {
  const car = state.p, { seat, animation, steps } = parkingSpots(), c = Math.cos(car.a), s = Math.sin(car.a);
  const near = steps.sort((a, b) => Math.hypot(a.step.x - x, a.step.y - y) - Math.hypot(b.step.x - x, b.step.y - y))[0];
  const v = near.side * (state.veh.h / 2 + 0.9 * ppm), u = (near.step.x - car.x) * c + (near.step.y - car.y) * s;
  return { ...near, step: { x: car.x + u * c - v * s, y: car.y + u * s + v * c }, seat, animation };
}

/** EN LA ESCALERA DE CARACOL la cámara va sola detrás de quien camina, para seguir subiendo o bajando de frente. Se mueve con el dedo igual que
 *  siempre: vuelve a su lugar cuando uno sigue caminando (`simulation.json → onFoot.stairLook`). */
function trailLook(walk, dt, steer) {
  walk.lookedS = (walk.lookedS ?? 9) + dt;
  if (walk.isleZ == null || Math.hypot(...steer) < 0.1 || walk.lookedS < ON_FOOT.stairLook.waitS || steer[1] < -0.3) return;
  const up = stairHeading(walk.actor.x, walk.actor.y, walk.isleZ); if (up === null) return;
  const to = Math.abs(turn(walk.actor.ang, up)) < Math.PI / 2 ? up : up + Math.PI, k = approachRate(dt, ON_FOOT.stairLook.rate);
  walk.lookYaw += turn(walk.lookYaw, to) * k; walk.lookPitch = mix(walk.lookPitch, ON_FOOT.stairLook.pitch, k);
}

export function updateParkWalk(dt) {
  const walk = state.parkWalk, actor = walk.actor; walk.want = null;
  if (walk.host) walk.host.ph += dt * 4;
  if (walk.greeting) return actor;
  if (walk.host) {
    walk.host.ang = Math.atan2(actor.y - walk.host.y, actor.x - walk.host.x);
  }
  if (walk.lift) {
    advanceLift(walk, dt, groundAt);
    advanceGait(walk.gaitState, 0, dt, walkerHipM());
    return actor;
  }
  if (walk.intro && !walk.intro.hold) {
    walk.intro.elapsed = Math.min(walk.intro.duration, walk.intro.elapsed + Math.max(0, dt));
    if (walk.intro.elapsed >= walk.intro.duration) { delete walk.intro; if (walk.welcome) state.storyTip = walk.welcome; }
  }
  const before = [actor.x, actor.y];
  if (walk.visit?.feria && (pad.lookX || pad.lookY)) lookFromRide(walk.visit, pad.lookX * dt * 420, pad.lookY * dt * 300);
  const steer = Math.hypot(...stick) > ON_FOOT.stickDeadzone ? [stick[0], -stick[1]] : [input.right - input.left, input.up - input.down];
  if (updateFaroPlay(walk, dt, steer, groundAt, !!(keys.shift || pad.run))) {
    const k = approachRate(dt, 18); walk.cameraFacing += turn(walk.cameraFacing, walk.lookYaw) * k; walk.cameraPitch = mix(walk.cameraPitch, walk.lookPitch, k);
    if (pad.lookX || pad.lookY) orbitParkWalk(pad.lookX * dt * 420, pad.lookY * dt * 300);
    if (walk.play?.kind !== "jump") walk.arms = null;
    if (walk.gaitState) advanceGait(walk.gaitState, walk.play?.kind === "jump" && walk.footHeightM < 0.2 ? Math.hypot(actor.x - before[0], actor.y - before[1]) / ppm : 0, dt, walkerHipM());
    return actor;
  }
  if (updateBell(walk) || updateFeriaVisit(walk, dt, steer) || updateVisit(walk, dt)) {
    const distance = walk.visit?.rider?.seated > 0.3 ? 0 : Math.hypot(actor.x - before[0], actor.y - before[1]) / ppm;
    if (walk.gaitState) advanceGait(walk.gaitState, distance, dt, walkerHipM());
    return actor;
  }
  if (walk.checkPath && walk.phase === "walking") recoverPath(walk);
  const fromX = actor.x, fromY = actor.y;
  if (walk.phase !== "walking") {
    if (passDoor(walk, dt)) { state.parkWalk = null; stopVehicle(); }
  } else {
    // el control: el stick derecho gira la cámara como un arrastre, los bumpers acercan y alejan
    if (pad.lookX || pad.lookY) orbitParkWalk(pad.lookX * dt * 420, pad.lookY * dt * 300);
    if (pad.zoomIn || pad.zoomOut) zoomParkWalk(Math.exp((pad.zoomIn - pad.zoomOut) * dt * 1.2));
    const cameraResponse = approachRate(dt, 18);
    trailLook(walk, dt, steer);
    walk.cameraFacing += turn(walk.cameraFacing, walk.lookYaw) * cameraResponse;
    walk.cameraPitch = mix(walk.cameraPitch, walk.lookPitch, cameraResponse);

    if (walk.photo || walk.library || lighting()?.view) {
      walk.trail = null;
      if (walk.photo?.subject) actor.ang = walk.cameraFacing + Math.PI;
      walk.vx = walk.vy = walk.stride = 0;
      walk.running = false;
      advanceGait(walk.gaitState, 0, dt, walkerHipM());
      return actor;
    }
    // EL CONTROL PIDE UNA VELOCIDAD. La perilla adentro del aro va de paso a trote; pasado el borde, se corre
    // (`STICK_MAX`): es el turbo de manejar con el dedo lejos. Teclado y control trotan, Shift o el gatillo
    // corren y C camina.
    // EN SILLA, LAS MISMAS PERILLAS CON SUS PROPIOS TOPES (`onFoot.chair`)
    const F = inChair() ? { ...ON_FOOT, ...ON_FOOT.chair } : ON_FOOT, travel = Math.hypot(...stick), analog = travel > F.stickDeadzone;
    const right = analog ? stick[0] : input.right - input.left;
    const ahead = analog ? -stick[1] : input.up - input.down;
    const stair = stairFrame(walk);
    if (stair) {
      const tangent = stair.a + Math.PI / 2;
      walk.stairForward ??= Math.cos(walk.cameraFacing - tangent) >= 0 ? 1 : -1;
      if (Math.abs(ahead) > 0.05) walk.stairDir = Math.sign(ahead) * walk.stairForward;
      walk.stairDir ??= walk.stairForward;
      walk.lookYaw = walk.cameraFacing = stair.a + walk.stairDir * Math.PI / 2;
    } else if (walk.stairForward) {
      walk.stairForward = walk.stairDir = null;
    }
    let direction = stair ? stair.a + Math.atan2(walk.stairForward * ahead,
      -walk.stairForward * right + (right ? 0 : (stair.T.D.pathRM - stair.r) * Math.abs(ahead) * 1.6))
      : walk.cameraFacing + Math.atan2(right, ahead);
    let speedMS = 0;
    if (analog) {
      speedMS = travel <= 1
        ? mix(F.walkMinMS, F.jogMS, clamp((travel - F.stickDeadzone) / (1 - F.stickDeadzone), 0, 1) ** F.curvePow)
        : mix(F.jogMS, F.runMS, clamp((travel - 1) / (STICK_MAX - 1), 0, 1));
    } else {
      const amount = Math.min(1, Math.hypot(right, ahead));
      if (amount > 0.05) {
        speedMS = keys.c ? F.keyWalkMS : mix(F.walkMinMS, F.jogMS, amount ** F.curvePow);
        if (keys.shift || pad.run) speedMS = F.runMS;
      }
    }
    // recién bajado de un juego que da a un sendero: sigue solo hasta el final del pasillo, donde está el portón de salida
    if (walk.trail) { const led = followTrail(walk, dt); if (led) { direction = led.direction; speedMS = led.speedMS; } }
    if (walk.dance) {
      if (speedMS || !danceOffer(walk)) stopDancing(walk);
      else {
        const D = walk.dance, { beats, rhythm, over, hush } = stageBeat(), beat = beats * Math.PI, phrase = beats / PARTY.counts, was = D.beat.now;
        // cambia la canción: al terminar la frase, tu personaje pasa al paso de ese ritmo que tenga el mismo lugar en la lista
        if (rhythm && followRhythm(D.beat, rhythm, Math.floor(phrase)).now !== was) { const n = stepsOf(was).indexOf(D.arms), steps = stepsOf(D.beat.now); if (D.arms !== "party") D.arms = steps[Math.max(0, n) % (steps.length - 1)]; }
        D.clap = over > 0 || hush ? (D.clap || 0) + dt : 0;      // entre una canción y la otra, aplaude
        D.ph = D.clap ? D.clap * 1.9 * Math.PI * 2 : isPhrase(D.arms) ? phrase * Math.PI * 2 : beat; actor.ang = walk.dance.ang + Math.sin(beat * 0.07) * AU.turnRad;
      }
    }
    const speed = speedMS * ppm;
    walk.running = speedMS > F.jogMS + 0.1; walk.want = [Math.cos(direction) * speed, Math.sin(direction) * speed];
    const response = stair ? 1 : 1 - Math.exp(-dt / (speed ? F.accelS : F.brakeS));
    walk.vx = mix(walk.vx, Math.cos(direction) * speed, response);
    walk.vy = mix(walk.vy, Math.sin(direction) * speed, response);
    if (!speed && Math.hypot(walk.vx, walk.vy) < 0.05 * ppm) walk.vx = walk.vy = 0;

    // EL PASO EN TRAMOS CORTOS, Y DESLIZÁNDOSE. Probado eje por eje, el peatón se frenaba en seco contra una
    // cerca en diagonal (un eje bloqueado ponía su velocidad en cero). Ahora cada tramo prueba el paso entero
    // y, si choca, a lo largo del obstáculo (±30° y ±60°, con su coseno), y sigue por el primero libre.
    const beforeX = actor.x, beforeY = actor.y;
    const total = Math.hypot(walk.vx, walk.vy) * dt;
    // En las rampas cortas se comprueba el desnivel en tramos más finos.
    const onDeck = inChair() && (boardwalkFloor(actor.x, actor.y) !== null
      || boardwalkFloor(actor.x + walk.vx * dt, actor.y + walk.vy * dt) !== null);
    const stride = onDeck ? 0.032 : F.substepM;
    const steps = Math.max(1, Math.ceil(total / (stride * ppm)));
    let sx = walk.vx * dt / steps, sy = walk.vy * dt / steps, blocked = false;
    for (let i = 0; i < steps && (sx || sy); i++) {
      const step = freeStep(actor, sx, sy);
      if (!step) { blocked = true; break; }
      actor.x += step[0]; actor.y += step[1];
      if (step[0] !== sx || step[1] !== sy) { sx = step[0]; sy = step[1]; }
    }
    if (blocked && actor.x === beforeX && actor.y === beforeY) walk.vx = walk.vy = 0;
    else if (sx || sy) {
      // la velocidad sigue al deslizamiento: si la pared lo desvió, sigue por la pared y no contra ella
      const v = Math.hypot(walk.vx, walk.vy), l = Math.hypot(sx, sy) || 1;
      walk.vx = sx / l * v; walk.vy = sy / l * v;
    }
    const moved = Math.hypot(actor.x - beforeX, actor.y - beforeY); pushing(walk, total / ppm, moved / ppm, dt);
    if (stair) actor.ang = walk.cameraFacing;
    else if (moved) actor.ang += turn(actor.ang, Math.atan2(actor.y - beforeY, actor.x - beforeX)) * approachRate(dt, 11);
    const activity = dt > 0 ? clamp(moved / (dt * gaitPace), 0, 1.38) : 0;
    actor.ph += moved / ppm * mix(8.2, 6.4, activity / 1.38);
    walk.stride = mix(walk.stride, activity, approachRate(dt, 13));
    walk.gait = Math.sin(actor.ph);
    const floor = parkWalkFloor(actor.x, actor.y), raised = floor - groundAt(actor.x, actor.y);
    const island = walk.place === FERIA_DESTINATION && onIsle(actor.x, actor.y);
    if (island || walk.isleZ != null) {
      // la isla no está sobre el terreno del mundo: el pie sigue su propio alto, y no el salto de abajo
      walk.footHeightM += groundAt(beforeX, beforeY) - groundAt(actor.x, actor.y);
      walk.isleZ = island ? floor : null;
      discover(walk);
    }
    // la escalera de una torre: varios pisos sobre el mismo punto, así que se recuerda en cuál se va
    walk.towerZ = towerFloor(actor.x, actor.y, floor);
    actor.steps = inChair() ? null : island ? wellSteps(actor, floor) : towerSteps(walk);
    // El resorte de la cámara suaviza la vista. El apoyo de los pies no
    // puede quedarse un cuadro por detrás de la escalera.
    walk.footHeightM = actor.steps || stair ? raised : mix(walk.footHeightM, raised, approachRate(dt, island ? 12 : 19));
  }
  // EL PASO AVANZA CON LA DISTANCIA (`gait.js`): contra una pared no se camina en el lugar, y al bajarse del
  // vehículo los dos pasitos hasta la acera son pasos de verdad
  walk.gaitState ??= newGait();
  advanceGait(walk.gaitState, Math.hypot(actor.x - fromX, actor.y - fromY) / ppm, dt, walkerHipM());
  return actor;
}
