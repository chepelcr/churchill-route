// SUBIR UNA TORRE A PIE: el Faro y el tanque del parque, con la misma cuenta. Qué piso se pisa, dónde cabe el ojo de la cámara, cómo sigue
// la vuelta del caracol. La forma de cada una es de `domain/` (`spiralTower.js`); aquí sólo se lleva al mundo.
import { WORLD2D as W } from "../world2d/index.js";
import { DOOR_ANG, FARO_TOWER, TREAD_OFFSET } from "../domain/faro.js";
import { TANK_TOWER, TANK, atTankGate } from "../domain/tank.js";
import { LIGHTHOUSE, WATER_TOWER } from "../domain/stairLifts.js";

const ppm = W.PX_PER_M, { hypot, min, max, sin, cos, atan2, abs } = Math, TAU = Math.PI * 2;
const body = W.CENTRO?.places.flatMap((p) => p.structures || []).find((s) => s.id === "tanque");
const shell = body?.tiers.find((t) => t.hollow)?.pts;   // su primera arista corre hacia el este
export const FARO_AT = { id: "faro", D: FARO_TOWER, L: LIGHTHOUSE, ang: DOOR_ANG, spot: () => W.landmarkById("faro"), reachM: 6 };
export const TANK_AT = { id: "tanque", D: TANK_TOWER, L: WATER_TOWER, ang: shell ? atan2(shell[3] - shell[1], shell[2] - shell[0]) : 0, spot: () => body, reachM: 7 };
const TOWERS = [FARO_AT, TANK_AT];

/** La torre que hay en (x, y), o nada. */
export const towerAt = (x, y) => TOWERS.find((T) => { const f = T.spot(); return f && abs(x - f.x) < T.reachM * ppm && abs(y - f.y) < T.reachM * ppm; });
export const towerLevel = (T) => { const f = T.spot(); return W.groundZAt(f.x, f.y); };
/** (x, y) del mundo en el marco de la torre, en metros, y de vuelta. */
export function toTower(T, x, y) { const f = T.spot(); if (!f) return null; const c = cos(T.ang), s = sin(T.ang), dx = (x - f.x) / ppm, dy = (y - f.y) / ppm; return [dx * c + dy * s, dy * c - dx * s]; }
export function fromTower(T, u, v) { const f = T.spot(), c = cos(T.ang), s = sin(T.ang); return [f.x + (u * c - v * s) * ppm, f.y + (u * s + v * c) * ppm]; }

/** El piso, en alto absoluto, de quien está adentro de una torre o en su balcón; null afuera. */
export function towerFloor(x, y, z) {
  const T = z !== undefined && towerAt(x, y); if (!T) return null;
  const p = toTower(T, x, y), L = towerLevel(T), h = z - L; return T.D.covers(...p, h) ? L + T.D.floorAt(...p, h) : null;
}
export function towerRoof(x, y, z) { const T = towerAt(x, y); if (!T) return null; const L = towerLevel(T), h = T.D.roofAt(...toTower(T, x, y), z - L); return h === null ? null : L + h; }
/** ¿Cabe un cuerpo? `undefined` si (x, y) no es asunto de la torre. En silla no se pisan gradas: se va en la plataforma. */
export function towerStands(T, x, y, z, bodyM, chair) {
  const p = toTower(T, x, y), h = z - towerLevel(T);
  if (!T.D.covers(...p, h)) return undefined;
  if (chair && (h <= 0.001 || h >= T.D.FLOOR_M - 0.001) && abs(T.D.floorAt(...p, h) - h) > 0.001) return false;
  return T.D.standsAt(...p, h, bodyM);
}
/** El tanque, para quien camina el parque: adentro, su mirador y el paso de la verja. */
export function tankFooting(x, y, z, bodyM, chair) {
  if (towerAt(x, y) !== TANK_AT) return undefined;
  const in_ = towerStands(TANK_AT, x, y, z, bodyM, chair); if (in_ !== undefined) return in_;
  if (z - towerLevel(TANK_AT) > 3) return false;                                   // del mirador no se baja saltando
  return atTankGate(...toTower(TANK_AT, x, y), bodyM) || undefined;
}
/** ¿Cabe el ojo adentro del tanque o en su mirador? null si quien camina está afuera. */
export function tankCameraClear(x, y, eyeZ, walk) {
  if (walk?.towerZ == null || towerAt(walk.actor.x, walk.actor.y) !== TANK_AT) return null;
  const L = towerLevel(TANK_AT), D = TANK_TOWER, [u, v] = toTower(TANK_AT, x, y), r = hypot(u, v), h = walk.towerZ - L, e = eyeZ - L, T = D.top;
  if (h > D.FLOOR_M - 0.4) {
    const me = toTower(TANK_AT, walk.actor.x, walk.actor.y), way = v > 0 && abs(u) < T.exitHalfM - 0.3 && e < D.FLOOR_M + T.doorHM - 0.2;
    return hypot(...me) < T.rM ? r < T.innerRM - 0.25 || way : r > T.rM + 0.3 || way;
  }
  if (h < 0.3 && D.inDoor(u, v, 0.3) && e < D.door.hM - 0.2) return true;
  return r < D.innerR(0) - 0.15 && r > D.stairs.coreRM + 0.35;
}
/** ¿Adentro de una torre, por debajo de su cuarto de arriba? Para alumbrarla de noche. */
export function insideTower(at, z) {
  const T = at && towerAt(at.x, at.y); if (!T) return null;
  const h = z - towerLevel(T), r = hypot(...toTower(T, at.x, at.y)); return r < T.D.innerR(h) && (T === TANK_AT || h < T.D.FLOOR_M) ? T : null;
}
/** Cuánto está abierta la verja del tanque para quien camina en `at`. */
export function tankGate(at, z) {
  if (!at || towerAt(at.x, at.y) !== TANK_AT && hypot(at.x - body.x, at.y - body.y) > 12 * ppm || z - towerLevel(TANK_AT) > 2) return 0;
  const [u, v] = toTower(TANK_AT, at.x, at.y), G = TANK.gate; return min(1, max(0, (G.farM - hypot(u - TANK.halfM, v - G.v)) / (G.farM - G.nearM)));
}

// El eje de avance gira con la espiral. Se conserva el sentido escogido al
// entrar para que mantener un botón no invierta la marcha en cada curva.
export function stairFrame(walk) {
  const T = walk.towerZ != null && towerAt(walk.actor.x, walk.actor.y); if (!T) return null;
  const z = walk.towerZ - towerLevel(T); if (z <= 0.001 || z >= T.D.FLOOR_M) return null;
  const [u, v] = toTower(T, walk.actor.x, walk.actor.y);
  return { T, z, r: hypot(u, v), a: atan2(v, u) + T.ang };
}
export function towerSteps(walk) {
  const step = stairFrame(walk); if (!step) return null;
  const { rise, stairs } = step.T.D;
  return { index: step.z / rise - .5, rise, offset: TREAD_OFFSET, run: step.r * TAU / stairs.stepsPerTurn, direction: sin(walk.actor.ang - step.a) };
}

/** Desde atrás sobre la misma vuelta del caracol. La cuerda entre ojo y
 *  espalda no corta el eje y la cámara pasa por el hueco del último tramo. */
export function stairPose(walk, top, zoom) {
  const step = stairFrame(walk);
  if (!step || walk.photo) return null;
  const { a, r, T } = step, D = T.D, { actor } = walk, f = T.spot(), L = towerLevel(T), sign = walk.stairDir || 1;
  const arm = min(sign < 0 ? 1.12 : 1.42, 2.15 / (r * zoom)), yaw = a - sign * arm;
  const eyeR = min(D.eyeRM, r + 0.32), x = f.x + eyeR * cos(yaw) * ppm, y = f.y + eyeR * sin(yaw) * ppm;
  const h = L + walk.footHeightM;
  // Al bajar, el ojo puede seguir sobre el descansillo cuando los pies ya
  // van varios escalones por debajo. La losa entonces es piso, no techo.
  const behind = step.z - sign * arm * D.PITCH_M / TAU, landing = sign < 0 && behind >= D.FLOOR_M;
  // EL TECHO SE PREGUNTA DESDE EL PELDAÑO QUE EL OJO TIENE DEBAJO: bajando, ese peldaño queda a dos metros sobre los pies y, preguntando
  // desde ellos, contaba como techo; la cámara se metía debajo de las gradas
  const roof = landing ? L + D.top.topM : towerRoof(x, y, L + max(step.z, behind));
  // BAJANDO, LAS GRADAS DE ATRÁS QUEDAN MÁS ALTAS QUE LOS PIES: el ojo se mide contra el peldaño que tiene debajo, o se mete en él
  const over = sign < 0 ? L + min(D.FLOOR_M, behind) + STAIR_EYE_M : -Infinity;
  const eyeZ = min(roof == null ? Infinity : roof - 0.24, max(over, h + top * 0.87 - sign * 0.32));
  const d = hypot(actor.x - x, actor.y - y) / ppm;
  const aim = atan2(h + top - eyeZ, d) * 0.55 + atan2(h - eyeZ, d) * 0.45;
  return { eye: [x, y, eyeZ], aim: [actor.x, actor.y, eyeZ + d * Math.tan(aim)], up: [0, 0, 1], fovDeg: 80, free: 1 };
}
const STAIR_EYE_M = 1.75;   // del peldaño al ojo
