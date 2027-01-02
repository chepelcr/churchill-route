// src/game/couples.js — LAS PAREJAS QUE BAILAN (`simulation.json → newYearShow.party.couples`).
//
// De frente y de las manos, cada quien el espejo del otro. Una frase sí y otra no hacen algo más: se sueltan para que uno dé la vuelta y
// después el otro, o giran los dos juntos sin soltarse. Con qué pasos, lo dice el ritmo (`newYearShow.djParty.rhythms`); el tambito se baila suelto, de frente. Todo sale del compás: nadie está simulado. Puro: sin DOM.
import { hash01 } from "../render/c2d/primitives.js";
import { crownRows, danceShift, statureOf } from "../avatar/index.js";

const TAU = Math.PI * 2, COUNTS = 16;
/** Cuánto mide alguien respecto de una persona media, y cuánta panza lleva: { s, fat }, de su perfil de Tsuru. */
export const buildOf = (look) => ({ s: statureOf(look) * (1 + 2 * (look?.height || 0) / crownRows()), fat: Math.max(0, look?.weight || 0) / 2 });
/** ¿Se ven bien bailando agarrados? Con mucha diferencia de estatura el bajito parecía un niño. */
export const matched = (a, b, C) => Math.abs((a.height || 0) - (b.height || 0)) <= C.mostTaller;
/** ¿Baila con la falda en las manos? */
export const inSkirt = (A) => !!A.dress || A.bottom?.id === "skirt";
const MEAN = { s: 1, fat: 0 }, CUMBIA = { pair: ["cumbia", "cumbiaEspejo"] };
const ease = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), BASE = { move: "base", turns: 0 };
/** Qué hace una pareja en la frase `f`: "base", "vueltas" o "juntos"; `turns`, cuántas vueltas da cada uno. */
export function figureOf(f, k, C) {
  if (((f % 2) + 2) % 2 === 0) return { move: "base", turns: 0 };
  const h = hash01(f * 5.3 + k * 47.9);
  return h < C.togetherK ? { move: "juntos", turns: 0 } : { move: "vueltas", turns: h > 1 - C.doubleK ? 2 : 1 };
}
/** Los dos en el tiempo `n` (en golpes de la canción): `[{ x, y, ang, ph, dance, reach }, …]`, en px y radianes; `reach`, sus manos en metros de su
 *  marco (adelante, arriba, a su derecha). `D` = { x, y, ang, k, size }: el centro de la pareja, hacia dónde mira el primero y el tamaño de cada
 *  uno (`buildOf`): la distancia y las manos se acomodan a los dos. `R`, el ritmo (`pair`, sus dos pasos, y `apart` si es suelto), y `was`, el que
 *  traían, en la frase en que cambian. `D.since`, la frase en que se agarraron: hasta la que sigue van con el paso base, que una vuelta no se agarra a medias. */
export function coupleAt(D, n, C, ppm, R = CUMBIA, was = R) {
  const [A, B] = D.size || [MEAN, MEAN], m = (A.s + B.s) / 2, belly = (A.fat + B.fat) * C.bellyM, low = Math.min(A.s, B.s), high = Math.max(A.s, B.s), own = [A.s, B.s];
  const f = Math.floor(n / COUNTS), c = n - f * COUNTS, { move, turns } = f === D.since ? BASE : figureOf(f, D.k, C);
  // a quién le toca: el primero en la primera media frase, el segundo en la otra. `up`: cuánto va cada uno en la suya; `loose`: del soltarse al volver a agarrarse
  const spins = move === "vueltas", spin = [0, 4].map((at) => (spins ? ease((c - at - C.spin[0]) / C.spin[1]) : 0));
  const up = [0, 4].map((at) => (spins ? ease((c - at) / 0.6) * ease((at + C.spin[0] + C.spin[1] + 0.6 - c) / 0.6) : 0)), loose = spins ? ease(c / 0.6) * ease((8.2 - c) / 0.6) : 0;
  // sueltos todo el baile (`apart`): a un paso el uno del otro, y a esa distancia se llega en el primer tiempo
  const free = (was.apart ? 1 : 0) + ((R.apart ? 1 : 0) - (was.apart ? 1 : 0)) * ease(c), far = Math.max(loose, free);
  // para la vuelta se separan un paso: los brazos abiertos de quien gira no le pegan a la pareja
  const axis = D.ang + (move === "juntos" ? ease((c - 0.2) / 7.6) * TAU : 0), ux = Math.cos(axis), uy = Math.sin(axis), half = (C.apartM * (0.75 * low + 0.25 * high) * (1 - far) + C.spinApartM * (0.3 * low + 0.7 * high) * far + belly) / 2;
  const who = [0, 1].map((i) => { const s = i ? 1 : -1; return { x: ux * half * s, y: uy * half * s, ang: axis + (i ? Math.PI : 0) + (i ? -1 : 1) * spin[i] * turns * TAU }; });
  const local = (p, [x, y, z]) => { const dx = x - p.x, dy = y - p.y, co = Math.cos(p.ang), si = Math.sin(p.ang); return [dx * co + dy * si, z, dy * co - dx * si]; };
  const side = (q, i, s) => [q[0] * own[i], q[1] * own[i], s * q[2] * own[i]];
  // LAS DOS AGARRADAS: la mano derecha de uno con la izquierda del otro. En la vuelta se sueltan: quien gira lleva una mano en alto y la otra
  // abierta, las dos por fuera del pelo, y quien espera le tiene las manos listas
  const reach = [{}, {}];
  // las manos van con los cuerpos: la zancada al lado la dan los dos para el mismo lado, del mismo largo
  const ph = (c / COUNTS) * TAU, strideM = C.strideM * Math.min(m, low * 1.18), slide = danceShift(R.pair[0], ph)[1] * strideM, near = half * (A.s - B.s) / (A.s + B.s) * 0.8;
  // y quedan más cerca del que tiene los brazos cortos
  const sx = -uy * slide + ux * near, sy = ux * slide + uy * near;
  // (con más cuerpo, los hombros van más abiertos: las manos también)
  const wide = C.handsM[0] * m + C.fatSideM * (A.fat + B.fat) / 2;
  for (const i of [0, 1]) {
    const me = who[i], you = who[1 - i], s = i ? -1 : 1, held = [-uy * wide * s + sx, ux * wide * s + sy, C.handsM[1] * (0.7 * low + 0.3 * high)];
    const R = mix(side(C.readyM, i, 1), side(C.highM, i, 1), up[i]), L = mix(side(C.readyM, 1 - i, -1), side(C.openM, 1 - i, -1), up[1 - i]);
    reach[i].R = mix(local(me, held), R, loose); reach[1 - i].L = mix(local(you, held), L, loose);
  }
  return who.map((p, i) => ({ x: D.x + p.x * ppm, y: D.y + p.y * ppm, ang: p.ang, ph, dance: (D.skirts?.[i] && R.pairSkirt || R.pair)[i], reach: R.apart ? { strideM } : { ...reach[i], strideM } }));
}
/** A darse las manos se llega caminando: de donde cada quien estaba parado (`from`: [x, y, ang]) a su lugar en la pareja (`q`, de `coupleAt`), a los `s` segundos. */
export function comeTogether(from, q, s, C) {
  const e = ease(s / C.joinS), d = q.ang - from[2];
  return { ...q, x: from[0] + (q.x - from[0]) * e, y: from[1] + (q.y - from[1]) * e, ang: from[2] + Math.atan2(Math.sin(d), Math.cos(d)) * e };
}
