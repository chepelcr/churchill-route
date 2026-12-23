// LOS ANIMALES VIVOS DE LA ISLA — dónde está cada uno en un momento dado. Puro: sale del reloj y de su número, así que se repite
// igual en las dos capas y en las pruebas. Cada quien da su ronda alrededor de su querencia, con descansos, y sale de día o de noche
// según lo que es (`feriaAssets.json → iriria.view3d.isle.creatures.<animal>.life`); el resto del tiempo duerme en su sitio o en su
// cueva. El reparto, `isle.placed`. Quién suena y cuándo lo lee `game/isleSound.js`.
import { isleOf, rnd } from "./isle.js";

const { hypot, cos, sin, min, max, floor, sqrt } = Math, TAU = Math.PI * 2;
const packs = new WeakMap();
/** Las rondas: una vuelta cerrada de puntos alcanzables por suelo parejo, sin vía, sin agua y sin sendero (salvo `trail`). */
export function fauna(V) {
  if (packs.has(V)) return packs.get(V);
  const I = V.isle, G = isleOf(V), out = [];
  I.placed.forEach((c, i) => {
    const C = I.creatures[c.kind], L = C.life || {}, home = c.at, z0 = c.zM ?? G.height(...home), roam = c.zM != null || c.upM ? 0 : (c.roamM ?? L.roamM ?? 0);
    const free = (u, v, last) => { const h = G.height(u, v); return Math.abs(h - last) < 1.1 && h > I.landM - 0.8 && G.shore(u, v) > 0.04 && !G.near(u, v, 2.4).some((q) => q.z - h < 2.6 && q.z - h > -1) && (L.trail || !G.along(u, v, I.walk.halfM + 0.8).some((q) => Math.abs(q.z - h) < 2.5)) ? h : null; };
    const clear = (a, b) => { const n = Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / 0.7); let last = G.height(...a); for (let k = 1; k <= n; k++) { const h = free(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, last); if (h == null) return false; last = h; } return true; };
    const stops = [home];
    if (roam) for (let k = 0; k < 40 && stops.length < 6; k++) { const a = rnd(i, k, 41) * TAU, r = roam * sqrt(rnd(i, k, 42)), p = [home[0] + cos(a) * r, home[1] + sin(a) * r]; if (hypot(p[0] - stops.at(-1)[0], p[1] - stops.at(-1)[1]) > roam * 0.35 && clear(stops.at(-1), p)) stops.push(p); }
    while (stops.length > 1 && !clear(stops.at(-1), home)) stops.pop();
    // las esquinas se redondean, para que nadie gire en seco
    const path = []; if (stops.length > 1) stops.forEach((p, k) => { const a = stops[(k + stops.length - 1) % stops.length], b = stops[(k + 1) % stops.length], cut = (q) => { const l = hypot(q[0] - p[0], q[1] - p[1]), m = min(0.5, 0.6 / l); return [p[0] + (q[0] - p[0]) * m, p[1] + (q[1] - p[1]) * m]; }, A = cut(a), B = cut(b); for (const t of [0, 0.33, 0.66, 1]) { const s = 1 - t; path.push([s * s * A[0] + 2 * s * t * p[0] + t * t * B[0], s * s * A[1] + 2 * s * t * p[1] + t * t * B[1]]); } });
    const len = [0]; path.forEach((p, k) => { const n = path[(k + 1) % path.length]; len.push(len[k] + hypot(n[0] - p[0], n[1] - p[1])); });
    out.push({ ...c, i, C, L, home, z0: z0 + (c.upM || 0), path, len, all: len.at(-1), rest: L.restS ?? 4, speed: L.speedMS || 0.5 });
  });
  packs.set(V, out);
  return out;
}
/** El punto a `s` metros de la ronda de `a`, y hacia dónde mira. */
export function along(V, a, s) {
  const G = isleOf(V), at = (s) => { s = ((s % a.all) + a.all) % a.all; let k = 0; while (a.len[k + 1] < s) k++; const p = a.path[k], n = a.path[(k + 1) % a.path.length], m = (s - a.len[k]) / (a.len[k + 1] - a.len[k] || 1); return [p[0] + (n[0] - p[0]) * m, p[1] + (n[1] - p[1]) * m]; };
  const p = at(s), q = at(s + 0.25), l = hypot(q[0] - p[0], q[1] - p[1]) || 1, h = (e) => G.height(p[0] + (q[0] - p[0]) / l * e, p[1] + (q[1] - p[1]) / l * e);
  return { p: [p[0], p[1], (h(-0.35) + h(0) + h(0.35)) / 3], f: [(q[0] - p[0]) / l, (q[1] - p[1]) / l] };
}
/** ¿Cuánto está despierto un animal (0..1) con la noche a `night`? Cada quien amanece y se recoge a su hora. */
export const awake = (a, night) => { const w = a.L.when || "both", k = max(0, min(1, (night - 0.3 - rnd(a.i, 51) * 0.25) / 0.2)); return w === "both" ? 1 : w === "night" ? k : 1 - k; };
/** Uno en el momento `t`: { p, f, s (metros andados), moving, up (cuánto está despierto), hid (cuánto asoma de su cueva) } */
export function animalAt(V, a, t, night) {
  const up = awake(a, night), hid = a.L.when === "night" ? up : 1;
  if (!a.path.length) { const b = a.deg * Math.PI / 180 + sin(t * 0.23 + a.i * 1.7) * 0.35 * up * (a.L.still ? 0 : 1); return { p: [...a.home, a.z0], f: [cos(b), sin(b)], s: 0, moving: false, up, hid }; }
  // anda y descansa: cada tramo de la ronda, un rato quieto
  const legs = a.path.length / 4, leg = a.all / legs, walk = leg / a.speed, T = walk + a.rest, x = t + rnd(a.i, 52) * 500, n = floor(x / T), k = min(1, (x - n * T) / walk), s = up < 0.5 ? 0 : (n + k) * leg;
  return { ...along(V, a, s), s, moving: up >= 0.5 && k < 1, up, hid };
}
