// RECORRER EL FARO A PIE: la explanada con sus malecones, y la torre por dentro hasta el balcón de la linterna.
import { WORLD2D as W } from "../world2d/index.js";
import { SURFACE } from "../domain/vocabulary.generated.js";
import { DOOR_ANG, FARO, FLOOR_M, faroFloorM, faroRoofM, faroStandsM, inFaro, innerR, towerR } from "../domain/faro.js";

export const FARO_DESTINATION = "faro";
const ppm = W.PX_PER_M, c = Math.cos(DOOR_ANG), s = Math.sin(DOOR_ANG), B = FARO.base, K = FARO.walk;
const PAVED = new Set([SURFACE.MALECON, SURFACE.BOULEVARD, SURFACE.ACERA, SURFACE.ROAD, SURFACE.PASEO, SURFACE.BRIDGE]);
const spot = () => W.landmarkById("faro");
/** (x, y) del mundo en el marco de la torre, en metros. */
export function toFaro(x, y) { const f = spot(); if (!f) return null; const dx = (x - f.x) / ppm, dy = (y - f.y) / ppm; return [dx * c + dy * s, dy * c - dx * s]; }
const level = () => { const f = spot(); return W.groundZAt(f.x, f.y); };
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
  if (mine < innerR(h)) return r < innerR(h) - 0.22;
  return r > towerR(eyeZ - level()) + 0.3 && (r > B.rM + 0.2 || eyeZ - level() > B.hM + 0.3);
}
const headAt = (x, y, m) => (W.PUNTA?.heads || []).some((h) => Math.hypot(x - h.x, y - h.y) < m(h));
const paved = (x, y) => PAVED.has(W.surfaceAt(x, y)) || headAt(x, y, (h) => h.r);
const EDGE = K.edgeM * ppm;
export function faroFooting(x, y, z, body) {
  const f = spot(); if (!f || !W.tileResident(x, y) || Math.hypot(x - f.x, y - f.y) > K.reachM * ppm) return false;
  const p = toFaro(x, y), h = z - level();
  if (near(x, y)) {
    if (inFaro(...p, h)) return faroStandsM(...p, h, body);
    if (h > 3) return false;                                                      // del balcón no se baja saltando
    // la base de piedritas, abierta frente a la puerta
    if (Math.hypot(...p) < B.rM + body) return p[0] > 0 && Math.abs(p[1]) < FARO.tower.doorHalfM - body * 0.7;
  }
  if (!paved(x, y) || !paved(x + EDGE, y) || !paved(x - EDGE, y) || !paved(x, y + EDGE) || !paved(x, y - EDGE)) return false;   // la baranda
  return !headAt(x, y, () => (K.benchRM + body) * ppm);
}
export const faroDistanceM = (x, y) => { const f = spot(); return f ? Math.max(0, Math.hypot(x - f.x, y - f.y) / ppm - K.plazaM) : Infinity; };
/** Cuánto está abierta la puerta para quien camina en `at`: se abre al acercarse. */
export function faroDoor(at, z) {
  if (!at) return 0;
  const p = toFaro(at.x, at.y); if (!p || z - level() > 2) return 0;
  return Math.min(1, Math.max(0, (K.doorFarM - Math.hypot(p[0] - FARO.tower.baseRM, p[1])) / (K.doorFarM - K.doorNearM)));
}
/** ¿Adentro del fuste? Para alumbrarlo de noche. */
export function insideFaro(at, z) { const p = at && toFaro(at.x, at.y); return !!p && Math.hypot(...p) < innerR(z - level()) && z - level() < FLOOR_M; }
