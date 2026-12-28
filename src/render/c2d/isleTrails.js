// LOS SENDEROS Y LA MONTAÑA HUECA de la isla: trochas de tierra con gradas de tronco, tarimas sobre las raíces del manglar, el
// puente de hamaca, los túneles con sus horcones, el salón de adentro del cerro con lo que esconde, los rótulos de madera y la
// neblina. Todo de madera, bejuco y piedra. Las medidas y las tintas, `feriaAssets.json → iriria.view3d.isle`; por dónde va cada
// sendero y qué es cada tramo, `domain/isle.js`.
import { liftExit, garden, isleOf, moons, rnd, signsOf, speakers } from "../../domain/isle.js";
import { SPECIES, creature, isMesh, lump, mix, pick, rock } from "./isleFlora.js";
import { evenLight, face, facePart, middle, glints, gold, litRig, rockLight, shellOf, shrooms } from "./isleCave.js";
import { piece } from "./rigPiece.js";
import { turned } from "../../game/feriaMotion.js";
import { GATE } from "../../game/feriaGates.js";
import { WELL, WELL_END, inWell } from "../../domain/isleHouse.js";
import { curtains, runVines } from "../../domain/isleVines.js";
import { LIVE } from "./world3dLive.js";
import { behindMouths, blocksMouth, inPorch, beforeMouths, mouths, pocketOf } from "../../domain/isleMouths.js";
import { hypot } from "../../domain/hypot.js";

const TAU = Math.PI * 2, { cos, sin, min, max, round, floor, atan2 } = Math, WELL_FROM = 11;
const side3 = (r) => [r.up[1] * r.f[2] - r.up[2] * r.f[1], r.up[2] * r.f[0] - r.up[0] * r.f[2], r.up[0] * r.f[1] - r.up[1] * r.f[0]];

/** ¿El punto cae adentro de un túnel? `which`: "rail" (el del tren), "walk" (los de a pie) o los dos. */
export function cutter(V, which = null) {
  const I = V.isle, G = isleOf(V), N = I.tunnel, W = I.walk.tunnel;
  const rail = (p) => G.near(p[0], p[1], N.heightM).some((q) => {
    if (!G.inside[q.i]) return false;
    const r = G.T.rows[q.i], d = p.map((x, k) => x - r.p[k]), on = (a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2], z = on(r.up);
    // donde entra el túnel de luz, el hueco es apenas más grande que el tubo; la orilla la tapa su marco de peña (`iriria.js → collar`)
    if (which === "land" && G.lit[q.i]) { const O = I.holo, tall = (O.upM + O.lowM) / 2, up = (O.upM - O.lowM) / 2; return Math.abs(on(r.f)) < 0.6 && hypot(on(side3(r)) / (O.halfM + 0.35), (z - up) / (tall + 0.35)) < 1; }
    // a la pared de un salón se le abre lo mismo que mide el forro, que por debajo de la vía se va cerrando
    if (which === "room") return Math.abs(on(r.f)) < 0.6 && z > -1.18 && hypot(on(side3(r)) / N.halfM, z / (z > 0 ? N.heightM : 3.2)) < 0.955;
    return Math.abs(on(r.f)) < 0.6 && z > -1.2 && hypot(on(side3(r)) / N.halfM, max(0, z) / N.heightM) < 0.99;
  });
  // el túnel termina un poco antes de la pared del salón: la boca se abre también en las primeras tablas del balcón
  const mouthRow = (q) => q.kind === "ledge" && [1, 2, 3, 4, 5, 6].some((k) => q.trail.rows[q.i - k]?.kind === "tunnel" || q.trail.rows[q.i + k]?.kind === "tunnel");
  const land = which === "land", door = (q) => [1, 2, 3, 4].some((k) => q.trail.rows[q.i - k]?.kind === "tunnel" || q.trail.rows[q.i + k]?.kind === "tunnel");
  // (al terreno de la boca de la gruta se le abre un poco más: ahí la cara la pone su marco, y lo que sobraba le salía en puntas)
  const grot = land && G.trails.find((t) => t.well), g0 = grot && grot.rows.findIndex((q) => q.kind === "tunnel");
  const walk = (p, only = false) => G.along(p[0], p[1], W.halfM + (grot ? 1.6 : 0.4)).some(({ q }) => {
    if (only && q.trail !== grot) return false;
    if (grot && q.trail === grot && q.i > g0 - 8 && q.i < g0 + 3) { const u = p[0] - q.p[0], v = p[1] - q.p[1], z = p[2] - q.p[2]; if (Math.abs(u * q.f[0] + v * q.f[1]) < 0.7 && z > (q.i > g0 - 2 ? 0.25 : 1.9) && hypot((u * q.s[0] + v * q.s[1]) / (W.halfM + 1.2), z / (W.heightM + 1.2)) < 1) return true; }
    if (land && q.trail !== grot && q.kind !== "tunnel") return false;
    if (q.kind !== "tunnel" && !mouthRow(q) && !(land && door(q) && q.trail === grot && q.i > g0 - 2)) return false;
    const u = p[0] - q.p[0], v = p[1] - q.p[1], z = p[2] - q.p[2];
    return Math.abs(u * q.f[0] + v * q.f[1]) < 0.7 && z > (land ? q.kind === "bridge" ? -0.4 : grot && q.trail === grot ? -0.16 : 0.02 : -0.1) && hypot((u * q.s[0] + v * q.s[1]) / W.halfM, z / W.heightM) < (which === "room" ? (inkAt(V, p) === I.inks.grottoRock ? 1 : 0.98) : land || which === "tube" ? 1.03 : 0.99);
  });
  const O = I.cable, sky = (p) => { const c = p[2] > 7 && G.cableNear(p[0], p[1], O.halfM + 0.6); if (!c || c.q.kind === "air") return false; const u = p[0] - c.q.p[0], v = p[1] - c.q.p[1], z = p[2] - c.q.p[2] + 1; return Math.abs(u * c.q.f[0] + v * c.q.f[1]) < 0.9 && z > 0 && hypot((u * c.q.s[0] + v * c.q.s[1]) / c.q.half, z / (c.q.high + 1)) < (land || which === "tube" ? 1.02 : 0.99); };
  // el pozo de la escalera que sube a la casa, por la bóveda y por el terreno
  const well = (p) => p[2] > WELL_FROM && (
    p[2] < WELL.topM + 0.5 && inWell(WELL, p[0], p[1]) ||
    I.lifts.some((L) => hypot(p[0] - L.at[0], p[1] - L.at[1]) < L.rM)
  );
  // y la ventana de la gruta, detrás de la cascada
  const pane = (p) => paneAt(I.grotto, p);
  const gates = land ? mouths(V).filter((M) => M.built) : [];
  if (which === "tube") return (p) => sky(p) || rail(p) || walk(p);
  // (delante de la cara de un portal no se abre nada más que lo suyo)
  const ahead = (p) => gates.some((M) => { const [x, y, d] = M.local(p); return d < M.face && d > -7 && Math.abs(x) < M.halfM + 4 && y > -4 && y < M.highM + 4; });
  if (land) return (p) => well(p) || pane(p) || walk(p, true) || (!ahead(p) && (sky(p) || rail(p) || walk(p)));
  return (p) => (which !== "rail" && (well(p) || pane(p))) || (which !== "walk" && sky(p)) || (which !== "walk" && rail(p)) || (which !== "rail" && walk(p));
}
/** ¿Está `p` en el hueco de la ventana de la gruta, por donde se ve caer la cascada? */
const paneAt = (H, p) => p[1] > H.window.v[0] - 1.5 && p[1] < H.window.v[1] + 1 && p[2] > H.floorM - 0.05 && hypot((p[0] - H.window.u) / H.window.halfM, max(0, p[2] - H.floorM) / H.window.heightM) < 1;
const boxes = new WeakMap();
/** Las cajas donde puede haber una boca: sólo ahí se parte el bloque. */
export function holes(V) {
  if (boxes.has(V)) return boxes.get(V);
  const I = V.isle, G = isleOf(V), out = [], add = (p, r, h) => out.push([p[0] - r, p[1] - r, p[2] - 2, p[0] + r, p[1] + r, p[2] + h + 1]);
  // sólo cerca de las bocas: adentro del cerro no hay bloques que partir
  for (const [a, b] of G.caves) for (const e of [a, b]) for (let k = -8; k <= 8; k += 4) add(G.T.rows[(e + k + G.T.N) % G.T.N].p, 3.6, I.tunnel.heightM);
  for (const t of G.trails) t.rows.forEach((q, i) => { if (q.kind === "tunnel" && (t.rows[i - 1]?.kind !== "tunnel" || t.rows[i + 1]?.kind !== "tunnel")) for (let k = -6; k <= 6; k += 3) { const w = t.rows[i + k]; if (w) add(w.p, 3, I.walk.tunnel.heightM); } });
  { const t = G.cable.rows; t.forEach((q, i) => { if (q.kind === "tunnel" && (t[i - 1]?.kind !== "tunnel" || t[i + 1]?.kind !== "tunnel")) for (let k = -12; k <= 12; k += 3) { const w = t[i + k]; if (w) add([w.p[0], w.p[1], w.p[2] - 1], w.half + 1, w.high + 1); } }); }
  for (const L of I.lifts) add([...L.at, L.topM], L.rM + 0.2, 1);
  for (let k = -3; k <= 3; k += 3) add([WELL.at[0] + k, WELL.at[1], WELL.topM - 2], 3.2, 2);
  for (const k of [0, 2.5]) add([I.grotto.window.u, I.grotto.window.v[0] + k, I.grotto.floorM], 3.4, I.grotto.window.heightM);
  boxes.set(V, out);
  return out;
}

const runsOf = (t) => { const out = []; t.rows.forEach((q, i) => { const w = t.rows[i - 1]; if (!w || q.kind !== w.kind || !q.pad !== !w.pad) out.push({ kind: q.kind, pad: q.pad, a: i, b: i }); out.at(-1).b = i; }); return out.filter((r) => !r.pad).map((r) => ({ ...r, rows: t.rows.slice(r.a, min(t.rows.length, r.b + (t.rows[r.b + 1]?.pad ? 1 : 2))) })).filter((r) => r.rows.length > 1 || r.kind === "ground"); };
/** Una tabla atravesada de `w` a cada lado. Por dentro de una curva cerrada se queda corta: le cruzaría por delante a la que sigue. */
function board(R, rows, i, z, half, w, ink) {
  const q = rows[i], a = rows[max(0, i - 2)], b = rows[min(rows.length - 1, i + 2)], turn = (a.f[0] * b.f[1] - a.f[1] * b.f[0]) / (hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]) || 1), e = Math.sign(turn * (q.f[0] * q.s[1] - q.f[1] * q.s[0])), tight = Math.abs(turn) * w > 0.45 ? q.w * 0.94 : w, l = (w + tight) / 2, o = -e * (w - tight) / 2;
  R.obox([q.p[0] + q.s[0] * o, q.p[1] + q.s[1] * o, q.p[2] + z], [q.f[0] * half, q.f[1] * half, 0], [q.s[0] * l, q.s[1] * l, 0], [0, 0, 0.06], ink);
}
/** Medio ancho de las tablas de lo que va en el aire: pasan de la baranda, así que cada poste se para sobre ellas (`walk.fence.overM`). */
const deckHalf = (V, q, rope = false) => { const F = V.isle.walk.fence; return q.w + (rope ? 0 : F.outM + F.postM / 2) + F.overM; };
const at = (q, x, z = 0) => [q.p[0] + q.s[0] * x, q.p[1] + q.s[1] * x, q.p[2] + z];

function groundRun(R, V, t, rows, tunnel, light) {
  // dentro de una planicie el sendero es de tierra pisada; en lo demás, el de siempre
  if (!tunnel) { let a = 0; const soil = rows.map((q) => trodden(V, q)); if (soil.some(Boolean)) { for (let i = 1; i <= rows.length; i++) if (i === rows.length || soil[i] !== soil[a]) { const part = rows.slice(a, min(rows.length, i + 1)); if (soil[a]) for (const run of trod(V, part)) dirtRun(R, V, run); else if (t.look === "deck") bridgeRun(R, V, t, part); else trailRun(R, V, t, part); a = i; } return; } }
  trailRun(R, V, t, rows, tunnel, light);
}
/** ¿Va esta fila por dentro de una planicie (`domain/isleYards.js`)? */
const trodden = (V, q) => q.kind === "ground" && isleOf(V).soil(q.trail)[q.i];
/** Lo que de un tramo de tierra se ve: en medio de un campo, sin baranda a ningún lado, no hay sendero. */
const trod = (V, rows) => { const bare = isleOf(V).bare(rows[0].trail), out = []; let run = null; for (const q of rows) if (bare[q.i]) run = null; else { if (!run) out.push(run = []); run.push(q); } return out.filter((r) => r.length > 1); };
/** EL PASITO de tierra: parches de tierra pisada, más clara por el medio, con la orilla comida por el zacate y piedritas sueltas. */
function dirtRun(R, V, rows) {
  const I = V.isle, D = I.walk.dirt, K = I.inks, X = isMesh(R) ? [-1, -0.62, -0.22, 0.22, 0.62, 1] : [-1, 1], n = rows.length - 1;
  // la orilla ondula con el lugar, no con la fila: dos tramos seguidos calzan
  // donde el sendero se pierde en el campo, se va angostando
  const bare = isleOf(V).bare(rows[0].trail), ends = [bare[rows[0].i - 1], bare[rows[n].i + 1]], thin = (q) => Math.min(1, ends[0] ? 0.3 + (q.i - rows[0].i) * 0.14 : 1, ends[1] ? 0.3 + (rows[n].i - q.i) * 0.14 : 1);
  const at2 = (q, x) => at(q, x * thin(q) * q.w * (Math.abs(x) === 1 ? 1 - D.eatK * rnd(q.i, x, 11) : 1 + (rnd(q.i, x * 9, 12) - 0.5) * 0.16), Math.abs(x) === 1 ? -0.13 : 0.03);
  for (let i = 0; i < n; i++) {
    const a = rows[i], b = rows[i + 1];
    R.at(a.p[2] + 0.1, () => {
      for (let k = 0; k + 1 < X.length; k++) R.poly([at2(a, X[k]), at2(b, X[k]), at2(b, X[k + 1]), at2(a, X[k + 1])], pick(k === 0 || k === X.length - 2 ? K.dirtEdge : k === 2 ? K.dirtWorn : K.dirt, floor(rnd(a.i, k, 13) * 9)));
      if (isMesh(R)) for (const e of [-1, 1]) R.poly([at2(a, e), at2(b, e), at(b, e * thin(b) * (b.w + 0.1), -0.7), at(a, e * thin(a) * (a.w + 0.1), -0.7)], pick(K.dirtEdge, a.i));
    });
    if (isMesh(R) && rnd(a.i, 14) < D.pebbleK) { const x = (rnd(a.i, 15) < 0.5 ? -1 : 1) * a.w * (0.72 + rnd(a.i, 16) * 0.3), p = at(a, x); rock(R, [p[0], p[1], p[2]], 0.07 + rnd(a.i, 17) * 0.09, K.rock, a.i); }
  }
}
/** LA MADERA DEL LUGAR (`isle.timber`): cada ambiente con la suya, tablas, postes y vetas. Adentro de los cerros, la de la caverna. */
const timbers = new WeakMap();
export function timber(V, [u, v, z], inner = false) {
  let M = timbers.get(V); if (!M) timbers.set(V, M = new Map()); const T = V.isle.timber, G = isleOf(V), q = !inner && G.along(u, v, 3).filter((o) => Math.abs(o.z - z) < 1.5).sort((x, y) => x.d - y.d)[0]?.q, name = inner ? "caverna" : q ? grown(V, q.trail)[q.i] : G.biome(u, v, z), key = T[name] ? name : "base";
  if (!M.has(key)) M.set(key, { ...V.isle.inks, ...(T[key] || {}) }); return M.get(key);
}
/** De qué ambiente es cada fila de un sendero: un tramo corto toma la madera de lo que sigue, que no salga un parche de otra. */
const LEAST = 28, woodsOf = new WeakMap();
function grown(V, t) {
  if (woodsOf.has(t)) return woodsOf.get(t); const G = isleOf(V), out = t.rows.map((q) => G.biome(...q.p)), runs = () => { const r = []; out.forEach((n, i) => { if (!i || n !== out[i - 1]) r.push([i, i, n]); r.at(-1)[1] = i; }); return r; };
  for (let r = runs(); r.length > 1;) { const k = r.reduce((m, x, i) => (x[1] - x[0] < r[m][1] - r[m][0] ? i : m), 0), [a, b] = r[k]; if (b - a >= LEAST) break; const n = (r[k - 1] && (!r[k + 1] || r[k - 1][1] - r[k - 1][0] > r[k + 1][1] - r[k + 1][0]) ? r[k - 1] : r[k + 1])[2]; for (let i = a; i <= b; i++) out[i] = n; r = runs(); }
  woodsOf.set(t, out); return out;
}
/** ¿Lleva tablas esta fila? Lo que va en el aire, siempre; sobre la tierra, si no es de piedra ni de tierra pisada. */
const decked = (V, q) => q.kind !== "ground" || (q.trail.look !== "stone" && !trodden(V, q));
/** Hasta dónde baja un poste que se para en las tablas: el canto de abajo del piso. */
const DECK = -0.13;
/** Una tabla, de la fila `p` a la `q`: por encima con su ranura y su veta, y por debajo y de canto cerrada. */
function slab(R, p, q, wp, wq, K) {
  const x = 1 + rnd(p.i, 2) * 0.03, on = (k, e, z) => at(p, e * wp * x, z).map((c, n) => mix(c, at(q, e * wq * x, z)[n], k)), ink = pick(K.plank, floor(rnd(p.i, 3) * 9)), top = -0.01, low = DECK, G = K.grain;
  R.poly([on(0.05, -1, top), on(0.95, -1, top), on(0.95, 1, top), on(0.05, 1, top)], ink); R.poly([on(0, -0.99, top - 0.03), on(1, -0.99, top - 0.03), on(1, 0.99, top - 0.03), on(0, 0.99, top - 0.03)], K.wood[0]);
  R.poly([on(0, -1, low), on(1, -1, low), on(1, 1, low), on(0, 1, low)], K.wood[0]); for (const e of [-1, 1]) R.poly([on(0.05, e, top), on(0.95, e, top), on(0.95, e, low), on(0.05, e, low)], ink);
  if (G) for (let n = 0; n < G.n; n++) if (rnd(p.i, n, 21) < G.k) { const l = mix(...G.long, rnd(p.i, n, 22)), a = rnd(p.i, n, 23) * (2 - l) - 1, w = G.wide, b = 0.08 + rnd(p.i, n, 24) * (0.84 - w); R.poly([on(b, a, 0), on(b + w, a + 0.02, 0), on(b + w, a + l, 0), on(b, a + l - 0.02, 0)], pick(G.inks, floor(rnd(p.i, n, 25) * 9))); }
}
/** LAS PATAS de un tablado: por debajo de las tablas y metidas hacia adentro, así la baranda no pasa del piso. */
function legs(R, V, rows) {
  const I = V.isle, G = isleOf(V), F = I.walk.fence; if (!isMesh(R)) return;
  for (let i = min(2, rows.length - 1); i < rows.length; i += 5) for (const e of [-1, 1]) {
    // El apoyo va entero hasta el terreno. Si invade otro recorrido se salva el vano sin poste.
    const q = rows[i], p = at(q, e * q.w * 0.72), [u, v, z] = p, base = G.height(u, v), foot = base - z;
    if (foot > DECK - 0.12 || foot < -14) continue;
    if (G.near(u, v, 2.1).some((r) => r.z < z && r.z > base - 0.5 && !G.inside[r.i])) continue;
    if (G.along(u, v, 2.1).some((r) => r.z < z - 1 && r.z > base - 0.5)) continue;
    const cable = G.cableNear(u, v, 3.8);
    if (cable && cable.q.p[2] < z + 1 && cable.q.p[2] > base - 5) continue;
    let shut = false;
    for (let h = 0.4; h < -foot; h += 0.5) if (blocksMouth(V, [u, v, z - h], 0.15)) { shut = true; break; }
    if (shut) continue;
    R.at(q.p[2] - 0.3, () => R.line([at(q, e * q.w * 0.72, foot - 0.4), at(q, e * q.w * 0.72, DECK + 0.02)], F.postM * 1.25, timber(V, q.p).wood[0]));
  }
}
function trailRun(R, V, t, rows, tunnel, light) {
  if (isMesh(R) && !tunnel && t.look !== "stone") { for (let i = 0; i + 1 < rows.length; i++) R.at(rows[i].p[2] + 0.1, () => slab(R, rows[i], rows[i + 1], deckHalf(V, rows[i]), deckHalf(V, rows[i + 1]), timber(V, rows[i].p))); legs(R, V, rows); return; }
  const I = V.isle, K = I.inks, rock1 = light && inkAt(V, rows[rows.length >> 1].p), brims = light ? [rows[0], rows.at(-1)].map((q) => doorAt(V, q.p)).filter(Boolean) : [],
    // en la cara de un portal el piso mide lo mismo que su arco: más ancho, se le asomaba por los lados
    wide = (q) => (tunnel ? I.walk.tunnel.halfM + (brims.some((M) => { const d = M.local(q.p)[2]; return d < M.face + 1.6; }) ? -0.02 : q.kind === "ground" ? 0.6 : 0.1) : q.w), every = 2;
  for (let i = 0; i + 1 < rows.length; i += every) {
    const a = rows[i], b = rows[min(rows.length - 1, i + every)], n = floor(rnd(tunnel ? a.i >> 2 : i, tunnel ? 7 : a.m) * 9), w = wide(a), loose = (k) => (tunnel ? 1 : 0.9 + rnd(k, 5) * 0.2), wa = w * loose(i), wb = wide(b) * loose(i + every);
    R.at(a.p[2] + 0.1, () => {
      const P = [at(a, -wa), at(b, -wb), at(b, wb), at(a, wa)]; if (light && t.well) { for (let k = 0; k < 4; k++) { const [x, y] = [k / 2 - 1, (k + 1) / 2 - 1]; face(R, evenLight(light), [at(a, x * wa), at(b, x * wb), at(b, y * wb), at(a, y * wa)], pick(rock1, floor(rnd(i, k, 29) * 97)), at(a, 0, 2)); } }   // en la gruta, por cuadros
      else if (light) face(R, light, P, pick(rock1, n), at(a, 0, 2)); else R.poly(P, pick(tunnel ? K.cave : t.look === "stone" ? K.rock : timber(V, a.p).plank, n));
      if (isMesh(R) && !tunnel) for (const e of [-1, 1]) R.poly([at(a, e * wa), at(b, e * wb), at(b, e * (wb + 0.25), -0.8), at(a, e * (wa + 0.25), -0.8)], pick(K.rock, n));
    });
    if (isMesh(R) && !tunnel && i % 6 === 0) for (const e of [-1, 1]) { const p = at(a, e * (w + 0.15)); rock(R, [p[0], p[1], p[2]], 0.18 + rnd(i, 7) * 0.14, K.rock, i); }
  }
}
function bridgeRun(R, V, t, rows) {
  const I = V.isle, G = isleOf(V), K = timber(V, rows[0].p), rope = t.look === "rope" && rows[0].hung, P = I.walk.hanging;
  if (t.look === "hanging" && rows[0].hung) { hangingRun(R, V, rows); return; }
  // las tablas, una por fila, de cuña en las curvas: afuera no se abren
  if (!isMesh(R)) { for (let i = 0; i < rows.length; i++) { const q = rows[i]; if (t.well && q.kind === "tunnel") continue; const w = deckHalf(V, q, rope); R.at(q.p[2], () => board(R, rows, i, -0.07, 0.21, w * (1 + rnd(i, 2) * 0.05), pick(K.plank, floor(rnd(i, 3) * 9)))); } }
  else for (let i = 0; i + 1 < rows.length; i++) if (!(t.well && rows[i].kind === "tunnel")) R.at(rows[i].p[2], () => slab(R, rows[i], rows[i + 1], deckHalf(V, rows[i], rope), deckHalf(V, rows[i + 1], rope), timber(V, rows[i].p)));
  if (!rope) legs(R, V, rows.filter((q) => !(t.well && q.kind === "tunnel")));
  if (rope) for (const e of [-1, 1]) {
    // el pasamanos: bejuco que cuelga de poste a poste
    const step = rope ? 5 : 5, posts = []; for (let i = 0; i < rows.length; i += step) posts.push(rows[i]); if (posts.at(-1) !== rows.at(-1)) posts.push(rows.at(-1));
    for (let i = 0; i < posts.length; i++) {
      const q = posts[i], high = rope ? 1.15 : 1.05;
      R.at(q.p[2] + 0.6, () => { R.line([at(q, e * q.w, DECK), at(q, e * q.w, high)], rope ? 0.09 : 0.16, K.wood[0]); const n = posts[i + 1]; if (!n) return; for (const h of rope ? [high, 0.6] : [high, 0.5]) { const a = at(q, e * q.w, h), b = at(n, e * n.w, h); R.line(vine(R, a, b, 0.16), rope ? 0.075 : 0.1, rope ? K.rope : K.wood[1]); } });
    }
    // el de hamaca cuelga de cuatro horcones, con sus cables por debajo
    if (rope) { for (const q of [rows[0], rows.at(-1)]) R.at(q.p[2] + 1, () => R.line([at(q, e * (q.w + 0.12), min(DECK, G.height(...at(q, e * (q.w + 0.12))) - q.p[2] - 0.3)), at(q, e * (q.w + 0.12), P.ropeHighM + 0.1)], 0.36, K.wood[0])); R.at(rows[0].p[2] + 2, () => { const a = at(rows[0], e * (rows[0].w + 0.12), P.ropeHighM - 0.1), b = at(rows.at(-1), e * (rows.at(-1).w + 0.12), P.ropeHighM - 0.1), m = rows[rows.length >> 1]; R.line(Array.from({ length: 13 }, (_, i) => { const k = i / 12, q = rows[round(k * (rows.length - 1))], c = 4 * k * (1 - k); return at(q, e * (q.w + 0.12), mix(P.ropeHighM - 0.1, 1.2, c)); }), 0.12, K.rope); }); }
  }
  if (rope) for (const q of [rows[0], rows.at(-1)]) R.at(q.p[2] + 3, () => R.line([at(q, -q.w - 0.5, P.ropeHighM), at(q, q.w + 0.5, P.ropeHighM)], 0.26, K.wood[1]));
}
/** EL MARCO DE UNA BOCA: el anillo de peña que sella el hueco entre el túnel y la pared, con un poquito de fondo. */
export function mouth(R, light, ring, eye, foot, K, seed, k = 1.3, from = 0, free = null) {
  const to = (p, m) => p.map((x, q) => foot[q] + (x - foot[q]) * m);
  // el marco no se asoma a un sendero que le pasa al lado
  const out = (p, i) => { const q = to(p, k + rnd(seed, i + from) * 0.12); return free && !free(q) ? to(p, 1.02) : q; };
  for (let j = 0; j + 1 < ring.length; j++) face(R, light, [ring[j], out(ring[j], j), out(ring[j + 1], j + 1), ring[j + 1]], K.room, eye);
}
/** Un túnel de peña: `half` y `high` su boca, `drop` lo que baja del piso. Liso de punta a punta: nada sale de la pared. */
/** La del salón que quede más cerca, para que un túnel sea de un solo color de la boca hasta adentro. */
export const hallInk = (V, p) => { const X = V.isle.crag.turf; if (p[0] > X[0] && p[1] > X[1] && p[0] < X[2] && p[1] < X[3] && p[2] > X[4]) return V.isle.inks.room; const [w, h] = [V.isle.woods, V.isle.hollow].map((H) => hypot((p[0] - H.at[0]) / H.rM[0], (p[1] - H.at[1]) / H.rM[1])); return w < h ? V.isle.inks.woodsRock : V.isle.inks.room; };
export const inkAt = (V, p) => { const Q = V.isle.grotto; if (hypot((p[0] - Q.at[0]) / Q.rM[0], (p[1] - Q.at[1]) / Q.rM[1]) < 1.4) return V.isle.inks.grottoRock; return hallInk(V, p); };
/** El mismo aparejo, pero lo que se pinte se corta parejo en la cara de los portales. */
export const lined = (R, V) => Object.assign(Object.create(R), {
  skin: (P, inks, n, lit) => { const Q = behindMouths(V, P), near = (p) => P.reduce((b, x, i) => { const d = hypot(x[0] - p[0], x[1] - p[1], x[2] - p[2]); return d < b[0] ? [d, i] : b; }, [Infinity, 0])[1]; if (Q === P) { R.skin(P, inks, n, lit); return; } for (let k = 1; k + 1 < Q.length; k++) { const T = [Q[0], Q[k], Q[k + 1]], at = T.map(near); R.skin(T, at.map((i) => inks[i]), n && at.map((i) => n[i]), lit); } },
  poly: (P, ...o) => { const Q = behindMouths(V, P); if (Q.length > 2) R.poly(Q, ...o); },
});
/** ¿Está este punto adentro de un salón de verdad? */
const inRooms = (V) => { const S = [V.isle.hollow, V.isle.woods, V.isle.grotto].map((H) => shellOf(V, H)); return (p) => S.some((s) => s.inside(p, 1.006)); };
/** Una cara del forro de un túnel, hasta la pared del salón y ni un pelo más: donde la cruza se parte en pedacitos y cada uno se recorta. */
export function lining(R, light, P, ink, eye, gone) {
  const g = ([x, y]) => [0, 1, 2].map((k) => mix(mix(P[0][k], P[1][k], x), mix(P[3][k], P[2][k], x), y)), hit = [...P, g([0.5, 0.5])].map((p) => gone(p)); if (hit.every(Boolean)) return; if (!hit.some(Boolean)) { face(R, light, P, ink, eye); return; }
  const N = 4, cuts = []; for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) { const Q = trim((q) => gone(g(q)), [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].map((q) => q.map((e) => e / N))); if (Q.length > 2) cuts.push(Q); }
  facePart(R, light, P, ink, eye, cuts);
}
/** LOS CUADROS DE UN TÚNEL: `[x, y, z, s, t]` cada punta, con `s` a lo largo y `t` alrededor, contados en cuadros. Se parte por las rayas enteras de los
 *  dos, y cada cuadro lleva un solo tono de punta a punta: del filo de la boca al salón, todos del mismo tamaño y ninguno en tira. */
export const TILE = 1.35, tilesOf = (half, high) => max(4, round(Math.PI * Math.sqrt((half * half + high * high) / 2) / TILE));
const cutAt = (Q, e, k, put) => { const at = Q.map((p) => p[e]), lo = floor(min(...at) + 1e-6), hi = floor(max(...at) - 1e-6); if (hi <= lo) { put(Q); return; } for (let m = lo; m <= hi; m++) { let P = Q; for (const [line, up] of [[m, 1], [m + 1, -1]]) { const out = []; P.forEach((a, i) => { const b = P[(i + 1) % P.length], x = (a[e] - line) * up, y = (b[e] - line) * up; if (x >= 0) out.push(a); if (x * y < 0) out.push(a.map((c, q) => mix(c, b[q], x / (x - y)))); }); P = out; } if (P.length > 2) put(P); } };
export function tiled(R, light, P, inks, seed, eye, gone = null) {
  const mid = [0, 1, 2].map((k) => P.reduce((a, p) => a + p[k], 0) / P.length), at = gone && [...P, mid].map((p) => gone(p)); if (at && at.every(Boolean)) return;
  const [a, b, c, d] = P, x = [0, 1, 2].map((k) => c[k] - a[k]), y = [0, 1, 2].map((k) => d[k] - b[k]); let n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; const l = hypot(...n) || 1, e = n.reduce((t, q, k) => t + q * (eye[k] - mid[k]), 0) < 0 ? -1 / l : 1 / l; n = n.map((q) => q * e);
  const paint = (Q) => cutAt(Q, 3, 0, (Q) => cutAt(Q, 4, 0, (Q) => { const m = [3, 4].map((k) => Q.reduce((t, p) => t + p[k], 0) / Q.length), ink = pick(inks, floor(rnd(floor(m[0]), floor(m[1]), seed) * 97)), C = light.even ? Q.map(((c) => () => c)(light(middle(Q), n, ink))) : Q.map((p) => light(p, n, ink)); for (let i = 1; i + 1 < Q.length; i++) R.skin([Q[0], Q[i], Q[i + 1]].map((p) => p.slice(0, 3)), [C[0], C[i], C[i + 1]], null, true); }));
  if (!at || !at.some(Boolean)) { paint(P); return; }
  // donde la cruza la pared del salón, en pedacitos y cada uno recortado
  const N = 4, g = (x, y) => P[0].map((_, k) => mix(mix(P[0][k], P[1][k], x / N), mix(P[3][k], P[2][k], x / N), y / N)); for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) { const Q = trim(gone, [g(x, y), g(x + 1, y), g(x + 1, y + 1), g(x, y + 1)]); if (Q.length > 2) paint(Q); }
}
/** Los cuadros junto a una boca: `s` desde el filo hacia adentro y `t` por su arco. */
export const lipTile = (M, p) => { const [x, y, d] = M.local(p), n = tilesOf(M.halfM, M.highM); return [...p.slice(0, 3), (d - M.face) / TILE, y <= 0 ? (x > 0 ? 0 : n) : Math.atan2(y / M.highM, x / M.halfM) / Math.PI * n]; };
/** DE LA CARA DEL PORTAL AL FORRO: `edge(k)`, la orilla del forro en su punto k (de 0 a 24 por el arco; -1 y 25, los pies). No queda ni una rendija
 *  aunque el túnel doble ahí mismo. */
export function cuff(R, light, V, M, edge, inks, floored) {
  const N = 24, n = tilesOf(M.halfM, M.highM), eye = M.spot(0, M.highM * 0.4, M.back + 0.3), foot = floored ? M.floor : 0, lip = (k) => (k < 0 ? M.tube(M.halfM, foot) : k > N ? M.tube(-M.halfM, foot) : M.tube(cos(k / N * Math.PI) * M.halfM, sin(k / N * Math.PI) * M.highM)), t = (k) => max(0, min(N, k)) / N * n;
  // el forro arranca en una raya: el último cuadro se estira o se encoge lo que falte
  const from = (p) => (M.local(p)[2] - M.face) / TILE, end = max(Math.ceil(from(lip(12)) + 0.2), round(from(edge(12)))), A = (k) => { const p = lip(k); return [...p, from(p), t(k)]; }, B = (k) => [...edge(k), end, t(k)];
  for (let k = -1; k <= N; k++) tiled(R, light, [A(k), A(k + 1), B(k + 1), B(k)], inks, M.seed, eye);
  if (floored) { const w = 2 * M.halfM / TILE, f = (P, x) => [...P.slice(0, 4), 50 + x]; tiled(R, light, [f(A(-1), 0), f(A(N + 1), round(w)), f(B(N + 1), round(w)), f(B(-1), 0)], inks, M.seed, eye); }
}
/** Por dónde van las rayas a lo largo de un forro: metros recorridos, en cuadros y con un número entero de ellos de punta a punta. */
export const runOf = (P) => { const L = [0]; P.forEach((p, i) => { if (i) L.push(L[i - 1] + hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1], p[2] - P[i - 1][2])); }); const all = L[L.length - 1] || 1, n = max(1, round(all / TILE)); return L.map((x) => x / all * n); };
/** La boca con portal donde sale este túnel, si por este punto sale alguna. */
export const doorAt = (V, p, rail = false, sky = false) => mouths(V).find((M) => { if (!M.built || M.rail !== rail || !!M.sky !== sky) return false; const [x, y, d] = M.local(p); return Math.abs(x) < 1.6 && Math.abs(y - (sky ? 1 : 0.1)) < 1.6 && Math.abs(d) < 3; });
function bore(R0, V, rows, { half, high, drop, sides, sky = false, from = 0 }) {
  const R = lined(R0, V);
  const I = V.isle, K = { ...I.inks, room: sky ? I.inks.room : inkAt(V, rows[rows.length >> 1].p) }, G = isleOf(V), n = sides, cut = cutter(V, "rail"), light = rockLight(V);
  const ring = (q, k = 1) => Array.from({ length: n + 1 }, (_, j) => { const a = Math.PI * j / n; return at(q, cos(a) * half * k, j % n ? sin(a) * (high + drop) * k - drop : -drop - 0.4); });
  const hall = (q) => G.hollow(...at(q, 0, 1), 0.98), exact = !from, rooms = inRooms(V), green = (p) => shellOf(V, I.woods).inside(p, 1.006), seed = rows[0].i || 0;   // `exact`: todos menos la entrada de la gruta, que lleva su marco
  // el piso del teleférico, en tiras: cada una llega hasta donde empieza el salón
  const strips = sky ? 6 : 0, mid4 = (P) => [0, 1, 2].map((q) => (P[0][q] + P[1][q] + P[2][q] + P[3][q]) / 4);
  // las dos puntas que salen al cerro: el forro empieza donde ya va adentro, y de ahí a la cara del portal lo lleva su cuello
  let first = from, last = rows.length - 1;
  if (exact) for (const e of [0, 1]) { const M = doorAt(V, rows[e ? last : first].p, false, sky); if (!M) continue; const go = e ? -1 : 1; let i = e ? last : first; while (i > 0 - go && i < rows.length - go && M.local(rows[i].p)[2] < M.back + 0.5) i += go; if (e) last = i; else first = i;
    const A = ring(rows[i]), on = (j) => { const k = max(0, min(n - 1, floor(j))); return A[k].map((x, q) => mix(x, A[k + 1][q], j - k)); }, flip = (rows[i].s[0] * M.s[0] + rows[i].s[1] * M.s[1]) < 0;
    cuff(R0, light, V, M, (k) => { const j = k < 0 ? 0 : k > 24 ? n : k < 2 ? (k + 1) / 3 * (n / 12) : k > 22 ? n - (25 - k) / 3 * (n / 12) : k / 24 * n; return on(flip ? n - j : j); }, K.room, sky); }
  // donde da a un salón, unos anillos de peña por detrás de la pared: entre el hueco de la pared y el forro se asomaba el zacate del cerro
  if (!sky) for (let i = from; i + 1 < rows.length; i++) if (hall(rows[i]) !== hall(rows[i + 1])) {
    const d = hall(rows[i]) ? 1 : -1, o = d > 0 ? i : i + 1, near = rows[max(0, min(rows.length - 1, o - d * 5))], deep = rows[max(0, min(rows.length - 1, o + d * 3))];
    // y una losa por debajo de las primeras tablas
    if (exact && near !== deep) { const w = half + 0.3, P = [at(near, -w, -0.34), at(deep, -w, -0.34), at(deep, w, -0.34), at(near, w, -0.34)]; if (!P.some((p) => G.height(p[0], p[1]) < p[2])) face(R, light, P, K.room, at(near, 0, 3)); }
    for (const k of [0, 1, 2, 4, 6]) {
      const q = rows[o + d * k]; if (!q) break; const A = ring(q, 1.01), B = ring(q, 1.35); for (let j = 0; j < n; j++) { const P = [[A[j], j], [B[j], j], [B[j + 1], j + 1], [A[j + 1], j + 1]]; if (P.every(([p]) => G.height(p[0], p[1]) > p[2] + 0.5)) tiled(R, light, P.map(([p, t], e) => [...p, e === 1 || e === 2 ? 0.8 : 0.1, t]), K.room, seed, at(q, 0, 1.5).map((x, c) => x - (c < 2 ? q.f[c] * d * 8 : 0)), (p) => rooms(p) || cutter(V)(p)); }
    }
  }
  const run = runOf(rows.slice(first, last + 1).map((q) => q.p)), many = tilesOf(half, high + drop), wide = round(2 * half / TILE);
  for (let i = first; i < last; i += 2) {
    const a = rows[i], b = rows[min(last, i + 2)], s0 = run[i - first], s1 = run[min(last, i + 2) - first], tag = (q, s) => ring(q).map((p, j) => [...p, s, j / n * many]), A = tag(a, s0), B = tag(b, s1);
    for (let j = 0; j < n; j++) {
      const P = [A[j], B[j], B[j + 1], A[j + 1]], m = mid4(P), open = G.hollow(...m, 0.96);
      if ((exact || !open || G.hallAt(...m) === I.woods) && (sky || exact || !cut(m)) && (G.height(m[0], m[1]) > m[2] || inPorch(V, m))) tiled(R, light, P, K.room, seed + 7, at(a, 0, 1.6), exact ? (p) => rooms(p) || (!sky && cut(p)) : green);
    }
    for (let j = 0; j < strips; j++) {
      const x = (e) => half * (e / strips * 2 - 1), f = (q, s, e) => [...at(q, x(e), -drop - 0.4), s, 50 + e / strips * wide], P = [f(a, s0, j), f(a, s0, j + 1), f(b, s1, j + 1), f(b, s1, j)], m = mid4(P);
      tiled(R, light, P, K.room, seed + 7, at(a, 0, 1), rooms);
    }
    if (!exact && hall(a) !== hall(b) && ![a, b].some((q) => green(at(q, 0, 1)))) mouth(R, light, ring(hall(a) ? a : b), at(hall(a) ? rows[max(0, i - 4)] : rows[min(rows.length - 1, i + 6)], 0, 1.4), at(hall(a) ? a : b, 0, 0), K, i);
  }
}
/** DETRÁS DEL MARCO, UN CUELLO DE PEÑA: la pared del salón se abre en cuadros y sesgada al túnel, y por la rendija que quedaba alrededor del
 *  arco se veía el zacate del cerro. Sigue la pared por detrás, de la boca hacia afuera. `d`: hacia dónde queda el salón. */
function collar(R, light, V, q, d, { half, high, n, drop = 0 }, K) {
  const G = isleOf(V), cut = cutter(V), far = drop ? 9 : 3, ks = [1, 1.35, 1.8, 2.3];
  const back = (p) => { let t = far; while (t > -far - 2 && G.hollow(p[0] + q.f[0] * d * t, p[1] + q.f[1] * d * t, p[2], 1.045)) t -= 0.15; return [p[0] + q.f[0] * d * t, p[1] + q.f[1] * d * t, p[2]]; };
  const rows = ks.map((k) => Array.from({ length: n + 1 }, (_, j) => { const a = Math.PI * j / n; return back(at(q, cos(a) * half * k, j % n ? sin(a) * (high + drop) * k - drop : -drop - 0.4)); })), eye = at(q, 0, 1.4).map((x, k) => x + (k < 2 ? q.f[k] * d * 9 : 0));
  for (let i = 0; i + 1 < ks.length; i++) for (let j = 0; j < n; j++) { const P = [rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]]; if (!P.every((p) => G.height(p[0], p[1]) > p[2] + 1)) continue;
    // en pedacitos, para no meterse en el paso de un sendero ni tapar otra boca
    const N = 4, g = (x, y) => [0, 1, 2].map((c) => mix(mix(P[0][c], P[1][c], x / N), mix(P[3][c], P[2][c], x / N), y / N)); for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) if (![[0, 0], [1, 0], [1, 1], [0, 1], [0.5, 0.5]].some(([a, b]) => cut(g(x + a, y + b)))) face(R, light, [g(x, y), g(x + 1, y), g(x + 1, y + 1), g(x, y + 1)], K.room, eye); }
}
/** UN PILOTE de remate: grueso, con su cabeza tallada y su amarra. Ahí empieza y termina toda baranda. */
let stood = null;   // los pilotes ya puestos en esta pasada: donde rematan dos barandas va uno solo
function newel(R, V, p, high, down) {
  if (stood) { if (stood.some((q) => hypot(q[0] - p[0], q[1] - p[1]) < 0.5 && Math.abs(q[2] - p[2]) < 0.8)) return; stood.push(p); }
  const K = timber(V, p), F = V.isle.walk.fence, r = F.newelM / 2;
  R.at(p[2] + 0.7, () => { R.line([[p[0], p[1], p[2] + down], [p[0], p[1], p[2] + high]], r * 2, K.wood[0]); R.obox([p[0], p[1], p[2] + high + 0.06], [r * 1.25, 0, 0], [0, r * 1.25, 0], [0, 0, 0.07], K.wood[1]); R.obox([p[0], p[1], p[2] + high + 0.19], [r * 0.75, 0, 0], [0, r * 0.75, 0], [0, 0, 0.07], K.wood[0]); if (isMesh(R)) for (const z of [F.highM, F.highM - 0.1]) R.obox([p[0], p[1], p[2] + z], [r * 1.12, 0, 0], [0, r * 1.12, 0], [0, 0, 0.03], K.rope); });
}
/** Un triángulo en `m`² parches. */
const patches = ([a, b, c], m, f) => { const at = (i, j) => [0, 1].map((k) => a[k] + (b[k] - a[k]) * i / m + (c[k] - a[k]) * j / m); let n = 0; for (let i = 0; i < m; i++) for (let j = 0; i + j < m; j++) { f([at(i, j), at(i + 1, j), at(i, j + 1)], n++); if (i + j < m - 1) f([at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], n++); } };
/** EL DESCANSO de una unión (`domain/isle.js → joints`): plano, con las orillas en diagonal de brazo a brazo y su baranda. */
function joint(R0, V, J) {
  const I = V.isle, K = timber(V, J.p, J.kind === "ledge"), F = I.walk.fence, G = isleOf(V), hung = J.kind === "ledge"; if (hung && !isMesh(R0)) return; const R = hung ? litRig(R0, rockLight(V, V.isle.gold.wood)) : R0;
  // en medio de un campo, sin nada alrededor, tampoco hay descanso
  if (J.kind === "ground" && !(G.yards(), J.sides.length + J.pins.length) && J.arms.every((a) => G.bare(a.t)[a.q.i])) return;
  const z = J.p[2], P = J.ring.map(([u, v]) => [u, v]), n = P.length, soil = J.arms.every((a) => a.q.kind === "ground") && J.arms.some((a) => trodden(V, a.q)), wood = !soil && !J.arms.every((a) => a.t.look === "stone"), dir = J.arms.find((a) => a.t.look !== "stone") || J.arms[0], f = dir.q.f, w = 0.44, low = wood ? -DECK : 0.8;
  // tablas a escuadra con el brazo de madera: cada gajo se corta en tiras
  const s = ([u, v]) => (u - J.p[0]) * f[0] + (v - J.p[1]) * f[1], clip = (Q, m, e) => { const out = []; Q.forEach((a, i) => { const b = Q[(i + 1) % Q.length], x = (s(a) - m) * e, y = (s(b) - m) * e; if (x >= 0) out.push(a); if (x * y < 0) out.push(a.map((c, k) => c + (b[k] - c) * x / (x - y))); }); return out; };
  R.at(z + 0.1, () => {
    for (let i = 0; i < n; i++) {
      const T = [[J.p[0], J.p[1]], P[i], P[(i + 1) % n]]; if (soil && isMesh(R)) { patches(T, 3, (Q, k) => R.poly(Q.map((p) => [...p, z + 0.03]), pick(k % 3 ? K.dirt : K.dirtWorn, floor(rnd(k, i, J.p[0]) * 9)))); continue; } if (!wood) { R.poly(T.map((p) => [...p, z + 0.02]), pick(dir.t.look === "stone" ? K.rock : K.trail, i)); continue; }
      const S = T.map(s); for (let k = floor(min(...S) / w); k * w < max(...S); k++) { const Q = clip(clip(T, k * w + 0.02, 1), (k + 1) * w - 0.02, -1); if (Q.length > 2) R.poly(Q.map((p) => [...p, z + 0.02]), pick(K.plank, floor(rnd(k, J.p[0]) * 9))); }
      R.poly(T.map((p) => [...p, z - 0.03]), K.wood[0]);
    }
    if (isMesh(R)) for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; R.poly([[...a, z + 0.02], [...b, z + 0.02], [...b, z - low], [...a, z - low]], wood ? K.plank[1] : pick(soil ? K.dirtEdge : K.rock, i)); }
  });
  // el pilote que comparten las barandas de dos brazos
  G.yards(); for (const { p } of J.pins) newel(R, V, p, F.highM + 0.22, wood ? DECK : -0.5);
  for (const [a, b] of J.sides) {
    // en el aire, las tablas siguen por debajo de la baranda
    if (wood) { const o = [(a[0] + b[0]) / 2 - J.p[0], (a[1] + b[1]) / 2 - J.p[1]], l = (F.outM + F.postM / 2 + F.overM) / (hypot(...o) || 1), A = [a[0] + o[0] * l, a[1] + o[1] * l], B = [b[0] + o[0] * l, b[1] + o[1] * l], Z = (p, h) => [p[0], p[1], z + h]; R.at(z + 0.1, () => { R.poly([Z(a, 0.02), Z(b, 0.02), Z(B, 0.02), Z(A, 0.02)], K.plank[0]); R.poly([Z(A, 0.02), Z(B, 0.02), Z(B, -low), Z(A, -low)], K.plank[1]); R.poly([Z(a, -low), Z(b, -low), Z(B, -low), Z(A, -low)], K.wood[0]); }); }
    const d = hypot(b[0] - a[0], b[1] - a[1]), out = [(a[0] + b[0]) / 2 - J.p[0], (a[1] + b[1]) / 2 - J.p[1]], l = hypot(...out) || 1, at = (k, h) => [mix(a[0], b[0], k) + out[0] / l * F.outM, mix(a[1], b[1], k) + out[1] / l * F.outM, z + h], m = max(1, round(d / F.everyM));
    const down = () => (wood ? DECK : -0.5);
    for (let i = 0; i <= m; i++) { const p = at(i / m, 0); if (i % m === 0 && d > 0.9 && !hung) newel(R, V, p, F.highM + 0.22, down(p)); else R.at(z + 0.6, () => R.line([[p[0], p[1], z + down(p)], [p[0], p[1], z + F.highM + 0.06]], F.postM, K.wood[0])); }
    R.at(z + 0.7, () => { for (const h of [F.highM, F.highM * 0.55]) for (let i = 0; i < m; i++) R.line(clear(G, vine(R, at(i / m, h), at((i + 1) / m, h), F.sagM * 0.5)), F.ropeM, h === F.highM ? K.wood[1] : K.rope); });
  }
}
/** Un bejuco que no se pierde en el suelo: donde el zacate sube más que él, le pasa por encima. */
function clear(G, P) {
  const over = (p) => { const g = G.height(p[0], p[1]) + 0.12; return g > p[2] && g < p[2] + 0.5 ? [p[0], p[1], g] : p; }, out = [over(P[0])];
  for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], n = Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / 0.25), fine = Array.from({ length: max(0, n - 1) }, (_, k) => over(a.map((x, q) => mix(x, b[q], (k + 1) / n)))); if (fine.some((p, k) => p[2] > mix(a[2], b[2], (k + 1) / n) + 1e-6)) out.push(...fine); out.push(over(b)); }
  return out;
}
/** UN BEJUCO de poste a poste: cae en curva, como cuelga una cuerda, y sigue la orilla sin quebrarse. `mid`: por dónde pasa a medio camino. */
function vine(R, a, b, sag, mid = null) {
  const n = isMesh(R) ? max(2, min(7, Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / 0.45))) : 2, c = [0, 1].map((e) => (mid ? 2 * mid[e] - (a[e] + b[e]) / 2 : (a[e] + b[e]) / 2));
  return Array.from({ length: n + 1 }, (_, i) => { const k = i / n, q = 1 - k; return [...[0, 1].map((e) => q * q * a[e] + 2 * q * k * c[e] + k * k * b[e]), mix(a[2], b[2], k) - sag * 4 * k * q]; });
}
/** LAS BARANDAS de un sendero (`domain/isle.js → rails`): postes de tronco y dos bejucos; donde se abren o terminan, un pilote. */
function fence(R, V, t) {
  const I = V.isle, F = I.walk.fence, G = isleOf(V), mesh = isMesh(R), on = (q, e, z) => at(q, e * G.railX(q), z);
  for (const { e, a, b, endA, endB, A, B, gateA, gateB } of G.rails(t).list) {
    const K = timber(V, t.rows[a].p);
    for (const [on, p] of [[gateA, A], [gateB, B]]) if (on) newel(R, V, p, F.highM + 0.22, DECK);
    // el poste se para en las tablas y llega hasta el canto del piso; donde el sendero es de tierra o de piedra, se clava
    const q = t.rows[a], n = t.rows[b], down = (r) => (decked(V, r) ? DECK : -0.5);
    // la que se junta con la de una planicie comparte el pilote de ella: ahí no va otro poste al lado
    if (!A && endA) newel(R, V, on(q, e), F.highM + 0.22, down(q)); else if (!A) R.at(q.p[2] + 0.6, () => R.line([on(q, e, down(q)), on(q, e, F.highM + 0.06)], F.postM, K.wood[(a >> 2) % 2]));
    if (endB && !B) newel(R, V, on(n, e), F.highM + 0.22, down(n));
    // el bejuco va de poste a poste, en una sola curva por la orilla; la esquina pegada a una boca se la salta y llega al poste de la boca
    const to = (P, r) => { const p = P || on(r, e), S = G.stubs().find(([x, , near]) => near && hypot(x[0] - p[0], x[1] - p[1]) < 0.3 && Math.abs(x[2] - p[2]) < 1); return S ? S[1] : p; }, P0 = to(A, q), P1 = to(B, n), L = hypot(P1[0] - P0[0], P1[1] - P0[1]), m = on(t.rows[(a + b) >> 1], e);
    // (si la orilla se abre de golpe —la boca de un túnel, una unión— la curva es más suave que ella)
    const half = [(P0[0] + P1[0]) / 2, (P0[1] + P1[1]) / 2], off = [m[0] - half[0], m[1] - half[1]], x = (off[0] * (P1[1] - P0[1]) - off[1] * (P1[0] - P0[0])) / (L || 1), k = max(-0.12 * L, min(0.12 * L, x)) / (L || 1), mid = [half[0] + (P1[1] - P0[1]) * k, half[1] - (P1[0] - P0[0]) * k];
    if (L > 0.15) R.at((q.p[2] + n.p[2]) / 2 + 0.7, () => { for (const h of mesh ? [F.highM, F.highM * 0.55] : [F.highM]) R.line(clear(G, vine(R, [P0[0], P0[1], P0[2] + h], [P1[0], P1[1], P1[2] + h], F.sagM * min(1, L / F.everyM), mid)), F.ropeM, h === F.highM ? K.wood[1] : K.rope); });
  }
}
/** LA BARANDA de las planicies (`domain/isleYards.js`): la misma de los senderos, siguiendo el suelo. */
function yardFence(R, V, run) {
  const K = timber(V, run[0]), F = V.isle.walk.fence, mesh = isMesh(R), n = run.length - 1, round = run[0] === run[n];
  run.forEach((p, i) => { if (!round && (i === 0 || i === n)) { if (!run.tied?.has(i ? 1 : 0)) newel(R, V, p, F.highM + 0.22, -0.5); } else if (i) R.at(p[2] + 0.6, () => R.line([[p[0], p[1], p[2] - 0.5], [p[0], p[1], p[2] + F.highM + 0.06]], F.postM, K.wood[i % 2])); });
  for (let i = 0; i < n; i++) { const a = run[i], b = run[i + 1]; R.at((a[2] + b[2]) / 2 + 0.7, () => { for (const h of mesh ? [F.highM, F.highM * 0.55] : [F.highM]) R.line(vine(R, [a[0], a[1], a[2] + h], [b[0], b[1], b[2] + h], F.sagM), F.ropeM, h === F.highM ? K.wood[1] : K.rope); }); }
}
/** EL PUENTE COLGANTE entre los dos cerros, como los del bosque nuboso de Monteverde: dos cables que bajan en V desde lo alto de
 *  las torres hasta la baranda, un tirante cada tanto, la malla de los lados y el piso de paneles de rejilla, con su musgo. */
function hangingRun(R, V, rows, posts = true) {
  const I = V.isle, K = I.inks, B = I.walk.hanging, G = isleOf(V), n = rows.length - 1, mesh = isMesh(R), first = posts ? round(B.inM / 0.5) : 0, tower = posts ? rows[0].trail.towerM ?? B.towerM : B.hallM, last = n - first, C = K.bridge;
  for (let i = 0; i < n; i += 2) {
    const a = rows[i], b = rows[min(n, i + 2)], p = (q, x, z) => at(q, x * (q.w + I.walk.fence.overM), z);
    R.at(a.p[2], () => {
      for (const e of [-1, 1]) R.poly([p(a, e * 0.04, -0.02), p(b, e * 0.04, -0.02), p(b, e * 0.9, -0.02), p(a, e * 0.9, -0.02)], pick(C.grate, floor(rnd(i, e) * 9)));
      if (!mesh) return;
      // la rejilla y el marco de cada panel
      for (const e of [-1, 1]) for (const x of [0.2, 0.37, 0.54, 0.71]) R.line([p(a, e * x, 0), p(b, e * x, 0)], 0.022, C.mesh);
      for (const x of [-0.93, 0, 0.93]) R.line([p(a, x, 0), p(b, x, 0)], x ? 0.1 : 0.05, rnd(i, x) < 0.6 ? C.moss : C.frame);
      R.line([p(a, -0.95, 0), p(a, 0.95, 0)], 0.07, rnd(i, 9) < 0.5 ? C.moss : C.frame); R.poly([p(a, -1, -0.1), p(b, -1, -0.1), p(b, 1, -0.1), p(a, 1, -0.1)], C.frame);
      for (const e of [-1, 1]) if (rnd(i, e, 5) < 0.28) { const q = p(a, e * 0.97, 0); for (let k = 0; k < 4; k++) R.line([q, [q[0] + (rnd(i, k, 1) - 0.5) * 0.35, q[1] + (rnd(i, k, 2) - 0.5) * 0.35, q[2] + 0.12 + rnd(i, k, 3) * 0.2]], 0.045, pick(K.moss, k)); }
    });
  }
  const cable = (i) => { const k = max(0, min(1, (i - first) / (last - first))); return mix(B.lowM, tower, Math.abs(2 * k - 1) ** 1.7); }, out = (z, q) => q.w + 0.05 + z * 0.09;
  for (const e of [-1, 1]) {
    if (posts) for (const i of [first, last]) { const q = rows[i], foot = G.height(...at(q, e * (q.w + 0.6)).slice(0, 2)) - q.p[2] - 0.5, a = rows[i === first ? 0 : n]; R.at(q.p[2] + 2, () => { R.line([at(q, e * (q.w + 0.6), min(-0.6, foot)), at(q, e * out(tower, q), tower + 0.5)], 0.5, K.wood[0]); R.line([at(q, e * out(tower, q), tower), at(a, e * (a.w + 1.2), 0.1)], 0.12, C.cable); }); }
    for (let i = 0; i < n; i += 4) {
      const b = min(n, i + 4), q = rows[i], c = rows[b];
      R.at(q.p[2] + 1, () => {
        if (i >= first && b <= last) R.line([at(q, e * out(cable(i), q), cable(i)), at(c, e * out(cable(b), c), cable(b))], 0.11, C.cable);
        if (i >= first && i <= last) R.line([at(q, e * q.w, -0.1), at(q, e * q.w, 1.15), at(q, e * out(cable(i), q), max(1.16, cable(i)))], 0.042, C.cable);
        R.line([at(q, e * q.w, 1.15), at(c, e * c.w, 1.15)], 0.085, C.rail);
        // la malla: rombos de alambre
        if (mesh) for (let k = 0; k < 4; k++) { const z = (x) => mix(0, 1.1, x), g = (x, h) => { const j = min(b, i + x), r = rows[floor(j)], t = rows[min(n, floor(j) + 1)], f = j - floor(j), A = at(r, e * r.w, h), D = at(t, e * t.w, h); return A.map((v, m) => mix(v, D[m], f)); }; for (const [h0, h1] of [[0, 0.5], [0.5, 1]]) { R.line([g(k, z(h0)), g(k + 1, z(h1))], 0.02, C.mesh); R.line([g(k, z(h1)), g(k + 1, z(h0))], 0.02, C.mesh); } }
      });
    }
  }
  // las barandas salen de un pilote firme en cada punta, donde el puente ya está sobre la peña
  if (posts) for (const i of [0, n]) for (const e of [-1, 1]) newel(R, V, at(rows[i], e * rows[i].w), 1.5, DECK);
  // los travesaños, siempre por encima de la cabeza del más alto (`clearM`)
  if (posts) for (const i of [first, last]) for (const h of [tower + 0.1, tower - 1.6]) if (h > B.clearM) R.at(rows[i].p[2] + 4, () => R.line([at(rows[i], -out(h, rows[i]) - 0.4, h), at(rows[i], out(h, rows[i]) + 0.4, h)], 0.34, K.wood[1]));
}
export const MOUTH_ROWS = 2;
function tunnelRun(R, V, t, rows) {
  const W = V.isle.walk.tunnel, light = isMesh(R) && rockLight(V);
  let from = 0;
  // LA BOCA DE LA GRUTA: sus primeras tablas son de la misma peña de afuera —las pone su marco, `iriria.js → collar`—, y el
  // turquesa empieza parejo donde esa peña termina, en el piso y en todo el arco
  if (light && t.well && rows[0].i === t.rows.findIndex((r) => r.kind === "tunnel")) { rows = rows.slice(MOUTH_ROWS); from = 10; }
  // el piso sale parejo hasta la cara del portal, siguiendo al sendero, y ahí se corta
  if (light && !from) { let a = rows[0].i, b = rows.at(-1).i; const deep = (i) => t.rows[i]?.kind === "ground" && !t.rows[i].pad && pocketOf(V, t.rows[i].p); while (deep(a - 1)) a--; while (deep(b + 1)) b++; if (t.rows[a].kind === "ground") a--; if (t.rows[b].kind === "ground") b++; groundRun(lined(R, V), V, t, t.rows.slice(max(0, a), b + 1), true, light); }
  else groundRun(R, V, t, rows, true, light);
  // el umbral: la losa de la boca sigue un poco hacia afuera, por debajo del sendero, para que no quede ni una rendija
  if (light && t.well) for (const [i, d] of [[rows[0].i, -1], [rows.at(-1).i, 1]]) { let k = 0; const free = (q) => q && q.kind === "ground" && !q.pad && !isleOf(V).along(q.p[0], q.p[1], 3.4).some((o) => o.q.trail !== t && Math.abs(o.z - q.p[2]) < 4); while (k < 5 && free(t.rows[i + d * (k + 1)])) k++; if (!k) continue; const a = t.rows[i], b = t.rows[i + d * k]; const w = W.halfM + 0.7; face(R, light, [at(a, -w, -0.09), at(b, -w, -0.09), at(b, w, -0.09), at(a, w, -0.09)], inkAt(V, a.p), at(a, 0, 2)); }
  // donde el sendero cruza la pared de un salón, que puede ser unas tablas después de que el túnel terminó
  if (light) { const G = isleOf(V), hall = (q) => G.hollow(...at(q, 0, 1), 0.98); for (let i = max(0, rows[0].i - 8); i < min(t.rows.length - 1, rows.at(-1).i + 8); i++) { if (from && i < rows[0].i) continue; if (!from) break; const a = t.rows[i], b = t.rows[i + 1]; if (hall(a) !== hall(b) && ![a, b].some((q) => shellOf(V, V.isle.woods).inside(at(q, 0, 1)))) collar(R, light, V, hall(a) ? b : a, hall(a) ? -1 : 1, { half: W.halfM, high: W.heightM, n: 12 }, { room: inkAt(V, a.p) }); } }
  if (light) { 
    // el forro sigue unas tablas más, hasta donde la pared del salón de verdad lo corta
    const far = (i, d) => { let k = 0; while ((!from || d > 0) && k < 6 && ["ledge", "tunnel"].includes(t.rows[i + d * (k + 1)]?.kind)) k++; return i + d * k; }, a = far(rows[0].i, -1), b = far(rows.at(-1).i, 1);
    bore(R, V, t.rows.slice(from ? rows[0].i : a, b + 1), { half: W.halfM, high: W.heightM, drop: 0, sides: 12, from }); }
}
/** LAS LIANAS de la entrada escondida y de la gruta (`domain/isleVines.js`): van en lo que se mueve, y quien pasa las aparta. */
export function vines(R, V, t) {
  if (!isMesh(R) || R.shadow) return; const S = V.isle.vines, K = V.isle.inks, eye = LIVE.islePoint(), [w, l] = S.leafM; let bodies = null;
  for (const C of curtains(V)) {
    const far = eye ? hypot(eye[0] - C.at[0], eye[1] - C.at[1]) : 0; if (far > S.seeM) continue;
    if (far < S.moveM) runVines(V, C, t, bodies ??= LIVE.walkers());
    R.at(C.at[2] + 2, () => { for (const { P, i } of C.ropes) {
      R.line(P, 0.055, pick(K.moss, i));
      // las hojas, dos por tramo, una para cada lado
      for (let k = 0; k + 1 < P.length; k++) for (const e of [0, 1]) { const a = P[k], b = P[k + 1], g = (i * 7 + k * 3 + e * 5) * 2.4, c = cos(g) * w, s = sin(g) * w, o = [0, 1, 2].map((q) => mix(a[q], b[q], 0.2 + e * 0.5)); R.poly([o, [o[0] + c * 0.5 - s * 0.35, o[1] + s * 0.5 + c * 0.35, o[2] - l * 0.2], [o[0] + c, o[1] + s, o[2] - l], [o[0] + c * 0.5 + s * 0.35, o[1] + s * 0.5 - c * 0.35, o[2] - l * 0.45]], pick(K.moss, i + k + e)); }
    } });
  }
}
/** LA ESCALERA DE CARACOL de la caverna a la casa: un tronco vivo desde el jardín hasta el piso de arriba, las gradas metidas en él, su baranda
 *  de mecate, jícaras de luz que suben con ella y hongos que alumbran; y por la peña, el pozo que atraviesa. */
function wellRun(R0, V, rows) {
  const I = V.isle, K = I.inks, F = I.walk.fence, R = litRig(R0, rockLight(V, I.gold.wood)), [u, v] = WELL.at, H = I.woods, n = 12, on = (a, r, z) => [u + cos(a) * r, v + sin(a) * r, z];
  // el tronco, que se abre en raíces abajo
  const trunk = (z, k) => { const g = max(0, 1 - (z - H.floorM) / 2.6); return Array.from({ length: n + 1 }, (_, i) => on(i / n * TAU, WELL.trunkM * (1 + 0.16 * sin(i * 2.1 + z)) + g * g * (0.9 + 0.5 * (i % 3 === 0)) * k, z)); };
  for (let z = H.floorM - 0.2, i = 0; z < WELL.topM - 0.02; i++) { const top = min(z + 1.1, WELL.topM), A = trunk(z, 1), B = trunk(top, 1); for (let j = 0; j < n; j++) R.poly([A[j], A[j + 1], B[j + 1], B[j]], pick([...K.wood, K.moss[1]], floor(rnd(i, j) * 9))); z = top; }
  // las gradas: dos por fila, en cuña, del tronco a la orilla
  const ang = (p) => atan2(p[1] - v, p[0] - u), round3 = rows.filter((q) => Math.abs(hypot(q.p[0] - u, q.p[1] - v) - WELL.rM) < 0.12), edge = WELL.holeM - 0.04;
  round3.forEach((q, i) => { const m = round3[i + 1]; if (!m) return; const a = ang(q.p); let b = ang(m.p); if (b < a - 1) b += TAU; for (const [k, l] of [[0, 0.5], [0.5, 1]]) {
    const x = mix(a, b, k) - 0.02, y = mix(a, b, l) + 0.02, z = mix(q.p[2], m.p[2], (k + l) / 2), P = (z) => [on(x, WELL.trunkM * 0.7, z), on(x, edge, z), on(y, edge, z), on(y, WELL.trunkM * 0.7, z)], A = P(z), B = P(z - 0.14), ink = pick(K.plank, floor(rnd(i, k, 3) * 9));
    R.poly(A, ink); R.poly(B, K.wood[0]); for (let j = 0; j < 4; j++) R.poly([A[j], A[(j + 1) % 4], B[(j + 1) % 4], B[j]], K.wood[j % 2]);
  } });
  // LA BARANDA, una sola: sube con las gradas hasta la última y ahí, en un mismo pilote, sigue la del hueco, que le da la vuelta y cierra en el
  // tronco. Por debajo del piso de la casa las dos van por el mismo canto, y cada poste del hueco baja hasta la grada: es de las dos
  const top = I.house.floorM + 0.06, rail = WELL.holeM - 0.09, a1 = WELL_END * Math.PI / 180, a0 = a1 - WELL.holeDeg * Math.PI / 180, z = top;
  let turn = null; const steps = round3.map((q) => { let a = ang(q.p); if (turn !== null) while (a < turn - 1) a += TAU; turn = a; return [a, q.p[2]]; }), shift = a1 - steps.at(-1)[0], full = Math.round(shift / TAU) * TAU, climb = [...steps.map(([a, h]) => [a + full, h]).filter(([a, h]) => a < a1 - 0.03 && h < top), [a1, top]];
  const tread = (a) => { const i = climb.findIndex((c) => c[0] >= a); return i <= 0 ? climb[max(0, i)][1] : mix(climb[i - 1][1], climb[i][1], (a - climb[i - 1][0]) / (climb[i][0] - climb[i - 1][0])); }, m0 = 16, gap = (a1 - a0) / (m0 / 2);
  const low = climb[0][0], count = Math.max(1, round((a0 - low) / gap)), stairs = Array.from({ length: count }, (_, i) => low + (a0 - low) * i / count);
  stairs.forEach((a, i) => { const h = tread(a); R.line([on(a, rail, h - 0.16), on(a, rail, h + F.highM)], 0.1, K.wood[i % 2]); });
  for (const h of [F.highM, F.highM * 0.55]) for (let i = 0; i + 1 < climb.length; i += 2) R.line(climb.slice(i, i + 3).map(([a, q]) => on(a, rail, q + h)), F.ropeM, h === F.highM ? K.wood[1] : K.rope);
  for (let i = 0; i <= m0; i += 2) { const a = mix(a1, a0, i / m0), end = i === 0; R.line([on(a, rail, end ? z - 0.3 : tread(a) - 0.16), on(a, rail, z + F.highM + (end ? 0.16 : 0))], end ? 0.2 : 0.11, K.wood[end ? 0 : (i / 2) % 2]); }
  { const p = on(a1, rail, z + F.highM + 0.19), r = 0.14; R.obox(p, [r, 0, 0], [0, r, 0], [0, 0, 0.05], K.wood[1]); }
  const fence = [...Array.from({ length: m0 + 1 }, (_, i) => on(mix(a1, a0, i / m0), rail, z)), on(a0, WELL.trunkM, z)];
  R.line([on(a0, WELL.trunkM, z), on(a0, WELL.trunkM, z + F.highM)], 0.11, K.wood[1]);
  for (const h of [F.highM, F.highM * 0.55]) R.line(fence.map((p) => [p[0], p[1], p[2] + h]), F.ropeM, h === F.highM ? K.wood[1] : K.rope);
  // la cabeza del tronco, tapada al ras del piso
  R.poly(Array.from({ length: n }, (_, i) => on(i / n * TAU, WELL.trunkM * 1.18, z + 0.01)), K.wood[1]);
  // el pozo, de la bóveda al piso de la casa: arranca justo donde la peña se abre, así que por debajo no cuelga ningún tubo
  const light = rockLight(V), m = 48, r = WELL.holeM - 0.01, { inside } = shellOf(V, H), roof = Array.from({ length: m + 1 }, (_, i) => { let z = WELL.topM; while (z > WELL_FROM && !inside(on(i / m * TAU, r, z))) z -= 0.05; return z; });
  for (let i = 0; i < m; i++) for (let j = 0; j < 4; j++) { const a = i / m * TAU, b = (i + 1) / m * TAU, y = (i, k) => mix(roof[i % m] - 0.02, WELL.topM - 0.04, k / 4); face(R0, light, [on(a, r, y(i, j)), on(b, r, y(i + 1, j)), on(b, r, y(i + 1, j + 1)), on(a, r, y(i, j + 1))], K.woodsRock, [u, v, y(i, j)]); }
  // las luces: jícaras colgadas de la baranda, y hongos en el tronco
  for (const p of wellLamps(V)) lamp(R0, V, p);
  for (let z = H.floorM + 1.2, i = 0; z < WELL.topM - 1; z += 0.8, i++) { const a = i * 2.4, r = WELL.trunkM + 0.06, k = 0.1 + rnd(i, 5) * 0.09; for (let q = 0; q < 5; q++) R0.glow(on(a + (q - 2) * 0.12, r + 0.05, z + (q % 2) * 0.05), k * 0.5, K.shroom[q % K.shroom.length]); }
}
/** Dónde cuelgan las jícaras de la escalera. */
export function wellLamps(V) {
  const G = isleOf(V), W = WELL, t = G.trails.find((q) => q.well), out = [], B = V.isle.walk.body;
  let next = t.points.at(-1)[2] + 1;
  for (const q of t.rows) if (q.well && q.p[2] > next && q.p[2] < W.topM - 1.5) {
    const a = atan2(q.p[1] - W.at[1], q.p[0] - W.at[0]), r = W.rM + V.isle.walk.halfM + 0.4;
    const p = [W.at[0] + cos(a) * r, W.at[1] + sin(a) * r, q.p[2] + 0.75];
    // La jícara cuelga por fuera de la espiral. Dejar libre el puente vecino.
    const blocks = G.along(p[0], p[1], B.headM + 0.65).some((o) =>
      o.q.trail !== t && p[2] > o.z - 0.3 && p[2] < o.z + B.hatM + 0.4);
    if (!blocks) out.push(p);
    next += W.lampEveryM;
  }
  return out;
}
/** LOS BALCONES de adentro: tablas sobre ménsulas metidas en la peña, con baranda del lado del vacío. El que cruza va colgado. */
function ledgeRun(R0, V, t, rows) {
  if (!isMesh(R0)) return; const steps = rows.findIndex((q) => q.well); if (steps >= 0) { wellRun(R0, V, rows.slice(steps)); if (steps < 2) return; rows = rows.slice(0, steps + 1); }
  if (t.look === "hanging" && rows.length > 24) { hangingRun(litRig(R0, rockLight(V, V.isle.gold.wood)), V, rows, false); return; }
  const I = V.isle, K = timber(V, rows[0].p, true), F = I.walk.fence, G = isleOf(V), H = G.hallAt(...rows[rows.length >> 1].p) || I.hollow, R = litRig(R0, rockLight(V, V.isle.gold.wood)), cut = cutter(V), far = (q) => hypot((q.p[0] - H.at[0]) / H.rM[0], (q.p[1] - H.at[1]) / H.rM[1]), high = 1.1;
  for (let i = 0; i + 1 < rows.length; i++) slab(R, rows[i], rows[i + 1], deckHalf(V, rows[i]), deckHalf(V, rows[i + 1]), K);
  // LA BARANDA, de los dos lados: también contra la peña, que entre la tabla y la pared queda un hueco. Sólo se quita donde la piedra ya la tapa
  const on = (q, e, z) => at(q, e * (q.w + F.outM), z), shown = (q, e) => { if (liftExit(q, I)) return false; const p = on(q, e, 0.5), u = G.hallAt(...p) || I.hollow; return hypot((p[0] - u.at[0]) / u.rM[0], (p[1] - u.at[1]) / u.rM[1]) < 0.995; };
  const step = 4, last = rows.length - 1, posts = []; for (let i = 0; i < last; i += step) posts.push(i); if (last - posts.at(-1) < 2 && posts.length > 1) posts.pop(); posts.push(last);
  posts.forEach((i, k) => {
    const q = rows[i], n = posts[k + 1], hang = far(q) < 0.68, inner = ((H.at[0] - q.p[0]) * q.s[0] + (H.at[1] - q.p[1]) * q.s[1]) > 0 ? 1 : -1;
    for (const e of [-1, 1]) {
      if (shown(q, e)) R.line([on(q, e, -0.15), on(q, e, high)], 0.13, K.wood[0]);
      if (n) { const run = rows.slice(i, n + 1); if (run.some((r) => shown(r, e))) for (const h of [high, 0.58]) R.line(run.map((r, j) => on(r, e, h - 0.1 * sin(Math.PI * j / (run.length - 1)))), 0.08, h === high && !hang ? K.wood[1] : K.rope); }
    }
    // la ménsula, hasta la pared. La que caería delante de una boca, o a la altura de la cabeza de otro sendero que pasa por debajo, se corre
    const footOf = (r) => { const m = 1.02 / far(r); return [H.at[0] + (r.p[0] - H.at[0]) * m, H.at[1] + (r.p[1] - H.at[1]) * m]; }, holds = (r) => { const f = footOf(r); return [0.2, 1.2, 2.2].every((d) => !cut([...f, r.p[2] - d])) && [0, 0.25, 0.5, 0.75, 1].every((k) => { const z = r.p[2] - 0.2 - 2 * k, o = at(r, inner * r.w * 0.8); return !G.along(o[0] + (f[0] - o[0]) * k, o[1] + (f[1] - o[1]) * k, 1.4).some((o) => o.z < z && z - o.z < I.walk.body.hatM + 0.15); }); };
    const j = [0, 1, -1, 2, -2, 3, -3].map((d) => i + d).find((d) => rows[d] && far(rows[d]) >= 0.68 && holds(rows[d]));
    if (!hang && j !== undefined) { const q = rows[j], foot = footOf(q); R.line([at(q, inner * q.w * 0.8, -0.2), [...foot, q.p[2] - 2.2]], 0.22, K.wood[0]); R.line([at(q, inner * q.w, -0.2), [...foot, q.p[2] - 0.2]], 0.2, K.wood[1]); }
    if (i === last && t.rows.at(-1) === q) for (const h of [high, 0.58]) R.line([on(q, -1, h), on(q, 1, h)], 0.08, K.wood[1]);
  });
}
/** Una lámpara de jícara: calada, con la luz saliéndole por los huecos. */
function lamp(R, V, p) {
  const K = V.isle.inks;
  R.at(p[2], () => { lump(R, p, 0.24, 0.3, [K.jicara[0], K.jicara[1]]); if (!R.shadow) for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; R.glow([p[0] + cos(a) * 0.2, p[1] + sin(a) * 0.2, p[2] + (i % 2 ? 0.08 : -0.06)], 0.065, K.fire); } });
}
/** UN SALÓN de adentro de una montaña: la peña en cuadros y su jardín. En la caverna, el oro y lo que se perdió; en el bosque
 *  nuboso, musgo en las paredes, lianas que cuelgan y hongos que alumbran. */
/** EL ARCO de la boca de la gruta: { q (su fila), d(p): cuánto adentro queda un punto, f(p): negativo adentro del arco }. */
export function arch(V) {
  const t = isleOf(V).trails.find((r) => r.well).rows, W = V.isle.walk.tunnel, q = t[t.findIndex((r) => r.kind === "tunnel")], rel = (p) => [p[0] - q.p[0], p[1] - q.p[1]];
  return { q, rows: t, d: (p) => { const [x, y] = rel(p); return x * q.f[0] + y * q.f[1]; }, f: (p) => { const [x, y] = rel(p); return hypot((x * q.s[0] + y * q.s[1]) / W.halfM, max(0, p[2] - q.p[2] + 0.1) / W.heightM) - 1; } };
}
/** Lo que queda de una cara al quitarle el hueco: la orilla se busca partiendo en dos cada lado que lo cruza. */
export function trim(cut, P) {
  const gone = P.map((p) => cut(p)); if (!gone.some(Boolean)) return P; if (gone.every(Boolean)) return [];
  const out = []; P.forEach((a, i) => { const j = (i + 1) % P.length, b = P[j]; if (!gone[i]) out.push(a); if (gone[i] === gone[j]) return; let lo = 0, hi = 1; for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; if (cut(a.map((x, e) => mix(x, b[e], m))) === gone[i]) lo = m; else hi = m; } out.push(a.map((x, e) => mix(x, b[e], (lo + hi) / 2))); });
  return out;
}
function room(R, V, H) {
  const I = V.isle, green = H === I.woods, wet = H === I.grotto, K = green ? { ...I.inks, room: I.inks.woodsRock, grass: I.inks.moss } : wet ? { ...I.inks, room: I.inks.grottoRock } : I.inks, G = isleOf(V), { n, wn, m, knot: p, inside } = shellOf(V, H), holes = cutter(V, "room"), next = wet && shellOf(V, I.woods), cut = next ? (q) => holes(q) || next.inside(q, 1.04) : holes, eye = [...H.at, H.floorM + 3]; if (!isMesh(R)) return;
  const light = wet ? evenLight(rockLight(V)) : rockLight(V), wall = (P, ink, lit = light) => face(R, lit, P, ink, [eye[0], eye[1], min(H.floorM + H.wallM, max(P[0][2], eye[2]))]);
  // el pie de la pared baja un poco más que el piso: junto a un túnel las losas se hunden, y por ahí se veía el cielo
  for (let i = 0; i < n; i++) { const a = p(0, i), b = p(0, i + 1), d = (q) => [q[0], q[1], q[2] - 1.6]; wall([d(a), d(b), b, a], Array.isArray(K.room) ? K.room[0] : K.room); }
  const slabLight = (o) => (p, n, ink, both) => light(o, n, ink, both);   // en la gruta, cada losa y cada piedra de un solo tono
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const P = [p(j, i), p(j, i + 1), p(j + 1, i + 1), p(j + 1, i)], q = 10, g = (x, y) => [0, 1, 2].map((k) => mix(mix(P[0][k], P[1][k], x), mix(P[3][k], P[2][k], x), y)), ink = pick(K.room, floor(rnd(i, j, 3) * 9)), own = wet ? slabLight(middle(P)) : light, at4 = [0, 0.25, 0.5, 0.75, 1], hit = at4.some((x) => at4.some((y) => cut(g(x, y))));
    if (!hit) { for (const x of [0, 0.5]) for (const y of [0, 0.5]) wall([g(x, y), g(x + 0.5, y), g(x + 0.5, y + 0.5), g(x, y + 0.5)], ink, own); continue; }
    // la boca de la gruta se recorta al ras de su arco, y no por cuadritos
    if (wet) { const c = P.reduce((s, x) => s.map((y, k) => y + x[k] / 4), [0, 0, 0]); if (arch(V).d(c) < 3.8) { const f = arch(V).f, N = 6; for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { const Q = [g(a / N, b / N), g((a + 1) / N, b / N), g((a + 1) / N, (b + 1) / N), g(a / N, (b + 1) / N)], out = []; Q.forEach((s, k) => { const e = Q[(k + 1) % 4], x = f(s), y = f(e); if (x >= 0) out.push(s); if (x * y < 0) out.push(s.map((z, i) => mix(z, e[i], x / (x - y)))); }); const T = out.length > 2 ? trim((z) => next.inside(z, 1.04) || paneAt(H, z), out) : out; if (T.length > 2) wall(T, ink, own); } continue; } }
    // las bocas de los túneles se recortan al ras de su arco: el cuadrito que queda a medias se parte justo por la orilla
    for (let a = 0; a < q; a++) for (let b = 0; b < q; b++) { const Q = trim(cut, [g(a / q, b / q), g((a + 1) / q, b / q), g((a + 1) / q, (b + 1) / q), g(a / q, (b + 1) / q)]); if (Q.length > 2) wall(Q, ink, own); }
  }
  // el piso, de losas: las de la orilla se meten bajo la pared
  const F = 1.5, fx = Math.ceil(H.rM[0] / F) + 5, fy = Math.ceil(H.rM[1] / F) + 5;
  // por donde llega un túnel más abajo, las losas se hunden bajo su piso
  const low = ([u, v], z) => wet && arch(V).d([u, v]) < 4 && arch(V).f([u, v, z]) > 0.04 ? z : G.along(u, v, I.walk.tunnel.halfM + F).reduce((q, o) => (o.q.kind === "tunnel" ? min(q, o.z - 0.12) : wet && o.q.kind === "bridge" && arch(V).f([u, v, z]) < 0.02 && arch(V).d([u, v]) < 1 ? min(q, o.z - 0.5) : q), z);
  for (let i = -fx; i < fx; i++) for (let j = -fy; j < fy; j++) { const u = H.at[0] + i * F, v = H.at[1] + j * F, z = H.floorM - 0.1; if (hypot((i + 0.5) * F / H.rM[0], (j + 0.5) * F / H.rM[1]) < 1.06 || inside([u + F / 2, v + F / 2, z + 0.5], 1.06) || [0, F].some((a) => [0, F].some((b) => inside([u + a, v + b, z + 0.3], 1.05))) && G.height(u + F / 2, v + F / 2) > z) { const g = H.garden && hypot((i + 0.5) * F / H.rM[0], (j + 0.5) * F / H.rM[1]) + rnd(i, j, 8) * 0.12 < H.garden.k + 0.1; // junto a la boca de la gruta van más chiquitas: hasta el primer escalón el piso es el del túnel de entrada
    const n = wet && arch(V).d([u + F / 2, v + F / 2]) < 3 && arch(V).f([u + F / 2, v + F / 2, z]) < 1.2 ? 8 : 1, e = F / n, ink = g ? K.grass : wet ? pick(K.room, floor(rnd(i, j, 5) * 9)) : K.room, lit = wet ? slabLight([u + F / 2, v + F / 2, z]) : light;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const x = u + a * e, y = v + b * e, c = [x + e / 2, y + e / 2, z]; if (n > 1 && arch(V).d(c) < MOUTH_ROWS * 0.5 && arch(V).f(c) < 0.02) continue; wall([[x, y], [x + e, y], [x + e, y + e], [x, y + e]].map((q) => [...q, low(q, z)]), ink, lit); } } }
  const L = litRig(R, light); for (const t of garden(V, H)) SPECIES[I.trees[t.kind].form](L, t.o, t.h, t.r, I.trees[t.kind], t.a);
  if (wet) { grotto(R, V, light); return; }
  if (green) {
    shrooms(R, V);
    // las lianas de la bóveda, sin meterse en el puente
    for (let i = 0; i < H.vines; i++) { const a = rnd(i, 31) * TAU, q = Math.sqrt(rnd(i, 32)) * 0.9, u = H.at[0] + cos(a) * H.rM[0] * q, v = H.at[1] + sin(a) * H.rM[1] * q, z = H.floorM + H.wallM + (H.highM - H.wallM) * Math.sqrt(1 - q * q) + 0.1, l = 1.5 + rnd(i, 33) * (G.along(u, v, 2.6).length ? 1 : 6); if (I.lifts.some((L) => hypot(u - L.at[0], v - L.at[1]) < L.rM + 0.5) || G.cableNear(u, v, 2.6) || G.along(u, v, 1.8).some((o) => z - l < o.z + 4)) continue; L.line([[u, v, z], [u + 0.1, v, z - l / 2], [u, v, z - l]], 0.07, K.moss[i % 4]); for (let k = 0.5; k < l; k += 0.55) L.poly([[u, v, z - k], [u + cos(k * 9) * 0.28, v + sin(k * 9) * 0.28, z - k - 0.12], [u + cos(k * 9 + 0.7) * 0.2, v + sin(k * 9 + 0.7) * 0.2, z - k - 0.3]], K.moss[(i + 1) % 4]); }
    return;
  }
  gold(R, V, cut);
  relic(R, V);
}
/** LA GRUTA DE LA CASCADA: el marco de su ventana, de peña mojada, el piso hasta la orilla y su baranda, para ver caer el agua por detrás. */
function grotto(R, V, light) {
  const I = V.isle, H = I.grotto, O = H.window, K = I.inks, F = I.walk.fence, n = 16, [a, b] = O.v, eye = [O.u, (a + b) / 2, H.floorM + 1.6];
  const rim = (i, v) => { const q = i / n * Math.PI, k = 1 + (rnd(i, 71) - 0.5) * 0.06; return [O.u + cos(q) * O.halfM * k, v, H.floorM + sin(q) * O.heightM * k]; }, m = 4;
  // por fuera sigue al acantilado, que arriba va un poco más atrás
  const from = (i) => a + sin(i / n * Math.PI) * O.heightM * O.leanK;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const y = (i, j) => mix(from(i), b, j / m); face(R, light, [rim(i, y(i, j)), rim(i + 1, y(i + 1, j)), rim(i + 1, y(i + 1, j + 1)), rim(i, y(i, j + 1))], K.grottoRock, eye); }
  for (let i = -2; i < 2; i++) { const w = O.halfM / 2 * 1.04, z = H.floorM - 0.02; face(R, light, [[O.u + i * w, a - 0.1, z], [O.u + (i + 1) * w, a - 0.1, z], [O.u + (i + 1) * w, b + 0.6, z], [O.u + i * w, b + 0.6, z]], K.grottoRock, eye); }
  const L = litRig(R, rockLight(V, I.gold.wood)), at = (k, h) => [O.u + k * O.halfM * 0.94, O.railV, H.floorM + h];
  for (const k of [-1, -0.34, 0.34, 1]) L.line([at(k, -0.1), at(k, F.highM)], 0.14, K.wood[0]); for (const h of [F.highM, F.highM * 0.55]) L.line([-1, -0.34, 0.34, 1].map((k) => at(k, h)), 0.08, h === F.highM ? K.wood[1] : K.rope);
}
/** LO QUE SE PERDIÓ: un churchill gigante de bloques, en su nicho. Desde el tren apenas se ve; hay que venir caminando. */
function relic(R, V) {
  const H = V.isle.hollow, E = H.relic, k = E.k, K = V.isle.inks;
  const deck = litRig(R, rockLight(V, V.isle.gold.wood)); deck.box(...E.at, E.zM - 0.16, E.zM - 0.02, 4.4, 4, K.plank[0]); for (const e of [-1, 1]) deck.line([[E.at[0] + e * 1.8, E.at[1] - 1.6, E.zM - 0.2], [E.at[0] + e * 1.8, E.at[1] + 2.4, E.zM - 2.6]], 0.24, K.wood[0]);
  piece(R, null, turned(E.deg * Math.PI / 180, [...E.at, E.zM]), (R) => { for (const [x, y, z0, z1, w, d, ink, lit] of E.boxes) if (lit) { const X = w * k / 2, Y = d * k / 2, a = z0 * k, b = z1 * k, cx = x * k, cy = y * k, c = [[cx - X, cy - Y], [cx + X, cy - Y], [cx + X, cy + Y], [cx - X, cy + Y]]; for (let i = 0; i < 4; i++) R.glowPoly([[...c[i], a], [...c[(i + 1) % 4], a], [...c[(i + 1) % 4], b], [...c[i], b]], K[ink]); R.glowPoly(c.map((q) => [...q, b]), K[ink]); } else R.box(x * k, y * k, z0 * k, z1 * k, w * k, d * k, K[ink]); });
}
/** UN PARLANTE de la isla: un tronco hueco acostado sobre su horqueta, con el parche de cuero y la espiral tallada en la boca. */
function speaker(R, V, { p: [u, v, z], f }) {
  const K = V.isle.inks, S = K.speaker, s = [-f[1], f[0]], h = 1.15, r = 0.36, ring = (d, q) => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU; return [u + f[0] * d + s[0] * cos(a) * q, v + f[1] * d + s[1] * cos(a) * q, z + h + sin(a) * q]; });
  R.at(z + h, () => {
    for (const e of [-1, 1]) R.line([[u + s[0] * e * 0.3, v + s[1] * e * 0.3, z - 0.4], [u + s[0] * e * 0.16, v + s[1] * e * 0.16, z + h]], 0.13, K.wood[0]);
    const A = ring(-0.5, r * 0.9), B = ring(0.42, r), C = ring(0.34, r * 0.8), D = ring(0.24, r * 0.34);
    for (let i = 0; i < 10; i++) { const j = (i + 1) % 10; R.poly([A[i], A[j], B[j], B[i]], S.bark[i % 3]); R.poly([B[i], B[j], C[j], C[i]], S.rim); R.poly([C[i], C[j], D[j], D[i]], S.cone[i % 2]); }
    R.poly(D, S.dot); R.poly(A, S.rim);
    if (isMesh(R)) for (const d of [-0.34, 0.28]) R.line([...ring(d, r * 0.99), ring(d, r * 0.99)[0]], 0.06, K.rope);
  });
}
/** Un rótulo de madera, a lo largo de su sendero: dos horcones, la tabla y el nombre, en una o dos líneas que siempre caben. */
function signpost(R, V, { lines, p: [u, v, z], f, s }) {
  const K = V.isle.inks, G = isleOf(V), w = max(...lines.map((t) => t.length)) * 0.13 + 0.35, H = 0.75, Z = 1.2, PX = 64, on = (x, y, h) => [u + f[0] * x + s[0] * y, v + f[1] * x + s[1] * y, z + h], a = Math.atan2(f[1], f[0]);
  R.at(z + 1.5, () => {
    for (const e of [-1, 1]) { const p = on(e * (w - 0.15), 0, Z + H + 0.15); R.line([[p[0], p[1], min(z, G.height(p[0], p[1])) - 0.4], p], 0.16, K.wood[0]); }
    R.box(u, v, z + Z, z + Z + H, w * 2, 0.12, K.wood[1], a); R.box(u, v, z + Z + H, z + Z + H + 0.08, w * 2 + 0.2, 0.2, K.thatch[0], a);
    if (!R.shadow) for (const e of [1, -1]) {
      const n = [s[0] * e, s[1] * e, 0], o = on(0, 0.1 * e, Z + H / 2); if (!R.faces(o, n)) continue;
      const hw = w * PX, hh = H / 2 * PX, d = n[0] * -f[1] + n[1] * f[0] > 0 ? 1 : -1;
      R.panel(o, [f[0] * d / PX, f[1] * d / PX, 0], [0, 0, -1 / PX], [-hw, -hh, hw, hh], (ctx) => {
        ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = K.sign;
        const row = hh * 2 / lines.length; lines.forEach((t, i) => { ctx.font = `${row * (lines.length > 1 ? 0.84 : 0.72)}px '${GATE.font}', sans-serif`; ctx.fillText(t, 0, (i + 0.5) * row - hh + 2, hw * 2 - 14); });
      }, `sendero:${lines.join(" ")}`, true);
    }
  });
}

/** LO DE ADENTRO DE LOS CERROS: los salones, sus balcones y los túneles. En 3D se arma aparte, al acercarse (`view3d.stills.inside`). */
export function insides(R, V) {
  const I = V.isle, G = isleOf(V), L = I.moon;
  for (const J of G.joints) if (J.kind === "ledge") joint(R, V, J);
  for (const t of G.trails) for (const r of runsOf(t)) if (INNER[r.kind]) INNER[r.kind](R, V, t, r.rows);
  for (const [u, v, z] of moons(V)) if (G.hollow(u, v, z)) moon(R, I, L, u, v, z);
  for (const s of speakers(V)) if (G.hollow(...s.p)) speaker(R, V, s);
  for (const H of G.halls) room(R, V, H);
  // el túnel del teleférico sigue mientras un lado suyo todavía vaya por la peña: el cable entra sesgado al salón
  if (isMesh(R)) {
    const rocky = (q) => q.kind !== "air" && [-1, -0.7, 0, 0.7, 1].some((x) => !G.hollow(...at(q, x * q.half, 1), 0.98) || !G.hollow(...at(q, x * q.half * 0.7, q.high * (1 - Math.abs(x) * 0.5)), 0.98));
    for (const rows of Object.values(G.cable.lanes)) { let run = []; const done = () => { if (run.length > 1) bore(R, V, run, { half: run[0].half, high: run[0].high, drop: 1, sides: 14, sky: true }); run = []; }; rows.forEach((q, i) => { if (G.height(q.p[0], q.p[1]) > q.p[2] - 1 && [-1, 0, 1].some((k) => rows[i + k]?.kind === "tunnel" || rows[i + k] && rocky(rows[i + k]))) run.push(q); else done(); }); done(); }
  }
}
const INNER = { ledge: ledgeRun, tunnel: tunnelRun };
/** Una luz de luna, en su casquito sobre el poste. */
const moon = (R, I, L, u, v, z) => R.at(z + 0.2, () => { R.box(u, v, z - 0.14, z - 0.06, 0.24, 0.24, I.inks.wood[0]); if (!R.shadow) R.glow([u, v, z + L.rM * 0.5], L.rM, L.glow); });
/** Las filas que quedan por fuera de los portales: el sendero, con el mismo piso que trae, entra una o dos tablas (`isle.walk.gangM`) y ahí empieza
 *  el piso del túnel, que no se asoma al cerro. */
const cutIn = (V, P) => beforeMouths(V, P, V.isle.walk.gangM);
const outer = (R, V) => Object.assign(Object.create(R), {
  poly: (P, ...o) => { const Q = cutIn(V, P); if (Q.length > 2) R.poly(Q, ...o); },
  line: (pts, ...o) => { const m = pts[0].map((x, k) => (x + pts.at(-1)[k]) / 2); if (cutIn(V, [m, m, m]).length > 2) R.line(pts, ...o); },
  obox: (c, a, b, h, ink) => {
    const at = (i, j, k) => c.map((x, e) => x + a[e] * i + b[e] * j + h[e] * k), all = [-1, 1].flatMap((i) => [-1, 1].map((j) => at(i, j, 0))); if (all.every((p) => cutIn(V, [p, p, p]).length > 2)) { R.obox(cutIn(V, [c, c, c])[0], a, b, h, ink); return; }
    for (const g of [-1, 1]) for (const f of [(i, j) => at(g, i, j), (i, j) => at(i, g, j), (i, j) => at(i, j, g)]) { const Q = cutIn(V, [f(-1, -1), f(1, -1), f(1, 1), f(-1, 1)]); if (Q.length > 2) R.poly(Q, ink); }
  },
});
function outside(V, rows) {
  if (rows.some((q) => q.hung)) return rows; const inn = rows.map((q) => !!pocketOf(V, q.p)); let a = 0, b = rows.length; while (a < b && inn[a]) a++; while (b > a && inn[b - 1]) b--;
  const wide = (q, i) => (i < a && a < b ? { ...q, w: rows[a].w } : i >= b && b > a ? { ...q, w: rows[b - 1].w } : q), out = rows.map(wide).slice(max(0, a - 3), min(rows.length, b + 3)), all = rows[0].trail.rows;
  // si el tramo se acaba justo en la cara de un portal, sigue lo que le falta para entrar
  for (const e of out.length ? [-1, 1] : []) for (let k = 0; k < 6; k++) { const q = e < 0 ? out[0] : out.at(-1), next = all[q.i + e], M = next?.kind === "tunnel" && doorAt(V, next.p), n = M && { ...next, w: min(q.w, M.halfM - 0.1) }; if (!M || M.local(q.p)[2] > M.face + V.isle.walk.gangM) break; if (e < 0) out.unshift(n); else out.push(n); }
  return out;
}
export function trailsOf(R, V) {
  const I = V.isle, G = isleOf(V);
  stood = [];
  // (la esquina que queda pegada a la boca no lleva poste propio: el de la boca hace de los dos)
  for (const [a, b, near] of G.stubs()) { const K = timber(V, b), F = I.walk.fence; newel(R, V, b, F.highM + 0.22, DECK); if (near) stood.push([a[0], a[1], a[2]]); else R.at(b[2] + 0.7, () => { for (const h of isMesh(R) ? [F.highM, F.highM * 0.55] : [F.highM]) R.line([[a[0], a[1], a[2] + h], [b[0], b[1], b[2] + h]], F.ropeM, h === F.highM ? K.wood[1] : K.rope); }); }
  for (const t of G.trails) fence(R, V, t);
  for (const run of isleOf(V).yards().runs) yardFence(R, V, run);
  for (const J of G.joints) if (J.kind !== "ledge") joint(R, V, J);
  stood = null;
  for (const t of isleOf(V).trails) for (const r of runsOf(t)) if (!INNER[r.kind]) { const rows = outside(V, r.rows); if (rows.length > 1) (r.kind === "bridge" || t.look === "deck" && !r.rows.some((q) => trodden(V, q)) ? bridgeRun : groundRun)(isMesh(R) ? outer(R, V) : R, V, t, rows); }
  for (const [u, v] of I.trailLamps) { const z = isleOf(V).height(u, v); R.at(z + 1, () => R.line([[u, v, z - 0.5], [u, v, z + 2], [u + 0.35, v, z + 2.15]], 0.13, I.inks.wood[0])); lamp(R, V, [u + 0.38, v, z + 1.75]); }
  for (const [u, v, z] of moons(V)) if (!G.hollow(u, v, z)) moon(R, I, I.moon, u, v, z);
  for (const s of signsOf(V)) signpost(R, V, s);
  for (const s of speakers(V)) if (!G.hollow(...s.p)) speaker(R, V, s);
}
/** LA NEBLINA: jirones que rodean la montaña y se enredan en el bosque. */
export function mist(R, V, t) {
  if (R.shadow) return; if (isMesh(R)) glints(R, V, t);
  for (const [m, M] of V.isle.mist.entries()) R.at(M.zM, () => { for (let i = 0; i < M.n; i++) { const a = rnd(i, m, 1) * TAU + t * M.speed * (0.6 + rnd(i, m, 2) * 0.8), k = 0.86 + rnd(i, m, 3) * 0.28, z = M.zM + (rnd(i, m, 4) - 0.5) * M.thickM + sin(t * 0.13 + i) * 0.6, s = 0.7 + 0.3 * sin(t * 0.21 + i * 1.7); R.puff([M.at[0] + cos(a) * M.rM[0] * k, M.at[1] + sin(a) * M.rM[1] * k, z], mix(...M.sizeM, rnd(i, m, 5)), V.isle.inks.mist, M.alpha * s); } });
}
