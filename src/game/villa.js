import { postcardAt, handoffAt, bellAt, bellImpact } from "../domain/villaDelivery.js";
import { WORLD2D as W } from "../world2d/index.js";
import { reliefAt } from "../render/centroRelief.js";
import { villa, offset } from "../content/seasons.js";
import { PX_PER_M as ppm } from "../domain/units.js";
import { boarding, boardingEdge, docking, TURN, exitAngle, exitLane, mounts, isSleigh, sleighSeatU, benchM, girthM, stirrup, platform, orbit, saddle, sleighFloor, seatPose, rideAngle, rideDuration, transferPose } from "../domain/carousel.js";
import { advanceGuests, automaticPhase, changingSeats, occupied, resumeRide } from "./villaGuests.js";
import { paradePath } from "./strollers.js";
import { makeWay, takeBack } from "./makeWay.js";
import { economy } from "./economy.js";
import { state, pedestrians } from "./state.js";
import SIM from "../content/simulation.json" with { type: "json" };
import { bellRadius, bellColors, colorOf, duration as lightDuration } from "../domain/villaLights.js";
import { sfx } from "./audio.js";
import { entryLane, rampEnd, railSegments, mailRails, nearRails } from "../domain/villaAccess.js";
import { exitPaths } from "./carouselExit.js";
import AUDIO from "../assets/audio.json" with { type: "json" };

const price = 25;
const ease = t => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) / ppm;
export const wishes = ["villa.hug", "villa.reunion", "villa.joy"];
export const parade = { path: [], angle: 0, beat: 0, x: 0, y: 0, baseM: 0 };
export function lighting() {
  const show = state.parkWalk?.lights;
  if (!show) return null;
  const time = (state.villaClock || 0) - show.start;
  return time >= 0 && time < lightDuration ? { ...show, time } : null;
}

// Cambia la luz de la onda en curso sin reiniciar el vuelo ni tocar el farol.
export function chooseBellColor(walk, design) {
  if (state.paused || walk.photo || walk.library || walk.visit) return;
  if (lighting()) {
    Object.assign(walk.lights, {color:design.color, motif:design.motif});
    delete walk.bellChoice;
  } else if (nearby(walk)?.kind === "villa-bell") {
    walk.bellChoice = design;
  }
}

export function ringBell(walk) {
  const bell = nearby(walk);
  if (bell?.kind !== "villa-bell" || state.paused || walk.photo || walk.library) return false;
  const running = lighting(), now = state.villaClock || 0;
  if (running && now - walk.lights.strike < 0.35) return false;
  const { x, y, ang } = walk.actor;
  const side = (y - bell.y) * Math.cos(bell.angle) - (x - bell.x) * Math.sin(bell.angle) < 0 ? -1 : 1;
  walk.bellPull = { start: now, bell, side, x, y, ang,
    spot: offset(bell, -.41 * side, .92 * side), sounded: false };
  const preferred = walk.postcard || colorOf(economy.holiday, walk.palette);
  const design = walk.bellChoice || preferred;
  // La primera vez se respeta la carta o el farol. Cada toque posterior
  // cambia el color sin volver a arrancar la cámara ni modificar el inventario.
  const colors = [...new Set([...bellColors.map(d => d.color), preferred.color])];
  const previous = walk.lights;
  const index = !walk.bellChoice && previous?.source === preferred.color ? (colors.indexOf(previous.color)+1)%colors.length : colors.indexOf(design.color);
  const color = colors[index];
  delete walk.bellChoice;
  if (running) {
    Object.assign(walk.lights, { color, source: preferred.color, side, strike: now });
    return true;
  }
  const fixtures = villa().fixtures;
  const gates = fixtures.filter(p => p.kind === "light-tunnel" || p.kind === "holiday-arch").sort((a,b) => a.waveStart - b.waveStart);
  walk.lights = { view: true, gates, tree: fixtures.find(p => p.kind === "christmas-tree"),
    origin: fixtures.find(p => p.kind === "tank-wreath"), start: now, strike: now, side, source: preferred.color, color, motif: design.motif };
  return true;
}

// La vecina del reel y el avatar jugable comparten la misma actuación.
export function updateBell(walk) {
  const pull = walk.bellPull;
  if (!pull) return false;
  const t = (state.villaClock || 0) - pull.start;
  if (t < 0 || t >= 1.2) {
    delete walk.bellPull;
    return false;
  }
  const { bell, side, spot } = pull;
  const k = ease(t / .4), facing = bell.angle - side * Math.PI / 2;
  const turn = facing - pull.ang;
  walk.actor.x = pull.x + (spot.x - pull.x) * k;
  walk.actor.y = pull.y + (spot.y - pull.y) * k;
  walk.actor.ang = pull.ang + Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
  walk.vx = walk.vy = 0;
  walk.running = false;
  walk.footHeightM = terrain(bell) - terrain(walk.actor);
  pull.reach = { R: bellAt(t, side).hand };
  if (t >= bellImpact && !pull.sounded) {
    pull.sounded = true;
    sfx.strikeBell();
  }
  return true;
}

export function leaveRide(walk) {
  const trip = walk?.visit;
  if (!trip?.ride || trip.pending || trip.brake || trip.elapsed >= rideDuration - boarding - docking) return;
  trip.leave = true;
}

let signature, next = 1;
// `beat`: en qué tiempo (negra) va la canción de la villa, o null si no suena; entonces el tambor sigue el reloj
// del juego al paso del tamborilero (`audio.json → villa.songs.tamborilero`)
const SILENT = AUDIO.villa.songs.tamborilero, SILENT_BEAT_S = SILENT.beatS, SILENT_OFFSET_S = SILENT.offsetS;
/** Un paso del desfile. `free(x, y)`: lo que se pisa (`parkWalk.js → parkFooting`), para rodearte sin salirse. */
export function advanceParade(dt, beat, free = () => true) {
  const pack = villa();
  const key = pack?.key;
  if (signature !== key) {
    signature = key;
    if (state.parkWalk) {
      state.parkWalk.checkPath = true;
      delete state.parkWalk.lights;
      delete state.parkWalk.bellPull;
      delete state.parkWalk.postcard;
      state.parkWalk.library = false;
    }
    parade.path = pack ? paradePath(pack.route) : [];
    if (parade.path.length) [parade.x, parade.y] = parade.path[0];
    next = 1;
  }
  if (parade.path.length < 2) return;
  parade.beat = beat ?? ((state.villaClock || 0) - SILENT_OFFSET_S) / SILENT_BEAT_S;
  // TE RODEA como los demás (`makeWay.js`), con el tambor por delante: su camino sigue y el corrido va encima
  const me = state.parkWalk?.you || null;
  marching(() => takeBack([marcher], me, ppm)); march(dt); marching(() => makeWay([marcher], me, dt, ppm, { free: (_, x, y) => free(x, y) }));
}
const marcher = { x: 0, y: 0, ang: 0, wideM: SIM.parade.drumAheadM };
function marching(fn) { Object.assign(marcher, { x: parade.x, y: parade.y, ang: parade.angle }); fn(); Object.assign(parade, { x: marcher.x, y: marcher.y, angle: marcher.ang }); }
function march(dt) {
  const [x, y] = parade.path[next], dx = x - parade.x, dy = y - parade.y;
  const length = Math.hypot(dx, dy), step = Math.min(length, dt * ppm * 1.32);
  const turn = Math.atan2(dy, dx) - parade.angle;
  parade.angle += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 9));
  // alguien adelante, a menos de `yieldM`: espera un rato (`waitS`) y después sigue; el reparto de espacio lo aparta
  if (blockedAhead(dx, dy, length)) {
    parade.waited = (parade.waited || 0) + dt;
    if (parade.waited < SIM.parade.waitS) return;
  } else parade.waited = 0;
  parade.x += dx * step / (length || 1);
  parade.y += dy * step / (length || 1);
  if (step >= length) next = (next + 1) % parade.path.length;
}

/** Los visitantes que se corrieron para darte campo, otra vez a la altura de su piso. */
export function standGuests(floorAt) {
  for (const pe of pedestrians) if (pe.villaGuest && pe.give && pe.slot == null) pe.baseM = floorAt(pe.x, pe.y) - terrain(pe);
}
function blockedAhead(dx, dy, length) {
  if (!length) return false;
  const ux = dx / length, uy = dy / length, reach = SIM.parade.yieldM * ppm;
  for (const pe of pedestrians) {
    if (pe.dead) continue;
    const ex = pe.x - parade.x, ey = pe.y - parade.y, ahead = ex * ux + ey * uy;
    if (ahead <= 0 || ahead > reach) continue;
    if (Math.abs(-ex * uy + ey * ux) < 0.55 * ppm) return true;
  }
  return false;
}

/** EL TAMBORILERO EN EL REPARTO DE ESPACIO (`crowd.js`): su cuerpo y el tambor, como estorbos fijos. */
const drummerBody = [{ drummer: true, x: 0, y: 0 }, { drummer: true, x: 0, y: 0 }];
export function paradeBodies() {
  if (parade.path.length < 2 || !villa()) return [];
  const a = SIM.parade.drumAheadM * ppm;
  drummerBody[0].x = parade.x; drummerBody[0].y = parade.y;
  drummerBody[1].x = parade.x + Math.cos(parade.angle) * a; drummerBody[1].y = parade.y + Math.sin(parade.angle) * a;
  return drummerBody;
}

/** Cuánto se oye la música de la villa donde está `actor`: a pie, o desde el vehículo (`audio.json → villa.reach`). */
export function musicLevel(actor, driving = false) {
  const pack = villa();
  if (!pack) return 0;
  const nearest = Math.min(...pack.speakers.map(p => distance(p, actor)), parade.path.length ? distance(parade, actor) : Infinity);
  const [full, none] = AUDIO.villa.reach[driving ? "drive" : "walk"];
  return ease((none - nearest) / (none - full));
}

// Los mismos tramos de pasarela definen el dibujo y el piso permitido.
export function paths(item) {
  if (item.kind === "carousel") {
    const r = item.widthM / 2;
    return [entryLane(r), ...exitPaths(item, exitWidth)];
  }
  if (item.kind === "lantern-workshop" || item.kind === "christmas-mail") return [[0, 0, 4.36, 2.65]];
  return [];
}
function terrain(point) {
  return W.groundZAt(point.x, point.y) + reliefAt(point.x, point.y);
}
const railCache = new WeakMap();
const exitWidth = 2.35;
export function accessRails(item) {
  if (!railCache.has(item)) railCache.set(item, item.kind === "christmas-mail" ? mailRails(paths(item)) : railSegments(paths(item)));
  return railCache.get(item);
}
export function railBlocked(x, y, radius) {
  for (const item of villa()?.fixtures ?? []) {
    const dx = (x - item.x) / ppm, dy = (y - item.y) / ppm;
    if (Math.abs(dx) > 16 || Math.abs(dy) > 16) continue;
    const c = Math.cos(item.angle), s = Math.sin(item.angle);
    if (nearRails(accessRails(item), dx*c + dy*s, dy*c - dx*s, radius)) return true;
  }
  return false;
}

export function deckHeight(item, center, a, b, v, axis = "v") {
  // la rampa de la entrada sube pareja del adoquín al plato
  if (item.kind === "carousel" && a < 0 && axis === "v") {
    const bottom = terrain(offset(item, center, a)) - terrain(item) + 0.019;
    const t = Math.max(0, Math.min(1, (v - a) / (rampEnd(item.widthM / 2) - a)));
    return bottom + (platform - bottom) * t;
  }
  // Dos descansos planos. Se reparte el desnivel entre tres rampas según
  // su largo útil. Las superficies coinciden incluso en las cuatro esquinas.
  if (item.kind === "carousel") {
    const lanes = exitPaths(item, exitWidth);
    const [lastX,, landing] = lanes.at(-1);
    const finish = terrain(offset(item,lastX,landing)) - terrain(item) + 0.015;
    const top = item.widthM / 2 - 0.13;
    const first = lanes[0][2] - top - (lanes.length === 1 ? 0 : exitWidth);
    const acrossM = lanes.length === 1 ? 0 : lanes[1][2] - lanes[1][1];
    const last = lanes.length === 1 ? 0 : landing - lanes[2][1] - exitWidth;
    const progress = axis === "u" ? first + Math.max(0, Math.min(acrossM,b-v))
      : center === exitLane ? Math.max(0,Math.min(first,v-top))
      : first + acrossM + Math.max(0,Math.min(last,v-a-exitWidth));
    // La cara interior del segundo descanso todavía está sobre la loma.
    // Bajar al adoquín solo después del giro, en los tres metros finales.
    const turn = first + acrossM;
    if (lanes.length === 1) return platform + (finish-platform) * progress / first;
    const shelf = Math.max(finish, 0.12);
    return progress <= turn ? platform + (shelf-platform) * progress / turn
      : shelf + (finish-shelf) * (progress-turn) / last;
  }
  // Descanso en el mostrador y rampa de madera hasta el adoquín.
  const end = terrain(offset(item,center,b)) - terrain(item) + 0.012;
  const t = Math.max(0, Math.min(1, (v-1.42)/(b-1.42)));
  return 0.16 + (end-0.16)*t;
}
export function boardwalkFloor(x, y) {
  for (const item of villa()?.fixtures ?? []) {
    if (item.kind !== "lantern-workshop" && item.kind !== "christmas-mail" && item.kind !== "carousel") continue;
    const dx = (x - item.x) / ppm, dy = (y - item.y) / ppm;
    const c = Math.cos(item.angle), s = Math.sin(item.angle);
    const u = dx * c + dy * s, v = dy * c - dx * s;
    for (const [center, a, b, width, axis] of paths(item)) {
      const [across, along] = axis === "u" ? [v, u] : [u, v];
      if (Math.abs(across-center)<=width/2 && along >= a - 0.04 && along <= b + 0.04) {
        return Math.max(terrain({ x, y }), terrain(item) + deckHeight(item, center, a, b, along, axis));
      }
    }
  }
  return null;
}
const inChair = () => !!state.player?.avatar?.wheelchair?.enabled;
// Se aborda arriba de la rampa de la entrada, a pie o en silla.
function atBoarding(actor, item) {
  const dx = (actor.x - item.x) / ppm, dy = (actor.y - item.y) / ppm;
  const u = dx*Math.cos(item.angle)+dy*Math.sin(item.angle);
  const v = dy*Math.cos(item.angle)-dx*Math.sin(item.angle);
  const r = item.widthM / 2, [, , , width] = entryLane(r);
  return Math.abs(u) < width / 2 && Math.abs(v + r + 1.15) < 1.55;
}
export function nearby(walk) {
  if (walk?.phase !== "walking" || walk.visit) return;
  return villa()?.fixtures.find(item => {
    if (item.kind === "villa-bell") return distance(walk.actor, item) <= bellRadius;
    if (item.kind === "carousel") return atBoarding(walk.actor, item);
    if (item.kind === "lantern-workshop" || item.kind === "christmas-mail") {
      const dx = (walk.actor.x - item.x) / ppm, dy = (walk.actor.y - item.y) / ppm;
      const workshop = item.kind === "lantern-workshop";
      return Math.abs(dx * Math.cos(item.angle) + dy * Math.sin(item.angle)) < 1.325
        && distance(walk.actor, offset(item, 0, workshop ? 1.95 : 1.2)) < (workshop ? 1.42 : 1.4);
    }
    return false;
  });
}
export function visit(walk, choice) {
  const item = nearby(walk);
  if (!item || state.paused || walk.photo || walk.library) return;
  const gift = item.kind === "lantern-workshop" && choice === "lantern" && !!economy.holiday.active;
  const ride = item.kind === "carousel";
  if (ride && inChair() && !isSleigh(choice)) return;
  if (ride && (!Number.isInteger(choice) || choice < 0 || choice >= mounts.length || occupied(choice) || !economy.payCarousel(price))) return;
  if (!ride && !gift && (item.kind !== "christmas-mail" || !wishes.includes(choice))) return;
  if (!ride && !gift) {
    const { color, motif } = colorOf(economy.holiday, walk.palette);
    walk.postcard = { color, motif, choice };
  }
  if (walk.welcome && state.storyTip === walk.welcome) state.storyTip = null;   // el aviso del regalo no tapa la vuelta
  const initial = ridePhase(item);
  const slot = ride ? choice : null, pending = ride && changingSeats();
  walk.visit = { id: item.id, initial, choice, slot, pending, gift, elapsed: 0, start: { ...walk.actor }, ride };
  walk.vx = walk.vy = 0;
}
export function ridePhase(item) {
  const trip = state.parkWalk?.visit;
  if (!trip?.ride || trip.id !== item.id || trip.pending) return automaticPhase();
  if (trip.brake) {
    const { start, angle, delta, seconds } = trip.brake;
    const k = Math.min(1, (trip.elapsed - start) / seconds);
    return angle + delta * (1 - (1 - k) ** 2);
  }
  return rideAngle(trip.slot, trip.initial, trip.elapsed, item.widthM / 2);
}

export function advanceVisitors(dt, floorAt) {
  advanceGuests(dt, ridePhase, positionRider, floorAt, terrain);
}

// Un pasajero y el jugador comparten muelles, altura del piso y postura.
function positionRider(actor, item, trip, phase, chair) {
  const t = trip.brake ? boarding : trip.elapsed, exiting = t > rideDuration / 2, sleigh = isSleigh(trip.slot);
  const pose = seatPose(trip.slot, phase, item.widthM / 2);
  const { walk: step, approach, mount, seated, swing } = transferPose(t, sleigh);
  const radius = item.widthM / 2;
  const outward = exiting ? exitAngle(radius) : -Math.PI / 2;
  const angle = pose.angle + item.angle;
  const along = sleigh ? (chair ? 0 : sleighSeatU) : -0.08;
  const seat = offset(item, pose.u + Math.cos(pose.angle) * along, pose.v + Math.sin(pose.angle) * along);
  const edge = offset(item, boardingEdge(radius) * Math.cos(outward), boardingEdge(radius) * Math.sin(outward));
  const side = offset(item, (radius * orbit + 1.02) * Math.cos(outward), (radius * orbit + 1.02) * Math.sin(outward));
  const end = exiting ? offset(item, exitLane, radius + 1.45) : trip.start;
  for (const axis of ["x", "y"]) {
    const front = end[axis] + (edge[axis] - end[axis]) * step;
    const bySeat = front + (side[axis] - front) * approach;
    actor[axis] = bySeat + (seat[axis] - bySeat) * mount;
  }
  const face = item.angle + outward + (exiting ? 0 : Math.PI);
  const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  const entry = exiting ? face : trip.start.ang + turn(trip.start.ang, face) * step;
  actor.ang = entry + turn(entry, angle) * mount;
  const height = sleigh ? sleighFloor : saddle - 0.35 + pose.lift;
  const floor = mount < 1 ? boardwalkFloor(actor.x, actor.y) : null;
  const deck = floor == null ? platform : floor - terrain(item);
  const footHeight = terrain(item) - terrain(actor) + deck + (height - deck) * mount + 0.28 * swing;
  trip.rider = { seated, swing, bench: sleigh && benchM, ...(!sleigh && { girthM, stirrupM: stirrup - (saddle - 0.35) }) };
  trip.boarding = 1 - mount;
  const transfer = Math.min(t, rideDuration - t);
  // El NPC espera arriba con el trineo ya alineado. La puerta termina
  // de abrirse antes de que dé el primer paso hacia el asiento.
  const openAt = trip.villaGuest && !exiting ? 0.8 : 1.42;
  trip.gate = sleigh ? ease((transfer - openAt) / 0.6) * (1 - ease((transfer - 3.22) / 0.18)) : 0;
  trip.reach = !sleigh && mount > 0.1 ? { R: [0.43, 0.83, 0.19], L: [0.43, 0.83, -0.19] } : null;
  trip.outward = (mount === 1 ? pose.angle - Math.PI / 2 : outward) + item.angle;
  trip.center = item;
  trip.base = terrain(item);
  return footHeight;
}

function animateRide(walk, item, trip) {
  const phase = ridePhase(item);
  walk.footHeightM = positionRider(walk.actor, item, trip, phase, inChair());
  if (!trip.brake && trip.elapsed >= rideDuration) {
    resumeRide(phase);
    walk.cameraFacing = walk.lookYaw = trip.cam?.yaw ?? walk.actor.ang;
    if (trip.cam) walk.handoff = { arm: trip.cam, k: 0 };
    walk.cam = null;
    delete walk.visit;
  }
}
export function updateVisit(walk, dt) {
  const trip = walk.visit;
  if (!trip) return false;
  const item = villa()?.fixtures.find(i => i.id === trip.id);
  const actor = walk.actor;
  if (!item) {
    Object.assign(actor, trip.start);
    walk.checkPath = true;
    walk.footHeightM = 0;
    delete walk.visit;
    return false;
  }
  if (trip.pending) {
    if (changingSeats()) return true;
    trip.initial = automaticPhase();
    trip.pending = false;
  }
  trip.elapsed += dt;
  const t = trip.elapsed;
  if (trip.ride) {
    if (trip.leave && !trip.brake && t >= boarding) {
      const angle = ridePhase(item), target = exitAngle(item.widthM / 2) - trip.slot * TURN / mounts.length;
      const delta = ((target - angle) % TURN + TURN) % TURN;
      trip.brake = { start: t, angle, delta, seconds: Math.max(1.35, delta * 1.65) };
    }
    if (trip.brake && t - trip.brake.start >= trip.brake.seconds) {
      trip.elapsed = rideDuration - boarding;
      trip.leave = false;
      delete trip.brake;
    }
    animateRide(walk, item, trip);
    return true;
  }
  const target = trip.gift ? offset(item,.59,1.35) : offset(item, -0.32, 1.05), end = trip.start;
  const angle = item.angle - Math.PI / 2, duration = 3.6;
  const blend = ease(t / 0.5), leave = ease((t - duration + 0.5) / 0.5);
  for (const axis of ["x", "y"]) actor[axis] = (trip.start[axis] + (target[axis] - trip.start[axis]) * blend) * (1 - leave) + end[axis] * leave;
  if (trip.gift) trip.reach = { L: handoffAt(t).hand };
  else trip.reach = t > .4 && t < 2.91 ? { R: postcardAt(t).reach } : null;
  actor.ang = angle;
  const floor = terrain(actor);
  walk.footHeightM = (boardwalkFloor(actor.x,actor.y) ?? floor) - floor;
  trip.outward = item.angle + Math.PI / 2;
  if (t >= duration) {
    delete walk.visit;
    walk.cam = null;
  }
  return true;
}
export { price };
