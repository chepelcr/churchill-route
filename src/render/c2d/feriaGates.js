// LAS PUERTAS DE LOS JUEGOS, dibujadas: un arco verde con ENTRADA y uno rojo con SALIDA, su portón de dos hojas que se abre
// sólo para quien pasa, la cerca entre una y otra, y —donde el asiento queda alto— la plataforma metálica con su escalera.
// Medidas, tintas y letreros: `feriaAssets.json → $rides.gate`; dónde: `game/feriaGates.js`.
import { GATE, gatesOf, landingOf, twinV } from "../../game/feriaGates.js";
import { frame, gateK, hammerDoors, hinge } from "../../game/feriaMotion.js";
import { gateLeaves, isleGate } from "./isleGate.js";
import { piece } from "./rigPiece.js";

const PX = 48;
export function rail(R, pts, hM, z = 0, ink = GATE.fenceInk) {
  R.at(z + hM, () => {
    for (const h of [0.5, 1]) R.line(pts.map(([u, v]) => [u, v, z + hM * h]), GATE.railM, ink);
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / GATE.stakeM));
      for (let k = i ? 1 : 0; k <= n; k++) { const u = a[0] + (b[0] - a[0]) * k / n, v = a[1] + (b[1] - a[1]) * k / n; R.line([[u, v, z], [u, v, z + hM]], GATE.railM, ink); }
    }
  });
}
function arch(R, g, S) {
  const s = [-g.n[1], g.n[0]], w = GATE.wM / 2 + GATE.postM / 2, H = GATE.heightM, B = GATE.boardM, half = w + GATE.postM;
  const on = (x, y = 0, z = 0) => [g.p[0] + s[0] * x + g.n[0] * y, g.p[1] + s[1] * x + g.n[1] * y, z];
  R.at(H - B, () => { for (const e of [-1, 1]) { const p = on(e * w); R.box(p[0], p[1], 0, H - B, GATE.postM, GATE.postM, S.post, g.a); } });
  R.at(H, () => {
    const c = on(0); R.box(c[0], c[1], H - B, H, GATE.depthM, half * 2, { top: S.trim, side: S.board }, g.a);
    if (R.shadow) return;
    for (const f of [1, -1]) {
      const o = on(0, f * (GATE.depthM / 2 + 0.02), H - B / 2), hw = half * PX, hh = B / 2 * PX;
      if (!R.faces(o, [g.n[0] * f, g.n[1] * f, 0])) continue;
      R.panel(o, [-s[0] * f / PX, -s[1] * f / PX, 0], [0, 0, -1 / PX], [-hw, -hh, hw, hh], (ctx) => {
        ctx.font = `${GATE.fontM * PX}px '${GATE.font}', sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = S.ink; ctx.fillText(S.text, 0, 0.03 * PX, hw * 1.8);
      }, `puerta:${S.text}`, true);
    }
    for (let i = 0; i < GATE.bulbs; i++) { const p = on((i / (GATE.bulbs - 1) - 0.5) * half * 1.9, 0, H + 0.05); R.glow(p, GATE.bulbM, S.bulb); }
  });
}
// el portón: dos hojas en el vano del arco, que abren hacia adentro: hacia afuera le daban a quien hace fila
function leaves(R, key, g, k, S) {
  const F = frame([g.p[0], g.p[1], 0], [-g.n[1], g.n[0], 0]), w = GATE.wM / 2 - 0.05, L = w - 0.06;
  for (const e of [-1, 1]) piece(R, `porton:${key}`, hinge(F, [e * w, 0, 0], -e, 1, k), (R) => R.at(GATE.leafM, () => {
    R.line([[0, 0, 0.15], [0, 0, GATE.leafM], [L, 0, GATE.leafM], [L, 0, 0.15], [0, 0, 0.15]], GATE.railM * 1.3, S.board);
    for (const q of [0.25, 0.5, 0.75]) R.line([[L * q, 0, 0.15], [L * q, 0, GATE.leafM]], GATE.railM * 0.8, S.board);
    R.line([[0, 0, 0.15], [L, 0, GATE.leafM]], GATE.railM * 0.8, S.trim);
  }));
}
// ── LA PLATAFORMA METÁLICA Y SU ESCALERA ──
const M = GATE.metal, ST = GATE.stairs;
// una baranda a `hM` de lo que pisa cada punto: pasamanos, barra del medio y un balaustre cada tanto
function handrail(R, pts) {
  R.at(pts[0][2] + M.handM, () => {
    for (const h of [0.5, 1]) R.line(pts.map(([u, v, z]) => [u, v, z + M.handM * h]), M.railM * (h < 1 ? 0.8 : 1.2), M.rail);
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / M.stakeM));
      for (let k = i ? 1 : 0; k <= n; k++) { const p = a.map((x, j) => x + (b[j] - x) * k / n); R.line([p, [p[0], p[1], p[2] + M.handM]], M.railM, M.rail); }
    }
  });
}
// `z0`: de qué alto arranca, si no es del suelo
export function stairs(R, L) {
  const { h, n, top, foot, x, g, z0 = 0 } = L, at = (a, r, z = 0) => L.at(a, r, z + z0), w = ST.wM / 2, ang = Math.atan2(g.n[0], -g.n[1]);
  R.at(z0 + h * 0.6, () => {
    for (let k = 1; k < n; k++) {
      const z = z0 + h * (1 - k / n), c = at(x, top + (k - 0.5) * ST.runM), e = at(x, top + k * ST.runM - 0.03);
      R.box(c[0], c[1], z - ST.treadM, z, ST.wM, ST.runM * 0.98, { top: M.tread, side: M.side }, ang);
      R.box(e[0], e[1], z, z + 0.012, ST.wM, 0.05, M.nosing, ang);
    }
    // las zancas que cargan las gradas, por los dos lados
    for (const e of [-1, 1]) R.line([at(x + e * w, top - 0.04, h - 0.1), at(x + e * w, foot, 0.08)], 0.14, M.side);
  });
  if (h > 0.3) for (const e of [-1, 1]) handrail(R, [at(x + e * w, top, h), at(x + e * w, foot, 0)]);
}
// el piso de rejilla con sus patas arriostradas; baranda en todo lo que no sea la escalera o el paso al carro (`doors`: [de, a] de cada
// uno; `ends`: las puntas quedan abiertas, que por ahí van las escaleras)
function deck(R, L, gaps, { doors = null, ends = false } = {}) {
  const { h, edgeM: r0, top: r1, wM, at, g } = L, cx = L.doorX != null ? 0 : L.x, a = cx - wM / 2, b = cx + wM / 2, c = at(cx, (r0 + r1) / 2), ang = Math.atan2(g.n[0], -g.n[1]);
  R.at(h, () => {
    R.box(c[0], c[1], h - M.slabM, h, wM, r1 - r0, { top: M.deck, side: M.side }, ang);
    if (!R.shadow) {
      for (const r of [r0 + 0.06, r1 - 0.06]) { const p = at(cx, r); R.box(p[0], p[1], h, h + 0.015, wM, 0.1, M.deckEdge, ang); }
      for (let i = 1; i < Math.round(wM / 0.4); i++) { const x = a + i * 0.4; if (x < b) R.line([at(x, r0 + 0.12, h + 0.012), at(x, r1 - 0.12, h + 0.012)], 0.03, M.side); }
    }
    const legs = Math.max(2, Math.round(wM / 2.2) + 1);
    for (let i = 0; i < legs; i++) {
      const x = a + 0.12 + (wM - 0.24) * i / (legs - 1), next = a + 0.12 + (wM - 0.24) * (i + 1) / (legs - 1);
      for (const r of [r0 + 0.12, r1 - 0.12]) {
        R.line([at(x, r, 0), at(x, r, h - M.slabM)], M.legM, M.leg);
        if (i + 1 < legs && h > 0.7) { R.line([at(x, r, 0.1), at(next, r, h - M.slabM)], M.legM * 0.5, M.leg); R.line([at(next, r, 0.1), at(x, r, h - M.slabM)], M.legM * 0.5, M.leg); }
      }
    }
  });
  const rung = (x, r) => at(x, r, h), w = ST.wM / 2, door = L.doorX != null ? L.doorX * at(1, 0)[0] : L.x, side = 0.95;
  // el borde de afuera, abierto en cada escalera
  let from = a; for (const x of gaps.sort((p, q) => p - q)) { if (x - w - from > 0.15) handrail(R, [rung(from, r1), rung(x - w, r1)]); from = x + w; }
  if (b - from > 0.15) handrail(R, [rung(from, r1), rung(b, r1)]);
  if (!ends) for (const x of [a, b]) handrail(R, [rung(x, r0 + 0.05), rung(x, r1)]);
  // y el de adentro, abierto donde queda la puerta del carro
  if (wM > 4) { let p = a; for (const [from, to] of [...(doors || [[door - side, door + side]]), [b, b]]) { if (from - p > 0.3) handrail(R, [rung(p, r0 + 0.05), rung(from, r0 + 0.05)]); p = to; } }
}
/** La de un juego REDONDO: un gajo que sigue su contorno. El borde de adentro va pegado al juego (`edgeM`), las barandas de los
 *  lados llegan hasta él, y el de afuera deja abierta sólo la escalera. */
function roundDeck(R, L) {
  const { h, edgeM: r0, top, wM, g } = L, w = ST.wM / 2, r1 = Math.hypot(top, w), half = wM / 2 / r0, open = Math.asin(w / r1), n = 8;
  const at = (q, r, z = h) => [Math.cos(g.a + q) * r, Math.sin(g.a + q) * r, z], arc = (a, b, r, z = h, k = n) => Array.from({ length: k + 1 }, (_, i) => at(a + (b - a) * i / k, r, z));
  R.at(h, () => {
    const I = arc(-half, half, r0), O = arc(-half, half, r1), low = (p) => [p[0], p[1], h - M.slabM];
    for (let i = 0; i < n; i++) { R.poly([I[i], O[i], O[i + 1], I[i + 1]], M.deck); R.poly([O[i], low(O[i]), low(O[i + 1]), O[i + 1]], M.side); R.poly([I[i + 1], low(I[i + 1]), low(I[i]), I[i]], M.side); }
    for (const [p, q] of [[O[0], I[0]], [I[n], O[n]]]) R.poly([p, q, low(q), low(p)], M.side);
    if (!R.shadow) {
      for (const [a, b] of [[r0, r0 + 0.11], [r1 - 0.11, r1]]) { const A = arc(-half, half, a, h + 0.012), B = arc(-half, half, b, h + 0.012); for (let i = 0; i < n; i++) R.poly([A[i], B[i], B[i + 1], A[i + 1]], M.deckEdge); }
      for (let i = 1; i < n; i++) { const q = -half + 2 * half * i / n; R.line([at(q, r0 + 0.14, h + 0.012), at(q, r1 - 0.14, h + 0.012)], 0.03, M.side); }
    }
    const legs = [-1, 0, 1].map((e) => e * (half - 0.02));
    legs.forEach((q, i) => { for (const r of [r0 + 0.14, r1 - 0.14]) {
      R.line([at(q, r, 0), at(q, r, h - M.slabM)], M.legM, M.leg);
      if (i < 2 && h > 0.7) { R.line([at(q, r, 0.1), at(legs[i + 1], r, h - M.slabM)], M.legM * 0.5, M.leg); R.line([at(legs[i + 1], r, 0.1), at(q, r, h - M.slabM)], M.legM * 0.5, M.leg); }
    } });
  });
  // de una sola pieza a cada lado: de la escalera, por el borde de afuera, y hasta pegar con el juego
  for (const e of [-1, 1]) handrail(R, [...arc(e * open, e * (half - 0.005), r1, h, 3), at(e * (half - 0.005), r0)]);
}
/** La que LE DA TODA LA VUELTA al juego (`ring`): cada quien sube a su carro por su lado. Se abre en las dos escaleras. Con `arc`, sólo va
 *  de una a la otra. */
function ringDeck(R, [A, B]) {
  const { h, edgeM: r0, top } = A, w = ST.wM / 2, r1 = Math.hypot(top, w), open = Math.asin(w / r1), TAU = Math.PI * 2, from0 = A.arc ? A.g.a - open - 0.12 : 0, run0 = A.arc ? B.g.a + open + 0.12 - from0 : TAU, n = A.arc ? 16 : 48, at = (q, r, z = h) => [Math.cos(q) * r, Math.sin(q) * r, z];
  const ring = (r, z = h) => Array.from({ length: n + 1 }, (_, i) => at(from0 + run0 * i / n, r, z)), low = (p) => [p[0], p[1], h - M.slabM], band = (P, Q, ink) => { for (let i = 0; i < n; i++) { const j = i + 1; R.poly([P[i], Q[i], Q[j], P[j]], ink); } };
  R.at(h, () => {
    const I = ring(r0), O = ring(r1); band(I, O, M.deck); band(O, O.map(low), M.side); band(I.map(low), I, M.side);
    if (A.arc) for (const i of [0, n]) R.poly([I[i], O[i], low(O[i]), low(I[i])], M.side);
    if (!R.shadow) {
      for (const [a, b] of [[r0, r0 + 0.11], [r1 - 0.11, r1]]) band(ring(a, h + 0.012), ring(b, h + 0.012), M.deckEdge);
      for (let i = 0; i < n; i++) R.line([at(from0 + run0 * i / n, r0 + 0.14, h + 0.012), at(from0 + run0 * i / n, r1 - 0.14, h + 0.012)], 0.03, M.side);
    }
    const legs = Math.round(run0 * r1 / 2.4);
    for (let i = 0; i < legs; i++) for (const r of [r0 + 0.14, r1 - 0.14]) { const q = from0 + run0 * i / legs, p = from0 + run0 * (i + 1) / legs; R.line([at(q, r, 0), at(q, r, h - M.slabM)], M.legM, M.leg); if (h > 0.7) R.line([at(q, r, i % 2 ? 0.1 : h - M.slabM), at(p, r, i % 2 ? h - M.slabM : 0.1)], M.legM * 0.5, M.leg); }
  });
  // la baranda de afuera, de una escalera a la otra; y en un gajo, sus dos puntas
  if (A.arc) for (const q of [from0, from0 + run0]) handrail(R, [at(q, r1 - 0.04), at(q, r0 + 0.1)]);
  for (const [a, b] of [[A.g.a, B.g.a], [B.g.a, A.g.a]].slice(0, A.arc ? 1 : 2)) { const from = a + open, run = ((b - open - from) % TAU + TAU) % TAU, k = Math.max(2, Math.round(run / 0.26)); handrail(R, Array.from({ length: k + 1 }, (_, i) => at(from + run * i / k, r1 - 0.04))); }
}
// LAS DOS DEL MARTILLO: una por cabina, con escalera en cada punta y un paso frente a cada puerta
function twinDecks(R, V, L) {
  const T = V.landing, a = V.bendDeg * Math.PI / 180, doors = hammerDoors(V).map(([p, q]) => [p, q].map((x) => x * Math.cos(a) + Math.sin(a) * V.cabM[2] * 0.45)), side = [doors[0][0] - 0.3, doors.at(-1)[1] + 0.55];
  for (const e of [-1, 1]) {
    for (const l of L) stairs(R, { ...l, x: e * l.s[1] * twinV(V) });
    const g = { p: [0, e * (T.edgeM + T.depthM)], n: [0, e], a: e * Math.PI / 2 };
    deck(R, { ...T, h: T.hM, top: T.edgeM + T.depthM, g, x: 0, at: (x, r, z = 0) => [x, e * r, z] }, [], { ends: true, doors: [[-side[1], -side[0]], side] });
  }
}
function landings(R, V) {
  if (!V.landing) return;
  const L = [landingOf(V, "in"), landingOf(V, "out")], same = Math.abs(L[0].g.a - L[1].g.a) < 0.01;
  if (V.landing.twin) { twinDecks(R, V, L); return; }
  if (!V.landing.stepM) for (const l of L) stairs(R, l);
  if (V.landing.own) return;
  if (V.landing.ring) { ringDeck(R, L); return; }
  if (V.gates.ringM) { for (const l of L) roundDeck(R, l); return; }
  if (same) deck(R, L[0], L.map((l) => l.x)); else for (const l of L) deck(R, l, [l.x]);
}
/** Los portones, que se mueven: en 3D van aparte de lo quieto. */
export function rideLeaves(R, V, M) {
  const G = gatesOf(V); if (!G) return;
  // la casa del terror no espera turno: las suyas quedan abiertas
  if (V.gates.isle) { for (const key of V.gates.trail ? ["in"] : ["in", "out"]) gateLeaves(R, G[key], { z: key === "out" ? V.gates.outZ : 0, key, ink: GATE[key].board, k: M ? gateK(M, key) : 0 }); return; }
  for (const key of ["in", "out"]) leaves(R, key, G[key], M ? gateK(M, key) : 0.85, GATE[key]);
}
/** Las dos puertas del juego, su cerca y su plataforma. Van en lo quieto. */
export function rideGates(R, V) {
  const G = gatesOf(V); if (!G) return;
  const ring = V.gates.ringM;
  if (ring) {
    const gap = (GATE.wM / 2 + GATE.postM) / ring, TAU = Math.PI * 2;
    for (const [a, b] of [[G.in.a, G.out.a], [G.out.a, G.in.a]]) {
      const span = ((b - a) % TAU + TAU) % TAU - gap * 2, n = Math.max(1, Math.round(span * ring / GATE.stakeM));
      rail(R, Array.from({ length: n + 1 }, (_, i) => { const q = a + gap + span * i / n; return [Math.cos(q) * ring, Math.sin(q) * ring]; }), GATE.fenceM);
    }
  }
  // la cerca de un rectángulo, abierta en cada puerta que caiga en su lado
  if (V.gates.fence) {
    const [u0, v0, u1, v1] = V.gates.rectM, gap = GATE.wM / 2 + GATE.postM, c = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    for (let k = 0; k < 4; k++) {
      const p = c[k], q = c[(k + 1) % 4], len = Math.hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
      const cuts = Object.values(G).filter((g) => Math.abs((g.p[0] - p[0]) * d[1] - (g.p[1] - p[1]) * d[0]) < 0.05).map((g) => (g.p[0] - p[0]) * d[0] + (g.p[1] - p[1]) * d[1]).sort((a, b) => a - b);
      const ends = [0, ...cuts.flatMap((t) => [t - gap, t + gap]), len];
      for (let i = 0; i < ends.length; i += 2) rail(R, [ends[i], ends[i + 1]].map((t) => [p[0] + d[0] * t, p[1] + d[1] * t]), GATE.fenceM);
    }
  }
  landings(R, V);
  // `isle`: los del islote son de madera, bejuco y palma
  // el de salida de la Tuca Loca (`gates.trail`) no va aquí: queda al final de su muelle (`domain/isleExits.js`)
  for (const key of V.gates.trail ? ["in"] : ["in", "out"]) if (V.gates.isle) isleGate(R, G[key], { text: GATE[key].text, z: key === "out" ? V.gates.outZ : 0 }); else arch(R, G[key], GATE[key]);
}
