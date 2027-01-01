// EL TANQUE DE AGUA DEL PARQUE POR DENTRO: la verja del este, el caracol, el depósito vacío y el mirador que da al mar. Geometría pura, en
// METROS, en el marco del tanque (`centro.json`): `u` al este, `v` al sur. Medidas y tintas, `materials.json → centro.tank`; el cuerpo de
// afuera sigue siendo el de `centro.json → structures.tanque`.
import MATERIALS from "../assets/materials.json" with { type: "json" };
import { spiralTower } from "./spiralTower.js";

export const TANK = MATERIALS.centro.tank;
const { gate: G, stairs, top: L, deck: D } = TANK;
export const TANK_TOWER = spiralTower({ floorM: TANK.floorM, stairs, innerR: () => TANK.innerRM, door: { v: G.v, halfM: G.halfM, outM: TANK.halfM, hM: G.hM },
  top: { ...L, innerRM: L.rM - L.wallM, coreRM: 0 }, pathRM: 2.05, eyeRM: 2.5,
  // el mirador es un cuadro volado sobre la cara del mar: la salida mira justo hacia él
  deck: (u, v, body) => (Math.hypot(u, v) < L.rM ? undefined
    : v > 0 && v < D.outM - 0.12 - D.rail.postM - body && Math.abs(u) < (v > L.rM + body ? D.halfM - 0.12 - D.rail.postM : L.exitHalfM - 0.1) - body),
  covers: (u, v, z) => (z > TANK.floorM - 1 ? Math.hypot(u, v) < L.rM || (v > 0 && v < D.outM && Math.abs(u) < D.halfM) : Math.max(Math.abs(u), Math.abs(v)) < TANK.halfM) });
const Q = TANK.speakers, RAD = Math.PI / 180;
/** Los parlantes de la escalera: { a, z }, el rumbo del paño y el alto de su centro; los de cada vuelta que caben bajo el depósito. */
export const tankSpeakers = Array.from({ length: stairs.turns }, (_, k) => Q.atDeg.map((deg) => {
  const a = deg * RAD; return { a, z: (k + TANK_TOWER.turnAt(Math.cos(a), Math.sin(a)) / (2 * Math.PI)) * TANK_TOWER.PITCH_M + Q.upM };
})).flat().filter((s) => s.z + Q.sizeM[2] / 2 < Q.topM);
/** Frente a la verja, de la pared al adoquín: ahí la reja de las otras caras no estorba. */
export const atTankGate = (u, v, body) => TANK_TOWER.inDoor(u, v, body + 0.35) && u >= TANK.halfM && u < TANK.halfM + 1.6;
/** ¿Está el ángulo `a` del tanque tapado por la puerta o el mirador a la altura `z`? Ahí no va la guirnalda de la villa. */
export const tankOpening = (a, z, r) => z > TANK.floorM - 1 && z < TANK.floorM + L.doorHM + 0.4 && Math.sin(a) > 0
  && Math.abs(Math.cos(a)) * r < (z < TANK.floorM + 1.3 ? D.halfM : L.exitHalfM) + 0.15;
