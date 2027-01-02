// LA ORQUESTA DE LA TARIMA: quién es cada músico, dónde se para y qué está tocando en este instante. Las notas son las mismas con que se grabó la
// canción (`game/bandParts.js`), la cuenta es la del parlante (`game/stageMusic.js`), las poses salen de `domain/band.js` y los instrumentos de
// `bandInstruments.js`. Puestos, orden de llegada según la calidad, ropa y tintas: `feriaAssets.json → dj.view3d.band`.
//
// EL MARCO DE UN MÚSICO va en celdas de SU cuerpo (adelante, a su derecha, arriba, desde sus pies): lo que él agarra le queda igual a cualquier
// estatura y con cualquier cámara, que a pie la gente mide menos que desde arriba. Lo que se para en el piso (la marimba, las congas) mide celdas
// de una persona media, y quien lo toca lo recibe pasado a las suyas.
import { aim, inside, put } from "../../game/feriaMotion.js";
import { dressForVilla } from "../../avatar/holiday.js";
import { BONES, crownRows, modelFor, statureOf } from "../../avatar/index.js";
import { inMood, lookFor } from "../../avatar/people.js";
import { drumHead, drumReach, drumSticks } from "../../domain/drum.js";
import { CONGAS, GUIRO, GUITAR, HORNS, IDLE_BEATS, KEYS, KIT, MARIMBA, MEDIUM, accordionPose, bodyOf, congasPose, facing, guiroPose, guitarPose, handsOf, hornPose, idlePart, keyFor, kitHands, kitPose, malletsOf, marimbaPose, partOf, sew, snarePose, sousaPose, strap, turnBy } from "../../domain/band.js";
import * as I from "./bandInstruments.js";
import { piece } from "./rigPiece.js";

const { cos, sin, hypot, abs, max } = Math, N = [0, 1, 0], Z = [0, 0, 1];
const isMesh = (R) => R.C[2] > 1e5;
/** Las medidas de algo que se para en el piso, pasadas a celdas de quien lo toca; los ángulos y las proporciones, igual. */
const scaled = (o, k) => (typeof o === "number" ? o * k : Array.isArray(o) ? o.map((v) => scaled(v, k)) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([q, v]) => [q, /(Deg|K)$/.test(q) ? v : scaled(v, k)])) : o);

/** Los primeros `n` músicos, que son los que más se notan. */
export const playersOf = (band, n = 99) => band.players.slice(0, n);
const looks = new Map();
/** La persona de ese puesto: su guardarropa es el uniforme, y cada quien conserva su cuerpo y su cara. Quien sopla no se ríe. */
export function lookOfPlayer(band, P) {
  let q = looks.get(P.id); if (q) return q;
  q = lookFor(band.wardrobe, P.seed ?? P.id); q = inMood({ ...q, height: P.height ?? q.height, weight: P.weight ?? q.weight }, WIND.has(P.plays) ? null : P.mood ?? "happy");
  if (P.plays === "snare") q = dressForVilla(q, { drum: true });
  looks.set(P.id, q); return q;
}
const WIND = new Set(["trumpet", "trombone", "alto", "tenor", "clarinet", "sousaphone"]);

// ---- los papeles de cada quien ------------------------------------------------------------------------------------------------------
const sheets = new WeakMap(), joined = new WeakMap(), IDLE = new Map(), bookOf = (books, of) => books.get(of) || (books.set(of, new Map()), books.get(of));
/** El teclado de la marimba en celdas de quien la toca (`k`: cuántas de las suyas mide una de las medias). */
const keysFor = (k) => ({ ...KEYS, half: KEYS.half * k, keys: KEYS.keys.map((q) => ({ ...q, y: q.y * k, long: q.long * k })) });
/** Lo que toca cada puesto en la que suena, cosido con el final de la que venía y el principio de la que sigue (`domain/band.js → sew`). */
export function sheetOf(P, papers, k = 1) {
  const S = ownSheet(P, papers, k); if (!papers?.before && !papers?.after) return S;
  const book = bookOf(joined, papers), key = `${P.id}:${k.toFixed(3)}`; let J = book.get(key); if (J) return J;
  const { before, after } = papers; J = after ? sew(S, ownSheet(P, after.papers, k), after) : S;
  if (before) J = sew(ownSheet(P, before.papers, k), J, { at: -before.at / before.k, k: 1 / before.k }, true);
  book.set(key, J); return J;
}
/** ¿Ya está abierta la hoja de ese puesto en la canción que sigue? Si no, la abre: una por cuadro, para que al cambiar de canción no se abran quince juntas. */
function warm(P, papers, k) { const book = sheets.get(papers.parts); if (book?.has(`${P.id}:${k.toFixed(3)}`)) return false; ownSheet(P, papers, k); return true; }
/** Lo de ese puesto en UNA canción: la primera de sus lecturas que trae notas (ninguna: descansa). Sin papeles, un compás de relleno. */
function ownSheet(P, papers, k) {
  const book = papers ? bookOf(sheets, papers.parts) : IDLE, key = `${P.id}:${k.toFixed(3)}`;
  let S = book.get(key); if (S) return S;
  const bpm = papers?.bpm || 125, filler = idlePart(WIND.has(P.plays) || P.plays === "accordion" ? "blow" : "strike");
  const read = (reads) => { if (!papers) return filler; for (const r of reads) { const part = partOf(papers, r); if (part.length) return part; } return []; };
  S = { part: P.reads ? read(P.reads) : [] };
  if (P.plays === "marimba") {
    const K = keysFor(k), y = P.zone * MARIMBA.zoneC * k, [near, far] = MARIMBA.reachC; if (!papers) S.part = S.part.map(([t, d, n]) => [t, d, [60, 64, 67][n]]);
    S.hands = malletsOf(S.part, (n) => keyFor(K, n, y + P.zone * (far - near) / 2 * k, (near + far) / 2 * k).y - y, { bpm, k });
  }
  if (P.plays === "congas") S.hands = handsOf(S.part, (n) => (n === 64 || n === 1 ? 1 : 0), { bpm, jump: 9 });
  if (P.plays === "snare") S.hands = handsOf(S.part, () => 0, { bpm, jump: 9, quick: 0.07 });
  // la batería lee por piezas; sin papeles, el bombo al golpe, la caja en el dos y el cuatro y el contratiempo en las corcheas
  if (P.plays === "drumkit") S.kit = kitHands(papers ? Object.fromEntries(Object.entries(P.pieces).map(([who, r]) => [who, partOf(papers, r)])) : { kick: filler.filter((e) => e[2] === 0), snare: filler.filter((e) => e[2] === 1), hat: Array.from({ length: IDLE_BEATS * 2 }, (_, i) => [i / 2, 0.2, 42]) }, bpm);
  book.set(key, S);
  return S;
}

// ---- dónde está parado -----------------------------------------------------------------------------------------------------------------
/** El marco de quien está en `at` (metros de la tarima) mirando `face` radianes, con celdas de `c` metros. */
const standing = (at, face, c) => ({ p: at, f: [cos(face) * c, sin(face) * c, 0], s: [-sin(face) * c, cos(face) * c, 0], up: [0, 0, c] });
/** Un marco dentro del suyo: en `p`, apuntando `tilt` radianes hacia arriba, girado con su cuerpo. */
function held(G, p, tilt = 0) { const T = turnBy(G), c = cos(tilt), s = sin(tilt); return { p: T.at(p), f: T.dir([c, 0, s]), s: T.dir(N), up: T.dir([-s, 0, c]) }; }
/** Uno cuya x va por `d`: una baqueta, una maza. */
function along(G, p, d) { const T = turnBy(G), l = hypot(...d) || 1, f = d.map((v) => v / l), h = hypot(f[0], f[1]) || 1, s = [-f[1] / h, f[0] / h, 0], up = [-f[2] * s[1], f[2] * s[0], f[0] * s[1] - f[1] * s[0]]; return { p: T.at(p), f: T.dir(f), s: T.dir(s), up: T.dir(up) }; }
/** Lo que agarra una mano para pegar, de `butt` celdas detrás de ella hacia su punta. Es tan largo como lo que se golpea: celdas de una persona media (`k`, en las suyas). */
function gripped(G, m, butt, k) { const F = along(G, m.hand.map((v, i) => v - m.along[i] * butt * k), m.along), by = (v) => v.map((x) => x * k); return { p: F.p, f: by(F.f), s: by(F.s), up: by(F.up) }; }
/** Las manos, giradas con el cuerpo y en metros, como las pide el avatar. */
function handsIn(reach, G, c) {
  const T = turnBy(G), out = { hold: {} }, m = ([x, z, y]) => { const q = T.at([x, y, z]); return [q[0] * c, q[2] * c, q[1] * c]; }, dir = (v) => { const d = v && T.dir([v[0], v[2], v[1]]); return d && [d[0], d[2], d[1]]; };
  for (const s of ["R", "L"]) { out[s] = m(reach[s]); const h = reach.hold[s]; if (h) out.hold[s] = { ...h, along: dir(h.along), palm: dir(h.palm), elbow: dir(h.elbow), r: h.r * c }; }
  return out;
}
/**
 * QUÉ HACE EL MÚSICO `P` en el golpe `at`, sin dibujarlo: { q (la pose de su instrumento), reach (sus manos), play (su cuerpo) }, para la tarima y para quien
 * mide las manos (`tools/test-band.mjs`). `c`: cuánto mide una de sus celdas; `k`, cuántas de las suyas mide una de una persona media.
 */
export function playing(P, { papers, at, bpm = papers?.bpm || 125, sway = 1, look, carved = modelFor(look), c = 1, k = 1 }) {
  const Q = { S: sheetOf(P, papers, k), at: papers ? at : ((at % IDLE_BEATS) + IDLE_BEATS) % IDLE_BEATS, bpm, body: bodyOf(carved, BONES), look, drum: carved?.drum, c, k, zone: P.zone, who: { off: P.off || 0, sway } }, kind = PLAY[P.plays], q = kind.make(Q);
  kind.hands?.(q, Q);
  return { Q, q, reach: handsIn(q.reach, q.G, c), play: { side: q.G.side, dip: q.G.dip, yaw: q.G.yaw + (q.twist || 0), lean: q.lean || 0, head: q.head, look: q.look || 0, pedals: q.pedals, beat: Q.at, tap: sway } };
}

// ---- cada instrumento, tocándose ---------------------------------------------------------------------------------------------------------
// `make(Q)` saca la pose; `draw(put, q, Q)` pone las piezas: `put(nombre, marco en celdas del músico, pintor, esmalte)`
const SHINE = { gloss: true };
const horn = (kind, more) => ({
  make: (Q) => hornPose(kind, Q.S.part, Q.at, Q.bpm, Q.body, Q.who),
  draw(put, q, Q) { const F = held(q.G, q.at, q.tilt); put(kind, F, I[kind], SHINE); more?.(put, q, Q, F); },
});
// la correa del saxofón y las de lo que va colgado: del cuello o de los hombros a donde se engancha
const hang = (put, q, a, b, over, w, ink) => put.line(strap(a, b, over).map(turnBy(q.G).at), w, ink);
const neck = (Q, q, y, back = 0) => [Q.body.head[0] - 2.2 - back, q.G.side + y, Q.body.shoulder[2] + 2.4 - q.G.dip];
const saxStrap = (kind) => (put, q, Q, F) => { const hook = aimed(F, HORNS[kind].hook); for (const e of [-1, 1]) put.line(strap(turnBy(q.G).at(neck(Q, q, e * 2.6)), hook, [hook[0] * 0.5 + 2.4, hook[1] * 0.5 + e * 2.4, Q.body.shoulder[2] - 1]), 0.42, "strap"); };
const aimed = (F, q) => { const v = aim(F, q); return [F.p[0] + v[0], F.p[1] + v[1], F.p[2] + v[2]]; };

const PLAY = {
  trumpet: horn("trumpet"),
  trombone: horn("trombone", (put, q, Q, F) => put("tromboneSlide", inside(F, { p: [q.slide, 0, 0], f: [1, 0, 0], s: N, up: Z }), I.tromboneSlide, SHINE)),
  alto: horn("alto", saxStrap("alto")), tenor: horn("tenor", saxStrap("tenor")), clarinet: horn("clarinet"),
  sousaphone: {
    make: (Q) => sousaPose(Q.S.part, Q.at, Q.bpm, Q.body, Q.who),
    draw: (put, q) => put("sousaphone", held(q.G, q.at), I.sousaphone, SHINE),
  },
  accordion: {
    make: (Q) => accordionPose(Q.S.part, Q.at, Q.bpm, Q.body, Q.who),
    draw(put, q, Q) {
      const F = held(q.G, q.at), at = (y, k = 1) => inside(F, { p: [0, y, 0], f: [1, 0, 0], s: [0, k, 0], up: Z });
      put("accordionKeys", at(0), I.accordionKeys, SHINE); put("accordionBass", at(-q.wide), I.accordionBass, SHINE); put("bellows", at(-q.wide / 2, q.wide), I.bellows);
      for (const [e, y] of [[1, 0.9], [-1, -q.wide - 0.9]]) hang(put, q, neck(Q, q, e * 4.4, 0.6), [q.at[0] - 1.5, q.at[1] + y, q.at[2] - 3], [q.at[0] - 1.2, q.at[1] + y * 0.6 + e * 2, Q.body.shoulder[2] + 1], 0.8, "strap");
    },
  },
  guitar: {
    make: (Q) => guitarPose(Q.S.part, Q.at, Q.bpm, Q.body, Q.who),
    draw(put, q, Q) {
      const T = turnBy(q.G), v = (d) => T.dir(d).map((x) => x * GUITAR.k), { f, s, up } = q.axes;
      put("guitar", { p: T.at(q.at), f: v(f), s: v(s), up: v(up) }, I.guitar, SHINE);
      hang(put, q, q.on([6.2, -1, -1]), q.on([-8.3, 0, -0.9]), [-5.5, q.at[1] - 1, Q.body.shoulder[2] + 11], 0.7, "strap");
    },
  },
  marimba: {
    make: (Q) => marimbaPose(Q.S.hands, Q.at, Q.bpm, Q.body, Q.who, scaled(MARIMBA, Q.k), Q.zone),
    draw(put, q, Q) { const long = MARIMBA.gripC + MARIMBA.buttC; for (const m of q.mallets) put("baqueta", gripped(q.G, m, MARIMBA.buttC, Q.k), (R, K) => I.mallet(R, K, long, MARIMBA.ballC, K.felt)); },
  },
  congas: {
    make: (Q) => congasPose(Q.S.hands, Q.at, Q.bpm, Q.body, Q.who, scaled(CONGAS, Q.k)),
    floor(put, Q) { CONGAS.at.forEach(([x, y], i) => put(`conga${i}`, { p: [x, y, 0], f: [1, 0, 0], s: N, up: Z }, (R, K) => I.conga(R, K, i ? K.conga2 : K.conga, CONGAS.topC, CONGAS.rC), SHINE)); },
  },
  snare: {
    make: (Q) => snarePose(Q.S.hands, Q.at, Q.bpm, Q.who),
    hands(q, Q) {
      // su tambor lo lleva puesto: dónde quedó el parche lo dice su modelo
      const H = drumHead(Q.drum, Q.c); q.sticks = drumSticks(H, 0, { raise: q.raise });
      const reach = drumReach(q.sticks), m = (v) => v && [v[0] / Q.c, v[1] / Q.c - q.G.dip, v[2] / Q.c + q.G.side]; q.reach = { R: m(reach.R), L: m(reach.L), hold: Object.fromEntries(Object.entries(reach.hold).map(([s, h]) => [s, { ...h, r: h.r / Q.c }])) };
    },
    draw(put, q, Q) {
      const at = (p) => [p[0] / Q.c, p[1] / Q.c + q.G.side, p[2] / Q.c - q.G.dip];
      for (const { tip, butt } of q.sticks) { const a = at(butt), d = at(tip).map((v, i) => v - a[i]); put("palillo-caja", along(q.G, a, d), (R, K) => I.stick(R, K, hypot(...d))); }
    },
  },
  drumkit: {
    make: (Q) => kitPose(Q.S.kit, Q.at, Q.bpm, Q.who, Q.k === 1 ? KIT : scaled(KIT, Q.k)),
    floor(put, Q, q) {
      put("bateria", { p: [0, 0, 0], f: [1, 0, 0], s: N, up: Z }, (R, K) => I.drumKit(R, K, KIT), SHINE);
      for (const [who, P] of Object.entries(KIT.pieces)) put(`bateria-${who}`, facing(P.at, P.tiltDeg, q.rock[who] || 0), P.deep ? (R, K) => I.drum(R, K, P.r, P.deep, K.red) : (R, K) => I.cymbal(R, K, P.r), SHINE);
      const [kx, ky, kz] = KIT.kick.at, back = -0.95 * q.beater, x0 = kx - KIT.kick.halfC - 1.2; put("mazo", { p: [x0, ky + 1.2, kz - 4.2], f: [cos(back), 0, -sin(back)], s: N, up: [sin(back), 0, cos(back)] }, I.beater);
    },
    draw(put, q, Q) { for (const m of q.sticks) put("palillo", gripped(q.G, m, KIT.buttC, Q.k), (R, K) => I.stick(R, K, KIT.gripC + KIT.buttC)); },
  },
  guiro: {
    make: (Q) => guiroPose(Q.S.part, Q.at, Q.bpm, Q.body, Q.who),
    draw(put, q) { put("guiro", along(q.G, q.at, GUIRO.way), I.guiro); put("peine", along(q.G, q.comb, GUIRO.to), (R, K) => I.comb(R, K, GUIRO.combC)); },
  },
};

/** El mismo puesto para el músico y para los láseres, incluida la altura de la grada. */
export function bandSpot(V, P, topM) {
  const B = V.band, c0 = topM / crownRows(), look = lookOfPlayer(B, P), c = c0 * statureOf(look);
  const body = bodyOf(modelFor(look), BONES), turn = Math.PI / 2 + (P.turnDeg || 0) * Math.PI / 180;
  const [u0, v0] = P.plays === "marimba" ? [B.marimbaM[0] - P.zone * MARIMBA.zoneC * c0, B.marimbaM[1] - MARIMBA.frontC * c0] : P.atM;
  const off = FLOOR.has(P.plays) ? max(0, body.front - MEDIUM.front) * c : 0;
  const z = V.deckM + B.risers.reduce((h, r) => (abs(v0 - r.atM[1]) <= r.sizeM[1] / 2 && abs(u0 - r.atM[0]) <= r.sizeM[0] / 2 ? max(h, r.sizeM[2]) : h), 0);
  return { look, body, turn, c, u0, v0, u: u0 - cos(turn) * off, v: v0 - sin(turn) * off, z, height: c * crownRows() };
}

/** LA ORQUESTA. `still`: las gradas, que no cambian; `live`: los músicos. `beat`: lo que suena (`game/bandParts.js → bandBeat`); `n`, cuántos tocan. */
export function bandStage(R, { V, crew, beat, n, topM, part = null }) {
  const B = V.band, H = V.deckM, K = B.inks, still = part !== "live", live = part !== "still", mesh = isMesh(R), c0 = topM / crownRows();
  if (still) for (const { atM: [u, v], sizeM: [w, d, h] } of B.risers) R.at(H + h, () => {
    R.box(u, v, H, H + h, w, d, { top: K.riser, side: K.riserSide });
    if (R.shadow) return;
    R.glowLine([[u - w / 2 + 0.1, v + d / 2 + 0.04, H + h - 0.07], [u + w / 2 - 0.1, v + d / 2 + 0.04, H + h - 0.07]], 0.07, K.edge);
    if (mesh) for (let i = 1; i < 5; i++) R.line([[u - w / 2 + 0.15, v - d / 2 + d * i / 5, H + h + 0.008], [u + w / 2 - 0.15, v - d / 2 + d * i / 5, H + h + 0.008]], 0.035, K.riserSide);
  });
  if (!live) return;
  const crowd = playersOf(B, n), face = Math.PI / 2; let ahead = mesh && !R.shadow && beat.next;
  // `put`: una pieza en el marco `F` (celdas) de quien está en `M`; `.line`, un trazo suelto (una correa). Desde arriba, en el lienzo, sólo su bulto
  const putIn = (M) => {
    const k = hypot(...M.f), fn = (name, F, paint, opts) => { const G = inside(M, F); R.at(G.p[2], () => piece(R, `orquesta:${name}`, G, (q) => paint(q, K), opts)); };
    fn.line = (pts, w, ink) => { if (mesh) R.at(M.p[2] + 1, () => R.line(pts.map((p) => put(M, p)), w * k, K[ink])); };
    return fn;
  };
  if (crowd.some((P) => P.plays === "marimba")) {
    const [u, v] = B.marimbaM, M = standing([u, v - MARIMBA.frontC * c0, H], face, c0);
    if (R.shadow) R.at(H + 1, () => R.box(u, v + 8 * c0, H, H + MARIMBA.topC * c0, KEYS.half * 2 * c0, 14 * c0, K.woodDark));
    else if (mesh) putIn(M)("marimba", { p: [0, 0, 0], f: [1, 0, 0], s: N, up: Z }, (q, K) => I.marimba(q, K, MARIMBA, KEYS));
    else R.at(H + 1, () => I.marimbaFlat(R, K, M, MARIMBA, KEYS));
  }
  for (const P of crowd) {
    const { look, c, body, turn, u0, v0, u, v, z } = bandSpot(V, P, topM), k = c0 / c, kind = PLAY[P.plays];
    if (R.shadow) { R.at(z + 1, () => R.box(u, v, z, z + 38 * c, 13 * c, 8 * c, K.ebony)); continue; }
    const M = standing([u, v, z], turn, c), F0 = standing([u0, v0, z], turn, c0);
    if (!mesh) { flat(R, K, crew, P, { at: beat.at, bpm: beat.bpm, body, look, drum: modelFor(look)?.drum, c, k, zone: P.zone, who: { off: P.off || 0, sway: beat.sway ?? 1 } }, M, F0, look, turn); continue; }
    if (ahead && warm(P, ahead, k)) ahead = null;
    const { Q, q, reach, play } = playing(P, { papers: beat.papers, at: beat.at, bpm: beat.bpm, sway: beat.sway, look, c, k });
    crew.place(R, `orq:${P.id}`, UNIFORM, u, v, z, turn, { look, reach, play, ...(P.plays === "drumkit" ? { seated: true, seatM: z + KIT.seatC * c0, feet: FLAT } : null) });
    kind.floor?.(putIn(F0), Q, q); kind.draw?.(putIn(M), q, Q);
  }
}
const FLOOR = new Set(["marimba", "congas"]), UNIFORM = {}, FLAT = { R: [null, 0], L: [null, 0] };

// ---- EN EL LIENZO, desde arriba: cada músico mide quince píxeles, así que lleva dos poses horneadas y la silueta de su instrumento ------------------
const CANON = new Map();
function flat(R, K, crew, P, Q, M, F0, look, turn) {
  // la pose del golpe y la de medio camino, siempre las mismas: con una nueva por cuadro se hornearía un sprite por cuadro
  const down = ((Q.at % 1) + 1) % 1 < 0.5, key = `${P.id}:${down}:${Q.body.front}`, kind = PLAY[P.plays]; let q = CANON.get(key);
  if (!q) { const E = { ...Q, bpm: 125, who: { off: 0, sway: 1 }, S: sheetOf(P, null, Q.k), at: WIND.has(P.plays) ? 0.3 : down ? 0.02 : 0.72 }; q = kind.make(E); kind.hands?.(q, E); CANON.set(key, q); }
  const sway = sin(Math.PI * (Q.at + Q.who.off)) * 1.5 * Q.c * Q.who.sway, e = [-sin(turn) * sway, cos(turn) * sway], S = { ...M, p: [M.p[0] + e[0], M.p[1] + e[1], M.p[2]] }, above = P.plays === "sousaphone";
  // lo que va al pecho queda delante de él (arriba en pantalla) y se pinta antes; la campana del susafón, encima de todos
  R.at(M.p[2] + 1, () => {
    if (!above) I.flat[P.plays]?.(R, K, S, q, F0, KIT);
    crew.place(R, `orq:${P.id}`, UNIFORM, S.p[0], S.p[1], S.p[2], turn, { look, seated: P.plays === "drumkit", reach: handsIn(q.reach, q.G, Q.c) });
    if (above) I.flat[P.plays](R, K, S, q);
  });
}
