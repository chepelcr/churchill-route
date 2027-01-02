# En pausa: cada instrumento suena desde su músico, y los láseres no atraviesan a nadie

Las dos cosas quedaron a medias el 2027-01-02. Nada de esto corre en el juego todavía: ningún módulo lo importa.

## El sonido de cada músico, de cerca

Lejos de la tarima la orquesta sale por los parlantes, como hoy. Junto a ella, cada instrumento se oye desde el puesto de quien lo toca.

Hecho:

- `tools/orquesta/orquesta.py → desk` saca la ficha de cada canción (`<id>.mesa.bin`): qué parte de la grabación es de cada músico, por banda
  y por instante. `python3 tools/orquesta/orquesta.py <carpeta> [id,id…] --fichas` las escribe sin volver a grabar; las doce pesan 2,8 MB.
- `src/audio/unmix.js` abre la ficha y reparte la misma grabación entre los músicos; `liveDesk.worklet.js` lo hace en su hilo y
  `liveDesk.js` es el lado del juego.

Falta:

1. Copiar las doce fichas a `public/audio/orquesta/`.
2. `recorded.js → recordedBar`: que un compás pueda salir a varios destinos (parlantes y mesa).
3. `djSet.js`: la mesa de la canción que suena y su atraso (`LAG`).
4. `audio.js`: el grafo de la mesa, con una ganancia por músico y oído; `djSound.js`, cuánto llega de cada uno (borrador abajo).
5. Perillas: `audio.json → voices.dj.live` y `effects.json → quality.<nivel>.liveBand`; su prueba y su fila en CLAUDE.md.

## Los láseres

Hoy un haz se detiene sólo en el piso o en DJ Urtech (`render/djShow.js → djBeams`). Falta pasarle los cuerpos que hay cerca —los músicos en su
puesto, la gente de la pista y tu personaje, cada uno como un cilindro—, cortar el haz en el primero que toque y medirlo con una prueba. Lo
llaman `c2d/attractions.js → lightShow` y `c2d/djStage.js`.

## Borrador de `djSound.js` con los músicos

```js
// CÓMO SE OYE LA TARIMA DONDE ESTÁS PARADO, al volante y a pie. De cerca toca la orquesta: cada instrumento llega desde su músico, por el lado y con la fuerza
// que le da su lugar (`audio/liveDesk.js`). De ahí para atrás la música va pasando a los PARLANTES de verdad: las dos columnas de la tarima
// (`feriaAssets.json → dj.view3d.speakers`), cada una con su canal, y las cajas colgadas de los postes de la feria (`materials.json → feria.speakers`).
// Las distancias, en `audio.json → voices.dj`; de dónde sale la música (`source`), también.
import { WORLD2D as W } from "../world2d/index.js";
import { PX_PER_M as ppm } from "../domain/units.js";
import { FACING_OFFSET, contactR } from "./attractionContact.js";
import { isOrchestra } from "./stageAct.js";
import { tuning } from "./tuning.js";
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import MATERIALS from "../assets/materials.json" with { type: "json" };
import AUDIO from "../assets/audio.json" with { type: "json" };

const art = FERIA.dj, V = art.view3d, CFG = AUDIO.voices.dj, HUNG = CFG.hung, LIVE = CFG.live;
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), ease = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };

/** Los músicos, en el orden en que `liveDesk` recibe sus volúmenes, y dónde se para cada uno [u, v] (los de la marimba, a un lado y otro de ella). */
export const SEATS = V.band.players.map((P) => P.id);
const PLACES = V.band.players.map((P) => P.atM || [V.band.marimbaM[0] - P.zone * LIVE.marimbaM, V.band.marimbaM[1]]);

// la tarima `A`: de sus metros [u, v] a px del mundo, y al revés
function stageOf(A) {
  const r = contactR(A), rot = (A.ang || 0) + FACING_OFFSET[art.facing || "+x"], c = Math.cos(rot), s = Math.sin(rot), [ou, ov] = (V.originK || [0, 0]).map((k) => k * r);
  return {
    at: ([u, v]) => { const a = ou + u * ppm, b = ov + v * ppm; return { x: A.x + a * c - b * s, y: A.y + a * s + b * c }; },
    of: (p) => { const x = p.x - A.x, y = p.y - A.y; return [(x * c + y * s - ou) / ppm, (y * c - x * s - ov) / ppm]; },
  };
}
/** Las dos columnas de parlantes de la tarima `A`, en px del mundo: la de la izquierda de quien la mira, y la otra. */
export function djSpeakers(A) { const S = stageOf(A), [su, sv] = V.speakers.atM; return [-1, 1].map((e) => S.at([e * su, sv])); }
/** Las cajas colgadas por la feria, en px del mundo. */
export const hungSpeakers = () => { const F = W.FERIA?.[0]; return F ? MATERIALS.feria.speakers.at.map(([x, y]) => ({ x: F.cx + x * ppm, y: F.cy + y * ppm })) : []; };
/** El nivel (0…1) a `m` metros de una columna de la tarima. */
export function djLevelAt(m) { return clamp((CFG.reachM - m) / (CFG.reachM - CFG.nearM)) ** 2; }

/** Por qué lado llega algo que está en `q`, oyendo desde `p` y mirando a `yaw`: lo que le toca a cada oído, sin perder fuerza. */
export function earsOf(p, q, yaw, panK, softM) {
  const dx = (q.x - p.x) / ppm, dy = (q.y - p.y) / ppm, pan = panK * (dy * Math.cos(yaw) - dx * Math.sin(yaw)) / Math.hypot(dx, dy, softM), a = (pan + 1) * Math.PI / 4;
  return [Math.cos(a), Math.sin(a), Math.hypot(dx, dy)];
}

/**
 * Lo que se oye en `p` mirando a `yaw` (sin decirlo, al norte: como se ve la pantalla al volante):
 *   level — qué tan fuerte (0…1); `clear`, qué tan abierto (de lejos sólo llegan los bajos)
 *   ears  — cuánto del canal izquierdo y del derecho llega a cada oído: [Ii, Id, Di, Dd]
 *   live  — cuánto toca la orquesta sin parlantes (0…1), y `band`, [izquierda, derecha] de cada músico
 */
export function stageSound(p, yaw = -Math.PI / 2) {
  const A = (W.ATTRACTIONS || []).find((a) => a.kind === "dj"), E = [0, 0, 0, 0]; if (!A) return { level: 0, clear: 0, ears: [1, 0, 0, 1], live: 0, band: null };
  const S = (A._stage ??= { ...stageOf(A), towers: djSpeakers(A) }), hung = (A._hung ??= hungSpeakers());
  let clear = 0;
  const hear = (q, k, left, right) => { const [l, r] = q; E[0] += (k * l * left) ** 2; E[1] += (k * l * right) ** 2; E[2] += (k * r * left) ** 2; E[3] += (k * r * right) ** 2; };
  S.towers.forEach((t, i) => { const q = earsOf(p, t, yaw, CFG.panK, 4), k = djLevelAt(q[2]); clear = Math.max(clear, k); hear(q, k, 1 - i, i); });
  for (const t of hung) { const q = earsOf(p, t, yaw, CFG.panK, 4), k = clamp((HUNG.reachM - q[2]) / (HUNG.reachM - HUNG.nearM)); if (!k) continue; clear = Math.max(clear, k); hear(q, HUNG.level * k ** HUNG.curve, Math.SQRT1_2, Math.SQRT1_2); }
  const loud = Math.sqrt((E[0] + E[1] + E[2] + E[3]) / 2), level = Math.min(1, loud), ears = loud ? E.map((e) => Math.sqrt(e) / loud) : [1, 0, 0, 1];
  const [u, v] = S.of(p), d = Math.hypot(Math.max(0, Math.abs(u) - LIVE.zoneM[0]), Math.max(0, v - LIVE.zoneM[1], -v)), live = isOrchestra() && tuning.quality().liveBand ? 1 - ease((d - LIVE.fullM) / LIVE.fadeM) : 0;
  return { level, clear, ears, live, band: live ? bandEars(S, p, yaw) : null };
}
// cada músico suena más fuerte o más suave que en la grabación según qué tan cerca se está de él, contra lo que se oye en `refM`: ahí la orquesta está pareja
function bandEars(S, p, yaw) {
  const places = (S.places ??= PLACES.map((q) => ({ ...S.at(q), ref: Math.hypot(q[0], LIVE.zoneM[1] + LIVE.refM - q[1]) })));
  const near = places.map((q) => { const e = earsOf(p, q, yaw, LIVE.panK, LIVE.softM); return [e[0], e[1], (q.ref / Math.max(LIVE.softM, e[2])) ** LIVE.power]; });
  const mean = Math.sqrt(near.reduce((n, e) => n + e[2] ** 2, 0) / near.length), k = mean ** LIVE.closer / mean;
  return near.flatMap(([l, r, g]) => [l * g * k, r * g * k]);
}
```
