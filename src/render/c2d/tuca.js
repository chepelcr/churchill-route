// LA TUCA LOCA: el tobogán de troncos de la isla. Las gradas que bajan de la feria al embarcadero, la laguna con su ceiba gigante,
// el canal de tablones que sube por la montaña con su cadena, y la cascada por la que se tira otra vez a la laguna. La forma es
// código; medidas (metros) y tintas son data (`feriaAssets.json → tuca.view3d`). El terreno —la cala, la laguna, el lomo de piedra de
// la cascada— es de la isla (`domain/isle.js`). Cómo se mueve: `game/coasterTrack.js` (`coaster.water`) y `feriaMotion.js → tucaLog`.
import { doorK, hinge, occupied, put, seatCount, seatFrame, steady, tucaLog } from "../../game/feriaMotion.js";
import { coasterTrack } from "../../game/coasterTrack.js";
import { flumePosts, isleOf, rnd } from "../../domain/isle.js";
import FERIA from "./feriaAssets.json" with { type: "json" };
import { rail } from "./feriaGates.js";
import { SPECIES, band, cone, isMesh, lump, mix, pick, rock } from "./isleFlora.js";
import { paintSheets, pond, ribbon } from "./isleWater.js";
import { piece } from "./rigPiece.js";
import { thatchRoof } from "./thatch.js";

const ISLE = FERIA.iriria.view3d, [HU, HV] = ISLE.isle.flume.at;
/** De la isla al marco del juego. */
const here = ([u, v, z]) => [v - HV, HU - u, z];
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
  // donde cae, la laguna queda abierta; unos metros después el tronco entra otra vez al canal de tablones (`mouth`), que cruza la laguna hasta el muelle
  const mouth = foot + round(V.trough.mouthM / (T.L / N));
  const res = { T, N, low, wet, top, lift, brink, foot, out, mouth };
  const w = V.trough.halfM * 1.86, h = V.trough.waterM, at = (i, foam = 0, lift = 0) => { const p = T.rows[((i % N) + N) % N].p; return [p[0], p[1], (lift || p[2]) + h, w, foam]; };
  // los chorros de los lados, más bajos, que saltan sobre la piedra
  const beside = (a, b, e) => Array.from({ length: b - a + 1 }, (_, k) => { const q = T.rows[(a + k) % N], l = hypot(q.f[0], q.f[1]), o = e * (V.trough.halfM + 1.15 + sin(k * 0.5 + e) * 0.18), j = k / (b - a); return [q.p[0] - q.f[1] / l * o, q.p[1] + q.f[0] / l * o, max(low + h, q.p[2] - 0.62 + sin(k * 0.8 + e * 2) * 0.1), 2.3, 0.35 + 0.4 * j]; });
  const run = (a, b, f = () => 0, lift) => Array.from({ length: b - a + 1 }, (_, k) => at(a + k, f(k / (b - a)), lift)), C = V.coaster.water;
  res.sheets = [
    ribbon(run(mouth - 2, N + lift + 5, (k) => max(0, 0.5 - k * 6), low), C.floatMS, 0), ribbon(run(top - 1, brink), C.floatMS, 0), ribbon(run(brink, foot + 1, (k) => 0.12 + max(0, k - 0.6)), 9, 1), ribbon(beside(brink + 2, foot + 1, 1), 8, 1), ribbon(beside(brink + 2, foot + 1, -1), 8, 1),
    pond({ at: P.at, rM: P.rM }, low + h - 0.01, T.rows[(foot + 3) % N].p, 6, 0.5),
  ];
  // la laguna sabe cuánta agua tiene debajo, igual que las de la isla: el terreno de la cala está excavado ahí
  const G = isleOf(ISLE), pool = res.sheets.at(-1); pool.bed = true; pool.P.forEach((row, j) => row.forEach((p, i) => { pool.Q[j][i][2] = p[2] - G.height(HU - p[1], HV + p[0]); }));
  cache.set(V, res);
  return res;
}
const nearRow = (r) => { const s = [r.up[1] * r.f[2] - r.up[2] * r.f[1], r.up[2] * r.f[0] - r.up[0] * r.f[2], r.up[0] * r.f[1] - r.up[1] * r.f[0]]; return { p: r.p, f: r.f, up: r.up, s }; };

// EL CANAL: la artesa de tablones, sus aros, sus bombillos y los pilotes que la paran en la ladera. En la cascada es de piedra
export function trough(R, V) {
  const I = V.inks, K = V.trough, { T, N, wet, lift, top, foot, mouth } = course(V), S = V.coaster.station, H = K.halfM, step = isMesh(R) ? 2 : 4;
  const inner = [[-H, K.lipM], [-H * 0.93, -0.04], [-H * 0.6, K.bottomM], [H * 0.6, K.bottomM], [H * 0.93, -0.04], [H, K.lipM]], outer = inner.map(([y, z], i) => [y * 1.09, z - (i > 1 && i < 4 ? 0.14 : i % 5 ? 0.1 : 0)]);
  const row = (i) => T.rows[((i % N) + N) % N], edge = V.dock.edgeV;
  // frente al muelle la pared del canal va pegada a su canto (`cm` más adentro): el muelle nunca queda montado sobre la artesa
  const on = (i, [y, z], cm = 0) => { const p = put(nearRow(row(i)), [0, y, z]); return p[1] > edge - cm && p[2] < 0 && p[1] < 0 ? [p[0], edge - cm, p[2]] : p; };
  // dentro de la laguna los costados suben un poco más, menos frente al muelle, por donde se aborda
  const side = (i) => { const p = row(i).p, u = max(S.u[0] - p[0], p[0] - V.gates.out[0] + 1); return wet(p) ? K.wetM * (p[1] > S.roofV[0] - 1 ? max(0, min(1, u)) : 1) : 0; }, lip = (i, [y, z]) => [y, z > 0 ? z + side(i) : z];
  for (let i = 0; i < N; i += step) {
    const a = T.rows[i], b = i + step; if (i >= foot && i < mouth) continue;
    const falls = a.f[2] < -0.3, ink = falls ? I.rock : I.plank;
    R.at(a.p[2], () => {
      for (let j = 0; j + 1 < inner.length; j++) { R.poly([on(i, lip(i, inner[j]), 0.1), on(b, lip(b, inner[j]), 0.1), on(b, lip(b, inner[j + 1]), 0.1), on(i, lip(i, inner[j + 1]), 0.1)], pick(ink, floor(i / 12) + j)); if (isMesh(R)) R.poly([on(i, lip(i, outer[j])), on(b, lip(b, outer[j])), on(b, lip(b, outer[j + 1])), on(i, lip(i, outer[j + 1]))], pick(I.plank, floor(i / 12) + j + 1)); }
      if (falls) {
        // la laja que la sostiene —por debajo pasa el sendero— y las piedras de la orilla
        const w = H + 2.5, c = (e, z) => [on(i, [e * w, z]), on(b, [e * w, z])], [p, q] = c(-1, -0.95), [s, u] = c(1, -0.95), [p2, q2] = c(-1, -1.4), [s2, u2] = c(1, -1.4);
        R.poly([p, q, u, s], I.rock[1]); if (isMesh(R)) { R.poly([p2, q2, u2, s2], I.rock[2]); R.poly([p, q, q2, p2], I.rock[0]); R.poly([s, u, u2, s2], I.rock[0]); }
        if (i % 4 === 0) for (const e of [-1, 1]) { rock(R, on(i, [e * (H + 0.15), 0.12]), 0.42 + rnd(i, e) * 0.2, I.rock, i); rock(R, on(i, [e * (H + 2.35 + rnd(i, 3) * 0.5), -0.75]), 0.6 + rnd(i, e, 1) * 0.5, I.rock, i + 1); if (i % 12 === 0) lump(R, on(i, [e * (H + 2.4), -0.3]), 0.6, 0.3, I.moss); }
        return;
      }
      for (const e of [0, 5]) R.line([on(i, lip(i, inner[e]), 0.1), on(b, lip(b, inner[e]), 0.1)], 0.2, I.beam);
      if (i % (round(K.ribEveryM / (T.L / N) / step) * step) === 0) { R.line(outer.map((q) => on(i, lip(i, q))), 0.18, I.iron); if (!R.shadow) for (const e of [-1, 1]) { const q = on(i, [e * (H + 0.14), K.lipM + 0.16 + side(i)]); if (q[1] !== edge) R.glow(q, 0.11, pick(I.bulbs, i / step)); } }
    });
  }
  // los pilotes del canal dentro del agua: uno a cada lado, con su travesaño por debajo
  for (let i = mouth, n = round(K.wetPostM / (T.L / N)); i < N; i += n) if (wet(row(i).p) && row(i).p[1] < S.roofV[0] - 1) R.at(row(i).p[2], () => {
    for (const e of [-1, 1]) R.line([on(i, [e * (H + 0.2), -2.4]), on(i, [e * (H + 0.2), K.lipM + side(i) + 0.3])], K.postM * 0.8, I.beam);
    R.line([on(i, [-H - 0.2, K.bottomM - 0.2]), on(i, [H + 0.2, K.bottomM - 0.2])], K.postM * 0.6, I.beam);
  });
  // la cadena de la subida, en su zanja
  R.at(6, () => { for (const e of [-0.16, 0.16]) R.line(Array.from({ length: ceilTo(top - lift, 4) + 1 }, (_, k) => on(min(top, lift + k * 4), [e, K.bottomM + 0.06])), 0.07, I.chain); });
  // los pilotes: dos patas abiertas con su cruz, donde la ladera queda lejos (`isle.js → flumePosts`)
  for (const q of flumePosts(ISLE)) {
    const o = here(q.top), n = [q.n[1], -q.n[0]], feet = q.feet.map((f) => f && here(f)), head = (e) => [o[0] + n[0] * e * H * 0.72, o[1] + n[1] * e * H * 0.72, o[2]], leg = (e, k) => { const a = head(e), b = feet[e < 0 ? 0 : 1]; return a.map((x, j) => mix(x, b[j], k)); };
    R.at(o[2] * 0.5, () => {
      for (const e of [-1, 1]) if (feet[e < 0 ? 0 : 1]) R.line([leg(e, 0), leg(e, 1)], K.postM, I.beam);
      R.line([head(-1.25), head(1.25)], K.postM * 0.9, I.beam); if (!feet[0] || !feet[1]) return;
      for (let k = 0, rows = max(1, round((o[2] - feet[0][2]) / 4)); k < rows; k++) { const a = k / rows * 0.9, b = (k + 1) / rows * 0.9; R.line([leg(-1, b), leg(1, b)], K.postM * 0.6, pick(I.bark, k)); R.line([leg(-1, a), leg(1, b)], K.postM * 0.45, pick(I.bark, k + 1)); R.line([leg(1, a), leg(-1, b)], K.postM * 0.45, pick(I.bark, k)); }
    });
  }
}
const ceilTo = (n, k) => Math.ceil(n / k);
// LA CEIBA: la que manda ahí, en su islote en medio de la laguna
function giant(R, V) {
  const C = V.ceiba, I = V.inks, o = [...C.at, C.footM], h = C.hM, mesh = isMesh(R), z0 = course(V).low + V.trough.waterM;
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + rnd(i, 3), r = V.isletM * (0.85 + rnd(i, 4) * 0.4); R.at(0, () => rock(R, [C.at[0] + cos(a) * r, C.at[1] + sin(a) * r, z0 + 0.1], 0.7 + rnd(i, 5) * 0.8, I.rock, i)); }
  R.at(h * 0.6, () => SPECIES.ceiba(R, o, h, C.rM, C, 0.4));
  if (!mesh) return;
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, k = C.trunkM; R.at(4, () => { for (const e of [-1, 1]) R.poly([[o[0] + cos(a) * k * 0.4, o[1] + sin(a) * k * 0.4, o[2] + 7], [o[0] + cos(a) * k * 1.7, o[1] + sin(a) * k * 1.7, o[2] - 0.2], [o[0] + cos(a + e * 0.32) * k * 0.62, o[1] + sin(a + e * 0.32) * k * 0.62, o[2] - 0.2]], C.trunk); }); }
  // los bejucos que cuelgan de la copa, con su flor
  for (let i = 0; i < C.vines; i++) { const a = i * 2.4, r = C.rM * (0.62 + 0.3 * rnd(i, 7)), p = [o[0] + cos(a) * r, o[1] + sin(a) * r], z = o[2] + h * 0.68, l = 1.2 + rnd(i, 8) * 1.5; R.at(z, () => { R.line([[...p, z + 1], [p[0] + 0.12, p[1], z - l]], 0.12, C.crown[1]); lump(R, [p[0] + 0.12, p[1], z - l], 0.24, 0.3, [I.tongue, I.tongue]); }); }
}
function islets(R, V) {
  const I = V.inks, z = course(V).low + V.trough.waterM - 0.3;
  V.rocks.forEach(([u, v, r], i) => R.at(z, () => {
    rock(R, [u, v, z], r, I.rock, i); lump(R, [u, v, z + r * 0.72], r * 0.6, 0.22, I.moss);
    if (r > 1.3) SPECIES.heliconia(R, [u, v, z + r * 0.7], 2.2, 1, { crown: I.leaf, fruit: [I.tongue, V.inks.signBulb, I.trim] }, i);
  }));
}
// EL EMBARCADERO: las gradas que bajan de la feria, el muelle pegado a la laguna con su techo de palma, y el rótulo arriba
function station(R, V) {
  const I = V.inks, S = V.coaster.station, [u0, u1] = S.u, D = V.dock, [a0, , a1, v2] = V.gates.rectM, h = D.halfM, n = round(-D.hM / D.stepM), run = (D.topV - D.footV) / n, foot = D.hM - 1.4;
  // arriba, la plataforma de tablones entre el portón y las gradas
  R.at(0.1, () => { const m = round((v2 - D.topV) / 0.42), d = (v2 - D.topV) / m; for (let i = 0; i < m; i++) R.box(0, D.topV + (i + 0.5) * d, -0.12, 0.03, h * 2 + 0.3, d - 0.03, { top: i % 2 ? I.platform : I.plank[0], side: I.platformSide }); R.box(0, D.topV + 0.1, -0.4, -0.12, h * 2 + 0.3, 0.22, I.beam); });
  // las gradas: tablones gruesos sobre sus vigas
  for (let i = 1; i < n; i++) { const z = D.hM * i / n, v = D.topV - (i - 0.5) * run; R.at(z, () => R.box(0, v, z - 0.14, z, h * 2, run + 0.06, { top: pick(I.plank, i), side: I.platformSide })); }
  R.at(D.hM / 2, () => { for (const e of [-1, -0.34, 0.34, 1]) { R.line([[e * (h - 0.15), D.topV, -0.3], [e * (h - 0.15), D.footV, D.hM - 0.25]], 0.26, I.beam); R.line([[e * (h - 0.15), (D.topV + D.footV) / 2, D.hM / 2 - 0.2], [e * (h - 0.15), (D.topV + D.footV) / 2, foot]], 0.24, I.beam); } });
  for (const e of [-1, 0, 1]) R.at(0.6, () => {
    const u = e * (h - 0.06), at = (k, z) => [u, mix(D.topV, D.footV, k), mix(0, D.hM, k) + z];
    for (const k of [0, 0.5, 1]) { R.line([at(k, 0), at(k, 1.05)], 0.16, I.beam); if (!R.shadow) R.glow(at(k, 1.16), 0.1, pick(I.bulbs, k * 2 + e + 1)); }
    for (const z of [0.5, 1]) R.line([at(0, z), at(1, z)], 0.1, I.trim);
  });
  // el muelle
  R.at(D.hM, () => { const m = round(h * 2 / 0.42), d = D.footV - D.edgeV, v = (D.footV + D.edgeV) / 2; for (let i = 0; i < m; i++) R.box(mix(-h, h, (i + 0.5) / m), v, D.hM - 0.14, D.hM, h * 2 / m - 0.03, d, { top: i % 2 ? I.platform : I.plank[0], side: I.platformSide }); R.box(0, D.edgeV + 0.12, D.hM - 0.42, D.hM - 0.14, h * 2, 0.2, I.beam); for (let i = 0; i <= 5; i++) R.line([[mix(-h + 0.2, h - 0.2, i / 5), D.edgeV + 0.2, D.hM - 0.2], [mix(-h + 0.2, h - 0.2, i / 5), D.edgeV + 0.2, foot]], 0.26, I.beam); });
  // por la punta de la isla se sale: ahí la baranda se abre (`gates.out`)
  rail(R, [[-h, D.footV], [-h, D.edgeV + 0.1]], 0.95, D.hM, I.trim);
  for (const v of [D.footV, D.edgeV + 0.1]) rail(R, [[v === D.footV ? h : h + 0.4, v], [V.gates.out[0] - 0.2, v]], 0.95, D.hM, I.trim);
  R.at(D.hM, () => { const g = V.gates.out, x = g[0] + 0.3, n = round((x - h) / 0.42); for (let i = 0; i < n; i++) R.box(mix(h, x, (i + 0.5) / n), g[1], D.hM - 0.14, D.hM, (x - h) / n - 0.03, D.footV - D.edgeV, { top: i % 2 ? I.platform : I.plank[0], side: I.platformSide }); for (let i = 1; i <= 3; i++) for (const v of [D.footV - 0.2, D.edgeV + 0.2]) R.line([[mix(h, x, i / 3) - 0.2, v, D.hM - 0.14], [mix(h, x, i / 3) - 0.2, v, foot]], 0.26, I.beam); });
  // arriba, la cerca con su puerta de entrada, y la baranda del canto a los lados de las gradas
  const door = V.gates.in[0], gap = 1.64;
  for (const [a, b] of [[a0, door - gap], [door + gap, a1]]) rail(R, [[a, v2], [b, v2]], 1, 0, I.trim);
  for (const e of [-1, 1]) rail(R, [[e * a1, v2], [e * a1, D.topV + 0.1], [e * h, D.topV + 0.1]], 1, 0, I.trim);
  const [back, front] = S.roofV;
  R.at(S.roofM + 1, () => {
    // los horcones: adelante en el muelle, atrás en el agua; por la esquina de atrás entra la tuca
    for (let i = 0; i <= 3; i++) for (const v of [back, front]) { const u = mix(v === back ? S.backFrom : u0 + 0.7, u1 - 0.7, i / 3); R.line([[u, v, v === back ? foot : D.hM], [u, v, S.roofM + 0.1]], 0.26, I.beam); }
    thatchRoof(R, { u: [u0, u1], v: [back, front], z: S.roofM, riseM: S.riseM, rows: S.thatchRows, inks: I.thatch });
    if (!R.shadow) for (let i = 0; i <= 18; i++) R.glow([mix(u0, u1, i / 18), front + 0.8, S.roofM - 0.5], 0.1, pick(I.bulbs, i));
  });
}
// el marco de la rueda: de canto al canal (`deg`), con el eje hacia él
const wheelAxes = (Q) => { const a = Q.deg * Math.PI / 180; return { h: [cos(a), sin(a)], s: [-sin(a), cos(a)] }; };
function wheelStand(R, V) {
  const Q = V.wheel, I = V.inks, { h, s } = wheelAxes(Q), on = (x, y, z) => [Q.at[0] + h[0] * x + s[0] * y, Q.at[1] + h[1] * x + s[1] * y, z];
  for (const y of [-(Q.wM / 2 + 0.35), Q.axleM - 0.3]) R.at(Q.hubM, () => { for (const x of [-1, 1]) R.line([on(x * 1.3, y, Q.hubM - 2.6), on(0, y, Q.hubM + 0.2)], 0.28, I.beam); });
}
// la rueda de agua, que mueve la cadena
function waterwheel(R, V, M) {
  const Q = V.wheel, I = V.inks, a = -M.clock * Q.speed * TAU, { h, s } = wheelAxes(Q), F = { p: [...Q.at, Q.hubM], f: [h[0] * cos(a), h[1] * cos(a), sin(a)], up: [-h[0] * sin(a), -h[1] * sin(a), cos(a)], s: [...s, 0] };
  piece(R, "tuca:rueda", F, (R) => R.at(0, () => {
    const n = 20, ring = (r, y) => Array.from({ length: n + 1 }, (_, i) => [cos(i / n * TAU) * r, y, sin(i / n * TAU) * r]);
    for (const e of [-1, 1]) { R.line(ring(Q.rM, e * Q.wM / 2), 0.2, I.bark[0]); R.line(ring(Q.rM * 0.62, e * Q.wM / 2), 0.13, I.bark[1]); }
    // el eje llega hasta el canal: su piñón es el que le da vuelta a la cadena que sube los troncos
    R.line([[0, -Q.wM * 0.9, 0], [0, Q.axleM, 0]], 0.34, I.iron); for (const y of [Q.axleM - 0.12, Q.axleM + 0.12]) R.line(Array.from({ length: 13 }, (_, i) => [cos(i / 12 * TAU) * 0.62, y, sin(i / 12 * TAU) * 0.62]), 0.16, I.iron); for (let i = 0; i < 4; i++) R.line([[0, Q.axleM, 0], [cos(i / 4 * TAU) * 0.62, Q.axleM, sin(i / 4 * TAU) * 0.62]], 0.13, I.beam);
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
  if (part !== "live") { trough(R, V); giant(R, V); islets(R, V); station(R, V); wheelStand(R, V); }
  if (part === "still") return;
  const { T, N, low, sheets, lift, top } = course(V);
  if (!R.shadow) { if (isMesh(R)) R.water("tuca:agua", sheets, V.waterLook, t, false, { F: tucaLog(V, M), half: [V.log.lengthM / 2 - 0.05, V.log.halfM - 0.06] }); else R.at(low + 0.3, () => paintSheets(R, sheets, V.waterLook, t)); }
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
