import { WORLD2D as W } from "../../world2d/index.js";
import { DOOR_ANG, FARO, faroBeds, inBed, PLAZA_R, plazaPath, plazaStreet } from "../../domain/faro.js";
import PROPS from "../../assets/world-props.json" with { type: "json" };
import { state } from "../../game/state.js";
import { asTexture, ctx, flatMultiPath, hash01 } from "./gfx.js";
import { parallaxOffset } from "./depth.js";
import { queueBodyLike } from "./bodies.js";
import { makeRig } from "./rig3d.js";
import { piece } from "./rigPiece.js";
import { sink3d, sinkAt } from "../sink3d.js";

const CANO_PX = 4, SHADE = PROPS.signs.banca.view3d.shade;   // (`CANO_PX`: el caño de `streets.js`, que importa a éste)
const seenDisc = (v, x, y, r) => x + r > v.x0 && x - r < v.x1 && y + r > v.y0 && y - r < v.y1;
// HASTA DÓNDE LLEGAN la arena y el abanico: al eje de la calle que le da la vuelta al Faro, rayo por rayo desde la torre. Sus dibujos se pasan
// a propósito por debajo del asfalto, para llegar a la acera con la forma que ella tenga; sin esto salían del otro lado, en la acera de enfrente
const toLine = (q, x, y) => { let m = Infinity; for (let i = 0; i + 3 < q.length; i += 2) { const dx = q[i + 2] - q[i], dy = q[i + 3] - q[i + 1], k = Math.max(0, Math.min(1, ((x - q[i]) * dx + (y - q[i + 1]) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(x - q[i] - dx * k, y - q[i + 1] - dy * k)); } return m; };
let nearSide = null, edge = null;
function thisSide(f, roads) {
  const ppm = W.PX_PER_M, far = 60 * ppm, near = roads.filter((r) => { for (let i = 0; i < r.pts.length; i += 2) if (Math.hypot(r.pts[i] - f.x, r.pts[i + 1] - f.y) < far) return true; return false; });
  const key = near.map((r) => r.pts.length + ":" + r.pts[0]).join();
  if (nearSide?.key === key) return nearSide.path;
  const path = new Path2D(), N = 240, kerb = []; let hits = 0;
  for (let k = 0; k < N; k++) {
    const a = k / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); let best = far, road = null;
    for (const { pts: q, w: wide } of near) for (let i = 0; i + 3 < q.length; i += 2) {
      const x = q[i] - f.x, y = q[i + 1] - f.y, dx = q[i + 2] - q[i], dy = q[i + 3] - q[i + 1], D = c * dy - s * dx; if (Math.abs(D) < 1e-6) continue;
      const d = (x * dy - y * dx) / D, e = (x * s - y * c) / D; if (d > 0 && d < best && e >= -0.01 && e <= 1.01) { best = d; road = { q, half: wide / 2 + CANO_PX }; }
    }
    path[k ? "lineTo" : "moveTo"](f.x + c * best, f.y + s * best);
    // el caño: donde el rayo queda a media calzada de SU calle, midiendo a toda la línea (tramo por tramo daba un escalón en cada quiebre)
    let a0 = 0, b0 = best; if (road) for (let t = 0; t < 16; t++) { const m = (a0 + b0) / 2; if (toLine(road.q, f.x + c * m, f.y + s * m) < road.half) b0 = m; else a0 = m; }
    kerb.push(road ? a0 : Infinity); if (road) hits++;
  }
  path.closePath(); nearSide = { key, path };
  if (!edge || edge.x !== f.x || hits > edge.hits) edge = { x: f.x, hits, kerb };   // (un pedazo del suelo trae sólo las calles que se le ven)
  return path;
}
/** Su segunda pasada, con la acera ya pintada (`roads`: las calles a la vista). */
export function drawFaroApron(view, roads) {
  const f = W.landmarkById("faro"); if (!f || !seenDisc(view, f.x, f.y, 50 * W.PX_PER_M)) return;
  ctx.save(); ctx.clip(thisSide(f, roads)); drawFaroBeds(view); drawFaroPlaza(view); ctx.restore();
  if (!asTexture()) drawIsles(f);
}
// LAS ISLAS DE ARENA, LEVANTADAS con su bordillo: de la punta a la calle, donde siguen la curva del caño que `thisSide` midió. No se pisan (`faro.js → bedHit`)
const I = FARO.grounds.isle, HOME = { p: [0, 0, 0], f: [1, 0, 0], s: [0, 1, 0], up: [0, 0, 1] };
/** Lo que sube la arena: ahí nacen sus arbustos, su zacate y sus árboles. */
export const SAND_M = I.hM - I.sinkM;
let raised = null;
function isles(f) {
  if (raised?.edge === edge) return raised.list;
  const ppm = W.PX_PER_M, c = Math.cos(DOOR_ANG), s = Math.sin(DOOR_ANG), N = edge.kerb.length;
  const reach = (a) => { const k = ((a / (Math.PI * 2)) % 1 + 1) % 1 * N, i = Math.floor(k), p = edge.kerb[i], q = edge.kerb[(i + 1) % N]; return (Number.isFinite(p + q) ? p + (q - p) * (k - i) : Math.min(p, q)) - I.kerbM * ppm; };
  // de metros del Faro a metros del mundo desde su pie, sin pasar del caño
  const put = ([u, v]) => { const x = (u * c - v * s) * ppm, y = (u * s + v * c) * ppm, r = Math.hypot(x, y), k = Math.min(1, reach(Math.atan2(y, x)) / (r || 1)); return [x * k / ppm, y * k / ppm]; };
  // cada orilla, sólo hasta donde topa con el caño, en `n` pasos parejos
  const over = ([u, v]) => { const x = (u * c - v * s) * ppm, y = (u * s + v * c) * ppm; return Math.hypot(x, y) > reach(Math.atan2(y, x)); };
  const mid = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  const trim = (L) => { const out = [L[0]]; for (let i = 1; i < L.length; i++) { if (!over(L[i])) { out.push(L[i]); continue; } let a = 0, b = 1; for (let t = 0; t < 14; t++) { const m = (a + b) / 2; if (over(mid(L[i - 1], L[i], m))) b = m; else a = m; } out.push(mid(L[i - 1], L[i], a)); break; } return out; };
  const even = (L, n) => { const at = [0]; for (let i = 1; i < L.length; i++) at.push(at[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1])); return Array.from({ length: n + 1 }, (_, k) => { const d = at.at(-1) * k / n; let i = 1; while (i < L.length - 1 && at[i] < d) i++; return mid(L[i - 1], L[i], (d - at[i - 1]) / (at[i] - at[i - 1])); }); };
  const list = faroBeds.map((B, id) => {
    const T = B.banks.map(trim), long = Math.max(...T.map((L) => L.reduce((m, p, i) => m + (i ? Math.hypot(p[0] - L[i - 1][0], p[1] - L[i - 1][1]) : 0), 0))), [L, M] = T.map((q) => even(q, Math.ceil(long / I.cellM))), wide = Math.max(...L.map((p, i) => Math.hypot(p[0] - M[i][0], p[1] - M[i][1]))), n = Math.ceil(wide / I.cellM);
    const grid = L.map((p, i) => Array.from({ length: n + 1 }, (_, j) => put([p[0] + (M[i][0] - p[0]) * j / n, p[1] + (M[i][1] - p[1]) * j / n])));
    // la última fila sigue la curva del caño, no la cuerda entre las dos esquinas
    grid.at(-1).forEach((p, j, row) => { if (!j || j === n) return; const a = Math.atan2(p[1], p[0]), r = reach(a) / ppm; row[j] = [Math.cos(a) * r, Math.sin(a) * r]; });
    // el contorno: una orilla, el lado de la calle y la otra orilla de vuelta; sin puntos encimados
    const line = [...grid.map((r) => r[0]), ...grid.at(-1).slice(1, -1), ...grid.map((r) => r[n]).reverse()].filter((p, i, all) => { const q = all[(i + 1) % all.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.08; });
    let area = 0; line.forEach((p, i) => { const q = line[(i + 1) % line.length]; area += p[0] * q[1] - q[0] * p[1]; });
    const K = line.length, turn = Math.sign(area), inner = line.map((p, i) => {
      const a = line[(i + K - 1) % K], b = line[(i + 1) % K], unit = (o, q) => { const x = q[0] - o[0], y = q[1] - o[1], l = Math.hypot(x, y) || 1; return [-y / l * turn, x / l * turn]; }, m = unit(a, p), o = unit(p, b), x = m[0] + o[0], y = m[1] + o[1], l = Math.hypot(x, y) || 1, w = I.wallM / Math.max(0.5, l / 2);
      return [p[0] + x / l * w, p[1] + y / l * w];
    });
    const path = (P) => { const t = new Path2D(); P.forEach(([x, y], i) => t[i ? "lineTo" : "moveTo"](x, y)); t.closePath(); return t; };
    return { id, grid, line, inner, out: path(line), sand: path(inner), at: line.reduce((m, p) => [m[0] + p[0] / K, m[1] + p[1] / K], [0, 0]) };
  });
  raised = { edge, list }; return list;
}
function solid(R, B) {
  const H = I.hM, K = B.line.length, z = (p, h) => [p[0] - B.at[0], p[1] - B.at[1], h];
  B.line.forEach((a, i) => {
    const j = (i + 1) % K, b = B.line[j], c = B.inner[i], d = B.inner[j];
    R.poly([z(a, -0.45), z(b, -0.45), z(b, H), z(a, H)], I.side); R.poly([z(a, H), z(b, H), z(d, H), z(c, H)], I.rim); R.poly([z(c, H), z(d, H), z(d, SAND_M - 0.02), z(c, SAND_M - 0.02)], I.side);
  });
  for (let i = 0; i + 1 < B.grid.length; i++) for (let j = 0; j + 1 < B.grid[i].length; j++) {
    const a = B.grid[i][j], b = B.grid[i + 1][j], c = B.grid[i + 1][j + 1], d = B.grid[i][j + 1]; if (Math.hypot(a[0] - c[0], a[1] - c[1]) + Math.hypot(b[0] - d[0], b[1] - d[1]) < 0.05) continue;
    R.poly([z(a, SAND_M), z(b, SAND_M), z(c, SAND_M), z(d, SAND_M)], I.tones[Math.floor(hash01(i * 7.3 + j * 3.1 + B.id) * I.tones.length)]);
  }
}
function drawIsles(f) {
  if (!edge) return; const ppm = W.PX_PER_M;
  for (const B of isles(f)) {
    const x = f.x + B.at[0] * ppm, y = f.y + B.at[1] * ppm;
    if (sinkAt(x, y)) { queueBodyLike({ x, y, paint: () => { const R = makeRig(ctx, x, y, 0, ppm, state.cam, "cam", SHADE, I.hM); piece(R, `faro:arena:${B.id}:${edge.hits}`, HOME, (R) => R.at(I.hM, () => solid(R, B))); R.flush(); } }); continue; }
    if (sink3d()) continue;
    const put = (h, path, ink) => { const o = parallaxOffset(state.cam, x, y, h, ppm); ctx.save(); ctx.translate(f.x + o.dx, f.y + o.dy); ctx.scale(ppm, ppm); ctx.fillStyle = ink; ctx.fill(path); ctx.restore(); return o; };
    for (const k of [0, 0.35, 0.7]) put(I.hM * k, B.out, I.side);
    put(I.hM, B.out, I.rim); const o = put(SAND_M, B.sand, FARO.grounds.sand.ink);
    ctx.save(); ctx.translate(f.x + o.dx, f.y + o.dy); ctx.scale(ppm, ppm); ctx.clip(B.sand); ctx.scale(1 / ppm, 1 / ppm); ctx.translate(-f.x, -f.y); faroSand?.grain.forEach((p, i) => { ctx.fillStyle = FARO.grounds.sand.grain[i]; ctx.fill(p); }); ctx.restore();
  }
}
// LAS ISLAS DE ARENA de los lados del abanico: la arena con su grano; los arbustos y el zacate se levantan en `faroGarden.js`
let faroSand = null;
/** `clip`: sólo dentro de ese contorno (la explanada). Sin él, hasta la calle: se llama otra vez con la acera ya pintada. */
export function drawFaroBeds(view, clip = null) {
  const f = W.landmarkById("faro"), G = FARO.grounds, ppm = W.PX_PER_M; if (!f || !seenDisc(view, f.x, f.y, 50 * ppm)) return;
  if (faroSand?.x !== f.x) {
    const c = Math.cos(DOOR_ANG), s = Math.sin(DOOR_ANG), at = (u, v) => [f.x + (u * c - v * s) * ppm, f.y + (u * s + v * c) * ppm], path = new Path2D(), grain = G.sand.grain.map(() => new Path2D());
    for (const B of faroBeds) {
      B.floor.forEach((p, i) => path[i ? "lineTo" : "moveTo"](...at(...p))); path.closePath();
      const us = B.ring.map((p) => p[0]), vs = B.ring.map((p) => p[1]), u0 = Math.min(...us), v0 = Math.min(...vs), w = Math.max(...us) - u0, h = Math.max(...vs) - v0;
      for (let i = 0; i < w * h * G.sand.grainPerM2; i++) { const u = u0 + hash01(i * 1.37 + v0) * w, v = v0 + hash01(i * 2.11 + 5) * h; if (!inBed(u, v)) continue; const [x, y] = at(u, v), r = 0.12 + hash01(i * 3.3) * 0.3, P = grain[i % grain.length]; P.moveTo(x + r, y); P.arc(x, y, r, 0, Math.PI * 2); }
    }
    faroSand = { x: f.x, path, grain };
  }
  ctx.save(); if (clip) ctx.clip(clip, "evenodd");
  ctx.fillStyle = G.sand.ink; ctx.fill(faroSand.path); G.sand.grain.forEach((ink, i) => { ctx.fillStyle = ink; ctx.fill(faroSand.grain[i]); });
  ctx.strokeStyle = G.sand.edge; ctx.lineWidth = 0.22 * ppm; ctx.stroke(faroSand.path); ctx.restore();
}
// LA PLAZOLETA DEL FARO (`domain/faro.js`): la concha de adoquín con su orla ocre, el aro ocre alrededor de la torre y las franjas rojas
// paralelas del lado del mar. `clip`: recortada al piso de la explanada, para no montarse en las piedras; sin él, la segunda pasada, con la
// acera ya pintada, la lleva hasta la calle igual que a las islas de arena
let faroPlaza = null;
export function plazaOf() {
  const f = W.landmarkById("faro"); if (!f) return null;
  if (faroPlaza?.x === f.x && faroPlaza.y === f.y) return faroPlaza;
  const Q = FARO.plaza, ppm = W.PX_PER_M, c = Math.cos(DOOR_ANG), s = Math.sin(DOOR_ANG), at = (u, v) => [f.x + (u * c - v * s) * ppm, f.y + (u * s + v * c) * ppm];
  const path = new Path2D();
  for (const [k, ...n] of plazaPath) { const p = []; for (let i = 0; i < n.length; i += 2) p.push(...at(n[i], n[i + 1])); path[{ M: "moveTo", L: "lineTo", Q: "quadraticCurveTo", C: "bezierCurveTo" }[k]](...p); }
  for (const p of plazaStreet) path.lineTo(...at(...p));
  path.closePath();
  const stripes = new Path2D();
  const { n, everyM, insetM, arcM } = Q.stripes;
  for (let i = 0; i < n; i++) { const v = (i - (n - 1) / 2) * everyM, u = insetM - arcM[0] * Math.sqrt(1 - (v / arcM[1]) ** 2), d = Q.stripeLenM, w = Q.stripeWM / 2, a = [[u, v - w], [u, v + w], [u + d, v + w], [u + d, v - w]].map((p) => at(...p)); a.forEach((p, i) => stripes[i ? "lineTo" : "moveTo"](...p)); stripes.closePath(); }
  // el adoquín, a mata junta
  const joints = new Path2D(), [L, H] = Q.brickM, R = PLAZA_R, FAR = FARO.grounds.beds[0].streetM;
  for (let v = -R; v <= R; v += H) { joints.moveTo(...at(-R, v)); joints.lineTo(...at(FAR, v)); }
  for (let v = -R, odd = 0; v < R; v += H, odd ^= 1) for (let u = -R + odd * L / 2; u <= FAR; u += L) { joints.moveTo(...at(u, v)); joints.lineTo(...at(u, v + H)); }
  const band = (W.MALECON || []).find((B) => B.style === "esplanade");
  return (faroPlaza = { x: f.x, y: f.y, path, stripes, joints, floor: band && flatMultiPath(band.polys?.length ? band.polys : [band.poly]) });
}
export function drawFaroPlaza(view, clip = false) {
  const f = W.landmarkById("faro"), ppm = W.PX_PER_M; if (!f || !seenDisc(view, f.x, f.y, 50 * ppm)) return;
  const P = plazaOf(), Q = FARO.plaza, [r0, r1] = Q.ringRM;
  ctx.save(); if (clip && P.floor) ctx.clip(P.floor, "evenodd"); ctx.clip(P.path);
  ctx.fillStyle = Q.brick; ctx.fill(P.path); ctx.fillStyle = Q.stripe; ctx.fill(P.stripes);
  ctx.strokeStyle = Q.border; ctx.lineWidth = Q.borderM * 2 * ppm; ctx.stroke(P.path);
  ctx.lineWidth = (r1 - r0) * ppm; ctx.beginPath(); ctx.arc(f.x, f.y, (r0 + r1) / 2 * ppm, 0, Math.PI * 2); ctx.stroke();
  // las juntas, sólo donde se alcanzan a ver
  if (asTexture() || ctx.getTransform().a > 2.4) { ctx.strokeStyle = Q.joint; ctx.lineWidth = 0.09 * ppm / 2; ctx.stroke(P.joints); }
  ctx.restore();
}
