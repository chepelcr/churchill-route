// Las plataformas de los dos salones. El ojo mira por el mismo hueco por el
// que sube la plataforma. El aro de arriba queda a ras de la montaña.
import { starFlash } from "../../domain/isleVault.js";
import { turned } from "../../game/feriaMotion.js";
import { piece } from "./rigPiece.js";
import { shellOf } from "./isleCave.js";
import { LIVE } from "./world3dLive.js";

const TAU = 2 * Math.PI, N = 32;
const polar = (a, r, z) => [r * Math.cos(a), r * Math.sin(a), z];
const ring = (r, z) => Array.from({ length: N + 1 }, (_, i) => polar(TAU * i / N, r, z));
const AMBER = "#ffcb54", JADE = "#72f5cc", IVORY = "#fff1ae";

export function liftShafts(R, V) {
  const I = V.isle;
  for (const L of I.lifts) {
    const H = I[L.hall], { inside } = shellOf(V, H), [u, v] = L.at;
    const at = (i, h) => {
      const [x, y] = polar(TAU * i / N, L.rM - 0.015);
      return [u + x, v + y, h];
    };
    // Cada lado de la bóveda llega a un alto distinto.
    const rim = Array.from({ length: N + 1 }, (_, i) => {
      let h = L.topM;
      while (h > H.floorM + H.wallM - 1 && !inside(at(i, h))) h -= 0.06;
      return h - 0.12;
    });
    const ink = L.secret ? ["#604234", "#412c32"] : ["#285047", "#213c3d"];
    for (let i = 0; i < N; i++) {
      const a = at(i, rim[i]), b = at(i + 1, rim[i + 1]);
      R.poly([a, at(i, L.topM), at(i + 1, L.topM), b], ink[(i >> 1) % 2]);
      if (i % 4 === 0) R.glowLine([a, at(i, L.topM)], 0.045, L.secret ? AMBER : JADE);
    }
  }
}

// El dibujo del piso se repite como una rosa de los vientos en la plataforma.
function platform(R, L, lit, moving) {
  const r = L.rM, rim = ring(r + (moving ? -0.045 : 0.045), 0.012);
  const ink = L.secret ? ["#58473b", "#665346"] : ["#603f2b", "#81563a"];
  const light = L.secret ? AMBER : JADE;
  for (let i = 0; i < N; i++) {
    const a = rim[i], b = rim[i + 1];
    R.poly([[0, 0, 0.012], a, b], ink[(i >> 1) % 2]);
    R.poly([a, [a[0], a[1], -0.14], [b[0], b[1], -0.14], b], ink[0]);
    if (lit && i % 4 === 0) {
      const angle = TAU * i / N;
      R.glowPoly([polar(angle - 0.28, r * 0.25, 0.024), polar(angle, r * (i % 8 ? 0.53 : 0.78), 0.024),
        polar(angle + 0.28, r * 0.25, 0.024)], light);
      R.glow(polar(angle, r * 0.87, 0.05), 0.075, IVORY);
    }
  }
  if (lit) R.glowLine(ring(r * 0.93, 0.04), 0.04, light);
  if (moving) {
    for (let i = 0; i < 8; i++) R.line([polar(i * TAU / 8, r * 0.86, 0), polar(i * TAU / 8, r * 0.86, 1)], 0.055, ink[0]);
    R.glowLine(ring(r * 0.86, 1), 0.046, light);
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
  const I = V.isle, H = I.hollow, { p, ride, car, found } = LIVE.lifts();
  for (const L of I.lifts) {
    const low = I[L.hall].floorM, here = ride?.L === L, r = L.rM;
    const dist = p ? Math.hypot(p[0] - L.at[0], p[1] - L.at[1]) : Infinity;
    const draw = (z, lit, moving = false) => piece(R, `isla:${L.hall}:${lit}:${moving}`,
      turned(0, [...L.at, z]), (Q) => platform(Q, L, lit, moving));
    if (here) draw(p[2], true, ride.focus === 1);
    else for (const z of [low, L.topM]) {
      const near = dist < r + 1 && Math.abs(p[2] - z) < 2;
      draw(z, !L.secret || near);
    }
    if (!L.secret || !found || dist > 8 || p[2] < L.topM - 1) continue;
    // La estrella sólo se despliega al descubrir el pasaje y estando arriba.
    const k = Math.min(1, (8 - dist) / 3), o = [L.at[0] + 2.6, L.at[1] - 3.5, L.topM + 3.5 + 0.18 * Math.sin(t * 2)];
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
