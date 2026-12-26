// LA PUNTA — El Faro y el Balneario, como el lugar que son.
//
// Hasta ahora la cuadra entera del Balneario era una ensenada de mar. El mundo
// trae ahora las figuras de verdad (`manifest.punta`, autoradas en
// content/world/punta.json): el terreno, el deck, la piscina en forma de coma
// con sus tres zonas y la piscina redonda.
//
// EL MALECÓN NO SE PINTA ACÁ, Y ES A PROPÓSITO: es la plazoleta del Faro de
// siempre, piedra gris y mosaico, y la sigue pintando `malecon.js` desde
// `manifest.malecon`. Lo único que este archivo le pone encima son sus
// figuras — abanicos al norte del Faro, olas al sur — en un rojo apagado, el
// de las comas de antes pasado por gris. Un solo piso, con el dibujo nuevo.
//
// El mundo dice DÓNDE; `materials.json → punta` dice de qué está hecho. Los
// verbos de acá son tres y son geometría: `sector` (el abanico), `outline`
// (la ola, desde su contorno unitario) y la escollera sembrada por hash.
// Edificios, toldos, palmas y árboles NO se pintan acá: van en los tiles como
// todos los demás, y los dibuja quien ya los dibuja.
//
// Se pinta después del malecón y ANTES de las calles, así que la banda de
// acera y el asfalto siguen tapando lo que llegue al cordón.
import { WORLD2D as W } from "../../world2d/index.js";
import { poolAt, pools } from "../../domain/pools.js";
import { paintPool } from "./pools.js";
import { aabbInView, asTexture, paintSand, blendPalette, ctx, flatAABB, flatMultiPath, flatPath, flatUnseen, hash01, lastT, textureScale, upright, weatherColors } from "./gfx.js";
import { registerLampSource } from "./nightlights.js";
import { isMixedFrame, sink3d } from "../sink3d.js";
import { lightLevel, nightLevel } from "../../game/daynight.js";
import { overlayTexture } from "./materials.js";
import { sunShadow, sweptShadow } from "./shadows.js";
import { countryCloth, flagSpec, queueFlag } from "./flag3d.js";
import { drawWaterAll } from "./ground.js";
import { CANO_PX } from "./streets.js";
import { paintBeacon, paintDiffuseGlow } from "./systemShapes.js";
import { drawFaroBeds } from "./faroBeds.js";
import { paintBandFloor, paintEsplanade } from "./malecon.js";
import { drawFaroPlay } from "./faroPlay.js";
import { drawFaroGarden } from "./faroGarden.js";
import { drawPalmIsles } from "./islets.js";
import WATER from "../../assets/water.json" with { type: "json" };
import { fanOutline, waveOutline } from "../../domain/faroLights.js";
import { piece } from "./rigPiece.js";
import { DOOR_ANG, FARO as FAROL, PLAZA_R, plazaPath } from "../../domain/faro.js";
import { insideFaro } from "../../game/faroWalk.js";
import { parkWalkFeet } from "../../game/parkWalk.js";
import { bodyAt, bodyTopOffset, domeOutline, queueBody, queueBodyLike } from "./bodies.js";
import { liftPoint, parallaxOffset } from "./depth.js";
import { fillRigShadow, makeRig } from "./rig3d.js";
import { drawGate3d } from "./gate3d.js";
import { drawBlock3d, drawLounger3d, drawRaisedStroke3d, drawTent3d, drawConcreteBench, drawRoundBench } from "./furniture3d.js";
import { state } from "../../game/state.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import PROPS from "../../assets/world-props.json" with { type: "json" };

const M = MATERIALS.punta;
const ROCKS = MATERIALS.coast.rocks;
// LA PISCINA SE PINTA COMO LAS DEL PARQUE MARINO: la misma paleta de la escena
// `pool` (deck, brocal, agua, hondo, bajo, brillo), sobre la forma de verdad.
// Se LEE de esa escena; acá no hay copia.
const POOL = PROPS.scenes.pool.palette;
const INK = M.figures.ink;
const RAD = Math.PI / 180;
const BENCH3D = PROPS.signs.banca.view3d;
const FARO = PROPS.bodies.faro;
const LANTERN = FARO.tiers.find((tier) => tier.windows);

function shape(s) {
  if (!s._path) { s._path = flatPath(s.pts, true); s._aabb = flatAABB(s.pts); }
  return s._path;
}

// la ola: su contorno unitario llevado al eje de cada una
function wavePath(w, outline) {
  if (w._path) return w._path;
  const dx = Math.cos(w.ang), dy = Math.sin(w.ang), L = w.len;
  const pts = outline.map(([u, v]) => [
    w.x + dx * (u - 0.5) * L + dy * v * L,
    w.y + dy * (u - 0.5) * L - dx * v * L,
  ]);
  // esquinas redondeadas sin mover las colas: cuadráticas por los puntos medios
  const p = new Path2D(), n = pts.length;
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const tails = new Set([0, outline.findIndex(([u]) => u === 1)]);
  p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i <= n; i++) {
    const c = pts[i % n], nx = pts[(i + 1) % n];
    if (tails.has(i % n)) { p.lineTo(c[0], c[1]); continue; }
    const m = tails.has((i + 1) % n) ? nx : mid(c, nx);
    p.quadraticCurveTo(c[0], c[1], m[0], m[1]);
  }
  p.closePath();
  return (w._path = p);
}

// LA ESCOLLERA EN 3D. Es UNA línea larga y hace dos trabajos distintos según lo que tenga del lado de
// tierra, y eso se pregunta a las bandas del malecón (`W.MALECON`):
//   * junto a la EXPLANADA del faro (banda `style: "esplanade"`) la sostiene: un TALUD que baja del
//     canto de la explanada hacia la arena (`slopeM`);
//   * junto al MALECÓN amarillo es una PARED de piedra que sube del malecón (`wallM`), más alta al
//     centro, entre el paseo y la playa.
// No hay lecho pintado: debajo está el terreno, que baja con ellas (`talusCells`). Van las piedras, tupidas, cada una un cuerpo corto de su costado a su copa,
// de lo bajo a lo alto. La clasificación de cada vértice se hace la primera vez que entra en cuadro.
const RR = M.riprap;
let _bands = null;
function maleconBands() {
  if (_bands) return _bands;
  return (_bands = (W.MALECON || []).map((b) => ({ esp: b.style === "esplanade", polys: b.polys, x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 })));
}
function insidePoly(pts, x, y) {
  let c = false;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const yi = pts[i + 1], yj = pts[j + 1];
    if ((yi > y) !== (yj > y) && x < pts[i] + (pts[j] - pts[i]) * (y - yi) / (yj - yi)) c = !c;
  }
  return c;
}
// qué banda hay en (x, y): "esp" (explanada), "band" (malecón) o null
function bandAt(x, y) {
  for (const b of maleconBands()) {
    if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) continue;
    for (const pl of b.polys) if (insidePoly(pl, x, y)) return b.esp ? "esp" : "band";
  }
  return null;
}
const lifted = (x, y, z) => liftPoint(state.cam, x, y, z);
// la altura de la escollera a través: u = -1 en el canto de tierra, +1 en el del mar
function riprapZ(mode, u) {
  return mode === "slope" ? -RR.slopeM * (u + 1) / 2 : RR.wallM * (1 - u * u);
}
function riprapGeom(line) {
  if (line._v) return line._v;
  const p = line.pts, n = p.length / 2, nx = new Float32Array(n), ny = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1);
    const dx = p[b * 2] - p[a * 2], dy = p[b * 2 + 1] - p[a * 2 + 1], L = Math.hypot(dx, dy) || 1;
    nx[k] = -dy / L; ny[k] = dx / L;
  }
  // lo ancho del talud en cada vértice (px): donde la línea lo pide (`taperM`) se angosta hasta morir en su punta
  const wide = new Float32Array(n).fill(RR.slopeWM * W.PX_PER_M); if (line.taperM) for (let k = n - 1, s = 0; k >= 0 && s < line.taperM; k--) { wide[k] *= Math.sqrt(s / line.taperM); if (k) s += Math.hypot(p[k * 2] - p[k * 2 - 2], p[k * 2 + 1] - p[k * 2 - 1]) / W.PX_PER_M; }
  // por vértice: de qué lado está la tierra (±1 sobre la normal) y qué hace la piedra ahí; 0 = sin clasificar
  return (line._v = { nx, ny, wide, side: new Int8Array(n), mode: new Array(n) });
}
function classify(line, k) {
  const V = riprapGeom(line);
  if (V.side[k]) return;
  if (line.mode === "wall") { V.side[k] = 1; V.mode[k] = "wall"; return; }   // un murito suelto (el remate de la punta norte)
  if (line.land) { V.side[k] = line.land; V.mode[k] = line.mode; return; }   // la línea dice de qué lado está la acera (`emit_malecon_end.py`)
  const x = line.pts[k * 2], y = line.pts[k * 2 + 1], d = line.w * 0.9;
  const a = bandAt(x + V.nx[k] * d, y + V.ny[k] * d), b = bandAt(x - V.nx[k] * d, y - V.ny[k] * d);
  const head = (W.PUNTA.heads || []).find((h) => Math.hypot(x - h.x, y - h.y) < h.r + 3);   // el círculo de la punta no está en el ráster
  const side = head ? ((head.x - x) * V.nx[k] + (head.y - y) * V.ny[k] > 0 ? 1 : -1) : a ? 1 : b ? -1 : 1, land = a || b || (head && "esp");
  // LA PIEDRA ES PARED SÓLO MIENTRAS HAYA ZONA VERDE del otro lado; donde el verde se acaba empieza la explanada del Faro con sus
  // malecones, y ahí la piedra BAJA en talud a la arena o al agua: la explanada queda elevada
  V.side[k] = side; const g = -side * 2.6 * W.PX_PER_M; V.mode[k] = line.mode || (x > greenFrom() && (land !== "esp" || onGreen(x + V.nx[k] * g, y + V.ny[k] * g)) ? "wall" : "slope");
}
let _green = null;
const greenFrom = () => (_green ??= Math.min(...(W.PUNTA.greens || []).flatMap((q) => q.pts.filter((_, i) => i % 2 === 0))));
/** EL MURITO de una línea, de piedritas pegadas con mortero como la base del Faro: los tramos de mortero `{ a, b }` y las piedritas
 *  `{ kind: cap | side | back, row, rows, a, b, pts, ink }`, de un punto a otro `[x, y, nx, ny, k, alto]` (px, m) por su eje. */
export function wallBlocks(line) {
  if (line._blocks) return line._blocks;
  const V = riprapGeom(line), p = line.pts, n = p.length / 2, B = RR.wall, S = [0], out = [];
  for (let k = 1; k < n; k++) S.push(S[k - 1] + Math.hypot(p[k * 2] - p[k * 2 - 2], p[k * 2 + 1] - p[k * 2 - 1]) / W.PX_PER_M);
  const at = (s) => { let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; } const t = Math.min(1, Math.max(0, (s - S[lo]) / (S[hi] - S[lo] || 1))); return [p[lo * 2] + (p[hi * 2] - p[lo * 2]) * t, p[lo * 2 + 1] + (p[hi * 2 + 1] - p[lo * 2 + 1]) * t, V.nx[lo], V.ny[lo], lo]; };
  // el alto (m) a lo largo: `wallM` junto al césped, `sandM` junto a la arena, sin escalones entre uno y otro
  const step = 3, count = Math.ceil(S[n - 1] / step) + 1, raw = Array.from({ length: count }, (_, i) => { const q = at(Math.min(S[n - 1], i * step)), g = 2.2 * W.PX_PER_M; return onGreen(q[0] + q[2] * g, q[1] + q[3] * g) || onGreen(q[0] - q[2] * g, q[1] - q[3] * g) ? RR.wallM : B.sandM; }), r = Math.ceil(B.blendM / step / 2);
  const flat = raw.map((_, i) => { let t = 0, c = 0; for (let j = Math.max(0, i - r); j <= Math.min(count - 1, i + r); j++) { t += raw[j]; c++; } return t / c; });
  const tall = (s) => { const f = Math.min(count - 1, s / step), i = Math.min(count - 2, f | 0); return flat[i] + (flat[i + 1] - flat[i]) * (f - i); };
  const point = (s) => { const q = Math.min(S[n - 1], Math.max(0, s)), c = at(q); classify(line, c[4]); c.push(tall(q)); return c; }, wall = (c) => V.mode[c[4]] === "wall";
  for (let s = 0; s < S[n - 1]; s += B.blockM) { const a = point(s), b = point(s + B.blockM); if (wall(a) && wall(b)) out.push({ a, b }); }
  // las piedritas: en cada hilada, de largo distinto; `w` es la fracción de su hilada que ocupa, y las puntas van de −1 a 1 en su casilla
  const lay = (kind, rows, seed) => {
    for (let row = 0; row < rows; row++) for (let s = 0, i = 0; s < S[n - 1]; i++) {
      const q = seed + i * 1.9 + row * 137.3, L = B.stoneM * (0.75 + hash01(q) * 0.6), a = point(s), b = point(s + L), m = 6 + Math.floor(hash01(q * 3.1) * 3), turn = hash01(q * 7.7) * Math.PI * 2;
      const pts = Array.from({ length: m }, (_, k) => { const c = turn + k / m * Math.PI * 2, j = 0.86 + hash01(q * 1.3 + k * 5.1) * 0.2; return [Math.cos(c) * 0.93 * j, Math.sin(c) * 0.92 * j]; });
      s += L; if (wall(a) && wall(b)) out.push({ kind, row, rows, a, b, pts, ink: B.inks[Math.floor(hash01(q * 5.3) * B.inks.length)] });
    }
  };
  lay("cap", B.capRows, 3); lay("side", B.rows, 50); lay("back", B.rows, 90);
  return (line._blocks = out);
}
/** Las puntas de una piedrita del muro: `[a lo largo 0..1, a través o en alto 0..1]` de su tramo. */
export const stonePts = (q) => (q._pts ??= q.pts.map(([u, v]) => [(u + 1) / 2, (q.row + (v + 1) / 2) / q.rows]));
const onGreen = (x, y) => (W.PUNTA.greens || []).some((q) => insidePoly(q.pts, x, y));
function paintWall(line, x0, y0, x1, y1) {
  const B = RR.wall, hw = B.widthM / 2 * W.PX_PER_M, seen = wallBlocks(line).filter(({ a }) => a[0] > x0 && a[0] < x1 && a[1] > y0 && a[1] < y1), side = new Path2D(), top = new Path2D(), caps = new Map();
  const edge = (q, e, z) => lifted(q[0] + q[2] * hw * e, q[1] + q[3] * hw * e, z), quad = (P2, ...c) => { c.forEach((v, i) => P2[i ? "lineTo" : "moveTo"](v[0], v[1])); };
  for (const q of seen) {
    const { a, b } = q;
    if (!q.kind) { for (const e of [-1, 1]) quad(side, edge(a, e, 0), edge(b, e, 0), edge(b, e, b[5]), edge(a, e, a[5])); quad(top, edge(a, -1, a[5]), edge(b, -1, b[5]), edge(b, 1, b[5]), edge(a, 1, a[5])); continue; }
    if (q.kind !== "cap") continue;
    let P2 = caps.get(q.ink); if (!P2) caps.set(q.ink, (P2 = new Path2D()));
    quad(P2, ...stonePts(q).map(([u, v]) => { const A = edge(a, v * 2 - 1, a[5]), C = edge(b, v * 2 - 1, b[5]); return [A[0] + (C[0] - A[0]) * u, A[1] + (C[1] - A[1]) * u]; }));
  }
  ctx.fillStyle = B.side; ctx.fill(side); ctx.fillStyle = B.joint; ctx.fill(top);
  for (const [ink, P2] of caps) { ctx.fillStyle = ink; ctx.fill(P2); }
}
/** Cada celda del talud en una ventana de `n`×`n`: `put(i, d, wide, x, y)`, con `d` del canto (0; negativo, bajo el piso) al pie (1), y el punto del pie. */
export function talusCells(x0, y0, n, cell, put) {
  const best = new Map(), size = n * cell;
  for (const line of W.PUNTA?.riprap || []) {
    const p = line.pts, V = riprapGeom(line), last = p.length / 2 - 2, R = RR.slopeWM * W.PX_PER_M + cell; line._aabb ??= flatAABB(p); const B = line._aabb; if (B.x1 < x0 - R || B.x0 > x0 + size + R || B.y1 < y0 - R || B.y0 > y0 + size + R) continue;
    for (let k = 0; k <= last; k++) {
      const ax = p[k * 2], ay = p[k * 2 + 1], bx = p[k * 2 + 2], by = p[k * 2 + 3], L2 = (bx - ax) ** 2 + (by - ay) ** 2;
      if (!L2 || Math.max(ax, bx) < x0 - R || Math.min(ax, bx) > x0 + size + R || Math.max(ay, by) < y0 - R || Math.min(ay, by) > y0 + size + R) continue;
      classify(line, k); if (V.mode[k] !== "slope") continue;
      const lo = (v, o) => Math.max(0, Math.floor((v - R - o) / cell)), hi = (v, o) => Math.min(n - 1, Math.ceil((v + R - o) / cell)), L = Math.sqrt(L2), ox = (by - ay) / L * V.side[k], oy = -(bx - ax) / L * V.side[k];
      for (let j = lo(Math.min(ay, by), y0), j1 = hi(Math.max(ay, by), y0); j <= j1; j++) for (let i = lo(Math.min(ax, bx), x0), i1 = hi(Math.max(ax, bx), x0); i <= i1; i++) {
        const X = x0 + (i + 0.5) * cell - ax, Y = y0 + (j + 0.5) * cell - ay, t = (X * (bx - ax) + Y * (by - ay)) / L2; if ((k === 0 && t < 0) || (k === last && t > 1)) continue;
        const q = Math.min(1, Math.max(0, t)), D = Math.hypot(X - (bx - ax) * q, Y - (by - ay) * q), at = j * n + i, was = best.get(at); if (was && was[0] <= D) continue;
        const wide = V.wide[k] + (V.wide[k + 1] - V.wide[k]) * q; best.set(at, [D, X * ox + Y * oy >= 0 ? D : -D, wide, ax + (bx - ax) * q, ay + (by - ay) * q, ox, oy]);
      }
    }
  }
  for (const [i, [, d, wide, x, y, ox, oy]] of best) if (wide > 1 && d > -10 && d <= wide) put(i, d / wide, wide, x + ox * wide, y + oy * wide);
}
/** Las piedras del talud, sembradas una vez: [x, y, radio px, tinta, vértice, del canto (0) al pie (1), radio m, base]. Una capa de BASE, fila por fila y
 *  trabada, que no deja ver el suelo, y encima las sueltas (`perM2`). Ninguna pisa el piso: cada una se corre afuera lo que mide. */
export function riprapStones(line) {
  if (line._rocks) return line._rocks;
  const rocks = [], segStart = [], ppm = W.PX_PER_M, [r0, r1] = RR.rockM, G = RR.base, rows = Math.ceil(RR.slopeWM / G.stepM), debt = Array.from({ length: rows }, (_, j) => (j % 2) / 2); let owed = 0;
  for (let i = 0; i + 3 < line.pts.length; i += 2) {
    segStart.push(rocks.length);
    const ax = line.pts[i], ay = line.pts[i + 1], bx = line.pts[i + 2], by = line.pts[i + 3], len = Math.hypot(bx - ax, by - ay);
    const V = riprapGeom(line), j = i / 2; classify(line, j); if (V.mode[j] === "wall" || !len) continue;
    // abren con la curva: hacia afuera van por la normal de cada vértice, y son las que pide el área del abanico
    const out = -V.side[j], wa = V.wide[j], wb = V.wide[j + 1], far = (d) => Math.hypot(bx + V.nx[j + 1] * out * wb * d - ax - V.nx[j] * out * wa * d, by + V.ny[j + 1] * out * wb * d - ay - V.ny[j] * out * wa * d);
    const put = (q, d, rM, h, base) => {
      const wide = wa + (wb - wa) * q, mx = V.nx[j] + (V.nx[j + 1] - V.nx[j]) * q, my = V.ny[j] + (V.ny[j + 1] - V.ny[j]) * q, clear = rM * RR.clearK * ppm; if (wide < clear * 1.2) return;
      const off = out * (clear + d * Math.max(0, wide - clear)); rocks.push([ax + (bx - ax) * q + mx * off, ay + (by - ay) * q + my * off, rM * ppm, ROCKS[(h * ROCKS.length) | 0], j, Math.abs(off) / wide, rM, base]);
    };
    for (let r = 0; r < rows; r++) {
      const d = r / (rows - 1); if (wa * rows / (RR.slopeWM * ppm) < r - 1) break;
      for (debt[r] += far(d) / ppm / G.stepM; debt[r] >= 1; debt[r]--) { const h = hash01(ax * 3.1 + ay * 7.7 + r * 41.3 + debt[r] * 5.9), h2 = hash01(h * 733 + r); put(h * 0.9 + 0.05, d, G.rM * (0.86 + h2 * 0.28), h2, true); }
    }
    const due = (len + far(1)) / 2 * (wa + wb) / 2 / ppm ** 2 * RR.perM2 + owed, count = Math.floor(due); owed = due - count;
    for (let k = 0; k < count; k++) { const h = hash01(ax * 7.13 + ay * 3.71 + k * 91.7), h2 = hash01(h * 977 + k); put(hash01(h2 * 313 + k), (rocks.length * 0.618034 + h * 0.05) % 1, (r0 + (r1 - r0) * h2) / 2, h2, false); }
  }
  segStart.push(rocks.length);
  line._segStart = segStart; line._path = flatPath(line.pts, false); line._aabb ??= flatAABB(line.pts);
  return (line._rocks = rocks);
}
/** Qué hace la piedra en el vértice `k`: `mode` (`wall` | `slope`), y hacia dónde queda la tierra. */
export function riprapAt(line, k) { classify(line, k); const V = line._v; return { mode: V.mode[k], nx: V.nx[k] * V.side[k], ny: V.ny[k] * V.side[k], wide: V.wide[k] }; }
function paintRiprap(line, view) {
  riprapStones(line);
  // en la textura del suelo 3D sólo va el lecho: las piedras son de la escena (`three/coastRocks.js`)
  if (asTexture()) {
    ctx.strokeStyle = RR.wall.joint; ctx.lineWidth = RR.wall.widthM * W.PX_PER_M; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath();
    for (let k = 0; k + 1 < line.pts.length / 2; k++) if (riprapAt(line, k).mode === "wall") { ctx.moveTo(line.pts[k * 2], line.pts[k * 2 + 1]); ctx.lineTo(line.pts[k * 2 + 2], line.pts[k * 2 + 3]); }
    ctx.stroke(); return;
  }
  const V = riprapGeom(line), p = line.pts, n = p.length / 2, wide = RR.slopeWM * W.PX_PER_M;
  const x0 = view.x0 - 30, x1 = view.x1 + 30, y0 = view.y0 - 30, y1 = view.y1 + 30;
  const seen = (k) => { const x = p[k * 2], y = p[k * 2 + 1]; return x > x0 && x < x1 && y > y0 && y < y1; };
  // su sombra al sol, sobre la arena o la acera
  const walls = []; let run = null;
  for (let k = 0; k < n; k++) { if (!seen(k)) { run = null; continue; } classify(line, k); if (V.mode[k] !== "wall") { run = null; continue; } if (!run) walls.push((run = [])); run.push([p[k * 2], p[k * 2 + 1]]); }
  const sh = sunShadow(RR.wallM), wallW = RR.wall.widthM * W.PX_PER_M;
  if (sh.alpha > 0) {
    // pegada al pie: del centro del muro hasta donde llega su canto, más el medio grueso
    const k = 1 + wallW / 2 / (Math.hypot(sh.dx, sh.dy) || 1), shade = new Path2D(); for (const r of walls) sweptShadow(shade, r, sh.dx * k, sh.dy * k);
    ctx.save(); ctx.globalAlpha = sh.alpha * RR.shadowAlpha; ctx.fillStyle = RR.shadow; ctx.fill(shade); ctx.restore();
  }
  paintWall(line, x0, y0, x1, y1);
  // las piedras: cada una de su asiento a su copa, de lo bajo a lo alto
  // …y sólo las de los TRAMOS a la vista: recorrer las miles de la escollera entera por cuadro para
  // quedarse con seiscientas era la mitad de lo que costaba (`_segStart`: dónde empieza cada tramo)
  const vis = [], ss = line._segStart, m = wide + 8;
  for (let k = 0; k + 1 < n; k++) {
    const ax = p[k * 2], ay = p[k * 2 + 1], bx = p[k * 2 + 2], by = p[k * 2 + 3];
    if (Math.max(ax, bx) + m < x0 || Math.min(ax, bx) - m > x1 || Math.max(ay, by) + m < y0 || Math.min(ay, by) - m > y1) continue;
    for (let q = ss[k]; q < ss[k + 1]; q++) {
      const r = line._rocks[q], [x, y, , , kk, t] = r;
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      classify(line, kk); if (V.mode[kk] === "wall") continue;
      const u = t * 2 - 1, zb = riprapZ(V.mode[kk], u);
      vis.push([zb + r[6] * RR.rockRiseK, zb, r]);
    }
  }
  vis.sort((A, B) => A[0] - B[0]);
  // LAS PIEDRAS VAN EN CAPAS DE ALTURA, NO UNA POR UNA. Cada piedra eran dos llamadas —el costado como
  // un trazo y la copa como un disco— y en el Paseo hay ~600 a la vista: 1 200 llamadas por cuadro, 1,9
  // ms en escritorio y el cuádruple en un teléfono. Ahora se juntan las de una misma capa de
  // `ROCK_BAND_M`: todos sus costados en UN relleno (la cápsula del trazo, como polígono + disco del pie)
  // y sus copas en uno por tinta. Entre capas el orden sigue siendo de lo bajo a lo alto; dentro de una
  // capa las copas van sobre los costados, que es lo que se ve de una escollera desde arriba.
  let i = 0;
  while (i < vis.length) {
    const band = Math.floor(vis[i][0] / ROCK_BAND_M);
    let j = i;
    while (j < vis.length && Math.floor(vis[j][0] / ROCK_BAND_M) === band) j++;
    const tops = new Map();
    ctx.beginPath();
    for (let k = i; k < j; k++) {
      const [zt, zb, r] = vis[k], [x, y, rp, ink] = r, b0 = lifted(x, y, zb), t0 = lifted(x, y, zt);
      rockSide(b0, t0, rp);
      let list = tops.get(ink); if (!list) tops.set(ink, (list = []));
      list.push(t0[0], t0[1], rp);
    }
    ctx.fillStyle = RR.rockSide; ctx.fill();
    for (const [ink, list] of tops) {
      ctx.beginPath();
      for (let k = 0; k < list.length; k += 3) { ctx.moveTo(list[k] + list[k + 2], list[k + 1]); ctx.arc(list[k], list[k + 1], list[k + 2], 0, Math.PI * 2); }
      ctx.fillStyle = ink; ctx.fill();
    }
    i = j;
  }
}
/** LA BARANDA de una línea, en tramos `[[x, y], …]` con un paral en cada punto: por el canto del talud, sin cruzar los muelles ni el patio
 *  de los ferris. En su otra punta termina contra el muro de piedra. */
export function edgeRails(line) {
  if (line._rails) return line._rails;
  const R = M.rail, ppm = W.PX_PER_M, n = line.pts.length / 2, runs = []; let run = null, last = 0;
  const barred = (x, y) => (W.PUNTA.yard && insidePoly(W.PUNTA.yard.pts, x, y)) || (W.PIERS || []).some((q) => { for (let i = 0; i + 3 < q.pts.length; i += 2) { const ax = q.pts[i], ay = q.pts[i + 1], dx = q.pts[i + 2] - ax, dy = q.pts[i + 3] - ay, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); if (Math.hypot(x - ax - dx * t, y - ay - dy * t) < q.w / 2 + 3) return true; } return false; });
  for (let k = 0; k < n; k++) {
    const e = riprapAt(line, k), tail = k === n - 1; let x = line.pts[k * 2] + e.nx * R.insideM * ppm, y = line.pts[k * 2 + 1] + e.ny * R.insideM * ppm;
    // en la punta de un malecón la baranda sigue SU círculo, con el tubo doblado: un tramo corto en cada punto y el paral donde toca
    const h = (W.PUNTA.heads || []).find((h) => Math.hypot(line.pts[k * 2] - h.x, line.pts[k * 2 + 1] - h.y) < h.r + 0.05);
    if (h) { const dx = line.pts[k * 2] - h.x, dy = line.pts[k * 2 + 1] - h.y, q = (h.r - R.insideM * ppm) / (Math.hypot(dx, dy) || 1); x = h.x + dx * q; y = h.y + dy * q; }
    if (e.mode === "wall" || barred(line.pts[k * 2] + e.nx * 2.5 * ppm, line.pts[k * 2 + 1] + e.ny * 2.5 * ppm)) { run = null; continue; }
    if (!run) { runs.push((run = [[x, y]])); last = 0; continue; }
    if (h) { const [a, b] = run[run.length - 1]; last += Math.hypot(x - a, y - b); const post = last >= R.postEveryM * ppm; run.push([x, y, !post]); if (post) last = 0; continue; }
    // el tubo dobla con el canto: un punto donde la recta se le separaría, y el paral cada tanto o en la esquina
    const [px, py] = run[run.length - 1], d = Math.hypot(x - px, y - py); if (d < 0.6 && !tail) continue;
    const nx = k + 1 < n ? riprapAt(line, k + 1) : e, corner = Math.abs(e.nx * nx.ny - e.ny * nx.nx) > 0.45, X = k + 1 < n ? line.pts[k * 2 + 2] + nx.nx * R.insideM * ppm : x, Y = k + 1 < n ? line.pts[k * 2 + 3] + nx.ny * R.insideM * ppm : y;
    const bend = Math.abs((x - px) * (Y - py) - (y - py) * (X - px)) / (Math.hypot(X - px, Y - py) || 1) > 0.12, post = last + d >= R.postEveryM * ppm || corner || tail;
    if (post || bend) { run.push([x, y, !post]); last = post ? 0 : last + d; }
  }
  return (line._rails = runs.filter((r) => r.length > 1));
}
function paintRails(line, view) {
  const R = M.rail, ppm = W.PX_PER_M, sh = sunShadow(R.heightM), out = (x, y) => x < view.x0 - 30 || x > view.x1 + 30 || y < view.y0 - 30 || y > view.y1 + 30;
  if (asTexture()) return;
  const tubes = new Path2D(), posts = new Path2D(), shade = new Path2D();
  for (const run of edgeRails(line)) for (let i = 0; i < run.length; i++) {
    const [x, y] = run[i]; if (out(x, y)) continue;
    if (!run[i][2]) { shade.moveTo(x, y); shade.lineTo(x + sh.dx, y + sh.dy); const t = lifted(x, y, R.heightM); posts.moveTo(x, y); posts.lineTo(t[0], t[1]); }
    if (!i) continue; const [px, py] = run[i - 1];
    for (const h of [R.heightM, R.heightM * R.midK]) { const a = lifted(px, py, h), b = lifted(x, y, h); tubes.moveTo(a[0], a[1]); tubes.lineTo(b[0], b[1]); }
    shade.moveTo(px + sh.dx, py + sh.dy); shade.lineTo(x + sh.dx, y + sh.dy);
  }
  ctx.save(); ctx.lineCap = "round"; if (sh.alpha > 0) { ctx.globalAlpha = sh.alpha * 0.5; ctx.strokeStyle = RR.shadow; ctx.lineWidth = 0.8; ctx.stroke(shade); ctx.globalAlpha = 1; }
  ctx.strokeStyle = R.post; ctx.lineWidth = Math.max(0.9, R.postM * ppm * 1.8); ctx.stroke(posts); ctx.strokeStyle = R.ink; ctx.lineWidth = Math.max(0.8, R.tubeM * ppm * 1.8); ctx.stroke(tubes); ctx.restore();
}
// LA PLAZOLETA DEL FARO (`domain/faro.js`): la concha de adoquín con su orla ocre, el aro ocre alrededor de la torre y las franjas rojas
// paralelas del lado del mar. Se recorta al piso de la explanada, así nunca se monta en la acera ni en las piedras
let faroPlaza = null;
function plazaOf() {
  const f = W.landmarkById("faro"); if (!f) return null;
  if (faroPlaza?.x === f.x && faroPlaza.y === f.y) return faroPlaza;
  const Q = FAROL.plaza, ppm = W.PX_PER_M, c = Math.cos(DOOR_ANG), s = Math.sin(DOOR_ANG), at = (u, v) => [f.x + (u * c - v * s) * ppm, f.y + (u * s + v * c) * ppm];
  const path = new Path2D();
  for (const [k, ...n] of plazaPath) { const p = []; for (let i = 0; i < n.length; i += 2) p.push(...at(n[i], n[i + 1])); path[{ M: "moveTo", L: "lineTo", Q: "quadraticCurveTo", C: "bezierCurveTo" }[k]](...p); }
  path.closePath();
  const stripes = new Path2D();
  const { n, everyM, insetM, arcM } = Q.stripes;
  for (let i = 0; i < n; i++) { const v = (i - (n - 1) / 2) * everyM, u = insetM - arcM[0] * Math.sqrt(1 - (v / arcM[1]) ** 2), d = Q.stripeLenM, w = Q.stripeWM / 2, a = [[u, v - w], [u, v + w], [u + d, v + w], [u + d, v - w]].map((p) => at(...p)); a.forEach((p, i) => stripes[i ? "lineTo" : "moveTo"](...p)); stripes.closePath(); }
  // el adoquín, a mata junta
  const joints = new Path2D(), [L, H] = Q.brickM, R = PLAZA_R;
  for (let v = -R; v <= R; v += H) { joints.moveTo(...at(-R, v)); joints.lineTo(...at(R, v)); }
  for (let v = -R, odd = 0; v < R; v += H, odd ^= 1) for (let u = -R + odd * L / 2; u <= R; u += L) { joints.moveTo(...at(u, v)); joints.lineTo(...at(u, v + H)); }
  const band = (W.MALECON || []).find((B) => B.style === "esplanade");
  return (faroPlaza = { x: f.x, y: f.y, path, stripes, joints, floor: band && flatMultiPath(band.polys?.length ? band.polys : [band.poly]) });
}
function drawFaroPlaza(view) {
  const f = W.landmarkById("faro"), ppm = W.PX_PER_M; if (!f || !seenDisc(view, f.x, f.y, PLAZA_R * ppm)) return;
  const P = plazaOf(), Q = FAROL.plaza, [r0, r1] = Q.ringRM;
  ctx.save(); if (P.floor) ctx.clip(P.floor, "evenodd"); ctx.clip(P.path);
  ctx.fillStyle = Q.brick; ctx.fill(P.path); ctx.fillStyle = Q.stripe; ctx.fill(P.stripes);
  ctx.strokeStyle = Q.border; ctx.lineWidth = Q.borderM * 2 * ppm; ctx.stroke(P.path); if (P.floor) ctx.stroke(P.floor);   // …y contra la acera, donde el abanico se corta
  ctx.lineWidth = (r1 - r0) * ppm; ctx.beginPath(); ctx.arc(f.x, f.y, (r0 + r1) / 2 * ppm, 0, Math.PI * 2); ctx.stroke();
  // las juntas, sólo donde se alcanzan a ver
  if (asTexture() || ctx.getTransform().a > 2.4) { ctx.strokeStyle = Q.joint; ctx.lineWidth = 0.09 * ppm / 2; ctx.stroke(P.joints); }
  ctx.restore();
}
// LAS MANTARRAYAS del malecón (`materials.json → punta.fan`): el contorno en curvas, el ladrillito y la orla oscura
export function mantaOf(f) {
  if (f._manta) return f._manta;
  const ppm = W.PX_PER_M, c = Math.cos(f.ang), s = Math.sin(f.ang), at = (u, v) => [f.x + (u * c - v * s) * ppm, f.y + (u * s + v * c) * ppm], Q = M.fan.pathM, path = new Path2D();
  const [, u0, v0] = Q[0]; path.moveTo(...at(u0, v0));
  for (const [k, ...n] of Q.slice(1)) { const p = []; for (let i = 0; i < n.length; i += 2) p.push(...at(n[i], n[i + 1])); path[k === "Q" ? "quadraticCurveTo" : "bezierCurveTo"](...p); }
  // de vuelta por el otro lado: el mismo camino al revés, en espejo
  for (let i = Q.length - 1; i > 0; i--) { const n = Q[i].slice(1), p = []; for (let j = n.length - 4; j >= 0; j -= 2) p.push(...at(n[j], -n[j + 1])); p.push(...at(Q[i - 1].at(-2), -Q[i - 1].at(-1))); path[Q[i][0] === "Q" ? "quadraticCurveTo" : "bezierCurveTo"](...p); }
  path.closePath(); return (f._manta = path);
}
function paintManta(path, K, x, y, ang) {
  const ppm = W.PX_PER_M, [L, H] = K.brickM; ctx.save(); ctx.clip(path); ctx.fillStyle = K.ink; ctx.fill(path);
  if (asTexture() || ctx.getTransform().a > 2.4) {
    path._joints ??= (() => { const P = new Path2D(), c = Math.cos(ang), s = Math.sin(ang), at = (u, v) => [x + (u * c - v * s) * ppm, y + (u * s + v * c) * ppm], R = 14; for (let u = -R; u <= R; u += H) { P.moveTo(...at(u, -R)); P.lineTo(...at(u, R)); } for (let u = -R, odd = 0; u < R; u += H, odd ^= 1) for (let v = -R + odd * L / 2; v <= R; v += L) { P.moveTo(...at(u, v)); P.lineTo(...at(u + H, v)); } return P; })();
    ctx.strokeStyle = K.joint; ctx.lineWidth = 0.035 * ppm; ctx.stroke(path._joints);
  }
  ctx.strokeStyle = K.border; ctx.lineWidth = K.borderM * 2 * ppm; ctx.stroke(path); ctx.restore();
}
// los tres reflectores del pie: lo que riegan en el piso (la pared la baña `three/faroWash.js`)
registerLampSource((view) => {
  const f = W.landmarkById("faro"), B = FAROL.base, U = B.wash, ppm = W.PX_PER_M, night = nightLevel(); if (!f || night <= 0.001 || !seenDisc(view, f.x, f.y, 12 * ppm)) return [];
  return B.spotsDeg.map((d) => { const a = DOOR_ANG + d * RAD, r = (B.rM + 0.45) * ppm; return { x: f.x + Math.cos(a) * r, y: f.y + Math.sin(a) * r, r: U.floorM * ppm, heightM: 0.8, rgb: U.rgb, intensity: U.floorK * night / lightLevel(), soft: true }; });
});
// LOS ADORNOS DE LA EXPLANADA, dibujados con luz: una tira a lo largo de cada contorno y lo que riega alrededor (`domain/faroLights.js`)
const LIT = FAROL.lights, adorned = () => [...(W.PUNTA?.fans || []).map((f) => ({ o: f, key: "faro:tira:manta", ring: () => fanOutline(M.fan), mid: 5 })), ...(W.PUNTA?.waves || []).map((w) => ({ o: w, key: `faro:tira:ola:${w.len}`, ring: () => waveOutline(M.wave, w.len / W.PX_PER_M), mid: 0 }))];
registerLampSource((view) => {
  const night = nightLevel(), G = LIT.glow, ppm = W.PX_PER_M; if (night <= 0.001 || !W.PUNTA?.fans?.length) return [];
  return adorned().map(({ o, mid }) => ({ x: o.x + Math.cos(o.ang) * mid * ppm, y: o.y + Math.sin(o.ang) * mid * ppm, r: G.rM * ppm, heightM: G.heightM, rgb: G.rgb, intensity: G.k * night / lightLevel(), soft: true })).filter((l) => seenDisc(view, l.x, l.y, l.r));
});
function drawFaroStrips(view) {
  if (nightLevel() <= 0.05 || asTexture()) return;
  const S = LIT.strip, ppm = W.PX_PER_M, HOME = { p: [0, 0, 0], f: [1, 0, 0], s: [0, 1, 0], up: [0, 0, 1] };
  for (const { o, key, ring } of adorned()) if (seenDisc(view, o.x, o.y, 15 * ppm)) queueBodyLike({ x: o.x, y: o.y, paint: () => {
    const R = makeRig(ctx, o.x, o.y, o.ang, ppm, state.cam, "cam", BENCH3D.shade, 0.3);
    piece(R, key, HOME, (R) => R.at(0.1, () => { const P = ring(); P.push(P[0]); for (let i = 1; i < P.length; i++) R.glowLine([[...P[i - 1], S.liftM], [...P[i], S.liftM]], S.widthM, S.ink); }));
    R.flush();
  } });
}
// DE NOCHE EL ÁRBOL GIGANTE se baña de verde y LA PISCINA se enciende celeste desde adentro, como en la foto
registerLampSource((view) => {
  const f = W.landmarkById("faro"), night = nightLevel(), ppm = W.PX_PER_M; if (!f || night <= 0.001) return [];
  const out = [], k = night / lightLevel(), c = Math.cos(DOOR_ANG), s = Math.sin(DOOR_ANG);
  for (const T of FAROL.grounds.domes) if (T.night) { const [u, v] = T.at, x = f.x + (u * c - v * s) * ppm, y = f.y + (u * s + v * c) * ppm; if (seenDisc(view, x, y, 14 * ppm)) out.push({ x, y, r: T.rM * 1.35 * ppm, heightM: T.hM + 1, rgb: T.night.rgb, intensity: T.night.k * k, soft: true }); }
  const G = WATER.ink.pool.night, step = G.everyM * ppm;
  for (const p of pools()) { if (p.tank || p.x1 < view.x0 || p.x0 > view.x1 || p.y1 < view.y0 || p.y0 > view.y1) continue;
    p.glow ??= (() => { const L = []; for (let y = p.y0 + step / 2; y < p.y1 + step / 2; y += step) for (let x = p.x0 + step / 2; x < p.x1 + step / 2; x += step) if (poolAt(x, y) === p) L.push([x, y]); return L; })();
    for (const [x, y] of p.glow) out.push({ x, y, r: G.reachM * ppm, heightM: G.heightM, rgb: G.rgb, intensity: G.k * k, soft: true }); }
  return out;
});
// DE NOCHE, adentro del fuste alumbra un bombillo que acompaña a quien sube
registerLampSource(() => {
  const w = state.parkWalk, z = w && parkWalkFeet(), G = FAROL.light; if (!w || nightLevel() <= 0.001 || !insideFaro(w.actor, z)) return [];
  const f = W.landmarkById("faro"); return [{ x: f.x, y: f.y, r: G.rM * W.PX_PER_M, heightM: z - W.groundZAt(f.x, f.y) + G.upM, rgb: G.rgb, intensity: G.k * nightLevel() / lightLevel(), soft: true }];
});
const ROCK_BAND_M = 0.12;   // el grueso de una capa: menos que la piedra más chica, para que no se note
// el costado de una piedra —el trazo redondo de su pie a su copa— como RELLENO: el disco del pie y el
// rectángulo hasta la copa (la copa misma tapa el otro extremo). Todo con el MISMO giro que `arc`, o en
// un relleno `nonzero` lo que se monta con giros contrarios abre un hueco.
function rockSide(b, t, r) {
  ctx.moveTo(b[0] + r, b[1]); ctx.arc(b[0], b[1], r, 0, Math.PI * 2);
  const dx = t[0] - b[0], dy = t[1] - b[1], L = Math.hypot(dx, dy);
  if (L < 0.01) return;
  const nx = -dy / L * r, ny = dx / L * r;
  // b-n → t-n → t+n → b+n gira como `arc` (horario en pantalla)
  ctx.moveTo(b[0] - nx, b[1] - ny); ctx.lineTo(t[0] - nx, t[1] - ny); ctx.lineTo(t[0] + nx, t[1] + ny); ctx.lineTo(b[0] + nx, b[1] + ny);
}

// EL TOLDO Y LA PÉRGOLA: techo, no edificio. El toldo es lona con sus limatesas del
// borde al centro; la pérgola, viguetas a lo ancho sobre el piso que deja ver.
function paintRoof(rf, ppm) {
  const R = M.roofs, path = shape(rf), a = rf._aabb, cx = (a.x0 + a.x1) / 2, cy = (a.y0 + a.y1) / 2;
  ctx.save(); ctx.translate(3, 4); ctx.fillStyle = R.shadow; ctx.fill(path); ctx.restore();
  if (rf.kind === "pergola") {
    ctx.save(); ctx.clip(path);
    ctx.fillStyle = R.pergola; ctx.fill(path);
    ctx.strokeStyle = R.pergolaBeam; ctx.lineWidth = 0.35 * ppm;
    const step = R.beamEveryM * ppm;
    ctx.beginPath();
    for (let k = a.x0 + a.y0 - a.y1; k < a.x1; k += step) { ctx.moveTo(k, a.y0); ctx.lineTo(k + (a.y1 - a.y0), a.y1); }
    ctx.stroke(); ctx.restore();
    return;
  }
  ctx.fillStyle = R.canopy; ctx.fill(path);
  ctx.strokeStyle = R.canopyRidge; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < rf.pts.length; i += 2) { ctx.moveTo(rf.pts[i], rf.pts[i + 1]); ctx.lineTo(cx, cy); }
  ctx.stroke();
  ctx.strokeStyle = R.canopyEdge; ctx.lineWidth = 1.6; ctx.stroke(path);
}

// LAS PIEZAS DEL BALNEARIO, desde arriba: sombrilla, camas de sol, flotador, tobogán, barco.
function paintFun(f, ppm, t) {
  const F = M.fun;
  if (f.kind === "slide") {
    if (!f._path) f._path = flatPath(f.pts, false);
    const w = F.slideM * ppm, tw = F.slideTowerM * ppm;
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.save(); ctx.translate(3, 4); ctx.strokeStyle = F.shadow; ctx.lineWidth = w; ctx.stroke(f._path); ctx.restore();
    ctx.strokeStyle = f.color; ctx.lineWidth = w; ctx.stroke(f._path);
    ctx.strokeStyle = F.slideRail; ctx.lineWidth = w * 0.3; ctx.stroke(f._path);
    ctx.fillStyle = F.slideTower; ctx.fillRect(f.pts[0] - tw / 2, f.pts[1] - tw / 2, tw, tw);
    ctx.strokeStyle = f.color; ctx.lineWidth = 2; ctx.strokeRect(f.pts[0] - tw / 2, f.pts[1] - tw / 2, tw, tw);
    return;
  }
  ctx.save(); ctx.translate(f.x, f.y);
  if (f.kind === "umbrella") {
    // la sombrilla en 3D: su sombra al sol, el palo y la copa arriba, a `fun._3d.umbrellaM`
    const r = F.umbrellaM * ppm / 2, H = F._3d.umbrellaM, sh = sunShadow(H), top = parallaxOffset(state.cam, f.x, f.y, H, ppm);
    ctx.fillStyle = F.shadow; ctx.beginPath(); ctx.arc(sh.dx, sh.dy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = F._3d.pole; ctx.lineWidth = 0.12 * ppm; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(top.dx, top.dy); ctx.stroke();
    ctx.translate(top.dx, top.dy);
    ctx.fillStyle = f.color; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = F.umbrellaRib; ctx.lineWidth = 1; ctx.beginPath();
    for (let k = 0; k < F.umbrellaRibs; k++) { const a = k * Math.PI * 2 / F.umbrellaRibs; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.stroke();
    ctx.fillStyle = F.umbrellaTip; ctx.beginPath(); ctx.arc(0, 0, r * 0.14, 0, Math.PI * 2); ctx.fill();
  } else if (f.kind === "loungers") {
    // dos tumbonas en 3D (`fun._3d`): bastidor bajo y respaldo levantado con el cojín de su color
    const [lM, wM] = F.loungerM, w = wM * ppm;
    ctx.restore();
    for (const side of [-1, 1]) drawLounger3d(f.x + side * w * 0.75, f.y, -Math.PI / 2, lM, wM, { frame: F.lounger, side: F._3d.loungerSide, pad: f.color }, { ...BENCH3D, seatM: F._3d.seatM, backM: F._3d.backM });
    return;
  } else if (f.kind === "float") {
    const r = F.floatM * ppm / 2, bob = F.floatBobM * ppm, ph = f.x * 0.013 + f.y * 0.007;
    ctx.translate(Math.sin(t * F.floatSpeed + ph) * bob, Math.cos(t * F.floatSpeed * 0.8 + ph) * bob);
    ctx.strokeStyle = f.color; ctx.lineWidth = r * (1 - F.floatHole) * 1.3;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2); ctx.stroke();
  } else if (f.kind === "ship") {
    const S = F.ship, L = S.lengthM * ppm, B = S.beamM * ppm;
    ctx.rotate(-0.5);
    ctx.fillStyle = F.shadow; ctx.beginPath(); ctx.ellipse(3, 4, L / 2, B / 2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = S.hull; ctx.beginPath(); ctx.moveTo(L / 2, 0); ctx.quadraticCurveTo(L * 0.2, -B * 0.62, -L / 2, -B * 0.38); ctx.lineTo(-L / 2, B * 0.38); ctx.quadraticCurveTo(L * 0.2, B * 0.62, L / 2, 0); ctx.fill();
    ctx.fillStyle = S.deck; ctx.beginPath(); ctx.ellipse(-L * 0.04, 0, L * 0.36, B * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    for (const mx of [-L * 0.18, L * 0.12]) {
      ctx.fillStyle = S.sail; ctx.fillRect(mx - 1.5, -B * 0.52, 3, B * 1.04);
      ctx.fillStyle = S.mast; ctx.beginPath(); ctx.arc(mx, 0, 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = S.flag; ctx.fillRect(-L * 0.46, -2.5, 7, 5);
  }
  ctx.restore();
}

// EL PARQUE DEL MUELLERO. Las piedras son puntos a lo largo de una curva; el
// esqueleto de ballena, un espinazo con costillas hacia la calle.
function stonesAlong(pts, step, r, ink) {
  ctx.fillStyle = ink;
  let run = step / 2;
  for (let k = 0; k + 3 < pts.length; k += 2) {
    const ax = pts[k], ay = pts[k + 1], bx = pts[k + 2], by = pts[k + 3], L = Math.hypot(bx - ax, by - ay);
    for (let d = run; d < L; d += step) { ctx.beginPath(); ctx.arc(ax + (bx - ax) * d / L, ay + (by - ay) * d / L, r, 0, Math.PI * 2); ctx.fill(); }
    run = (run - L) % step; if (run < 0) run += step;
  }
}
function arcPts(x, y, r, a0, a1, n = 24) { const out = []; for (let k = 0; k <= n; k++) { const a = a0 + (a1 - a0) * k / n; out.push(x + Math.cos(a) * r, y + Math.sin(a) * r); } return out; }
// UNA BANCA FUERA DE LA VISTA NO SE DIBUJA. Las medialunas y los abanicos se recorrían enteros cada
// cuadro —ochenta bancas, cada una con su sombra y su cuerpo en la cola de `flushBodies`— aunque en
// pantalla hubiera cuatro. El margen cubre lo que la sombra y el pinhole corren una banca.
const BLOCK_MARGIN_PX = 80;
const inViewPt = (v, x, y, m) => x > v.x0 - m && x < v.x1 + m && y > v.y0 - m && y < v.y1 + m;

// EL CONJUNTO SE PINTA POR PIEZAS, NO ENTERO. `W.PUNTA` mide 10 000 x 1 400 px —todo el frente, del
// Faro al Parque Marino— y `drawPunta` sólo preguntaba UNA vez si esa caja tocaba la vista: con ver
// una esquina se pintaba el conjunto completo, la Concha incluida a tres mil píxeles. Medido con la
// CPU frenada 4×, en la feria eran ~4 ms por cuadro de piezas fuera de pantalla. Cada pieza se pregunta
// por su propia caja (cacheada en `_box`), con `PIECE_MARGIN_PX` para lo que la sombra y la altura
// corren fuera de ella.
const PIECE_MARGIN_PX = 120;
function boxOf(o, pts) {
  if (o._box) return o._box;
  if (!pts || !pts.length) return (o._box = { x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity });   // sin puntos: siempre a la vista
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i + 1 < pts.length; i += 2) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); }
  return (o._box = { x0, y0, x1, y1 });
}
const seenBox = (v, b, m = PIECE_MARGIN_PX) => b.x1 > v.x0 - m && b.x0 < v.x1 + m && b.y1 > v.y0 - m && b.y0 < v.y1 + m;
const seenPts = (v, o, pts, m) => seenBox(v, boxOf(o, pts), m);
const seenDisc = (v, x, y, r, m = PIECE_MARGIN_PX) => inViewPt(v, x, y, r + m);

function paintMuellero(Q, ppm, view = null) {
  const C = M.muellero, stoneR = C.stoneM * ppm / 2, stoneStep = C.stoneEveryM * ppm;
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  const near = (x, y, r) => !view || seenDisc(view, x, y, r);
  if (Q.plaza && near(Q.plaza.x, Q.plaza.y, Q.plaza.r)) { const p = Q.plaza; ctx.fillStyle = C.plaza; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, p.ang - Math.PI / 2, p.ang + Math.PI / 2); ctx.closePath(); ctx.fill(); }
  for (const c of Q.circles) {
    if (!near(c.x, c.y, c.r)) continue;
    if (c.kind === "boulder") { ctx.fillStyle = C.boulder; ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2); ctx.fill(); continue; }
    stonesAlong(arcPts(c.x, c.y, c.r, 0, Math.PI * 2, 40), stoneStep, stoneR, C.stone);
  }
  for (const a of Q.arcs) {
    if (!near(a.x, a.y, a.r)) continue;
    const a0 = a.ang + a.a0 * RAD, a1 = a.ang + a.a1 * RAD;
    if (a.planter) { ctx.fillStyle = C.planter; ctx.beginPath(); ctx.arc(a.x, a.y, a.r, a0, a1); ctx.closePath(); ctx.fill(); }
    stonesAlong(arcPts(a.x, a.y, a.r, a0, a1), stoneStep, stoneR, C.stone);
  }
  // la banca corrida y la pérgola, con su altura (`muellero._3d`): la banca su cuerpo hasta la tapa, la
  // pérgola sus postes y la viga arriba
  const C3 = C._3d;
  for (const b of Q.benches) {
    if (view && !seenPts(view, b, b.pts)) continue;
    if (b.kind === "pergola") drawRaisedStroke3d(b.pts, b.w, C3.pergolaM, { top: C.pergola, side: C3.pergolaSide, shadow: C.shadow }, { everyM: C3.postEveryM, wM: C3.postWM });
    else drawRaisedStroke3d(b.pts, b.w, C3.benchM, { top: C.bench, side: C3.benchSide, shadow: C.shadow });
  }
  // los esqueletos de ballena: costillas primero (con su sombra), el espinazo encima
  for (const w of Q.whales) {
    if (view && !seenPts(view, w, w.pts)) continue;
    if (!w._ribs) {
      const ribs = [], [sx, sy] = w.toStreet; let run = 0;
      for (let k = 0; k + 3 < w.pts.length; k += 2) {
        const ax = w.pts[k], ay = w.pts[k + 1], bx = w.pts[k + 2], by = w.pts[k + 3], L = Math.hypot(bx - ax, by - ay) || 1;
        let nx = -(by - ay) / L, ny = (bx - ax) / L; if (nx * sx + ny * sy < 0) { nx = -nx; ny = -ny; }
        for (let d = run; d < L; d += Q.ribEveryPx) { const x = ax + (bx - ax) * d / L, y = ay + (by - ay) * d / L; ribs.push([x, y, x + nx * Q.ribPx, y + ny * Q.ribPx]); }
        run = (run - L) % Q.ribEveryPx; if (run < 0) run += Q.ribEveryPx;
      }
      w._ribs = ribs; w._path = flatPath(w.pts, false);
    }
    // LA BALLENA ES UNA BANCA: costillas y espinazo con su altura (`_3d.benchM`), la sombra al sol en el
    // piso y el cuerpo con los cuerpos —de lo bajo a lo alto, las costillas y después el espinazo—
    const H = C3.benchM, sh = sunShadow(H);
    if (sh.alpha > 0) {
      ctx.save(); ctx.globalAlpha = sh.alpha; ctx.translate(sh.dx, sh.dy);
      ctx.lineWidth = C.ribM * ppm; ctx.strokeStyle = C.ribShadow; ctx.beginPath(); for (const [x0, y0, x1, y1] of w._ribs) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); } ctx.stroke();
      ctx.lineWidth = C.spineM * ppm; ctx.strokeStyle = C.shadow; ctx.stroke(w._path);
      ctx.restore();
    }
    const ribs = w._ribs;
    queueBodyLike({ x: w.pts[0], y: w.pts[1], paint: () => {
      const up = (x, y, z) => { const o = parallaxOffset(state.cam, x, y, z, ppm); return [x + o.dx, y + o.dy]; };
      const pass = (z, ink, wM, withSpine) => {
        ctx.lineCap = "round"; ctx.strokeStyle = ink; ctx.lineWidth = C.ribM * ppm; ctx.beginPath();
        for (const [x0, y0, x1, y1] of ribs) { const a = up(x0, y0, z), b = up(x1, y1, z); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
        ctx.stroke();
        if (!withSpine) return;
        ctx.lineWidth = wM; ctx.beginPath();
        for (let k = 0; k + 1 < w.pts.length; k += 2) { const q = up(w.pts[k], w.pts[k + 1], z); k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }
        ctx.stroke();
      };
      for (const f of [0, 0.5]) pass(H * f, C3.ribSide, C.spineM * ppm, true);
      pass(H, C.rib, 0, false);
      ctx.strokeStyle = C.spine; ctx.lineWidth = C.spineM * ppm; ctx.beginPath();
      for (let k = 0; k + 1 < w.pts.length; k += 2) { const q = up(w.pts[k], w.pts[k + 1], H); k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }
      ctx.stroke();
    } });
  }
  // las bancas de las medialunas: bloques blancos en su arco, girados con él
  for (const q of Q.pancitas) for (const [x, y, a] of q.benches || []) {
    if (view && !inViewPt(view, x, y, BLOCK_MARGIN_PX)) continue;   // fuera de la vista no se encola nada
    drawBlock3d(x, y, a, C.benchM[0], C.benchM[1], C3.benchM, { top: C.bench, side: C3.benchSide }, BENCH3D);
  }
}

// LOS MONUMENTOS, desde arriba y girados con la calle: local +y es hacia el mar.
// ── LO QUE SE LEVANTA DE LOS MONUMENTOS ──
// `lift(h)`: cuánto se corre algo a `h` metros, con el mismo pinhole que los edificios, ya en el marco
// girado del monumento. Las letras y las hojas de la Concha se pintan con los cuerpos (`bodies.js`),
// después de la gente: están en el aire, y lo que camina debajo queda debajo.
function liftOf(mo, ppm) {
  const ca = Math.cos(-(mo.ang || 0)), sa = Math.sin(-(mo.ang || 0));
  return (h) => {
    if (!h) return [0, 0];
    const o = parallaxOffset(state.cam, mo.x, mo.y, h, ppm);
    return [o.dx * ca - o.dy * sa, o.dx * sa + o.dy * ca];
  };
}

// la fila de letras en arco. `part`: "base" pinta sólo la losa de concreto, "glyphs" sólo las letras,
// y sin él las dos (la sombra la pide entera, de un color). Las letras se SIENTAN en la losa: su pie
// cae `seatK` de su alto dentro de la banda gris, no flotan centradas sobre ella.
function letterGeom(mo, C, ppm) {
  const text = mo.text || "", n = text.length, step = C.stepM * ppm, H = C.heightM * ppm, half = (n - 1) * step / 2, sag = step * 1.1;
  const yAt = (u) => (1 - (2 * u - 1) ** 2) * sag * 0.52 - sag * 0.12;
  return { text, n, step, H, half, sag, yAt };
}
function paintLetterRow(mo, C, ppm, base, ink, part) {
  const { text, n, step, H, half, sag, yAt } = letterGeom(mo, C, ppm), bw = H * (C.baseK || 0.5);
  if (part !== "glyphs") {
    ctx.strokeStyle = base; ctx.lineWidth = bw; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-half - step * 0.6, -sag * 0.2); ctx.quadraticCurveTo(0, sag, half + step * 0.6, -sag * 0.2); ctx.stroke();
  }
  if (part === "base") return;
  ctx.font = `${H.toFixed(1)}px '${C.font}', sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  const foot = bw * (C.seatK ?? 0);
  for (let i = 0; i < n; i++) {
    const u = n > 1 ? i / (n - 1) : 0.5;
    ctx.fillStyle = typeof ink === "string" ? ink : ink[i % ink.length];
    ctx.fillText(text[i], -half + i * step, yAt(u) + foot);
  }
}

// LAS LETRAS DE PUNTARENAS, de cuerpo entero y POSADAS: primero la losa gris (baja, `baseLiftM`),
// después cada letra sube de la losa a `liftM` —el canto oscuro repetido y la cara de color arriba—,
// con el pie metido en la banda, así la losa las sostiene en vez de asomarse por debajo.
function paintLettersRaised(mo, C, ppm) {
  const lift = liftOf(mo, ppm), b0 = C.baseLiftM || 0, steps = Math.max(2, Math.round((C.liftM - b0) * C.extrudePerM));
  ctx.save(); ctx.translate(mo.x, mo.y); ctx.rotate(mo.ang);
  const bs = Math.max(1, Math.round(b0 * C.extrudePerM));
  for (let k = 0; k < bs; k++) { const o = lift(b0 * k / bs); ctx.save(); ctx.translate(o[0], o[1]); paintLetterRow(mo, C, ppm, C.baseEdge, null, "base"); ctx.restore(); }
  { const o = lift(b0); ctx.save(); ctx.translate(o[0], o[1]); paintLetterRow(mo, C, ppm, C.base, null, "base"); ctx.restore(); }
  for (let k = 0; k < steps; k++) {
    const o = lift(b0 + (C.liftM - b0) * k / steps);
    ctx.save(); ctx.translate(o[0], o[1]); paintLetterRow(mo, C, ppm, null, C.side, "glyphs"); ctx.restore();
  }
  const top = lift(C.liftM);
  ctx.translate(top[0], top[1]);
  paintLetterRow(mo, C, ppm, null, C.inks, "glyphs");
  ctx.restore();
}

// LAS GRADAS Y EL ESCENARIO DE LA CONCHA, en 3D sobre el aparejo (`rig3d.js`, metros, marco del
// monumento: +v hacia el mar). Cada grada es un anillo un escalón más alto que el de adentro: su
// CONTRAHUELLA (la pared que mira al escenario), su huella arriba y sus dos cantos en las puntas; atrás
// de la última, el muro. El escenario es una media luna con su costado curvo, su frente recto y los
// escalones blancos en la tapa.
function shellForm(Rg, Rm, C) {
  const t0 = Rm * 0.62, step = Rm * 0.34 / C.tiers, a0 = Math.PI * 1.02, a1 = Math.PI * 1.98, N = 28;
  const arc = (r, z, from, to, cx = 0, cy = 0) => Array.from({ length: N + 1 }, (_, i) => {
    const a = from + (to - from) * i / N; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z];
  });
  for (let k = 1; k <= C.tiers; k++) {
    const r0 = t0 + step * (k - 1), r1 = t0 + step * k, zl = C.tierRiseM * (k - 1), zh = C.tierRiseM * k;
    Rg.at(zh - 0.002, () => {
      Rg.poly([...arc(r0, zl, a0, a1), ...arc(r0, zh, a1, a0)], C.riser);
      for (const a of [a0, a1]) {
        const c = Math.cos(a), s = Math.sin(a);
        Rg.poly([[c * r0, s * r0, 0], [c * r1, s * r1, 0], [c * r1, s * r1, zh], [c * r0, s * r0, zh]], C.riser);
      }
    });
    Rg.at(zh, () => {
      Rg.poly([...arc(r1, zh, a0, a1), ...arc(r0, zh, a1, a0)], C.tier);
      if (!Rg.shadow) Rg.line(arc(r0, zh, a0, a1), 0.1, C.tierEdge);
    });
  }
  const rN = t0 + step * C.tiers, zN = C.tierRiseM * C.tiers;
  Rg.at(zN - 0.003, () => Rg.poly([...arc(rN, 0, a0, a1), ...arc(rN, zN, a1, a0)], C.riser));
  // el escenario CALZA con el aro amarillo de la plaza: mismo centro y mismo radio (0,9 del pie de las
  // gradas, que es como se traza el aro en el suelo), así los dos forman un solo círculo
  const cy = 0, sr = Rm * 0.62 * 0.9, zs = C.stageM;
  Rg.at(zs - 0.002, () => {
    Rg.poly([...arc(sr, 0, 0, Math.PI, 0, cy), ...arc(sr, zs, Math.PI, 0, 0, cy)], C.stageSide);
    Rg.poly([[-sr, cy, 0], [sr, cy, 0], [sr, cy, zs], [-sr, cy, zs]], C.stageSide);
  });
  Rg.at(zs, () => {
    Rg.poly(arc(sr, zs, 0, Math.PI, 0, cy), C.stage);
    if (Rg.shadow) return;
    for (const f of [0.82, 0.66]) Rg.line(arc(sr * f, zs + 0.01, 0.08, Math.PI - 0.08, 0, cy), 0.28, C.stageStep);
    Rg.line([[-sr, cy, zs + 0.01], [sr, cy, zs + 0.01]], 0.28, C.stageStep);
  });
  shellLeaves(Rg, Rm, C, cy);
}

// LAS HOJAS DE LA CONCHA, según la foto: abanicos turquesa translúcidos que nacen ANGOSTOS sobre un
// pilar corto en el borde de atrás —del lado del mar, a `leafFromK` del radio— y se abren hacia
// adentro y hacia arriba, sobre el escenario, como la concha acústica que son. Cada una apunta al
// centro (las bases no miran todas al mismo lado), se traslapa con las vecinas, y no son iguales:
// las del centro, más grandes (`leafSizeK`). La superficie sube hasta `leafTopM` y se ahueca de lado
// a lado (`leafCupM`); sus nervios salen del pie como los de una concha. En 3D sobre el aparejo.
function shellLeaves(Rg, Rm, C, cy) {
  const n = C.leaves, arc = C.leafArcDeg * RAD, [kSide, kMid] = C.leafSizeK;
  const rb = Rm * C.leafFromK, zb = C.leafBaseM, H = C.leafTopM - zb, cup = C.leafCupM, tipK = 0.75;
  const order = Array.from({ length: n }, (_, k) => k).sort((p, q) => Math.abs(p - (n - 1) / 2) < Math.abs(q - (n - 1) / 2) ? 1 : -1);
  order.forEach((k, idx) => {
    const a = Math.PI / 2 - arc / 2 + arc * k / (n - 1), off = Math.cos(a - Math.PI / 2), size = kSide + (kMid - kSide) * off * off;
    const dx = Math.cos(a), dy = Math.sin(a), tx = -dy, ty = dx;
    const L = Rm * C.leafLen * size, W = Rm * C.leafW * size, bx = dx * rb, by = cy + dy * rb;
    const w = (q) => W * (q <= tipK ? Math.pow(Math.sin(Math.PI / 2 * q / tipK), 0.7) : Math.sqrt(Math.max(0, 1 - ((q - tipK) / (1 - tipK)) ** 2)));
    const pt = (q, t) => {
      const r = -q * L, side = w(q) * t;   // del pie (afuera, del lado del mar) hacia el escenario
      return [bx + dx * r + tx * side, by + dy * r + ty * side, zb + H * Math.sin(q * Math.PI * 0.6) / Math.sin(Math.PI * 0.6) - cup * t * t * q];
    };
    Rg.at(zb, () => Rg.box(bx, by, 0, zb, C.pillarM, C.pillarM, { top: C.pillar, side: C.pillar }, a));
    Rg.at(C.leafTopM + 0.01 * idx, () => {
      const N = 18, rim = [];
      for (let i = 0; i <= N; i++) rim.push(pt(i / N, 1));
      for (let i = N; i >= 0; i--) rim.push(pt(i / N, -1));
      Rg.poly(rim, C.leaf, Rg.shadow ? null : C.leafEdge, 0.12);
      if (Rg.shadow) return;
      // los nervios: del pie al borde, en abanico
      for (const f of [-1, -0.66, -0.33, 0.33, 0.66, 1]) {
        const e = Math.abs(f), q1 = tipK + (1 - tipK) * Math.cos(e * Math.PI / 2), t1 = Math.sign(f) * Math.sin(e * Math.PI / 2) * 0.96;
        Rg.line(Array.from({ length: 7 }, (_, i) => pt(0.04 + (q1 - 0.04) * i / 6, t1 * i / 6)), 0.07, C.vein);
      }
      Rg.line(Array.from({ length: 7 }, (_, i) => pt(0.02 + 0.96 * i / 6, 0)), 0.16, C.rib);
    });
  });
}

function paintMonument(mo, ppm, view = null) {
  const K = M.monuments, C = K[mo.kind];
  if (!C) return;
  // la Concha mide `size` de radio y sus hojas se levantan otro tanto: se pregunta con eso de margen
  if (view && !seenDisc(view, mo.x, mo.y, (mo.size || C.rM * ppm || 0) * 1.6)) return;
  ctx.save(); ctx.translate(mo.x, mo.y); ctx.rotate(mo.ang);
  if (mo.kind === "cannons") {
    // LOS CAÑONES SE LEVANTAN COMO LOS EDIFICIOS NUEVOS: su receta es un cuerpo 2.5D
    // (`world-props.json → bodies.cannons`) y lo pinta la cola de cuerpos, con su sombra.
    ctx.restore();
    const spec = PROPS.bodies.cannons;
    queueBody(bodyAt(spec, mo.x, mo.y, (mo.ang || 0) + (spec.turnDeg || 0) * RAD, "cannons"));
    return;
  }
  if (mo.kind === "shell") {
    // local: +y hacia el mar (la calle detrás de las gradas), el radio total es R
    const R = mo.size || C.rM * ppm;
    // el piso gris que llena el círculo entero de la Concha, gradas y hojas incluidas
    ctx.beginPath(); ctx.arc(0, 0, R * 1.04, 0, Math.PI * 2); ctx.fillStyle = C.floor; ctx.fill(); ctx.strokeStyle = C.floorEdge; ctx.lineWidth = 1.5; ctx.stroke();
    // la plaza de adoquín con su aro amarillo (en el suelo; las gradas y el escenario se levantan en 3D)
    const t0 = R * 0.62;
    ctx.beginPath(); ctx.arc(0, 0, t0, 0, Math.PI * 2); ctx.fillStyle = C.plaza; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, t0 * 0.9, Math.PI * 1.05, Math.PI * 1.95); ctx.strokeStyle = C.ring; ctx.lineWidth = Math.max(1, 0.25 * ppm); ctx.stroke();
    ctx.restore();
    // LAS GRADAS, EL ESCENARIO Y LAS HOJAS EN 3D (`shellForm`): su sombra de una vez, en el suelo; ellos, con los cuerpos
    const Rm = R / ppm, topM = Math.max(C.tierRiseM * C.tiers, C.leafTopM) + 0.5;
    const rig = (g, mode) => { const S = makeRig(g, mo.x, mo.y, mo.ang || 0, ppm, state.cam, mode, C.shade, topM, { leanK: C.leanK ?? 1 }); shellForm(S, Rm, C); S.flush(); return S; };
    const sun = sunShadow(1);
    // la sombra en UN relleno, sin lienzo aparte (`rig3d.js → fillRigShadow`)
    if (sun.alpha > 0) fillRigShadow(ctx, sun.alpha * C.shadowAlpha, C.shade.shadow, (m) => rig(ctx, m));
    queueBodyLike({ x: mo.x, y: mo.y, paint: () => rig(ctx, "cam") });
    return;
  }
  if (mo.kind === "letters") {
    // la plazoleta, en el suelo; las letras se levantan y van con los cuerpos
    if (mo.oval) { mo._ovalP ??= (() => { const P = new Path2D(); P.ellipse(0, 0, mo.oval[0], mo.oval[1], 0, 0, Math.PI * 2); return P; })(); paintManta(mo._ovalP, M.fan, 0, 0, Math.PI / 2); }
    else if (mo.r) { ctx.beginPath(); ctx.arc(0, 0, mo.r, 0, Math.PI * 2); ctx.fillStyle = C.plaza; ctx.fill(); ctx.strokeStyle = C.plazaEdge; ctx.lineWidth = 2; ctx.stroke(); }
    // su sombra en la plazoleta: la misma silueta, corrida por el sol
    const sh = sunShadow(C.liftM), ca = Math.cos(-(mo.ang || 0)), sa = Math.sin(-(mo.ang || 0));
    if (sh.alpha > 0) {
      ctx.save(); ctx.translate(sh.dx * ca - sh.dy * sa, sh.dx * sa + sh.dy * ca); ctx.globalAlpha = sh.alpha;
      paintLetterRow(mo, C, ppm, K.shadow, K.shadow); ctx.restore();
    }
    ctx.restore();
    queueBodyLike({ x: mo.x, y: mo.y, paint: (pp) => paintLettersRaised(mo, C, pp) });
    return;
  }
  ctx.restore();
}

function drawPunta(view, t = 0) {
  const P = W.PUNTA;
  if (!P || !aabbInView(P, view, 40)) return;
  const ppm = W.PX_PER_M;
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  // el verde del Paseo. Se pinta ACÁ y no con los verdes del mundo porque aquéllos van
  // antes que las aguas interiores, y sobre este frente hay agua vieja que lo taparía
  for (const gr of P.greens || []) { if (!seenPts(view, gr, gr.pts)) continue; ctx.fillStyle = MATERIALS.green[gr.type]; ctx.fill(shape(gr)); }
  // el patio de la terminal de ferris: asfalto redondeado y sus toldos
  if (P.yard && seenPts(view, P.yard, P.yard.pts)) {
    const Y = M.yard; ctx.fillStyle = Y.asphalt; ctx.fill(shape(P.yard));
    // LOS TOLDOS SON CUERPOS (`furniture3d.js → drawTent3d`): postes y techo de cuatro faldones
    if (Y.view3d) for (const tn of P.yard.tents) drawTent3d(tn.x, tn.y, tn.s, Y.view3d, Y.tent);
    else for (const tn of P.yard.tents) {
      ctx.fillStyle = Y.tentShadow; ctx.fillRect(tn.x - tn.s / 2 + 3, tn.y - tn.s / 2 + 4, tn.s, tn.s);
      ctx.fillStyle = Y.tent; ctx.fillRect(tn.x - tn.s / 2, tn.y - tn.s / 2, tn.s, tn.s);
      ctx.strokeStyle = Y.tentRidge; ctx.lineWidth = 1; ctx.beginPath();
      ctx.moveTo(tn.x - tn.s / 2, tn.y - tn.s / 2); ctx.lineTo(tn.x + tn.s / 2, tn.y + tn.s / 2); ctx.moveTo(tn.x + tn.s / 2, tn.y - tn.s / 2); ctx.lineTo(tn.x - tn.s / 2, tn.y + tn.s / 2); ctx.stroke();
    }
  }  // los lechos rojos de las medialunas van ANTES de la escollera: la piedra tapa su orilla
  const band = (W.MALECON || []).find((b) => b.id === "punta_parque");
  for (const q of (P.muellero && P.muellero.pancitas) || []) {
    if (!q.bed || q.bed.length < 6 || !seenPts(view, q, q.ring || q.bed)) continue;
    // el parqueo: la acera de la calle que rodea la bahía y el segmento que cuelga de ella, del mismo
    // concreto; encima la lente roja. La bahía y su caño van después de las calles (drawPuntaStreetside)
    if (q.ring) { if (!q._ringP) q._ringP = flatPath(q.ring, true); if (!paintBandFloor("punta_parque", q._ringP, view)) { ctx.fillStyle = MATERIALS.street.acera; ctx.fill(q._ringP); } }
    // el rojo es el de los adornos de la explanada del Faro: el mismo ladrillito y su orla
    if (!q._bed) q._bed = flatPath(q.bed, true);
    q._mid ??= (() => { const b = flatAABB(q.bed); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; })();
    ctx.save(); if (band) ctx.clip(band._floor ??= flatMultiPath(band.polys?.length ? band.polys : [band.poly]), "evenodd");   // nunca fuera del piso
    paintManta(q._bed, M.fan, ...q._mid, (band?.ang || 0) + Math.PI / 2); ctx.restore();
  }
  // la acera que rodea las bahías sueltas (la del Faro), antes de la calle como la del parqueo
  for (const q of P.bays || []) { if (!q.ring || !seenPts(view, q, q.ring)) continue; if (!q._ringP) q._ringP = flatPath(q.ring, true); if (!paintEsplanade(q._ringP)) { ctx.fillStyle = MATERIALS.street.acera; ctx.fill(q._ringP); } }
  if (!flatUnseen()) for (const line of P.riprap || []) if (seenPts(view, line, line.pts, RR.slopeWM * W.PX_PER_M + PIECE_MARGIN_PX)) { paintRiprap(line, view); paintRails(line, view); }
  for (const h of P.heads || []) if (seenDisc(view, h.x, h.y, h.r)) drawRoundBench(h.x, h.y, M.head, BENCH3D);


  // el suelo, en el orden en que el mundo lo trae: terreno, deck, malecones…
  for (const g of P.grounds || []) {
    if (!seenPts(view, g, g.pts)) continue;
    const ink = g.use === "deck" ? POOL.deck : (M.ground[g.use] || M.ground.park);
    ctx.fillStyle = ink; ctx.fill(shape(g));
    // `dilate`: el suelo se mete debajo de las calles que lo rodean (que lo tapan), sin cordón propio
    if (g.dilate) { ctx.strokeStyle = ink; ctx.lineWidth = g.dilate * 2; ctx.stroke(g._path); continue; }
    ctx.strokeStyle = M.kerb; ctx.lineWidth = 1.5; ctx.stroke(g._path);
  }
  // los dos pisos: recortados a SU malecón, para que nada se salga a la calle
  drawFaroBeds(view, plazaOf().floor); drawFaroPlaza(view); drawFaroGarden(view); drawPalmIsles(view); drawFaroPlay(view, lastT / 1000); drawFaroStrips(view);
  for (const f of P.fans || []) {
    if (!seenDisc(view, f.x, f.y, 14 * ppm)) continue;
    paintManta(mantaOf(f), M.fan, f.x, f.y, f.ang);
    const c = Math.cos(f.ang), s = Math.sin(f.ang), [u, v] = M.fan.benchAt.map((q) => q * ppm);
    for (const e of [-1, 1]) { const bx = f.x + c * u - s * e * v, by = f.y + s * u + c * e * v; if (inViewPt(view, bx, by, BLOCK_MARGIN_PX)) drawConcreteBench(bx, by, f.ang + e * M.fan.benchDeg * RAD, FAROL.bench, BENCH3D); }
  }
  for (const w of P.waves || []) {
    if (!seenDisc(view, w.x, w.y, w.len || 0)) continue;
    paintManta(wavePath(w, M.wave.outline), M.fan, w.x, w.y, w.ang);
    // sus dos banquitas, una a cada lado, mirando hacia la medialuna
    const c = Math.cos(w.ang), s = Math.sin(w.ang), d = w.len * M.wave.benchAcross, u = w.len * M.wave.benchAlong;
    if (w !== P.waves[FAROL.play.trampoline.wave]) for (const e of [-1, 1]) { const bx = w.x + c * e * u - s * e * d, by = w.y + s * e * u + c * e * d; if (inViewPt(view, bx, by, BLOCK_MARGIN_PX)) drawConcreteBench(bx, by, w.ang, FAROL.bench, BENCH3D); }
  }
  for (const r of P.rotondas || []) {
    if (!seenDisc(view, r.x, r.y, r.r)) continue;
    ctx.strokeStyle = INK; ctx.lineWidth = M.wave.rotondaWidthM * ppm;
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
  }
  // el agua, con el estilo de las piscinas del Parque Marino sobre su forma
  // de verdad: brocal, lámina, la zona honda y la baja, y el brillo que se mueve
  for (const pool of pools()) if (!pool.tank && seenPts(view, pool, pool.pts)) {
    ctx.strokeStyle = POOL.coping; ctx.lineWidth = M.pool.rimWidthM * ppm * 2; ctx.stroke(shape(pool));
    paintPool(pool, view, t);
  }
  ctx.strokeStyle = POOL.coping; ctx.lineWidth = M.pool.wallWidthM * ppm;
  for (const wall of P.walls || []) {
    if (!seenPts(view, wall, wall.pts)) continue;
    if (!wall._path) wall._path = flatPath(wall.pts, false);
    ctx.stroke(wall._path);
  }
  // la isla y lo que flota: van DESPUÉS del agua
  for (const g of P.islands || []) {
    if (!seenPts(view, g, g.pts)) continue;
    ctx.strokeStyle = POOL.coping; ctx.lineWidth = M.pool.rimWidthM * ppm * 2; ctx.stroke(shape(g));
    ctx.fillStyle = M.ground.planter; ctx.fill(g._path);
  }
  for (const pr of P.props || []) {
    if (!inViewPt(view, pr.x, pr.y, PIECE_MARGIN_PX)) continue;
    const s = M.props.cabanaM * ppm;
    ctx.fillStyle = M.props.shadow; ctx.fillRect(pr.x - s / 2 + 2, pr.y - s / 2 + 3, s, s);
    ctx.fillStyle = M.props.cabana; ctx.fillRect(pr.x - s / 2, pr.y - s / 2, s, s);
  }
  // los techos sin paredes y los monumentos van con el suelo, bajo los árboles
  for (const f of P.fun || []) if (inViewPt(view, f.x, f.y, PIECE_MARGIN_PX)) paintFun(f, ppm, t);
  for (const rf of P.roofs || []) if (seenPts(view, rf, rf.pts)) paintRoof(rf, ppm);
  for (const mo of P.monuments || []) paintMonument(mo, ppm, view);
  if (P.muellero) paintMuellero(P.muellero, ppm, view);
  // la hora: UN velo sobre todo el suelo del lugar, en un solo relleno para
  // que donde dos figuras se montan no oscurezca dos veces
  // (el deck y el parqueo van DENTRO de otra figura: sumarlos abriría un hueco
  // donde el sentido de su contorno es el contrario)
  if (!P._all) {
    P._all = new Path2D();
    for (const g of P.grounds || []) if (g.use !== "deck" && g.use !== "parking") P._all.addPath(shape(g));
  }
  ctx.fillStyle = blendPalette(M.sky, "clear").veil;
  ctx.save(); if (asTexture()) ctx.globalCompositeOperation = "source-atop";   // en la textura del suelo no tapa el hueco de las piscinas
  ctx.fill(P._all); ctx.restore();
}

// LOS ARCOS DE ENTRADA, por encima de calles y muelles: el carro pasa por DEBAJO del rótulo. Es la
// misma pieza 3D que el cartel de la feria (`gate3d.js`), con su propia tinta.
function drawPuntaGates(view, t = 0) {
  const P = W.PUNTA;
  sendBeacon(view, t);
  if (!P || !P.gates) return;
  // LAS BANDERAS DEL MUELLE, en 2.5D (`flag3d.js`): asta, paño que vuela con el viento y flamea, su
  // sombra al sol. Cada asta lleva el país que el mundo le emitió (`cruiseFlags.js`).
  const FL = flagSpec("muelle");
  for (const fl of P.flags || []) {
    if (fl.x < view.x0 - 60 || fl.x > view.x1 + 60 || fl.y < view.y0 - 60 || fl.y > view.y1 + 60) continue;
    queueFlag(fl, FL, t, countryCloth(fl.country));
  }
  // LOS ARCOS, EN 3D (`gate3d.js`): postes y tablero con su grosor, el letrero sobre la cara que mira a
  // la cámara y su sombra al sol
  const G = M.gate;
  for (const gate of P.gates) {
    if (gate.x < view.x0 - 200 || gate.x > view.x1 + 200 || gate.y < view.y0 - 200 || gate.y > view.y1 + 200) continue;
    drawGate3d(gate.x, gate.y, gate.ang || 0, gate.w, gate.text, G, { post: G.post, board: G.board, trim: G.trim, ink: G.ink });
  }
}

// La luz sobre los sólidos nace en la vertical de los vidrios. Sólo el
// destello visible en el aire usa el paralaje de la torre y la máscara del techo.
const beaconAngle = seconds => seconds * M.beam.turnsPerSec * 2 * Math.PI;
const beaconHeight = (LANTERN.windows.z[0] + LANTERN.windows.z[1]) / 2;
registerLampSource(view => {
  if (!W.PUNTA?.beams?.length) return [];
  const faro = W.landmarkById("faro"), B = M.beam, r = B.lengthM * W.PX_PER_M;
  if (!faro || faro.x + r < view.x0 || faro.x - r > view.x1 ||
      faro.y + r < view.y0 || faro.y - r > view.y1) return [];
  const night = nightLevel();
  if (night <= 0.001) return [];
  return [{ x: faro.x, y: faro.y, r, heightM: beaconHeight, rgb: B.rgb,
    intensity: B.alpha * night / lightLevel(),
    beacon: { angle: beaconAngle(lastT / 1000), half: B.halfAngleDeg * RAD, fromK: B.landsM / B.lengthM } }];
});

// EL HAZ EN EL AIRE DE LA CÁMARA LIBRE: el mismo giro, como un cono que se suma a la noche (`three/beams.js`). En la
// vista del juego lo pinta el lienzo, abajo.
function sendBeacon(view, t) {
  const SK = sink3d(), faro = W.PUNTA?.beams?.length && !isMixedFrame() && SK?.beam && W.landmarkById("faro");
  const night = faro ? nightLevel() : 0;
  if (night <= 0.001) return;
  const B = M.beam, A = B.air3d, r = B.lengthM * W.PX_PER_M;
  if (faro.x + r < view.x0 || faro.x - r > view.x1 || faro.y + r < view.y0 || faro.y - r > view.y1) return;
  const [cr, cg, cb] = B.rgb, turn = beaconAngle(t);
  for (const a of [turn, turn + Math.PI]) {
    SK.beam({ at: [faro.x, faro.y], a: [faro.x, faro.y, beaconHeight], b: [faro.x + Math.cos(a) * r, faro.y + Math.sin(a) * r, beaconHeight],
      r0: A.lensM, r1: B.lengthM * Math.tan(A.halfAngleDeg * RAD), ink: `rgb(${cr},${cg},${cb})`, k: A.k * night, fade: A.fade });
  }
}

function drawPuntaNight(camera, t, toScreen, night) {
  if (!W.PUNTA?.beams?.length || night <= 0.001) return;
  const faro = W.landmarkById("faro");
  if (!faro) return;
  const { view, zoom } = camera;
  const B = M.beam, ppm = W.PX_PER_M, reach = B.lengthM * ppm, half = B.halfAngleDeg * RAD;
  // El registro del mundo habilita el haz. Su origen es el centro de los vidrios
  // de la torre, levantado con el mismo paralaje y tope que el cuerpo.
  const tower = bodyAt(FARO, faro.x, faro.y, 0, "faro");
  const { dx, dy } = bodyTopOffset(tower, state.cam, ppm);
  const lamp = beaconHeight / tower.zMax;
  const x = tower.x + dx * lamp, y = tower.y + dy * lamp;
  if (x + reach < view.x0 || x - reach > view.x1 || y + reach < view.y0 || y - reach > view.y1) return;
  const [sx, sy] = toScreen(x, y), L = reach * zoom, turn = beaconAngle(t) + (camera.rotation || 0);
  const roof = tower.tiers[tower.tiers.length - 1];
  const roofBase = roof.z0 / tower.zMax;
  const [rx, ry] = toScreen(tower.x + dx * roofBase, tower.y + dy * roofBase);
  const [tx, ty] = toScreen(tower.x + dx, tower.y + dy);
  const outsideRoof = new Path2D();
  outsideRoof.rect(0, 0, camera.viewportWidth, camera.viewportHeight);
  // The beams stay above the darkness layer. The opaque dome occludes them
  // using its own projected outline, including the lip below the eaves.
  outsideRoof.addPath(domeOutline(rx, ry, FAROL.lantern.rM * W.PX_PER_M * zoom + 1, tx - rx, ty - ry));
  ctx.save();
  ctx.clip(outsideRoof, "evenodd");
  ctx.globalCompositeOperation = "lighter";
  paintBeacon(ctx, sx, sy, L, turn, half, B.rgb, B.alpha * night * 0.55);
  paintDiffuseGlow(ctx, sx, sy, B.glowM * ppm * zoom, B.rgb, B.glowAlpha * night);
  ctx.restore();
}

// EL MAR QUE TAPA LA COSTA VIEJA: el MISMO pintor del golfo, recortado. Va justo
// después del suelo base y antes del malecón, como el mar de verdad.
function drawPuntaSea(view, t) {
  const P = W.PUNTA;
  if (!P || !aabbInView(P, view, 900)) return;
  // EL MAR SÓLO DONDE HAY UN PARCHE A LA VISTA. Esto vuelve a pintar el mar ENTERO —oleaje incluido,
  // de lo más caro del suelo— recortado a los parches; el recorte no ahorra el trabajo, así que se
  // pintaba dos veces por cuadro con sólo estar a 900 px del conjunto. Ahora se arma el recorte con los
  // parches que tocan la vista, y si ninguno la toca, no se pinta.
  const rings = (P.seaPatch || []).map((ring, i) => (P._seaRings || (P._seaRings = []))[i] || (P._seaRings[i] = { ring, path: flatPath(ring, true) }));
  const sea = rings.filter((r) => seenPts(view, r, r.ring, 0));
  if (sea.length) {
    const clip = new Path2D(); for (const r of sea) clip.addPath(r.path);
    ctx.save(); ctx.clip(clip, "nonzero"); drawWaterAll(view, t); ctx.restore();
  }
  // la playa —entre lengua y lengua, al frente del Paseo y al norte— va ANTES del malecón,
  // así las lenguas de piedra la tapan donde se montan y no queda rendija de agua entre las dos
  const sands = (P.sands || []).filter((sd) => seenPts(view, sd, sd.pts));
  ctx.fillStyle = weatherColors().sand;
  // el MISMO grano que la playa del mundo, para que no haya dos arenas
  const tex = textureScale(); for (const sd of sands) paintSand(ctx, () => ctx.fill(shape(sd)), () => overlayTexture(ctx, "sand", tex, () => ctx.fill(sd._path)));
}

// LO QUE VA SOBRE LA ACERA DE LA CALLE, pintado DESPUÉS de las calles: la bahía de parqueo en batería
// pegada al asfalto, con la acera de la calle rodeándola y su caño por el canto
function drawPuntaStreetside(view) {
  const P = W.PUNTA;
  if (!P || !P.muellero || !aabbInView(P, view, 400)) return;
  const C = M.muellero;
  // las bahías: la del parqueo del Parque Marino y la del Faro, la misma receta
  for (const q of [...(P.muellero.pancitas || []), ...(P.bays || [])]) {
    if (!q.bay || !seenPts(view, q, q.ring || q.bay)) continue;
    if (!q._bayP) { q._bayP = flatPath(q.bay, true); q._canoP = flatPath(q.cano, false); q._canoClip = flatPath(q.canoClip, true); }
    // el caño de la calle sigue el canto de la bahía, como en cualquier cordón: una banda más oscura
    // trazada antes del asfalto, con topes rectos
    ctx.save(); ctx.clip(q._canoClip); ctx.lineCap = "butt"; ctx.lineJoin = "miter"; ctx.strokeStyle = MATERIALS.street.cano; ctx.lineWidth = 2 * CANO_PX; ctx.stroke(q._canoP); ctx.restore();
    if (q.cover) { q._coverP ??= flatPath(q.cover, true); ctx.fillStyle = M.yard.asphalt; ctx.fill(q._coverP); }   // el patio de la terminal, hasta su recta con la calle
    ctx.fillStyle = MATERIALS.street.asphalt; ctx.fill(q._bayP);
    ctx.strokeStyle = C.stall; ctx.lineWidth = 1.2; ctx.beginPath();
    for (const [x0, y0, x1, y1] of q.stallLines || []) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); }
    ctx.stroke();
  }
}

export { drawPunta, drawPuntaGates, drawPuntaNight, drawPuntaSea, drawPuntaStreetside };
