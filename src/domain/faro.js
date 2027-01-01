// EL FARO DE PUNTARENAS, calcado de sus fotos: la plazoleta en forma de concha, la torre, la puerta y la escalera de
// caracol que sube por dentro hasta la linterna. Geometría pura, en METROS: `u` sale por la puerta hacia la calle y `v`
// queda a la izquierda de quien sale (en la pantalla, el sur). Medidas y tintas, `materials.json → punta.faro`.
import { spiralTower } from "./spiralTower.js";
import MATERIALS from "../assets/materials.json" with { type: "json" };

export const FARO = MATERIALS.punta.faro;
const T = FARO.tower, S = FARO.stairs, L = FARO.lantern, TAU = Math.PI * 2, RAD = Math.PI / 180;
const mix = (a, b, k) => a + (b - a) * k;

export const DOOR_ANG = FARO.doorDeg * RAD;
/** El radio de afuera de la torre a `z`, y el de adentro. */
export const towerR = (z) => mix(T.baseRM, T.topRM, Math.min(1, Math.max(0, z / T.neckM)));
export const innerR = (z) => towerR(z) - T.wallM;
export const FLOOR_M = T.floorM;
export const PITCH_M = T.floorM / S.turns;
export const STAIR_RISE = PITCH_M / S.stepsPerTurn;
export const TREAD_OFFSET = .04;
/** La torre como caracol (`spiralTower.js`): la misma cuenta que sube el tanque del parque. */
export const FARO_TOWER = spiralTower({ floorM: T.floorM, stairs: S, innerR, door: { v: 0, halfM: T.doorHalfM, outM: T.baseRM, hM: T.doorHM },
  top: { rM: L.rM, innerRM: L.rM * Math.cos(Math.PI / 8), topM: L.topM, slabM: T.slabM, exitDeg: L.exitDeg, exitHalfM: L.exitHalfM, coreRM: L.pedestalRM * 1.1 },
  // el balcón le da la vuelta a la linterna
  deck: (u, v, body) => { const r = Math.hypot(u, v); return r > (T.galleryRM - 0.09) * Math.cos(Math.PI / 32) - T.rail.postM - body - 0.12 ? false : r >= L.rM + body + 0.05 ? true : undefined; },
  covers: (u, v, z) => Math.hypot(u, v) < (z > FLOOR_M - 1 ? T.galleryRM : T.baseRM), pathRM: 1.51, eyeRM: 1.96 });
export const { turnAt, angleOf, wellTurn, floorAt: faroFloorM, roofAt: faroRoofM, standsAt: faroStandsM, covers: inFaro } = FARO_TOWER;
export const doorAngle = FARO.base.gapDeg * RAD;

/** EL CONTORNO DE LA PLAZOLETA: la concha de la foto. Órdenes `[tipo, ...]` en (u, v): el arco grande hacia el mar, una punta a cada
 *  lado y los dos lados hundidos que se cierran hacia la calle. */
export const plazaPath = FARO.plaza.pathM;
export const PLAZA_R = Math.max(...plazaPath.flatMap((q) => { const n = q.slice(1), r = []; for (let i = 0; i < n.length; i += 2) r.push(Math.hypot(n[i], n[i + 1])); return r; }));

// LAS ISLAS DE ARENA junto al abanico (`grounds.beds`): un lado es la curva del abanico; arriba, donde es más ancho, se cierran en
// punta y vuelven a la acera por la MISMA curva en espejo (el eje sale de la punta, girado `axisDeg` para caer a escuadra en la acera).
// Las dos curvas siguen hasta `underM`, por debajo de la acera, que se pinta después: así quedan pegadas a ella
// el costado del abanico, de su parte más ancha a la acera
const fanSide = (() => { const [[, ...a], [, ...n]] = plazaPath, p = [a, n.slice(0, 2), n.slice(2, 4), n.slice(4, 6)], out = []; for (let i = 12; i >= 0; i--) { const t = i / 12, k = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3]; out.push([0, 1].map((q) => p.reduce((m, w, j) => m + w[q] * k[j], 0))); } return out; })();
export const faroBeds = FARO.grounds.beds.map((B) => {
  const [e, p] = fanSide.slice(-2), k = (B.underM - e[0]) / (e[0] - p[0]), one = [...fanSide, [B.underM, e[1] + (e[1] - p[1]) * k]].map(([u, v]) => [u, v * B.side]);
  const [a, b] = one[0], q = 2 * B.axisDeg * RAD * B.side, c = Math.cos(q), s = Math.sin(q), flip = ([u, v]) => [a + (u - a) * c + (v - b) * s, b + (u - a) * s - (v - b) * c];
  const ring = [...one, ...one.slice(1).reverse().map(flip)];
  // …y lo que se pinta sigue derecho hasta la calle, por encima de la acera (`streetM`): el asfalto, que va después, lo corta en su caño
  const far = one.at(-1), long = [...one, [B.streetM, far[1] + (far[1] - one.at(-2)[1]) * (B.streetM - far[0]) / (far[0] - one.at(-2)[0])]], floor = [...long, ...long.slice(1).reverse().map(flip)];
  // sus dos orillas, de la punta a la calle, punto con punto: con ellas se arma la isla levantada (`c2d/faroBeds.js`)
  return { ...B, ring, floor, banks: [long, long.map(flip)], mid: ring.reduce((m, p) => [m[0] + p[0] / ring.length, m[1] + p[1] / ring.length], [0, 0]) };
});
const inRing = (ring, u, v) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [x, y] = ring[i], [X, Y] = ring[j]; if ((y > v) !== (Y > v) && u < (X - x) * (v - y) / (Y - y) + x) c = !c; } return c; };
/** ¿(u, v), en metros del marco de la puerta, está en una isla de arena? */
export const inBed = (u, v) => faroBeds.some((B) => inRing(B.ring, u, v));
/** …¿y se topa con ella un cuerpo de `bodyM`? Hasta la calle: van levantadas, con su bordillo, y no se pasa por encima. */
export const bedHit = (u, v, bodyM) => faroBeds.some((B) => { for (let i = -1; i < 8; i++) if (inRing(B.floor, u + (i < 0 ? 0 : Math.cos(i * TAU / 8) * bodyM), v + (i < 0 ? 0 : Math.sin(i * TAU / 8) * bodyM))) return true; return false; });
/** LO QUE SE PINTA DE LA CONCHA sigue derecho hasta la calle, entre las dos islas de arena y pegado a ellas: sus esquinas del lado de la
 *  calle (`faroBeds[].floor`, de `underM` a `streetM`), de la isla del norte a la del sur, para seguir donde termina `plazaPath`. El asfalto, que va después, la corta en su caño. */
export const plazaStreet = (() => {
  const side = (B) => { const n = (B.floor.length + 1) / 2; return [B.floor[n - 2], B.floor[n - 1]]; };
  const S = faroBeds.find((B) => B.side > 0), N = faroBeds.find((B) => B.side < 0);
  return [...side(N), ...side(S).reverse()];
})();
