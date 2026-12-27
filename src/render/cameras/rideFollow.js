// LA VISTA «DESDE AFUERA» DE UN JUEGO — tercera persona: la cámara va CON quien se montó, viéndolo, y no mirando el juego
// desde un punto fijo. Todo en el marco del juego ([u, v, alto] en metros). Puro: lo prueba `tools/test-feria-motion.mjs`.
//
// Cómo acompaña lo dice cada juego (`feriaAssets.json → <juego>.view3d.ride.follow`):
//   from "face"   delante de su cara; "out" desde el eje del juego hacia afuera; "side" desde un costado fijo (`deg`)
//        "frame"  pegada al asiento (`atM`: adelante, hacia afuera, arriba): se mece y se voltea con él
//        "track"  en la montaña rusa, sobre la MISMA VÍA, `m` metros adelante: pasa por donde pasa el tren, así que nunca se
//                 mete en el cerro, en una cueva ni en una copa. Lo que se corre a un lado se recoge donde no hay campo
import FERIA from "../c2d/feriaAssets.json" with { type: "json" };
import { cabinAt, cabinS, cableLoop, fromIsleM, toIsleM } from "../../game/cableway.js";
import { coasterTrack } from "../../game/coasterTrack.js";
import { put } from "../../game/feriaMotion.js";
import { forest, isleOf } from "../../domain/isle.js";

const { cos, sin, atan2, hypot, max, min, exp } = Math, RAD = Math.PI / 180;
const turnTo = (a, b) => atan2(sin(b - a), cos(b - a));
const mix = (a, b, k) => a + (b - a) * k;

/** ¿Se puede parar el ojo en `q`? Ni bajo el suelo, ni dentro de una copa, ni en el techo de la estación. */
export function openAt(V, q, pad = 0.45) {
  // la Tuca Loca anda por la isla: lo mismo, en el marco de ella
  if (V.form === "flume") { const A = ISLE.isle.flume.at, p = [A[0] - q[1], A[1] + q[0], q[2]], S = V.coaster.station; return !(q[2] > S.roofM - 0.6 && q[2] < S.roofM + S.riseM + 0.6 && q[0] > S.u[0] - 1.4 && q[0] < S.u[1] + 1.4 && q[1] > S.roofV[0] - 1.4 && q[1] < S.roofV[1] + 1.4) && isleOf(ISLE).height(p[0], p[1]) + pad < p[2] && openTrees(ISLE, p, pad); }
  if (!V.isle) return true;
  const S = V.coaster.station;
  if (q[0] > S.u[0] - 1 && q[0] < S.u[1] + 1 && q[1] > S.v[0] - 1.5 && q[1] < S.backM + 1.5 && q[2] > S.roofM - 0.4 && q[2] < S.roofM + S.riseM + 0.5) return false;
  const B = V.landing.bridge; if (Math.abs(q[0] - B.u) < B.wM / 2 + 0.4 && q[1] > V.gates.out[1] - 1.5 && q[1] < (B.isle ? B.isle.toV : B.v) + 1.5 && Math.abs(q[2] - B.hM) < 0.35) return false;
  if (V.gates.rectM[3] < q[1] && isleOf(V).height(q[0], q[1]) + pad > q[2]) return false;
  return openTrees(V, q, pad);
}
// Índice por copa. En una curva se prueba el brazo de la cámara decenas de veces por cuadro.
// Una copa pertenece a todas las celdas que toca, incluso al otro lado de la línea de la cuadrícula.
const groves = new WeakMap(), CELL_M = 8;
function openTrees(V, [x, y, z], pad) {
  let cells = groves.get(V);
  if (!cells) {
    cells = new Map();
    for (const tree of forest(V)) {
      const [u, v] = tree.o;
      for (let i = Math.floor((u - tree.r) / CELL_M); i <= Math.floor((u + tree.r) / CELL_M); i++) {
        if (!cells.has(i)) cells.set(i, new Map());
        const column = cells.get(i);
        for (let j = Math.floor((v - tree.r) / CELL_M); j <= Math.floor((v + tree.r) / CELL_M); j++) {
          if (!column.has(j)) column.set(j, []);
          column.get(j).push(tree);
        }
      }
    }
    groves.set(V, cells);
  }
  for (let i = Math.floor((x - pad) / CELL_M); i <= Math.floor((x + pad) / CELL_M); i++) {
    const column = cells.get(i);
    if (!column) continue;
    for (let j = Math.floor((y - pad) / CELL_M); j <= Math.floor((y + pad) / CELL_M); j++) {
      const trees = column.get(j);
      if (!trees) continue;
      for (const { o, h, r } of trees) {
        if (z >= o[2] + h + pad) continue;
        const d2 = (o[0] - x) ** 2 + (o[1] - y) ** 2;
        if (d2 < (r + pad) ** 2 && (d2 < (0.5 + pad) ** 2 || z > o[2] + h * 0.3 - pad)) return false;
      }
    }
  }
  return true;
}
const ISLE = FERIA.iriria.view3d;
// ── ADENTRO DE UNA CUEVA la cámara gira alrededor de quien va montado igual que afuera: el brazo sólo se encoge hasta donde hay
// aire. Antes se recogía sobre la línea y, al girarla, saltaba de adelante para atrás.
/** ¿Hay aire en `p` (marco de la isla): en un salón, en el túnel del tren, en el del teleférico, o ya afuera? */
export function caveAir(V, p) {
  const G = isleOf(V), I = V.isle, [u, v, z] = p, H = G.hallAt(u, v, z + 0.4, 0.95);
  if (H) return z > H.floorM + 0.5 && !G.onTrail(u, v).some((q) => Math.abs(q.z - z) < 0.4);
  // la pared del túnel es una cáscara: ni en ella ni pegado
  let shell = false;
  if (G.near(u, v, I.tunnel.heightM).some(({ i }) => { const { p: o, f, up } = G.T.rows[i]; const lit = G.lit[i], halfM = lit ? I.holo.halfM : I.tunnel.halfM, highM = lit ? I.holo.upM : I.tunnel.heightM; if (!G.inside[i] && !lit) return false; const d = [u - o[0], v - o[1], z - o[2]], a = d[0] * f[0] + d[1] * f[1] + d[2] * f[2], h = d[0] * up[0] + d[1] * up[1] + d[2] * up[2], w = Math.sqrt(max(0, d[0] ** 2 + d[1] ** 2 + d[2] ** 2 - a * a - h * h)); const m = hypot(w / halfM, h / highM); if (Math.abs(a) >= 0.6 || h < -0.6) return false; if (m >= 0.88 && m < 1.18) shell = true; return h > 0.35 && m < 0.88; })) return true;
  if (shell) return false;
  const c = G.cableNear(u, v, I.cable.halfM)?.q; if (c && c.kind !== "air") { const w = (u - c.p[0]) * c.s[0] + (v - c.p[1]) * c.s[1], h = z - c.p[2] + 1; if (h > 0.3 && hypot(w / c.half, h / (c.high + 1)) < 0.88) return true; }
  return G.height(u, v) + 0.45 < z && openAt(V, p);
}
/** El ojo alrededor de `eyes` (marco de la isla), hacia `yaw` (de dónde mira) y a `el` de alto: hasta `far`, lo que quepa. */
export function caveEye(V, eyes, yaw, el, far) {
  const c = cos(el), d = [cos(yaw) * c, sin(yaw) * c, sin(el)], at = (m) => eyes.map((x, i) => x + d[i] * m); let m = 0.6;
  while (m < far && caveAir(V, at(m + 0.35))) m += 0.2;
  return { d, m: min(m, far) };
}
// mezcla el ojo de afuera con el de cueva: `on` si va por una; el brazo se encoge de una vez y se estira despacio
function caveArm(mem, on, eye, eyes, yaw, el, far, dt, ahead = []) {
  mem.cave = mem.cave == null ? +on : max(0, min(1, mem.cave + (on ? dt : -dt) * 1.8)); if (!mem.cave) { mem.arm = null; return eye; }
  // lo que va a caber en un momento: el brazo se recoge antes de llegar a la boca
  const q = caveEye(ISLE, eyes, yaw, el, far), want = min(q.m, ...ahead.map(([e, a]) => caveEye(ISLE, e, a, el, far).m)); mem.arm = mem.arm == null ? q.m : min(q.m, mix(mem.arm, want, 1 - exp(-(want < mem.arm ? 9 : 2) * dt)));
  const k = mem.cave * mem.cave * (3 - 2 * mem.cave); return eye.map((x, i) => mix(x, eyes[i] + q.d[i] * mem.arm, k));
}
/** ¿Hay aire en `q` (marco del teleférico)? Adentro de la montaña, sólo por el eje de la línea. */
function airAt(V, q) { const p = toIsleM(V, q), G = isleOf(ISLE); return p[1] < 11 ? q[2] > 0.8 : G.height(p[0], p[1]) + 0.6 < p[2] && !G.hallAt(...p) && openAt(ISLE, p); }
/** El ojo sobre la vía: `phi` 0 lo ve de frente, ±π por la espalda; `k` cuánto se sale de ella. En 0 va encima del riel,
 *  `side` 1 adelante o -1 atrás: nunca de lado, que ahí iría parado sobre quien va sentado. */
export function trackEye(V, s, K, phi, lift, zoom, k, side = cos(phi) < 0 ? -1 : 1) {
  const T = coasterTrack(V), D = K.m * zoom, along = mix(side, cos(phi), k), back = (1 - along) / 2, G = T.at(s + D * along), h = mix(K.upM, K.backUpM, back);
  return put(G, [0, D * sin(phi) * k, h + max(0, sin(lift)) * D * k]);
}
/** ¿Va por la cueva —o por el túnel de luz— a `s` metros, o a menos de `m` de una boca? */
export function inCave(V, s, m = 4) {
  if (!V.isle) return false;
  const G = isleOf(V), T = G.T, at = (x) => { const i = ((Math.round(x / T.L * T.N) % T.N) + T.N) % T.N; return G.inside[i] || G.lit[i]; };
  for (let d = -m; d <= m; d += 1) if (at(s + d)) return true;
  return false;
}

/**
 * Dónde van el ojo y la mira este cuadro. `F` es el marco del asiento, `mem` lo que la cámara recuerda de un cuadro a otro,
 * `clear(q)` si el ojo cabe en ese punto entre los juegos vecinos. Devuelve `{ eye, aim, up, fovDeg }`.
 */
export function followRide({ V, M, seat, F, orbit, zoom = 1, dt, mem, clear = () => true }) {
  const K = V.ride.follow, aim = put(F, [0, 0, K.aimM ?? 1.5]), ease = (rate) => 1 - exp(-rate * dt);
  let eye, up = [0, 0, 1];
  if (K.from === "track") {
    const s = M.s - (seat + 1) * V.coaster.gapM, phi = K.deg * RAD + orbit.yaw, D = K.m * zoom;
    if (mem.side == null || mem.k > 0.6) mem.side = cos(phi) < 0 ? -1 : 1;
    const side = mem.side;
    // cuánto cabe corrida aquí y donde va a estar en un momento: se recoge ANTES de llegar a la copa o a la boca
    const fits = (at) => {
      if (inCave(V, at) || inCave(V, at + D * side)) return 0;
      const T = coasterTrack(V), eyes = put(T.at(at), [0, 0, K.aimM]);
      for (let k = 1; k > 0.1; k -= 0.2) { const q = trackEye(V, at, K, phi, orbit.pitch, zoom, k, side); if ([1, 0.75, 0.5].every((f) => openAt(V, q.map((x, i) => mix(eyes[i], x, f))))) return k; }
      return 0;
    };
    const v = M.v || 0, k = min(fits(s), fits(s + v * 0.15), fits(s + v * 0.35));
    mem.k = mem.k == null ? k : mix(mem.k, k, ease(k < mem.k ? K.tuckRate : K.openRate));
    eye = trackEye(V, s, K, phi, orbit.pitch, zoom, mem.k, side);
    if (V.isle) {
    // (yendo despacio mira igual de lejos: si no, el brazo se recoge ya encima de la boca)
    const look = max(v, 14), G = isleOf(V), spot = (x) => { const q = coasterTrack(V).at(x); return [put(q, [0, 0, K.aimM]), atan2(q.f[1], q.f[0]) + phi, q.p]; }, [eyes, yaw, here] = spot(s), el = max(-0.25, K.caveUpDeg * RAD + orbit.pitch);
    eye = caveArm(mem, inCave(V, s, 5) || inCave(V, s + look * 0.6, look * 0.35 + 2) || !!G.hallAt(...here, 0.96), eye, eyes, yaw, el, D, dt, [0.12, 0.25, 0.4, 0.6].map((k) => spot(s + look * k)));
    }
    // en el loop la cámara se pone de cabeza con el tren
    const T = coasterTrack(V), w = T.loopK(s); if (w > 0) { const u = T.at(s).up; up = up.map((x, i) => mix(x, u[i], w)); }
  } else if (K.from === "cable") {
    // por la misma línea, detrás o delante de la góndola; de lado sólo donde hay aire
    const s = cabinS(V, M, seat >> 1), L = cableLoop(V), phi = K.deg * RAD + orbit.yaw, D = K.m * zoom, side = cos(phi) < 0 ? -1 : 1, here = cabinAt(V, M, seat >> 1);
    const spot = (k) => { const G = L.at(s + D * mix(side, cos(phi), k)), w = D * sin(phi) * k; return [G.p[0] + here.s[0] * w, G.p[1] + here.s[1] * w, max(G.p[2], here.p[2]) + K.upM + max(-0.6, sin(orbit.pitch)) * D * k]; };
    let k = 1; for (; k > 0; k -= 0.25) { const q = spot(k), eyes = [here.p[0], here.p[1], here.p[2] + 1.6]; if ([1, 0.75, 0.5].every((e) => airAt(V, q.map((x, i) => mix(eyes[i], x, e))))) break; }
    mem.k = mem.k == null ? max(0, k) : mix(mem.k, max(0, k), ease(k < mem.k ? 6 : 1.4)); eye = spot(mem.k);
    const go = L.at(s).f, G = isleOf(ISLE), p = toIsleM(V, here.p), near = (m) => { const q = toIsleM(V, L.at(s + m).p); return G.hallAt(...q) || (G.cableNear(q[0], q[1], 3)?.q.kind ?? "air") !== "air"; };
    eye = fromIsleM(V, caveArm(mem, !!(near(0) || near(5) || near(-3)), toIsleM(V, eye), [p[0], p[1], p[2] + K.aimM], atan2(go[1], go[0]) - phi, K.caveUpDeg * RAD + orbit.pitch, D, dt));
  } else if (K.from === "frame") {
    const c = cos(orbit.yaw), n = sin(orbit.yaw), x = K.atM[0], z = K.atM[2],
      // siempre por el lado de afuera: por el de adentro se le atraviesa quien va en la banca de al lado
      y = K.atM[1] * (F.s[0] * F.p[0] + F.s[1] * F.p[1] < -0.01 ? -1 : 1);
    up = F.up;
    eye = put(F, [(x * c - y * n) * zoom, (x * n + y * c) * zoom, z + sin(orbit.pitch) * x]);
  } else {
    const yaw = (K.from === "face" ? atan2(F.f[1], F.f[0]) : K.from === "out" ? atan2(F.p[1], F.p[0]) : 0) + K.deg * RAD;
    mem.yaw = mem.yaw == null ? yaw : mem.yaw + turnTo(mem.yaw, yaw) * ease(K.rate || 6);
    const a = mem.yaw + orbit.yaw, el = max(-0.2, K.upDeg * RAD + orbit.pitch);
    let d = K.m * zoom;
    const at = (d) => [aim[0] + cos(a) * cos(el) * d, aim[1] + sin(a) * cos(el) * d, max(1.1, aim[2] + sin(el) * d)];
    while (d > 2 && !clear(at(d))) d -= 0.4;
    mem.d = mem.d == null ? d : mix(mem.d, d, ease(d < mem.d ? 9 : 2));
    eye = at(mem.d);
  }
  return { eye, aim, up, fovDeg: K.fovDeg || 62 };
}
