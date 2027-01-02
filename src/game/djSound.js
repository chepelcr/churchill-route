// CÓMO SE OYE LA TARIMA DONDE ESTÁS PARADO, al volante y a pie: desde los PARLANTES de verdad. Las dos columnas de la tarima
// (`feriaAssets.json → dj.view3d.speakers`), cada una con su canal, y los de la feria (`materials.json → feria.speakers`): la torre
// de cada esquina y las cajas colgadas de los postes, que llevan la misma música hasta el fondo. Cada uno llega por su lado, según
// hacia dónde se mira. De lejos, además de bajar, se opaca. Las distancias, en `audio.json → voices.dj`; de dónde sale la música
// (`source`), también.
import { WORLD2D as W } from "../world2d/index.js";
import { PX_PER_M as ppm } from "../domain/units.js";
import { speakersOf } from "../domain/feriaPosts.js";
import { FACING_OFFSET, contactR } from "./attractionContact.js";
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import AUDIO from "../assets/audio.json" with { type: "json" };

const art = FERIA.dj, V = art.view3d, CFG = AUDIO.voices.dj, SOFT_M = 4, { hypot, max, min, sqrt, cos, sin, PI } = Math;
const clamp = (v) => max(0, min(1, v)), fall = (K, m) => clamp((K.reachM - m) / (K.reachM - K.nearM));

/** Las dos columnas de parlantes de la tarima `A`, en px del mundo: la de la izquierda de quien la mira, y la otra. */
export function djSpeakers(A) {
  const r = contactR(A), rot = (A.ang || 0) + FACING_OFFSET[art.facing || "+x"], c = cos(rot), s = sin(rot);
  const [ou, ov] = (V.originK || [0, 0]).map((k) => k * r), [su, sv] = V.speakers.atM;
  return [-1, 1].map((e) => { const u = ou + e * su * ppm, v = ov + sv * ppm; return { x: A.x + u * c - v * s, y: A.y + u * s + v * c }; });
}
/** El nivel (0…1) a `m` metros de una columna de la tarima. */
export function djLevelAt(m) { return fall(CFG, m) ** 2; }

/** Lo que le toca a cada oído de algo que suena en `q`, oyendo en `p` y mirando a `yaw`, sin perder fuerza: [izquierdo, derecho, metros]. */
export function earsOf(p, q, yaw, panK = CFG.panK) {
  const dx = (q.x - p.x) / ppm, dy = (q.y - p.y) / ppm, a = (1 + panK * (dy * cos(yaw) - dx * sin(yaw)) / hypot(dx, dy, SOFT_M)) * PI / 4;
  return [cos(a), sin(a), hypot(dx, dy)];
}

const MUTE = Object.freeze({ level: 0, clear: 0, ears: [1, 0, 0, 1] });
/**
 * Lo que se oye en `p` mirando a `yaw` (sin decirlo, al norte: como se ve la pantalla al volante):
 *   level — qué tan fuerte (0…1)
 *   clear — qué tan abierto (0…1): de lejos sólo llegan los bajos
 *   ears  — cuánto del canal izquierdo y del derecho llega a cada oído: [Ii, Id, Di, Dd]
 */
export function stageSound(p, yaw = -PI / 2) {
  const A = (W.ATTRACTIONS || []).find((a) => a.kind === "dj"); if (!A) return MUTE;
  const E = [0, 0, 0, 0], add = ([l, r], k, left, right) => { E[0] += (k * l * left) ** 2; E[1] += (k * l * right) ** 2; E[2] += (k * r * left) ** 2; E[3] += (k * r * right) ** 2; };
  // la tarima: lo fuerte lo pone la columna más cercana, y entre las dos se lo reparten
  const sides = (A._speakers ??= djSpeakers(A)).map((q) => earsOf(p, q, yaw)), near = sides.map((q) => djLevelAt(q[2])), top = max(...near), even = top ? top / sqrt((near[0] ** 2 + near[1] ** 2) / 2) : 0;
  sides.forEach((q, i) => add(q, near[i] * even, 1 - i, i));
  let clear = top;
  for (const b of speakersOf(W.FERIA?.[0])) {
    const K = b.corner ? CFG.corner : CFG.hung, q = earsOf(p, b, yaw), k = fall(K, q[2]);
    if (k) { clear = max(clear, k); add(q, K.level * k ** K.curve, 1, 1); }
  }
  const loud = sqrt((E[0] + E[1] + E[2] + E[3]) / 2); if (!loud) return MUTE;
  return { level: min(1, loud), clear, ears: E.map((e) => sqrt(e) / loud) };
}
/** Sólo qué tan fuerte. */
export const djLevel = (p) => stageSound(p).level;
