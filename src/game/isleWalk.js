// CAMINAR LA ISLA de la montaña rusa — por dónde se puede, a qué alto queda el pie y dónde cabe la cámara. Los pisos los sabe
// `domain/isle.js` (el suelo, los senderos con sus puentes y túneles, el salón de adentro del cerro): en un mismo punto puede
// haber varios, y manda el que esté más cerca de los pies de quien pregunta. Medidas, `feriaAssets.json → iriria.view3d.isle`.
import { achievement, findStamp } from "./port.js";
import { study } from "../app/phaseZero.js";
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import { WORLD2D as W } from "../world2d/index.js";
import { PX_PER_M as ppm } from "../domain/units.js";
import { deckRise, inIslet } from "../domain/feriaDeck.js";
import { forest, inTree, isleOf } from "../domain/isle.js";
import { STAIRS } from "../domain/stairLifts.js";
import { WELL, HOUSE, houseBlocks, houseRoof } from "../domain/isleHouse.js";
import { solidsNear, standsAt } from "../domain/isleFooting.js";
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
export const isleAngle = () => frameOf().rot;
/** (x, y) px del mundo → [u, v] de la isla, y al revés. */
export function toIsle(x, y) { const f = frameOf(); if (!f) return null; const dx = (x - f.A.x) / ppm, dy = (y - f.A.y) / ppm; return [dx * f.c + dy * f.s, dy * f.c - dx * f.s]; }
export function fromIsle(u, v) { const f = frameOf(); return [f.A.x + (u * f.c - v * f.s) * ppm, f.A.y + (u * f.s + v * f.c) * ppm]; }

/** ¿(x, y) es de la isla o de uno de sus puentes, y no del tablado? Devuelve [u, v] o null. */
export function onIsle(x, y) {
  const p = toIsle(x, y); if (!p) return null;
  const G = isleOf(V), [u0, v0, u1, v1] = G.box, m = 24;
  if (p[0] < u0 - m || p[0] > u1 + m || p[1] < v0 - m || p[1] > v1 + m || deckRise(x, y) > 0.05) return null;
  return G.shore(...p) > 0 || G.onTrail(...p).length ? p : null;
}
/** El ráster bajo la isla es mar abierto. Medir hasta la orilla del terreno 3D. */
export function isleCoastM(x, y) {
  const p = onIsle(x, y);
  if (!p) return null;
  const G = isleOf(V);
  for (let m = 2; m <= 55; m += 3) for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    if (G.shore(p[0] + cos(a) * m, p[1] + sin(a) * m) <= 0) return m;
  }
  return Infinity;
}
/** El piso (m, absoluto) en (x, y) para quien tiene los pies a `z`; null fuera de la isla. */
export function isleFloor(x, y, z) {
  const p = onIsle(x, y); if (!p) return null;
  const level = isleLevel(); return level + isleOf(V).floorAt(...p, (z ?? level + I.landM) - level);
}

let warming = false, warmed = 0;
/** Cuánto del suelo de la isla está calculado, de 0 a 1. */
export const isleWarm = () => warmed;
/** Ir calculando la isla —su suelo y su monte— en los ratos libres, por pedacitos, mientras uno todavía escoge en el menú. */
export function warmIsle() {
  if (warming) return; warming = true;
  // No depender de cuadros ociosos: con el menú animado en un teléfono lento
  // pueden pasar minutos sin que el navegador deje calcular todo el terreno.
  if (typeof Worker !== "undefined") {
    try {
      const worker = new Worker(new URL("./isleWarm.worker.js", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }) => {
        worker.terminate();
        isleOf(V).loadTerrain(data);
        warmed = 1;
      };
      worker.onerror = () => { worker.terminate(); warmInSlices(); };
      return;
    } catch { /* WebView sin hilos de módulos */ }
  }
  warmInSlices();
}

function warmInSlices() {
  const idle = globalThis.requestIdleCallback || ((f) => setTimeout(() => f({ timeRemaining: () => 8 }), 30));
  function* work() { const G = isleOf(V); yield; const [u0, v0, u1, v1] = G.box; for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u += 8) { for (let k = 0; k < 8; k++) G.height(u + k, v); warmed = (v - v0) / (v1 - v0 + 1); yield; } forest(V); warmed = 1; }
  // en un aparato lento nunca hay rato libre: pasado `WAIT_MS` se avanza igual, `SLICE_MS` a la vez
  const WAIT_MS = 100, SLICE_MS = 12, it = work(), next = () => idle(step, { timeout: WAIT_MS });
  const step = (d) => { const until = performance.now() + (d.didTimeout ? SLICE_MS : 0); do { if (it.next().done) return; } while (d.timeRemaining() > 3 || performance.now() < until); next(); };
  next();
}

/** Lo que el mar tiene debajo de sí en la isla (m, absoluto): su terreno, para que ahí también rompa y se aclare. null fuera, o si no está calculado. */
export function isleBed(x, y) {
  if (warmed < 1) return null; const p = toIsle(x, y); if (!p) return null; const G = isleOf(V), [u0, v0, u1, v1] = G.box;
  return p[0] < u0 || p[0] > u1 || p[1] < v0 || p[1] > v1 ? null : isleLevel() + G.height(...p);
}

/** ¿Se puede pisar (x, y) con los pies cerca de `z`? undefined si no es la isla. */
export function isleFooting(x, y, z, body) {
  const p = onIsle(x, y);
  if (!p) return;
  const h = z - isleLevel();
  // En silla se rueda hasta el descanso. El primer peldaño no se sube
  // a fuerza de pasos diminutos ni se cae al caracol desde la casa.
  if (state.player?.avatar?.wheelchair?.enabled && hypot(p[0] - WELL.at[0], p[1] - WELL.at[1]) < WELL.holeM) {
    const f = isleOf(V).floorAt(...p, h);
    if (h <= STAIRS.bottom[2] + 0.1 && f > STAIRS.bottom[2] + 0.1 ||
        h >= STAIRS.top[2] - 0.1 && f < STAIRS.top[2] - 0.1) return false;
  }
  return standsAt(...p, h, body, RAIL_M, !!state.parkWalk?.trail);
}
/** EL ISLOTE pegado a la feria se pisa con el tablado: ¿estorban ahí su baranda (`islet.ring`, abierta en cada paso), una mata o una piedra? */
export function isletFooting(x, y, body) {
  const p = toIsle(x, y), Y = I.islet; if (!p || !inIslet(W.FERIA?.[0], x, y)) return true;
  if (Y.gaps.some(([u, v, m]) => hypot(p[0] - u, p[1] - v) < m)) return true;
  for (const r of [Y.ring, ...Y.necks.flatMap(([u, m, from]) => [-1, 1].map((e) => [from, Y.neckV[1]].map((v) => [u + e * m, v])))]) for (let i = 0; i < r.length - (r === Y.ring ? 0 : 1); i++) if (toLine(p, r[i], r[(i + 1) % r.length]) < RAIL_M) return false;
  return !solidsNear(...p).some((s) => (s[4] ? inTree(V, s[4], ...p, Y.topM) : hypot(p[0] - s[0], p[1] - s[1]) < s[2] + body));
}
const toLine = ([u, v], a, b) => { const du = b[0] - a[0], dv = b[1] - a[1], k = max(0, min(1, ((u - a[0]) * du + (v - a[1]) * dv) / (du * du + dv * dv || 1))); return hypot(u - a[0] - du * k, v - a[1] - dv * k); };
/** Hacia dónde sube la ESCALERA DE CARACOL donde está parado quien pisa a `z` (rumbo del mundo), o null si no va por ella. */
function wellRow(x, y, z) {
  const p = onIsle(x, y); if (!p || hypot(p[0] - WELL.at[0], p[1] - WELL.at[1]) > WELL.holeM) return null;
  const h = z - isleLevel(), q = isleOf(V).along(...p, 1.4).filter(({ q }) => q.well && Math.abs(q.p[2] - h) < 1.2).sort((a, b) => a.d - b.d)[0]?.q; if (!q) return null;
  return q;
}
export function stairHeading(x, y, z) {
  const q = wellRow(x, y, z);
  if (!q) return null;
  const f = frameOf(); return Math.atan2(q.f[0] * f.s + q.f[1] * f.c, q.f[0] * f.c - q.f[1] * f.s);
}
// La escalera de madera de la casa dibuja dos huellas por tramo.
export function wellSteps(actor, z) {
  const q = wellRow(actor.x, actor.y, z);
  if (!q) return null;
  const h = z - isleLevel(), rows = q.trail.rows;
  const a = h < q.p[2] ? rows[q.i - 1] : q, b = a && rows[a.i + 1];
  if (!b || !a.well || !b.well) return null;
  const rise = (b.p[2] - a.p[2]) / 2;
  if (rise < .02) return null;
  const run = hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]) / 2;
  return { index: 2 * a.i + (h - a.p[2]) / rise - .5, rise, run, offset: 0,
    direction: cos(actor.ang - isleAngle() - Math.atan2(q.f[1], q.f[0])) };
}
/** El escalón que se sube: por el monte, el de una piedra. */
export const isleRise = (x, y) => (onIsle(x, y) ? I.stepM : 0);

/** ¿Está a cubierto —en un túnel o en el salón— con los pies a `z`? Devuelve el alto del techo, o null. */
export function isleRoof(x, y, z) {
  const p = onIsle(x, y); if (!p) return null;
  const G = isleOf(V), level = isleLevel(), h = z - level, H = G.hallAt(...p, h + 1, 0.94);
  if (Math.abs(h - HOUSE.floorM) < 2) { const top = houseRoof(...p); if (top !== null) return level + HOUSE.floorM + top; }
  // subiendo por el pozo de la escalera, el techo es el de la casa
  if (h > HOUSE.floorM - 11 && h < HOUSE.floorM && Math.hypot(p[0] - WELL.at[0], p[1] - WELL.at[1]) < WELL.holeM - 0.15) return level + HOUSE.floorM + 3;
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
  if (Math.abs(z - isleLevel() - HOUSE.floorM) < 4 && houseBlocks(...p, eyeZ - isleLevel() - HOUSE.floorM, state.parkWalk?.actor && toIsle(state.parkWalk.actor.x, state.parkWalk.actor.y))) return false;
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
/** LAS CUEVAS, para alumbrar a quien entra (`three/caveLight.js`): sus salones y su luz. */
export const CAVES = { halls: [I.hollow, I.woods, I.grotto], light: I.caveLight };
/** Dónde está la isla en el mundo: su origen (px), su giro y el alto de su tablado. */
export function isleFrame() { const f = frameOf(); return f && { x: f.A.x, y: f.A.y, c: f.c, s: f.s, level: isleLevel() }; }
/** EL TECHO DE LAS CUEVAS: el alto del terreno cada metro, tomando el más bajo de alrededor para que una pared de afuera no cuente como techo. */
export function isleRoofs() {
  const G = isleOf(V), [u0, v0, u1, v1] = G.box.map(Math.round), w = u1 - u0 + 1, h = v1 - v0 + 1, z = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) z[j * w + i] = G.height(u0 + i, v0 + j);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let m = 1e9; for (let b = max(0, j - 1); b <= min(h - 1, j + 1); b++) for (let a = max(0, i - 1); a <= min(w - 1, i + 1); a++) m = min(m, z[b * w + a]); out[j * w + i] = m; }
  return { z: out, w, h, u: u0, v: v0 };
}
export const CLOUD = I.cloud, CLOUD_INK = I.inks.mist;

// LA FOTO DEL HALLAZGO: uno a un lado, de frente a la cámara, y el Churchill entero detrás
function relicPortrait(walk) {
  const R = I.hollow.relic, p = onIsle(walk.actor.x, walk.actor.y), d = hypot(p[0] - R.at[0], p[1] - R.at[1]) || 1, S = R.photo, z = isleLevel() + R.zM;
  const f = [(p[0] - R.at[0]) / d, (p[1] - R.at[1]) / d], at = (out, side) => fromIsle(R.at[0] + f[0] * out - f[1] * side, R.at[1] + f[1] * out + f[0] * side);
  const me = at(S.outM, S.sideM), eye = at(S.eyeM, 0), aim = at(0, 0);
  return { actor: { x: me[0], y: me[1], ang: Math.atan2(eye[1] - me[1], eye[0] - me[0]) },
    pose: { eye: [...eye, z + S.eyeHM], aim: [...aim, z + S.aimHM], up: [0, 0, 1], fovDeg: S.fovDeg, free: 1 } };
}

/** Lo que se descubre caminando: cada ambiente dice su nombre la primera vez, y adentro del cerro está lo que se perdió. */
export function discover(walk) {
  const { x, y } = walk.actor, p = onIsle(x, y); if (!p) return;
  walk.discoverIn = (walk.discoverIn || 0) - 1; if (walk.discoverIn > 0) return; walk.discoverIn = 20;
  const G = isleOf(V), H = I.hollow, z = walk.isleZ - isleLevel(), seen = (walk.seen ??= new Set());
  study?.visit();
  const hall = G.hallAt(...p, z + 1);
  if (hall === I.woods) { if (!seen.has("woods")) { seen.add("woods"); achievement("s1"); state.storyTip = t("isle.woods"); } return; }
  if (hall === I.grotto) { if (!seen.has("grotto")) { seen.add("grotto"); achievement("s2"); state.storyTip = t("isle.grotto"); } return; }
  if (hall) {
    if (!seen.has("relic") && Math.abs(z - H.relic.zM) < 2 && hypot(p[0] - H.relic.at[0], p[1] - H.relic.at[1]) < H.relic.findM) {
      seen.add("relic");
      study?.discovery();
      achievement("s4");
      state.storyTip = economy.claimGift("isle-relic", { coins: H.relic.coins }) ? t("isle.relic", { n: H.relic.coins }) : t("isle.relicAgain");
      findStamp("churchill", relicPortrait(walk));
    } else if (!seen.has("cave")) { seen.add("cave"); achievement("s3"); state.storyTip = t("isle.cave"); }
    return;
  }
  const name = G.biome(...p, z);
  if (!seen.has(name)) { seen.add(name); state.storyTip = t(`isle.${name}`); }
}
