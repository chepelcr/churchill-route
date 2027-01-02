// LA FIESTA DE AÑO NUEVO EN LA PLAYA DEL FARO, lo que se queda fuera de la función (`nativityShow.js`): el año en luces, las dos
// torres de sonido, la gente que baila en la arena y la pólvora de fondo del Faro y de la feria. Todo sale de
// `simulation.json → newYearShow`; cuándo y dónde se oye, de `audio.json → villa.faro`.
import SIM from "../content/simulation.json" with { type: "json" };
import AUDIO from "../assets/audio.json" with { type: "json" };
import { WORLD2D as W } from "../world2d/index.js";
import { tideLift } from "../domain/coast.js";
import { PX_PER_M as ppm } from "../domain/units.js";
import { SURFACE } from "../domain/vocabulary.generated.js";
import { lookFor } from "../avatar/people.js";
import { newYearOn, newYearProps } from "../content/newYear.js";
import { nightLevel } from "./daynight.js";
import { advanceRaver, followRhythm, spreadSpots } from "./rave.js";
import { buildOf, coupleAt, inSkirt, matched } from "./couples.js";
import { makeWay, takeBack } from "./makeWay.js";
import { state } from "./state.js";
import { hash01 } from "../render/c2d/primitives.js";
import { faroFooting, faroLevel, toFaro } from "./faroWalk.js";
import { faroSolid } from "./faroPlay.js";
import { lowAt, rockAt, waterLevel } from "../render/coast.js";
import { pyro } from "./fireworks.js";
import { tuning } from "./tuning.js";
import { sfx } from "./audio.js";

const NY = SIM.newYearShow, P = NY.party, CFG = AUDIO.villa.faro, TAU = Math.PI * 2;
// los pasos son los de la fiesta de la feria, cada canción con los de su ritmo
const DANCE = { ...P, counts: NY.djParty.counts, rhythms: NY.djParty.rhythms }, SHOW_HZ = AUDIO.villa.songs[NY.song].bpm / 60;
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
let crowd = null, crowdN = 0, danced = 0;
const standing = (A) => (A.wheelchair?.enabled ? { ...A, wheelchair: { ...A.wheelchair, enabled: false } } : A);   // en la arena
// dónde cabe alguien: en la arena que la marea de la fiesta no moja, sin pisar la escollera; en la explanada, lo que se camina, sin estorbar la puerta ni tapar el año
const onSand = (x, y) => W.surfaceAt(x, y) === SURFACE.BEACH && [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => rockAt(x + a * P.rockM * ppm, y + b * P.rockM * ppm) <= 0) && lowAt(x, y) > waterLevel(W.groundZAt(x, y)) + tideLift(NY.tideTop) + P.dryM;
const onPlaza = (at) => (x, y) => {
  const [u, v] = toFaro(x, y), e = (x - at.x) / ppm, n = Math.abs(y - at.y) / ppm;
  return !(u > 0 && Math.abs(v) < P.aisleM) && !(e < 0 && n < P.signM) && faroFooting(x, y, faroLevel(), P.bodyM) && !faroSolid(x, y, P.bodyM)
    && !newYearProps().some((q) => Math.hypot(q.x - x, q.y - y) < (q.widthM / 2 + 1.2) * ppm);
};
/** Los que celebran en la playa y en la explanada, si la vista los toca; cada uno con su paso de este cuadro, al compás de lo que suena en los
 *  parlantes. `songS`: el segundo de la canción de la función, cuando la música es ésa. */
export function beachCrowd(view, songS = null) {
  const at = faro();
  if (!at || !newYearOn()) return [];
  const B = P.boxM, x0 = at.x + B[0] * ppm, y0 = at.y + B[1] * ppm, x1 = at.x + B[2] * ppm, y1 = at.y + B[3] * ppm;
  if (x1 < view.x0 || x0 > view.x1 || y1 < view.y0 || y0 > view.y1 || ![[x0, y0], [x1, y0], [x0, y1], [x1, y1]].every(([x, y]) => W.tileResident(x, y))) return [];
  const n = Math.round((tuning.quality().feriaWalkers ?? 12) * P.perWalker);
  if (crowdN !== n) {
    crowdN = n; crowd = [];
    for (const [z, Z] of P.zones.entries()) {
      const box = Z.boxM.map((m, i) => (i % 2 ? at.y : at.x) + m * ppm);
      crowd.push(...spreadSpots(box, Math.round(n * Z.k), P.gapM * ppm, Z.on === "arena" ? onSand : onPlaza(at), { taken: crowd, pairs: P.groupChance, seed: z + 1 }));
    }
    // todos hacia el Faro, cada quien un poco a su manera; y unos cuantos, en pareja, si caben los dos
    const C = P.couples, zoneFree = crowd.map((s) => (onSand(s.x, s.y) ? onSand : onPlaza(at))), dancer = (i, s, more) => {
      const k = (i * 0.61803) % 1, look = lookFor(P.wardrobe, `faro:${i}`);
      return { kind: "paseante", still: true, _avatar: standing(look), skirt: inSkirt(look), hue: Math.floor(k * 360), k, x: s.x, y: s.y, ang: s.ang, ph: 0, ...more };
    };
    let id = 0;
    crowd = crowd.flatMap((s, i) => {
      const k = (i * 0.61803) % 1, ang = Math.atan2(at.y - s.y, at.x - s.x) + (k - 0.5) * P.turnRad, a = ang + Math.PI / 2 + (k - 0.5) * 1.2, h = C.apartM / 2 * ppm;
      if (hash01(i * 7.3 + 1.7) < C.k && [1, -1].every((q) => zoneFree[i](s.x + Math.cos(a) * h * q, s.y + Math.sin(a) * h * q))) {
        const pair = { x: s.x, y: s.y, ang: a, k, who: [] }, ground = zoneFree[i];
        // la pareja, el primero que venga de una estatura parecida
        const one = dancer(id++, { ...s, ang: a }, { pair, ground }); let two;
        do two = dancer(id++, { ...s, ang: a }, { pair, ground }); while (!matched(one._avatar, two._avatar, C));
        pair.who = [one, two]; pair.size = pair.who.map((pe) => buildOf(pe._avatar)); pair.skirts = pair.who.map((pe) => pe.skirt);
        return pair.who;
      }
      return [dancer(id++, { ...s, ang }, { ground: zoneFree[i], rave: { ...s, ang, k } })];
    });
  }
  const { beats, rhythm } = (songS == null && sfx.beachBeat) || { beats: (songS ?? performance.now() / 1000) * SHOW_HZ, rhythm: "cumbia" };
  // y si andás entre ellos te abren paso (`makeWay.js`): aquí cada quien sale de su baile en cada cuadro, y el corrido va encima
  const me = state.parkWalk?.place === "faro" ? state.parkWalk.you : null, now = performance.now() / 1000, dt = Math.min(0.1, Math.max(0, now - danced)); danced = now;
  takeBack(crowd, me, ppm);
  for (const pe of crowd) {
    if (pe.rave) advanceRaver(pe, beats * Math.PI, DANCE, ppm, rhythm);      // media vuelta por golpe, como el compás de la feria
    else if (pe === pe.pair.who[0]) {
      const D = pe.pair, n = beats + Math.floor(D.k * 8) * 8, B = followRhythm(D.beat ??= {}, rhythm, Math.floor(n / DANCE.counts)), R = DANCE.rhythms;
      coupleAt(D, n, P.couples, ppm, R[B.now], B.since === B.phrase ? R[B.was] : R[B.now]).forEach((q, i) => Object.assign(D.who[i], q));
    }
  }
  makeWay(crowd, me, dt, ppm, { free: (pe, x, y) => pe.ground(x, y) });
  return crowd;
}
/** Los que ya están puestos, para no caminarles por encima (`parkWalk.js → crowded`). */
export const celebrating = () => (newYearOn() && crowd) || [];

// ---- la pólvora de fondo ----------------------------------------------------------------------------------------
const programs = {};
let heard = null;
/** La de quien anda a pie de noche en `place` ("feria" o "faro"): { time, fire, place }, o null. */
export function ambientFireworks(place) {
  const A = NY.ambient[place];
  if (!A || !newYearOn() || nightLevel() < 0.6) return null;
  const F = W.FERIA?.[0], at = place === "feria" ? F && { x: (F.x0 + F.x1) / 2, y: (F.y0 + F.y1) / 2 } : faro();
  if (!at) return null;
  programs[place] ??= pyro({ inks: NY.fireworks.inks, shells: [], encore: A.encore, look: NY.fireworks.look });
  const base = W.groundZAt(at.x, at.y);
  return { time: performance.now() / 1000 % 3600, fire: programs[place], place: (u, v, h) => [at.x / ppm + u, base + h, at.y / ppm + v] };
}
/** Los truenos de esa pólvora, de lejos. Una vez por paso del sim. */
export function ambientBooms(place) {
  const on = ambientFireworks(place);
  if (on && heard !== null && on.time > heard && on.time - heard < 1) for (const [sound, k] of on.fire.sounds(heard, on.time)) if (sound !== "polvora_silbido") sfx.playAt(sound, k * NY.ambient[place].k);
  heard = on ? on.time : null;
}
