import { hitsCoastRail } from "./coastRails.js";
// RECORRER EL FARO A PIE: la explanada con sus malecones, y la torre por dentro hasta el balcón de la linterna.
import { WORLD2D as W } from "../world2d/index.js";
import { PIRI } from "../domain/port.js";
import { SURFACE } from "../domain/vocabulary.generated.js";
import { DOOR_ANG, FARO, FLOOR_M, STAIR_RISE, TREAD_OFFSET, faroFloorM, faroRoofM, faroStandsM, inFaro, innerR, towerR } from "../domain/faro.js";

export const FARO_DESTINATION = "faro";
const ppm = W.PX_PER_M, c = Math.cos(DOOR_ANG), s = Math.sin(DOOR_ANG), B = FARO.base, K = FARO.walk;
const PAVED = new Set([SURFACE.MALECON, SURFACE.BOULEVARD, SURFACE.ACERA, SURFACE.ROAD, SURFACE.PASEO, SURFACE.BRIDGE]);
const spot = () => W.landmarkById("faro");
/** (x, y) del mundo en el marco de la torre, en metros. */
export function toFaro(x, y) { const f = spot(); if (!f) return null; const dx = (x - f.x) / ppm, dy = (y - f.y) / ppm; return [dx * c + dy * s, dy * c - dx * s]; }
const level = () => { const f = spot(); return W.groundZAt(f.x, f.y); };
export const faroLevel = level;
export function fromFaro(u, v) {
  const f = spot();
  return [f.x + (u * c - v * s) * ppm, f.y + (u * s + v * c) * ppm];
}
const near = (x, y) => { const f = spot(); return !!f && Math.abs(x - f.x) < 6 * ppm && Math.abs(y - f.y) < 6 * ppm; };

/** El piso, en alto absoluto, de quien está adentro de la torre o en su balcón; null afuera. */
export function faroFloor(x, y, z) {
  if (z === undefined || !near(x, y)) return null;
  const p = toFaro(x, y), h = z - level(); return inFaro(...p, h) ? level() + faroFloorM(...p, h) : null;
}
export function faroRoof(x, y, z) { if (!near(x, y)) return null; const h = faroRoofM(...toFaro(x, y), z - level()); return h === null ? null : level() + h; }
/** ¿Cabe el ojo en (x, y, eyeZ) si la persona está en `at` con los pies a `z`? */
export function faroCameraClear(x, y, eyeZ, z, at) {
  if (!near(x, y)) return null;
  const h = z - level(), r = Math.hypot(...toFaro(x, y)), mine = Math.hypot(...toFaro(at.x, at.y));
  if (h > FLOOR_M - 0.4) return true;
  if (mine < innerR(h)) {
    const [u, v] = toFaro(x, y);
    if (h < 0.3 && u > 0 && Math.abs(v) < FARO.tower.doorHalfM - 0.3 && eyeZ - level() < FARO.tower.doorHM - 0.2) return true;
    return r < innerR(eyeZ - level()) - 0.22 && r > FARO.stairs.coreRM + 0.35;
  }
  return r > towerR(eyeZ - level()) + 0.3 && (r > B.rM + 0.2 || eyeZ - level() > B.hM + 0.3);
}
const headAt = (x, y, m) => (W.PUNTA?.heads || []).some((h) => Math.hypot(x - h.x, y - h.y) < m(h));
const paved = (x, y) => PAVED.has(W.surfaceAt(x, y)) || headAt(x, y, (h) => h.r);
const EDGE = K.edgeM * ppm;
export function faroFooting(x, y, z, body, chair = false) {
  const f = spot(); if (!f || !W.tileResident(x, y) || Math.hypot(x - f.x, y - f.y) > K.reachM * ppm) return false;
  const p = toFaro(x, y), h = z - level();
  if (near(x, y)) {
    if (inFaro(...p, h)) {
      if (chair && (h <= 0.001 || h >= FLOOR_M - 0.001) && Math.abs(faroFloorM(...p, h) - h) > 0.001) return false;
      return faroStandsM(...p, h, body);
    }
    if (h > 3) return false;                                                      // del balcón no se baja saltando
    // la base de piedritas, abierta frente a la puerta
    if (Math.hypot(...p) < B.rM + body) return p[0] > 0 && Math.abs(p[1]) < FARO.tower.doorHalfM - body;
  }
  if (!paved(x, y) || !paved(x + EDGE, y) || !paved(x - EDGE, y) || !paved(x, y + EDGE) || !paved(x, y - EDGE)) return false;   // la baranda
  return !hitsCoastRail(x, y, body + 0.14) && !headAt(x, y, () => (K.benchRM + body) * ppm);
}
// La oferta acompaña el malecón hasta el último cajón de la bahía.
// Se mide contra la franja entre el faro y el parqueo, sin extender un
// círculo grande sobre el resto de La Punta.
export function faroDistanceM(x, y) {
  const f = spot();
  if (!f) return Infinity;
  const dx = x - f.x, dy = y - f.y;
  let d = Math.hypot(dx, dy);
  const ring = W.PUNTA?.bays?.find(b => b.id === "bahia_faro")?.ring;
  if (ring && d <= K.reachM * ppm) {
    for (let i = 0; i < ring.length; i += 2) {
      const u = ring[i] - f.x, v = ring[i + 1] - f.y;
      const k = Math.max(0, Math.min(1, (dx * u + dy * v) / (u * u + v * v || 1)));
      d = Math.min(d, Math.hypot(dx - u * k, dy - v * k));
    }
  }
  return Math.max(0, d / ppm - K.plazaM);
}
/** Cuánto está abierta la puerta para quien camina en `at`: se abre al acercarse. */
export function faroDoor(at, z) {
  if (!at) return 0;
  const p = toFaro(at.x, at.y); if (!p || z - level() > 2) return 0;
  return Math.min(1, Math.max(0, (K.doorFarM - Math.hypot(p[0] - FARO.tower.baseRM, p[1])) / (K.doorFarM - K.doorNearM)));
}
/** ¿Adentro del fuste? Para alumbrarlo de noche. */
export function insideFaro(at, z) { const p = at && toFaro(at.x, at.y); return !!p && Math.hypot(...p) < innerR(z - level()) && z - level() < FLOOR_M; }

// El eje de avance gira con la espiral. Se conserva el sentido escogido al
// entrar para que mantener un botón no invierta la marcha en cada curva.
export function stairFrame(walk) {
  if (walk.place !== FARO_DESTINATION || walk.faroZ == null) return null;
  const z = walk.faroZ - level();
  if (z <= 0.001 || z >= FLOOR_M) return null;
  const [u, v] = toFaro(walk.actor.x, walk.actor.y);
  return { z, r: Math.hypot(u, v), a: Math.atan2(v, u) + DOOR_ANG };
}

export function faroSteps(walk) {
  const step = stairFrame(walk);
  if (!step) return null;
  return { index: step.z / STAIR_RISE - .5, rise: STAIR_RISE, offset: TREAD_OFFSET,
    run: step.r * 2 * Math.PI / FARO.stairs.stepsPerTurn, direction: Math.sin(walk.actor.ang - step.a) };
}

/** Desde atrás sobre la misma vuelta del caracol. La cuerda entre ojo y
 *  espalda no corta el eje y la cámara pasa por el hueco del último tramo. */
export function stairPose(walk, top, zoom) {
  const step = stairFrame(walk);
  if (!step || walk.photo) return null;
  const { a, r } = step, { actor } = walk, f = spot(), sign = walk.stairDir || 1;
  const arm = Math.min(1.42, 2.15 / (r * zoom)), yaw = a - sign * arm;
  const eyeR = Math.min(1.96, r + 0.32), x = f.x + eyeR * Math.cos(yaw) * ppm, y = f.y + eyeR * Math.sin(yaw) * ppm;
  const h = level() + walk.footHeightM;
  // Al bajar, el ojo puede seguir sobre el descansillo cuando los pies ya
  // van varios escalones por debajo. La losa entonces es piso, no techo.
  const roof = sign < 0 && step.z + arm * FLOOR_M / (FARO.stairs.turns * 2 * Math.PI) >= FLOOR_M
    ? level() + FARO.lantern.topM : faroRoof(x, y, walk.faroZ);
  const eyeZ = Math.min(roof == null ? Infinity : roof - 0.24, h + top * 0.87 - sign * 0.32);
  const d = Math.hypot(actor.x - x, actor.y - y) / ppm;
  const aim = Math.atan2(h + top - eyeZ, d) * 0.55 + Math.atan2(h - eyeZ, d) * 0.45;
  return { eye: [x, y, eyeZ], aim: [actor.x, actor.y, eyeZ + d * Math.tan(aim)], up: [0, 0, 1], fovDeg: 80, free: 1 };
}

// Tanto la foto del jugador como el diálogo de Piri se sitúan fuera de la linterna.
export const balconyPortrait = () => balconySpot(FARO.lantern.exitDeg + 11.25);
/** Un punto del balcón a `deg` grados de la puerta de la torre, mirando hacia afuera. */
export function balconySpot(deg) {
  // A medio tramo entre dos postes de la baranda para que el retrato quede despejado.
  const angle = deg * Math.PI / 180;
  const r = FARO.lantern.rM + .55;
  const [x, y] = fromFaro(Math.cos(angle) * r, Math.sin(angle) * r);
  const z = level() + FLOOR_M;
  return { x, y, ang: angle + DOOR_ANG, z, floor: z - W.groundZAt(x, y) };
}

export function inviteToDrive(walk) {
  walk.host = { ...PIRI, ...balconyPortrait(), ph: 0 };
  walk.greeting = "drive";
}

// La explanada en el eje de la puerta. Comprobar también el camino a la
// entrada para no colocar a nadie detrás de una banca ni sobre la baranda.
export async function welcomeEntrance() {
  const f = spot();
  if (!f) return null;
  await W.ready(f.x, f.y, 1600, 1200);
  const clear = (u, v) => faroFooting(...fromFaro(u, v), level(), 0.58, true);
  for (const start of [16, 14, 12, 10]) {
    for (const side of [1, -1]) {
      const v = side * 1.1;
      if (!clear(start - 1, -v)) continue;
      let pass = true;
      for (let u = start; u >= 6; u -= 0.5) if (!clear(u, v)) { pass = false; break; }
      if (!pass) continue;
      const [x, y] = fromFaro(start, v), [hx, hy] = fromFaro(start - 1, -v);
      return { x, y, angle: DOOR_ANG + Math.PI,
        host: { ...PIRI, x: hx, y: hy, ph: 0, ang: DOOR_ANG } };
    }
  }
  return null;
}
