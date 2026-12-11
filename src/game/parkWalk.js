import { WORLD2D as W } from "../world2d/index.js";
import { EXPLORE_REALM, GAME_MODE } from "../domain/vocabulary.generated.js";
import { state } from "./state.js";
import { input } from "./input.js";
import { SURFACE } from "./surfaces.js";
import { activeNativity, seasonSolids } from "../content/seasons.js";
import { NATIVITY, nativityBlocked, nativityHeight } from "../domain/nativity.js";
import { reliefAt } from "../render/centroRelief.js";
import { t } from "../i18n/index.js";
import SIM from "../content/simulation.json" with { type: "json" };

//: el parque que se recorre a pie: `W.CENTRO.places`, por su id
export const PARK_DESTINATION = "mora";
const park = W.CENTRO?.places.find((place) => place.id === PARK_DESTINATION);
const ppm = W.PX_PER_M;
const margin = 16 * ppm;
const approach = 3.2 * ppm;
const walkPace = 2.2 * ppm;
const jogPace = 3.55 * ppm;
const stickDeadzone = 0.12;
//: las perillas de bajarse (`simulation.json → onFoot`), en METROS y METROS POR SEGUNDO
const ON_FOOT = SIM.onFoot;
const stopPx = ON_FOOT.stopSpeedMS * ppm;
const bodyPx = ON_FOOT.bodyRadiusM * ppm;
const approachRate = (dt, rate) => 1 - Math.exp(-dt * rate);
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const mix = (a, b, n) => a + (b - a) * n;
const smooth = (n) => n * n * (3 - 2 * n);
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const groundAt = (x, y) => W.groundZAt(x, y) + reliefAt(x, y);

function nativityLocal(x, y, scene) {
  const dx = (x - scene.x) / ppm, dy = (y - scene.y) / ppm;
  const c = Math.cos(scene.angle), s = Math.sin(scene.angle);
  return { u: dx * c + dy * s, v: dy * c - dx * s, c, s };
}

export function parkWalkFloor(x, y) {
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
  bici: { time: 1.42, forward: -0.85, lift: 0.34, swing: 0.66, helmetOnGrip: true },
  scooter: { time: 1.56, forward: -0.45, lift: 0.48, swing: 0.82, helmetOnGrip: true },
  tuktuk: { time: 1.62, forward: 0.08, lift: 0.18, swing: 0.52 },
  cart: { time: 1.45, forward: -1.38, lift: 0.1, swing: 0.42 },
  pickup: { time: 1.8, forward: 0.18, lift: 0.24, swing: 0.54 },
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

const lowStructures = park?.structures.flatMap(({ tiers }) => tiers.filter((tier) =>
  !tier.facet && tier.pts && tier.z0 < 0.3 && tier.z1 > 0.26).map(({ pts }) => pts)) ?? [];
const wallGap = 1.7;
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

export function parkFooting(x, y, keepClearOfVehicle = false) {
  if (!inParkVisit(x, y) || !W.tileResident(x, y)) return false;
  const surface = W.surfaceAt(x, y);
  if (surface === SURFACE.WATER || (surface === SURFACE.LAND && !inPolygon(x, y, park.own))) return false;
  if (W.buildingsNear(x, y).some((building) => inPolygon(x, y, building.pts))) return false;
  if (lowStructures.some((pts) => inPolygon(x, y, pts)) || nearFence(x, y)) return false;
  const scene = activeNativity();
  if (scene) {
    const { u, v } = nativityLocal(x, y, scene);
    if (nativityBlocked(u, v)) return false;
  }
  // el árbol de Navidad (y lo que la temporada ponga sólido): ni el pie ni el cuerpo adentro de la copa
  if (seasonSolids(x, y, bodyPx).length) return false;
  if (keepClearOfVehicle) {
    const p = state.p, c = Math.cos(p.a), s = Math.sin(p.a), dx = x - p.x, dy = y - p.y;
    if (Math.abs(dx * c + dy * s) < state.veh.w * 0.45 && Math.abs(dy * c - dx * s) < state.veh.h * 0.46) return false;
  }
  return true;
}

/** Metros desde (x, y) hasta el suelo del parque (`mora.own`); 0 adentro. */
export function parkDistanceM(x, y) {
  if (!park) return Infinity;
  const pts = park.own;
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
  const eligible = !!park && state.running && state.mode === GAME_MODE.EXPLORE
    && state.exploreRealm !== EXPLORE_REALM.ESTERO && !!exits[state.vehicleKey];
  if (!eligible) { state.parkZone = false; state.parkOffer = false; return; }
  const d = parkDistanceM(p.x, p.y), was = state.parkZone;
  state.parkZone = d <= (was ? ON_FOOT.offerLeaveM : ON_FOOT.offerEnterM);
  const stopped = Math.hypot(p.vx || 0, p.vy || 0) <= stopPx;
  if (state.parkZone && !was && !state.parkOfferHinted && (state.carrying || !stopped)) {
    state.storyTip = t(state.carrying ? "park.offerBusy" : "park.offer");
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

export function beginParkWalk() {
  if (!parkWalkAvailable() || state.paused || state.parkWalk || Math.hypot(state.p.vx || 0, state.p.vy || 0) > stopPx) return false;
  const car = state.p, veh = state.veh, driver = veh.driver;
  const animation = exits[state.vehicleKey];
  const c = Math.cos(car.a), s = Math.sin(car.a);
  const at = (u, v) => ({ x: car.x + u * c - v * s, y: car.y + u * s + v * c });
  const seat = at((driver?.at?.[0] ?? 0) * veh.w / 2, (driver?.at?.[1] ?? 0) * veh.h / 2);
  for (const side of [-1, 1]) {
    const step = at(animation.forward * ppm, side * (veh.h / 2 + 0.85 * ppm));
    if (!parkFooting(step.x, step.y)) continue;
    stopVehicle();
    state.storyTip = null;
    state.parkWalk = {
      phase: "leaving", progress: 0, actor: { ...seat, ang: car.a, ph: 0 },
      seat, step, side, animation, facing: car.a + side * Math.PI / 2,
      footHeightM: 0, stride: 0, gait: 0, vx: 0, vy: 0,
      cameraFacing: car.a, cameraPitch: 0.33, lookYaw: car.a, lookPitch: 0.33,
    };
    return true;
  }
  return false;
}

export function parkWalkNearVehicle() {
  const walk = state.parkWalk;
  return !!walk && Math.hypot(walk.actor.x - walk.step.x, walk.actor.y - walk.step.y) <= approach;
}

export function returnToParkVehicle() {
  const walk = state.parkWalk;
  if (state.paused || walk?.phase !== "walking" || !parkWalkNearVehicle()) return false;
  walk.phase = "boarding";
  walk.start = { ...walk.actor };
  walk.progress = 1;
  return true;
}

let stick = [0, 0];
export function setParkWalkStick(x, y) {
  stick = [clamp(x, -1, 1), clamp(y, -1, 1)];
}

export function orbitParkWalk(dx, dy) {
  const walk = state.parkWalk;
  if (state.paused || walk?.phase !== "walking") return;
  walk.lookYaw -= dx * 0.008;
  walk.lookPitch = clamp(walk.lookPitch + dy * 0.007, -1.02, 1.19);
}

export function resetParkWalk() {
  state.parkWalk = null;
  state.parkWalkLoading = false;
  state.parkZone = false; state.parkOffer = false; state.parkOfferHinted = false;
  setParkWalkStick(0, 0);
}

export function updateParkWalk(dt) {
  const walk = state.parkWalk, actor = walk.actor;
  if (walk.phase !== "walking") {
    const exiting = walk.phase === "leaving";
    walk.progress = clamp(walk.progress + dt / walk.animation.time * (exiting ? 1 : -1), 0, 1);
    const u = walk.progress, move = smooth(clamp((u - 0.21) / 0.79, 0, 1));
    const foot = exiting ? walk.step : walk.start;
    actor.x = mix(walk.seat.x, foot.x, move);
    actor.y = mix(walk.seat.y, foot.y, move);
    const stepAngle = smooth(clamp(u / 0.46, 0, 1)) * (1 - smooth(clamp((u - 0.72) / 0.28, 0, 1)));
    actor.ang = state.p.a + turn(state.p.a, walk.facing) * stepAngle;
    walk.footHeightM = (state.veh.driver?.seatM || 0) * 0.85 * (1 - move) + Math.sin(move * Math.PI) * walk.animation.lift;
    walk.stride = Math.sin(move * Math.PI) * walk.animation.swing;
    walk.gait = Math.sin(move * Math.PI * 2);
    if (exiting && u >= 1) {
      walk.phase = "walking";
      walk.lookYaw = actor.ang;
    }
    if (!exiting && u <= 0) { state.parkWalk = null; stopVehicle(); }
  } else {
    const cameraResponse = approachRate(dt, 18);
    walk.cameraFacing += turn(walk.cameraFacing, walk.lookYaw) * cameraResponse;
    walk.cameraPitch = mix(walk.cameraPitch, walk.lookPitch, cameraResponse);

    const stickTravel = Math.hypot(...stick);
    const analog = stickTravel > stickDeadzone;
    const right = analog ? stick[0] : input.right - input.left;
    const ahead = analog ? -stick[1] : input.up - input.down;
    const direction = walk.cameraFacing + Math.atan2(right, ahead);
    const strength = analog ? clamp((stickTravel - stickDeadzone) / (1 - stickDeadzone), 0, 1) : Math.min(1, Math.hypot(right, ahead));
    // El centro del joystick permite pasos cortos. Al acercarse al borde aumenta la cadencia hasta el trote.
    const speed = analog ? strength * mix(walkPace, jogPace, strength ** 2) : strength * walkPace;
    const response = approachRate(dt, speed ? 8.5 : 15);
    walk.vx = mix(walk.vx, Math.cos(direction) * speed, response);
    walk.vy = mix(walk.vy, Math.sin(direction) * speed, response);
    if (!speed && Math.hypot(walk.vx, walk.vy) < 0.05) walk.vx = walk.vy = 0;

    const beforeX = actor.x, beforeY = actor.y;
    const x = actor.x + walk.vx * dt, y = actor.y + walk.vy * dt;
    // Un peldaño es transitable. El canto de una terraza alta obliga a usar el acceso.
    let floor = parkWalkFloor(actor.x, actor.y);
    if (walk.vx && parkFooting(x, actor.y, true) && Math.abs(parkWalkFloor(x, actor.y) - floor) <= 0.29) {
      actor.x = x;
      floor = parkWalkFloor(x, actor.y);
    }
    else walk.vx = 0;
    if (walk.vy && parkFooting(actor.x, y, true) && Math.abs(parkWalkFloor(actor.x, y) - floor) <= 0.29) actor.y = y;
    else walk.vy = 0;
    const moved = Math.hypot(actor.x - beforeX, actor.y - beforeY);
    if (moved) actor.ang += turn(actor.ang, Math.atan2(actor.y - beforeY, actor.x - beforeX)) * approachRate(dt, 11);
    const activity = dt > 0 ? clamp(moved / (dt * walkPace), 0, 1.38) : 0;
    actor.ph += moved / ppm * mix(8.2, 6.4, activity / 1.38);
    walk.stride = mix(walk.stride, activity, approachRate(dt, 13));
    walk.gait = Math.sin(actor.ph);
    const raised = parkWalkFloor(actor.x, actor.y) - groundAt(actor.x, actor.y);
    walk.footHeightM = mix(walk.footHeightM, raised, approachRate(dt, 19));
  }
  if (walk.phase === "leaving") walk.cameraFacing += turn(walk.cameraFacing, actor.ang) * approachRate(dt, 9);
  return actor;
}
