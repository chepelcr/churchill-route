// LA COSTA DEL MUNDO: el perfil de `domain/coast.js` por mosaico, guardado mientras el mosaico esté residente. De aquí leen la
// cota de la arena y del fondo el suelo de cerca, el terreno de lejos, el agua y lo que se para en la playa.
import WATER from "../assets/water.json" with { type: "json" };
import MATERIALS from "../assets/materials.json" with { type: "json" };
import { WORLD2D as W } from "../world2d/index.js";
import { state } from "../game/state.js";
import { coastProfile, MEAN_M, tideLift, waterLevel } from "../domain/coast.js";
import { deckLots, deckRise, insideRing } from "../domain/feriaDeck.js";
import { deckAt } from "../game/ferries.js";
import { dockAt, FM } from "../game/ferryDock.js";
import { onIsle } from "../game/isleWalk.js";
import { talusCells } from "./c2d/punta.js";
import { SURFACE } from "../domain/vocabulary.generated.js";
const CURB = MATERIALS.malecon.curb;

const CELL = W.CELL, T = W.TILE_PX, N = T / CELL, cellM = CELL / W.PX_PER_M, PAD = Math.ceil(WATER.coast.reachM / cellM) + 2, SIDE = N + 2 * PAD;
/** Lo que se dibuja y pasa por ENCIMA del agua —el tablado de la feria, un ferry amarrado, su plataforma— no es tierra: debajo sigue
 *  el mar. La clase de la superficie, vista así. */
// EL BALNEARIO NO ES COSTA: su cuadra guarda en el ráster celdas de agua (las piscinas y sobras de cuando era una poza), y tomadas por mar
// abrían huecos a cuadritos en el césped y en el borde de las piscinas, que tienen su propio vaso (`three/sea.js → buildPool`)
let lawns = null;
const dryLawn = (x, y) => { lawns ??= (W.PUNTA?.grounds || []).filter((g) => g.use === "lawn").map(({ pts }) => { const b = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < pts.length; i += 2) { b[0] = Math.min(b[0], pts[i]); b[1] = Math.min(b[1], pts[i + 1]); b[2] = Math.max(b[2], pts[i]); b[3] = Math.max(b[3], pts[i + 1]); } return { pts, b }; }); return lawns.some(({ pts, b }) => x > b[0] && x < b[2] && y > b[1] && y < b[3] && insideRing(x, y, pts)); };
export function classAt(x, y) {
  const c = W.surfaceAt(x, y);
  for (const h of W.PUNTA?.heads || []) if (Math.abs(x - h.x) < h.r && Math.hypot(x - h.x, y - h.y) < h.r) return SURFACE.MALECON;
  if ((c === SURFACE.WATER || c === SURFACE.BEACH) && dryLawn(x, y)) return SURFACE.LAND;
  if (c === SURFACE.WATER) return c;
  for (const o of deckLots()) if (x > o.x0 && x < o.x1 && y > o.y0 && y < o.y1 && o.L.polys.some((r) => insideRing(x, y, r))) return SURFACE.BRIDGE;
  const d = dockAt(x, y, 6); return d ? d.hull ? SURFACE.WATER : SURFACE.BRIDGE : c;
}
/** ¿Se ve la arena o el agua en (x, y), sin piso firme encima? */
export function openAt(x, y) { const c = classAt(x, y); return c === SURFACE.WATER || c === SURFACE.BEACH || (c === SURFACE.BRIDGE && W.surfaceAt(x, y) !== c); }
const fields = new Map(), DRY = { dry: true };
/** Cuánto está el agua sobre su media ahora mismo, en metros. */
export const tideNow = () => tideLift(Number.isFinite(state.tide) ? state.tide : 0.5);
export { MEAN_M, waterLevel };

// los ocho vecinos, para saber si el borde se midió con ellos o hay que volver a medirlo
const around = (tc, tr) => { let k = 0; for (let y = -1, b = 1; y <= 1; y++) for (let x = -1; x <= 1; x++, b <<= 1) { const X = (tc + x + 0.5) * T, Y = (tr + y + 0.5) * T; if (X < 0 || Y < 0 || X > W.W || Y > W.H || W.tileResident(X, Y)) k |= b; } return k; };

/** La costa del mosaico (`tc`, `tr`), o null si no ha llegado; `dry`: ahí no hay costa. */
export function coastTile(tc, tr) {
  const key = tc + ":" + tr, seen = around(tc, tr);
  if (!(seen & 16)) return null;
  const was = fields.get(key); if (was && was.seen === seen) return was.F;
  const cls = new Uint8Array(SIDE * SIDE), x0 = tc * T - PAD * CELL, y0 = tr * T - PAD * CELL; let any = false;
  for (let y = 0, i = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++, i++) {
    // de un vecino que no ha llegado se repite la orilla propia
    let X = x0 + (x + 0.5) * CELL, Y = y0 + (y + 0.5) * CELL; const bit = 1 << ((y < PAD ? 0 : y < PAD + N ? 1 : 2) * 3 + (x < PAD ? 0 : x < PAD + N ? 1 : 2));
    if (!(seen & bit)) { X = Math.min(Math.max(X, tc * T + 1), (tc + 1) * T - 1); Y = Math.min(Math.max(Y, tr * T + 1), (tr + 1) * T - 1); }
    const c = cls[i] = classAt(X, Y); if (c === SURFACE.WATER || c === SURFACE.BEACH) any = true;
  }
  let F = DRY;
  if (any) {
    // la cota del terreno cambia despacio: se mide cada ocho celdas
    const G = 8, m = Math.ceil(SIDE / G) + 1, g = new Float32Array(m * m);
    for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) g[b * m + a] = W.groundZAt(Math.min(W.W - 1, Math.max(0, x0 + a * G * CELL)), Math.min(W.H - 1, Math.max(0, y0 + b * G * CELL)));
    const ground = (x, y) => { const a = x / G, b = y / G, i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * m + i; return (g[k] * (1 - u) + g[k + 1] * u) * (1 - v) + (g[k + m] * (1 - u) + g[k + m + 1] * u) * v; };
    // entre los malecones del Faro la arena queda baja, para que la marea la cubra hasta las esquinas; en el Paseo, un metro bajo la acera
    const G0 = Math.min(...(W.PUNTA?.greens || []).flatMap((q) => q.pts.filter((_, i) => i % 2 === 0))), low = (x, y) => (Y0(y) ? Math.min(1, Math.max(0, (G0 + 40 - (x0 + x * CELL)) / 120)) : 0), Y0 = (y) => { const Y = y0 + y * CELL; return Y > 18500 && Y < 20600; };
    // el muro termina con las franjas: de la vuelta del parqueo al Muelle de Cruceros (`punta.flush`) la arena sube hasta la acera
    const FL = W.PUNTA?.flush || [], flush = (x, y) => { const X = x0 + x * CELL; let k = 0; if (Y0(y)) for (const [a, b] of FL) k = Math.max(k, Math.min(1, (X - a - 20) / 60, (b - X) / 60)); return k; };
    // el escaloncito de la acera gris a la playa, con su bordillo (`punta.curb`): se apaga al llegar a la calle de tierra
    const CB = W.PUNTA?.curb?.[0]?.pts, cx0 = CB?.[0], cx1 = CB?.[CB.length - 2], step = (x) => (CB ? CURB.dropM * Math.min(1, Math.max(0, (x0 + x * CELL - cx0 + 60) / 40)) * Math.min(1, Math.max(0, (cx1 + 30 - x0 - x * CELL) / 50)) : 0);
    F = { ...coastProfile(cls, SIDE, cellM, ground, low, flush, step), x0, y0, ground, tc, tr };
  }
  if (any) talus(F);
  fields.set(key, { seen, F });
  for (const k of fields.keys()) { const [a, b] = k.split(":"); if (!W.tileResident((+a + 0.5) * T, (+b + 0.5) * T)) fields.delete(k); }
  return F;
}
/** EL TALUD DE PIEDRAS ES TERRENO: del canto del piso la arena baja en diagonal hasta donde pisa la última fila (`punta.js → talusCells`). */
export const talusFoot = (gz, wideM, foot) => Math.max(gz - wideM * 0.75, Math.min(gz - 0.8, foot));
function talus(F) {
  F.rock = new Float32Array(SIDE * SIDE);
  const was = F.low.slice(); talusCells(F.x0, F.y0, SIDE, CELL, (i, d, wide, fx, fy) => {
    if (F.solid[i] && d > 0.12) return;
    const a = Math.min(SIDE - 1, Math.max(0, Math.floor((fx - F.x0) / CELL))), b = Math.min(SIDE - 1, Math.max(0, Math.floor((fy - F.y0) / CELL))), gz = F.ground(i % SIDE, (i / SIDE) | 0);
    F.rock[i] = Math.min(1, Math.max(0, (0.95 - d) * 3));
    F.low[i] = gz - 0.1 + (talusFoot(gz, wide / W.PX_PER_M, was[b * SIDE + a]) - gz + 0.1) * Math.max(0, d);
  });
}
const tileAt = (x, y) => coastTile(Math.floor(x / T), Math.floor(y / T));
function sample(F, A, x, y) {
  const a = (x - F.x0) / CELL - 0.5, b = (y - F.y0) / CELL - 0.5, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, k = j * SIDE + i;
  return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + SIDE] * (1 - u) + A[k + SIDE + 1] * u) * v;
}
/** La cota de la arena o del fondo en (x, y) px; donde no hay costa, la del terreno. */
export function lowAt(x, y) { const F = tileAt(x, y); return !F || F.dry ? W.groundZAt(x, y) : sample(F, F.low, x, y); }
/** Cuánto es piedra, y no arena, el suelo en (x, y): el talud de la escollera. */
export function rockAt(x, y) { const F = tileAt(x, y); return F?.rock ? sample(F, F.rock, x, y) : 0; }
/** …y con la tierra firme en su cota: lo que se ve de lejos y lo que el agua tiene debajo. */
export function bedCell(F, i) { return F.solid[i] ? F.ground(i % SIDE, (i / SIDE) | 0) : F.low[i]; }
/** ¿Hay arena o agua en el rectángulo (px)? */
export function coastIn(x0, y0, x1, y1) {
  const F = tileAt((x0 + x1) / 2, (y0 + y1) / 2); if (!F || F.dry) return false;
  const a0 = Math.max(0, Math.floor((x0 - F.x0) / CELL)), a1 = Math.min(SIDE - 1, Math.ceil((x1 - F.x0) / CELL)), b0 = Math.max(0, Math.floor((y0 - F.y0) / CELL)), b1 = Math.min(SIDE - 1, Math.ceil((y1 - F.y0) / CELL));
  for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) if (!F.solid[b * SIDE + a]) return true;
  return false;
}
/** Cuánto más abajo que el terreno se para algo en (x, y): en la arena, su pendiente; en el agua, a flote. */
export function coastDrop(x, y, aboard = false) {
  const D = dockAt(x, y), ship = aboard && deckAt(x, y);
  // la cubierta de un ferry flota: sube y baja con la marea, y la plataforma de entrada se inclina lo que haga falta
  if (ship || D?.t !== undefined) { const z = W.groundZAt(x, y), at = ship || D.D, deck = waterLevel(W.groundZAt(at.x, at.y)) + tideNow() + FM.deckM; if (ship) return deck - z; const [hx, hy] = D.D.hinge, quay = W.groundZAt(hx, hy); return quay + (deck - quay) * D.t - z; }
  const c = classAt(x, y); if (c !== SURFACE.WATER && c !== SURFACE.BEACH) return 0;
  const F = tileAt(x, y); if (!F || F.dry || deckRise(x, y) > 0 || onIsle(x, y)) return 0;
  const z = W.groundZAt(x, y), low = sample(F, F.low, x, y); return (c === SURFACE.WATER ? Math.max(low, waterLevel(z) + tideNow()) : low) - z;
}
export const GRID = { SIDE, PAD, N, cellM };

/** Metros al agua en la misma retícula filtrada que la playa. El audio nunca
 *  fuerza la construcción de un mosaico: para el lienzo basta el sondeo local. */
export function metresToWater(x, y) {
  const F = fields.get(Math.floor(x / T) + ":" + Math.floor(y / T))?.F;
  if (F) return F.dry ? Infinity : sample(F, F.wet, x, y) * cellM;
  if (W.inWater(x, y)) return 0;
  for (let m = 4; m < WATER.coast.reachM; m += 5) {
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6, X = x + Math.cos(a) * m * W.PX_PER_M, Y = y + Math.sin(a) * m * W.PX_PER_M;
      if (W.tileResident(X, Y) && W.inWater(X, Y) && !dryLawn(X, Y)) return m;
    }
  }
  return Infinity;
}
