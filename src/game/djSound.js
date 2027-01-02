// CÓMO SE OYE LA TARIMA DONDE ESTÁS PARADO, al volante y a pie. De cerca toca la ORQUESTA: cada instrumento llega desde su músico, por
// el lado y con la fuerza que le da su lugar (`live`; lo reparte `audio/liveDesk.js`). De ahí para atrás la música va pasando a los
// PARLANTES de verdad. Las dos columnas de la tarima
// (`feriaAssets.json → dj.view3d.speakers`), cada una con su canal, y los de la feria (`materials.json → feria.speakers`): la torre
// de cada esquina y las cajas colgadas de los postes, que llevan la misma música hasta el fondo. Cada uno llega por su lado, según
// hacia dónde se mira. De lejos, además de bajar, se opaca. Las distancias, en `audio.json → voices.dj`; de dónde sale la música
// (`source`), también.
import { WORLD2D as W } from "../world2d/index.js";
import { PX_PER_M as ppm } from "../domain/units.js";
import { speakersOf } from "../domain/feriaPosts.js";
import { FACING_OFFSET, contactR } from "./attractionContact.js";
import { isOrchestra } from "./stageAct.js";
import { tuning } from "./tuning.js";
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import AUDIO from "../assets/audio.json" with { type: "json" };

const art = FERIA.dj, V = art.view3d, CFG = AUDIO.voices.dj, LIVE = CFG.live, SOFT_M = 4, { abs, hypot, max, min, sqrt, cos, sin, PI } = Math;
const clamp = (v) => max(0, min(1, v)), fall = (K, m) => clamp((K.reachM - m) / (K.reachM - K.nearM));

// la tarima `A`: de sus metros [u, v] (v, hacia el público) a px del mundo, y al revés
function stageOf(A) {
  const r = contactR(A), rot = (A.ang || 0) + FACING_OFFSET[art.facing || "+x"], c = cos(rot), s = sin(rot), [ou, ov] = (V.originK || [0, 0]).map((k) => k * r);
  return {
    at: ([u, v]) => { const a = ou + u * ppm, b = ov + v * ppm; return { x: A.x + a * c - b * s, y: A.y + a * s + b * c }; },
    of: (p) => { const x = p.x - A.x, y = p.y - A.y; return [(x * c + y * s - ou) / ppm, (y * c - x * s - ov) / ppm]; },
  };
}
/** Las dos columnas de parlantes de la tarima `A`, en px del mundo: la de la izquierda de quien la mira, y la otra. */
export function djSpeakers(A) { const S = stageOf(A), [su, sv] = V.speakers.atM; return [-1, 1].map((e) => S.at([e * su, sv])); }
/** Dónde está cada músico de la tarima `A`, en px del mundo y en el orden de `band.players`, que es en el que la mesa recibe lo de cada uno (los dos de
 *  la marimba, a un lado y otro de ella). */
export function bandSpots(A) {
  const S = stageOf(A), [mu, mv] = V.band.marimbaM;
  return V.band.players.map((P) => { const at = P.atM || [mu - P.zone * LIVE.marimbaM, mv]; return { id: P.id, ...S.at(at), refM: hypot(at[0], LIVE.zoneM[1] + LIVE.refM - at[1]) }; });
}
/** El nivel (0…1) a `m` metros de una columna de la tarima. */
export function djLevelAt(m) { return fall(CFG, m) ** 2; }

/** Lo que le toca a cada oído de algo que suena en `q`, oyendo en `p` y mirando a `yaw`, sin perder fuerza: [izquierdo, derecho, metros]. */
export function earsOf(p, q, yaw, { panK = CFG.panK, wideK = 1, softM = SOFT_M } = {}) {
  const dx = (q.x - p.x) / ppm, dy = (q.y - p.y) / ppm, side = max(-1, min(1, wideK * (dy * cos(yaw) - dx * sin(yaw)) / hypot(dx, dy, softM))), a = (1 + panK * side) * PI / 4;
  return [cos(a), sin(a), hypot(dx, dy)];
}
/** Cuánto de lo que se oye en `p` lo pone la orquesta misma y no los parlantes (0…1). */
export function liveAt(A, p) {
  if (!isOrchestra() || !tuning.quality().liveBand) return 0;
  const [u, v] = (A._stage ??= stageOf(A)).of(p), d = hypot(max(0, abs(u) - LIVE.zoneM[0]), max(0, v - LIVE.zoneM[1], -v)), k = clamp((d - LIVE.fullM) / LIVE.fadeM);
  return 1 - k * k * (3 - 2 * k);
}
// [izquierda, derecha] de cada músico. En `refM` metros frente a la tarima suena parejo, como en la grabación; de ahí manda lo cerca que se está de cada uno, y
// el conjunto entero crece sólo un poco (`closer`)
function bandEars(A, p, yaw) {
  const near = (A._band ??= bandSpots(A)).map((q) => { const e = earsOf(p, q, yaw, LIVE); return [e[0], e[1], (q.refM / max(LIVE.softM, e[2])) ** LIVE.power]; });
  const mean = sqrt(near.reduce((n, e) => n + e[2] ** 2, 0) / near.length), k = mean ** LIVE.closer / mean;
  return near.flatMap(([l, r, g]) => [l * g * k, r * g * k]);
}

const MUTE = Object.freeze({ level: 0, clear: 0, ears: [1, 0, 0, 1], live: 0, band: null });
/**
 * Lo que se oye en `p` mirando a `yaw` (sin decirlo, al norte: como se ve la pantalla al volante):
 *   level — qué tan fuerte (0…1)
 *   clear — qué tan abierto (0…1): de lejos sólo llegan los bajos
 *   ears  — cuánto del canal izquierdo y del derecho llega a cada oído: [Ii, Id, Di, Dd]
 *   live  — cuánto toca la orquesta sin parlantes (0…1), y `band`, [izquierda, derecha] de cada músico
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
  const live = liveAt(A, p);
  return { level: min(1, loud), clear, ears: E.map((e) => sqrt(e) / loud), live, band: live ? bandEars(A, p, yaw) : null };
}
/** Sólo qué tan fuerte. */
export const djLevel = (p) => stageSound(p).level;
