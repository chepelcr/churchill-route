// EL TELEFÉRICO DE IRIRIA — una línea cerrada: sale de la feria, cruza por adentro las dos montañas, da la vuelta en la terminal del
// otro lado y vuelve por fuera de la segunda y otra vez por la caverna de las gemas. Puro.
// Por dónde pasa lo dice la isla (`feriaAssets.json → iriria.view3d.isle.cable`: el mismo eje con que se le abrió su túnel), y lo
// demás —cuántas góndolas, a qué paso, cuánto se separan los dos cables— `teleferico.view3d.line`. Todas van agarradas al
// mismo cable: para que una pare en la estación, para la línea entera.
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import { isleOf } from "../domain/isle.js";

const { cos, sin, hypot, max, min, sqrt, floor, round, PI } = Math;
const G = 9.8, STEP = 0.25, cache = new WeakMap();
const lerp = (a, b, k) => a.map((n, i) => n + (b[i] - n) * k);
const wrap = (s, L) => ((s % L) + L) % L;

/** Un punto de la isla [u, v, …] en el marco del teleférico, y al revés. */
export const fromIsleM = (V, [u, v, ...z]) => [u - V.offM[0], v - V.offM[1], ...z];
export const toIsleM = (V, [u, v, ...z]) => [u + V.offM[0], v + V.offM[1], ...z];

/** { L, at(s), docks }: `at` da { p, f } a `s` metros de línea; `docks` dónde para una góndola en la feria (0) y en la terminal (1). */
export function cableLoop(V) {
  if (cache.has(V)) return cache.get(V);
  const R = V.line.gaugeM / 2, C = isleOf(FERIA.iriria.view3d).cable, mine = (rows) => rows.map((q) => ({ ...q, p: fromIsleM(V, q.p) })), rows = mine(C.lanes.trunk), n = rows.length, A = rows[0], [B] = mine([C.end]), pts = [];
  const arc = (q, e) => { const k = 24; for (let i = 1; i < k; i++) { const a = i / k * PI; pts.push([q.p[0] + (q.f[0] * sin(a) - q.s[0] * cos(a)) * R * e, q.p[1] + (q.f[1] * sin(a) - q.s[1] * cos(a)) * R * e, q.p[2]]); } };
  const side = (q, e) => [q.p[0] + q.s[0] * R * e, q.p[1] + q.s[1] * R * e, q.p[2]];
  // de media vuelta de la feria a media vuelta de la terminal, y de regreso
  rows.forEach((q) => pts.push(side(q, -1))); for (const q of mine(C.lanes.out)) pts.push(q.p); const top = pts.length + 11; arc(B, 1);
  for (const q of mine(C.lanes.back)) pts.push(q.p); for (let i = n - 1; i >= 0; i--) pts.push(side(rows[i], 1)); const low = pts.length + 11; arc(A, -1);
  const N = pts.length, len = [0]; for (let i = 1; i <= N; i++) len.push(len[i - 1] + hypot(...pts[i % N].map((x, j) => x - pts[i - 1][j])));
  const L = len[N], M = round(L / STEP), grid = []; for (let i = 0, j = 0; i < M; i++) { const s = i / M * L; while (len[j + 1] < s) j++; grid.push(lerp(pts[j], pts[(j + 1) % N], (s - len[j]) / (len[j + 1] - len[j] || 1))); }
  const spot = (s) => { const x = wrap(s, L) / L * M, i = floor(x); return lerp(grid[i % M], grid[(i + 1) % M], x - i); }, from = len[low];
  const at = (s) => { const p = spot(s + from), a = spot(s + from - 0.6), b = spot(s + from + 0.6), d = hypot(b[0] - a[0], b[1] - a[1]) || 1; return { p, f: [(b[0] - a[0]) / d, (b[1] - a[1]) / d, 0] }; };
  const out = { L, at, docks: [0, wrap(len[top] - from, L)], rows, ends: [A, B] }; cache.set(V, out); return out;
}
/** A cuántos metros de línea va la góndola `i`. */
export const cabinS = (V, M, i) => { const { L } = cableLoop(V); return wrap((M.line || 0) + i * L / V.line.cabins, L); };
/** El marco de la góndola `i`: el piso. Cuelga del cable, así que al arrancar y al frenar se mece. Su +y es el lado de la puerta, el de
 *  afuera de la vuelta: por eso su +x mira hacia atrás. */
export function cabinAt(V, M, i) {
  const { p, f: to } = cableLoop(V).at(cabinS(V, M, i)), f = [-to[0], -to[1], 0], h = V.line.cableM, th = M.sway?.[0] || 0, c = cos(th), n = sin(th), up = [f[0] * n, f[1] * n, c];
  return { p: [p[0] - up[0] * h, p[1] - up[1] * h, p[2] + h - c * h], f: [f[0] * c, f[1] * c, -n], up, s: [-f[1], f[0], 0] };
}
/** Un paso de la línea: acelera hasta su paso, y si le pidieron parar (`M.stop.to`), llega ahí frenando parejo. */
export function cableStep(V, M, dt) {
  const K = V.line, was = (M.v ??= 0); M.line ??= 0; M.clock += dt; if (!(dt > 0)) return;
  const left = M.stop ? max(0, M.stop.to - M.line) : Infinity, there = !!M.stop && left < 0.03, want = M.stop ? there ? 0 : min(K.speedMS, sqrt(2 * K.brakeMS2 * left) + 0.02) : M.want ? K.speedMS : 0;
  if (there) { M.line = M.stop.to; M.v = 0; } else M.v = want > M.v ? min(want, M.v + K.accelMS2 * dt) : max(want, M.v - K.brakeMS2 * 1.6 * dt);
  M.line += min(left, M.v * dt);
  const W = (M.sway ??= [0, 0]), a = (M.v - was) / dt;
  W[1] += (-(G * sin(W[0]) + a * cos(W[0])) / K.cableM - K.dampS * W[1]) * dt; W[0] += W[1] * dt;
  if (there && Math.abs(W[0]) < 0.012 && Math.abs(W[1]) < 0.03) { M.docked = true; W[0] = W[1] = 0; }
}
/** Pide que pare en la estación `dock` la góndola de la plaza `only`, o la primera con una plaza libre. Devuelve la plaza. */
export function cableBrake(V, M, dock, only, busy) {
  const { L, docks } = cableLoop(V), K = V.line, least = (M.v || 0) ** 2 / (2 * K.brakeMS2) + 0.4; let best = null;
  // la primera góndola vacía, en la banca que mira hacia donde va; si todas llevan a alguien, donde haya campo
  const empty = only == null && Array.from({ length: K.cabins }, (_, c) => c).some((c) => !busy(2 * c) && !busy(2 * c + 1));
  for (let c = 0; c < K.cabins; c++) {
    const i = only != null ? (only >> 1 === c ? only : null) : empty && (busy(2 * c) || busy(2 * c + 1)) ? null : [2 * c + 1, 2 * c].find((q) => !busy(q)); if (i == null) continue;
    let d = wrap(docks[dock] - cabinS(V, M, c), L); if (!(M.v > 0) && (d > L - 0.05 || d < 0.05)) d = 0; else if (d < least) d += L;
    if (!best || d < best.d) best = { i, d };
  }
  M.docked = false; M.stop = { to: (M.line || 0) + best.d }; return best.i;
}
/** La próxima estación de la góndola `c` y a cuántos metros le queda. */
export function nextDock(V, M, c) {
  const { L, docks } = cableLoop(V), s = cabinS(V, M, c);
  return docks.map((d, dock) => ({ dock, left: wrap(d - s, L) })).filter((q) => q.left > 2).sort((a, b) => a.left - b.left)[0];
}
/** Cuántos metros le faltan a la góndola `c` para la estación de la feria; `here`: si está parada ahí, cero. */
export function dockLeft(V, M, c, here = false) { const { L } = cableLoop(V), left = wrap(-cabinS(V, M, c), L); return here && (left > L - 0.05 || left < 0.05) ? 0 : !here && left < stopRoom(V, M) ? left + L : left; }
/** Con cuántos metros hay que avisar para que pare a tiempo. */
export const stopRoom = (V, M) => (M.v || 0) ** 2 / (2 * V.line.brakeMS2) + 1.5;

let works = null;
/** LO QUE SOSTIENE LA LÍNEA: torres afuera (sin caerle encima a la vía ni a un sendero), y adentro del cerro, de dónde cuelga. */
export function cablePosts(V) {
  if (works) return works;
  const G2 = isleOf(FERIA.iriria.view3d), K = V.line, out = []; let since = K.postFromM;
  for (const rows of Object.values(G2.cable.lanes)) rows.forEach((q, i, all) => {
    if (i) since += hypot(...q.p.map((x, j) => x - all[i - 1].p[j]));
    const every = q.kind === "air" ? K.postEveryM : K.hangEveryM; if (since < every || hypot(q.p[0] - G2.cable.end.p[0], q.p[1] - G2.cable.end.p[1]) < 9) return;
    // con un cable solo, el tronco va al lado: del que tenga campo
    const one = q.lane !== "trunk", z = q.p[2], ok = (u, v) => q.kind !== "air" || G2.height(u, v) < z - 1.5 && !G2.near(u, v, 2.6).some((t) => t.z < z + K.cableM) && !G2.along(u, v, 2.6).some((t) => t.z < z + 1);
    const e = one && q.kind === "air" ? [1, -1].find((e) => ok(q.p[0] + q.s[0] * K.besideM * e, q.p[1] + q.s[1] * K.besideM * e)) : 0; if (e === undefined) return;
    const u = q.p[0] + q.s[0] * K.besideM * e, v = q.p[1] + q.s[1] * K.besideM * e, foot = max(FERIA.iriria.view3d.isle.seaM, G2.height(u, v));
    if (!ok(u, v)) return;
    const H = q.kind === "hall" && G2.hallAt(u, v, z), k = H && min(1, hypot((u - H.at[0]) / H.rM[0], (v - H.at[1]) / H.rM[1]));
    since = 0; out.push({ p: fromIsleM(V, q.p), pole: fromIsleM(V, [u, v, z]), one, e, f: q.f, s: q.s, kind: q.kind, foot, roof: H ? H.floorM + H.wallM + (H.highM - H.wallM) * sqrt(max(0, 1 - k * k)) : null });
  });
  return (works = out);
}
