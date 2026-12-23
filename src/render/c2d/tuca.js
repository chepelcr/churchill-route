// LA TUCA LOCA: el tobogán de troncos. Un canal de tablones sobre pilotes, la cadena que sube la tuca, una ceiba gigante a la que
// el canal le da la vuelta, la caída y la poza. La forma es código; medidas (metros) y tintas son data (`feriaAssets.json →
// tuca.view3d`). Cómo se mueve: `game/coasterTrack.js` (`coaster.water`) y `feriaMotion.js → tucaLog`; el agua, `three/flow.js`.
import { doorK, hinge, occupied, put, seatCount, seatFrame, steady, tucaLog } from "../../game/feriaMotion.js";
import { coasterTrack } from "../../game/coasterTrack.js";
import { rnd } from "../../domain/isle.js";
import { bulbText } from "./bulbFont.js";
import { rail } from "./feriaGates.js";
import { SPECIES, band, cone, isMesh, lump, mix, pick, rock } from "./isleFlora.js";
import { paintSheets, pond, ribbon } from "./isleWater.js";
import { piece } from "./rigPiece.js";
import { thatchRoof } from "./thatch.js";

const TAU = Math.PI * 2, { cos, sin, hypot, max, min, round, floor, abs } = Math;

const cache = new WeakMap();
/** Por dónde va el agua: `lift` dónde empieza la cadena, `brink` dónde se tira, `foot` dónde cae y `out` dónde deja la poza (filas de la vía). */
function course(V) {
  if (cache.has(V)) return cache.get(V);
  const T = coasterTrack(V), N = T.N, z = (i) => T.rows[((i % N) + N) % N].p[2], low = V.coaster.points[0][2], P = V.pool, top = round(T.top / T.L * N);
  const wet = (p) => p[2] < low + 0.3 && hypot((p[0] - P.at[0]) / P.rM[0], (p[1] - P.at[1]) / P.rM[1]) < 1;
  let lift = 0; while (z(lift) < low + 0.06) lift++;
  let brink = top; while (z(brink) - z(brink + 2) < 0.2) brink++;
  let foot = brink; while (!wet(T.rows[foot].p)) foot++;
  let out = foot; while (wet(T.rows[out % N].p)) out++;
  const res = { T, N, low, wet, top, lift, brink, foot, out };
  const w = V.trough.halfM * 1.86, h = V.trough.waterM, at = (i, foam = 0, lift = 0) => { const p = T.rows[((i % N) + N) % N].p; return [p[0], p[1], (lift || p[2]) + h, w, foam]; };
  const run = (a, b, f = () => 0, lift) => Array.from({ length: b - a + 1 }, (_, k) => at(a + k, f(k / (b - a)), lift)), C = V.coaster.water;
  res.sheets = [
    ribbon(run(out - 1, N + lift + 5, (k) => max(0, 0.5 - k * 6), low), C.floatMS, 0), ribbon(run(top - 1, brink), C.floatMS, 0), ribbon(run(brink, foot + 1, (k) => 0.12 + max(0, k - 0.6)), 9, 1),
    pond({ at: P.at, rM: P.rM.map((r) => r - 0.75) }, low + h - 0.01, [T.rows[foot].p[0], T.rows[foot].p[1] + 1.5], 4.5, 0.5),
  ];
  cache.set(V, res);
  return res;
}
const nearRow = (r) => { const s = [r.up[1] * r.f[2] - r.up[2] * r.f[1], r.up[2] * r.f[0] - r.up[0] * r.f[2], r.up[0] * r.f[1] - r.up[1] * r.f[0]]; return { p: r.p, f: r.f, up: r.up, s }; };

// EL CANAL: la artesa de tablones, sus aros, sus bombillos y los pilotes que la paran en el mar
function trough(R, V) {
  const I = V.inks, K = V.trough, { T, N, wet, lift, top } = course(V), H = K.halfM, step = isMesh(R) ? 2 : 4;
  const inner = [[-H, K.lipM], [-H * 0.93, -0.04], [-H * 0.6, K.bottomM], [H * 0.6, K.bottomM], [H * 0.93, -0.04], [H, K.lipM]], outer = inner.map(([y, z], i) => [y * 1.09, z - (i > 1 && i < 4 ? 0.14 : i % 5 ? 0.1 : 0)]);
  const on = (i, [y, z]) => put(nearRow(T.rows[((i % N) + N) % N]), [0, y, z]);
  for (let i = 0; i < N; i += step) {
    const a = T.rows[i], b = i + step; if (wet(a.p) && wet(T.rows[b % N].p)) continue;
    R.at(a.p[2], () => {
      for (let j = 0; j + 1 < inner.length; j++) { R.poly([on(i, inner[j]), on(b, inner[j]), on(b, inner[j + 1]), on(i, inner[j + 1])], pick(I.plank, floor(i / 12) + j)); if (isMesh(R)) R.poly([on(i, outer[j]), on(b, outer[j]), on(b, outer[j + 1]), on(i, outer[j + 1])], pick(I.plank, floor(i / 12) + j + 1)); }
      for (const e of [0, 5]) R.line([on(i, inner[e]), on(b, inner[e])], 0.2, I.beam);
      if (i % (round(K.ribEveryM / (T.L / N) / step) * step) === 0) { R.line(outer.map((q) => on(i, q)), 0.18, I.iron); if (!R.shadow) for (const e of [-1, 1]) R.glow(on(i, [e * (H + 0.14), K.lipM + 0.16]), 0.11, pick(I.bulbs, i / step)); }
    });
  }
  // la cadena de la subida, en su zanja
  R.at(6, () => { for (const e of [-0.16, 0.16]) R.line(Array.from({ length: ceilTo(top - lift, 4) + 1 }, (_, k) => on(min(top, lift + k * 4), [e, K.bottomM + 0.06])), 0.07, I.chain); });
  // los pilotes: dos patas abiertas con su cruz
  const every = round(K.postEveryM / (T.L / N));
  for (let i = floor(every / 2); i < N; i += every) {
    const r = T.rows[i], z = r.p[2]; if (wet(r.p)) continue;
    const s = nearRow(r).s, m = hypot(s[0], s[1]), n = [s[0] / m, s[1] / m], y = z + K.bottomM - 0.1, leg = (e, k) => { const o = H * 0.72 + (y - K.seaM) * 0.13 * k; return [r.p[0] + n[0] * e * o, r.p[1] + n[1] * e * o, mix(y, K.seaM, k)]; };
    R.at(z * 0.5, () => {
      for (const e of [-1, 1]) R.line([leg(e, 0), leg(e, 1)], K.postM, I.beam);
      R.line([leg(-1.25, 0), leg(1.25, 0)], K.postM * 0.9, I.beam);
      for (let q = 0, rows = max(1, round((y + 1) / 4)); q < rows; q++) { const top1 = (y + 1) / (y - K.seaM), a = q / rows * top1, b = (q + 1) / rows * top1; R.line([leg(-1, b), leg(1, b)], K.postM * 0.6, pick(I.bark, q)); R.line([leg(-1, a), leg(1, b)], K.postM * 0.45, pick(I.bark, q + 1)); R.line([leg(1, a), leg(-1, b)], K.postM * 0.45, pick(I.bark, q + 1)); }
    });
  }
}
const ceilTo = (n, k) => Math.ceil(n / k);
// LA POZA: una batea gigante de duelas, con sus aros de hierro, parada en el mar
function pool(R, V) {
  const I = V.inks, P = V.pool, { T, N, low, foot, out } = course(V), n = isMesh(R) ? 52 : 28, top = low + V.trough.waterM + P.wallM, at = (i, k, z) => [P.at[0] + cos(i / n * TAU) * P.rM[0] * k, P.at[1] + sin(i / n * TAU) * P.rM[1] * k, z];
  const doors = [T.rows[foot % N].p, T.rows[out % N].p], open = (i) => doors.some((d) => { const p = at(i + 0.5, 1, 0); return hypot(p[0] - d[0], p[1] - d[1]) < V.trough.halfM + 0.1; });
  R.at(low - 1.4, () => { R.poly(Array.from({ length: n }, (_, i) => at(i, 1, low - 1.5)), I.beam); for (let i = 0; i < 12; i++) { const p = at(i / 12 * n, 0.94, 0); R.line([[p[0], p[1], V.trough.seaM], [p[0], p[1], low - 1.5]], V.trough.postM, I.beam); } });
  for (let i = 0; i < n; i++) { const z = open(i) ? low - 0.4 : top; R.at(z, () => { const q = [at(i, 1, low - 1.6), at(i + 1, 1, low - 1.6), at(i + 1, 1.03, z), at(i, 1.03, z)], w = [at(i, 0.94, low - 1.5), at(i + 1, 0.94, low - 1.5), at(i + 1, 0.96, z), at(i, 0.96, z)]; R.poly(q, pick(I.plank, i)); R.poly(w, pick(I.plank, i + 1)); R.poly([q[3], q[2], w[2], w[3]], I.trim); }); }
  R.at(low, () => { for (const z of [low - 1.2, low - 0.2]) R.line(Array.from({ length: n + 1 }, (_, i) => at(i, 1.04, z)), 0.14, I.iron); });
  if (!R.shadow) R.at(top + 0.2, () => { for (let i = 0; i < n; i += 2) if (!open(i)) R.glow(at(i, 1.01, top + 0.1), 0.1, pick(I.bulbs, i / 2)); });
}
// LA CEIBA: la que manda ahí. El canal le da la vuelta por debajo de la copa
function giant(R, V) {
  const C = V.ceiba, I = V.inks, o = [...C.at, C.footM], h = C.hM, mesh = isMesh(R);
  R.at(-0.5, () => rock(R, [C.at[0], C.at[1], -1.4], V.isletM, I.moss));
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + rnd(i, 3), r = V.isletM * (0.85 + rnd(i, 4) * 0.4); R.at(0, () => rock(R, [C.at[0] + cos(a) * r, C.at[1] + sin(a) * r, -0.3], 0.7 + rnd(i, 5) * 0.8, I.rock, i)); }
  R.at(h * 0.6, () => SPECIES.ceiba(R, o, h, C.rM, C, 0.4));
  if (!mesh) return;
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, k = C.trunkM; R.at(4, () => { for (const e of [-1, 1]) R.poly([[o[0] + cos(a) * k * 0.4, o[1] + sin(a) * k * 0.4, 9.5], [o[0] + cos(a) * k * 1.7, o[1] + sin(a) * k * 1.7, -0.8], [o[0] + cos(a + e * 0.32) * k * 0.62, o[1] + sin(a + e * 0.32) * k * 0.62, -0.8]], C.trunk); }); }
  // los bejucos que cuelgan de la copa, con su flor
  for (let i = 0; i < C.vines; i++) { const a = i * 2.4, r = C.rM * (0.62 + 0.3 * rnd(i, 7)), p = [o[0] + cos(a) * r, o[1] + sin(a) * r], z = o[2] + h * 0.68, l = 1.2 + rnd(i, 8) * 1.5; R.at(z, () => { R.line([[...p, z + 1], [p[0] + 0.12, p[1], z - l]], 0.12, C.crown[1]); lump(R, [p[0] + 0.12, p[1], z - l], 0.24, 0.3, [I.tongue, I.tongue]); }); }
}
function islets(R, V) {
  const I = V.inks;
  V.rocks.forEach(([u, v, r], i) => R.at(0, () => {
    rock(R, [u, v, -0.3], r, I.rock, i); lump(R, [u, v, r * 0.42], r * 0.6, 0.22, I.moss);
    if (r > 1.3) SPECIES.heliconia(R, [u, v, r * 0.4], 2.2, 1, { crown: I.leaf, fruit: [I.tongue, V.inks.signBulb, I.trim] }, i);
  }));
}
// EL ANDÉN: el rancho de palma sobre el canal, y el rótulo hacia la feria
function station(R, V) {
  const I = V.inks, S = V.coaster.station, [u0, u1] = S.u, L = V.landing, G = V.gates, [a0, , a1, v2] = G.rectM, edge = L.edgeM + L.depthM, w = 1.62, track = V.coaster.points[0][1], back = track - V.trough.halfM - 0.9;
  R.at(S.hM, () => { const n = round((u1 - u0) / 0.42); for (let i = 0; i < n; i++) R.box(mix(u0, u1, (i + 0.5) / n), (L.edgeM + edge) / 2, S.hM - 0.14, S.hM, (u1 - u0) / n - 0.03, L.depthM, { top: i % 2 ? I.platform : I.plank[0], side: I.platformSide }); for (const v of [L.edgeM + 0.12, edge - 0.12]) R.box(0, v, S.hM - 0.4, S.hM - 0.14, u1 - u0, 0.2, I.beam); });
  const g = G.in[0], stairs = [g, G.out[0]].sort((a, b) => a - b);
  for (const [a, b] of [[u0, stairs[0] - w / 2 - 0.15], [stairs[0] + w / 2 + 0.15, stairs[1] - w / 2 - 0.15], [stairs[1] + w / 2 + 0.15, u1]]) rail(R, [[a, edge], [b, edge]], 0.95, S.hM, I.trim);
  for (const e of [u0, u1]) rail(R, [[e, edge], [e, L.edgeM]], 0.95, S.hM, I.trim);
  // la cerca de abajo, abierta en las dos puertas
  const gap = 1.64; for (const [a, b] of [[a0, stairs[0] - gap], [stairs[0] + gap, stairs[1] - gap], [stairs[1] + gap, a1]]) rail(R, [[a, v2], [b, v2]], 1, 0, I.trim);
  for (const e of [a0, a1]) rail(R, [[e, v2], [e, edge - 0.3]], 1, 0, I.trim);
  R.at(S.roofM + 1, () => {
    for (let i = 0; i <= 3; i++) for (const v of [back, edge - 0.14]) {
      // las de atrás, corridas: por esa esquina entra la tuca
      const u = mix(v === back ? -2.4 : u0 + 0.2, u1 - 0.2, i / 3); R.line([[u, v, v === back ? V.trough.seaM : 0], [u, v, S.roofM + 0.1]], 0.26, I.beam); }
    thatchRoof(R, { u: [u0, u1], v: [back, edge], z: S.roofM, riseM: S.riseM, rows: S.thatchRows, inks: I.thatch });
    if (!R.shadow) for (let i = 0; i <= 18; i++) R.glow([mix(u0, u1, i / 18), edge + 0.8, S.roofM - 0.5], 0.1, pick(I.bulbs, i));
  });
  const N = V.sign, half = ((N.text.length * 6 - 1) / 2 + 2) * N.cellM, v = edge + N.outM;
  R.at(N.zM + 1, () => {
    R.box(0, v - 0.12, N.zM - N.halfM, N.zM + N.halfM, half * 2, 0.2, I.signBoard);
    for (const z of [-1, 1]) R.line([[-half, v, N.zM + z * N.halfM], [half, v, N.zM + z * N.halfM]], 0.18, I.trim);
    for (const e of [-1, 1]) R.line([[e * (half - 0.6), v - 0.3, S.roofM - 1], [e * (half - 0.6), v - 0.3, N.zM + 0.6]], 0.22, I.beam);
    if (!R.shadow) for (const [c, r] of bulbText(N.text)) R.glow([c * N.cellM, v + 0.06, N.zM + r * N.cellM], N.bulbM, I.signBulb);
  });
}
function wheelStand(R, V) { const Q = V.wheel, I = V.inks; for (const e of [-1, 1]) R.at(Q.hubM, () => { const v = Q.at[1] + e * (Q.wM / 2 + 0.35); for (const x of [-1, 1]) R.line([[Q.at[0] + x * 1.3, v, V.trough.seaM], [Q.at[0], v, Q.hubM + 0.2]], 0.28, I.beam); }); }
// la rueda de agua, que mueve la cadena
function waterwheel(R, V, M) {
  const Q = V.wheel, I = V.inks, a = -M.clock * Q.speed * TAU, F = { p: [...Q.at, Q.hubM], f: [cos(a), 0, sin(a)], up: [-sin(a), 0, cos(a)], s: [0, 1, 0] };
  piece(R, "tuca:rueda", F, (R) => R.at(0, () => {
    const n = 20, ring = (r, y) => Array.from({ length: n + 1 }, (_, i) => [cos(i / n * TAU) * r, y, sin(i / n * TAU) * r]);
    for (const e of [-1, 1]) { R.line(ring(Q.rM, e * Q.wM / 2), 0.2, I.bark[0]); R.line(ring(Q.rM * 0.62, e * Q.wM / 2), 0.13, I.bark[1]); }
    R.line([[0, -Q.wM * 0.9, 0], [0, Q.wM * 0.9, 0]], 0.34, I.iron);
    for (let i = 0; i < Q.blades; i++) { const c = cos(i / Q.blades * TAU), s = sin(i / Q.blades * TAU), y = Q.wM / 2; for (const e of [-1, 1]) R.line([[0, e * y, 0], [c * Q.rM, e * y, s * Q.rM]], 0.13, I.bark[2]); for (const ink of [pick(I.plank, i)]) R.poly([[c * Q.rM * 0.66, -y, s * Q.rM * 0.66], [c * Q.rM * 1.08, -y, s * Q.rM * 1.08], [c * Q.rM * 1.08, y, s * Q.rM * 1.08], [c * Q.rM * 0.66, y, s * Q.rM * 0.66]], ink); }
  }), { pixel: "fauna" });
}

// LA TUCA: el tronco hueco, con su corteza, sus bancas y la cara de loca
function log(R, V, F, M) {
  const L = V.log, I = V.inks, l = L.lengthM / 2, h = L.halfM, rim = L.rimM, z1 = 0.34;
  piece(R, "tuca:tronco", F, (R) => R.at(rim, () => {
    const P = [[-h, z1], [-h * 0.86, 0], [-h * 0.48, -0.2], [h * 0.48, -0.2], [h * 0.86, 0], [h, z1]];
    for (let j = 0; j + 1 < P.length; j++) R.poly([[-l, ...P[j]], [l, ...P[j]], [l, ...P[j + 1]], [-l, ...P[j + 1]]], pick(I.bark, j));
    R.box(0, 0, L.floorM - 0.05, L.floorM, l * 2 - 0.1, h * 2 - 0.12, I.inside);
    // los costados, cada uno con el portillo de su banca
    const cuts = [-l, ...[...L.seatsM].sort((a, b) => a - b).flatMap((x) => [x + L.doorM[0], x + L.doorM[1]]), l];
    for (const e of [-1, 1]) for (let i = 0; i < cuts.length; i += 2) { const w = cuts[i + 1] - cuts[i]; R.box((cuts[i] + cuts[i + 1]) / 2, e * (h - 0.09), z1 - 0.1, rim, w, 0.18, { top: I.wood[0], side: pick(I.bark, i / 2) }); }
    for (const x of L.seatsM) { R.box(x - 0.3, 0, L.floorM, L.floorM + L.benchM, 0.5, h * 2 - 0.4, { top: I.bench, side: I.wood[1] }); R.box(x - 0.6, 0, L.floorM, L.floorM + 1.05, 0.12, h * 2 - 0.4, I.wood[1]); }
    // las dos puntas: la madera cortada, con sus anillos
    for (const e of [-1, 1]) {
      const face = [...P, [h, rim], [h * 0.72, rim + 0.36], [0, rim + 0.5], [-h * 0.72, rim + 0.36], [-h, rim]], at = (x, k) => face.map(([y, z]) => [x, y * k, 0.48 + (z - 0.48) * k]);
      R.poly(at(e * l, 1), I.wood[0]); R.poly(at(e * (l - 0.2), 1), I.wood[1]); band(R, at(e * l, 1), at(e * (l - 0.2), 1), I.bark);
      if (!R.shadow) for (const k of [0.35, 0.62, 0.88]) { const q = at(e * (l + 0.015), k); R.line([...q, q[0]], 0.05, I.wood[1]); }
    }
    for (const e of [-1, 1]) { R.ball([l - 0.12, e * 0.44, rim + 0.56], 0.34, I.eye); R.ball([l + 0.14, e * 0.38, rim + 0.62], 0.16, I.pupil); }
    if (!R.shadow) { R.line([-0.55, -0.3, 0, 0.3, 0.55].map((y) => [l + 0.04, y, 0.42 - (0.3 - y * y) * 0.7]), 0.1, I.pupil); R.box(l + 0.07, 0.2, 0.02, 0.24, 0.08, 0.3, I.tongue); }
    // un gajo que todavía tiene hojas
    R.line([[-l + 0.5, h - 0.1, 0.5], [-l + 0.2, h + 0.42, 1]], 0.2, I.bark[1]); for (const [x, y, z, k] of [[0.1, 0.5, 1.15, 0], [0.32, 0.36, 1.22, 1], [0, 0.3, 1.3, 1]]) lump(R, [-l + x, h + y - 0.1, z], 0.26, 0.2, [I.leaf[k], I.leaf[k]]);
  }), { pixel: "fauna" });
  L.seatsM.forEach((x, i) => { for (const e of [-1, 1]) piece(R, "tuca:portillo", hinge(F, [x + L.doorM[1], e * (h - 0.09), z1 - 0.08], -1, e, doorK(M, i, e)), (R) => R.at(0.3, () => { const w = L.doorM[1] - L.doorM[0]; R.box(w / 2, 0, 0, rim - z1 + 0.04, w - 0.04, 0.12, { top: I.wood[0], side: I.wood[1] }); })); });
}
// EL SALPICÓN: dos alas de agua que se abren cuando la tuca entra a la poza, y la bruma que dejan
function splash(R, V, M, t) {
  const S = V.splash, { T, N, low, foot } = course(V), z = low + V.trough.waterM, ink = V.waterLook.foam, age = M.splash == null ? 99 : M.clock - M.splash;
  if (age < S.forS && !R.shadow) {
    const drop = (p, c) => piece(R, "tuca:gota", { p, f: [c, 0, 0], up: [0, 0, c], s: [0, c, 0] }, (R) => R.at(0, () => R.box(0, 0, -1, 1, 2, 2, ink)));
    for (let i = 0; i < S.n; i++) {
      const born = rnd(i, 1) * 0.55, a = age - born; if (a < 0) continue;
      const r = T.rows[(foot + round(born * 9 / (T.L / N))) % N], e = i % 2 ? 1 : -1, k = 1 - born, side = e * mix(...S.sideMS, rnd(i, 2)) * k, up = mix(...S.upMS, rnd(i, 3)) * k, go = (rnd(i, 4) - 0.2) * 3, h = up * a - 4.9 * a * a; if (h < 0) continue;
      const n = [-r.f[1], r.f[0]], x = V.log.halfM * e + side * a;
      drop([r.p[0] + n[0] * x + r.f[0] * go * a, r.p[1] + n[1] * x + r.f[1] * go * a, z + h], 0.05 + 0.07 * rnd(i, 5));
    }
    R.at(z + 2, () => { for (let i = 0; i < S.puffs; i++) { const born = rnd(i, 11) * 0.5, q = (age - born) / (S.forS - 0.4); if (q < 0 || q > 1) continue; const r = T.rows[(foot + round(born * 9 / (T.L / N))) % N], e = i % 2 ? 1 : -1, x = e * (V.log.halfM + q * 3.4 * rnd(i, 12)); R.puff([r.p[0] - r.f[1] * x, r.p[1] + r.f[0] * x, z + 0.4 + 5 * q * (1 - q * 0.75) * rnd(i, 13)], mix(...S.puffM, q), ink, 0.7 * (1 - q)); } });
  }
  // la espuma que abre con la nariz, y la que hierve donde cae el chorro
  if (R.shadow) return;
  const F = tucaLog(V, M), v = M.v || 0;
  if (v > 0.4 && F.p[2] < low + 0.2) R.at(z, () => { for (let i = 0; i < 8; i++) { const q = (t * 1.6 + i / 8) % 1, e = i % 2 ? 1 : -1, p = put(F, [V.log.lengthM / 2 - q * 3.4, e * (V.log.halfM * 0.8 + q * 0.7), 0.3]); R.dot(p, 0.12 * (1 - q) * min(1.6, v / 2), ink); } });
  const p = T.rows[foot].p; R.at(z + 0.5, () => { for (let i = 0; i < 7; i++) { const q = (t / 1.5 + i / 7) % 1; R.puff([p[0] + (rnd(i, 21) - 0.5) * 2.8, p[1] + (rnd(i, 22) - 0.3) * 1.6, z + 0.15 + q * 0.8], 0.35 + q * 0.7, ink, 0.34 * (1 - q)); } });
}

/** El juego entero. `part`: lo quieto o lo que se mueve, por aparte (`attractions.js → SPLIT`). */
export function flume(R, { rM, t, ph, V, crew, M = steady(V, t, ph), part = null }) {
  if (part !== "live") { trough(R, V); pool(R, V); giant(R, V); islets(R, V); station(R, V); wheelStand(R, V); }
  if (part === "still") return;
  const { T, N, low, sheets, lift, top } = course(V);
  if (!R.shadow) { if (isMesh(R)) R.water("tuca:agua", sheets, V.waterLook, t); else R.at(low + 0.3, () => paintSheets(R, sheets, V.waterLook, t)); }
  waterwheel(R, V, M);
  // los dientes de la cadena, que nunca para
  const len = (top - lift) * T.L / N, s0 = lift * T.L / N; for (let i = 0; i < 9; i++) { const s = s0 + ((i / 9 + t * V.coaster.liftMS / len) % 1) * len; piece(R, "tuca:diente", tooth(T.at(s), V), (R) => R.at(0.1, () => R.box(0, 0, 0, 0.16, 0.14, 0.6, V.inks.iron))); }
  log(R, V, tucaLog(V, M), M); splash(R, V, M, t);
  if (R.shadow || !crew) return;
  for (let i = 0; i < seatCount("flume", V); i++) {
    if (i === M.mine || !occupied("flume", V, i, M)) continue;
    const F = seatFrame("flume", V, rM, M, i), fast = (M.v || 0) > 4.5;
    R.at(F.p[2] + 1, () => crew.sit(R, `tuca${i}`, V.person, F, { guest: M.seats?.[i], arms: fast || sin(t * 0.7 + i * 2.4) > 0.75 ? "raised" : null }));
  }
}
const tooth = (G, V) => ({ p: put(G, [0, 0, V.trough.bottomM + 0.05]), f: G.f, up: G.up, s: G.s });
