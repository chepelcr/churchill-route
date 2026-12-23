// LA VISTA «DESDE AFUERA» DE UN JUEGO — tercera persona: la cámara va CON quien se montó, viéndolo, y no mirando el juego
// desde un punto fijo. Todo en el marco del juego ([u, v, alto] en metros). Puro: lo prueba `tools/test-feria-motion.mjs`.
//
// Cómo acompaña lo dice cada juego (`feriaAssets.json → <juego>.view3d.ride.follow`):
//   from "face"   delante de su cara; "out" desde el eje del juego hacia afuera; "side" desde un costado fijo (`deg`)
//        "frame"  pegada al asiento (`atM`: adelante, hacia afuera, arriba): se mece y se voltea con él
//        "track"  en la montaña rusa, sobre la MISMA VÍA, `m` metros adelante: pasa por donde pasa el tren, así que nunca se
//                 mete en el cerro, en una cueva ni en una copa. Lo que se corre a un lado se recoge donde no hay campo
import FERIA from "../c2d/feriaAssets.json" with { type: "json" };
import { cabinAt, cabinS, cableLoop, toIsleM } from "../../game/cableway.js";
import { coasterTrack } from "../../game/coasterTrack.js";
import { put } from "../../game/feriaMotion.js";
import { forest, isleOf } from "../../domain/isle.js";

const { cos, sin, atan2, hypot, max, min, exp } = Math, RAD = Math.PI / 180;
const turnTo = (a, b) => atan2(sin(b - a), cos(b - a));
const mix = (a, b, k) => a + (b - a) * k;

/** ¿Se puede parar el ojo en `q`? Ni bajo el suelo, ni dentro de una copa, ni en el techo de la estación. */
export function openAt(V, q, pad = 0.45) {
  if (!V.isle) return true;
  const S = V.coaster.station;
  if (q[0] > S.u[0] - 1 && q[0] < S.u[1] + 1 && q[1] > S.v[0] - 1.5 && q[1] < S.backM + 1.5 && q[2] > S.roofM - 0.4 && q[2] < S.roofM + S.riseM + 0.5) return false;
  const B = V.landing.bridge; if (Math.abs(q[0] - B.u) < B.wM / 2 + 0.4 && q[1] > V.gates.out[1] - 1.5 && q[1] < B.v + 1.5 && Math.abs(q[2] - B.hM) < 0.35) return false;
  if (V.gates.rectM[3] < q[1] && isleOf(V).height(q[0], q[1]) + pad > q[2]) return false;
  return !forest(V).some((t) => { const d = hypot(t.o[0] - q[0], t.o[1] - q[1]); return d < t.r + pad && q[2] < t.o[2] + t.h + pad && (d < 0.5 + pad || q[2] > t.o[2] + t.h * 0.3 - pad); });
}
const ISLE = FERIA.iriria.view3d;
/** ¿Hay aire en `q` (marco del teleférico)? Adentro de la montaña, sólo por el eje de la línea. */
function airAt(V, q) { const p = toIsleM(V, q), G = isleOf(ISLE); return p[1] < 11 ? q[2] > 0.8 : G.height(p[0], p[1]) + 0.6 < p[2] && !G.hallAt(...p) && openAt(ISLE, p); }
/** El ojo sobre la vía: `phi` 0 lo ve de frente, ±π por la espalda; `k` cuánto se sale de ella. En 0 va encima del riel,
 *  `side` 1 adelante o -1 atrás: nunca de lado, que ahí iría parado sobre quien va sentado. */
export function trackEye(V, s, K, phi, lift, zoom, k, side = cos(phi) < 0 ? -1 : 1) {
  const T = coasterTrack(V), D = K.m * zoom, along = mix(side, cos(phi), k), back = (1 - along) / 2, G = T.at(s + D * along), h = mix(K.upM, K.backUpM, back);
  return put(G, [0, D * sin(phi) * k, h + max(0, sin(lift)) * D * k]);
}
/** ¿Va por la cueva a `s` metros, o a menos de `m` de una boca? */
export function inCave(V, s, m = 4) {
  if (!V.isle) return false;
  const G = isleOf(V), T = G.T, at = (x) => G.inside[((Math.round(x / T.L * T.N) % T.N) + T.N) % T.N];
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
    // en el loop la cámara se pone de cabeza con el tren
    const T = coasterTrack(V), w = T.loopK(s); if (w > 0) { const u = T.at(s).up; up = up.map((x, i) => mix(x, u[i], w)); }
  } else if (K.from === "cable") {
    // por la misma línea, detrás o delante de la góndola; de lado sólo donde hay aire
    const s = cabinS(V, M, seat >> 1), L = cableLoop(V), phi = K.deg * RAD + orbit.yaw, D = K.m * zoom, side = cos(phi) < 0 ? -1 : 1, here = cabinAt(V, M, seat >> 1);
    const spot = (k) => { const G = L.at(s + D * mix(side, cos(phi), k)), w = D * sin(phi) * k; return [G.p[0] - here.s[0] * w, G.p[1] - here.s[1] * w, max(G.p[2], here.p[2]) + K.upM + max(-0.6, sin(orbit.pitch)) * D * k]; };
    let k = 1; for (; k > 0; k -= 0.25) { const q = spot(k), eyes = [here.p[0], here.p[1], here.p[2] + 1.6]; if ([1, 0.75, 0.5].every((e) => airAt(V, q.map((x, i) => mix(eyes[i], x, e))))) break; }
    mem.k = mem.k == null ? max(0, k) : mix(mem.k, max(0, k), ease(k < mem.k ? 6 : 1.4)); eye = spot(mem.k);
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
