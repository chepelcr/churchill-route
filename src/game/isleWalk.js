// CAMINAR LA ISLA de la montaña rusa — por dónde se puede, a qué alto queda el pie y dónde cabe la cámara. Los pisos los sabe
// `domain/isle.js` (el suelo, los senderos con sus puentes y túneles, el salón de adentro del cerro): en un mismo punto puede
// haber varios, y manda el que esté más cerca de los pies de quien pregunta. Medidas, `feriaAssets.json → iriria.view3d.isle`.
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import { WORLD2D as W } from "../world2d/index.js";
import { PX_PER_M as ppm } from "../domain/units.js";
import { deckRise, inIslet } from "../domain/feriaDeck.js";
import { flumePosts, forest, garden, inTree, isleOf, postHits, signsOf, speakers } from "../domain/isle.js";
import { FACING_OFFSET } from "./attractionContact.js";
import { economy } from "./economy.js";
import { state } from "./state.js";
import SIM from "../content/simulation.json" with { type: "json" };
import { t } from "../i18n/index.js";

const V = FERIA.iriria.view3d, I = V.isle, { hypot, min, max, cos, sin, floor } = Math;
// a cuánto de una baranda queda el centro de quien camina: medio cuerpo y el tubo, como en el tablado
const RAIL_M = SIM.onFoot.railGapM;
const place = () => (W.ATTRACTIONS || []).find((A) => A.kind === "iriria");
let frame = null;
function frameOf() {
  const A = place(); if (!A) return null;
  if (frame?.A !== A) { const rot = (A.ang || 0) + FACING_OFFSET[FERIA.iriria.facing || "+x"]; frame = { A, rot, c: cos(rot), s: sin(rot) }; }
  return frame;
}
/** El nivel del tablado, desde el que mide la isla sus altos. */
export const isleLevel = () => { const f = frameOf(); return f ? W.groundZAt(f.A.x, f.A.y) + deckRise(f.A.x, f.A.y) : 0; };
/** (x, y) px del mundo → [u, v] de la isla, y al revés. */
export function toIsle(x, y) { const f = frameOf(); if (!f) return null; const dx = (x - f.A.x) / ppm, dy = (y - f.A.y) / ppm; return [dx * f.c + dy * f.s, dy * f.c - dx * f.s]; }
export function fromIsle(u, v) { const f = frameOf(); return [f.A.x + (u * f.c - v * f.s) * ppm, f.A.y + (u * f.s + v * f.c) * ppm]; }

/** ¿(x, y) es de la isla o de uno de sus puentes, y no del tablado? Devuelve [u, v] o null. */
export function onIsle(x, y) {
  const p = toIsle(x, y); if (!p) return null;
  const G = isleOf(V), [u0, v0, u1, v1] = G.box, m = 24;
  if (p[0] < u0 - m || p[0] > u1 + m || p[1] < v0 - m || p[1] > v1 + m || deckRise(x, y) > 0.05) return null;
  return G.shore(...p) > 0 || G.along(...p, I.walk.halfM).length ? p : null;
}
/** El piso (m, absoluto) en (x, y) para quien tiene los pies a `z`; null fuera de la isla. */
export function isleFloor(x, y, z) {
  const p = onIsle(x, y); if (!p) return null;
  const level = isleLevel(); return level + isleOf(V).floorAt(...p, (z ?? level + I.landM) - level);
}

let warming = false;
/** Ir calculando la isla —su suelo y su monte— en los ratos libres, por pedacitos, mientras uno todavía escoge en el menú. */
export function warmIsle() {
  if (warming) return; warming = true;
  const idle = globalThis.requestIdleCallback || ((f) => setTimeout(() => f({ timeRemaining: () => 8 }), 30));
  function* work() { const G = isleOf(V); yield; const [u0, v0, u1, v1] = G.box; for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u += 8) { for (let k = 0; k < 8; k++) G.height(u + k, v); yield; } forest(V); }
  const it = work(), step = (d) => { while (d.timeRemaining() > 3) if (it.next().done) return; idle(step); };
  idle(step);
}

// por la puerta de salida de la Tuca Loca se sale, no se entra: a pie, su portón está cerrado
const exitBar = () => { const { out, outZ } = FERIA.tuca.view3d.gates, [u, v] = I.flume.at; return [-1, 0, 1].map((e) => [u - out[1] + e * 0.8, v + out[0] - 0.3, 0.45, outZ]); };
// los troncos, las piedras, los animales y lo construido: círculos [u, v, radio, alto del pie]
let solids = null;
const C = 4;
function solidsNear(u, v) {
  if (!solids) {
    solids = new Map(); const G = isleOf(V), all = [];
    for (const q of forest(V)) all.push([q.o[0], q.o[1], q.r + 1, q.o[2], q]);
    for (const [a, b, r] of [...I.stones, ...I.islet.rocks]) all.push([a, b, r * 0.8, G.height(a, b)]);
    all.push([...I.house.at, I.house.rM + 0.2, I.house.floorM], [...I.campfire.at, I.campfire.rM + 0.2, G.height(...I.campfire.at)], [...I.hollow.relic.at, 1.5, I.hollow.relic.zM], ...flumePosts(V).flatMap((q) => q.feet.filter(Boolean).map((p) => [p[0], p[1], 0.3, G.height(p[0], p[1])])), ...speakers(V).map((q) => [q.p[0], q.p[1], 0.45, q.p[2]]), ...exitBar(), ...signsOf(V).flatMap((q) => [-1, 0, 1].map((e) => [q.p[0] + q.f[0] * e, q.p[1] + q.f[1] * e, 0.3, q.p[2]])), ...garden(V).map((q) => [q.o[0], q.o[1], q.r + 1, q.o[2], q]), [...I.spring.at, I.spring.rM[1], I.spring.zM]);
    for (const q of all) for (let a = floor((q[0] - q[2] - 1) / C); a <= floor((q[0] + q[2] + 1) / C); a++) for (let b = floor((q[1] - q[2] - 1) / C); b <= floor((q[1] + q[2] + 1) / C); b++) { const k = a * 1000 + b; (solids.get(k) || solids.set(k, []).get(k)).push(q); }
  }
  return solids.get(floor(u / C) * 1000 + floor(v / C)) || [];
}

/** ¿Se puede pisar (x, y) con los pies cerca de `z`? undefined si no es la isla. */
export function isleFooting(x, y, z, body) {
  const p = onIsle(x, y); if (!p) return undefined;
  const G = isleOf(V), [u, v] = p, f = G.floorAt(u, v, z - isleLevel()), path = G.along(u, v, I.walk.halfM - body * 0.4).some((q) => Math.abs(q.z - f) < 0.6);
  // el agua no se pisa; la vía tampoco (por debajo de ella, sólo donde cabe una persona)
  if (!path && (f < I.landM - 0.6 && !G.onCove(u, v) && !G.yards().inYard(u, v) || G.flume.near(u, v, 2.4).some((q) => q.z - f < 3.2 && q.z - f > -1.5) || G.near(u, v, 1.7).some((q) => q.z - f < 3 && q.z - f > -1.5))) return false;
  // una ladera muy parada no se sube: hay que buscar el sendero
  if (!path && Math.abs(f - G.height(u, v)) < 0.05 && hypot(...G.slope(u, v)) > I.climbK) return false;
  if (path && G.near(u, v, 1.3).some((q) => q.z - f < 2 && q.z - f > -0.6)) return false;
  if (G.railAt(u, v, f, RAIL_M)) return false;
  if (postHits(V, u, v, f)) return false;
  // por donde pasan las góndolas a ras del suelo, no
  const O = G.cableNear(u, v, 2.7 + body); if (O && O.q.kind === "air" && O.q.p[2] - f < 2.4 && f - O.q.p[2] < 3.4) return false;
  return !solidsNear(u, v).some((s) => s[4] ? !path && inTree(V, s[4], u, v, f) : Math.abs(s[3] - f) < 2.2 && hypot(u - s[0], v - s[1]) < s[2] + body * (path ? 0.4 : 1));
}
/** EL ISLOTE pegado a la feria se pisa con el tablado: ¿estorban ahí su baranda (`islet.ring`, abierta en cada paso), una mata o una piedra? */
export function isletFooting(x, y, body) {
  const p = toIsle(x, y), Y = I.islet; if (!p || !inIslet(W.FERIA?.[0], x, y)) return true;
  // la góndola sale del islote bajita: debajo de ella no se para nadie
  const O = isleOf(V).cableNear(...p, 2.7 + body); if (O && O.q.p[2] - FERIA.teleferico.view3d.cabin.bellyM < 2.2) return false;
  if (Y.gaps.some(([u, v, m]) => hypot(p[0] - u, p[1] - v) < m)) return true;
  for (const r of [Y.ring, ...Y.necks.flatMap(([u, m, from]) => [-1, 1].map((e) => [from, Y.neckV[1]].map((v) => [u + e * m, v])))]) for (let i = 0; i < r.length - (r === Y.ring ? 0 : 1); i++) if (toLine(p, r[i], r[(i + 1) % r.length]) < RAIL_M) return false;
  return !solidsNear(...p).some((s) => (s[4] ? inTree(V, s[4], ...p, Y.topM) : hypot(p[0] - s[0], p[1] - s[1]) < s[2] + body));
}
const toLine = ([u, v], a, b) => { const du = b[0] - a[0], dv = b[1] - a[1], k = max(0, min(1, ((u - a[0]) * du + (v - a[1]) * dv) / (du * du + dv * dv || 1))); return hypot(u - a[0] - du * k, v - a[1] - dv * k); };
/** El escalón que se sube: por el monte, el de una piedra. */
export const isleRise = (x, y) => (onIsle(x, y) ? I.stepM : 0);

/** ¿Está a cubierto —en un túnel o en el salón— con los pies a `z`? Devuelve el alto del techo, o null. */
export function isleRoof(x, y, z) {
  const p = onIsle(x, y); if (!p) return null;
  const G = isleOf(V), level = isleLevel(), h = z - level, H = G.hallAt(...p, h + 1, 0.94);
  if (H) { const q = hypot((p[0] - H.at[0]) / H.rM[0], (p[1] - H.at[1]) / H.rM[1]); return level + H.floorM + H.wallM + (H.highM - H.wallM) * Math.sqrt(max(0, 1 - q * q)); }
  // la bóveda la da la fila que se tiene encima, no la primera que aparezca: con una de más allá salía bajita y la cámara se pegaba
  let top = null;
  for (const { q } of G.along(...p, I.walk.tunnel.halfM)) {
    const du = p[0] - q.p[0], dv = p[1] - q.p[1], x = du * q.s[0] + dv * q.s[1];
    // (las primeras tablas del balcón, antes de la pared del salón, siguen bajo la boca)
    if ((q.kind === "tunnel" || q.kind === "ledge") && Math.abs(q.p[2] - h) < 2.8 && Math.abs(du * q.f[0] + dv * q.f[1]) < 0.6) top = max(top ?? -1e9, level + q.p[2] + I.walk.tunnel.heightM * Math.sqrt(max(0, 1 - (x / I.walk.tunnel.halfM) ** 2)));
  }
  return top;
}
/** ¿Cabe el ojo de la cámara en (x, y) a `eyeZ`, con la persona pisando a `z`? null si no es la isla. */
export function isleCameraClear(x, y, eyeZ, z) {
  const p = onIsle(x, y); if (!p) return null;
  const roof = isleRoof(x, y, z); if (roof != null) return roof > z + 1.6;
  const G = isleOf(V), level = isleLevel();
  // quien está a cubierto no puede tener el ojo adentro de la peña
  return G.floorAt(...p, z - level) + level < eyeZ - 0.25 && G.height(...p) + level < eyeZ - 0.25 || G.height(...p) + level - z < 0.9;
}

/** LA NUBE del bosque nuboso (`isle.cloud`): qué tan adentro de ella está el ojo (x, y en px; z en metros), 0..1. */
export function cloudAt(x, y, z) {
  const p = toIsle(x, y), N = I.cloud; if (!p) return 0; const h = z - isleLevel(); let k = 0;
  const hall = isleOf(V).hallAt(...p, h); if (hall) return hall.cloudK || 0;
  for (const B of N.blobs) k = max(k, min(1, (1 - hypot((p[0] - B.at[0]) / B.rM[0], (p[1] - B.at[1]) / B.rM[1], (h - B.at[2]) / B.rM[2])) / N.edgeK));
  if (k <= 0) return 0; const G = isleOf(V);
  return G.height(...p) > h + 0.5 ? 0 : k * k * (3 - 2 * k);   // adentro del cerro no entra
}
/** Hasta dónde se ve adentro de la nube: en el bosque de la montaña, que es chico, menos. */
export function cloudFar(x, y, z) { const p = toIsle(x, y); return (p && isleOf(V).hallAt(...p, z - isleLevel())?.cloudFarM) || I.cloud.farM; }
export const CLOUD = I.cloud, CLOUD_INK = I.inks.mist;

/** Lo que se descubre caminando: cada ambiente dice su nombre la primera vez, y adentro del cerro está lo que se perdió. */
export function discover(walk) {
  const { x, y } = walk.actor, p = onIsle(x, y); if (!p) return;
  walk.discoverIn = (walk.discoverIn || 0) - 1; if (walk.discoverIn > 0) return; walk.discoverIn = 20;
  const G = isleOf(V), H = I.hollow, z = walk.isleZ - isleLevel(), seen = (walk.seen ??= new Set());
  const hall = G.hallAt(...p, z + 1);
  if (hall === I.woods) { if (!seen.has("woods")) { seen.add("woods"); state.storyTip = t("isle.woods"); } return; }
  if (hall) {
    if (!seen.has("relic") && Math.abs(z - H.relic.zM) < 2 && hypot(p[0] - H.relic.at[0], p[1] - H.relic.at[1]) < H.relic.findM) {
      seen.add("relic");
      state.storyTip = economy.claimGift("isle-relic", { coins: H.relic.coins }) ? t("isle.relic", { n: H.relic.coins }) : t("isle.relicAgain");
    } else if (!seen.has("cave")) { seen.add("cave"); state.storyTip = t("isle.cave"); }
    return;
  }
  const name = G.biome(...p, z);
  if (!seen.has(name)) { seen.add(name); state.storyTip = t(`isle.${name}`); }
}
