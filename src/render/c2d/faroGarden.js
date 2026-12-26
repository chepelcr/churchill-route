// LOS ARBUSTOS Y EL ZACATE de las islas de arena del Faro (`materials.json → punta.faro.grounds`): se levantan con el aparejo, en las dos vistas.
import PROPS from "../../assets/world-props.json" with { type: "json" };
import { WORLD2D as W } from "../../world2d/index.js";
import { SURFACE } from "../../domain/vocabulary.generated.js";
import { state } from "../../game/state.js";
import { DOOR_ANG, FARO, faroBeds, inBed } from "../../domain/faro.js";
import { ctx, hash01 } from "./gfx.js";
import { queueBodyLike } from "./bodies.js";
import { makeRig } from "./rig3d.js";
import { sink3d, sinkAt } from "../sink3d.js";
import { castShadow, keptShadow, sunShadow, sweptDisc } from "./shadows.js";
import { piece } from "./rigPiece.js";
import { SAND_M } from "./faroBeds.js";

const G = FARO.grounds, TAU = Math.PI * 2, SHADE = PROPS.signs.banca.view3d.shade, HOME = { p: [0, 0, SAND_M], f: [1, 0, 0], s: [0, 1, 0], up: [0, 0, 1] }, FLOOR = { ...HOME, p: [0, 0, 0] };   // (los de la arena nacen a su alto)
let spots = null;
function plants(f) {
  if (spots?.x === f.x) return spots;
  const c = Math.cos(DOOR_ANG), s = Math.sin(DOOR_ANG), ppm = W.PX_PER_M, at = (u, v) => [f.x + (u * c - v * s) * ppm, f.y + (u * s + v * c) * ppm];
  // ni en la acera: a menos de ocho metros de la calzada ya es ella
  const paved = (x, y) => { for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; if (W.surfaceAt(x + Math.cos(a) * 8.2 * ppm, y + Math.sin(a) * 8.2 * ppm) === SURFACE.ROAD) return false; } return true; };
  const shrubs = faroBeds.flatMap((B, b) => B.shrubs.map(([u, v, r, h], i) => ({ at: at(u, v), r, h, id: `${b}${i}` })));
  // el zacate se arrima a las orillas de la arena, como en la foto; lo que caiga en el abanico o en la acera no se siembra
  const tufts = faroBeds.flatMap((B, b) => {
    const out = []; for (let i = 0; i < G.tufts.n * 6 && out.length < G.tufts.n; i++) {
      const n = B.ring.length, e = Math.floor(hash01(i * 3.7 + b) * n), p = B.ring[e], q = B.ring[(e + 1) % n], k = hash01(i * 1.9 + b * 7), m = B.mid, d = 0.05 + hash01(i * 5.3) * 0.5;
      const u = (p[0] + (q[0] - p[0]) * k) * (1 - d) + m[0] * d, v = (p[1] + (q[1] - p[1]) * k) * (1 - d) + m[1] * d, w = at(u, v);
      if (inBed(u, v) && paved(...w) && !B.shrubs.some((t) => Math.hypot(t[0] - u, t[1] - v) < t[2])) out.push({ at: w, u, v, seed: i });
    } return { list: out, at: at(...B.mid), id: b };
  });
  return (spots = { x: f.x, shrubs, tufts });
}
// racimos de hojas sobre un montículo: oscuros abajo, claros donde les da el sol, y las hojas de afuera sueltas
function shrub(R, r, h, seed) {
  const I = G.shrub.inks, L = G.shrub.leafM;
  R.ball([0, 0, h * 0.42], Math.min(r, h) * 0.72, I[0], 10);
  for (let ring = 0; ring < 3; ring++) { const n = [9, 7, 4][ring], q = r * [0.68, 0.5, 0.2][ring], z = h * [0.3, 0.6, 0.82][ring]; for (let i = 0; i < n; i++) { const a = (i + hash01(seed + i * 3.1 + ring) * 0.6) / n * TAU, d = r * (0.3 + hash01(seed + i * 1.7 + ring * 5) * 0.1); R.ball([Math.cos(a) * q, Math.sin(a) * q, z], d, I[Math.min(3, ring + (i % 2))], 8); } }
  for (let i = 0; i < 64; i++) {
    const a = i * 2.399 + seed, k = (i + 0.5) / 64, z = h * (0.12 + 0.94 * k), q = r * 1.03 * Math.sqrt(Math.max(0.02, 1 - (k * 1.02 - 0.18) ** 2 * 1.35)), c = Math.cos(a), s = Math.sin(a), p = [c * q, s * q, z], up = 0.35 + k * 0.5, w = L * 0.34;
    R.poly([p, [p[0] + c * L * 0.5 - s * w, p[1] + s * L * 0.5 + c * w, z + L * up * 0.6], [p[0] + c * L, p[1] + s * L, z + L * up * 0.75], [p[0] + c * L * 0.5 + s * w, p[1] + s * L * 0.5 - c * w, z + L * up * 0.6]], I[1 + i % 3]);
  }
}
function grass(R, T, f) {
  const [h0, h1] = G.tufts.hM, ppm = W.PX_PER_M;
  for (const t of T.list) { const x = (t.at[0] - T.at[0]) / ppm, y = (t.at[1] - T.at[1]) / ppm; for (let i = 0; i < 9; i++) { const a = i * 2.4 + t.seed, h = h0 + (h1 - h0) * hash01(t.seed + i), c = Math.cos(a), s = Math.sin(a), w = 0.045, d = 0.1 + hash01(i + t.seed * 2) * 0.16; R.poly([[x + c * d - s * w, y + s * d + c * w, 0], [x + c * d + s * w, y + s * d - c * w, 0], [x + c * (d + h * 0.5), y + s * (d + h * 0.5), h]], G.tufts.inks[i % 3]); } }
}
// EL ÁRBOL DE COPA REDONDA: tronco con sus ramas, un domo tupido y las hojas grandes de afuera, claras arriba y oscuras abajo
function dome(R, T, seed, full) {
  const I = G.shrub.inks, r = T.rM, z0 = T.fromM, H = T.hM - z0, w = T.trunkM, bark = G.bark[0];
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, b = (i + 1) / 9 * TAU, k = w * 0.62; R.poly([[Math.cos(a) * w, Math.sin(a) * w, 0], [Math.cos(b) * w, Math.sin(b) * w, 0], [Math.cos(b) * k, Math.sin(b) * k, z0 + H * 0.3], [Math.cos(a) * k, Math.sin(a) * k, z0 + H * 0.3]], i % 2 ? bark : G.bark[1]); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + seed; R.line([[0, 0, z0 * 0.7], [Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3, z0 + H * 0.12], [Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, z0 + H * 0.3]], w * 0.45, bark); }
  // el bulto: la mitad de abajo recogida y el lomo ancho, en racimos
  const rows = [[0.16, 0.62, 11, 0.3], [0.36, 0.72, 13, 0.32], [0.58, 0.6, 11, 0.32], [0.76, 0.36, 7, 0.32], [0.86, 0, 1, 0.3]];
  R.ball([0, 0, z0 + H * 0.45], Math.min(r * 0.72, H * 0.45), I[0], 12);
  rows.forEach(([z, q, n, d], j) => { for (let i = 0; i < n; i++) { const a = (i + hash01(seed + i * 3.1 + j) * 0.5) / n * TAU, e = r * d * (0.9 + hash01(seed * 3 + i + j * 7) * 0.25), up = Math.min(e, H * 0.24) ; R.ball([Math.cos(a) * r * q, Math.sin(a) * r * q, z0 + H * z], Math.min(e, up * 1.25), I[Math.min(2, (j >> 1) + (i % 2))], 9); } });
  const N = full ? T.leaves : 70, L = T.leafM * (full ? 1 : 1.9);
  for (let i = 0; i < N; i++) {
    const k = (i + 0.5) / N, a = i * 2.39996 + seed, ph = -0.62 + k * 2.19, q = Math.cos(ph) * r * (0.95 + hash01(i + seed) * 0.09), z = z0 + H * (0.37 + Math.sin(ph) * 0.6), c = Math.cos(a), s = Math.sin(a), tilt = Math.sin(ph) * 0.35 - 0.12 + (hash01(i * 1.7) - 0.5) * 0.6, t = a + (hash01(i * 2.9) - 0.5) * 1.6, C = Math.cos(t), D = Math.sin(t), b = L * 0.3, p = [c * q, s * q, z];
    const tone = Math.min(3, Math.max(0, Math.floor((ph + 0.62) / 2.19 * 3 + hash01(i * 5.1) * 1.4)));
    R.poly([p, [p[0] + C * L * 0.45 - D * b, p[1] + D * L * 0.45 + C * b, z + L * tilt * 0.6], [p[0] + C * L, p[1] + D * L, z + L * tilt], [p[0] + C * L * 0.45 + D * b, p[1] + D * L * 0.45 - C * b, z + L * tilt * 0.6]], I[tone]);
  }
}
function bin(R) {
  const B = G.bin, n = 14, ring = (r0, z0, r1, z1, ink) => { for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; R.poly([[Math.cos(a) * r0, Math.sin(a) * r0, z0], [Math.cos(b) * r0, Math.sin(b) * r0, z0], [Math.cos(b) * r1, Math.sin(b) * r1, z1], [Math.cos(a) * r1, Math.sin(a) * r1, z1]], ink); } };
  ring(B.rM * 0.86, 0, B.rM * 0.86, B.hM - 0.2, B.ink); ring(B.rM * 1.08, B.hM - 0.2, B.rM * 1.08, B.hM, B.rim); ring(B.rM * 1.08, B.hM, B.rM * 0.66, B.hM, B.rim); ring(B.rM * 0.66, B.hM - 0.02, 0.01, B.hM - 0.25, B.dark);
}
export function drawFaroGarden(view) {
  const f = W.landmarkById("faro"), ppm = W.PX_PER_M, m = 60 * ppm; if (!f || f.x + m < view.x0 || f.x - m > view.x1 || f.y + m < view.y0 || f.y - m > view.y1 || !W.tileResident(f.x + m / 2, f.y + m / 2) || !W.tileResident(f.x + m / 2, f.y - m / 2)) return;
  const P = plants(f), rig = (x, y, h, paint) => queueBodyLike({ x, y, paint: () => { const R = makeRig(ctx, x, y, 0, ppm, state.cam, "cam", SHADE, h); paint(R); R.flush(); } });
  const c = Math.cos(DOOR_ANG), s = Math.sin(DOOR_ANG), at = ([u, v]) => [f.x + (u * c - v * s) * ppm, f.y + (u * s + v * c) * ppm], full = !!sink3d() || !!sinkAt(f.x, f.y);
  G.domes.forEach((T, i) => { const [x, y] = at(T.at);
    rig(x, y, T.hM, (R) => piece(R, `faro:arbol:${i}`, HOME, (R) => R.at(T.hM, () => dome(R, T, i * 2.7 + 1, full)), { pixel: "flora" })); });
  for (const B of G.bins) { const [x, y] = at(B.at); rig(x, y, 1, (R) => piece(R, "faro:basurero", inBed(...B.at) ? HOME : FLOOR, (R) => R.at(1, () => bin(R)))); }
  for (const T of P.tufts) rig(...T.at, 0.5, (R) => piece(R, `faro:zacate:${T.id}`, HOME, (R) => R.at(0.3, () => grass(R, T, f))));
  for (const B of P.shrubs) {
    const [x, y] = B.at;
    rig(x, y, B.h, (R) => piece(R, `faro:arbusto:${B.id}`, HOME, (R) => R.at(B.h, () => shrub(R, B.r, B.h, +B.id * 7.3 + 1)), { pixel: "flora" }));
  }
}
/** Las sombras de sus árboles y arbustos, en UNA mancha: aparte, porque caen sobre la arena y el adoquín, que se pintan dos veces
 *  (la segunda, con la acera). `sinkAt` no hace falta: en la vista a pie la tira la escena (`castShadow`). */
export function drawFaroShade(view) {
  const f = W.landmarkById("faro"), ppm = W.PX_PER_M, m = 60 * ppm; if (!f || f.x + m < view.x0 || f.x - m > view.x1 || f.y + m < view.y0 || f.y - m > view.y1 || !W.tileResident(f.x + m / 2, f.y + m / 2) || !W.tileResident(f.x + m / 2, f.y - m / 2)) return;
  const c = Math.cos(DOOR_ANG), s = Math.sin(DOOR_ANG);
  castShadow(ctx, () => ctx.fill(keptShadow("faro:jardin", 9.6, () => {
    const path = new Path2D(), add = (x, y, r, h, from) => { const sun = sunShadow(h); sweptDisc(path, x, y, r, sun.dx * 0.8, sun.dy * 0.8, from); };
    for (const T of G.domes) add(f.x + (T.at[0] * c - T.at[1] * s) * ppm, f.y + (T.at[0] * s + T.at[1] * c) * ppm, T.rM * ppm, T.hM, T.fromM / T.hM);
    for (const B of plants(f).shrubs) add(...B.at, B.r * ppm, B.h, 0);
    return path;
  })));
}
