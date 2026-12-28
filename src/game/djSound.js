// CUÁNTO SE OYE EL DJ DONDE ESTÁS PARADO: 1 junto a los parlantes, 0 pasado su alcance, y la curva al cuadrado para que lo
// fuerte sea el último trecho. Se mide desde los PARLANTES de verdad (`feriaAssets.json → dj.view3d.speakers`), así que
// caminando frente a la tarima se siente de qué lado estás. Vale igual al volante y a pie. Las distancias, en
// `audio.json → voices.dj`; de dónde sale la música (`source`), también.
import { WORLD2D as W } from "../world2d/index.js";
import { PX_PER_M as ppm } from "../domain/units.js";
import { FACING_OFFSET, contactR } from "./attractionContact.js";
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import AUDIO from "../assets/audio.json" with { type: "json" };

const art = FERIA.dj, V = art.view3d, CFG = AUDIO.voices.dj;

/** Las dos columnas de parlantes de la tarima `A`, en px del mundo. */
export function djSpeakers(A) {
  const r = contactR(A), rot = (A.ang || 0) + FACING_OFFSET[art.facing || "+x"], c = Math.cos(rot), s = Math.sin(rot);
  const [ou, ov] = (V.originK || [0, 0]).map((k) => k * r), [su, sv] = V.speakers.atM;
  return [-1, 1].map((e) => { const u = ou + e * su * ppm, v = ov + sv * ppm; return { x: A.x + u * c - v * s, y: A.y + u * s + v * c }; });
}
/** El nivel (0…1) a `m` metros del parlante más cercano. */
export function djLevelAt(m) { return Math.max(0, Math.min(1, (CFG.reachM - m) / (CFG.reachM - CFG.nearM))) ** 2; }

// El mismo set llega por refuerzo a la esquina de la rueda y los chocones.
// Usar el rectángulo de cada andén para cubrir la fila y ambos extremos.
function relayAt(A, p) {
  const art = FERIA[A.kind], [x0, y0, x1, y1] = art.view3d.gates.rectM;
  const a = (A.ang || 0) + FACING_OFFSET[art.facing || "+x"], c = Math.cos(a), s = Math.sin(a);
  const x = (p.x - A.x) / ppm, y = (p.y - A.y) / ppm, u = x * c + y * s, v = y * c - x * s;
  const d = Math.hypot(Math.max(0, x0 - u, u - x1), Math.max(0, y0 - v, v - y1));
  const R = CFG.relay, k = Math.min(1, Math.max(0, (d - R.padM) / R.fadeM));
  return R.level * (1 - k * k * (3 - 2 * k));
}

export function djLevel(p) {
  let best = 0, relay = 0, stage = false;
  for (const A of W.ATTRACTIONS || []) {
    if (A.kind === "dj") {
      stage = true;
      for (const q of (A._speakers ??= djSpeakers(A))) best = Math.max(best, djLevelAt(Math.hypot(q.x - p.x, q.y - p.y) / ppm));
    } else if (CFG.relay.kinds.includes(A.kind)) relay = Math.max(relay, relayAt(A, p));
  }
  return stage ? Math.max(best, relay) : 0;
}
