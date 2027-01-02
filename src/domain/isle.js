// LA ISLA DE LA MONTAÑA RUSA — su terreno, calculado de unas cuantas lomas, un acantilado, una laguna y un río, y de la VÍA:
// donde pasa el tren el suelo se le aparta, y donde el cerro le queda bien encima es una CUEVA. Puro, en metros del juego
// ([u, v] en planta, alto sobre el tablado). Todo sale de `feriaAssets.json → iriria.view3d.isle`.
import { yardsOf } from "./isleYards.js";
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import { hash01 } from "../render/c2d/primitives.js";
import { coasterTrack } from "../game/coasterTrack.js";
import { pondOut } from "./islePond.js";
import { trailLine } from "./isleTrails.js";
import { blocksMouth, inPortal, mouths, pocketOf } from "./isleMouths.js";
import { hypot } from "./hypot.js";
import { HOUSE, inHouse, inWell, wellGap, wellPoints } from "./isleHouse.js";

const { atan2, max, min, round, floor } = Math, TAU = Math.PI * 2;
const mix = (a, b, k) => a + (b - a) * k;
export const rnd = (a, b, k = 0) => hash01(a * 12.9898 + b * 78.233 + k * 37.719 + 4.1);
const ease = (k) => { k = max(0, min(1, k)); return k * k * (3 - 2 * k); };
const cache = new WeakMap();
/** De un punto a una polilínea, en planta. */
function away(u, v, pts) {
  let best = 1e9;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = pts[i], du = pts[i + 1][0] - a, dv = pts[i + 1][1] - b, k = max(0, min(1, ((u - a) * du + (v - b) * dv) / (du * du + dv * dv)));
    best = min(best, hypot(u - a - du * k, v - b - dv * k));
  }
  return best;
}

/** Lo mismo a lo largo de un río con nivel: [distancia, alto del agua ahí]. */
function awayZ(u, v, pts) {
  let best = 1e9, z = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b, c] = pts[i], du = pts[i + 1][0] - a, dv = pts[i + 1][1] - b, k = max(0, min(1, ((u - a) * du + (v - b) * dv) / (du * du + dv * dv))), d = hypot(u - a - du * k, v - b - dv * k);
    if (d < best) { best = d; z = c + (pts[i + 1][2] - c) * k; }
  }
  return [best, z];
}
const flumes = new WeakMap();
/** EL CANAL DE LA TUCA LOCA en el marco de la isla (`isle.flume`): sus filas { p, f, fall (¿va por la cascada?) }, y las que quedan cerca de un punto. */
export function flumeOf(V) {
  if (flumes.has(V)) return flumes.get(V);
  const F = V.isle.flume, C = FERIA[F.ride].view3d, T = coasterTrack(C), low = C.coaster.points[0][2];
  const rows = T.rows.map((r, i) => ({ i, p: [F.at[0] - r.p[1], F.at[1] + r.p[0], r.p[2]], f: [-r.f[1], r.f[0]], fall: r.f[2] < -0.3, low: r.p[2] < low + 0.1 }));
  const box = [0, 1].map((k) => min(...rows.map((r) => r.p[k]))).concat([0, 1].map((k) => max(...rows.map((r) => r.p[k]))));
  const near = (u, v, d, ok = null) => {
    if (u < box[0] - d || u > box[2] + d || v < box[1] - d || v > box[3] + d) return [];
    const out = []; for (const r of rows) { if (ok && !ok(r)) continue; const m = hypot(r.p[0] - u, r.p[1] - v); if (m <= d) out.push({ r, d: m, z: r.p[2] }); }
    return out;
  };
  const res = { C, T, rows, near, F }; flumes.set(V, res); return res;
}
const pondWet = ({ at, rM }, u, v) => (hypot((u - at[0]) / rM[0], (v - at[1]) / rM[1]) - 1) * rM[1];   // metros fuera del agua
/** LA POCITA DE ARRIBA, de donde sale la cascada: el cerro se aplana a su alrededor y le abre un canal hasta el borde. */
function springAt(P, K, u, v, h) {
  if (v < K.v) return h;
  const d = pondOut(P, u, v); if (d > 9) return h;
  // (el borde de arena lo pinta `iriria.js → shoreBank` encima: ahí el terreno queda un poco más abajo)
  return d < 0.25 ? P.zM - min(P.deepM, 0.4 - d * 0.6) : min(max(h, P.zM + 0.1 - max(0, d - P.bankM) * 2.2), P.zM - 0.1 + max(0, d - P.bankM * 0.6) * P.riseK);
}
/** { raw, height, near, caves }: el terreno sin la vía, con ella, los tramos de vía cerca de un punto y las cuevas. */
export function isleOf(V) {
  if (cache.has(V)) return cache.get(V);
  const I = V.isle, T = coasterTrack(V), C = I.clear, G = 4, grid = new Map(), key = (a, b) => a * 1000 + b;
  T.rows.forEach((r, i) => { const k = key(floor(r.p[0] / G), floor(r.p[1] / G)); (grid.get(k) || grid.set(k, []).get(k)).push(i); });
  const near = (u, v, d) => {
    const out = [];
    for (let a = floor((u - d) / G); a <= floor((u + d) / G); a++) for (let b = floor((v - d) / G); b <= floor((v + d) / G); b++) for (const i of grid.get(key(a, b)) || []) {
      const p = T.rows[i].p, q = hypot(p[0] - u, p[1] - v); if (q <= d) out.push({ i, d: q, z: p[2] });
    }
    return out;
  };
  // EL ISLOTE pegado a la feria (`islet`), del Teleférico y de la Tuca Loca: plano donde se camina (`at` ± `halfM`, con las esquinas
  // redondeadas a `cornerM`), y de ahí baja al agua con una orilla despareja
  const Y = I.islet, isletOut = (u, v) => { const x = Math.abs(u - Y.at[0]) - Y.halfM[0] + Y.cornerM, y = Math.abs(v - Y.at[1]) - Y.halfM[1] + Y.cornerM; return hypot(max(0, x), max(0, y)) + min(0, max(x, y)) - Y.cornerM; };
  const isletAt = (u, v) => { const o = isletOut(u, v); return o > 14 ? -1e9 : Y.topM - max(0, o) * Y.bankK * (0.75 + rnd(round(u / 2), round(v / 2), 31) * 0.5); };
  // LA ORILLA es la unión de unas cuantas manchas (`shores`): 1 al centro, 0 en el agua
  const main = (u, v) => max(...I.shores.map((M) => { const n = M.square; return 1 - (Math.abs((u - M.at[0]) / M.rM[0]) ** n + Math.abs((v - M.at[1]) / M.rM[1]) ** n) ** (1 / n); }));
  const shore = (u, v) => (isletOut(u, v) < Y.reachM ? max(0.01, main(u, v)) : main(u, v)), spots = [...I.shores, { at: Y.at, rM: Y.halfM.map((m) => m + Y.reachM) }];
  const box = [0, 1].map((k) => min(...spots.map((M) => M.at[k] - M.rM[k]))).concat([0, 1].map((k) => max(...spots.map((M) => M.at[k] + M.rM[k]))));
  // LA CALA de la Tuca Loca: cuánto falta para lo bajo de ella (0 adentro); el río que le llega; y el lomo de piedra de su cascada
  const Q = I.cove, FL = flumeOf(V), S1 = Q.islet;
  const coveOut = (u, v) => min(max(0, pondWet(Q.lagoon, u, v) - Q.beachM), ...Q.rects.map(([a, b, c, d]) => hypot(max(0, a - u, u - c), max(0, b - v, v - d))));
  const creekAt = (u, v) => { const [d, z] = awayZ(u, v, I.creek.points); return [d - I.creek.wM / 2, z]; };
  const ridgeAt = (u, v) => { const N = I.flume.ridge; let q = null; for (const k of FL.near(u, v, 15, (r) => r.fall)) if (!q || k.d < q.d) q = k; return q ? q.z - N.underM - max(0, q.d - N.halfM) * N.sideK : -1e9; };
  const raw = (u, v) => {
    let h = I.seaM + (I.landM - I.seaM) * ease(main(u, v) / I.beachK);
    if (h > I.landM - 0.4) for (const L of I.hills) { const k = 1 - hypot((u - L.at[0]) / L.rM[0], (v - L.at[1]) / L.rM[1]); if (k > 0) h = max(h, I.landM + L.hM * ease(min(1, k * L.steep))); }
    // el acantilado de la cascada: hacia el norte de su línea el cerro se corta a pico
    const K = I.cliff, P = I.spring; h = springAt(P, K, u, v, h); if (v < K.v && u > K.u[0] && u < K.u[1]) h = min(h, I.landM + max(0, K.sideM - min(u - K.u[0], K.u[1] - u)) * K.sideK);
    // el agua: la laguna y el río hunden el suelo
    if (v < K.v || u < K.u[0] || u > K.u[1]) for (const [wet, level] of [[pondWet(I.pool, u, v), I.waterM], [away(u, v, I.river.points) - I.river.wM / 2, I.waterM], [pondWet(I.river.end, u, v), I.river.end.waterM], creekAt(u, v)]) if (wet < 6) h = min(h, level - 0.8 + max(0, wet + 0.6) * 1.1);
    const out = coveOut(u, v); if (out < 25) {
      h = min(h, Q.groundM + out * Q.bankK); const wet = pondWet(Q.lagoon, u, v); if (wet < 1.5) h = min(h, Q.lagoon.waterM - 0.9 + max(0, wet + 0.6) * 0.8);
      h = max(h, S1.topM - max(0, hypot(u - S1.at[0], v - S1.at[1]) - S1.rM + 1) * 0.9);
    }
    h = max(main(u, v) > 0.05 ? max(h, ridgeAt(u, v)) : h, isletAt(u, v));
    // debajo de las gradas y del muelle no hay tierra que asome, ni la del islote
    for (const { rect: [p0, q0, p1, q1], groundM, bankK } of Q.pits) h = min(h, groundM + hypot(max(0, p0 - u, u - p1), max(0, q0 - v, v - q1)) * bankK);
    return h;
  };
  // las arrugas del cerro: lomitas de `everyM`, y otras más chicas encima
  const wave = (u, v, k) => { const a = floor(u), b = floor(v), x = ease(u - a), y = ease(v - b); return mix(mix(rnd(a, b, k), rnd(a + 1, b, k), x), mix(rnd(a, b + 1, k), rnd(a + 1, b + 1, k), x), y) - 0.5; };
  const bump = (u, v) => { const R = I.rough; return (wave(u / R.everyM, v / R.everyM, 21) * 2 + wave(u / R.everyM * 2.7, v / R.everyM * 2.7, 22)) * R.hM; };
  // UNA CUEVA es donde el cerro queda más de `roofM` por encima del riel; los tramos muy cortos no cuentan
  const inside = T.rows.map((r) => raw(r.p[0], r.p[1]) > r.p[2] + C.roofM), caves = [];
  // el túnel de luz (`isle.holo`): qué filas de la vía van adentro de él
  const lit = T.rows.map((r, i) => i / T.N * T.L > I.holo.fromM && i / T.N * T.L < I.holo.toM);
  for (let i = 0; i < T.N; i++) if (inside[i] && !inside[(i - 1 + T.N) % T.N]) { let n = 1; while (inside[(i + n) % T.N]) n++; if (n * T.L / T.N > C.minCaveM) caves.push([i, i + n - 1]); else for (let k = 0; k < n; k++) inside[(i + k) % T.N] = false; }
  // LAS MONTAÑAS SON HUECAS: la grande, la caverna de oro (`hollow`); la de la casa, un bosque nuboso (`woods`). ¿En cuál de
  // los dos salones cae? `k` los achica
  const halls = [I.hollow, I.woods, I.grotto], hallAt = (u, v, z, k = 1) => halls.find((H) => { const q = hypot((u - H.at[0]) / H.rM[0], (v - H.at[1]) / H.rM[1]) / k; return q < 1 && z > H.floorM - 1 && z < H.floorM + H.wallM + (H.highM - H.wallM) * Math.sqrt(max(0, 1 - q * q)); }) || null, hollow = (...p) => !!hallAt(...p);
  // EL TELEFÉRICO: sus filas, con el alto suavizado, y si va al aire o por adentro del cerro
  // el tronco (`points`), por donde van juntos el cable de ida y el de vuelta, y de ahí cada uno por su lado: `out` por adentro de la
  // montaña de la casa hasta la terminal, `back` por fuera de ella
  const O0 = I.cable, half = FERIA.teleferico.view3d.line.gaugeM / 2, end = { p: [...O0.terminal.at, O0.terminal.zM], f: [1, 0], s: [0, 1] };
  const shift = (q, e, back = 0) => [q.p[0] + q.s[0] * e * half - q.f[0] * back, q.p[1] + q.s[1] * e * half - q.f[1] * back, q.p[2]];
  const level = (rows) => { for (let n = 0; n < 6; n++) { const z = rows.map((q) => q.p[2]), m = z.length - 1; rows.forEach((q, i) => { let s = 0; for (let k = -6; k <= 6; k++) s += z[max(0, min(m, i + k))]; if (i > 5 && i < m - 5) q.p[2] = s / 13; }); } return rows; };
  const trunk = level(trailLine(O0.points)), fork = trunk.at(-1);
  const cutAt = (rows, p) => rows.reduce((a, q, i) => { const d = hypot(q.p[0] - p[0], q.p[1] - p[1]); return d < a[1] ? [i, d] : a; }, [0, 1e9])[0];
  const go = trailLine([shift(fork, -1, 6), shift(fork, -1), ...O0.out, shift(end, -1, 6), shift(end, -1, 3), shift(end, -1)]), come = trailLine([shift(end, 1), shift(end, 1, 3), shift(end, 1, 6), ...O0.back, shift(fork, 1), shift(fork, 1, 6)]);
  const lanes = { trunk, out: level(go.slice(cutAt(go, shift(fork, -1)) + 1)), back: level(come.slice(0, cutAt(come, shift(fork, 1)))) };
  for (const [name, rows] of Object.entries(lanes)) for (const q of rows) Object.assign(q, { lane: name, half: name === "trunk" ? O0.halfM : O0.single.halfM, high: name === "trunk" ? O0.heightM : O0.single.heightM });
  const cable = { ...O0, lanes, end, rows: [...trunk, ...lanes.out, ...lanes.back] };
  cable.rows.forEach((q, i) => { q.i = i; q.kind = hollow(...q.p) ? "hall" : raw(q.p[0], q.p[1]) > q.p[2] + 3.4 ? "tunnel" : "air"; });
  // por casillas, como la vía: se pregunta por cada punto del suelo, y recorrer la línea entera cada vez trababa la entrada a la feria
  const wires = new Map(); for (const q of cable.rows) { const k = key(floor(q.p[0] / G), floor(q.p[1] / G)); (wires.get(k) || wires.set(k, []).get(k)).push(q); }
  const cableNear = (u, v, d) => {
    let best = null, far = d;
    for (let a = floor((u - d) / G); a <= floor((u + d) / G); a++) for (let b = floor((v - d) / G); b <= floor((v + d) / G); b++) for (const q of wires.get(key(a, b)) || []) { const m = hypot(q.p[0] - u, q.p[1] - v); if (m < far || (m <= far && (!best || q.i < best.i))) { best = q; far = m; } }
    return best && { q: best, d: far };
  };
  // ¿va al aire, o sale del cerro ahí mismo?
  const opens = (q) => [-4, 0, 4].some((k) => cable.rows[q.i + k]?.kind === "air");
  // LOS SENDEROS: cada fila sabe si va sobre el suelo, por un puente (el suelo le queda abajo, o le pasa el tren) o por un túnel
  const paths = new Map(), W = I.walk, trails = I.trails.map((t) => {
    const rows = trailLine(t.well ? [...t.points, ...wellPoints(t.well, t.points.at(-1)[2])] : t.points).map((q) => {
      const [u, v, z] = q.p, up = raw(u, v), rail = near(u, v, W.halfM + 2.2).some((n) => !inside[n.i] && n.z < z - 1);
      // la escalera de caracol, hasta el piso de la casa
      if (t.well && inWell(t.well, u, v) && z > t.points.at(-1)[2] + 0.01) return { ...q, kind: "ledge", well: true };
      // adentro del atrio y en alto es un balcón
      const H = hallAt(u, v, z + 0.5); if (H && (z > H.floorM + 2 || t.well && H === I.woods)) return { ...q, kind: "ledge" };
      return { ...q, kind: up > z + W.roofM && !t.open ? "tunnel" : rail || up < z - W.bridgeM ? "bridge" : "ground" };
    });
    // un tramo muy corto es del que lo rodea
    for (let i = 1, a = 0; i <= rows.length; i++) if (i === rows.length || rows[i].kind !== rows[a].kind) { if (a && i < rows.length && i - a < 6 && rows[a].kind === "ground") for (let k = a; k < i; k++) rows[k].kind = rows[a - 1].kind; a = i; }
    // el ancho de cada fila (`w`, de medio a medio): llegando a la boca de un túnel el piso se abre hasta el ancho de la boca (`mouth`)
    const M = W.mouth, reach = M.flareM * 2, wide = W.tunnel.halfM - M.inM;
    const T = { ...t, rows }; rows.forEach((q, i) => {
      q.i = i; q.trail = T; q.w = W.halfM; if (q.kind === "tunnel" || t.look === "hidden" && i < 9) return;
      let d = reach; for (let k = 1; k < reach; k++) if (rows[i - k]?.kind === "tunnel" || rows[i + k]?.kind === "tunnel") { d = k - 1; break; }
      q.w = mix(wide, W.halfM, ease(d / reach));
    }); return T;
  });
  // LAS UNIONES: donde un sendero nace o muere en otro (o varios en un mismo punto) hay un DESCANSO plano. Cada brazo empieza donde ya no
  // se monta en los demás (`stop`) y las orillas se cierran en diagonal de brazo a brazo; las filas de adentro (`pad`) no se dibujan
  const joints = [];
  // (la entrada escondida no se anuncia con un descanso; donde ese sendero sale al otro lado, sí)
  const secret = (t, i) => t.look === "hidden" && i < 12;
  for (const t of trails) for (const i of [0, t.rows.length - 1]) if (!secret(t, i)) {
    const p = t.rows[i].p, meet = [], H = hallAt(...p); if (H && p[2] < H.floorM + 2) continue;   // en el piso del atrio todo es piso

    for (const o of trails) if (o !== t) { let best = null; for (let k = o.look === "hidden" ? 12 : 0; k < o.rows.length; k++) { const a = o.rows[k].p, d = hypot(a[0] - p[0], a[1] - p[1]); if (d < 1.3 && Math.abs(a[2] - p[2]) < 1.2 && (!best || d < best.d)) best = { o, k, d }; } if (best) meet.push(best); }
    if (!meet.length) continue;
    const through = ({ o, k }) => k > 2 && k < o.rows.length - 3, best = meet.find(through) || meet[0];
    const at = best.o.rows[best.k], J = joints.find((q) => hypot(q.p[0] - at.p[0], q.p[1] - at.p[1]) < 2 && Math.abs(q.p[2] - at.p[2]) < 1.5) || joints[joints.push({ p: [...at.p], arms: [] }) - 1];
    const add = (t, i, dir) => { if (!J.arms.some((a) => a.t === t && a.dir === dir)) J.arms.push({ t, i, dir }); };
    add(t, i, i ? -1 : 1); for (const { o, k } of meet) { if (k < o.rows.length - 3) add(o, k, 1); if (k > 2) add(o, k, -1); }
  }
  // pero si ahí mismo ya hay un descanso de otros, es un brazo más: su baranda le cerraba el paso
  for (const t of trails) if (secret(t, 0)) { const p = t.rows[0].p, J = joints.find((q) => hypot(q.p[0] - p[0], q.p[1] - p[1]) < 2 && Math.abs(q.p[2] - p[2]) < 1.2); if (J) J.arms.push({ t, i: 0, dir: 1 }); }
  for (const J of joints) {
    const edge = (q, e) => [q.p[0] + q.s[0] * e * q.w, q.p[1] + q.s[1] * e * q.w], reach = (a) => a.t.rows.slice(...(a.dir > 0 ? [a.i, a.i + 24] : [max(0, a.i - 23), a.i + 1]));
    for (const a of J.arms) {
      const rest = J.arms.filter((b) => b !== a).map(reach); let k = 3;
      for (; k < 16; k++) { const q = a.t.rows[a.i + a.dir * k]; if (!q || q.kind === "tunnel") break; if (rest.every((rows) => [-1, 0, 1].every((e) => { const p = edge(q, e); return rows.every((o) => hypot(o.p[0] - p[0], o.p[1] - p[1]) > W.halfM + 0.12); }))) break; }
      if (a.t.look === "rope" || a.t.look === "hanging") k += 2;
      k = max(0, min(a.dir > 0 ? a.t.rows.length - 1 - a.i : a.i, k)); while (k > 1 && a.t.rows[a.i + a.dir * k].kind === "tunnel") k--; a.stop = a.i + a.dir * k; a.k = k;
    }
    for (const a of J.arms) {
      // plano hasta la orilla, y de ahí la cuesta se recoge en unos metros
      const rows = a.t.rows, off = J.p[2] - rows[a.stop].p[2];
      // (sin correr de su alto el descanso de la unión que sigue)
      const next = min(...joints.flatMap((K) => (K === J ? [] : K.arms.filter((b) => b.t === a.t).map((b) => (b.i - a.i) * a.dir - b.k))).filter((d) => d > a.k)), run = max(4, min(20, next - a.k)); for (let k = 0; k < a.k + run; k++) { const q = rows[a.i + a.dir * k]; if (!q) break; if (k <= a.k) q.p[2] = J.p[2]; else q.p[2] += off * (1 - ease((k - a.k) / run)); if (k < a.k && q.kind !== "tunnel") q.pad = J; }
      const q = rows[a.stop], w = W.halfM; a.ends = [-a.dir, a.dir].map((e) => [...edge(q, e), J.p[2]]); a.q = q; a.ang = atan2(q.p[1] - J.p[1], q.p[0] - J.p[0]); a.w = w;
    }
    J.arms.sort((a, b) => a.ang - b.ang);
    // LAS ESQUINAS, de un solo ángulo: la orilla de cada brazo sigue derecho hasta encontrar la del que está a su lado. Si van casi en
    // línea no hay esquina, y en una punta muy filosa se recorta
    const corner = J.arms.map((a, i) => {
      if (J.arms.length < 2) return null; const b = J.arms[(i + 1) % J.arms.length], p = a.ends[1], r = b.ends[0], d = [-a.q.f[0] * a.dir, -a.q.f[1] * a.dir], g = [-b.q.f[0] * b.dir, -b.q.f[1] * b.dir], x = d[0] * g[1] - d[1] * g[0]; if (Math.abs(x) < 0.12 || hypot(p[0] - r[0], p[1] - r[1]) < 1) return null;   // (juntas ya: un solo pilote)
      const w = [r[0] - p[0], r[1] - p[1]], k = (w[0] * g[1] - w[1] * g[0]) / x, m = (w[0] * d[1] - w[1] * d[0]) / x; if (k < -0.05 || m < -0.05) return null;
      const c = [p[0] + d[0] * max(0, k), p[1] + d[1] * max(0, k)], far = hypot(c[0] - J.p[0], c[1] - J.p[1]), top = W.halfM * 1.9; if (far > top && (b.ang - a.ang + TAU) % TAU > Math.PI) return [J.p[0] + (c[0] - J.p[0]) * top / far, J.p[1] + (c[1] - J.p[1]) * top / far, J.p[2]];
      // (donde un brazo llega en curva, el ángulo se corre hacia afuera lo justo para no quedar en el paso)
      const h = [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2], free = (o) => J.arms.every((A) => A.t.rows.slice(max(0, min(A.i, A.stop) - 3), max(A.i, A.stop) + 4).every((q) => hypot(q.p[0] - o[0], q.p[1] - o[1]) > W.halfM - 0.04 || Math.abs((q.p[0] - o[0]) * q.s[0] + (q.p[1] - o[1]) * q.s[1]) > W.halfM - 0.08));
      const ways = [[h[0] - c[0], h[1] - c[1]], [c[0] - J.p[0], c[1] - J.p[1]]].map(([x, y]) => { const l = hypot(x, y) || 1; return [x / l, y / l]; });
      for (let n = 0; n < 2; n += 0.1) for (const [x, y] of ways) { const o = [c[0] + x * n, c[1] + y * n]; if (free(o)) return [...o, J.p[2]]; }
      return null;
    });
    J.ring = J.arms.flatMap((a, i) => (corner[i] ? [...a.ends, corner[i]] : a.ends)); J.r = max(...J.ring.map((p) => hypot(p[0] - J.p[0], p[1] - J.p[1])));
    // las orillas entre brazo y brazo, que llevan baranda
    J.sides = J.arms.flatMap((a, i) => { const b = J.arms[(i + 1) % J.arms.length].ends[0]; return corner[i] ? [[a.ends[1], corner[i]], [corner[i], b]] : [[a.ends[1], b]]; }).filter(([a, b]) => hypot(a[0] - b[0], a[1] - b[1]) > 0.25);
    J.pins = []; J.open = raw(J.p[0], J.p[1]) < J.p[2] + W.roofM;   // al aire: al que está adentro del cerro no se le quita la peña de encima
    J.kind = J.arms.some((a) => a.q.kind === "ledge") ? "ledge" : J.arms.every((a) => a.q.kind === "ground") ? "ground" : "bridge";
  }
  /** ¿Cae (u, v) en el descanso `J`, o a menos de `out` de él? */
  const padAt = (J, u, v, out = 0) => {
    const P = J.ring, k = out ? 1 + out / J.r : 1, x = J.p[0] + (u - J.p[0]) / k, y = J.p[1] + (v - J.p[1]) / k; let on = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) on = !on;
    return on;
  };
  const jointAt = (u, v, z, tall = 1.6) => joints.find((J) => Math.abs(J.p[2] - z) < tall && hypot(u - J.p[0], v - J.p[1]) < J.r + 0.1 && padAt(J, u, v)) || null;
  for (const t of trails) for (const q of t.rows) { const k = key(floor(q.p[0] / G), floor(q.p[1] / G)); (paths.get(k) || paths.set(k, []).get(k)).push(q); }
  const along = (u, v, d) => {
    const out = [];
    for (let a = floor((u - d) / G); a <= floor((u + d) / G); a++) for (let b = floor((v - d) / G); b <= floor((v + d) / G); b++) for (const q of paths.get(key(a, b)) || []) { const m = hypot(q.p[0] - u, q.p[1] - v); if (m <= d) out.push({ q, d: m, z: q.p[2] }); }
    return out;
  };
  /** Los senderos que tienen (u, v) en su piso, o a menos de `x` de su orilla. */
  const wideM = W.tunnel.halfM, onTrail = (u, v, x = 0) => along(u, v, wideM + x).filter(({ q, d }) => d <= q.w + x);
  // un puente largo de mecate o colgante lleva su propia baranda (`isleTrails.js`); los cortos, la de todos
  for (const t of trails) for (let a = 0, i = 1; i <= t.rows.length; i++) { const q = t.rows[a], n = t.rows[i]; if (n && n.kind === q.kind && !n.pad === !q.pad) continue; if (q.kind === "bridge" && !q.pad && q.m < (t.hangUntilM ?? Infinity) && (t.look === "rope" || t.look === "hanging") && (i - a) / 2 > W.hanging[t.look === "rope" ? "ropeM" : "leastM"]) for (let k = a; k < i; k++) t.rows[k].hung = true; a = i; }
  // LA FALDA de los cerros: por fuera el cerro baja abriéndose hasta el bosque, donde no hay agua, ni senderos en alto, ni góndolas. Es
  // sólo del suelo que se ve: qué es cueva y qué es puente lo sigue diciendo `raw`
  const skirt = (u, v, h) => {
    const S = I.skirt, K = I.cliff; if (h < I.landM - 0.4) return h; let k = h;
    for (const L of I.hills) if (L.hM > S.fromM) { const q = 1 - hypot((u - L.at[0]) / L.rM[0], (v - L.at[1]) / L.rM[1]) / S.outK; if (q > 0) k = max(k, I.landM + L.hM * S.hK * ease(min(1, q * S.riseK))); }
    if (k <= h) return h;
    const wet = min(pondWet(I.pool, u, v), away(u, v, I.river.points) - I.river.wM / 2, pondWet(I.river.end, u, v), creekAt(u, v)[0], coveOut(u, v), v < K.v ? max(K.u[0] - u, u - K.u[1]) : 99);
    k = min(k, I.landM + max(0, wet - 2) * 0.8);
    for (const { q, d } of along(u, v, 7)) if (q.kind === "bridge") k = min(k, q.p[2] - 0.8 + max(0, d - W.halfM) * 1.2);
    const O = cableNear(u, v, 9); if (O && O.q.kind === "air") k = min(k, O.q.p[2] - 3 + max(0, O.d - O.q.half) * 1.2);
    return max(h, k);
  };
  // el suelo pasa por debajo de las tablas (`BELOW`) hasta más allá de su canto (`SHOULDER`): ni el zacate de la orilla se les monta
  const BELOW = 0.14, SHOULDER = 0.6;
  // La transición ocupa toda la ladera a partir de ocho metros sobre la
  // playa. En la costa, conservar el desnivel que sostiene las barandas.
  const fade = (offset, edge, height) => ease(offset / (W.reachM - edge)) * ease((height - I.landM) / 8);
  const smooth = (u, v) => {
    // donde da la vuelta la góndola, el suelo está gastado: la panza le pasa a ras
    if (isletOut(u, v) < 0) return Y.topM - (hypot(u - Y.dip.at[0], v - Y.dip.at[1]) < Y.dip.rM ? Y.dip.deepM : 0);
    const h0 = raw(u, v); let h = skirt(u, v, h0) + bump(u, v);
    const N = near(u, v, C.reachM); let cave = 1e9;
    for (const q of N) if (inside[q.i]) cave = min(cave, q.d);
    // el suelo se le arrima al sendero: se rellena o se corta a su nivel
    // Donde se cruzan dos vueltas de la subida, el relleno del tramo alto
    // no puede terminar de golpe sobre el corte del bajo. Al alejarse de las
    // tablas, ambos se funden con la ladera hasta perderse en el mismo punto.
    const by = along(u, v, W.reachM).filter(({ q }) => q.kind === "ground");
    const sides = by.filter(({ q }) => Math.abs((u - q.p[0]) * q.f[0] + (v - q.p[1]) * q.f[1]) < 0.35);
    const rows = sides.length || !by.length ? sides : [by.reduce((a, b) => b.d < a.d ? b : a)];
    let cut = h;
    for (const { q, d, z } of rows) {
      const edge = q.w + SHOULDER, o = max(0, d - edge);
      const k = fade(o, edge, h);
      cut = min(cut, mix(z - BELOW + o * W.cutK, h, k));
    }
    h = cut;
    for (const { q, d, z } of rows) {
      const edge = q.w + SHOULDER, o = max(0, d - edge);
      const k = fade(o, edge, z);
      h = max(h, mix(z - BELOW - o * W.fillK, cut, k));
    }
    // ni el relleno de un sendero de más arriba le tapa el paso al que va por debajo
    const flush = along(u, v, W.halfM + 2.5).filter(({ q }) => (q.kind === "ground" || q.kind === "bridge") && Math.abs((u - q.p[0]) * q.f[0] + (v - q.p[1]) * q.f[1]) < 0.35);
    for (const { q, d, z } of flush) if (d < q.w + 2 && !by.some((o) => o.z > z + 1 && o.d < o.q.w + 0.3)) h = min(h, z - (q.kind === "bridge" ? 0.25 : BELOW) + max(0, d - q.w - SHOULDER) * W.steepK);
    // donde el teleférico sale del cerro, la peña le abre campo
    const O = h > 7 && cableNear(u, v, I.cable.halfM + 3); if (O && opens(O.q)) h = min(h, O.q.p[2] - 1 + max(0, O.d - O.q.half) * 3);
    // y en las uniones de los senderos no se asoma por encima del descanso
    for (const J of joints) if (J.open) { const d = hypot(u - J.p[0], v - J.p[1]); if (d < J.r + 3 && (d < J.r * 0.5 || padAt(J, u, v, 0.5))) h = min(h, J.p[2] - 0.17); }
    // el canal de la Tuca Loca se abre campo en la ladera; por la cascada le queda el lomo de piedra
    for (const { r, d, z } of FL.near(u, v, 9)) if (r.low) h = min(h, z - 0.7 + max(0, d - 1.7) * 0.9); else if (!r.fall) h = min(h, z - FL.F.underM + max(0, d - FL.F.halfM) * FL.F.bankK);
    // y la vía manda sobre todo lo demás
    for (const q of N) if (!inside[q.i] && !(cave < q.d && h > q.z + 1)) h = min(h, q.z - C.underM + max(0, q.d - C.halfM) * C.bankK);
    // LA ORILLA sigue bajando por debajo del mar (`shelf`): si termina a su mismo alto, el agua la corta a parches
    return h < I.shelf.fromM ? h - (I.shelf.fromM - h) * I.shelf.k : h;
  };
  // EL TERRENO ES UNA MALLA SUAVE de `cellM`: el alto de cada nudo, y entre nudo y nudo los mismos dos triángulos que se pintan. Al
  // lado de la vía y de los senderos el nudo toma lo más bajo de lo que lo rodea, para que ninguna loma les estorbe
  const base = new Map(), knots = new Map(), B = I.cellM, [bu, bv] = [I.cliff.u[0], I.cliff.v];
  const knotKey = (i, j) => (i + 1000) * 4000 + (j + 1000);
  const rawKnot = (i, j) => {
    const key = knotKey(i, j); if (base.has(key)) return base.get(key);
    const u = bu + i * B, v = bv + j * B; let h = smooth(u, v);
    if (near(u, v, C.halfM + B * 1.5).some((q) => !inside[q.i]) || onTrail(u, v, B * 1.7).some((q) => q.q.kind === "ground" || q.q.kind === "bridge")) for (const a of [-0.5, 0, 0.5]) for (const b of [-0.5, 0, 0.5]) h = min(h, smooth(u + a * B, v + b * B));
    // la ladera entre la gruta y la entrada del teleférico (`crag.trim`)
    for (const [x, y, z] of I.crag.trim) if (x === u && y === v) h = min(h, z);
    // la ladera de una boca, planchada (`brows`): un plano de lado a lado de su arco, que se va perdiendo en el cerro
    for (const { at: [x, y, z], f, halfM, highM, d0, k: up } of I.brows) {
      const d = (u - x) * f[0] + (v - y) * f[1] - d0, side = Math.abs((u - x) * f[1] - (v - y) * f[0]), deep = (highM + 1.6) / up + 1; if (d < 0 || d > deep + 3 || side > halfM + 4.5) continue;
      const w = max(0, min(1, (halfM + 4.5 - side) / 3)) * max(0, min(1, (deep + 3 - d) / 3)), top = highM + 1.6, plane = z + (d * up < top ? d * up : top + (d * up - top) * 0.25);
      // un sendero que pasa al lado o por encima no se entierra ni se queda en el aire
      const by = onTrail(u, v, 4).filter(({ q }) => q.kind !== "tunnel" && (q.p[2] > z + highM || Math.abs((q.p[0] - x) * f[1] - (q.p[1] - y) * f[0]) > halfM));
      if (plane > h) h += (max(h, min(plane, ...by.map(({ q, d }) => q.p[2] - 0.3 + max(0, d - 1.9) * 1.6))) - h) * w;
      else h += (plane - h) * w * max(0, min(1, (min(9, ...by.map((q) => q.d)) - 1.6) / 2));
    }
    // el canto que tapa la lagunita, derecho de punta a punta
    const E = I.brink, edge = u === E.u ? E.lip : u === E.u - 1 ? E.foot : null; if (edge) for (const [y, z] of edge) if (y === v) h = z;
    // Une la plataforma al terreno por un anillo suave, sin escalón al salir.
    {
      const L = I.passage, d = hypot(u - L.at[0], v - L.at[1]) - L.rM;
      if (d < 2.2) h = mix(L.topM, h, max(0, (d - 1.1) / 1.1));
    }
    base.set(key, h); return h;
  };
  // Al cortar la peña para dos caminos puede quedar una aguja de un solo
  // vértice. Mirar las seis aristas de la malla, incluida su diagonal (+,+).
  // Un acantilado tiene apoyo hacia la montaña, una aguja cae a ambos lados.
  // Sólo se rebaja terreno para conservar el espacio libre de cada paso.
  // En las laderas se reparte el cambio de pendiente a ambos lados de
  // cada nudo. La media de los ocho vecinos deja intacto un plano inclinado.
  // Mantener las cotas del agua, la pared de la cascada y los desembarcos.
  const fixed = (u, v) => {
    if (v === I.cliff.v && u >= I.cliff.u[0] && u <= I.cliff.u[1]) return true;
    if (u === I.brink.u || u === I.brink.u - 1) {
      const edge = u === I.brink.u ? I.brink.lip : I.brink.foot;
      if (edge.some(([y]) => y === v)) return true;
    }
    const L = I.passage;
    return hypot(u - L.at[0], v - L.at[1]) <= L.rM + 1.1;
  };
  // La pared de la cascada, las bocas y el pie del cerro tienen cotas
  // propias. Alejar la transición del borde de los caminos y de las puertas.
  const shoulder = (u, v, h) => {
    let room = min(h - I.landM - 1, hypot(max(0, I.cliff.u[0] - u, u - I.cliff.u[1]), v - I.cliff.v) - 2);
    for (const { at: [x, y], halfM } of I.brows) room = min(room, hypot(u - x, v - y) - halfM - 0.5);
    // Conservar la base de madera donde el camino se apoya en tierra.
    if (room > 0) for (const { q, z, d } of onTrail(u, v, 2)) {
      if (q.kind === "ground") room = min(room, max(0, h - z) + max(0, d - q.w * 0.45) * W.cutK);
    }
    return ease(room / 3);
  };
  const soften = (read, cache, step = 1, pass = 0) => (i, j) => {
    const key = knotKey(i, j); if (cache.has(key)) return cache.get(key);
    let h = read(i, j);
    if (h > I.seaM) {
      const a = read(i - step, j), b = read(i, j - step), c = read(i - step, j - step);
      const d = read(i + step, j), e = read(i, j + step), f = read(i + step, j + step);
      const span = B * step, support = min(max(a, d), max(b, e), max(c, f));
      const [first, second] = [a, b, c, d, e, f].sort((x, y) => y - x);
      const cap = min(first + 0.25 * span, second + 1.25 * span, support + 2.2 * span);
      if (pass && h > I.landM + 0.5 && !fixed(bu + i * B, bv + j * B)) {
        const g = read(i - step, j + step), l = read(i + step, j - step);
        const mean = (2 * (a + b + d + e) + c + f + g + l) / 12;
        // Redondear el hombro de un corte sin mover
        // el pie del talud hacia la vía ni rellenar un paso ya despejado.
        const delta = max(0, h - mean);
        const w = delta > 0 ? shoulder(bu + i * B, bv + j * B, h) : 0;
        const mild = pass === 1 ? min(0.48 * span, delta * 0.78) : 0;
        h -= mix(mild, min(1.8 * span, delta * 0.86), w);
      }
      // La vista lejana salta nudos. Comprobar también el filo de la
      // diagonal opuesta, aunque esa arista no se dibuje en la malla.
      if (!fixed(bu + i * B, bv + j * B)) {
        const across = max(read(i - step, j + step), read(i + step, j - step));
        h = min(h, min(support, across) + (step > 1 ? 1.1 : 1.5) * span);
      }
      h = min(h, cap);
    }
    cache.set(key, h); return h;
  };
  // Tres pasadas alcanzan los filos de hasta tres metros. Las dos últimas
  // sólo limitan puntas. Cada una lee exclusivamente la malla anterior,
  // también cuando el terreno se precarga en otro hilo.
  let rounded = rawKnot;
  for (let pass = 1; pass <= 3; pass++) rounded = soften(rounded, new Map(), 1, pass);
  const knot = soften(soften(rounded, new Map()), knots);
  const lowKnot = soften(knot, new Map(), I.lowCells);
  const height = (u, v) => {
    const x = (u - bu) / B, y = (v - bv) / B, i = floor(x), j = floor(y), a = x - i, b = y - j, h0 = knot(i, j), h1 = knot(i + 1, j + 1), hm = a > b ? knot(i + 1, j) : knot(i, j + 1);
    return a > b ? h0 + a * (hm - h0) + b * (h1 - hm) : h0 + b * (hm - h0) + a * (h1 - hm);
  };
  /** Cuánto sube el suelo por metro, [hacia +u, hacia +v]. */
  const slope = (u, v, d = 0.5) => [(height(u + d, v) - height(u - d, v)) / d / 2, (height(u, v + d) - height(u, v - d)) / d / 2];
  // EL AMBIENTE de un punto: el que pese más ahí (`biomes`), y arriba de su `above` el de la cumbre
  const zones = Object.entries(I.biomes).filter(([, B]) => B.trees && B.at).flatMap(([name, B]) => B.at.map((at) => [name, ...at]));
  const biome = (u, v, z = 0) => { let best = null, top = -1e9; for (const [name, a, b, c, d] of zones) { const k = 1 - hypot((u - a) / c, (v - b) / d); if (k > top) { top = k; best = name; } } const B = I.biomes[best]; return B.above && z > B.above.zM + (hash01(round(u) * 5.3 + round(v) * 2.9) - 0.5) * 2 ? B.above.biome : best; };
  // LOS PISOS de un punto, para quien camina: el suelo, el sendero que pasa (por arriba o por adentro) y el del salón
  // sobre el sendero el alto va parejo entre fila y fila
  const between = (q, u, v) => { const t = q.trail.rows, d = (u - q.p[0]) * q.f[0] + (v - q.p[1]) * q.f[1], n = t[q.i + (d > 0 ? 1 : -1)]; return n ? q.p[2] + (n.p[2] - q.p[2]) * min(1, Math.abs(d) / hypot(n.p[0] - q.p[0], n.p[1] - q.p[1])) : q.p[2]; };
  const floorAt = (u, v, z) => {
    if (Math.abs(z - HOUSE.floorM) < 3 && inHouse(u, v)) {   // el piso parejo de la casa, y las gradas en lo que tiene abierto
      const step = wellGap(u, v) && onTrail(u, v).filter(({ q, z: at }) => q.well && Math.abs(at - z) < 1.2).sort((a, b) => a.d - b.d)[0]; return step ? min(between(step.q, u, v), HOUSE.floorM + 0.06) : HOUSE.floorM + 0.06;
    }
    let best = height(u, v), gap = Math.abs(best - z);
    for (const H of halls) if (hypot((u - H.at[0]) / (H.rM[0] - 0.9), (v - H.at[1]) / (H.rM[1] - 0.9)) < 1 && Math.abs(H.floorM - z) < gap) { best = H.floorM; gap = Math.abs(best - z); }
    let on = null; for (const q of onTrail(u, v)) { const g = Math.abs(q.z - z); const was = on && Math.abs(on.z - z); if (g < gap + 0.8 && (!on || g < was - 1 || (g < was + 1 && q.d < on.d))) on = q; }
    const J = jointAt(u, v, z); if (J && (!on || Math.abs(J.p[2] - z) <= Math.abs(on.z - z) + 0.3)) return J.p[2];
    if (!on) return best;
    return between(on.q, u, v);
  };
  // LAS BARANDAS: todo sendero las lleva de los dos lados —adentro de un túnel ya está la peña—, con poste cada `everyM`. Se abren
  // donde llega otro sendero, frente a un lugar y al lado de una planicie, para salirse a caminar
  const F = W.fence, places = terminalGates().map(([u, v]) => [u, v, 1.5, O0.terminal.zM]), fences = new WeakMap();
  /** Los paños de un sendero: { e (lado), a, b (filas), endA, endB (¿remata ahí?) }. Se decide fila por fila, así que cada baranda llega
   *  justo hasta lo que la corta: otra baranda, el descanso de una unión o la peña de una boca. */
  // La punta de un paño, contra el descanso de su unión o contra la baranda propia de un puente colgante: comparten el pilote
  const meet = (rows, spot, a, d) => {
    let best = null; const tip = spot(rows[a]), next = rows[a - d], ends = joints.filter((J) => hypot(J.p[0] - tip[0], J.p[1] - tip[1]) < J.r + 2).flatMap((J) => [...J.sides.flat().map((p) => [p[0], p[1], J.p[2]]), ...J.pins.map((q) => q.p)]); if (next?.hung && !next.pad) ends.push([...spot(next, next.w), next.p[2]]);
    for (const p of ends) { const gap = hypot(p[0] - tip[0], p[1] - tip[1]); if (Math.abs(p[2] - rows[a].p[2]) < 0.6 && gap < F.joinM && !(best?.gap <= gap)) best = { p, gap }; }
    return best?.p;
  };
  /** A cuánto del medio va la baranda en la fila `q`; en la boca de la gruta, encima del tablón y por dentro del marco. */
  const railX = (q) => (q.trail.well && q.kind === "bridge" && !q.pad ? min(q.w + F.outM, W.tunnel.halfM - 0.55) : q.w + F.outM);
  // EL PILOTE DE UNA BOCA: pegado a la peña, a la orilla del arco
  const gatePost = (M, x) => M.spot(x * (M.halfM + 0.12), 0.1, M.face - 0.1);
  /** Donde una unión queda justo frente a una boca, sus esquinas se quedan cortas: de cada una sale un tramito hasta el pilote de la boca. */
  let short = null; const stubs = () => {
    if (short) return short; short = []; const tips = joints.flatMap((J) => J.pins.map((q) => q.p));
    for (const t of trails) for (const r of rails(t).list) for (const [i, P, on] of [[r.a, r.A, r.endA], [r.b, r.B, r.endB]]) if (on) { const q = t.rows[i], x = r.e * railX(q); tips.push(P || [q.p[0] + q.s[0] * x, q.p[1] + q.s[1] * x, q.p[2]]); }
    for (const M of mouths(out.V)) if (M.built && !M.sky && !M.rail) for (const e of [-1, 1]) {
      const B = gatePost(M, e), near = tips.map((p) => [p, hypot(p[0] - B[0], p[1] - B[1])]).filter(([p, d]) => { const L = M.local(p); return d < 2.4 && Math.abs(L[1]) < 1 && L[0] * e > 1 && L[2] < M.face + 0.2; }).sort((a, b) => a[1] - b[1])[0];
      if (near && near[1] > 0.3) short.push([[...near[0].slice(0, 2), near[0][2] ?? B[2]], B, near[1] < 1.1]);
    }
    return short;
  };
  const rails = (t) => {
    out.yards(); if (fences.has(t)) return fences.get(t);
    const rows = t.rows, list = [], step = round(F.everyM * 2), hidden = (o) => o.trail.look === "hidden";
    // al lado de su propia unión la baranda llega hasta el descanso: los otros brazos ya quedaron aparte
    const mine = joints.filter((J) => J.arms.some((a) => a.t === t)), apart = (o, q) => mine.some((J) => J.arms.some((a) => a.t === o.trail) && hypot(q.p[0] - J.p[0], q.p[1] - J.p[1]) < J.r + 2.5);
    const shutRows = [new Set(), new Set()], ends = [];
    for (const e of [-1, 1]) {
      const spot = (q, x = railX(q)) => [q.p[0] + q.s[0] * e * x, q.p[1] + q.s[1] * e * x];
      // en la boca de un túnel la peña todavía no llega a los lados: la baranda sigue hasta que la tapa
      const bare = (q) => { const p = spot(q, q.w + F.outM + 0.4); return !hallAt(...p, q.p[2] + 0.5) && height(...p) < q.p[2] + F.highM; };
      const pocket = rows.map((q) => pocketOf(out.V, q.p)), own = (q) => !q.pad && !pocket[q.i] && (q.kind === "ground" || (q.kind === "bridge" && !q.hung) || (q.kind === "tunnel" && bare(q)));
      // la entrada escondida sólo abre la baranda del lado por donde sale
      const aside = (o, q) => !hidden(o) || ((o.p[0] - q.p[0]) * q.s[0] + (o.p[1] - q.p[1]) * q.s[1]) * e > q.w * 0.6;
      const shut = (q) => { const p = spot(q); return !onTrail(...p, 0.35).some(({ q: o }) => Math.abs(o.p[2] - q.p[2]) < 1.4 && (o.trail !== t || Math.abs(o.i - q.i) > 10) && o.kind !== "tunnel" && aside(o, q) && !apart(o, q)) && !places.some(([u, v, r, z]) => hypot(p[0] - u, p[1] - v) < r && Math.abs(z - q.p[2]) < 1.5) && !near(...p, 1.5).some((n) => !inside[n.i] && Math.abs(n.z - q.p[2]) < 2.5); };
      const free = (q) => { const p = spot(q, q.w - 0.1); return !joints.some((J) => Math.abs(J.p[2] - q.p[2]) < 1.3 && hypot(p[0] - J.p[0], p[1] - J.p[1]) < J.r && J.arms.some((o) => { const x = p[0] - J.p[0], y = p[1] - J.p[1], c = [o.q.p[0] - J.p[0], o.q.p[1] - J.p[1]], l = hypot(...c), d = (x * c[0] + y * c[1]) / l; return (o.t !== t || Math.abs(o.stop - q.i) > 1) && d > 0 && d < l && Math.abs(x * c[1] - y * c[0]) / l < W.halfM; })); };
      // al lado de un campo no hay baranda: por ahí se sale a caminar (`isleYards.js`)
      const flat = rows.map((q) => { const p = spot(q, q.w + F.outM + 0.9); return out.yards().field(...p) && Math.abs(height(...spot(q)) - q.p[2]) < 0.6 && height(...p) > q.p[2] - 1.4; });
      for (let a = 0, i = 1; i <= rows.length; i++) if (i === rows.length || flat[i] !== flat[a]) { if (i - a < F.stubRows && a && i < rows.length) flat.fill(!flat[a], a, i); a = i; }
      const good = rows.map((q, i) => own(q) && !flat[i] && shut(q) && free(q));
      // a la boca de la gruta la baranda llega hasta el último tablón, de los dos lados (`railX` la deja por dentro del marco)
      const gate = t.well ? rows.findIndex((q) => q.kind === "tunnel") : -1;
      if (gate > 0) { let a = 0; while (rows[a].pad) a++; for (let i = a; i < rows.length && i < gate + 3; i++) good[i] = i < gate; }
      for (let a = 0; a < rows.length; a++) {
        if (!good[a]) continue; let b = a; while (good[b + 1]) b++;
        if (b > a || pocket[a - 1] || pocket[b + 1]) { const gateOf = (M, q) => { const x = M.local([...spot(q), q.p[2]])[0] < 0 ? -1 : 1; return gatePost(M, x); },
            // en la boca de un túnel la baranda remata en un pilote pegado a la orilla del arco
            open = (M, q) => { if (!M) return null; const g = gateOf(M, q); return joints.some((J) => hypot(J.p[0] - g[0], J.p[1] - g[1]) < J.r + 0.6) || onTrail(g[0], g[1], 0.35).some(({ q: o }) => Math.abs(o.p[2] - g[2]) < 2.2 && (o.trail !== t || Math.abs(o.i - q.i) > 14)) ? null : M; }, gA = open(pocket[a - 1], rows[a]), gB = open(pocket[b + 1], rows[b]), A = gA ? gateOf(gA, rows[a]) : meet(rows, spot, a, 1), B = gB ? gateOf(gB, rows[b]) : meet(rows, spot, b, -1), last = b;
          // el mecate va derecho al pilote de la boca: las filas que ya quedaron a la par de él no lo hacen entrar y devolverse
          const past = (M, q) => M && M.local([...spot(q), q.p[2]])[2] > M.face - 1; while (a < b - 1 && past(gA, rows[a])) a++; while (b > a + 1 && past(gB, rows[b])) b--;
          const n = max(1, round((b - a) / step)); for (let k = 0; k < n; k++) list.push({ e, a: a + round((b - a) * k / n), b: a + round((b - a) * (k + 1) / n), endA: !k, endB: k === n - 1, A: k ? null : A, B: k === n - 1 ? B : null, gateA: !k && !!gA, gateB: k === n - 1 && !!gB }); for (let i = a; i <= b; i++) shutRows[e > 0 ? 1 : 0].add(i); if (A) ends.push([A, a, e]); if (B) ends.push([B, b, e]); a = last; continue; }
        a = b;
      }
    }
    const res = { list, ends, at: (i, side) => shutRows[side > 0 ? 1 : 0].has(i) }; fences.set(t, res); return res;
  };
  /** ¿Hay una baranda a menos de `body` metros (en las esquinas de una unión, que son angostas, un poco menos) de (u, v), con los pies a `z`? */
  const railAt = (u, v, z, body) => (out.yards().fenced(u, v, body) && Math.abs(height(u, v) - z) < 1.3)
    // debajo de un puente bajito no se cabe (quien va por él, sí)
    || !onTrail(u, v).some(({ q }) => Math.abs(q.p[2] - z) < 0.6) && onTrail(u, v, F.outM).some(({ q }) => q.kind === "bridge" && q.p[2] - z > 0.7 && q.p[2] - z < 2)
    || joints.some((J) => Math.abs(J.p[2] - z) < 1.3 && hypot(u - J.p[0], v - J.p[1]) < J.r + 1 && J.sides.some(([a, b]) => toLine(u, v, a, b) < body * 0.75))
    // la del sendero, de fila a fila: así en la parte de afuera de una curva no queda ni una rendija
    || along(u, v, wideM + F.outM + 0.8).some(({ q }) => { const n = q.trail.rows[q.i + 1], R = z < q.p[2] + 1.3 && z > q.p[2] - (q.kind === "ground" ? 2.5 : 1.3) && rails(q.trail); if (R && R.ends.some(([p, i, e]) => i === q.i && toLine(u, v, p, [q.p[0] + q.s[0] * e * railX(q), q.p[1] + q.s[1] * e * railX(q)]) < body)) return true; return R && n && [-1, 1].some((e) => { if (!R.at(q.i, e) || !R.at(q.i + 1, e)) return false; const [a, b] = [q, n].map((r) => [r.p[0] + r.s[0] * e * railX(r), r.p[1] + r.s[1] * e * railX(r)]); return toLine(u, v, a, b) < body; }); })
    || stubs().some(([a, b]) => Math.abs(b[2] - z) < 1.3 && toLine(u, v, a, b) < body)
    || inPortal(out.V, u, v, z, body) || edgeAt(u, v, z, body);
  /** Las filas de `t` que van por dentro de una planicie: con campo a un lado al menos. Un cambio de menos de seis filas no cuenta. */
  const soils = new Map(), soil = (t) => { let S = soils.get(t); if (!S) { const Y = out.yards(); S = t.rows.map((q) => q.kind === "ground" && [-1, 1].some((e) => Y.field(q.p[0] + q.s[0] * e * (q.w + F.outM + 0.9), q.p[1] + q.s[1] * e * (q.w + F.outM + 0.9)))); for (let a = 0, i = 1; i <= S.length; i++) if (i === S.length || S[i] !== S[a]) { if (i - a < 6 && a && i < S.length && t.rows.slice(a, i).every((q) => q.kind === "ground")) S.fill(!S[a], a, i); a = i; } soils.set(t, S); } return S; };
  /** Las filas de `t` que no se dibujan: en medio de un campo, sin baranda a ningún lado, no hay sendero. Un pedazo de menos de ocho filas sigue como lo de al lado. */
  const bares = new Map(), bare = (t) => { let S = bares.get(t); if (!S) { const Y = out.yards(), soiled = soil(t), T = rails(t); S = t.rows.map((q, i) => soiled[i] && [-1, 1].every((e) => !T.at(i, e) && !Y.fenced(q.p[0] + q.s[0] * e * (q.w + F.outM), q.p[1] + q.s[1] * e * (q.w + F.outM), 0.7))); for (let a = 0, i = 1; i <= S.length; i++) if (i === S.length || S[i] !== S[a]) { if (i - a < 8 && a && i < S.length && t.rows.slice(a, i).every((q, k) => soiled[a + k])) S.fill(!S[a], a, i); a = i; } bares.set(t, S); } return S; };
  const toLine = (u, v, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], k = max(0, min(1, ((u - a[0]) * x + (v - a[1]) * y) / (x * x + y * y || 1))); return hypot(a[0] + x * k - u, a[1] + y * k - v); };
  // los puentes de mecate, el colgante y los balcones llevan la suya en la orilla, de punta a punta
  const edgeAt = (u, v, z, body) => {
    if (jointAt(u, v, z)) return false;
    // de cada sendero, la fila que se tiene al lado
    const by = new Map(); for (const { q } of onTrail(u, v)) if (Math.abs(q.p[2] - z) < 0.6) { const y = (u - q.p[0]) * q.f[0] + (v - q.p[1]) * q.f[1]; if (!(by.get(q.trail)?.d <= Math.abs(y))) by.set(q.trail, { q, y, d: Math.abs(y), x: Math.abs((u - q.p[0]) * q.s[0] + (v - q.p[1]) * q.s[1]) }); }
    // y el balcón que no sigue remata con la suya atravesada
    return by.size > 0 && [...by.values()].every(({ q, x, y }) => !q.pad && (q.kind === "ledge" || q.hung) && (x > q.w + F.outM - body || q.kind === "ledge" && !q.well && q.i === q.trail.rows.length - 1 && y > -body));
  };
  /** ¿Es suelo seco de la cala? Ahí se camina aunque esté más bajo que el resto de la isla. */
  const onCove = (u, v) => coveOut(u, v) < 4 && pondWet(Q.lagoon, u, v) > 0.5 && height(u, v) > Q.groundM - 0.35;
  // LA PEÑA de la cascada (`crag`): dónde es piedra pelada, y las piedras sueltas de su pie, con campo para el tren, el agua y quien camina
  const KR = I.crag, BR = KR.boulders, boulders = [], craggy = (u, v) => u > KR.face[0] && u < KR.face[2] && v > KR.face[1] && v < KR.face[3], jet = [I.spring.at[0], I.cliff.v];
  for (let n = 0; n < BR.n; n++) {
    const u = mix(BR.box[0], BR.box[2], rnd(n, 41)), v = mix(BR.box[1], BR.box[3], 1 - rnd(n, 44) ** 1.8), r = mix(BR.rM[0], BR.rM[1], rnd(n, 43) ** 1.7), z = height(u, v);
    if (z > 5 || Math.abs(u - jet[0]) < I.fall.wM / 2 + r + 0.3 || onTrail(u, v, r + BR.clearM).some((q) => q.z < z + r + 3) || near(u, v, C.halfM + r + BR.clearM).length || boulders.some((b) => hypot(b[0] - u, b[1] - v) < (b[2] + r) * 0.75)) continue;
    boulders.push([u, v, r, z + r * 0.1, n]);
  }
  /** Lo que hay que correrse por `f` desde `p` para dar con la cara del cerro; null si no está cerca. */
  const faceAt = (p, f, reach = 5) => { let was = -reach; for (let d = -reach; d <= reach; d += 0.1) { if (height(p[0] + f[0] * d, p[1] + f[1] * d) > p[2] + (f[2] || 0) * d) return d === -reach ? null : (was + d) / 2; was = d; } return null; };
  // LAS PIEDRAS DE LA CASCADA (`fall.rocks`): por los dos costados del chorro, pegadas al acantilado, y en media luna al pie, abiertas por donde sigue el agua
  const FR = I.fall.rocks, S0 = I.spring, foot = I.cliff.v - 0.1 - I.fall.outM;
  // `row`: 0, montadas en la orilla misma del agua, que se va apartando de la peña; 1, entre ella y la pared; 2, regadas por la pared hacia afuera
  for (const e of [-1, 1]) for (const row of [0, 1, 2]) for (let z = I.waterM - 0.2, n = 0; z < S0.zM - 0.3; n++) {
    const h = (k) => rnd(n, e + 5 + row * 7, k), q = max(0, (z - I.waterM) / (S0.zM - I.waterM)), r = mix(FR.rM[1], FR.rM[0], min(1, q * 1.1)) * (0.8 + h(46) * 0.45) * (row > 1 ? 0.7 : 1), edge = I.fall.wM / 2 * mix(1.18, 1, q), sheet = I.fall.outM * Math.sqrt(max(0, 1 - q));
    const u = S0.at[0] + e * (edge + r * (row > 1 ? 0.9 + h(47) * 0.9 : 0.1 + h(47) * 0.3)), d = faceAt([u, I.cliff.v - 3, z], [0, 1]), wall = d === null ? I.cliff.v - 0.3 : I.cliff.v - 3 + d;
    if (row < 2 || h(52) < 0.75 - q * 0.4) boulders.push([u, row > 1 ? wall + r * (h(55) - 0.55) * 0.5 : mix(I.cliff.v - 0.1 - sheet, wall, row * 0.55) - r * 0.12, r, z, 200 + n * 6 + e + row * 2]); z += r * (row > 1 ? 1 + h(48) * 0.8 : 0.85 + h(48) * 0.35);
  }
  for (let n = 0; n < FR.footN; n++) {
    const a = (n + 0.5) / FR.footN * Math.PI * 2, r = mix(FR.rM[0], FR.rM[1], rnd(n, 49)), k = 1 + rnd(n, 50) * 0.35, u = S0.at[0] + Math.cos(a) * (I.fall.wM * 0.62 + r * 0.5) * k, v = foot + Math.sin(a) * 1.9 * k; if (Math.abs(a - Math.PI * 1.5) < FR.openK || onTrail(u, v, r).length || near(u, v, C.halfM + r).length) continue;
    boulders.push([u, v, r, I.waterM + r * 0.05, 300 + n]);
  }
  // La copia del hilo de precarga contiene sólo datos. Si alguien llegó primero,
  // se conservan los árboles ya usados por las colisiones y por el dibujo.
  const terrain = () => ({ knots, trees: forest(V) });
  const loadTerrain = (data) => {
    for (const [key, h] of data.knots) knots.set(key, h);
    if (!forests.has(V)) forests.set(V, data.trees);
  };
  const out = { V, terrain, loadTerrain, faceAt, lit, isletOut, coveOut, joints, padAt, jointAt, flume: FL, ridgeAt, craggy, boulders, onCove, soil, bare, rails, stubs, railX, railAt, cable, cableNear, opens, halls, hallAt, hollow, floorAt, T, raw, height, near, along, onTrail, trails, caves, inside, shore, box, biome, knot, lowKnot, slope, wave };
  let yards = null;
  /** Las planicies que se caminan y la baranda que las bordea, con la de la costa (`isleYards.js`). */
  out.yards = () => {
    if (yards) return yards; yards = yardsOf(V, out, [...trackPosts(V), ...flumePosts(V)].flatMap((q) => q.feet.filter(Boolean)));
    // la esquina de una unión que da a un campo tampoco lleva baranda
    const open = (J, a, b) => { const x = (a[0] + b[0]) / 2 - J.p[0], y = (a[1] + b[1]) / 2 - J.p[1], l = (hypot(x, y) + F.outM + 0.9) / (hypot(x, y) || 1), u = J.p[0] + x * l, v = J.p[1] + y * l; return Math.abs(height(u, v) - J.p[2]) < 1 && yards.field(u, v); };
    for (const J of joints) if (J.arms.every((a) => a.q.kind === "ground")) J.sides = J.sides.filter(([a, b]) => !open(J, a, b));
    // DOS PILOTES a menos de `pinM` son uno: las barandas de los dos senderos rematan en él. Si alguna no llega, el lado se cierra desde ahí
    for (const J of joints) { J.pins = []; J.sides = J.sides.filter(([a, b]) => { if (hypot(a[0] - b[0], a[1] - b[1]) > F.pinM) return true; J.pins.push({ p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, J.p[2]], of: [a, b] }); return false; }); }
    const ended = trails.flatMap((t) => rails(t).ends);
    for (const J of joints) J.pins = J.pins.filter(({ p, of }) => {
      const own = ended.filter(([e]) => e[0] === p[0] && e[1] === p[1]); if (own.length > 1) return true;
      const far = own.length ? of.map((c) => ({ c, d: min(...own.map(([, i, e]) => { const q = trails.find((t) => rails(t).ends.some((x) => x === own[0])).rows[i]; return hypot(q.p[0] + q.s[0] * e * q.w - c[0], q.p[1] + q.s[1] * e * q.w - c[1]); })) })).sort((a, b) => b.d - a.d)[0].c : null; J.sides.push(far ? [p, far] : of); return false;
    });
    // CADA PUNTA de la baranda de un campo se amarra al remate suelto más cercano: el de un sendero, la esquina de una unión, o la orilla de
    // un puente. Así no queda ni un portillo ni una colita
    const loose = [], tips = yards.runs.filter((r) => r[0] !== r.at(-1)).flatMap((r) => [[r, 0], [r, r.length - 1]]).map(([r, i]) => ({ r, i, p: r[i] }));
    for (const t of trails) for (const q of rails(t).list) { const at = (i) => { const o = t.rows[i], x = q.e * (o.w + F.outM); return [o.p[0] + o.s[0] * x, o.p[1] + o.s[1] * x, o.p[2]]; }; if (q.endA && !q.A) loose.push(at(q.a)); if (q.endB && !q.B) loose.push(at(q.b)); }
    loose.railN = loose.length;
    for (const J of joints) for (const p of [...J.sides.flat(), ...J.pins.map((q) => q.p)]) loose.push([p[0], p[1], J.p[2]]);
    const edge = ([u, v, z]) => { let best = null; for (const { q } of along(u, v, wideM + 2.5)) if ((q.kind === "bridge" || q.kind === "ground") && Math.abs(q.p[2] - z) < 2.4) for (const e of [-1, 1]) { const x = e * (q.w + F.outM), p = [q.p[0] + q.s[0] * x, q.p[1] + q.s[1] * x, q.p[2]], d = hypot(p[0] - u, p[1] - v); if ((q.hung || rails(q.trail).at(q.i, e)) && d < 2.5 && !(best?.d <= d)) best = { p, d }; } return best?.p; };
    const pairs = tips.flatMap((t) => loose.map((p) => ({ t, p, d: hypot(p[0] - t.p[0], p[1] - t.p[1]) }))).filter((q) => q.d < F.tieM && Math.abs(q.p[2] - q.t.p[2]) < 2.4).sort((a, b) => a.d - b.d), used = new Set();
    const tie = (t, p) => { t.done = true; t.r[t.i] = [...p]; (t.r.tied ||= new Set()).add(t.i ? 1 : 0); };
    for (const { t, p } of pairs) { const k = p[0].toFixed(1) + p[1].toFixed(1); if (t.done || used.has(k)) continue; used.add(k); tie(t, p); }
    for (const t of tips) if (!t.done) { const p = edge(t.p) || pairs.find((q) => q.t === t)?.p; if (p) tie(t, p); }
    // el lado de una unión al que en una punta no le llega nada, junto a un campo, es una colita
    const same = (p, q) => hypot(p[0] - q[0], p[1] - q[1]) < F.pinM * 0.6, hit = [...ended.map(([p]) => p), ...loose.slice(0, loose.railN)];
    const held = (s, p) => hit.some((q) => same(q, p)) || tips.some((t) => t.done && same(t.r[t.i], p)) || joints.some((K) => K.sides.some((o) => o !== s && o.some((q) => same(q, p))));
    for (const J of joints) if (J.arms.every((a) => a.q.kind === "ground")) J.sides = J.sides.filter((s) => {
      if (s.every((p) => held(s, p)) || !s.some((p) => { const x = p[0] - J.p[0], y = p[1] - J.p[1], l = (hypot(x, y) + 1.2) / hypot(x, y); return yards.field(J.p[0] + x * l, J.p[1] + y * l); })) return true;
      for (const t of tips) if (t.done && s.some((p) => same(p, t.r[t.i])) && !hit.some((p) => same(p, t.r[t.i]))) t.r.tied.delete(t.i ? 1 : 0); return false;
    });
    yards.index();
    return yards;
  };
  cache.set(V, out);
  return out;
}

/** Las dos puertas de la terminal del teleférico, en el marco de la isla: [u, v] de cada una. */
const terminalGates = () => { const T = FERIA.teleferico.view3d; return ["in", "out"].map((k) => [T.top.gates[k][0] + T.offM[0], T.top.gates[k][1] + T.offM[1]]); };

// EL BOSQUE: dónde se para cada árbol. Aquí y no en el pintor porque también lo preguntan la cámara que sigue a quien va montado
// (`render/cameras/index.js`), quien camina la isla y la prueba de que a nadie le pega una copa (`tools/test-feria-motion.mjs`)
const moonlit = new WeakMap();
/** LAS LUCES DE LUNA (`isle.moon`): sobre los postes de las barandas, repartidas parejo y lejos de los faroles. [u, v, z] de cada una */
export function moons(V) {
  if (moonlit.has(V)) return moonlit.get(V);
  const I = V.isle, G = isleOf(V), M = I.moon, up = I.walk.fence.highM + M.upM, out = [], cells = new Map(), C = M.everyM;
  const add = (u, v, z) => {
    if (I.trailLamps.some(([a, b]) => hypot(a - u, b - v) < M.clearM && Math.abs(G.height(a, b) - z) < 4)) return;
    const a = floor(u / C), b = floor(v / C); for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) for (const p of cells.get(`${i},${j}`) || []) if (hypot(p[0] - u, p[1] - v, p[2] - up - z) < C) return;
    const p = [u, v, z + up], k = `${a},${b}`; out.push(p); (cells.get(k) || cells.set(k, []).get(k)).push(p);
  };
  for (const [u, v] of I.islet.ring) if (!I.islet.gaps.some(([a, b, m]) => hypot(a - u, b - v) < m)) add(u, v, I.islet.topM);
  for (const run of G.yards().runs) run.forEach((p) => add(...p));
  for (const t of G.trails) for (const { e, a } of G.rails(t).list) { const q = t.rows[a]; if (G.raw(q.p[0], q.p[1]) < q.p[2] + I.walk.roofM) { const x = e * (q.w + I.walk.fence.outM); add(q.p[0] + q.s[0] * x, q.p[1] + q.s[1] * x, q.p[2]); } }
  moonlit.set(V, out); return out;
}
const crowned = new WeakMap();
/** LAS COPAS QUE ALUMBRAN de noche (`isle.canopy`): [u, v, z de la copa, radio de su luz], una cada tanto. */
export function crowns(V) {
  if (crowned.has(V)) return crowned.get(V);
  const M = V.isle.canopy, out = [];
  for (const q of [...forest(V)].sort((a, b) => b.r - a.r)) { const z = q.o[2] + q.h * 0.72; if (q.h >= M.fromM && !out.some((p) => hypot(p[0] - q.o[0], p[1] - q.o[1], p[2] - z) < M.everyM)) out.push([q.o[0], q.o[1], z, q.r * 1.6 + M.outM]); }
  crowned.set(V, out); return out;
}
const spoken = new WeakMap();
/** LOS PARLANTES de la isla (`isle.speakers`): al lado de un sendero (`trail`, a `m` metros de su principio, del lado `side`) o en
 *  un punto (`at`). { kind, p, f (hacia dónde mira) } */
export function speakers(V) {
  if (spoken.has(V)) return spoken.get(V);
  const I = V.isle, G = isleOf(V), out = I.speakers.map((q) => {
    if (q.at) { const a = (q.deg || 0) * Math.PI / 180; return { kind: q.kind, p: q.at, f: [Math.cos(a), Math.sin(a)] }; }
    const t = G.trails.find((x) => x.id === q.trail).rows, r = t[min(t.length - 1, round(q.m * 2))], x = (I.walk.halfM + 0.85) * q.side, u = r.p[0] + r.s[0] * x, v = r.p[1] + r.s[1] * x;
    return { kind: q.kind, p: [u, v, G.height(u, v)], f: [-r.s[0] * q.side, -r.s[1] * q.side] };
  });
  spoken.set(V, out); return out;
}
const named = new WeakMap();
/** LOS RÓTULOS de los senderos (`isle.signs`): paralelos al sendero que nombran, detrás de su baranda, a `m` metros de su principio
 *  y del lado `side`. { lines, p, s (hacia el sendero), f (a lo largo) } */
export function signsOf(V) {
  if (named.has(V)) return named.get(V);
  const I = V.isle, G = isleOf(V), out = I.signs.map((q) => {
    const t = G.trails.find((x) => x.id === q.trail).rows, put = (i) => { const r = t[i], x = (I.walk.halfM + I.signOutM) * q.side; return [r.p[0] + r.s[0] * x, r.p[1] + r.s[1] * x, r.p[2]]; },
      // ni metido en la boca de un túnel ni tapándola: se corre por el sendero hasta que quede a la par
      clear = (i) => t[i] && !t[i].pad && t[i].kind !== "tunnel" && ![-0.9, 0, 0.9].some((k) => { const p = put(i), a = [p[0] + t[i].f[0] * k, p[1] + t[i].f[1] * k]; return [0.4, 1.2, 1.9].some((z) => blocksMouth(V, [...a, p[2] + z], 0.9)); }), at0 = min(t.length - 1, round(q.m * 2)), i0 = clear(at0) ? at0 : [...Array(24).keys()].flatMap((k) => [at0 + k, at0 - k]).find(clear) ?? at0,
      r = t[i0], x = (I.walk.halfM + I.signOutM) * q.side, u = r.p[0] + r.s[0] * x, v = r.p[1] + r.s[1] * x;
    // el rumbo, el de la cuerda de ese tramo: en una curva la tabla no se le atraviesa
    const a = t[Math.max(0, i0 - 3)].p, b = t[min(t.length - 1, i0 + 3)].p, l = Math.hypot(b[0] - a[0], b[1] - a[1]), f = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], e = (r.s[0] * -f[1] + r.s[1] * f[0]) * q.side > 0 ? -1 : 1;
    return { lines: q.text, row: r, p: [u, v, r.p[2]], f, s: [-f[1] * e, f[0] * e] };
  });
  named.set(V, out); return out;
}
const pickOf = (list, k) => list[min(list.length - 1, floor(k * list.length))];
const forests = new WeakMap();
/** Dónde va cada mata: una retícula corrida al azar (siempre la misma), con las de su ambiente, sin estorbarle a la vía, al agua,
 *  a los senderos ni a lo que esté construido. */
export function forest(V) {
  if (forests.has(V)) return forests.get(V);
  const I = V.isle, G = isleOf(V), out = [], F = I.forest;
  const free = (u, v, z, h, r) => !G.near(u, v, r + F.trackM + 3).some((q) => {
    if (G.inside[q.i] && z > q.z + 3) return false;
    const { p, up } = G.T.rows[q.i];
    return (q.d < r * 0.8 + F.trackM && q.z - 1.6 < z + h) || [1.6, 3.2].some((k) => hypot(p[0] + up[0] * k - u, p[1] + up[1] * k - v) < r + F.headM && p[2] + up[2] * k - 0.6 < z + h);
  });
  // al lado de un sendero cabe el tronco; la copa, sólo si queda arriba de la cabeza
  const walkable = (u, v, z, S, h, r) => !G.along(u, v, r + 3).some(({ q, d, z: at }) => q.kind !== "tunnel" && q.kind !== "ledge" && d < q.w + (S.lowK != null && z + h * S.lowK > at + 3.8 ? S.trunkM + 0.5 : r + 0.4) && at < z + h + 0.5);
  // ni un tronco parado en la boca de una cueva, donde el cerro todavía es delgado
  const mouth = (u, v, z) => G.along(u, v, I.walk.tunnel.halfM + 1.6).some(({ q, z: at }) => q.kind === "tunnel" && z - at < I.walk.tunnel.heightM + 4.5 && z - at > -2);
  // LA COPA NO SE METE EN EL CERRO: en una ladera el árbol nace en ángulo hacia afuera y luego dobla para arriba (`lean`, de la raíz a la copa),
  // así que el tronco mide lo de siempre. Lo que ni así se libra sube a lo sumo `F.liftM`; si no alcanza, ahí no va
  const crowns = new Map(), rowsOf = (S, h, r) => { const k = `${S.form}:${S.bare}:${h}:${r}`; let L = crowns.get(k); if (!L) { L = []; const q = { o: [0, 0, 0], h, r }; for (const e of [1, 0.6, 0.3]) for (let i = 0; i <= 24; i++) if (crownAt(S, q, h * i / 24) >= r * e * 0.98) { L.push([r * e, h * i / 24]); break; } crowns.set(k, L); } return L; };
  const rise = (L, u, v, z) => { let up = 0; for (const [d, low] of L) for (let a = 0; a < 16; a++) up = max(up, G.height(u + Math.cos(a * TAU / 16) * d, v + Math.sin(a * TAU / 16) * d) - z - low); return up; };
  // NI EN LOS PILOTES de la montaña rusa: cada pata y su dado; el árbol se aparta igual que del cerro
  const legs = trackPosts(V).flatMap(({ top, feet }) => feet.filter(Boolean).map((foot) => ({ top, foot })));
  const postsBy = (u, v, reach) => legs.map((q) => { const e = [q.top[0] - q.foot[0], q.top[1] - q.foot[1]], l = e[0] ** 2 + e[1] ** 2, k = l ? min(1, max(0, ((u - q.foot[0]) * e[0] + (v - q.foot[1]) * e[1]) / l)) : 0; return { ...q, at: [q.foot[0] + e[0] * k, q.foot[1] + e[1] * k] }; }).filter(({ at }) => hypot(at[0] - u, at[1] - v) < reach);
  /** Cuánto se mete un árbol en los pilotes, en metros: su copa con `F.postM` de aire, y su tronco. */
  const hitsPost = (near, q, S) => { let most = 0; if (S.form === "tuft" || S.form === "heliconia") return 0; for (const { top, foot } of near) for (let i = 0; i <= 24; i++) {
    const p = foot.map((a, j) => mix(a, top[j], i / 24)); if (p[2] < q.o[2] - q.up || p[2] > q.o[2] + q.h) continue;
    const c = CROWNS[S.form] || S.form === "pine" ? crownAt(S, q, p[2]) : p[2] > q.o[2] + q.h * 0.6 ? q.r * 0.85 : 0, t = trunkAt(q, p[2]); if (c) most = max(most, c + F.postM - hypot(p[0] - q.o[0], p[1] - q.o[1])); most = max(most, S.trunkM / 2 + 0.35 - hypot(p[0] - t[0], p[1] - t[1])); } return most; };
  const add = (kind, u0, v0, k, steep = false) => {
    // junto a un pilote, o donde el cerro se para, el pino de tronco largo es el de ladera
    if (F.slim[kind] && (hypot(...G.slope(u0, v0, 1)) > F.slimAt || postsBy(u0, v0, F.slimM).length)) kind = F.slim[kind];
    const S = I.trees[kind], h0 = mix(...S.hM, k), r = mix(...S.rM, k), z = G.height(u0, v0), K = I.cliff, wades = S.wades && z > I.seaM - 0.8; if (!wades && z < I.landM - 0.5) return false;
    let u = u0, v = v0, up = 0; if (!S.wades) {
      const L = rowsOf(S, h0, r), near = postsBy(u0, v0, F.leanM + r + 2); if (near.some(({ foot }) => hypot(foot[0] - u0, foot[1] - v0) < S.trunkM / 2 + V.coaster.postM * 1.4 + 0.15)) return false;
      const away = (x, y, lift) => hitsPost(near, { o: [x, y, z - 0.15 + lift], h: h0 + lift, r, up: lift, lean: x === u0 && y === v0 ? null : [x - u0, y - v0] }, S);
      up = max(0, rise(L, u, v, z - 0.15)); let bad = away(u, v, up);
      const steepK = hypot(...G.slope(u, v, 1)), bend = S.trunkM > 0.12 && h0 > 3 && (steepK > F.bendAt || near.some(({ at }) => hypot(at[0] - u0, at[1] - v0) < F.slimM)) ? min(F.bendM[1], F.bendM[0] + steepK * 0.25) : 0;
      if (up > 0.05 || bad > 0 || bend) {
        // hacia dónde sale: ladera abajo y lejos de los pilotes, lo menos que haga falta
        const g = G.slope(u, v, 1), out = near.reduce(([a, b], { at }) => { const d = hypot(u0 - at[0], v0 - at[1]) || 1; return [a + (u0 - at[0]) / d ** 3, b + (v0 - at[1]) / d ** 3]; }, [0, 0]), l = hypot(...g) || 1, m = hypot(...out) || 1;
        const down = min(1, steepK), turn = Math.atan2(-g[1] / l * down + (near.length ? out[1] / m : 0), -g[0] / l * down + (near.length ? out[0] / m : 0)); let best = up * 2 + bad * 4 + (bend ? 0.5 : 0);
        for (const e of bad > 0 || bend ? [0, 1, -1, 2, -2, 3, -3] : [0]) for (let d = bend || 0.4; d <= F.leanM; d += 0.4) { const [x, y] = [u0 + Math.cos(turn + e * 0.45) * d, v0 + Math.sin(turn + e * 0.45) * d], n = max(0, rise(L, x, y, z - 0.15)), w = away(x, y, n), cost = n * 2 + w * 4 + d * 0.02; if (cost < best - 0.01) { best = cost; up = n; bad = w; u = x; v = y; } if (n <= 0.05 && w <= 0) break; }
      }
      if (up <= 0.05) up = 0; if (up > F.liftM || bad > 0.05) return false; if (up > 0) up += 0.1;
    }
    const h = h0 + up, lean = u === u0 && v === v0 ? null : [u - u0, v - v0]; if (lean && (!walkable(u0, v0, z, S, h, 0.5) || mouth(u0, v0, z))) return false;
    if (signsOf(V).some((q) => Math.hypot(q.p[0] - u, q.p[1] - v) < r + 1.6)) return false;
    if ([0.1, 0.3, 0.5, 0.7, 0.9].some((e) => blocksMouth(V, [u, v, z + h * e], r + 0.2))) return false;   // ni delante de la boca de un túnel
    if (F.deck.some(([a, b, edge]) => u > a - r && u < b + r && v - r * 1.3 < edge + 0.4)) return false;
    if (G.yards().fenced(u, v, (S.trunkM || 0.3) + 0.6)) return false;
    if (G.isletOut(u, v) < I.islet.clearM + r * 0.6 || !wades && z < I.landM - 0.5 || !free(u, v, z, h, r) || !walkable(u, v, z, S, h, r) || mouth(u, v, z)) return false;
    if (G.cable.rows.some((q) => Math.abs(q.p[0] - u) < 12 && z + h > q.p[2] - 0.8 && hypot(q.p[0] - u, q.p[1] - v) < q.half + r && z < q.p[2] + q.high + 0.8)) return false;   // la góndola pasa por encima
    if (!steep && max(...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => Math.abs(G.height(u + a, v + b) - z))) > F.slopeM) return false;
    if (hypot(u - I.passage.at[0], v - I.passage.at[1]) < I.passage.rM + r) return false;
    if (hypot(u - I.house.at[0], v - I.house.at[1]) < I.house.rM + F.houseM + r || F.glades.some(([a, b, m]) => hypot(u - a, v - b) < m + r * 0.6) || u > K.u[0] - 1 && u < K.u[1] + 1 && v < K.v && v > I.pool.at[1] - I.pool.rM[1] - 7 && h > 3) return false;
    // ni la laguna, ni el embarcadero, ni el canal de la Tuca Loca
    const [a, b, c, d] = I.cove.rects[0]; if (pondWet(I.cove.lagoon, u, v) < 1 + r * 0.5 || u > a && u < c && v > b && v < d) return false;
    if (G.flume.near(u, v, r + 3.2).some((q) => z + h > q.z - 1)) return false;
    out.push({ kind, o: [u, v, (wades ? max(z, I.seaM + 2) : z) - 0.15 + up], up, lean, h: h0, r, a: rnd(u, v, 9) * TAU });
    return true;
  };
  for (const [kind, u, v] of F.placed) add(kind, u, v, 1);
  for (const [kind, u, v, k] of I.islet.trees) { const S = I.trees[kind]; out.push({ kind, o: [u, v, I.islet.topM - 0.15], h: mix(...S.hM, k), r: mix(...S.rM, k), a: rnd(u, v, 9) * TAU }); }
  const big = out.length, [u0, v0, u1, v1] = G.box;
  for (let v = v0, j = 0; v < v1; v += F.stepM, j++) for (let u = u0, i = 0; u < u1; u += F.stepM, i++) {
    const x = u + rnd(i, j, 1) * F.stepM, y = v + rnd(i, j, 2) * F.stepM, B = I.biomes[G.biome(x, y, G.height(x, y))];
    if (rnd(i, j, 6) > B.cover) continue;
    const names = Object.keys(B.trees); let w = rnd(i, j, 3) * names.reduce((s, n) => s + B.trees[n], 0), kind = names[0];
    for (const n of names) { if ((w -= B.trees[n]) <= 0) { kind = n; break; } }
    if (out.slice(0, big).some((t) => hypot(t.o[0] - x, t.o[1] - y) < t.r * 0.8)) continue;
    if (!add(kind, x, y, rnd(i, j, 4))) for (const low of B.under || []) if (add(low, x, y, rnd(i, j, 5))) break;
  }
  // LOS PINOS DE LAS LADERAS: donde el cerro se para, un pino cada tantos metros de ladera —no de planta—, siempre derecho para arriba
  const P = I.pines, B = I.cellM, near = new Map(), spot = (u, v) => floor(u / 4) * 1000 + floor(v / 4);
  for (let v = v0; v < v1; v += B) for (let u = u0; u < u1; u += B) {
    const s = hypot(...G.slope(u + B / 2, v + B / 2)); if (s < P.slope[0]) continue;
    const odds = P.cover * Math.sqrt(1 + min(s, P.slope[1]) ** 2) * B * B / P.everyM ** 2;
    for (let n = 0; n < 3; n++) {
      if (rnd(u, v, 40 + n) > odds / 3) continue;
      const x = u + rnd(u, v, 50 + n) * B, y = v + rnd(u, v, 60 + n) * B, z = G.height(x, y); if (z < I.landM + 1) continue;
      const kinds = P.kinds[G.biome(x, y, z)]; if (!kinds) continue;
      const beside = [-1, 0, 1].flatMap((a) => [-1, 0, 1].flatMap((b) => near.get(spot(x + a * 4, y + b * 4)) || [])); if (beside.some((q) => hypot(q[0] - x, q[1] - y, q[2] - z) < P.apartM)) continue;
      if (add(pickOf(kinds, rnd(u, v, 70 + n)), x, y, rnd(u, v, 80 + n), true)) { const k = spot(x, y); (near.get(k) || near.set(k, []).get(k)).push([x, y, z]); }
    }
  }
  forests.set(V, out);
  return out;
}

const gardens = new WeakMap();
/** EL JARDÍN del fondo de cada salón (`garden`): sin estorbarle al tren ni a los senderos. { kind, o, h, r, a } */
export function garden(V, H = null) {
  if (!H) return isleOf(V).halls.flatMap((H) => garden(V, H));
  if (!H.garden) return [];
  if (gardens.has(H)) return gardens.get(H);
  const I = V.isle, G = isleOf(V), S = H.garden, out = [], names = Object.keys(S.trees), all = names.reduce((s, n) => s + S.trees[n], 0);
  for (let i = 0; i < S.n; i++) {
    const a = i * 2.39996, k = Math.sqrt((i + 0.5) / S.n) * S.k, u = H.at[0] + Math.cos(a) * H.rM[0] * k, v = H.at[1] + Math.sin(a) * H.rM[1] * k;
    let w = rnd(i, 11) * all, kind = names[0]; for (const n of names) if ((w -= S.trees[n]) <= 0) { kind = n; break; }
    const Q = I.trees[kind], q = mix(...S.scale, rnd(i, 12)), low = Q.hM[1] < 2.5 ? 1 : q, h = mix(...Q.hM, 0.5) * low, r = mix(...Q.rM, 0.5) * low;
    if (H === I.hollow && hypot(u - I.passage.at[0], v - I.passage.at[1]) < I.passage.rM + r) continue;
    if (G.near(u, v, r + 3).some((n) => G.inside[n.i]) || G.along(u, v, r + W0(I)).some(({ q, d }) => q.p[2] < H.floorM + 1 || q.kind === "ledge" && h > q.p[2] - H.floorM - 1 && d < r * 0.85 + W0(I)) || H.pieces.some(([a, b, c]) => hypot(a - u, b - v) < r + c)) continue;
    if (G.cable.rows.some((n) => H.floorM + h > n.p[2] - 1 && hypot(n.p[0] - u, n.p[1] - v) < n.half * 0.6 + r)) continue;   // por ahí pasa la góndola
    out.push({ kind, o: [u, v, H.floorM - 0.1], h, r, a: rnd(i, 13) * TAU });
  }
  gardens.set(H, out);
  return out;
}
const W0 = (I) => I.walk.halfM + 0.7;

/** ¿Está el punto en el paso del tren, contando a la gente y el peralte de la vía? `own`: una fila de la que no cuenta lo cercano. */
export function inTrain(V, [u, v, z], own = null, pad = 0) {
  const G = isleOf(V), T = G.T, st = T.L / T.N, C = V.coaster.clearM;
  return G.near(u, v, 3.6).some(({ i, z: at }) => {
    if (Math.abs(z - at) > 3.6 || own != null && min(Math.abs(i - own), T.N - Math.abs(i - own)) * st < 7) return false;
    const { p, f, up } = T.rows[i], a = u - p[0], b = v - p[1], c = z - p[2]; if (Math.abs(a * f[0] + b * f[1] + c * f[2]) > 0.4) return false;
    const h = a * up[0] + b * up[1] + c * up[2]; if (h < 0.3 - pad || h > C.highM + pad) return false;
    return Math.abs(a * (up[1] * f[2] - up[2] * f[1]) + b * (up[2] * f[0] - up[0] * f[2]) + c * (up[0] * f[1] - up[1] * f[0])) < C.halfM + pad;
  });
}
const podded = new WeakMap();
/** LAS JÍCARAS DE LUZ que acompañan la subida del tren: { p: [u, v], z, foot, i }. Cada una se para al lado de la vía, a escuadra con su
 *  rumbo, y de un lado o del otro según dónde no le estorbe a nadie: ni a otro tramo de la vía, ni a un sendero, ni a las góndolas. */
export function podsOf(V) {
  if (podded.has(V)) return podded.get(V);
  const I = V.isle, G = isleOf(V), T = G.T, Q = I.pods, out = [], every = round(Q.everyM / (T.L / T.N)), M = Q.clearM;
  for (let i = round(Q.fromM / (T.L / T.N)), n = 0; i * T.L / T.N < T.top; i += every, n++) {
    // si ahí no cabe de ningún lado, un poquito antes o después
    for (const [m, e] of [0, 1.5, -1.5, 3, -3].flatMap((m) => (n % 2 ? [1, -1] : [-1, 1]).map((e) => [m, e]))) {
      const r = T.rows[round(i + m / T.L * T.N)], l = hypot(r.f[0], r.f[1]) || 1, s = [-r.f[1] / l, r.f[0] / l], z = r.p[2] + Q.upM;
      const p = [r.p[0] + s[0] * Q.sideM * e, r.p[1] + s[1] * Q.sideM * e], foot = max(I.seaM, G.height(...p) - 0.3), O = G.cableNear(...p, 3.6);
      if (z - foot < 0.8 || G.near(...p, M.other).some((q) => (q.d < M.rail || min(Math.abs(q.i - i), T.N - Math.abs(q.i - i)) * T.L / T.N > 9) && q.z - 0.8 < z + 1 && q.z + M.headM > foot)) continue;
      if (G.along(...p, I.walk.halfM + M.path).some((q) => q.q.kind !== "tunnel" && q.z < z + 1 && q.z + M.headM > foot) || O && O.q.p[2] - 1.2 < z + 1 && O.q.p[2] + 4 > foot) continue;
      if ([foot, mix(foot, z, 0.25), mix(foot, z, 0.5), mix(foot, z, 0.75), z, z + 0.5, z + 1].some((h) => inTrain(V, [...p, h], null, 0.45))) continue;
      out.push({ p, z, foot, i: n }); break;
    }
  }
  podded.set(V, out); return out;
}

const works = new WeakMap();
/** EL DADO de cada pata: cuánto se entierra, cuánto asoma y su lado, en gruesos de la pata; `flatK`, lo más echada que puede ir la pata
 *  (metros al lado por metro de alto), que de ahí en adelante saldría por el canto del dado. */
export const BASE_M = { downM: 0.6, upM: 0.25, wideK: 2.6, flatK: 2 };
/** LOS PILOTES DE LA VÍA: { top, feet } — del espinazo del riel al suelo, dos patas donde es alto; cada pie es el centro de la
 *  TAPA de su dado (`BASE_M`), que es donde la pata se para. Siempre en TIERRA: si a una pata le toca el agua, la vía de otro tramo, un sendero o las góndolas, se corre al lugar firme más cercano y queda inclinada; la vía no se
 *  mueve. Los preguntan el pintor, quien camina (`game/isleWalk.js`) y la prueba. */
export function trackPosts(V) {
  if (works.has(V)) return works.get(V);
  const C = V.coaster, I = V.isle, G = isleOf(V), T = G.T, out = [], every = max(1, round(C.postEveryM / (T.L / T.N))), deck = (v) => v < C.deckV;
  const ground = (u, v) => (V.gates.rectM[3] > v && deck(v) ? 0 : G.height(u, v)), dry = (u, v) => V.gates.rectM[3] > v && deck(v) || !deck(v) && G.height(u, v) > I.landM - 0.7;
  const clear = (top, foot, i) => {
    for (let k = 0; k <= 0.92; k += 0.04) {
      const [u, v, z] = foot.map((a, j) => mix(a, top[j], k)), far = (n) => { const d = Math.abs(n - i); return min(d, T.N - d) * T.L / T.N > 7; };
      if (G.near(u, v, 1.75).some((q) => far(q.i) && z > q.z - 0.7 && z < q.z + 3.3)) return false;
      if (G.along(u, v, I.walk.tunnel.halfM + 0.3).some(({ q, d }) => (q.kind === "tunnel" || d < I.walk.halfM + 0.5) && z > q.p[2] - 0.3 && z < q.p[2] + (q.kind === "tunnel" ? I.walk.tunnel.heightM + 0.3 : 3))) return false;
      const O = G.cableNear(u, v, 3.4); if (O && z > O.q.p[2] - 1 && z < O.q.p[2] + 5) return false;
      if (blocksMouth(V, [u, v, z], 0.3)) return false;   // ni delante de la boca de un túnel
      if (k > 0.12 && !deck(v) && G.height(u, v) > z + 0.6 || inTrain(V, [u, v, z], i, 0.13)) return false;
    }
    return true;
  };
  const plant = (top, u, v, i) => {
    const reach = min(C.leanM, max(7.5, (top[2] - I.landM) * 0.9 + 1.5));
    for (let r = 0; r <= reach; r += 0.6) for (let k = 0, n = r ? 16 : 1; k < n; k++) {
      const a = k / n * TAU, x = u + Math.cos(a) * r, y = v + Math.sin(a) * r; if (!dry(x, y)) continue;
      const foot = [x, y, ground(x, y) + BASE_M.upM], tall = top[2] - foot[2]; if (tall > 0.05 && hypot(x - top[0], y - top[1]) <= tall * BASE_M.flatK && clear(top, foot, i)) return foot;
    }
    return null;
  };
  // UNA PATA QUE SALE DEL TABLADO no se mete entre los mecates de la baranda: baja en el poste que tiene al lado (`coaster.railPosts`), sin dado: [u, v, z, 1]
  const stand = (top, u, v, i) => {
    const foot = plant(top, u, v, i); if (!foot || !deck(foot[1])) return foot;
    const off = ([a, b]) => hypot(a - foot[0], b - foot[1]), q = (C.railPosts || []).filter((p) => p[1] < top[1] && off(p) < 2.5).sort((a, b) => off(a) - off(b))[0];
    return q && clear(top, [...q, 0], i) ? [...q, 0, 1] : foot;
  };
  for (let i = 0; i < T.N; i += every) {
    const r = T.rows[i], [u, v, z] = r.p; if (G.inside[i] || r.loop && r.f[2] ** 2 + (1 - r.up[2]) > 0.25) continue;
    const top = [0, 1, 2].map((j) => r.p[j] - r.up[j] * 0.32), low = ground(u, v); if (z - low < 0.6 && !deck(v)) continue;
    const s = [r.f[1], -r.f[0]], tall = z - max(low, I.landM), w = tall > 3 ? 0.5 + tall * 0.1 : 0, feet = (w ? [-1, 1] : [0]).map((e) => stand(top, u + s[0] * w * e, v + s[1] * w * e, i)).filter(Boolean);
    if (feet.length) out.push({ i, top, feet });
  }
  // las torres del loop: dos, una a cada lado, de dos patas
  for (const { K } of T.loops) {
    const hi = T.rows.filter((r) => r.loop === K).reduce((a, b) => (b.p[2] > a.p[2] ? b : a)).p, side = [-K.dir[1], K.dir[0]], z = hi[2] + 1.6, half = Math.abs(K.sideM) / 2 + 2.6;
    const tops = [-1, 1].map((e) => [hi[0] + side[0] * half * e, hi[1] + side[1] * half * e, z]);
    tops.forEach((p) => { const feet = [-1, 1].map((e) => stand(p, p[0] + K.dir[0] * K.legM * e, p[1] + K.dir[1] * K.legM * e, -999)).filter(Boolean); out.push({ loop: true, top: p, feet, hi, mate: tops[1] }); });
  }
  works.set(V, out); return out;
}
const stilts = new WeakMap();
/** LOS PILOTES DEL CANAL de la Tuca Loca: { i (fila), top, feet } en el marco de la isla. No los hay en la laguna, en la cascada (que
 *  va sobre piedra) ni donde el canal ya se apoya en la ladera; ni se paran en un sendero ni en el río. */
export function flumePosts(V) {
  if (stilts.has(V)) return stilts.get(V);
  const G = isleOf(V), FL = G.flume, K = FL.C.trough, step = FL.T.L / FL.T.N, every = round(K.postEveryM / step), out = [];
  for (let i = floor(every / 2); i < FL.rows.length; i += every) {
    const r = FL.rows[i], [u, v, z] = r.p; if (r.low || r.fall) continue;
    const y = z + K.bottomM - 0.1, l = hypot(...r.f), n = [-r.f[1] / l, r.f[0] / l], feet = [-1, 1].map((e) => {
      const spread = K.halfM * 0.72 + max(0, y - G.height(u, v)) * 0.12, foot = [u + n[0] * e * spread, v + n[1] * e * spread], g = G.height(...foot);
      return y - g < 0.5 || G.along(...foot, V.isle.walk.halfM + 0.5).length ? null : [...foot, g - 0.5];
    });
    if (feet.some(Boolean)) out.push({ i, top: [u, v, y], n, feet });
  }
  stilts.set(V, out); return out;
}
// LA COPA de cada forma que baja hasta la gente: [centro, medio alto, ancho], en fracciones de su alto y su radio (como se dibujan en
// `c2d/isleFlora.js → SPECIES`). Las demás empiezan más arriba de cualquier cabeza, y las matas blandas se apartan
const CROWNS = { broadleaf: [0.66, 0.32, 1], cacao: [0.8, 0.24, 1], jicaro: [0.76, 0.2, 1], fern: [0.82, 0.18, 0.8] };
/** El radio de la copa de `q` (de `forest`) al alto `z`; 0 si ahí no hay. */
export function crownAt(S, q, z) {
  const k = (z - q.o[2]) / q.h, C = CROWNS[S.form];
  if (S.form === "pine") return k < S.bare || k > 1 ? 0 : q.r * (1 - (k - S.bare) / (1 - S.bare) * 0.85);
  return C && Math.abs(k - C[0]) < C[1] ? q.r * C[2] * Math.sqrt(1 - ((k - C[0]) / C[1]) ** 2) : 0;
}
/** Por dónde va el tronco de `q` al alto `z`: el que nace inclinado sale de la raíz hacia afuera y a `elbow` metros ya va a plomo. */
export function trunkAt(q, z) {
  if (!q.lean) return q.o; const elbow = Math.max(0.9, min(2.8, hypot(...q.lean) * 0.8 + 0.6)), k = 1 - Math.sin(min(1, Math.max(0, (z - q.o[2] + (q.up || 0)) / elbow)) * Math.PI / 2);
  return [q.o[0] - q.lean[0] * k, q.o[1] - q.lean[1] * k];
}
/** ¿Un cuerpo en (u, v) con los pies a `z` queda metido en la copa o en el tronco de `q`? */
export function inTree(V, q, u, v, z) {
  const S = V.isle.trees[q.kind], B = V.isle.walk.body, d = hypot(q.o[0] - u, q.o[1] - v);
  if (q.h < 2.2 && S.form !== "pine" && S.form !== "broadleaf" || d > q.r + B.headM + 0.1 + (q.lean ? hypot(...q.lean) : 0)) return false;
  const t = trunkAt(q, z + 0.9); if (z < q.o[2] + q.h * 0.6 && z + B.hatM > q.o[2] - (q.up || 0) && hypot(t[0] - u, t[1] - v) < S.trunkM / 2 + B.legsM) return true;
  for (let h = 0.4; h <= B.hatM; h += 0.45) { const r = crownAt(S, q, z + h); if (r > 0 && d < r * 0.92 + (h < B.headFromM ? B.legsM : B.headM) * 0.8) return true; }
  return false;
}
/** ¿Le estorba un pilote a quien camina en (u, v) con los pies a `z`: las piernas, la cabeza o el dado de abajo? */
export function postHits(V, u, v, z) {
  const B = V.isle.walk.body, m = V.coaster.postM;
  return postAt(V, u, v, z, B.legsM, B.headFromM) || postAt(V, u, v, z + B.headFromM, B.headM, B.hatM - B.headFromM)
    || trackPosts(V).some(({ feet, loop }) => feet.some((f) => Math.abs(f[2] - 0.35 - z) < 1.2 && hypot(f[0] - u, f[1] - v) < m * (loop ? 2.1 : 1.4) + B.legsM));
}
/** ¿Le estorba un pilote a un cuerpo en (u, v) con los pies a `z`? */
export function postAt(V, u, v, z, body, tall = 1.9) {
  const half = V.coaster.postM / 2;
  return trackPosts(V).some(({ top, feet, loop }) => Math.abs(top[0] - u) < 16 && Math.abs(top[1] - v) < 16 && feet.some((f) => {
    const d = top.map((a, j) => a - f[j]), k0 = max(0, (z - f[2]) / d[2]), k1 = min(1, (z + tall - f[2]) / d[2]); if (k0 > k1) return false;
    const L = d[0] ** 2 + d[1] ** 2, k = L < 1e-6 ? k0 : max(k0, min(k1, ((u - f[0]) * d[0] + (v - f[1]) * d[1]) / L));
    return hypot(f[0] + d[0] * k - u, f[1] + d[1] * k - v) < half * (loop ? 1.5 : 1) + body;
  }));
}
