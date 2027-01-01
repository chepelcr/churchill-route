// LA FIESTA DE AÑO NUEVO EN LA PLAYA DEL FARO, lo que se queda fuera de la función (`nativityShow.js`): el año en luces, las dos
// torres de sonido, la gente que baila en la arena y la pólvora de fondo del Faro y de la feria. Todo sale de
// `simulation.json → newYearShow`; cuándo y dónde se oye, de `audio.json → villa.faro`.
import SIM from "../content/simulation.json" with { type: "json" };
import AUDIO from "../assets/audio.json" with { type: "json" };
import { WORLD2D as W } from "../world2d/index.js";
import { PX_PER_M as ppm } from "../domain/units.js";
import { SURFACE } from "../domain/vocabulary.generated.js";
import { lookFor } from "../avatar/people.js";
import { newYearOn, newYearProps } from "../content/newYear.js";
import { nightLevel } from "./daynight.js";
import { advanceRaver, raveSpots } from "./rave.js";
import { pyro } from "./fireworks.js";
import { tuning } from "./tuning.js";
import { sfx } from "./audio.js";

const NY = SIM.newYearShow, P = NY.party, CFG = AUDIO.villa.faro, TAU = Math.PI * 2;
const BEAT = AUDIO.villa.songs[NY.song].bpm / 60 * Math.PI;   // media vuelta por tiempo, como el compás de la feria
const faro = () => W.landmarkById("faro");

// ---- los parlantes ----------------------------------------------------------------------------------------------
/** Cómo se oye cada torre desde `p` mirando a `yaw`: [{ k, pan }, { k, pan }] (izquierda y derecha), o null si no llega. */
export function beachSound(p, yaw = -Math.PI / 2) {
  if (!newYearOn()) return null;
  const out = newYearProps().filter((q) => q.kind === "park-speaker").map((q) => {
    const dx = (q.x - p.x) / ppm, dy = (q.y - p.y) / ppm, d = Math.hypot(dx, dy);
    const k = Math.max(0, Math.min(1, (CFG.reachM - d) / (CFG.reachM - CFG.nearM))) ** 2;
    return { k, pan: CFG.panK * (dy * Math.cos(yaw) - dx * Math.sin(yaw)) / Math.hypot(dx, dy, 4) };
  });
  return out.length && Math.max(...out.map((q) => q.k)) > 0.002 ? out : null;
}

// ---- la gente ---------------------------------------------------------------------------------------------------
let crowd = null, crowdN = 0;
const standing = (A) => (A.wheelchair?.enabled ? { ...A, wheelchair: { ...A.wheelchair, enabled: false } } : A);   // en la arena
/** Los que bailan en la playa, si la vista los toca; cada uno con su paso de este cuadro. `songS`: el segundo de la canción. */
export function beachCrowd(view, songS = null) {
  const at = faro(), R = P.rM * ppm;
  if (!at || !newYearOn()) return [];
  const x = at.x + P.offM[0] * ppm, y = at.y + P.offM[1] * ppm, far = R * 1.8;
  if (x + far < view.x0 || x - far > view.x1 || y + far < view.y0 || y - far > view.y1 || !W.tileResident(x, y)) return [];
  const n = Math.round((tuning.quality().feriaWalkers ?? 12) * P.perWalker);
  if (crowdN !== n) {
    crowdN = n;
    crowd = raveSpots({ x, y, ang: Math.PI }, R, ppm, n, P, (a, b) => W.surfaceAt(a, b) === SURFACE.BEACH)
      .map((s, i) => { const k = (i * 0.61803) % 1; return { kind: "paseante", still: true, _avatar: standing(lookFor(P.wardrobe, `faro:${i}`)), hue: Math.floor(k * 360), k, x: s.x, y: s.y, ang: s.ang, ph: k * TAU, rave: { ...s, k } }; });
  }
  const beat = (songS ?? sfx.beachSongS ?? performance.now() / 1000) * BEAT;
  for (const pe of crowd) advanceRaver(pe, beat, P, ppm);
  return crowd;
}

// ---- la pólvora de fondo ----------------------------------------------------------------------------------------
const programs = {};
let heard = null;
/** La de quien anda a pie de noche en `place` ("feria" o "faro"): { time, fire, place }, o null. */
export function ambientFireworks(place) {
  const A = NY.ambient[place];
  if (!A || !newYearOn() || nightLevel() < 0.6) return null;
  const F = W.FERIA?.[0], at = place === "feria" ? F && { x: (F.x0 + F.x1) / 2, y: (F.y0 + F.y1) / 2 } : faro();
  if (!at) return null;
  programs[place] ??= pyro({ inks: NY.fireworks.inks, shells: [], encore: A.encore });
  const base = W.groundZAt(at.x, at.y);
  return { time: performance.now() / 1000 % 3600, fire: programs[place], place: (u, v, h) => [at.x / ppm + u, base + h, at.y / ppm + v] };
}
/** Los truenos de esa pólvora, de lejos. Una vez por paso del sim. */
export function ambientBooms(place) {
  const on = ambientFireworks(place);
  if (on && heard !== null && on.time > heard && on.time - heard < 1) for (const [sound, k] of on.fire.sounds(heard, on.time)) if (sound !== "polvora_silbido") sfx.playAt(sound, k * NY.ambient[place].k);
  heard = on ? on.time : null;
}
