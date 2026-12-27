// EL TELEFÉRICO DE IRIRIA — góndolas que son jícaras labradas con techo de palma, colgadas de un cable que sale de la feria, cruza
// por adentro la montaña de oro y el bosque nuboso de la otra, da la vuelta en una terminal sobre pilotes y vuelve por fuera.
// Las estaciones son ranchos de horcones; las torres, troncos. Cómo se mueve la línea, `game/cableway.js`; medidas y tintas, `feriaAssets.json →
// teleferico.view3d`.
import { rail } from "./feriaGates.js";
import { gateLeaves, isleGate } from "./isleGate.js";
import { GATE, gatesOf } from "../../game/feriaGates.js";
import { piece } from "./rigPiece.js";
import { LIVE } from "./world3dLive.js";
import { isMesh, lump, mix, pick, rock } from "./isleFlora.js";
import { cabinAt, cableLoop, cablePosts, toIsleM } from "../../game/cableway.js";
import { doorK, frame, gateK, hinge, occupied, seatCount, seatFrame, steady, turned } from "../../game/feriaMotion.js";
import { isleOf, rnd } from "../../domain/isle.js";
import FERIA from "./feriaAssets.json" with { type: "json" };

const TAU = Math.PI * 2, { cos, sin, abs, sign, max, round, floor, hypot } = Math;

// ── LA GÓNDOLA, en su marco: el piso en z 0, la puerta a +y ──
// el contorno de la jícara a la fracción `k` de su medida: más cuadrada que un huevo, que la gente quepa
const rim = (C, a, k = 1) => { const c = cos(a), s = sin(a), q = 0.62; return [C.halfM[0] * k * sign(c) * abs(c) ** q, C.halfM[1] * k * sign(s) * abs(s) ** q]; };
function strip(R, C, ink, i, n, rows) {
  const a = i / n * TAU, b = (i + 1) / n * TAU;
  for (let j = 1; j < rows.length; j++) { const [k0, z0] = rows[j - 1], [k1, z1] = rows[j]; R.poly([[...rim(C, a, k0), z0], [...rim(C, b, k0), z0], [...rim(C, b, k1), z1], [...rim(C, a, k1), z1]], ink(j)); }
}
const N = 32, isDoor = (C, i) => { const a = (i + 0.5) / N * TAU, [x, y] = rim(C, a); return y > 0 && abs(x) < C.doorM / 2; };
// la panza, que baja del piso, y la pared con su labrado: triángulos crema y una greca del color de esa góndola
function shell(R, V, ink, door) {
  const C = V.cabin, I = V.inks, H = C.wallM, m = N;
  for (let i = 0; i < m; i++) {
    if (isDoor(C, i) !== door) continue;
    strip(R, C, (j) => pick(I.jicara, i + j), i, m, [[0.93, 0], [1, H * 0.5], [1, H]]);
    strip(R, C, () => I.inside, i, m, [[0.94, H], [0.94, H * 0.5], [0.88, 0.02]]);
    if (R.shadow) continue;
    const a = i / m * TAU, b = (i + 1) / m * TAU, at = (k, z) => { const p = rim(C, a, 1.012), q = rim(C, b, 1.012); return [mix(p[0], q[0], k), mix(p[1], q[1], k), z]; };
    R.poly([at(0, H * 0.52), at(1, H * 0.52), at(0.5, H * 0.74)], I.carve); R.poly([at(0, H * 0.82), at(1, H * 0.82), at(1, H * 0.92), at(0, H * 0.92)], i % 2 ? ink : I.carve);
    R.poly([at(0.5, H * 0.78), at(0, H * 0.56), at(0, H * 0.78)], ink);
  }
}
// el alero: la falda de abajo del techo, un óvalo de `roofM` que va de `eaveM - 0.08` en la orilla a `+0.36` por la mitad
const eaves = (C) => [C.halfM[0] + C.roofM[0], C.halfM[1] + C.roofM[1]];
/** El alto de la palma, por debajo, sobre (x, y). */
export const under = (C, x, y) => { const [a, b] = eaves(C), k = hypot(x / a, y / b); return C.eaveM + mix(0.36, -0.08, Math.min(1, max(0, (k - 0.52) / 0.48))); };
function cabin(R, V, ink) {
  const C = V.cabin, I = V.inks, [hx, hy] = C.halfM, H = C.wallM, top = C.eaveM;
  R.at(H, () => {
    shell(R, V, ink, false);
    for (let i = 0; i < N; i++) if (!isMesh(R) ? i % 2 === 0 : true) strip(R, C, () => pick(I.jicara, i), i, N, [[0.08, -C.bellyM], [0.55, -C.bellyM * 0.82], [0.93, 0]]);
    R.poly(Array.from({ length: N }, (_, i) => [...rim(C, i / N * TAU, 0.93), 0.02]), I.floor);
    for (const e of [-1, 1]) { const x = e * (C.seatM + 0.12); R.box(x, 0, 0.02, C.benchM, 0.62, hy * 1.5, { top: I.cushion, side: I.wood[0] }); R.box(e * (hx - 0.2), 0, C.benchM, H + 0.1, 0.12, hy * 1.2, I.wood[0]); }
    // el borde de bejuco, abierto en la puerta
    const lip = []; for (let i = 0; i <= N; i++) { const j = i + N / 4 + Math.ceil(N * 0.0) , a = j / N * TAU, p = rim(C, a, 0.99); if (p[1] > 0 && abs(p[0]) < C.doorM / 2 - 0.02) { if (lip.length > 1) R.line(lip.splice(0), 0.1, I.rope); lip.length = 0; continue; } lip.push([...p, H]); } if (lip.length > 1) R.line(lip, 0.1, I.rope);
  });
  R.at(top, () => {
    // los cuatro parales nacen del borde de la jícara y se meten bajo el alero: ni se salen de la base ni asoman por el techo. Arriba
    // los amarra un aro, que es donde se apoya la palma
    const P = C.post, feet = [], heads = [];
    for (const a of [-1, 1]) for (const b of [-1, 1]) { const w = Math.atan2(b * sin(P.deg * TAU / 360), a * cos(P.deg * TAU / 360)), f = rim(C, w, P.footK), h = [f[0] * P.headK, f[1] * P.headK]; feet.push([f, H - 0.04]); heads.push([h, under(C, ...h) - P.wM * 0.7]); }
    feet.forEach(([f, z], i) => { const [h, q] = heads[i]; R.line([[...f, z], [...h, q]], P.wM, I.wood[0]); });
    { const [[a, z], [b], [c], [d]] = heads; for (const [p, q] of [[a, b], [b, d], [d, c], [c, a]]) R.line([[...p, z - 0.02], [...q, z - 0.02]], P.wM * 0.8, I.wood[1]); }
    // el techo de palma, en dos faldas de flecos
    const n = isMesh(R) ? 20 : 10, ring = (k, z, i) => { const a = i / n * TAU; return [cos(a) * eaves(C)[0] * k, sin(a) * eaves(C)[1] * k, z + (k > 0.9 ? (rnd(i % n, 3) - 0.5) * 0.1 : 0)]; };
    for (let i = 0; i < n; i++) { R.poly([ring(1, top - 0.08, i), ring(1, top - 0.08, i + 1), ring(0.52, top + 0.36, i + 1), ring(0.52, top + 0.36, i)], pick(I.thatch, i)); R.poly([ring(0.62, top + 0.3, i), ring(0.62, top + 0.3, i + 1), [0, 0, C.apexM]], pick(I.thatch, i + 1)); }
    R.line([[0, 0, C.apexM - 0.1], [0, 0, V.line.cableM]], 0.13, I.wood[1]); R.box(0, 0, V.line.cableM - 0.12, V.line.cableM + 0.12, 0.7, 0.2, I.wood[0]);
    if (!R.shadow) { for (const e of [-1, 1]) { R.line([[e * 0.5, 0, top + 0.2], [e * 0.5, 0, top - 0.18]], 0.03, I.rope); } lump(R, [0, 0, top - 0.12], 0.16, 0.2, I.jicara); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; R.glow([cos(a) * 0.14, sin(a) * 0.14, top - 0.12], 0.05, I.lamp); } }
  });
}
const wheelRing = (r, z, n = 20) => Array.from({ length: n + 1 }, (_, i) => [cos(i / n * TAU) * r, sin(i / n * TAU) * r, z]);

/** El juego entero. `part`: lo quieto o lo que se mueve (`attractions.js → SPLIT`). */
export function cableway(R, { rM, t, ph, V, A, crew, night = 0, M = steady(V, t, ph), part = null }) {
  const I = V.inks, L = cableLoop(V), K = V.line;
  if (part !== "live") { ropes(R, V, L); if (!R.shadow) towers(R, V); L.ends.forEach((q, k) => station(R, V, q, k)); }
  if (part === "still") return;
  if (!R.shadow) for (const key of ["in", "out"]) gateLeaves(R, gatesOf(V.top)[key], { z: V.top.standZ, key, ink: GATE[key].board, k: M ? gateK(M, `top${key}`) : 0 });
  // las ruedas, que giran con la línea
  const spin = (M.line || 0) / (K.gaugeM / 2);
  for (const q of L.ends) piece(R, "teleferico:rueda", turned(-spin, [q.p[0], q.p[1], q.p[2] + K.cableM]), (R) => R.at(0, () => {
    const r = K.gaugeM / 2 - 0.05; R.line(wheelRing(r, 0), 0.2, I.wood[1]); R.line(wheelRing(r * 0.5, 0, 12), 0.1, I.wood[0]); for (let i = 0; i < 8; i++) R.line([[0, 0, 0], [cos(i / 8 * TAU) * r, sin(i / 8 * TAU) * r, 0]], 0.13, i % 2 ? I.wood[0] : pick(I.cabins, i)); R.box(0, 0, -0.25, 0.3, 0.5, 0.5, I.wood[0]);
  }));
  for (let i = 0; i < K.cabins; i++) {
    const F = cabinAt(V, M, i), ink = pick(I.cabins, i), C = V.cabin, open = doorK(M, i);
    piece(R, `teleferico:gondola:${i % I.cabins.length}`, F, (R) => cabin(R, V, ink));
    if (isMesh(R)) piece(R, `teleferico:puerta:${i % I.cabins.length}`, hinge(F, [...doorHinge(C), 0], 1, -1, open), (R) => R.at(C.wallM, () => leaf(R, V, ink)));
    // la luz de la góndola en que uno va, y de la que espera
    if (A && night > 0 && !R.shadow && (M.mine != null ? M.mine >> 1 === i : i % 3 === 0)) { const [x, y] = R.ground(F.p[0], F.p[1]); LIVE.emitLight(`${A.id}:gondola${i}`, { x, y, r: V.lampM * R.ppm, rgb: LIVE.hexRgb(I.lamp), heightM: F.p[2] + C.eaveM, intensity: night * 0.9, soft: true, baseM: LIVE.deckZ() }); }
  }
  if (R.shadow || !crew) return;
  for (let i = 0; i < seatCount("cableway", V); i++) {
    if (i === M.mine || !occupied("cableway", V, i, M)) continue;
    const F = seatFrame("cableway", V, rM, M, i);
    R.at(F.p[2] + 1, () => crew.sit(R, `gondola${i}`, V.person, F, { guest: M.seats?.[i], arms: null }));
  }
}
// la misma pieza corrida `dx` a lo largo: la puerta se arma desde su bisagra
const moved = (R, [dx, dy]) => ({ ...R, poly: (pts, ...o) => R.poly(pts.map(([x, y, z]) => [x - dx, y - dy, z]), ...o) });
/** Dónde va la bisagra: en el canto del hueco, sobre la pared de la jícara. La hoja se abre hacia AFUERA, a la plataforma. */
export const doorHinge = (C) => { let i = 0; while (!isDoor(C, i)) i++; return rim(C, i / N * TAU); };
function leaf(R, V, ink) {
  const C = V.cabin, at = doorHinge(C); shell(moved(R, at), V, ink, true);
  const lip = []; for (let i = 0; i <= N; i++) if (isDoor(C, i) || isDoor(C, i - 1)) { const p = rim(C, i / N * TAU, 0.99); lip.push([p[0] - at[0], p[1] - at[1], C.wallM]); } R.line(lip, 0.1, V.inks.rope);
}

function ropes(R, V, L) {
  const I = V.inks, h = V.line.cableM, n = round(L.L / 3), pts = Array.from({ length: n + 1 }, (_, i) => { const { p } = L.at(i / n * L.L); return [p[0], p[1], p[2] + h]; });
  for (let i = 0; i < n; i += 8) { const run = pts.slice(i, i + 9); R.at(run[0][2], () => R.line(run, 0.075, I.cable)); }
}
function towers(R, V) {
  const I = V.inks, h = V.line.cableM, g = V.line.gaugeM / 2;
  for (const { p, pole, one, e: beside, s, f, kind, foot, roof } of cablePosts(V)) {
    const z = p[2] + h, on = (x, y, q) => [p[0] + s[0] * x + f[0] * y, p[1] + s[1] * x + f[1] * y, q], arm = (w, q) => R.line([on(-w, 0, q), on(w, 0, q)], 0.26, I.wood[0]);
    if (one) { lonePost(R, V, { p, pole, s, f, kind, foot, roof, z, on, beside }); continue; }
    R.at(z, () => {
      // de donde agarra el cable: una horqueta y su rodillo a cada lado
      for (const e of [-1, 1]) { R.line([on(e * g, 0, z + 0.62), on(e * g, 0, z + 0.12)], 0.14, I.wood[1]); R.line([on(e * g, -0.5, z + 0.16), on(e * g, 0.5, z + 0.16)], 0.16, I.wood[1]); }
      if (kind === "air") {
        // un tronco solo, entre los dos cables, con sus pies de amigo y sus fajas pintadas
        arm(g + 0.35, z + 0.66); R.line([on(0, 0, foot - 1), on(0, 0, z + 0.95)], 0.5, I.wood[0]);
        for (const e of [-1, 1]) { R.line([on(0, 0, z - 0.5), on(e * (g - 0.2), 0, z + 0.6)], 0.16, I.wood[1]); if (z - foot > 7) R.line([on(0, e * 1.7, foot - 1), on(0, 0, foot + (z - foot) * 0.42)], 0.3, I.wood[1]); }
        I.bands.forEach((ink, i) => { const q = z - 2 - i * 0.34; R.box(p[0], p[1], q, q + 0.24, 0.62, 0.62, ink); });
        rock(R, on(0, 0.7, foot + 0.1), 0.6, I.rock); rock(R, on(0.6, -0.5, foot + 0.1), 0.45, I.rock, 1);
      } else if (kind === "tunnel") arm(V.line.beamM, z + 0.66);
      else { arm(g + 0.35, z + 0.66); for (const e of [-1, 1]) { R.line([on(e * g * 0.8, 0, z + 0.7), on(e * g * 0.5, 0, roof + 0.5)], 0.11, I.rope); R.line([on(e * g, 0, z + 0.7), on(e * (g + 1.6), 0, roof - 0.4)], 0.07, I.rope); } }
    });
  }
}
// el apoyo de UN cable: afuera, un tronco al lado con su brazo; adentro del cerro, colgado de la bóveda o de una viga de pared a pared
function lonePost(R, V, { p, pole, s, f, kind, foot, roof, z, on, beside }) {
  const I = V.inks, b = V.line.besideM * beside;
  R.at(z, () => {
    R.line([on(0, 0, z + 0.62), on(0, 0, z + 0.12)], 0.14, I.wood[1]); R.line([on(0, -0.5, z + 0.16), on(0, 0.5, z + 0.16)], 0.16, I.wood[1]);
    if (kind === "air") {
      R.line([[pole[0], pole[1], foot - 1], [pole[0], pole[1], z + 1]], 0.46, I.wood[0]); R.line([on(b * 1.18, 0, z + 0.66), on(-0.45 * beside, 0, z + 0.66)], 0.26, I.wood[0]); R.line([[pole[0], pole[1], z - 0.6], on(b * 0.45, 0, z + 0.62)], 0.16, I.wood[1]);
      if (z - foot > 7) for (const e of [-1, 1]) R.line([on(b, e * 1.6, foot - 1), [pole[0], pole[1], foot + (z - foot) * 0.42]], 0.28, I.wood[1]);
      I.bands.forEach((ink, i) => { const q = z - 2 - i * 0.34; R.box(pole[0], pole[1], q, q + 0.24, 0.58, 0.58, ink); });
      rock(R, [pole[0] + f[0] * 0.6, pole[1] + f[1] * 0.6, foot + 0.1], 0.55, I.rock); rock(R, [pole[0] + s[0] * 0.5, pole[1] + s[1] * 0.5, foot + 0.1], 0.42, I.rock, 1);
    } else if (kind === "tunnel") R.line([on(-1.7, 0, z + 0.66), on(1.7, 0, z + 0.66)], 0.24, I.wood[0]);
    else { R.line([on(-0.6, 0, z + 0.66), on(0.6, 0, z + 0.66)], 0.22, I.wood[0]); for (const e of [-1, 1]) R.line([on(e * 0.5, 0, z + 0.7), on(e * 0.3, 0, roof + 0.5)], 0.1, I.rope); }
  });
}
// ── LA TERMINAL DE LA ISLA ── su muelle de tablas sobre pilotes de madera; los portones de las dos estaciones, `isleGate.js`
function terminal(R, V, foot) {
  const I = V.inks, [u0, v0, u1, v1] = V.top.deck, w = 0.42, n = round((v1 - v0) / w);
  R.at(0, () => {
    for (let i = 0; i < n; i++) R.box((u0 + u1) / 2, v0 + (i + 0.5) * w, -0.13, -0.01, u1 - u0, w - 0.03, { top: pick(I.plank, floor(rnd(i, 4) * 9)), side: I.wood[0] });
    // las vigas y los pilotes: en pares, arriostrados, hasta el suelo
    for (const x of [u0 + 0.25, u1 - 0.25]) R.line([[x, v0 - 0.2, -0.28], [x, v1 + 0.2, -0.28]], 0.28, I.wood[1]);
    for (const y of [v0 + 0.3, 0, v1 - 0.3]) { for (const x of [u0 + 0.25, u1 - 0.25]) R.line([[x, y, foot(x, y)], [x, y, -0.2]], 0.36, I.wood[0]); const a = [u0 + 0.25, y], b = [u1 - 0.25, y], q = foot(...a) + 1.4; R.line([[...a, q], [...b, -0.5]], 0.16, I.wood[1]); R.line([[...b, q], [...a, -0.5]], 0.16, I.wood[1]); }
    for (const x of [u0 + 0.25, u1 - 0.25]) for (const [a, b] of [[v0 + 0.3, 0], [0, v1 - 0.3]]) { const q = foot(x, a) + 1.4; R.line([[x, a, q], [x, b, -0.5]], 0.15, I.wood[1]); R.line([[x, b, q], [x, a, -0.5]], 0.15, I.wood[1]); }
  });
  const g = 1.64; // la cerca de caña, abierta en cada portón
  const [a, b] = ["in", "out"].map((k) => V.top.gates[k][1] - (V.top.gates.in[1] + V.top.gates.out[1]) / 2), x = u1 - 0.2;
  R.at(1, () => { for (const run of [[[u0 + 0.2, v0], [x, v0], [x, a - g]], [[x, a + g], [x, b - g]], [[x, b + g], [x, v1], [u0 + 0.2, v1]]]) rail(R, run, 1, 0, I.fence); });
}
/** UNA ESTACIÓN: el rancho sobre la rueda. La de la feria (`k` 0), con su cerca y su rótulo hacia las comidas; la de la isla, sobre pilotes. */
function station(R, V, q, k) {
  const I = V.inks, S = V.station, dir = k ? 1 : -1, a = Math.atan2(q.f[1] * dir, q.f[0] * dir), z = q.p[2], [hu, hv] = S.halfM, T = S.roofM, G = isleOf(FERIA.iriria.view3d);
  // en su marco, +x es hacia donde da la puerta de la góndola
  const F = turned(a, [q.p[0], q.p[1], z]), c = cos(a), s = sin(a), foot = (x, y) => (k ? G.height(...toIsleM(V, [q.p[0] + x * c - y * s, q.p[1] + x * s + y * c])) - 1 : 0) - z;
  piece(R, null, F, (R) => {
    R.at(1, () => { for (const x of [-hu, hu]) for (const y of [-hv, hv]) { R.line([[x, y, foot(x, y)], [x, y, T + 0.2]], 0.34, I.wood[0]); if (!R.shadow) R.box(x, y, 1.5, 1.75, 0.46, 0.46, pick(I.bands, x > 0 ? 0 : 1)); } R.line([[0, 0, foot(0, 0)], [0, 0, V.line.cableM - 0.2]], 0.42, I.wood[1]); });
    R.at(T, () => {
      for (const y of [-hv, hv]) R.line([[-hu - 0.4, y, T], [hu + 0.4, y, T]], 0.24, I.wood[1]); for (const x of [-hu, 0, hu]) R.line([[x, -hv - 0.3, T + 0.1], [x, hv + 0.3, T + 0.1]], 0.22, I.wood[1]);
      R.line([[0, 0, V.line.cableM + 0.2], [0, 0, T + 0.1]], 0.3, I.wood[1]);
      const rows = S.thatchRows, m = isMesh(R) ? 12 : 4, w = hu + 0.9, o = hv + 0.8;
      for (const e of [-1, 1]) for (let l = 0; l < rows; l++) for (let i = 0; i < m; i++) { const y0 = e * mix(o, 0, l / rows), y1 = e * mix(o, 0, (l + 1.12) / rows), z0 = T - 0.3 + S.riseM * l / rows, z1 = T - 0.3 + S.riseM * (l + 0.98) / rows, p = mix(-w, w, i / m), r = mix(-w, w, (i + 1) / m), j = (rnd(i, l, k) - 0.5) * 0.12; R.poly([[p, y0, z0 + 0.12 + j], [r, y0, z0 + 0.12 + j], [r, y1, z1 + 0.12], [p, y1, z1 + 0.12]], pick(I.thatch, i + l)); }
      R.line([[-w - 0.1, 0, T - 0.2 + S.riseM], [w + 0.1, 0, T - 0.2 + S.riseM]], 0.34, I.thatch[3]);
      for (const e of [-1, 1]) R.poly([[e * (w - 0.5), -hv, T], [e * (w - 0.5), hv, T], [e * (w - 0.5), 0, T - 0.35 + S.riseM]], I.wood[1]);
      if (!R.shadow) for (let i = 0; i <= 12; i++) for (const e of [-1, 1]) R.glow([mix(-hu, hu, i / 12), e * o, T - 0.28], 0.09, pick(I.bulbs, i));
    });
    if (k) { terminal(R, V, foot); return; }
    // el escalón para subirse
    R.at(0.3, () => { const x = V.line.gaugeM / 2 + V.cabin.halfM[1] + 0.6; R.box(x, 0, -z, V.cabin.stepM - z, 0.85, 2.2, { top: I.plank[0], side: I.wood[0] }); });
  });
  if (k) { const G = gatesOf(V.top); for (const key of ["in", "out"]) isleGate(R, G[key], { text: GATE[key].text, z: V.top.standZ }); return; }
  // la cerca, entera de un portón al otro (`gates.yardM`): por donde salen las góndolas se abre hasta donde ya pasan por encima de la gente
  const Y = V.gates.yardM, g = 1.64, [iu, iv] = V.gates.in, [ou, ov] = V.gates.out;
  R.at(1, () => { for (const run of [[[iu + g, iv], ...Y.slice(1), [ou, ov + g]], [[ou, ov - g], Y[0], [iu - g, iv]]]) rail(R, run, 1, 0, I.fence); });
}
