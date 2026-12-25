// LA PÓLVORA DEL FINAL DEL NACIMIENTO, sin pintar nada: qué bomba revienta, cuándo y dónde (`simulation.json →
// nativityShow.fireworks`). Primero las escritas, en su segundo; después, mientras uno se queda en el Faro, el `encore`,
// que no se acaba y sale siempre igual (nada de `Math.random`). El dibujo es `render/three/fireworks.js`.
import SIM from "../content/simulation.json" with { type: "json" };

const F = SIM.nativityShow.fireworks, N = F.shells.length;
export const KINDS = ["peonia", "crisantemo", "sauce", "palmera", "aro", "estrella", "chispas"];
const INKS = Object.keys(F.inks);
/** Lo que tarda en subir, y cuánto se ve después de reventar. */
export const RISE_S = F.riseS, LIFE_S = 4.2;
const hash = (n) => { const x = Math.sin(n * 91.7 + 17.3) * 43758.5453; return x - Math.floor(x); };
const between = ([a, b], k) => a + (b - a) * k;

const made = [];
/** La bomba `i`: { i, t, kind, ink, core, u, v, h, r } en segundos de la función y metros del marco de la familia. */
export function shell(i) {
  if (made[i]) return made[i];
  let row = F.shells[i];
  if (!row) {
    const E = F.encore, k = i - N;
    row = [E.from + k * E.everyS + hash(i) * 0.7, KINDS[Math.floor(hash(i + 0.5) * KINDS.length)], INKS[Math.floor(hash(i + 0.25) * INKS.length)],
      between(E.u, hash(i + 0.1)), between(E.v, hash(i + 0.2)), between(E.h, hash(i + 0.3)), between(E.r, hash(i + 0.4))];
  }
  const [t, kind, ink, u, v, h, r] = row;
  return made[i] = { i, t, kind, ink: F.inks[ink], core: F.inks[INKS[(INKS.indexOf(ink) + 2) % INKS.length]], u, v, h, r };
}

/** Las que están en el aire en el segundo `time`: subiendo o reventadas. */
export function liveShells(time) {
  const out = [];
  if (time < F.shells[0][0] - RISE_S) return out;
  const late = Math.max(0, Math.floor((time - LIFE_S - F.encore.from) / F.encore.everyS) - 1);
  for (let i = late ? N + late : 0; i < N + late + 40; i++) {
    const s = shell(i);
    if (i >= N && s.t - RISE_S > time + 1) break;
    if (time >= s.t - RISE_S && time < s.t + LIFE_S) out.push(s);
  }
  return out;
}

/** Lo que se oye entre `before` y `now`: [receta, fuerza]. El pum llega un poco después de la luz, como de verdad. */
export function fireworkSounds(before, now) {
  const out = [];
  for (const s of liveShells(now)) {
    const far = Math.min(1, s.r / 26), hit = (at) => before < at && now >= at;
    if (hit(s.t - RISE_S)) out.push(["polvora_silbido", 0.35 + 0.4 * hash(s.i)]);
    if (hit(s.t + 0.16)) out.push(["polvora_pum", 0.45 + 0.5 * far]);
    if (["chispas", "sauce"].includes(s.kind) && hit(s.t + 0.75)) out.push(["polvora_chispas", 0.6]);
  }
  return out;
}

/** La luz que echan ahora: [r, g, b] de 0 a 1, para teñir el cielo y a la gente. */
export function fireworkLight(time, out = [0, 0, 0]) {
  out[0] = out[1] = out[2] = 0;
  for (const s of liveShells(time)) {
    const age = time - s.t;
    if (age < 0) continue;
    const k = Math.min(1, age / 0.05) * Math.exp(-age * 2.1) * s.r / 22;
    for (let c = 0; c < 3; c++) out[c] = Math.min(1, out[c] + k * parseInt(s.ink.slice(1 + 2 * c, 3 + 2 * c), 16) / 255);
  }
  return out;
}
