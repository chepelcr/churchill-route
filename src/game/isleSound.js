// A QUÉ SUENA LA ISLA donde uno está parado: los parlantes más cercanos, cada uno con su fondo y sus voces —pájaros y chicharras de
// día, ranas y grillos de noche—, y cuánto se deja oír todavía el set del DJ, que ahí se apaga. Los números, `audio.json →
// voices.isle`; dónde está cada parlante, `feriaAssets.json → iriria.view3d.isle.speakers`. `isleVoices` es puro.
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import AUDIO from "../assets/audio.json" with { type: "json" };
import { hash01 } from "../render/c2d/primitives.js";
import { isleOf, speakers } from "../domain/isle.js";
import { animalAt, fauna } from "../domain/isleFauna.js";

const halls = new WeakMap();
const V = FERIA.iriria.view3d, CFG = AUDIO.voices.isle, { hypot, max, min } = Math;
/** ¿Ya le toca a la voz `k`? Más o menos cada `every` segundos, nunca parejo. */
function due(mem, k, every, seed) {
  const n = mem.next.get(k), wait = (j) => every * (0.45 + 1.1 * hash01(seed + j * 3.1));
  if (!n || mem.t - n.at > every * 2) { mem.next.set(k, { at: mem.t + wait(0) * 0.6, j: 1 }); return false; }
  if (mem.t < n.at) return false; mem.next.set(k, { at: mem.t + wait(n.j), j: n.j + 1 }); return true;
}
/** `ear` [u, v, alto] en metros de la isla (null: no está ahí); `mem` la memoria de quien oye. Devuelve { dj (0..1), list }. */
export function isleVoices(ear, night, dt, mem, clock = 0, gain = 1) {
  mem.dj = min(1, max(0, (mem.dj ?? 1) + (ear ? -dt : dt) / CFG.djFadeS)); mem.t = (mem.t || 0) + dt; mem.next ??= new Map(); mem.levels ??= new Map();
  if (!ear && mem.dj === 1 && !mem.active) return { dj: 1, list: [], calls: [], background: 0 };
  const list = [], want = new Map(), ease = 1 - Math.exp(-dt / CFG.easeS);
  // la peña tapa: de un salón afuera, o al revés, casi no pasa el sonido
  const G = ear && isleOf(V), shut = (...p) => { const H = G.hallAt(...p); return H === V.isle.grotto ? null : H; }, hall = ear && shut(ear[0], ear[1], ear[2] + 1);   // la gruta está abierta a la cascada
  // suena el AMBIENTE, no cada parlante: de uno a otro del mismo no hay corte, y al pasar volando en el tren nada entra de golpe
  let closest = Infinity, local = "bosque";
  if (ear) for (const s of speakers(V)) {
    if (!halls.has(s)) halls.set(s, shut(s.p[0], s.p[1], s.p[2] + 1));
    const sameHall = halls.get(s) === hall;
    const d = hypot(s.p[0] - ear[0], s.p[1] - ear[1], (s.p[2] - ear[2]) * 1.4), level = max(0, min(1, (CFG.reachM - d) / (CFG.reachM - CFG.nearM))) ** 2 * (1 - mem.dj) * gain * (sameHall ? 1 : 0.12);
    if (d < closest && sameHall) {
      closest = d;
      local = s.kind;
    }
    want.set(s.kind, max(want.get(s.kind) || 0, level));
  }
  // Entre parlantes y en lo alto del tren se conserva el ambiente del lugar.
  if (ear) {
    const kind = hall ? "caverna" : local === "mar" && closest > CFG.reachM ? "bosque" : local;
    want.set(kind, max(want.get(kind) || 0, 0.24 * gain * (1 - mem.dj)));
  }
  // suenan a la vez los `voices` más fuertes; el que deja su lugar se apaga de a poco, y el que entra sube igual
  [...want].sort((a, b) => b[1] - a[1]).slice(CFG.voices).forEach(([kind]) => want.set(kind, 0));
  for (const kind of Object.keys(CFG.kinds)) {
    const was = mem.levels.get(kind) || 0, level = was + ((want.get(kind) || 0) - was) * ease; mem.levels.set(kind, level);
    if (level > 0.004) list.push({ id: kind, kind, level, cues: [] });
  }
  mem.active = list.length > 0;
  list.sort((a, b) => b.level - a.level); list.length = min(list.length, CFG.voices + 1);
  // los animales, cada uno desde donde anda
  const calls = [], hour = night > 0.5 ? "night" : "day";
  if (ear) for (const a of fauna(V)) {
    const say = a.L.voice?.[hour]; if (!say || hypot(a.home[0] - ear[0], a.home[1] - ear[1]) > CFG.faunaM + 8) continue;
    const q = animalAt(V, a, clock, night), d = hypot(q.p[0] - ear[0], q.p[1] - ear[1], q.p[2] - ear[2]), level = q.up < 0.5 ? 0 : max(0, 1 - d / CFG.faunaM) ** 1.5 * (1 - mem.dj) * gain;
    if (level > 0.02 && due(mem, `a${a.i}`, say[1], a.i * 7.7)) calls.push([say[0], level]);
  }
  for (const q of list) for (const [cue, every] of Object.entries(CFG.kinds[q.kind][night > 0.5 ? "night" : "day"])) {
    if (due(mem, `${q.id}:${cue}`, every, q.kind.length * 13.7 + cue.length)) q.cues.push(cue);
  }
  const background = (1 - mem.dj) * gain * (hall ? 0.1 : 1) * (1 - night * 0.9);
  return { dj: mem.dj, list, calls, background };
}
