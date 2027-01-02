// LOS MÚSICOS DE LA TARIMA TOCAN LO QUE SUENA, puro (sin mundo, sin pantalla y sin sonido).
//
// Cada canción trae sus PAPELES al lado de la grabación (`tools/orquesta/orquesta.py → papers`): las mismas notas con que se grabó, instrumento
// por instrumento. De ahí sale lo que hace cada quien en el golpe `at` de la canción (`audio/djSet.js → beatOf`, el reloj del parlante): la
// baqueta cae en la tabla de su nota cuando suena, la trompeta sube a la boca antes de entrar, la vara del trombón va a la posición de la nota.
//
// Las medidas van en CELDAS del avatar (una persona media mide 41,7) en el marco de quien toca: [adelante, a su derecha, arriba] desde sus pies.
// Así un instrumento le queda igual a cualquier estatura y a cualquier tamaño de gente; qué tan grande es una celda lo sabe quien dibuja.
const TAU = Math.PI * 2, RAD = Math.PI / 180, { min, max, abs, sin, cos, hypot, round, floor, exp, sqrt } = Math;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const ease = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
// En el aplauso se quedan quietos y vuelven a mecerse al empezar la canción siguiente.
export const bandSway = (at, over, bpm) => Math.min(1 - ease(over * 60 / bpm / 0.9), ease(at / 2));
const unit = (v) => { const l = hypot(...v) || 1; return v.map((x) => x / l); };
const mix = (a, b, k) => a + (b - a) * k, mix3 = (a, b, k) => a.map((v, i) => mix(v, b[i], k));

// ---- los papeles ------------------------------------------------------------------------------------------------------------
/** Los papeles de una canción, abiertos: { bpm, beats, parts: { instrumento: { t, d, n } } }, con el tiempo en negras. */
export function openPapers({ bpm, beats, tics, parts }) {
  const out = {};
  for (const [who, row] of Object.entries(parts)) {
    const m = row.length / 3, P = (out[who] = { t: new Float32Array(m), d: new Float32Array(m), n: new Uint8Array(m) });
    for (let i = 0, at = 0; i < m; i++) { at += row[i * 3]; P.t[i] = at / tics; P.d[i] = row[i * 3 + 1] / tics; P.n[i] = row[i * 3 + 2]; }
  }
  return { bpm, beats, parts: out };
}

/** El papel de un músico: lo que tocan los instrumentos que él lee (`reads`: { instrumento: "*" | [notas] }), junto y en orden: [[negra, dura, nota]]. */
export function partOf(papers, reads) {
  const out = [];
  for (const [who, notes] of Object.entries(reads)) {
    const P = papers?.parts[who]; if (!P) continue;
    for (let i = 0; i < P.t.length; i++) if (notes === "*" || notes.includes(P.n[i])) out.push([P.t[i], P.d[i], P.n[i]]);
  }
  return out.sort((a, b) => a[0] - b[0] || b[2] - a[2]);
}

/** Los papeles de un silencio: cada quien con su instrumento en descanso. */
export const SILENCE = { bpm: 120, beats: 0, parts: {} };
/** Los papeles de la que suena con sus vecinas: `before` y `after` son { papers, at, k }, y el golpe t de la vecina cae en el `at + t·k` de ésta. */
export const between = (papers, before = null, after = null) => ({ ...papers, before, after });

// las hojas de un músico son listas ordenadas de [negra, …], sueltas o por mano y por pieza: la misma operación en cada una
const each = (a, b, fn, key) => (Array.isArray(a ?? b) ? fn(a || [], b || [], key) : Object.fromEntries([...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].map((k) => [k, each(a?.[k], b?.[k], fn, k)])));
const endOf = (S) => (Array.isArray(S) ? (S.length ? S.at(-1)[0] : -1e9) : Object.values(S).reduce((m, v) => max(m, endOf(v)), -1e9));
const FEW = 24, SOON = 60;      // cuántos golpes se prestan: los últimos de la que sale, y los primeros de la que entra (en un popurrí suena hasta 32 antes de mandar)
/**
 * DE UNA CANCIÓN A LA OTRA SIN BRINCOS: lo de un músico en la primera (`A`) y lo suyo en la que entra (`B`), cuyo golpe t cae en el `at + t·k` de la primera.
 * Mientras A le tenga notas, toca A —en un popurrí las dos suenan a la vez—, y de ahí en adelante B: la misma costura vista desde A (le agrega el principio
 * de B) y vista desde B (`back`: le antepone el final de A), así que al pasar de una cuenta a la otra nadie cambia de postura.
 */
export function sew(A, B, { at, k }, back = false) {
  const end = endOf(A), cut = (end - at) / k + 0.05, on = (t) => t > cut;
  const moved = (list, to, q, key) => list.map(([t, ...more]) => [to(t), ...(key === "part" ? [more[0] * q, ...more.slice(1)] : more)]);
  return back
    ? each(A, B, (a, b, key) => [...moved(a.filter(([t]) => t > a.at(-1)[0] - FEW), (t) => (t - at) / k, 1 / k, key), ...b.filter(([t]) => on(t))])
    : each(A, B, (a, b, key) => [...a, ...moved(b.filter(([t]) => on(t)).filter(([t], i) => !i || t < max(cut, 0) + SOON), (t) => at + t * k, k, key)]);
}

/** SIN PAPELES (no se pudieron bajar): un compás de cuatro por pieza, para que nadie se quede quieto. */
export const IDLE_BEATS = 64;
const IDLE = { strike: [[0, .4, 0], [1, .4, 1], [1.5, .4, 2], [2, .4, 0], [3, .4, 1], [3.5, .4, 2]], blow: [[0, .8, 60], [1.5, .4, 64], [2, 1.6, 67]] };
export const idlePart = (kind) => Array.from({ length: IDLE_BEATS / 4 }, (_, b) => (kind === "blow" && b % 4 > 1 ? [] : IDLE[kind].map(([t, d, n]) => [t + b * 4, d, n]))).flat();

// la última nota que ya entró a la altura de `at` (-1: ninguna)
function last(list, at) { let a = 0, b = list.length; while (a < b) { const m = (a + b) >> 1; if (list[m][0] <= at) a = m + 1; else b = m; } return a - 1; }

// ---- los que soplan -----------------------------------------------------------------------------------------------------------
// cuánto antes de entrar sube el instrumento, cuánto se queda arriba al terminar, y el silencio que no vale la pena bajarlo: en segundos
const READY = 0.75, LINGER = 0.5, LOWER = 0.8, SHORT = 2.4;
// de una nota a la otra se pasa en el silencio que las separa, `AHEAD` segundos antes a lo sumo; si van pegadas (`TIGHT`), en `GLIDE` apenas entra la nueva
const AHEAD = 0.3, TIGHT = 0.04, GLIDE = 0.09;
// el acorde es un solo golpe, y la mano sigue su nota de arriba: el que va sonando (hasta la nota `i`) y el que viene (desde la `i`)
const CHORD = 1 / 24, blow = (part, a, b) => { let n = 0, end = -1e9; for (let k = a; k <= b; k++) { n = max(n, part[k][2]); end = max(end, part[k][0] + part[k][1]); } return { a, t: part[a][0], end, n }; };
const upTo = (part, i) => { if (i < 0) return null; let a = i; while (a > 0 && part[i][0] - part[a - 1][0] < CHORD) a--; return blow(part, a, i); };
const from = (part, i) => { if (i >= part.length) return null; let b = i; while (b + 1 < part.length && part[b + 1][0] - part[i][0] < CHORD) b++; return blow(part, i, b); };
/** Cuánto se luce con esa nota a los `t` segundos de haber entrado: sólo si es larga, de a poco; y al soltarla, vuelve. */
const shine = (long, t) => (long <= 0.6 ? 0 : ease((min(t, long) - 0.2) / 0.9) * (1 - ease((t - long) / 0.35)));
/** QUÉ HACE QUIEN SOPLA: `up` de 0 (el instrumento abajo) a 1 (en la boca), `on` si está sonando, `n` su nota (o la que viene), `hit` el golpe de
 *  lengua con que entra, `hold` cuánto lleva la nota larga (0…1) y `move` de 0 a 1 el camino de la nota anterior a ésta. */
export function windAt(part, at, bpm) {
  const s = 60 / bpm, i = last(part, at), q = upTo(part, i), p = q && upTo(part, q.a - 1), r = from(part, i + 1), end = max(q ? q.end : -1e9, p ? p.end : -1e9);
  const since = q ? (at - q.t) * s : 1e9, rest = (at - end) * s, next = r ? (r.t - at) * s : 1e9;
  const on = rest < 0.02, gap = rest + next;
  const up = on || gap < SHORT ? 1 : max(1 - ease((rest - LINGER) / LOWER), ease(1 - (next - 0.12) / READY));
  const room = min(AHEAD, gap), lead = !on && gap > TIGHT && next < room;       // ya se acomoda para la que viene
  return { up, on, n: (lead ? r : q || r)?.n ?? 60, was: (lead ? q || r : p || q || r)?.n ?? 60, move: lead ? ease(1 - next / room) : q && (q.t - (p ? p.end : -1e9)) * s > TIGHT ? 1 : ease(since / GLIDE),
    hit: on ? exp(-since / 0.09) : 0, hold: max(q ? shine((q.end - q.t) * s, since) : 0, p ? shine((p.end - p.t) * s, (at - p.t) * s) : 0) };
}

/** LA VARA DEL TROMBÓN: la posición de la nota (0 cerrada … 6 del todo afuera), la primera de la serie armónica que le queda por encima. */
const SERIES = [34, 46, 53, 58, 62, 65, 70, 74];
export const slideOf = (n) => { for (const h of SERIES) if (h >= n && h - n <= 6) return h - n; return 0; };

// ---- los que pegan -------------------------------------------------------------------------------------------------------------
/**
 * LA MANO DE CADA GOLPE: [[negra, blanco, nota]] de la izquierda (`L`) y de la derecha (`R`). `aim(nota)` da el blanco, un número que crece hacia
 * su derecha (la tabla de la marimba, el parche). Dos notas a la vez, una por mano; sueltas, se alternan, y un salto largo lo da la mano de ese lado.
 */
export function handsOf(part, aim, { jump = 7, bpm = 120, quick = 0.1 } = {}) {
  const out = { L: [], R: [] }, near = 1 / 24, s = 60 / bpm; let turn = "L", was = null;
  const free = (h, t) => !out[h].length || (t - out[h].at(-1)[0]) * s > quick;
  for (let i = 0; i < part.length;) {
    let j = i; while (j < part.length && part[j][0] - part[i][0] < near) j++;
    const t = part[i][0], to = part.slice(i, j).map((e) => [aim(e[2]), e[2]]).sort((a, b) => a[0] - b[0]), [lo, n] = to[0], [hi, m] = to.at(-1);
    i = j;
    if (hi - lo > 0.5) { if (free("L", t)) out.L.push([t, lo, n]); if (free("R", t)) out.R.push([t, hi, m]); was = null; continue; }
    turn = was != null && abs(lo - was) > jump ? (lo > was ? "R" : "L") : turn === "R" ? "L" : "R";
    if (!free(turn, t)) turn = turn === "R" ? "L" : "R";
    if (free(turn, t)) out[turn].push([t, lo, n]);
    was = lo;
  }
  return out;
}

/**
 * QUÉ MANO DA CADA GOLPE DE LA MARIMBA PARA QUE LOS BOLILLOS NO SE CRUCEN: el reparto más cómodo de la canción entera. Dos notas a la vez, la grave a la izquierda.
 * Sueltas, cuesta repetir mano muy seguido, cuesta correr, y cuesta pasarle por encima a la otra, más entre menos tiempo tenga ella de quitarse; a un paso (`STEP_C`)
 * las dos caben, y se alternan. Lo que dan las manos es lo mismo de `handsOf`. `k`: cuántas celdas de quien toca mide una de una persona media.
 */
const STEP_C = 2.2, MEMORY = 6, SKIP = 30;
export function malletsOf(part, aim, { bpm = 120, k = 1, quick = 0.1 } = {}) {
  const s = 60 / bpm, E = []; for (let i = 0; i < part.length;) { let j = i; while (j < part.length && part[j][0] - part[i][0] < 1 / 24) j++; const to = part.slice(i, j).map((e) => [part[i][0], aim(e[2]), e[2]]).sort((a, b) => a[1] - b[1]); E.push([to[0], to.at(-1)]); i = j; }
  const hit = (S, h, [t, y]) => {
    const e = h === "R" ? 1 : -1, was = S[h], other = S[h === "R" ? "L" : "R"], dt = was ? (t - was[0]) * s : 9; if (dt < quick) return SKIP;
    const over = other ? e * (other[1] - y) / k - STEP_C : 0;
    return max(0, 0.2 - dt) * 30 + (was ? abs(y - was[1]) / k / max(0.1, dt) * 0.02 : 0) + max(0, -e * y / k) * 0.03 + (over > 0 ? over * 0.35 / max(0.12, (t - other[0]) * s) : 0);
  };
  let ways = [{ cost: 0, L: null, R: null, n: [0, 0] }];
  for (const [lo, hi] of E) {
    const two = hi[1] - lo[1] > 0.5 * k, next = new Map();
    for (const S of ways) for (const [l, r] of two ? [[lo, hi]] : [[lo, null], [null, lo]]) {
      // (una mano que acaba de pegar no alcanza: ese golpe se lo salta)
      const a = l && hit(S, "L", l), b = r && hit(S, "R", r), L = l && a < SKIP ? l : null, R = r && b < SKIP ? r : null, n = [L ? 0 : S.n[0] + 1, R ? 0 : S.n[1] + 1], cost = S.cost + (a || 0) + (b || 0), key = `${min(n[0], MEMORY)},${min(n[1], MEMORY)}`, was = next.get(key);
      if (!was || cost < was.cost) next.set(key, { cost, L: L || S.L, R: R || S.R, n, by: S, did: [L, R] });
    }
    ways = [...next.values()];
  }
  const out = { L: [], R: [] }; for (let S = ways.reduce((a, b) => (b.cost < a.cost ? b : a)); S.by; S = S.by) { if (S.did[0]) out.L.push(S.did[0]); if (S.did[1]) out.R.push(S.did[1]); }
  out.L.reverse(); out.R.reverse(); return out;
}

/**
 * DÓNDE VA UNA BAQUETA en el golpe `at`: `to` el blanco (viaja al siguiente y llega antes de pegar) y `high` cuánto levanta, de 0 —EXACTO en el
 * golpe— a 1. `hit`: lo que queda del último golpe, para lo que vibra o se enciende con él. `blend(f, home)`: el mismo viaje de otra medida del
 * blanco (qué tan adelante queda la tabla, por ejemplo), con `f` sobre la fila de la lista.
 */
export function strokeAt(list, at, bpm, home = 0) {
  const s = 60 / bpm, i = last(list, at), a = list[i], b = list[i + 1];
  const since = a ? (at - a[0]) * s : 9, left = b ? (b[0] - at) * s : 9, gap = since + left;
  // de una tabla a la otra; si falta mucho, se va a descansar al medio y vuelve con tiempo
  const go = ease(since / max(0.05, gap * 0.82)), away = ease((since - 0.25) / 0.7), back = ease(1 - (left - 0.1) / 0.5);
  const blend = (f, rest) => {
    if (gap > 2.4) return mix(mix(a ? f(a) : rest, rest, away), b ? f(b) : rest, back);
    return b ? mix(a ? f(a) : f(b), f(b), go) : a ? f(a) : rest;
  };
  const tall = clamp(0.24 + 1.5 * gap, 0.24, 0.72) + 0.28 * exp(-(((left - 0.13) / 0.07) ** 2));
  return { to: blend((e) => e[1], home), blend, high: tall * min(1, since / 0.07) ** 0.7 * min(1, left / 0.09) ** 0.8, hit: a ? exp(-since / 0.11) : 0, on: a ? a[1] : null, left, since };
}

// ---- el cuerpo -----------------------------------------------------------------------------------------------------------------
/** Una persona media, en celdas: la articulación de la cabeza, hasta dónde le llega el frente del cuerpo y dónde está su hombro. */
export const MEDIUM = { head: [2, 25.7], front: 4, shoulder: [0, 6.5, 21.9] };
const LIPS = [3.15, 3.3];     // de la articulación de la cabeza a los labios: adelante y arriba
const ALL_IN = { off: 0, sway: 1 };
/**
 * EL CUERPO BAILA DONDE ESTÁ PARADO, al golpe: se mece de un lado al otro (`side`), cede en las rodillas (`dip`), gira el instrumento hacia un lado y el
 * otro (`yaw`, la fila entera junta) y se echa atrás en la nota larga. `k`: cuánto le mete, que no es igual el que sopla que el que espera. De quien
 * toca (`who`), `off` son los golpes que va corrido de los demás y `sway` cuánto baila: 0 en el descanso entre una canción y la otra.
 */
export function groove(at, { k = 1, yaw = 0.14 } = {}, { off = 0, sway = 1 } = ALL_IN) {
  const w = sin(Math.PI * (at + off)), down = 0.5 + 0.5 * cos(TAU * (at + off)), q = k * sway;      // abajo en el golpe
  return { side: 1.7 * w * q, dip: 0.35 + 1.15 * down * q, yaw: yaw * sin(Math.PI * (at + off) / 2) * q };
}
/** El cuerpo de quien ya está tallado (`avatar/index.js → modelFor`): a más contextura, más lejos le queda todo lo que lleva al frente. */
const bodies = new WeakMap();
export function bodyOf(carved, BONES) {
  if (!carved) return MEDIUM;
  let b = bodies.get(carved); if (b) return b;
  const at = (n) => carved.joints[BONES.indexOf(n)], h = at("head"), a = at("upperArmR"), P = carved.positions, trunk = new Set(["hips", "spine"].map((n) => BONES.indexOf(n)));
  let front = 0; for (let i = 0; i < carved.skin.length; i++) if (trunk.has(carved.skin[i]) && abs(P[i * 3 + 2]) < 3 && P[i * 3 + 1] > 9 && P[i * 3 + 1] < a[1] - 3) front = max(front, P[i * 3]);
  bodies.set(carved, (b = { head: [h[0], h[1]], front: front || MEDIUM.front, shoulder: [a[0], a[2], a[1]] }));
  return b;
}
/** Un punto pegado al cuerpo que se meció así. */
const carried = (p, G) => [p[0], p[1] + G.side, p[2] - G.dip];
/** El giro del cuerpo (`G.yaw`, hacia su derecha) alrededor de su eje: de un punto, o de una dirección. */
export const turnBy = (G) => { const c = cos(G.yaw), s = sin(G.yaw); return { at: (p) => [p[0] * c - (p[1] - G.side) * s, p[0] * s + (p[1] - G.side) * c + G.side, p[2]], dir: (d) => [d[0] * c - d[1] * s, d[0] * s + d[1] * c, d[2]] }; };

// ---- las manos --------------------------------------------------------------------------------------------------------------------
/**
 * CÓMO SE AGARRA CADA COSA, en el marco del instrumento. `at`: lo que toca la mano; `along`, hacia dónde va su pulgar; `palm`, hacia dónde mira la
 * palma; `fold` y `thumb`, los grados que doblan los dedos y el pulgar; `tips`, que `at` es el de las YEMAS (una llave, un pistón, un parche); sin eso
 * es el medio de lo agarrado, de radio `r`. `elbow`, hacia dónde se abre el codo, en el marco del cuerpo. La palma está puesta para que la mano siga al
 * antebrazo: cuánto se quiebra cada muñeca lo mide `tools/test-band.mjs`. (Las claves son las de `hold` del paquete, `avatar3d/skeleton.js`.)
 */
const SLANT = 28, ROLL = 20;      // lo que la mano se ladea y gira para seguir al antebrazo: sin eso, con las llaves a escuadra, la muñeca se quebraba hasta el doble
const flip = (v) => v && [v[0], v[2], v[1]];      // de [adelante, derecha, arriba] a [adelante, arriba, derecha], como las pide el avatar
/** Las dos manos de `H`, puestas: `put` lleva un punto del instrumento al cuerpo y `aim` una dirección; `slide`, lo que corre cada una; `press`, lo que apretan sus dedos;
 *  `up`, 1 tocando y 0 en descanso, que ahí la mano se ladea lo que quiera. */
function grips(H, put, aim, slide = {}, press = {}, up = 1) {
  const out = { hold: {} };
  for (const s of ["R", "L"]) {
    const { at, along, palm, elbow, slant = SLANT, ...g } = H[s];
    out[s] = flip(put([at[0] + (slide[s] || 0), at[1], at[2]]));
    out.hold[s] = { slant: mix(SLANT, slant, up), roll: ROLL, ...g, r: g.r || 0, along: flip(aim(along)), palm: flip(palm && aim(palm)), elbow: flip(elbow), press: press[s] };
  }
  return out;
}
/**
 * UNA MANO SOBRE LAS LLAVES DE UN TUBO: las yemas al frente, el pulgar por detrás y la palma a un costado (`e`: 1 la izquierda, que entra por ese lado; -1 la
 * derecha). `up` va por el tubo hacia la boca y `out` es su frente. Lo que se ladea la palma es lo que se doblan los dedos: así la yema cae de lleno en la llave.
 */
const onKeys = (e, at, up, out, { fold = [32, 26], thumb = 56, elbow = [-0.3, -0.75 * e, -1] } = {}) => {
  const b = (fold[0] + fold[1]) * RAD, c = cos(b), k = sin(b); return { at, along: up, palm: [-out[0] * c, e * k, -out[2] * c], fold, thumb, tips: true, elbow };
};
/** QUÉ DEDOS ESTÁN ARRIBA en la nota `n`: [el índice, los otros tres], en grados. Con cada nota cambia alguno, y entra con ella. */
const FINGERS = [[0, 0], [1, 0], [0, 1], [1, 1], [0, 1], [1, 0]];
function fingering({ n, was, move }, lift = 22) {
  const a = (q, o) => FINGERS[(q + o) % 6], by = (o) => [0, 1].map((i) => -lift * mix(a(was, o)[i], a(n, o)[i], move));
  return { R: by(0), L: by(2) };
}

// ---- los instrumentos en la boca ------------------------------------------------------------------------------------------------
// `rest`: dónde descansa y cuánto apunta hacia arriba; `down`, hacia dónde apunta tocando. Las manos, como arriba, y qué tan cerca de la boca quedan sus
// pistones y sus llaves está a la medida de los brazos, que en esta gente son cortos para su cabeza
const SAX = (k, ax, bx, h, l) => {
  // el tubo va de [ax, -1.2] a [bx, -h]: por ahí se reparten las dos manos, la izquierda arriba
  const d = [bx - ax, 0, 1.2 - h], n = hypot(...d), up = d.map((v) => -v / n), out = [up[2], 0, -up[0]], on = (q, r) => [(ax + d[0] * q + out[0] * r) * k, 0, (-1.2 + d[2] * q + out[2] * r) * k];
  return { L: onKeys(1, on(l[0], 0.95), up, out), R: onKeys(-1, on(l[1], 1.2), up, out), hook: on(0.42, -0.85) };      // `hook`: la argolla de la correa, por detrás
};
export const HORNS = {
  // la izquierda abraza los pistones por su costado, y la derecha los toca por arriba con las yemas
  trumpet: {
    rest: [5.4, 0, 22.4], restUp: -0.42, down: -0.1, lift: 0.22,
    R: { at: [4.55, -0.1, 0.56], along: [-0.9, 0.06, 0.34], palm: [0.35, -1, -0.1], fold: [68, 54], thumb: 70, tips: true, slant: 12, elbow: [-0.2, 0.9, -1] },
    L: { at: [4.4, -0.2, -1.1], along: [-0.5, 0, 0.87], palm: [0, 1, 0], r: 0.6, fold: [24, 74], thumb: 40, elbow: [-0.2, -0.9, -1] },
  },
  // en descanso, el trombón va derecho con la vara hacia el piso y la vuelta junto a la cara
  trombone: { rest: [8.2, 0.8, 20.6], restUp: -1.42, down: -0.24, lift: 0.3, R: { at: [4.9, 0.1, -1.25], along: [0, 0, 1], r: 0.3 }, L: { at: [2.4, 0, -1.25], along: [0, 0, 1], r: 0.3 }, slide: 0.42 },
  alto: { rest: [3.9, 0.6, 24.4], restUp: -0.1, down: 0, lift: 0.2, ...SAX(1, 3, 4.5, 12, [0.3, 0.72]) },
  // el clarinete cuelga de la boca y se alza en la nota larga, que es cuando se luce
  clarinet: { rest: [5.4, 0.4, 25], restUp: -1.3, down: -1.06, lift: 0.5, L: onKeys(1, [4.6, 0, 0.62], [-1, 0, 0], [0, 0, 1]), R: onKeys(-1, [8.6, 0, 0.66], [-1, 0, 0], [0, 0, 1]) },
  tenor: { rest: [3.8, 0.8, 24.2], restUp: -0.11, down: 0, lift: 0.18, ...SAX(1.16, 3, 4.5, 12, [0.27, 0.66]) },
};
const spin = ([x, y, z], a) => { const c = cos(a), s = sin(a); return [x * c - z * s, y, x * s + z * c]; };

/** QUIEN SOPLA: { G (el baile), head (cuánto alza la cara), at, tilt (dónde y cómo va el instrumento), slide, reach }. */
export function hornPose(kind, part, at, bpm, body = MEDIUM, who = ALL_IN) {
  const H = HORNS[kind], w = windAt(part, at, bpm), up = ease(w.up), G = groove(at, { k: mix(1.15, 0.85, up), yaw: 0.2 }, who);
  const lift = H.lift * w.hold * up, head = lift - 0.1 * (1 - up) * (0.5 + 0.5 * cos(TAU * at)) * who.sway;
  const lips = spin([LIPS[0], 0, LIPS[1]], head), mouth = carried([body.head[0] + lips[0], 0, body.head[1] + lips[2]], G);
  // en la nota que entra da un toquecito hacia adelante
  const place = mix3(carried([H.rest[0] + 0.3 * (body.front - MEDIUM.front), H.rest[1], H.rest[2] + body.shoulder[2] - MEDIUM.shoulder[2]], G), [mouth[0] + 0.25 * w.hit, mouth[1], mouth[2]], up), tilt = mix(H.restUp, H.down + lift + 0.05 * w.hit, up);
  const slide = H.slide ? mix(slideOf(w.was), slideOf(w.n), w.move) * H.slide * up : 0;
  return { G, head, at: place, tilt, slide, up, w, reach: grips(H, (q) => add(place, spin(q, tilt)), (d) => spin(d, tilt), { R: slide }, H.slide ? {} : fingering(w, kind === "trumpet" ? 14 : 22), up) };
}
const add = (p, v) => [p[0] + v[0], p[1] + v[1], p[2] + v[2]];

// EL SUSAFÓN no se sube ni se baja: va alrededor del cuerpo, con la boquilla siempre en los labios. La derecha, con las yemas en los pistones; la
// izquierda descansa sobre el tubo grande, con los dedos por encima
export const SOUSA = {
  valves: [[8.4, 1.9], [8.4, 2.65], [8.4, 3.4]], topZ: 19.2,
  R: { at: [8.4, 2.9, 19.5], along: [0.1, -1, 0.1], palm: [0.42, 0, -0.9], fold: [30, 38], thumb: 20, tips: true, elbow: [-0.3, 0.8, -1] },
  L: { at: [9.9, -5.6, 23.3], along: [0.57, 0.69, -0.45], palm: [0.55, -0.1, -0.84], r: 1.15, fold: [38, 44], thumb: 30, elbow: [-0.3, -0.9, -1] },
};
export function sousaPose(part, at, bpm, body = MEDIUM, who = ALL_IN) {
  const w = windAt(part, at, bpm), G = groove(at, { k: 1, yaw: 0.26 }, who), d = body.front - MEDIUM.front;
  return { G, head: 0, at: carried([d, 0, 0], G), puff: w.hit, w, reach: grips(SOUSA, (q) => add(carried([d, 0, 0], G), q), (q) => q, {}, { R: fingering(w, 16).R }) };
}

// ---- el acordeón y la guitarra -----------------------------------------------------------------------------------------------------
/**
 * EL ACORDEÓN: el lado de las teclas va quieto contra el pecho y el de los bajos es el que se abre. `open` de 0 a 1: mientras suena abre dos golpes y cierra
 * dos; callado, se queda a medio cerrar. La derecha entra por la orilla del teclado y dobla los dedos sobre las teclas; la izquierda va metida bajo su
 * correa, con la palma contra los botones. `at` es el filo del fuelle del lado de las teclas.
 */
export const ACCORDION = {
  deepC: 1.7, keyX: 1.5, keyY: [2.3, 4.4],
  R: { at: [1.72, 3.5, 0], along: [-0.3, 0.1, 1], palm: [-0.35, -0.93, 0], fold: [56, 56], thumb: 30, tips: true, slant: 38, elbow: [-0.7, 0.9, -0.7] },
  L: { at: [0.5, -2.75, 0.6], along: [-0.35, 0, 1], palm: [0, 1, 0], fold: [14, 26], thumb: 14, tips: true, elbow: [-0.7, -0.9, -0.7] },
};
export function accordionPose(part, at, bpm, body = MEDIUM, who = ALL_IN) {
  const w = windAt(part, at, bpm), G = groove(at, { k: 1, yaw: 0.1 }, who), play = ease(w.up), tri = abs(((at / 4) % 1 + 1) % 1 * 2 - 1);
  const open = mix(0.16, 0.12 + 0.88 * (0.5 - 0.5 * cos(Math.PI * tri)), play), wide = 2.4 + 5.6 * open, place = carried([body.front + ACCORDION.deepC + 0.3, body.shoulder[1] - 5.3, 17.4 + body.shoulder[2] - MEDIUM.shoulder[2]], G);
  const key = (n) => 3.2 * clamp((n - 70) / 16, -1, 1), z = mix(key(w.was), key(w.n), w.move), A = { R: { ...ACCORDION.R, at: [ACCORDION.R.at[0], ACCORDION.R.at[1], z] }, L: { ...ACCORDION.L, at: [ACCORDION.L.at[0], ACCORDION.L.at[1] - wide, ACCORDION.L.at[2]] } };
  return { G, head: 0.05 * sin(Math.PI * at / 2) * who.sway, at: place, open, wide, w, reach: grips(A, (q) => add(place, q), (q) => q, {}, fingering(w)) };
}

/**
 * LA GUITARRA, como se lleva de verdad: el mástil sube (`slantDeg`) y va hacia adelante (`outDeg`), y la tapa mira un poco para arriba (`tiltDeg`). Así su
 * costado derecho queda junto al cuerpo y el antebrazo pasa por encima del borde, por delante de la tapa; de frente y a plomo, tenía que atravesar la caja.
 * Dentro de su marco (x por el mástil, y hacia el piso, z hacia el público), `k` su tamaño, `neck` de dónde a dónde se pisa y `palm` dónde va la derecha.
 */
export const GUITAR = { k: 0.84, at: [2.4, 1.6, 15.2], slantDeg: 22, outDeg: 20, tiltDeg: 12, neck: [8.4, 15.6], palm: [-1.4, -2.3, 2.6], open: [14, 10], closed: [66, 60], drop: 0.9, elbow: [0.4, 0.6, -0.5], wayR: [0.85, -0.5, 0], faceR: [0, 0, -1] };
/** Los ejes de la guitarra en el cuerpo de quien la lleva. */
export function guitarAxes({ slantDeg, outDeg, tiltDeg } = GUITAR) {
  const a = slantDeg * RAD, o = outDeg * RAD, t = tiltDeg * RAD, n = [cos(o), sin(o), 0], e = [-sin(a) * sin(o), sin(a) * cos(o), cos(a)];      // el frente y el borde de arriba, con la tapa a plomo
  return { f: [sin(o) * cos(a), -cos(o) * cos(a), sin(a)], s: e.map((v, i) => n[i] * sin(t) - v * cos(t)), up: n.map((v, i) => v * cos(t) + e[i] * sin(t)) };
}
/** QUIEN LA TOCA: la derecha rasguea en cada acorde (baja, sube, baja…) abriendo y recogiendo los dedos, y la izquierda corre por el mástil con la nota. */
export function guitarPose(part, at, bpm, body = MEDIUM, who = ALL_IN) {
  const G = groove(at, { k: 1, yaw: 0.12 }, who), i = last(part, at), s = 60 / bpm, q = part[i], t = q?.[0];
  // qué rasgueo es (las notas del mismo acorde son uno solo) y cuándo viene el otro
  let j = i; while (j > 0 && part[j - 1][0] > (t ?? 0) - 1 / 12) j--;
  const r = part[i + 1], since = q ? (at - part[j][0]) * s : 9, left = r ? (r[0] - at) * s : 9, down = round((q?.[0] ?? 0) * 2) % 2 === 0 ? 1 : -1;
  const sweep = since > 1.2 && left > 0.4 ? 0.9 : down * mix(1, -1, ease((since + 0.03) / 0.13)), go = (1 - sweep) / 2;      // `go`: 0 arriba, con los dedos recogidos; 1 abajo, abiertos
  const { k, neck, palm, open, closed, drop } = GUITAR, X = guitarAxes(), n = clamp(((q?.[2] ?? 60) - 52) / 24);
  const place = carried([body.front + GUITAR.at[0], GUITAR.at[1], GUITAR.at[2] + body.shoulder[2] - MEDIUM.shoulder[2]], G);
  const way = ([x, y, z]) => X.f.map((v, m) => v * x + X.s[m] * y + X.up[m] * z), on = (p) => add(place, way(p).map((v) => v * k));
  const H = {
    // la palma delante de la tapa, con los dedos cayendo sobre las cuerdas; por el mástil, la palma por debajo y los dedos que suben a pisar
    R: { at: on([palm[0], palm[1] + drop * go, palm[2]]), along: way(GUITAR.wayR), palm: way(GUITAR.faceR), fold: open.map((v, m) => mix(closed[m], v, go)), thumb: 38, elbow: GUITAR.elbow },
    L: { at: on([mix(neck[1], neck[0], n), 0, 0.7]), along: way([1, 0, 0]), palm: way([0, -1, 0.15]), r: 0.55, fold: [62, 74], thumb: 40, elbow: [-0.2, -0.7, -1] },
  };
  return { G, head: -0.06 * (0.5 + 0.5 * cos(TAU * at)) * who.sway, at: place, axes: X, on, sweep, hit: exp(-since / 0.2), reach: grips(H, (p) => p, (v) => v) };
}

// ---- la marimba ----------------------------------------------------------------------------------------------------------------------
const BLACK = new Set([1, 3, 6, 8, 10]);
/** EL TECLADO de `lo` a `hi` (notas MIDI): por tabla { n, black, y (celdas a la derecha de quien toca, desde el centro), x (desde el borde), long }; las graves, a su
 *  izquierda y más largas. Las dos filas se juntan en el medio (`whiteC`, `blackC`): las naturales terminan ahí y las alteradas, un escalón más arriba, ahí empiezan. */
export function keyboard({ lo, hi, stepC, longC, whiteC, blackC }) {
  const out = []; let white = 0;
  for (let n = lo; n <= hi; n++) { const black = BLACK.has(n % 12), long = mix(longC[0], longC[1], (n - lo) / (hi - lo)); if (!black) white++; out.push({ n, black, y: (black ? white : white - 0.5) * stepC, x: black ? blackC + long / 2 : whiteC - long / 2, long }); }
  const half = white * stepC / 2; for (const k of out) k.y -= half;
  return { keys: out, half, lo, hi };
}
/** La nota `n` en la zona de quien toca, subida o bajada por octavas hasta que le quede enfrente (`at`, el medio de su zona; `reach`, hasta dónde llega). */
export function keyFor(K, n, at, reach) {
  let best = null;
  for (let m = n % 12 + 12 * Math.ceil((K.lo - n % 12) / 12); m <= K.hi; m += 12) { const k = K.keys[m - K.lo], far = abs(k.y - at), own = far <= reach ? abs(m - n) * 1e-3 : far; if (!best || own < best[0]) best = [own, k]; }
  return best[1];
}
/**
 * LA MARIMBA, en celdas, y CÓMO SE AGARRA SU BOLILLO. A `frontC` de los pies de quien toca, el borde; de ahí, `hitC` es dónde cae el golpe: en el medio de las
 * naturales y en la punta de acá de las alteradas. Las manos van a los lados y arriba de las tablas, con los antebrazos al frente, y los palos hacia el medio:
 * así cruzan la palma por debajo de los dedos. Con el palo derecho al frente, en línea con el antebrazo, la muñeca se quebraba hasta 77° y el bolillo parecía
 * salir de la punta de la mano. `inDeg`: cuánto apuntan hacia el medio con la tabla al frente del hombro, y `outK` cuánto se abren por cada celda que queda más
 * afuera; `dropDeg`: cuánto bajan hacia la tabla; `gripC`: de la mano a la bola. Salieron de medir la muñeca en cada tabla (`tools/test-band.mjs`).
 *
 * SON DOS EN EL MISMO TECLADO: cada quien se para a `zoneC` del medio y toca `reachC` [hacia el vecino, hacia afuera]; lo que le quede más allá lo toca una octava
 * más cerca. Su mano de adentro se queda a `roomC` del medio —ahí el palo apunta más al frente— y hacia el vecino el cuerpo se echa apenas (`leanK`). `aheadC`:
 * las dos bolas de uno no caen en el mismo punto de la tabla, una va un poco más adelante.
 */
export const MARIMBA = { frontC: 7, whiteC: 7, blackC: 5.6, hitC: [3.7, 6.7], topC: 13.4, stepUpC: 1.3, barC: 0.8, ballC: 0.72, gripC: 11, buttC: 2.4, zoneC: 15.5, reachC: [7, 11], roomC: 2.2, leanK: 0.35, aheadC: 0.7, inDeg: 44, outK: 3, dropDeg: 24, liftDeg: 25, liftC: 1.3 };
export const KEYS = keyboard({ ...MARIMBA, lo: 48, hi: 96, stepC: 1.9, longC: [7.6, 4.6] });
/** QUIEN TOCA LA MARIMBA, parado a `zone · zoneC` del centro del teclado (1 o −1; sin vecino, 0): { G, mallets: [{ tip, hand, along, hit, on }], reach }. Las baquetas, en su propio
 *  marco. NADIE SE CRUZA: de sus dos bolillos, el que no está pegando le hace campo al otro, y su mano de adentro no pasa de `roomC` antes del medio, que de ahí es del vecino. */
export function marimbaPose(hands, at, bpm, body = MEDIUM, who = ALL_IN, M = MARIMBA, zone = 0) {
  const G = groove(at, { k: 0.7, yaw: 0 }, who), sides = { R: 1, L: -1 }, out = [], reach = { hold: {} }, near = M.frontC + max(0, body.front - MEDIUM.front), up = (e) => (BLACK.has(e[2] % 12) ? 1 : 0);
  const S = Object.fromEntries(Object.keys(sides).map((s) => [s, strokeAt(hands[s], at, bpm, sides[s] * 3.4)])), over = S.L.to - S.R.to;
  if (over > 0) { const idle = (q) => 1.001 - exp(-((min(q.left, q.since) / 0.07) ** 2)), l = idle(S.L), r = idle(S.R); S.L.to -= over * l / (l + r); S.R.to += over * r / (l + r); }
  // el cuerpo se va detrás de las manos, y hacia el vecino apenas
  const aside = clamp((S.R.to + S.L.to) / 2 * 0.7, -5, 5); G.side = (aside * zone < 0 ? aside * M.leanK : aside) + 0.45 * G.side;
  for (const s of ["L", "R"]) {
    const q = S[s], e = sides[s], far = q.blend(up, 0), bar = [near + mix(M.hitC[0], M.hitC[1], far) - e * M.aheadC, q.to, M.topC + M.stepUpC * far + M.ballC];
    // el palo termina EXACTO en su tabla; para levantarlo sube un poco la mano y el resto lo pone la muñeca, con la bola siempre encima de ella
    const drop = -M.dropDeg * RAD, tilt = drop + M.liftDeg * RAD * q.high, most = e * zone < 0 ? Math.asin(clamp((M.zoneC - M.roomC - e * q.to) / (M.gripC * cos(tilt)), -0.3, 1)) : 9;
    const turn = min(clamp(M.inDeg - M.outK * (e * (q.to - G.side) - body.shoulder[1]), 10, 74) * RAD, most), d = [cos(turn) * cos(tilt), -e * sin(turn) * cos(tilt), sin(tilt)];
    const hand = [bar[0] - cos(turn) * cos(drop) * M.gripC, bar[1] - d[1] * M.gripC, bar[2] - sin(drop) * M.gripC + M.liftC * q.high];
    out.push({ side: s, tip: hand.map((v, i) => v + d[i] * M.gripC), hand, along: d, hit: q.hit, on: q.on });
    reach[s] = [hand[0], hand[2], hand[1]]; reach.hold[s] = { along: [d[0], d[2], d[1]], r: 0.3, slant: SLANT };
  }
  return { G, head: -0.2 - 0.07 * max(S.R.hit, S.L.hit), lean: 0.2, twist: clamp((S.R.to + S.L.to) * 0.012, -0.2, 0.2), mallets: out, reach };
}

// ---- la percusión --------------------------------------------------------------------------------------------------------------------
export const CONGAS = { topC: 15.4, rC: 4.3, at: [[8.9, -4.8], [8.9, 4.8]] };      // la quinto a su izquierda y la tumba a su derecha
/** LAS CONGAS a mano limpia, con la palma abierta: la yema cae cerca del medio del parche y la muñeca levanta la mano para la otra. El blanco es 0 (la de la izquierda) o 1 (la de la derecha). */
export function congasPose(hands, at, bpm, body = MEDIUM, who = ALL_IN, C = CONGAS) {
  const G = groove(at, { k: 1, yaw: 0 }, who), H = {}, hits = [0, 0], x = C.at[0][0] + body.front - MEDIUM.front;
  for (const [s, e] of [["L", -1], ["R", 1]]) {
    const q = strokeAt(hands[s], at, bpm, e > 0 ? 0.62 : 0.2), up = (34 * q.high - 7) * RAD;
    H[s] = { at: [x - 0.4, mix(C.at[0][1], C.at[1][1], q.to) + e * 0.7, C.topC + 0.1 + q.high * 4.6], along: [0.1, -e, 0], palm: [sin(up), 0, -cos(up)], fold: [7 + 8 * q.high, 9 + 10 * q.high], thumb: 6, tips: true, slant: 70, elbow: [-0.5, 0.75 * e, -1] };
    if (q.on != null) hits[round(q.on)] = max(hits[round(q.on)], q.hit);
  }
  return { G, head: -0.1 - 0.1 * (0.5 + 0.5 * cos(TAU * at)) * who.sway, lean: 0.12, hits, reach: grips(H, (p) => p, (v) => v) };
}

/** EL REDOBLANTE lleva el tambor del paquete y sus bolillos (`domain/drum.js`): aquí, cuánto levanta cada mano. */
export function snarePose(hands, at, bpm, who = ALL_IN) {
  const G = groove(at, { k: 0.8, yaw: 0.1 }, who), L = strokeAt(hands.L, at, bpm), R = strokeAt(hands.R, at, bpm);
  return { G, head: -0.12 - 0.08 * max(L.hit, R.hit), raise: [L.high, R.high] };
}

/**
 * LA BATERÍA, en celdas desde los pies de quien la toca, sentado en su banquito (`seatC` de alto). De cada pieza, `at` el medio de donde se pega, `r` su radio, `deep`
 * el hondo del tambor, `tiltDeg` cuánto se inclina hacia él, `inK` a cuánto del medio cae la punta —del lado de él— y `hand` la mano que le pega (sin ella, cualquiera).
 * `L` y `R`: dónde queda esa mano en el golpe, medida para que la muñeca vaya derecha y el palo cruce la palma (`tools/test-band.mjs`); `gripC`, de ahí a la punta.
 */
export const KIT = {
  seatC: 9.5, gripC: 9.5, buttC: 2.3, liftDeg: 46, liftC: 1.5, kick: { at: [17.6, 1.2, 7.3], r: 7, halfC: 4, pedalC: 12.6 },
  pieces: {
    snare: { at: [10.4, -2.6, 14.8], r: 4.1, deep: 3.2, tiltDeg: 4, inK: 0.15, L: [6.6, -11.2, 16.9], R: [9, 6.9, 16.2] },
    hat: { at: [12.2, -10.4, 17], r: 4, deep: 0, tiltDeg: 0, inK: 0.62, hand: "L", L: [2.9, -10.1, 22.4] },
    tom1: { at: [14.8, -4.2, 19.4], r: 3.6, deep: 3.8, tiltDeg: 24, inK: 0.2, L: [9.4, -12.2, 19.9], R: [10.1, 4.5, 17.9] },
    tom2: { at: [15.2, 4.4, 19.4], r: 3.9, deep: 4.1, tiltDeg: 24, inK: 0.2, L: [8.6, -2.8, 16.6], R: [9, 12, 18.5] },
    floor: { at: [11.2, 11.4, 14.8], r: 4.7, deep: 8.6, tiltDeg: 5, inK: 0.2, hand: "R", R: [4.2, 14.4, 20] },
    crash: { at: [15.4, -12.4, 25], r: 5, deep: 0, tiltDeg: 20, inK: 0.74, hand: "L", L: [4.4, -14.9, 23.8] },
    ride: { at: [15.4, 12.6, 22.6], r: 5.8, deep: 0, tiltDeg: 18, inK: 0.5, hand: "R", R: [5, 15.6, 21.8] },
  },
};
/** El marco de una pieza que se inclina `tiltDeg` hacia quien la toca: `f` se aleja de él y `up` es la cara donde se pega. `more`: lo que se mece (un platillo). */
export function facing(at, tiltDeg, more = 0) { const h = hypot(at[0], at[1]) || 1, u = [at[0] / h, at[1] / h], t = tiltDeg * RAD + more, c = cos(t), k = sin(t); return { p: at, f: [u[0] * c, u[1] * c, k], s: [-u[1], u[0], 0], up: [-u[0] * k, -u[1] * k, c] }; }
for (const P of Object.values(KIT.pieces)) {
  const F = facing(P.at, P.tiltDeg); P.hit = P.at.map((v, i) => v - F.f[i] * P.r * P.inK + F.up[i] * 0.15);
  // el palo mide lo mismo en todos los golpes: la mano, a esa distancia justa de la punta
  for (const s of ["L", "R"]) if (P[s]) { const d = unit(P.hit.map((v, i) => v - P[s][i])); P[s] = P.hit.map((v, i) => v - d[i] * KIT.gripC); }
}
/**
 * QUIÉN PEGA EN QUÉ: de los golpes de cada pieza ({ pieza: [[negra, dura, nota]] }), los de cada mano [[negra, pieza]], los del pie derecho (el bombo) y cuándo suena cada platillo.
 * Dos a la vez, una por mano, cada una de su lado; sueltos, lo que tiene mano es de ella, y la caja y los toms se alternan con la que no venga ni vaya corriendo a otra pieza.
 */
export function kitHands(parts, bpm, K = KIT) {
  const out = { L: [], R: [], foot: [], rung: {} }, s = 60 / bpm, all = [], other = { L: "R", R: "L" }; let turn = "L";
  for (const [who, part] of Object.entries(parts)) { if (who === "kick") out.foot = part.map((e) => [e[0], 0]); else { out.rung[who] = part.map((e) => [e[0]]); for (const e of part) all.push([e[0], who]); } }
  all.sort((a, b) => a[0] - b[0]);
  const free = (h, t) => !out[h].length || (t - out[h].at(-1)[0]) * s > 0.06;
  const busy = (h, t, who, i) => { const was = out[h].at(-1); if (was && was[1] !== who && (t - was[0]) * s < 0.24) return true; for (let k = i; k < all.length && (all[k][0] - t) * s < 0.2; k++) if (K.pieces[all[k][1]].hand === h && all[k][1] !== who) return true; return false; };
  for (let i = 0; i < all.length;) {
    let j = i; while (j < all.length && all[j][0] - all[i][0] < 1 / 24) j++;
    const t = all[i][0], hit = [...new Set(all.slice(i, j).map((e) => e[1]))].sort((a, b) => K.pieces[a].at[1] - K.pieces[b].at[1]); i = j;
    if (hit.length > 1) { for (const [h, who] of [["L", hit[0]], ["R", hit.at(-1)]]) if (free(h, t) && K.pieces[who].hand !== other[h]) out[h].push([t, who]); continue; }
    const who = hit[0]; let h = K.pieces[who].hand || other[turn];
    if (!K.pieces[who].hand && (!free(h, t) || (busy(h, t, who, i) && !busy(other[h], t, who, i) && free(other[h], t)))) h = other[h];
    if (free(h, t)) { out[h].push([t, who]); turn = h; }
  }
  return out;
}
/** Cuánto hace, en segundos, del último golpe de esa lista. */
export const sinceIn = (list, at, bpm) => { const i = list ? last(list, at) : -1; return i < 0 ? 99 : (at - list[i][0]) * 60 / bpm; };
/** QUIEN TOCA LA BATERÍA: { sticks: [{ tip, hand, along }], rock (cuánto se mece cada platillo), beater (el mazo del pedal: 0 en el parche … 1 atrás), pedals, reach }. */
export function kitPose(S, at, bpm, who = ALL_IN, K = KIT) {
  const sticks = [], reach = { hold: {} }, rest = K.pieces.snare, hits = [];
  for (const [s, e] of [["L", -1], ["R", 1]]) {
    const q = strokeAt(S[s], at, bpm), P = (r) => K.pieces[r[1]], of = (pick, calm) => [0, 1, 2].map((i) => q.blend((r) => pick(P(r))[i], calm[i]));
    const hand = of((p) => p[s] || rest[s], [rest[s][0] - 1, rest[s][1], rest[s][2] + 0.6]), to = of((p) => p.hit, [rest.hit[0], rest.hit[1] + e * 1.4, rest.hit[2] + 1.6]);
    const d = unit(to.map((v, i) => v - hand[i])), flat = hypot(d[0], d[1]) || 1e-3, a = Math.atan2(d[2], flat) + q.high * K.liftDeg * RAD, dir = [d[0] / flat * cos(a), d[1] / flat * cos(a), sin(a)];
    hand[2] += q.high * K.liftC; hits.push(q.hit);
    sticks.push({ side: s, hand, along: dir, tip: hand.map((v, i) => v + dir[i] * K.gripC), hit: q.hit, high: q.high });
    reach[s] = [hand[0], hand[2], hand[1]]; reach.hold[s] = { along: [dir[0], dir[2], dir[1]], r: 0.3, slant: SLANT };
  }
  const foot = strokeAt(S.foot, at, bpm), mean = (sticks[0].tip[1] + sticks[1].tip[1]) / 2, rock = {};
  for (const who of ["hat", "crash", "ride"]) { const t = sinceIn(S.rung[who], at, bpm); rock[who] = (who === "hat" ? 0.05 : 0.2) * exp(-t / (who === "hat" ? 0.08 : 0.6)) * cos(t * 15); }
  return { G: STILL, sticks, rock, beater: foot.high, kicked: foot.hit, pedals: [0.34 * foot.high, 0.16 * (0.5 - 0.5 * cos(Math.PI * at)) * who.sway], head: -0.1 - 0.1 * max(...hits) + 0.05 * sin(Math.PI * (at + who.off)) * who.sway, lean: 0.1, twist: clamp(mean * 0.022, -0.3, 0.3), look: clamp(mean * 0.03, -0.3, 0.3), reach };
}
/** Quien toca sentado no se mece sobre los pies. */
export const STILL = { side: 0, dip: 0, yaw: 0 };

/**
 * EL GÜIRO: la izquierda abraza la calabaza, parada y echada hacia ese lado, y la derecha le pasa el peine por el frente, de arriba abajo y de vuelta.
 * `way`: el eje de la calabaza, de abajo hacia arriba; `to`, hacia dónde mira el peine, de la mano a las rayas.
 */
export const GUIRO = { way: unit([0.3, -0.42, 0.86]), to: unit([-0.4, -0.88, -0.29]), rC: 1.55, combC: 3.1 };
export function guiroPose(part, at, bpm, body = MEDIUM, who = ALL_IN) {
  const G = groove(at, { k: 1.25, yaw: 0.2 }, who), i = last(part, at), s = 60 / bpm, q = part[i], r = part[i + 1], since = q ? (at - q[0]) * s : 9, left = r ? (r[0] - at) * s : 9;
  // una raspada larga baja y una corta sube; entre una y otra la mano regresa por el aire
  const go = clamp(since / max(0.09, min(0.3, since + left) * 0.72)), long = (q?.[2] ?? 73) === 74, k = long ? mix(1, -1, ease(go)) : mix(-0.2, 1, ease(go)) * (since > 1 ? 0.3 : 1), off1 = go >= 1 ? 0.7 * clamp(since / 0.3) * (left > 0.08 ? 1 : 0) : 0;
  const { way, to, rC, combC } = GUIRO, place = carried([body.front + 2.6, -2.9, 18.6 + body.shoulder[2] - MEDIUM.shoulder[2]], G), comb = place.map((v, m) => v + way[m] * (0.4 + 2.5 * k) - to[m] * (rC + off1)), hand = comb.map((v, m) => v - to[m] * combC);
  const H = {
    R: { at: hand, along: to, r: 0.34, elbow: [-0.3, 0.8, -1] },
    L: { at: place.map((v, m) => v - way[m] * 1.3), along: way, palm: [0.25, 1, 0.3], r: rC, fold: [44, 50], thumb: 40, elbow: [-0.3, -0.7, -1] },
  };
  return { G, head: 0.06 * sin(Math.PI * at) * who.sway, at: place, comb, reach: grips(H, (p) => p, (v) => v) };
}

/** El tamaño de un arco que va de un punto al otro pasando por encima, para las correas: los puntos de la curva. */
export const strap = (a, b, over, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const k = i / n; return [0, 1, 2].map((j) => (1 - k) ** 2 * a[j] + 2 * k * (1 - k) * over[j] + k * k * b[j]); });
export const spread = (i, n) => (n > 1 ? i / (n - 1) * 2 - 1 : 0);
export const turnsIn = (x) => x - floor(x);
export const far = (a, b) => sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
