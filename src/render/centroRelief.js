// LAS LOMAS DE LAS ISLAS VERDES — cuánto sube el césped de un lugar del centro cívico (`relief` en
// content/world/centro.json, que el mundo lleva en `manifest.centro.places[].relief`).
//
// En el Parque Mora y Cañas las islas no son planas: cada una es una loma de un metro que baja en talud hacia
// los senderos y la acera (la foto desde la calle). Una isla es lo que en la cuadra queda de césped: adentro del
// contorno del lugar (`own`) y de su recorte (`relief.clip`), afuera de todo piso (`paved`) y de toda estructura
// parada en el suelo, y sobre `land` del ráster — eso deja afuera la acera y la calzada. La loma sube con la
// DISTANCIA al borde de la isla: `heightM` · suave(d / `slopeM`). La distancia se mide en una malla propia de
// medio metro con los pisos en VECTOR, así el pie de la loma cae donde se pinta el sendero y no en la escalera
// del ráster (que es de 1,28 m).
//
// La leen la vista 3D (`three/ground.js` levanta el suelo de cerca; `three/collector.js` sube lo que crece en él)
// y el lienzo (`c2d/centro.js → paintRelief` la sombrea con el sol). Sin un lugar con `relief`, vale 0.
import MATERIALS from "../assets/materials.json" with { type: "json" };
import { sunDirection3, sunlight, sunVisibility } from "./sun.js";
import { WORLD2D as W } from "../world2d/index.js";
import { SURFACE } from "../domain/vocabulary.generated.js";

const CELL_M = 0.5;
const fields = new Map();   // lugar → malla (sólo cuando sus mosaicos ya llegaron)

const box = (pts) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]);
  }
  return { x0, y0, x1, y1 };
};
function inside(x, y, pts) {
  let hit = false;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
const smooth = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

function build(place) {
  const R = place.relief, ppm = W.PX_PER_M, cell = CELL_M * ppm, bc = box(R.clip), bo = box(place.own);
  const x0 = Math.max(bc.x0, bo.x0), y0 = Math.max(bc.y0, bo.y0), x1 = Math.min(bc.x1, bo.x1), y1 = Math.min(bc.y1, bo.y1);
  // la malla se arma una vez, y sólo con el ráster de debajo ya en memoria: sin él todo sería «agua»
  for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1], [(x0 + x1) / 2, (y0 + y1) / 2]]) {
    if (W.tileResident && !W.tileResident(x, y)) return null;
  }
  const w = Math.ceil((x1 - x0) / cell) + 1, h = Math.ceil((y1 - y0) / cell) + 1;
  const holes = [...place.paved.map((s) => s.pts),
    ...place.structures.flatMap((S) => S.tiers.filter((t) => t.z0 === 0 && t.pts).map((t) => t.pts))]
    .map((pts) => ({ pts, b: box(pts) }));
  const INF = 1e9, d = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = x0 + i * cell, y = y0 + j * cell;
    let lawn = inside(x, y, place.own) && inside(x, y, R.clip) && W.surfaceAt(x, y) === SURFACE.LAND;
    if (lawn) for (const H of holes) if (x >= H.b.x0 && x <= H.b.x1 && y >= H.b.y0 && y <= H.b.y1 && inside(x, y, H.pts)) { lawn = false; break; }
    d[j * w + i] = lawn ? INF : 0;
  }
  // la distancia al borde, en celdas (chaflán 1–√2, dos pasadas)
  const D2 = Math.SQRT2;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i;
    if (!d[k]) continue;
    let v = d[k];
    if (i > 0) v = Math.min(v, d[k - 1] + 1);
    if (j > 0) { v = Math.min(v, d[k - w] + 1); if (i > 0) v = Math.min(v, d[k - w - 1] + D2); if (i < w - 1) v = Math.min(v, d[k - w + 1] + D2); }
    d[k] = v;
  }
  for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) {
    const k = j * w + i;
    if (!d[k]) continue;
    let v = d[k];
    if (i < w - 1) v = Math.min(v, d[k + 1] + 1);
    if (j < h - 1) { v = Math.min(v, d[k + w] + 1); if (i < w - 1) v = Math.min(v, d[k + w + 1] + D2); if (i > 0) v = Math.min(v, d[k + w - 1] + D2); }
    d[k] = v;
  }
  // el borde de la isla está a media celda de la primera celda de césped
  const z = new Float32Array(w * h);
  for (let k = 0; k < w * h; k++) z[k] = d[k] ? R.heightM * smooth((d[k] - 0.5) * CELL_M / R.slopeM) : 0;
  return { x0, y0, x1: x0 + (w - 1) * cell, y1: y0 + (h - 1) * cell, w, h, cell, z };
}

function fieldOf(place) {
  let F = fields.get(place);
  if (!F) { F = build(place); if (F) fields.set(place, F); }
  return F;
}

/** El rumbo es el del sol. Limitar su elevación mantiene visibles los taludes desde arriba. */
export function reliefSun() {
  const light = Math.min(1, sunlight()) * sunVisibility();
  const ray = sunDirection3(), horizontal = Math.hypot(ray.x, ray.y);
  const elevation = Math.min(ray.elevationRad, MATERIALS.centro.relief.maxElevDeg * Math.PI / 180);
  // Cerca del cenit la componente horizontal se desvanece sin inventar un rumbo.
  const k = Math.cos(elevation) / Math.max(0.05, horizontal);
  return { light, direction: [ray.x * k, ray.y * k, Math.sqrt(Math.max(0, 1 - (horizontal * k) ** 2))] };
}

/** Las mallas de los lugares con lomas (las que ya se pudieron armar). */
export function reliefFields() {
  const C = W.CENTRO, out = [];
  if (!C) return out;
  for (const place of C.places) if (place.relief) { const F = fieldOf(place); if (F) out.push({ place, F }); }
  return out;
}

/** ¿Cae el rectángulo (px de mundo) sobre alguna loma? (el suelo de cerca se arma más fino ahí) */
export function reliefTouches(x0, y0, x1, y1) {
  const C = W.CENTRO;
  if (!C) return false;
  for (const place of C.places) {
    if (!place.relief) continue;
    const b = box(place.relief.clip);
    if (x1 >= b.x0 && x0 <= b.x1 && y1 >= b.y0 && y0 <= b.y1) return true;
  }
  return false;
}

/** ¿Hay una loma bajo el rectángulo que todavía no se puede armar (su ráster no llegó)? El suelo de cerca
 *  espera: armado antes, ese trozo quedaría plano para siempre. */
export function reliefPending(x0, y0, x1, y1) {
  const C = W.CENTRO;
  if (!C) return false;
  for (const place of C.places) {
    if (!place.relief) continue;
    const b = box(place.relief.clip);
    if (x1 >= b.x0 && x0 <= b.x1 && y1 >= b.y0 && y0 <= b.y1 && !fieldOf(place)) return true;
  }
  return false;
}

/** Cuántos metros sube el suelo en (x, y) px de mundo: 0 fuera de las islas. */
export function reliefAt(x, y) {
  const C = W.CENTRO;
  if (!C) return 0;
  for (const place of C.places) {
    if (!place.relief) continue;
    const F = fieldOf(place);
    if (!F || x < F.x0 || y < F.y0 || x > F.x1 || y > F.y1) continue;
    const fx = (x - F.x0) / F.cell, fy = (y - F.y0) / F.cell;
    const i = Math.min(F.w - 2, Math.floor(fx)), j = Math.min(F.h - 2, Math.floor(fy)), a = fx - i, b = fy - j, k = j * F.w + i, Z = F.z;
    return (Z[k] * (1 - a) + Z[k + 1] * a) * (1 - b) + (Z[k + F.w] * (1 - a) + Z[k + F.w + 1] * a) * b;
  }
  return 0;
}
