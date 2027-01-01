// LA PÓLVORA de las funciones (el nacimiento, el Año Nuevo), sin pintar nada: qué bomba revienta, cuándo y dónde (`simulation.json →
// nativityShow.fireworks` y `newYearShow.fireworks`). Primero las escritas, en su segundo; después, mientras uno se queda, el `encore`,
// que no se acaba y sale siempre igual (nada de `Math.random`). El dibujo es `render/three/fireworks.js`.
import SIM from "../content/simulation.json" with { type: "json" };

export const KINDS = ["peonia", "crisantemo", "sauce", "palmera", "aro", "estrella", "chispas"];
//: las de una ocasión: sólo salen escritas, nunca en el `encore`
export const SPECIAL = ["ano", "papelillo"];
/** Lo que tarda en subir, y cuánto se ve después de reventar. */
export const RISE_S = SIM.nativityShow.fireworks.riseS, LIFE_S = 4.2;
const hash = (n) => { const x = Math.sin(n * 91.7 + 17.3) * 43758.5453; return x - Math.floor(x); };
const between = ([a, b], k) => a + (b - a) * k;

const made = new WeakMap();
/** CUÁNTO ALUMBRA, si la función no dice (`look`): `light` la fuerza de su luz en la escena y `sky` en el cielo, `tint` qué tan de color es (0 blanca), `easeS` en cuánto
 *  llega a toda su luz (de golpe, parpadea la escena entera),
 *  `haloR` y `haloK` el resplandor de alrededor, en radios de la bomba. */
const LOOK = { light: 1, sky: 1, tint: 1, easeS: 0.05, haloR: 5, haloK: 0.8 };
/** LA PÓLVORA DE UNA FUNCIÓN: `F` es su data ({ inks, shells, encore, look }), y de ella salen las bombas, los ruidos y la luz.
 *  Cada fila de `shells`: [segundo, tipo, tinta, u, v, alto, radio, { riseS, lifeS, turnDeg, core, quiet }]; lo último no es obligatorio. */
export function pyro(F) {
  if (!made.has(F)) made.set(F, program(F));
  return made.get(F);
}
function program(F) {
  const look = { ...LOOK, ...F.look }, N = F.shells.length, INKS = Object.keys(F.inks), E = F.encore, kinds = E?.kinds || KINDS, rows = [];
  /** La bomba `i`: { i, t, kind, ink, core, u, v, h, r, rise, turn } en segundos de la función y metros de su marco. */
  function shell(i) {
    if (rows[i]) return rows[i];
    let row = F.shells[i];
    if (!row) {
      const k = i - N;
      row = [E.from + k * E.everyS + hash(i) * 0.7, kinds[Math.floor(hash(i + 0.5) * kinds.length)], INKS[Math.floor(hash(i + 0.25) * INKS.length)],
        between(E.u, hash(i + 0.1)), between(E.v, hash(i + 0.2)), between(E.h, hash(i + 0.3)), between(E.r, hash(i + 0.4))];
    }
    const [t, kind, ink, u, v, h, r, more = {}] = row;
    return rows[i] = { i, t, kind, ink: F.inks[ink], core: F.inks[more.core] || F.inks[INKS[(INKS.indexOf(ink) + 2) % INKS.length]], u, v, h, r,
      rise: more.riseS ?? RISE_S, life: more.lifeS, turn: (more.turnDeg || 0) * Math.PI / 180, quiet: !!more.quiet };
  }
  /** Las que están en el aire en el segundo `time`: subiendo o reventadas. */
  function live(time) {
    const out = [];
    for (let i = 0; i < N; i++) { const s = shell(i); if (time >= s.t - s.rise && time < s.t + (s.life ?? LIFE_S)) out.push(s); }
    if (!E) return out;
    const late = Math.max(0, Math.floor((time - LIFE_S - E.from) / E.everyS) - 1);
    for (let i = N + late; i < N + late + 40; i++) {
      const s = shell(i);
      if (s.t - RISE_S > time + 1) break;
      if (time >= s.t - s.rise && time < s.t + LIFE_S) out.push(s);
    }
    return out;
  }
  /** Lo que se oye entre `before` y `now`: [receta, fuerza]. El pum llega un poco después de la luz, como de verdad. */
  function sounds(before, now) {
    const out = [];
    for (const s of live(now)) {
      if (s.quiet) continue;
      const far = Math.min(1, s.r / 26), hit = (at) => before < at && now >= at;
      if (hit(s.t - s.rise)) out.push(["polvora_silbido", 0.35 + 0.4 * hash(s.i)]);
      if (hit(s.t + 0.16)) out.push(["polvora_pum", 0.45 + 0.5 * far]);
      if (["chispas", "sauce"].includes(s.kind) && hit(s.t + 0.75)) out.push(["polvora_chispas", 0.6]);
    }
    return out;
  }
  /** La luz que echan ahora: [r, g, b] de 0 a 1, para teñir el cielo y a la gente. */
  function light(time, out = [0, 0, 0]) {
    out[0] = out[1] = out[2] = 0;
    for (const s of live(time)) {
      const age = time - s.t;
      if (age < 0) continue;
      const up = Math.min(1, age / look.easeS), k = up * up * (3 - 2 * up) * Math.exp(-age * 2.1) * s.r / 22;
      for (let c = 0; c < 3; c++) out[c] = Math.min(1, out[c] + k * parseInt(s.ink.slice(1 + 2 * c, 3 + 2 * c), 16) / 255);
    }
    return out;
  }
  return { shell, live, sounds, light, look };
}
