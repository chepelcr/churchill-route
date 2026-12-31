// EL FARO POR FUERA Y POR DENTRO, en 3D: la base de piedritas, el fuste de cuatro franjas con sus celosías, la puerta de dos hojas,
// el balcón con su baranda, la linterna de ocho lados con su techo, y adentro la escalera de caracol. La forma es de
// `domain/faro.js`; lo que se pisa sale de la misma cuenta (`game/faroWalk.js`). Desde arriba en 2D sigue siendo el cuerpo
// `world-props.json → bodies.faro`.
import { angleOf, doorAngle, FARO, FLOOR_M, innerR, STAIR_RISE, TREAD_OFFSET, towerR, wellTurn } from "../../domain/faro.js";
import { LIGHTHOUSE } from "../../domain/stairLifts.js";
import { rail, liftDeck } from "./stairLifts.js";
import { piece } from "./rigPiece.js";
import { hash01 } from "./primitives.js";

const T = FARO.tower, S = FARO.stairs, L = FARO.lantern, B = FARO.base, I = FARO.inks, TAU = Math.PI * 2, RAD = Math.PI / 180;
const N = 48, HOME = { p: [0, 0, 0], f: [1, 0, 0], s: [0, 1, 0], up: [0, 0, 1] };
const on = (r, a, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
const pick = (list, h) => list[Math.min(list.length - 1, Math.floor(h * list.length))];
const patch = (R, r0, r1, a, b, z0, z1, ink) => R.poly([on(r0, a, z0), on(r0, b, z0), on(r1, b, z1), on(r1, a, z1)], ink);
const flat = (R, r0, r1, a, b, z, ink) => R.poly([on(r0, a, z), on(r1, a, z), on(r1, b, z), on(r0, b, z)], ink);
const step = TAU / N, seg = (i) => (i + 0.5) * step;   // los paños se cuentan desde el centro de la puerta
const jamb = Math.round(doorAngle / step);
const doorway = (i) => i < jamb || i >= N - jamb;
const segA = (i) => i * step, segB = (i) => (i + 1) * step;

function shaft(R) {
  const rows = [0, T.doorHM, ...[...T.bandsK.slice(1), 1].map((k) => k * T.neckM)].sort((a, b) => a - b);
  for (let i = 0; i < N; i++) for (let j = 0; j + 1 < rows.length; j++) {
    const z0 = rows[j], z1 = rows[j + 1]; if (doorway(i) && z1 <= T.doorHM + 0.01) continue;
    const band = T.bandsK.findIndex((k, q) => (z0 + z1) / 2 < (T.bandsK[q + 1] ?? 2) * T.neckM);
    patch(R, towerR(z0), towerR(z1), segA(i), segB(i), z0, z1, band % 2 ? I.white : I.red);
    patch(R, innerR(z0), innerR(z1), segA(i), segB(i), z0, z1, I.inside);
  }
  // el marco de la puerta: el grueso de la pared y su dintel
  for (const e of [-jamb, jamb]) R.poly([on(innerR(0), e * step, 0), on(towerR(0), e * step, 0), on(towerR(T.doorHM), e * step, T.doorHM), on(innerR(T.doorHM), e * step, T.doorHM)], I.redDark);
  for (let i = -jamb; i < jamb; i++) flat(R, innerR(T.doorHM), towerR(T.doorHM), segA(i), segB(i), T.doorHM, I.redDark);
  // la cornisa blanca, que abre hasta el balcón
  for (let i = 0; i < N; i++) {
    const a = segA(i), b = segB(i), g = T.galleryRM;
    patch(R, T.topRM, g - 0.12, a, b, T.neckM, FLOOR_M - T.slabM, I.white); patch(R, g, g, a, b, FLOOR_M - T.slabM, FLOOR_M, I.white); flat(R, g - 0.12, g, a, b, FLOOR_M - T.slabM, I.whiteShade);
    flat(R, L.rM * 0.9, g, a, b, FLOOR_M, I.floorTop);
    patch(R, innerR(T.neckM), innerR(T.neckM), a, b, T.neckM, FLOOR_M, I.inside);
  }
}
function windows(R) {
  for (const deg of T.windowsDeg) for (const z of T.windowsZ) {
    const a = deg * RAD, w = T.windowM[0] / 2, h = T.windowM[1], r = (q) => towerR(q) + 0.03, t = [-Math.sin(a), Math.cos(a)];
    const at = (x, q, out = 0) => { const c = on(r(q) + out, a, q); return [c[0] + t[0] * x, c[1] + t[1] * x, q]; };
    const pane = (x0, x1, q0, q1, ink, out) => R.poly([at(x0, q0, out), at(x1, q0, out), at(x1, q1, out), at(x0, q1, out)], ink);
    pane(-w - 0.09, w + 0.09, z - 0.09, z + h + 0.09, I.frame, 0.01); pane(-w, w, z, z + h, I.glassDark, 0.03);
    for (let i = 1; i < 6; i++) pane(-w, w, z + h * i / 6 - 0.035, z + h * i / 6 + 0.035, I.frame, 0.06);
    pane(-0.03, 0.03, z, z + h, I.frame, 0.07);
  }
}
// LO QUE ALUMBRA POR DENTRO: la claridad de las ventanas y su mancha en los escalones, y las lucecitas del eje de la escalera, una cada
// `everySteps` a la altura de la cabeza, con su resplandor alrededor
function insideLights(R, night) {
  for (const deg of T.windowsDeg) for (const z of T.windowsZ) {
    const a = deg * RAD, w = T.windowM[0] / 2, h = T.windowM[1], t = [-Math.sin(a), Math.cos(a)];
    const c = (x, q, d = 0.02) => { const p = on(innerR(q) - d, a, q); return [p[0] + t[0] * x, p[1] + t[1] * x, q]; };
    R.glowPoly([c(-w, z), c(w, z), c(w, z + h), c(-w, z + h)], night ? I.moonlight : I.daylight);
    for (let i = 1; i < 6; i++) R.poly([c(-w, z + h * i / 6 - 0.03, 0.05), c(w, z + h * i / 6 - 0.03, 0.05), c(w, z + h * i / 6 + 0.03, 0.05), c(-w, z + h * i / 6 + 0.03, 0.05)], I.frame);
  }
  const steps = S.turns * S.stepsPerTurn, rise = FLOOR_M / steps, G = S.light;
  for (let i = Math.floor(G.everySteps / 2); i < steps; i += G.everySteps) {
    const a = angleOf(i * TAU / S.stepsPerTurn), z = Math.min(FLOOR_M - 0.3, i * rise + G.upM), r = S.coreRM;
    R.obox(on(r + 0.05, a, z), [Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0], [-Math.sin(a) * 0.1, Math.cos(a) * 0.1, 0], [0, 0, 0.17], I.black);
    R.glow(on(r + 0.15, a, z), 0.1, I.lens);
    for (const [k, ink] of [[0.42, I.glowWide], [0.24, I.glow]]) for (let j = -3; j < 3; j++) { const p = a + j * 0.22, q = p + 0.22, d = r + 0.012 + (0.42 - k) * 0.03, up = (c) => k * Math.sqrt(Math.max(0, 1 - (c / 0.7) ** 2)); R.glowPoly([on(d, p, z - up(j * 0.22)), on(d, q, z - up((j + 1) * 0.22)), on(d, q, z + up((j + 1) * 0.22)), on(d, p, z + up(j * 0.22))], ink); }
  }
}
// LA BASE DE PIEDRITAS: un poyo redondo revestido de piedra, abierto frente a la puerta. Cada piedra es un canto de cinco a siete lados
// metido en su mezcla, de otro tamaño y otro gris que su vecina
function stoneBase(R) {
  const r = B.rM, h = B.hM, gap = B.gapDeg * RAD, a0 = gap, a1 = TAU - gap, n = 60;
  for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n; patch(R, r, r, a, b, 0, h, I.mortar); flat(R, towerR(0) - 0.05, r, a, b, h, I.mortar); }
  for (const a of [a0, a1]) R.poly([on(towerR(0), a, 0), on(r, a, 0), on(r, a, h), on(towerR(0), a, h)], I.mortar);
  const stone = (place, w, k, q) => {
    const m = 6 + Math.floor(hash01(q * 3.1) * 3), turn = hash01(q * 7.7) * TAU, pts = Array.from({ length: m }, (_, i) => { const c = turn + i / m * TAU, j = 0.86 + hash01(q * 13.3 + i) * 0.2; return place(Math.cos(c) * w * j, Math.sin(c) * k * j); });
    R.poly(pts, pick(I.stones, hash01(q * 5.3)));
  };
  let q = 0;
  const lay = (rows, high, radius, place) => { for (let j = 0; j < rows; j++) { const z = (j + 0.5) / rows * high; let a = a0; while (a < a1 - 0.03) { const w = B.stoneM * (0.75 + hash01(++q * 1.9) * 0.6) / radius, end = Math.min(a1, a + w), c = (a + end) / 2, hw = (end - a) / 2 * radius * 0.93; stone((x, y) => place(c + x / radius, z + y), hw, high / rows / 2 * 0.92, q); a = end; } } };
  lay(2, h, r, (a, z) => on(r + 0.025, a, z));
  const wide = r - towerR(0); lay(3, wide, (r + towerR(0)) / 2, (a, d) => on(towerR(0) + d, a, h + 0.025));
  // el escalón de concreto de la entrada y los dos reflectores del piso
  for (let i = 0; i < 6; i++) flat(R, towerR(0) - 0.35, r + 0.12, -gap + 2 * gap * i / 6, -gap + 2 * gap * (i + 1) / 6, 0.05, I.concrete);
  for (const deg of B.spotsDeg) { const [x, y] = on(r + 0.45, deg * RAD); R.box(x, y, 0.02, 0.34, 0.3, 0.42, I.frame, deg * RAD); R.box(x - Math.cos(deg * RAD) * 0.12, y - Math.sin(deg * RAD) * 0.12, 0.1, 0.38, 0.16, 0.34, I.glassDark, deg * RAD); }
}
function balcony(R) {
  const r = T.galleryRM - 0.09, G = T.rail, n = 32;
  for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; if (i % 2 === 0) R.line([on(r, a, FLOOR_M), on(r, a, FLOOR_M + G.hM)], G.postM, I.rail); for (let k = 1; k <= G.tubes; k++) R.line([on(r, a, FLOOR_M + G.hM * k / G.tubes), on(r, b, FLOOR_M + G.hM * k / G.tubes)], G.tubeM, I.rail); }
}
// LA LINTERNA: ocho parales negros, sin vidrio que estorbe la vista, el techo gris de ocho aguas y la óptica en el centro
function lantern(R, night) {
  const r = L.rM, z0 = FLOOR_M, z1 = L.topM, v = (i) => (i + 0.5) * TAU / 8, exit = Math.round(L.exitDeg / 45);
  for (let i = 0; i < 8; i++) {
    const a = v(i - 1), b = v(i), open = i === exit, m = [on(r, a, 0), on(r, b, 0)], mid = (k, z) => [m[0][0] + (m[1][0] - m[0][0]) * k, m[0][1] + (m[1][1] - m[0][1]) * k, z];
    R.line([on(r, a, z0), on(r, a, z1)], 0.13, I.black);
    if (!open) { R.line([mid(0, z0 + 0.1), mid(1, z0 + 0.1)], 0.2, I.black); R.line([mid(0, z0 + 0.95), mid(1, z0 + 0.95)], 0.05, I.black); R.line([mid(0.5, z0), mid(0.5, z1)], 0.05, I.black); }
    R.line([mid(0, z1 - 0.08), mid(1, z1 - 0.08)], 0.18, I.black);
    if (i === 0) R.poly([mid(0.04, z1 - 0.85), mid(0.96, z1 - 0.85), mid(0.96, z1 - 0.12), mid(0.04, z1 - 0.12)], I.blackLite);
    const e = r + L.eaveM, tip = [0, 0, z1 + L.riseM], out = [on(e, a, z1 - 0.04), on(e, b, z1 - 0.04)];
    const cut = (k, p) => p.map((c, j) => c + (tip[j] - c) * k);
    for (let j = 0; j < 4; j++) { const p = cut(j / 4, out[0]), q = cut(j / 4, out[1]), s = cut((j + 1) / 4, out[1]), t = cut((j + 1) / 4, out[0]); R.poly([p, q, s, t], pick(I.roof, hash01(i * 7 + j * 3.7))); }
    R.poly([on(e, a, z1 - 0.05), on(e, b, z1 - 0.05), [0, 0, z1 + 0.05]], I.roofUnder);
  }
  R.ball([0, 0, z1 + L.riseM + 0.08], 0.13, I.black, 8);
  // la óptica
  const p = L.pedestalRM, zl = L.lensM; for (let i = 0; i < 12; i++) patch(R, p, p * 0.8, i / 12 * TAU, (i + 1) / 12 * TAU, z0, zl - 0.5, I.white);
  for (let k = 0; k < 5; k++) { const w = p * (1.1 - Math.abs(k - 2) * 0.16), z = zl - 0.4 + k * 0.2; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, b = (i + 1) / 12 * TAU, pts = [on(w, a, z - 0.08), on(w, b, z - 0.08), on(w, b, z + 0.08), on(w, a, z + 0.08)]; if (night) R.glowPoly(pts, I.lens); else R.poly(pts, k % 2 ? I.lens : I.lensDay); } }
}
function inside(R) {
  const steps = Math.round(S.turns * S.stepsPerTurn), da = TAU / S.stepsPerTurn, rise = STAIR_RISE, c = S.coreRM;
  for (let i = 0; i < N; i++) flat(R, 0, innerR(0) + 0.02, segA(i), segB(i), 0.03, i % 2 ? I.tile : I.tileAlt);
  for (let k = 0; k < 24; k++) for (let i = 0; i < 12; i++) patch(R, c, c, i / 12 * TAU, (i + 1) / 12 * TAU, k / 24 * FLOOR_M, (k + 1) / 24 * FLOOR_M, I.core);
  for (let i = 0; i < steps; i++) {
    const a = angleOf(i * da), b = a + da, z = (i + 0.5) * rise + TREAD_OFFSET, r = innerR(z) + 0.02, m = (a + b) / 2, tread = [on(c, a, z), on(r, a, z), on(r, m, z), on(r, b, z), on(c, b, z)];
    R.poly(tread, i % 2 ? I.step : I.stepAlt); R.poly([on(c, a, z - rise - 0.1), on(r, a, z - rise - 0.1), on(r, a, z), on(c, a, z)], I.riser);
    R.poly([on(c, a, z - rise - 0.1), on(r, a, z - rise - 0.1), on(r, m, z - 0.13), on(r, b, z - 0.1), on(c, b, z - 0.1)], I.soffit);
    const rail = (q, k) => on(innerR(q) - 0.09, k, q + 0.95); R.line([rail(z, a), rail(z + rise, b)], 0.055, I.black);
    if (i % 5 === 0) R.line([rail(z, a), on(innerR(z + 0.95) + 0.02, a, z + 0.95)], 0.04, I.black);
  }
  // el piso de la linterna, abierto donde llega la escalera, con su barandita
  const n = 24, r = L.rM; for (let i = 0; i < n; i++) { const a = angleOf(wellTurn * i / n), b = angleOf(wellTurn * (i + 1) / n); flat(R, 0, r, a, b, FLOOR_M + 0.01, I.floorTop); flat(R, 0, innerR(FLOOR_M), a, b, FLOOR_M - 0.18, I.soffit); }
  const e = angleOf(wellTurn); R.poly([on(0, e, FLOOR_M - 0.18), on(r, e, FLOOR_M - 0.18), on(r, e, FLOOR_M), on(0, e, FLOOR_M)], I.riser);
  for (const h of [0.5, 0.95]) R.line([on(L.pedestalRM, e, FLOOR_M + h), on(r * 0.93, e, FLOOR_M + h)], 0.05, I.black);
  R.line([on(r * 0.93, e, FLOOR_M), on(r * 0.93, e, FLOOR_M + 0.95)], 0.06, I.black);
}
// una hoja de la puerta, en el marco de su bisagra: +x hacia el centro del hueco
function leaf(R) {
  const w = T.doorHalfM - 0.02, h = T.doorHM - 0.04;
  R.box(w / 2, 0, 0.06, h, w, 0.09, I.redDoor);
  for (const [z0, z1] of [[0.2, 1.05], [1.2, h - 0.15]]) R.box(w / 2, 0, z0, z1, w * 0.72, 0.13, I.redDark);
  R.box(w - 0.1, 0, 1.0, 1.16, 0.06, 0.22, I.black);
}
/** La torre en el marco de la puerta; `open`: la puerta, 0..1. */
export function faroTower(R, { open = 0, night = false, lift = null }) {
  piece(R, "faro:torre", HOME, (R) => R.at(1, () => { shaft(R); windows(R); stoneBase(R); balcony(R); inside(R); rail(R, LIGHTHOUSE); }));
  if (lift?.L === LIGHTHOUSE) liftDeck(R, LIGHTHOUSE, lift.k, lift.focus);
  piece(R, `faro:luces:${night ? "noche" : "día"}`, HOME, (R) => R.at(1, () => insideLights(R, night)));
  if (night) piece(R, "faro:reflectores", HOME, (R) => R.at(1, () => { for (const deg of B.spotsDeg) { const a = deg * RAD, q = B.rM + 0.33, w = 0.14, t = [-Math.sin(a) * w, Math.cos(a) * w]; const p = (d, z, e) => { const m = on(q + d, a, z); return [m[0] + t[0] * e, m[1] + t[1] * e, z]; }; R.glowPoly([p(-0.1, 0.36, -1), p(-0.1, 0.36, 1), p(0.1, 0.42, 1), p(0.1, 0.42, -1)], I.lens); } }));
  piece(R, `faro:linterna:${night ? "noche" : "día"}`, HOME, (R) => R.at(1, () => lantern(R, night)));
  for (const e of [-1, 1]) {
    const x = towerR(0) * Math.cos(doorAngle) - 0.16, y = e * T.doorHalfM, a = -e * Math.PI / 2 + e * open * 1.75, c = Math.cos(a), s = Math.sin(a);
    piece(R, "faro:hoja", { p: [x, y, 0], f: [c, s, 0], s: [-s, c, 0], up: [0, 0, 1] }, (R) => R.at(1, () => leaf(R)));
  }
}
