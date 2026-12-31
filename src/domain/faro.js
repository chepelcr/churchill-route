// EL FARO DE PUNTARENAS, calcado de sus fotos: la plazoleta en forma de concha, la torre, la puerta y la escalera de
// caracol que sube por dentro hasta la linterna. Geometría pura, en METROS: `u` sale por la puerta hacia la calle y `v`
// queda a la izquierda de quien sale (en la pantalla, el sur). Medidas y tintas, `materials.json → punta.faro`.
import MATERIALS from "../assets/materials.json" with { type: "json" };

export const FARO = MATERIALS.punta.faro;
const T = FARO.tower, S = FARO.stairs, L = FARO.lantern, TAU = Math.PI * 2, RAD = Math.PI / 180;
const wrap = (a) => ((a % TAU) + TAU) % TAU, mix = (a, b, k) => a + (b - a) * k;

export const DOOR_ANG = FARO.doorDeg * RAD;
/** El radio de afuera de la torre a `z`, y el de adentro. */
export const towerR = (z) => mix(T.baseRM, T.topRM, Math.min(1, Math.max(0, z / T.neckM)));
export const innerR = (z) => towerR(z) - T.wallM;
export const FLOOR_M = T.floorM;
export const PITCH_M = T.floorM / S.turns;
export const STAIR_RISE = PITCH_M / S.stepsPerTurn;
export const TREAD_OFFSET = .04;
const START = S.startDeg * RAD, WELL = S.wellDeg * RAD;
/** El giro de la escalera en (u, v), 0..2π desde su primer escalón. */
export const turnAt = (u, v) => wrap(Math.atan2(v, u) - START);
/** El ángulo del marco para el giro `a`. */
export const angleOf = (a) => a + START;
export const wellTurn = WELL;
// El pelo y los hombros son más anchos que el círculo de los pies. A la altura
// de la cabeza el fuste se estrecha y en el último tramo ya asoma la losa.
const headM = 3.2, shoulder = (body) => body + 0.35;
const reach = (z, body) => Math.min(innerR(z + headM) - 0.1,
  mix(innerR(0), L.rM * 0.9, Math.min(1, Math.max(0, z) / (FLOOR_M - headM - T.slabM)))) - shoulder(body);
export const doorAngle = FARO.base.gapDeg * RAD;
const outAng = L.exitDeg * RAD;
/** Lo que se aparta (u, v) del eje de la salida al balcón, y cuánto avanza por él. */
const gateway = (u, v) => [u * Math.cos(outAng) + v * Math.sin(outAng), Math.abs(-u * Math.sin(outAng) + v * Math.cos(outAng))];

/** Los pisos que hay en (u, v), de abajo arriba. */
function floors(u, v) {
  const r = Math.hypot(u, v), a = turnAt(u, v), out = [0];
  if (r <= innerR(0)) for (let k = 0; k < S.turns; k++) out.push((k + a / TAU) * PITCH_M);
  if (r >= L.rM * 0.9 || a <= WELL) out.push(FLOOR_M);
  return out;
}
/** El piso del Faro bajo quien tiene los pies a `z`: el más alto al que alcanza de un paso. */
export function faroFloorM(u, v, z = 0) {
  let best = 0;
  for (const f of floors(u, v)) if (f <= z + (f === FLOOR_M ? 0.29 : 0.5) && f > best) best = f;
  return best;
}
/** El cielo raso sobre (u, v) para quien pisa a `z`, o null al aire libre. */
export function faroRoofM(u, v, z) {
  const r = Math.hypot(u, v);
  if (z > FLOOR_M - 0.4) return r < L.rM ? L.topM : null;
  if (r > innerR(z)) return null;
  let top = turnAt(u, v) <= WELL ? FLOOR_M : L.topM;   // sobre el último tramo está abierto
  for (const f of floors(u, v)) if (f > z + 1.4 && f < top) top = f;
  return top - 0.15;
}
/** ¿Cabe un cuerpo de radio `body` en (u, v) con los pies a `z`? Sólo adentro de la torre y en el balcón. */
export function faroStandsM(u, v, z, body) {
  const r = Math.hypot(u, v), f = faroFloorM(u, v, z);
  if (Math.abs(f - z) > 0.29) return false;
  if (r < S.coreRM + 0.25 + shoulder(body)) return false;  // también los apliques del eje
  if (f === FLOOR_M) {
    if (r > (T.galleryRM - 0.09) * Math.cos(Math.PI / 32) - T.rail.postM - body - 0.12) return false;
    if (r >= L.rM + body + 0.05) return true;
    if (r < L.pedestalRM * 1.1 + shoulder(body)) return false;
    const [ahead, aside] = gateway(u, v);
    // El vano permite cruzar el marco exterior. Cerca del eje todavía
    // manda la baranda radial que protege el hueco del caracol.
    if (r >= L.rM * Math.cos(Math.PI / 8) - shoulder(body) && ahead > 0 && aside < L.exitHalfM - body - 0.1) return true;
    const a = turnAt(u, v);
    // La baranda del hueco es un segmento radial, no una pared circular.
    return r <= L.rM * Math.cos(Math.PI / 8) - shoulder(body)
      && a <= WELL && r * Math.sin(WELL - a) > body + 0.13;
  }
  if (f === 0 && u > 0 && Math.abs(v) <= T.doorHalfM - shoulder(body) && r > reach(0, body) - 0.35) return true;
  if (r > reach(f, body)) return false;
  // Debajo del primer tramo tiene que caber también la cabeza.
  const low = turnAt(u, v) / TAU * PITCH_M;
  return f > 0 || low < 0.001 || low >= headM + 0.25;
}
/** ¿Está (u, v) en lo que el Faro ocupa: la torre, o arriba su balcón? */
export const inFaro = (u, v, z) => Math.hypot(u, v) < (z > FLOOR_M - 1 ? T.galleryRM : T.baseRM);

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
