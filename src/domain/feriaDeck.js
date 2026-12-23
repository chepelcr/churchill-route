// EL TABLADO DE LA FERIA ES UN PISO MÁS ALTO, y su cota es ésta para todos: lo que se para en él (el recolector 3D), quien lo
// camina (`game/parkWalk.js`), la cámara y el vehículo. Plano adentro del lote, a `materials.json → feria.deck.riseM` sobre el
// malecón (`deckLevel`: el tablado es un muelle a nivel, y donde el terreno cae hacia el mar los pilotes son más largos), y una cuesta pareja a lo largo de la rampa, de la calle a la boca. La vista 2D no lo levanta: ahí el tablado es
// el plano de la pantalla y su canto baja (`feriaDeck.js → drawSides`).
import MATERIALS from "../assets/materials.json" with { type: "json" };
import { WORLD2D as W } from "../world2d/index.js";

export const DECK_RISE_M = MATERIALS.feria.deck.riseM;

export function insideRing(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

let lots = null;
function prepared() {
  if (lots) return lots;
  lots = (W.FERIA || []).filter((L) => L.polys?.length).map((L) => {
    const [sx, sy] = L.sea || [0, 1], ramps = (L.ramp || []).map((pts) => {
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < pts.length; i += 2) { const s = pts[i] * sx + pts[i + 1] * sy; lo = Math.min(lo, s); hi = Math.max(hi, s); }
      return { pts, lo, hi };
    });
    const xs = [], ys = [];
    for (const r of [...L.polys, ...(L.islet || []), ...(L.ramp || [])]) for (let i = 0; i < r.length; i += 2) { xs.push(r[i]); ys.push(r[i + 1]); }
    return { L, sx, sy, ramps, x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
  });
  return lots;
}

/** La cota (m) de las tablas de un lote: la del malecón en su centro o en su boca —la más alta— más `riseM`. 0 si no ha llegado su tile. */
export function deckLevel(L) {
  if (L._level) return L._level;
  if (!W.tileResident(L.cx, L.cy)) return 0;
  const g = L.entrance;
  return (L._level = Math.max(W.groundZAt(L.cx, L.cy), g ? W.groundZAt(g.x, g.y) : 0) + DECK_RISE_M);
}

/** ¿(x, y) px cae en EL ISLOTE del lote (`islet`)? Se pisa al nivel del tablado, pero su suelo lo pone la isla (`domain/isle.js`). */
export const inIslet = (L, x, y) => !!L?.islet?.some((r) => insideRing(x, y, r));

/** Cuántos metros sube el piso de la feria sobre el terreno en (x, y) px: 0 afuera, lo que falte hasta su nivel adentro, la cuesta en la rampa. */
export function deckRise(x, y) {
  for (const o of prepared()) {
    if (x < o.x0 || x > o.x1 || y < o.y0 || y > o.y1) continue;
    const level = deckLevel(o.L), up = level ? Math.max(0, level - W.groundZAt(x, y)) : DECK_RISE_M;
    if (o.L.polys.some((r) => insideRing(x, y, r)) || inIslet(o.L, x, y)) return up;
    for (const r of o.ramps) if (insideRing(x, y, r.pts)) {
      return up * Math.max(0, Math.min(1, (x * o.sx + y * o.sy - r.lo) / (r.hi - r.lo)));
    }
  }
  return 0;
}
/** El rectángulo (px) de cada lote con su rampa: `{ L, x0, y0, x1, y1 }`. */
export const deckLots = prepared;
