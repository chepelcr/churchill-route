// LA CASA CÓNICA DE LA CUMBRE POR DENTRO — hueca: por dónde se entra, con qué se choca y a qué alto queda el techo. Puro, en metros de la
// isla. La dibuja `c2d/iriria.js`; la pisa `isleFooting.js`; la cámara le pregunta por el techo (`game/isleWalk.js → isleRoof`).
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };

export const HOUSE = FERIA.iriria.view3d.isle.house;
const BODY = FERIA.iriria.view3d.isle.walk.body, H = HOUSE, A = H.doorDeg * Math.PI / 180, N = [Math.cos(A), Math.sin(A)], [DW, DH] = H.doorM, TOP = 0.12;
/** El radio del cono a `z` metros del piso. */
export const coneR = (z) => H.rM + (TOP - H.rM) * z / H.hM;
/** (u, v) en el marco de la puerta: cuánto hacia afuera, cuánto de lado, y a cuánto del centro. */
export function fromDoor(u, v) { const a = u - H.at[0], b = v - H.at[1]; return { out: a * N[0] + b * N[1], off: b * N[0] - a * N[1], r: Math.hypot(a, b) }; }
export const inHouse = (u, v) => fromDoor(u, v).r < H.rM;
/** ¿Se le mete la pared (o el fogón) a un cuerpo de medio ancho `body`? Manda la cabeza de la persona más alta (`walk.body`: 3,1 m con afro): por la
 *  puerta pasa de pie, sin agacharse, y adentro no la mete en el techo inclinado. */
export function houseHits(u, v, body) {
  const { out, off, r } = fromDoor(u, v); if (r > H.rM + 0.35 + body) return false;
  if (out > 0 && Math.abs(off) < DW / 2 - BODY.headM && r > coneR(BODY.topM) - BODY.headM - 0.2) return false;   // la puerta
  return r > coneR(BODY.topM) - BODY.headM || r < H.hearthM + body;
}
/** El techo encima de (u, v), sobre el piso de la casa; null si no se está adentro. */
export function houseRoof(u, v) {
  const { out, off, r } = fromDoor(u, v); if (r > H.rM + 0.4) return null;
  if (out > 0 && Math.abs(off) < DW / 2 && r > coneR(DH)) return DH;
  return r < H.rM - 0.1 ? Math.max(1.4, H.hM * (H.rM - r) / (H.rM - TOP)) : null;
}
/** ¿Tapa la pared a un ojo en (u, v), a `z` del piso? Por la puerta abierta sí se ve. Con quien camina (`who`) adentro, el ojo se queda adentro. */
export function houseBlocks(u, v, z, who = null) {
  const { out, off, r } = fromDoor(u, v); if (who && fromDoor(...who).r < H.rM - 0.6) return r > coneR(Math.max(0.5, z)) - 0.4;
  if (z > H.hM || z < -3) return false;
  const c = coneR(Math.max(0, z)); if (r < c - 0.35 || r > c + 0.7) return false;
  return !(out > 0 && Math.abs(off) < DW / 2 - 0.25 && z < DH - 0.2);
}
/** Cuánto está abierta la hoja, 0..1, con quien camina en (u, v): se abre al llegarle y se cierra al alejarse. */
export function doorOpen(u, v) {
  const { out, off } = fromDoor(u, v), k = Math.max(0, Math.min(1, (H.openM[1] - Math.hypot(out - H.rM, off)) / (H.openM[1] - H.openM[0])));
  return k * k * (3 - 2 * k);
}
