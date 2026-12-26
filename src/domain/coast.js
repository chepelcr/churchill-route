// EL PERFIL DE LA COSTA — la cota del suelo donde se acaba la tierra: la arena baja en diagonal hasta el agua y el fondo sigue
// bajando. Sale del ráster y de nada más: por celda, a qué distancia tiene la tierra, el malecón, la arena y el agua. Puro, sin
// mundo ni DOM (`render/coast.js` le da las celdas; `tools/test-coast.mjs` lo prueba). Perillas: `water.json → coast` y `level`.
import WATER from "../assets/water.json" with { type: "json" };
import { SURFACE } from "./vocabulary.generated.js";

const { min, max } = Math, mix = (a, b, t) => a + (b - a) * t, ease = (t) => { const k = min(1, max(0, t)); return k * k * (3 - 2 * k); };
const L = WATER.level, C = WATER.coast;
export const MEAN_M = (L.lowM + L.highM) / 2;
/** Cuánto sube o baja la marea sobre la media, en metros. */
export const tideLift = (tide) => L.lowM + (L.highM - L.lowM) * min(1, max(0, tide)) - MEAN_M;
/** La cota media del agua donde el terreno está a `z`: la del mar en la costa, la de su orilla en un río de los cerros. */
export const waterLevel = (z) => mix(MEAN_M, z - L.riverM, ease((z - L.hillM[0]) / (L.hillM[1] - L.hillM[0])));

// distancia (en celdas) a la celda más cercana que cumple, en dos barridos
function distances(cls, n, is, far) {
  const D = new Float32Array(n * n), d2 = Math.SQRT2;
  for (let i = 0; i < D.length; i++) D[i] = is(cls[i]) ? 0 : far;
  for (let y = 0; y < n; y++) for (let x = 0, i = y * n; x < n; x++, i++) {
    let v = D[i]; if (v === 0) continue;
    if (x) v = min(v, D[i - 1] + 1);
    if (y) { v = min(v, D[i - n] + 1); if (x) v = min(v, D[i - n - 1] + d2); if (x < n - 1) v = min(v, D[i - n + 1] + d2); }
    D[i] = v;
  }
  for (let y = n - 1; y >= 0; y--) for (let x = n - 1, i = y * n + x; x >= 0; x--, i--) {
    let v = D[i]; if (v === 0) continue;
    if (x < n - 1) v = min(v, D[i + 1] + 1);
    if (y < n - 1) { v = min(v, D[i + n] + 1); if (x < n - 1) v = min(v, D[i + n + 1] + d2); if (x) v = min(v, D[i + n - 1] + d2); }
    D[i] = v;
  }
  return D;
}

/**
 * La cota de una ventana de `n`×`n` celdas (`cls`: su clase de superficie; `ground(x, y)`: la cota del terreno en esa celda).
 * `pocket(x, y)`: 1 donde la arena entre dos malecones tiene que quedar bajo la pleamar.
 * `flush(x, y)`: 1 donde la arena llega al ras de la acera, sin escalón: ahí no hay muro.
 * `step(x, y)`: cuánto (m) baja ahí la arena respecto a la acera: el escaloncito con bordillo.
 * `low`: el suelo de abajo —arena y fondo—, también bajo los muelles y los malecones; `solid`: 1 donde encima hay tierra firme.
 */
export function coastProfile(cls, n, cellM, ground, pocket = () => 0, flush = () => 0, step = () => 0) {
  const far = C.reachM / cellM, PAVED = new Set([SURFACE.MALECON, SURFACE.BOULEVARD, SURFACE.ACERA]), paved = (c) => PAVED.has(c), land = (c) => c !== SURFACE.WATER && c !== SURFACE.BEACH && c !== SURFACE.BRIDGE && !paved(c);
  // un hilo de agua de una o dos celdas en medio de la tierra es un resto del mapa, no agua: se seca
  const deepIn = distances(cls, n, (c) => c !== SURFACE.WATER, 6), core = distances(Uint8Array.from(deepIn, (d) => (d > 1.9 ? 1 : 0)), n, (c) => c === 1, 6);
  const isWet = Uint8Array.from(cls, (c, i) => (c === SURFACE.WATER && core[i] < 4 ? 1 : 0));
  cls = Uint8Array.from(cls, (c, i) => (c === SURFACE.WATER && !isWet[i] ? SURFACE.LAND : c));
  const dw = distances(cls, n, (c) => c === SURFACE.WATER, far), ds = distances(cls, n, (c) => c === SURFACE.BEACH, far);
  const dl = distances(cls, n, land, far), dm = distances(cls, n, paved, far);
  const low = new Float32Array(n * n), solid = new Uint8Array(n * n);
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
    const c = cls[i], gz = ground(x, y);
    if (land(c) || paved(c)) solid[i] = 1;
    if (dw[i] >= far && ds[i] >= far) { low[i] = gz; continue; }
    const S0 = waterLevel(gz), firm = min(dl[i], dm[i]), wet = ease(pocket(x, y)), wM = max(wet, ease(dl[i] / (dl[i] + dm[i] || 1) * 1.6 - 0.3) * (1 - flush(x, y))), foot = gz - C.stepM, top = mix(gz, mix(min(foot, S0 - MEAN_M + C.pocketM), foot, 1 - wet), wM);
    if (c === SURFACE.BEACH || (c !== SURFACE.WATER && ds[i] < dw[i])) { low[i] = mix(top, S0, max(0, firm - 0.5) / (max(0, firm - 0.5) + dw[i] || 1)); continue; }
    const out = min(ds[i], firm), sandy = firm / (firm + ds[i] || 1);
    low[i] = max(S0 - MEAN_M + C.floorM, S0 - (1 - sandy) * C.wallM - out * cellM * C.slope);
  }
  // la escalera del ráster se alisa: sin esto la línea del agua sale a dientes
  const tmp = new Float32Array(n * n);
  for (let pass = 0; pass < C.smooth; pass++) {
    tmp.set(low);
    for (let y = 1; y < n - 1; y++) for (let x = 1, i = y * n + 1; x < n - 1; x++, i++) {
      if (dw[i] >= far && ds[i] >= far) continue;
      low[i] = (tmp[i] * 4 + (tmp[i - 1] + tmp[i + 1] + tmp[i - n] + tmp[i + n]) * 2 + tmp[i - n - 1] + tmp[i - n + 1] + tmp[i + n - 1] + tmp[i + n + 1]) / 16;
    }
  }
  // al ras de la acera, sin repisa: junto al piso la arena está a su misma cota, aunque el ráster vaya a escalones
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) { const f = flush(x, y), firm = min(dl[i], dm[i]); if (f > 0 && firm < 7) low[i] = mix(low[i], ground(x, y) - step(x, y), f * (1 - ease((firm - 2) / 5))); }
  return { low, solid, wet: dw };
}
