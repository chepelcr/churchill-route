// Guías de doble tubo y plataformas horizontales para subir en la propia silla.
import { STAIRS, PASSAGE, LIFTS } from "../../domain/stairLifts.js";
import { rail, liftDeck } from "./stairLifts.js";
import { starFlash } from "../../domain/isleVault.js";
import { turned } from "../../game/feriaMotion.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { piece } from "./rigPiece.js";
import { shellOf } from "./isleCave.js";
import { LIVE } from "./world3dLive.js";

const TAU = 2 * Math.PI, N = 32;
const polar = (a, r, z) => [r * Math.cos(a), r * Math.sin(a), z];
const ring = (r, z) => Array.from({ length: N + 1 }, (_, i) => polar(TAU * i / N, r, z));
const { amber: AMBER, jade: JADE, ivory: IVORY, walls, floor } = MATERIALS.stairLifts;

export function liftRails(R, V) {
  rail(R, STAIRS);
  const I = V.isle, L = I.passage, H = I.hollow, { inside } = shellOf(V, H), [u, v] = L.at;
  const at = (i, h) => {
    const [x, y] = polar(TAU * i / N, L.rM - 0.015);
    return [u + x, v + y, h];
  };
  // El pasaje conserva la roca desde la bóveda hasta la cumbre.
  const rim = Array.from({ length: N + 1 }, (_, i) => {
    let h = L.topM;
    while (h > H.floorM + H.wallM - 1 && !inside(at(i, h))) h -= 0.06;
    return h - 0.12;
  });
  for (let i = 0; i < N; i++) {
    R.poly([at(i, rim[i]), at(i, L.topM), at(i + 1, L.topM), at(i + 1, rim[i + 1])], i & 2 ? walls[0] : walls[1]);
  }
}

// Dos coronas de ocho puntas con caras inclinadas y un corazón de luz.
function star(R, radius) {
  for (let i = 0; i < 16; i++) {
    const tip = (j) => polar(j * TAU / 16, radius * (j % 2 ? 0.31 : j % 4 ? 0.67 : 1), 0);
    const a = tip(i), b = tip(i + 1);
    for (const e of [-1, 1]) {
      const m = [0, 0, radius * 0.24 * e];
      R.glowPoly(e > 0 ? [m, a, b] : [m, b, a], i % 2 ? AMBER : IVORY);
    }
    if (!(i % 2)) R.glow(a, radius * 0.045, IVORY);
  }
}

export function liveLifts(R, V, t) {
  const I = V.isle, H = I.hollow, { p, chair, ride, car, found } = LIVE.lifts();
  // La boca de oro queda tapada al caminar. Sólo se abre al pasar
  // la plataforma y se vuelve a cerrar antes de devolver el control.
  const passage = I.passage;
  if (ride?.L !== PASSAGE || ride.focus === 0 || p[2] < passage.topM - 6) {
    piece(R, "isla:tapa", turned(0, [...passage.at, passage.topM + 0.01]), (Q) => {
      const edge = ring(passage.rM + 0.06, 0);
      for (let i = 0; i < N; i++) Q.poly([[0, 0, 0], edge[i], edge[i + 1]], i & 4 ? floor[0] : floor[1]);
    });
  }
  for (const L of LIFTS) {
    const here = ride?.L === L;
    const near = (q) => p && Math.abs(p[2] - q[2]) < 0.35 && Math.hypot(p[0] - q[0], p[1] - q[1]) < (L.secret ? 2.5 : 4);
    if (here || chair && !L.secret && (near(L.bottom) || near(L.top))) {
      const k = here ? ride.k : near(L.bottom) ? 0 : 1;
      liftDeck(R, L, k, here ? ride.focus : 0);
    }
    if (!L.secret) continue;
    if (here) piece(R, "isla:veta", turned(0), (Q) => rail(Q, L));
    else for (const q of [L.bottom, L.top]) if (near(q)) {
      piece(R, "isla:sello", turned(0, q), (Q) => {
        Q.glowLine(ring(0.55, 0.035), 0.035, AMBER);
        star(Q, 0.44);
      });
    }
    const dist = p ? Math.hypot(p[0] - L.at[0], p[1] - L.at[1]) : Infinity;
    if (!found || dist > 8 || p[2] < L.top[2] - 1) continue;
    // La estrella sólo se despliega al descubrir el pasaje y estando arriba.
    const k = Math.min(1, (8 - dist) / 3), o = [L.at[0] + 2.6, L.at[1] - 3.5, L.top[2] + 3.5 + 0.18 * Math.sin(t * 2)];
    const a = 0.24 * t, at = (i) => polar(a + TAU * i / 8, 1.7 * k, 0.28 * Math.sin(2 * a + i));
    const world = (q) => [o[0] + q[0], o[1] + q[1], o[2] + q[2]];
    const point = (q) => world([0.8 * q[0] + 0.6 * q[2], 0.6 * q[0] - 0.8 * q[2], q[1]]);
    star({ glow: (p, r, c) => R.glow(point(p), r, c), glowPoly: (P, c) => R.glowPoly(P.map(point), c) }, 1.24 * k);
    for (let i = 0; i < 8; i++) R.glow(world(at(i)), 0.07 * k, i % 2 ? JADE : IVORY);
  }
  // Un reflejo fugaz sobre el disco de oro al pasar el propio vagón.
  const flash = starFlash(H, car);
  if (flash) {
    const o = [...H.at, H.sun.zM - 1.1];
    const point = (q) => q.map((v, i) => o[i] + v);
    star({ glow: (p, r, c) => R.glow(point(p), r, c), glowPoly: (P, c) => R.glowPoly(P.map(point), c) }, 3.4 * flash);
  }
}
