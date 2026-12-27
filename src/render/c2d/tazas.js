// LAS TAZAS DEL CHORREADOR: seis jarros de peltre blanco, de borde azul y con su ramo de flores, que dan vueltas sobre sí mismos en
// una plataforma que también gira, alrededor de un chorreador de café gigante —el disco de madera con sus dos patas, la bolsa de
// manta y la tetera de aluminio que recibe el café—. Cada ramo es data (`inks.cups[].bouquet`), en metros sobre la pared. La forma es
// código; medidas (metros, o fracciones del radio con sufijo K) y tintas son data (`feriaAssets.json → tazas.view3d`), y cómo se
// mueve cada taza lo dice `game/feriaMotion.js → teacup`.
import { piece } from "./rigPiece.js";
import { hash01 } from "./primitives.js";
import { mixColor } from "./gfx.js";
import { doorK, frame, inside, occupied, seatCount, seatFrame, steady, teacup } from "../../game/feriaMotion.js";

const TAU = Math.PI * 2, { cos, sin, abs } = Math;
const pick = (list, i) => list[((i % list.length) + list.length) % list.length];
const ring = (n, r, z, u = 0, v = 0) => Array.from({ length: n }, (_, i) => [u + cos(i / n * TAU) * r, v + sin(i / n * TAU) * r, z]);
const band = (R, A, B, ink) => A.forEach((a, i) => { const j = (i + 1) % A.length; R.poly([a, A[j], B[j], B[i]], typeof ink === "function" ? ink(i) : ink); });
// un cuerpo torneado: [radio, alto] de abajo a arriba
function lathe(R, rows, ink, n = 18, u = 0, v = 0) { for (let i = 1; i < rows.length; i++) band(R, ring(n, ...rows[i - 1], u, v), ring(n, ...rows[i], u, v), ink); }

// ── LA TAZA, en su marco: la puerta da a −y y las dos bancas quedan a los lados, mirando al volante ──
const N = 28;
const doorAt = (i) => abs((i + 0.5) / N * TAU - TAU * 0.75) < 0.42;
const radiusAt = (C, z) => C.floorR + (C.lipR - C.floorR) * Math.min(1, z / C.hM);
function wall(R, V, i, at) {
  const C = V.cup, I = V.inks, row = (z, d = 0) => [i, i + 1].map((j) => { const a = j / N * TAU, k = radiusAt(C, z) - d; return at([cos(a) * k, sin(a) * k, z]); });
  const quad = (a, b, ink) => R.poly([a[0], a[1], b[1], b[0]], ink), top = row(C.hM);
  quad(row(0, 0.1), row(0.12), I.enamelLow); quad(row(0.12), top, I.enamel); quad(row(0, 0.17), row(C.hM, 0.07), I.inside);
  if (!R.shadow) R.line([top[0], top[1]], 0.15, I.rim);
}
// UN RAMO pintado sobre la pared, centrado a `deg`: cada trazo va un pelo más afuera que el anterior
function bouquet(R, C, list, deg) {
  let d = 0.012;
  const on = (x, y) => { const z = C.hM * 0.47 + y, a = deg * Math.PI / 180 - x / C.lipR, k = radiusAt(C, z) + d; return [cos(a) * k, sin(a) * k, z]; };
  // una hoja o un pétalo: de punta a punta, `w` de ancho en el medio
  const blade = (x, y, a, l, w, ink) => { const c = cos(a), n = sin(a); R.poly([[0, 0], [0.3, 0.42], [0.65, 0.5], [1, 0], [0.65, -0.5], [0.3, -0.42]].map(([u, v]) => on(x + c * u * l - n * v * w, y + n * u * l + c * v * w)), ink); };
  const disc = (x, y, r, ink) => R.poly(Array.from({ length: 8 }, (_, i) => on(x + cos(i / 8 * TAU) * r, y + sin(i / 8 * TAU) * r)), ink);
  for (const f of list) {
    const [kind, x, y, r, ink, ...more] = f; d += 0.004;
    if (kind === "leaf") blade(x, y, more[0] * Math.PI / 180, r, r * 0.42, ink);
    else if (kind === "stem") R.line([on(x, y), on((x + more[0]) / 2 + 0.04, (y + more[1]) / 2 + 0.05), on(more[0], more[1])], r, ink);
    else if (kind === "berry") disc(x, y, r, ink);
    else {
      // la flor: una o dos vueltas de pétalos y su botón
      const [heart, n = 6, inner = null] = more;
      for (let i = 0; i < n; i++) blade(x, y, i / n * TAU + 0.3, r, r * 5.2 / n, ink);
      if (inner) { d += 0.004; for (let i = 0; i < n; i++) blade(x, y, (i + 0.5) / n * TAU + 0.3, r * 0.68, r * 3.4 / n, inner); }
      d += 0.004; disc(x, y, r * 0.24, heart);
    }
  }
}
function cup(R, V, k) {
  const C = V.cup, I = V.inks, K = pick(I.cups, k);
  R.at(0.02, () => { lathe(R, [[C.floorR * 0.7, -0.24], [C.saucerR, -0.1]], I.enamelLow, N); R.poly(ring(N, C.saucerR, -0.09), I.enamel); if (!R.shadow) R.line([...ring(N, C.saucerR, -0.07), [C.saucerR, 0, -0.07]], 0.09, I.rim); });
  R.at(0.3, () => {
    R.poly(ring(N, C.floorR - 0.1, 0.02), I.floor);
    for (let i = 0; i < N; i++) if (!doorAt(i)) wall(R, V, i, (p) => p);
    if (!R.shadow) for (const deg of C.bouquetDeg) bouquet(R, C, K.bouquet, deg);
    // la banca, en dos medias lunas
    for (let i = 0; i < N; i++) {
      const a = i / N * TAU, b = (i + 1) / N * TAU; if (abs(cos((a + b) / 2)) < 0.55) continue;
      const p = (q, r, z) => [cos(q) * r, sin(q) * r, z], r0 = C.seatR - 0.38, r1 = C.floorR - 0.1;
      R.poly([p(a, r0, C.benchM), p(b, r0, C.benchM), p(b, r1, C.benchM), p(a, r1, C.benchM)], K.seat); R.poly([p(a, r0, 0), p(b, r0, 0), p(b, r0, C.benchM), p(a, r0, C.benchM)], I.trim);
    }
  });
  // la oreja del jarro y el volante del centro
  R.at(0.8, () => {
    const a = C.earDeg * Math.PI / 180, at = (d, z) => [cos(a) * (radiusAt(C, z) + d), sin(a) * (radiusAt(C, z) + d), z];
    R.line([at(-0.04, C.hM * 0.86), at(0.38, C.hM * 0.88), at(0.62, C.hM * 0.72), at(0.6, C.hM * 0.45), at(0.36, C.hM * 0.26), at(-0.04, C.hM * 0.2)], 0.2, I.enamel);
    R.line([[0, 0, 0], [0, 0, C.wheelM]], 0.13, I.metal); lathe(R, [[C.wheelR, C.wheelM], [C.wheelR * 1.05, C.wheelM + 0.06]], I.rim, 16); R.poly(ring(16, C.wheelR * 1.05, C.wheelM + 0.06), I.coffee);
    if (!R.shadow) R.line([...ring(16, C.wheelR * 1.05, C.wheelM + 0.08), [C.wheelR * 1.05, 0, C.wheelM + 0.08]], 0.07, I.metal);
  });
}
function door(R, V, hx) { R.at(0.4, () => { for (let i = 0; i < N; i++) if (doorAt(i)) wall(R, V, i, (p) => [hx[0] - p[0], hx[1] - p[1], p[2]]); }); }

// ── EL CHORREADOR ──
function brewer(R, V, z0) {
  const B = V.brewer, K = B.kettle, I = V.inks, top = B.topM, z1 = z0 + 0.3;
  R.at(z0 + 0.1, () => { lathe(R, [[B.islandR, 0], [B.islandR, z0 + 0.12]], I.island, 24); R.poly(ring(24, B.islandR, z0 + 0.12), I.islandTop); R.box(0, 0, z0 + 0.12, z1, B.legR[0] * 2 + 0.5, 1.7, I.wood); });
  // las dos patas cuadradas, un poco abiertas, y el disco de madera con su hueco
  R.at(top * 0.6, () => {
    for (const s of [-1, 1]) {
      const [a, b] = B.legR, w = B.legM / 2, at = (z, du, dv) => [s * (z ? b : a) + du * w * 0.75, dv * w, z ? top + 0.1 : z1], F = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      F.forEach((p, i) => { const q = F[(i + 1) % 4]; R.poly([at(0, ...p), at(0, ...q), at(1, ...q), at(1, ...p)], i % 2 ? I.woodDark : I.wood); }); R.poly(F.map((p) => at(1, ...p)), I.woodLit);
    }
    const o = ring(28, B.discR, top), u = ring(28, B.discR, top - B.discM), h = ring(28, B.bagR, top), g = ring(28, B.bagR, top - B.discM);
    band(R, u, o, I.wood); band(R, o, h, I.woodLit); band(R, u, g, I.woodDark);
  });
  // la bolsa de manta: el ruedo volteado sobre el disco, el tubo que cuelga y su punta redonda y mojada
  R.at(top + 0.3, () => {
    const len = top - B.tipM, wave = (r, z, k) => ring(18, r, z).map(([x, y], i) => { const f = 1 + k * sin(i * 2.8); return [x * f, y * f, z]; });
    const rows = [wave(B.bagR * 1.42, top + 0.03, 0.05), wave(B.bagR * 1.36, top + 0.2, 0.05), wave(B.bagR * 1.02, top + 0.26, 0.03), wave(B.bagR * 0.84, top + 0.02, 0)];
    for (let i = 1; i < 4; i++) band(R, rows[i - 1], rows[i], i === 2 ? I.clothLit : I.cloth); R.poly(ring(18, B.bagR * 0.86, top + 0.03), I.coffee);
    const down = [[0.96, 0], [0.92, 0.35], [0.86, 0.66], [0.72, 0.86], [0.42, 0.97], [0.1, 1]].map(([k, q]) => wave(B.bagR * k, top - B.discM - (len - B.discM) * q, 0.04));
    for (let i = 1; i < down.length; i++) band(R, down[i - 1], down[i], (n) => (i < 3 ? pick([I.cloth, I.clothLit, I.cloth], n) : i === 3 ? pick([I.damp, I.cloth, I.damp], n) : I.damp));
  });
  // la tetera de aluminio, panzona y de boca ancha, con sus golpes, su pico y su agarradera negra echada a un lado
  R.at(z1 + K.hM, () => {
    const r = K.rM, h = K.hM, body = [[0.8, 0], [0.97, 0.12], [1, 0.38], [0.9, 0.66], [0.7, 0.88], [0.68, 1]].map(([k, q], n) => ring(20, r * k, z1 + h * q).map(([x, y, z], i) => { const f = n && n < 4 ? 1 - 0.045 * hash01(i * 3.7 + n * 9.1) : 1; return [x * f, y * f, z]; }));
    for (let n = 1; n < body.length; n++) band(R, body[n - 1], body[n], (i) => pick(I.alu, Math.floor(hash01(i * 1.9 + n * 4.3) * 3)));
    R.poly(ring(20, r * 0.62, z1 + h * 0.9), I.coffee);
    if (!R.shadow) R.line([...ring(20, r * 0.68, z1 + h), [r * 0.68, 0, z1 + h]], 0.13, I.alu[0]);
    const a = K.spoutDeg * Math.PI / 180, spout = [[0.9, 0.22, 0.2], [1.2, 0.34, 0.17], [1.32, 0.66, 0.12], [1.42, 0.98, 0.1]];
    for (let i = 1; i < spout.length; i++) { const [p, q] = [spout[i - 1], spout[i]].map(([k, f]) => [cos(a) * r * k, sin(a) * r * k, z1 + h * f]); R.line([p, q], r * (spout[i - 1][2] + spout[i][2]), I.alu[i % 3]); R.ball(q, r * spout[i][2], I.alu[i % 3], 8); }
    const e = a + Math.PI / 2, arc = Array.from({ length: 11 }, (_, i) => { const q = i / 10 * Math.PI, out = sin(q) * r * 1.25, w = cos(q) * r * 0.92; return [cos(e) * w - cos(a) * out, sin(e) * w - sin(a) * out, z1 + h * 0.84 + sin(q) * h * 0.34]; });
    for (let i = 1; i < arc.length; i++) R.line([arc[i - 1], arc[i]], i > 2 && i < 9 ? 0.24 : 0.12, i > 2 && i < 9 ? (i % 4 === 1 ? I.rust : I.grip) : I.alu[1]);
  });
  // cafetos con su grano maduro, en las cuatro esquinas de la isla
  for (let i = 0; i < 4; i++) {
    const a = TAU * (i + 0.5) / 4, u = cos(a) * (B.islandR - 0.45), v = sin(a) * (B.islandR - 0.45);
    R.at(z0 + 1.4, () => { R.line([[u, v, z0], [u, v, z0 + 0.7]], 0.12, I.woodDark); R.ball([u, v, z0 + 0.8], 0.42, I.leaf, 10); R.ball([u, v, z0 + 1.2], 0.3, I.leafLit, 10); if (!R.shadow) for (let k = 0; k < 9; k++) { const q = k * 2.4; R.dot([u + cos(q) * 0.41, v + sin(q) * 0.41, z0 + 0.62 + (k % 4) * 0.13], 0.07, pick(I.cherry, k)); } });
  }
}
// el chorro, y EL HUMITO: el que sale de la boca de la tetera por los lados de la bolsa, el del pico y el de la bolsa recién
// servida. Cada mota nace, sube abriéndose y meciéndose, y se deshace
function pour(R, V, z0, t, night) {
  if (R.shadow) return;
  const B = V.brewer, K = B.kettle, I = V.inks, S = V.steam, foot = z0 + 0.3 + K.hM * 0.9, a = K.spoutDeg * Math.PI / 180, ink = mixColor(I.steam, I.steamNight, night);
  R.at(B.tipM, () => { R.line([[0, 0, B.tipM + 0.05], [0.03 * sin(t * 9), 0.03 * cos(t * 7), foot]], 0.1, I.coffee); for (let i = 0; i < 3; i++) { const k = (t * 1.7 + i / 3) % 1; R.dot([0, 0, B.tipM + (foot - B.tipM) * k], 0.09, I.stain); } });
  const from = { kettle: [0, 0, foot + 0.1, K.rM * 0.5], spout: [cos(a) * K.rM * 1.45, sin(a) * K.rM * 1.45, z0 + 0.3 + K.hM * 1.02, 0.02], bag: [0, 0, B.topM + 0.15, B.bagR * 0.5] };
  R.at(V.topM, () => { for (const [name, P] of Object.entries(S.from)) for (let i = 0; i < P.n; i++) {
    const seed = i * 7.31 + P.n, k = (t / P.lifeS + i / P.n) % 1, turn = hash01(seed + Math.floor(t / P.lifeS + i / P.n)) * TAU, [u, v, z, r] = from[name];
    const sway = 0.28 * k * sin(t * 0.9 + seed) + S.windM[0] * k * k, side = 0.2 * k * cos(t * 0.7 + seed) + S.windM[1] * k * k;
    R.puff([u + cos(turn) * r + sway, v + sin(turn) * r + side, z + P.riseM * k ** 0.85], P.sizeM[0] + (P.sizeM[1] - P.sizeM[0]) * k, ink, S.alpha * Math.min(1, k * 6) * (1 - k) ** 1.3);
  } });
}

export function teacups(R, { rM, t, ph, V, crew, M = steady(V, t, ph), night = 0, part = null }) {
  const I = V.inks, r = V.baseK * rM, D = V.deckM;
  if (part !== "live") {
    R.at(0.1, () => { lathe(R, [[r, 0], [r, D - 0.08]], (i) => pick(I.skirt, i), 36); if (!R.shadow) ring(30, r + 0.03, D * 0.55).forEach((p, i) => R.glow(p, V.bulbM, pick(I.bulbs, i))); });
    brewer(R, V, D);
  }
  if (part === "still") return;
  // el plato: la mesa pintada como una rueda de carreta, que gira
  piece(R, `tazas:piso:${rM}`, { p: [0, 0, D], f: [cos(M.spin), sin(M.spin), 0], up: [0, 0, 1], s: [-sin(M.spin), cos(M.spin), 0] }, (R) => R.at(0, () => {
    const inner = V.brewer.islandR + 0.05, mid = V.orbitK * rM, n = 48, A = ring(n, inner, 0), B = ring(n, mid, 0), C = ring(n, r, 0);
    band(R, A, B, (i) => pick(I.deck, i >> 1)); band(R, B, C, (i) => pick(I.deck, (i >> 1) + 1)); band(R, C, ring(n, r, -0.1), I.trim);
    if (!R.shadow) for (const k of [inner + 0.12, mid, r - 0.12]) R.line([...ring(n, k, 0.02), [k, 0, 0.02]], 0.09, I.trim);
  }));
  const hx = [V.cup.lipR * sin(0.42), -V.cup.lipR * cos(0.42), 0];
  // la puerta corre por fuera de la taza, pegada a ella: abierta hacia el pasillo, le cerraba el paso a quien camina
  const slid = (F, k) => { const a = -k * 0.9, c = cos(a), s = sin(a), o = 1 + 0.04 * Math.min(1, k * 6); return inside(F, frame([(hx[0] * c - hx[1] * s) * o, (hx[0] * s + hx[1] * c) * o, 0], [-c, -s, 0])); };
  for (let i = 0; i < V.cups; i++) {
    const F = teacup(V, rM, M, i), k = i % I.cups.length;
    piece(R, `tazas:taza:${k}`, F, (R) => cup(R, V, k), { gloss: true });
    piece(R, "tazas:puerta", slid(F, doorK(M, i)), (R) => door(R, V, hx), { gloss: true });
  }
  if (!R.shadow && crew) for (let i = 0; i < seatCount("teacups", V); i++) {
    if (i === M.mine || !occupied("teacups", V, i, M)) continue;
    const F = seatFrame("teacups", V, rM, M, i);
    R.at(F.p[2] + 1, () => crew.sit(R, `teacups${i}`, V.person, F, { guest: M.seats?.[i], arms: sin(t * 0.9 + i * 2.4) > 0.5 ? "raised" : null }));
  }
  pour(R, V, D, t, night);
}
