// LAS BOCAS de los túneles de la isla: las del tren, las de los senderos, la del túnel de luz y las del teleférico. Pura geometría: de
// aquí salen su marco y sus rayas (`iriria.js`), el color de su alrededor (`isleGround.js`) y qué no se les puede parar delante (`isleTrails.js`).
import { isleOf } from "./isle.js";
import { coasterTrack } from "../game/coasterTrack.js";
import { hypot } from "./hypot.js";

const TAU = Math.PI * 2, { cos, sin, max, floor } = Math;
const side3 = (r) => [r.up[1] * r.f[2] - r.up[2] * r.f[1], r.up[2] * r.f[0] - r.up[0] * r.f[2], r.up[0] * r.f[1] - r.up[1] * r.f[0]];
/** LAS BOCAS con rayas (`isle.rays`): el marco de cada una (su medio, su costado y su alto) y sus rayos, uno por uno. */
const rayMouths = new WeakMap();
export function mouths(V) {
  if (rayMouths.has(V)) return rayMouths.get(V);
  const I = V.isle, G = isleOf(V), W = I.walk.tunnel, N = I.tunnel, H = I.holo, L = I.rays, K = I.inks, T = coasterTrack(V), out = [];
  const flat = [0, 0, 1];
  const add = (o, f, s, up, halfM, highM, full, seed, own, sky) => {
    // un punto del marco: a `k` metros de la boca y `d` hacia adentro. Por los costados baja a plomo; el del túnel de luz da la vuelta entera
    const at = (a, k, d = 0) => { const low = !full && (a < 0 || a > Math.PI), x = (low ? (a < 0 ? 1 : -1) : cos(a)) * (halfM + k), y = (low ? (a < 0 ? a : Math.PI - a) : sin(a)) * (highM + k); return o.map((c, e) => c + s[e] * x + up[e] * y + f[e] * d); };
    const xy = (p) => { const d = p.map((x, e) => x - o[e]), on = (q) => d[0] * q[0] + d[1] * q[1] + d[2] * q[2]; return [on(s), on(up)]; };
    const [from, to, n] = full ? [0, TAU, 14] : own ? [-0.28, Math.PI + 0.28, 11] : sky ? [0, Math.PI, 13] : [-0.24, Math.PI + 0.24, 10];
    // cada raya es una piedra del marco que sigue: sus dos orillas son las mismas juntas, y su tono, el mismo
    const joint = (a) => { const [x, y] = xy(at(a, 0)), [x1, y1] = xy(at(a, 1)), l = hypot(x1 - x, y1 - y); return { a, x, y, dx: (x1 - x) / l, dy: (y1 - y) / l }; }, turn = (p, l) => { const [x, y] = xy(p); return l.dx * (y - l.y) - l.dy * (x - l.x); };
    const joints = Array.from({ length: n + 1 }, (_, i) => from + (to - from) * i / n).map((a) => (a >= 1.5 * Math.PI ? a - TAU : a)).filter((a, i) => !full || i < n).sort((a, b) => a - b);
    const fan = [[-Math.PI / 2, Math.PI / 2], [Math.PI / 2, Math.PI * 1.5]].map(([a0, a1]) => { const cuts = joints.filter((a) => a > a0 && a < a1), ends = [a0, ...cuts, a1]; return ends.slice(1).map((a, i) => { const m = (ends[i] + a) / 2, q = full && m < 0 ? m + TAU : m, stone = q < from || q > to ? -1 : floor((q - from) / (to - from) * n), c = joint(from + (to - from) * (stone + 0.5) / n); return { end: i < cuts.length ? joint(a) : null, stone, out: (p) => { const [x, y] = xy(p); return (x - c.x) * c.dx + (y - c.y) * c.dy - L.longM; } }; }); });
    out.push({ o, f, s, up, halfM, highM, own, sky, rail: up !== flat, full, at, range: [from, to], count: n, fan, turn, side: (p) => xy(p)[0], n: [-f[0], -f[1], 0.25],
      // lo de enfrente, que va despejado: `pad`, cuánto se aparta de la orilla lo que se quiera parar ahí
      front: (p, pad = 0) => { const [x, y] = xy(p), d = p.reduce((t, c, e) => t + (c - o[e]) * f[e], 0); return d > -5.5 && d < 1 && y > 0.3 && hypot(x / (halfM + pad), y / (highM + pad)) < 1; },
      holds: (p) => { const [x, y] = xy(p); return y > 0 && hypot(x / halfM, y / highM) < 0.97 && Math.abs(p.reduce((t, c, e) => t + (c - o[e]) * f[e], 0)) < 3; },
      reaches: (P) => hypot(P[0][0] - o[0], P[0][1] - o[1]) < max(halfM, highM) + L.longM + 9 && P.some((p) => { const [x, y] = xy(p), d = p.reduce((t, x, e) => t + (x - o[e]) * f[e], 0); return d > -7 && d < 4 && hypot(x, y) < max(halfM, highM) + L.longM + 1.5; }) });
  };
  for (const t of G.trails) t.rows.forEach((q, i) => { if (q.kind !== "tunnel") return; for (const d of [-1, 1]) { const n = t.rows[i + d]; if (!n || n.kind === "tunnel" || G.hallAt(n.p[0], n.p[1], n.p[2] + 1)) continue; add([q.p[0], q.p[1], q.p[2] - 0.1], [q.f[0] * -d, q.f[1] * -d, 0], [q.s[0], q.s[1], 0], flat, W.halfM, W.heightM, false, i, t.well || t.look === "hidden"); } });
  G.T.rows.forEach((r, i) => { const a = G.inside[i], b = G.inside[(i + 1) % G.T.rows.length]; if (a === b) return; const lit = G.lit[i], up = lit ? (H.upM - H.lowM) / 2 : 0, d = b ? 1 : -1; add(r.p.map((x, e) => x + r.up[e] * up), r.f.map((x) => x * d), side3(r), r.up, lit ? H.halfM : N.halfM, lit ? (H.upM + H.lowM) / 2 : N.heightM, !!lit, i, lit); });
  // las del teleférico: donde su cable entra o sale de la peña (los dos carriles comparten el tronco: cada boca, una vez)
  const under = (q) => q && q.kind !== "air" && G.height(q.p[0], q.p[1]) > q.p[2] - 1;
  for (const rows of Object.values(G.cable.lanes)) rows.forEach((q, i) => { if (!under(q)) return; for (const d of [-1, 1]) { const n = rows[i + d], o = [q.p[0], q.p[1], q.p[2] - 1]; if (!n || under(n) || out.some((M) => hypot(M.o[0] - o[0], M.o[1] - o[1]) < 2)) continue; add(o, [q.f[0] * -d, q.f[1] * -d, 0], [q.s[0], q.s[1], 0], flat, q.half, q.high + 1, false, i, false, true); } });
  rayMouths.set(V, out); return out;
}
/** ¿Este punto tapa la boca de algún túnel? */
export const blocksMouth = (V, p, pad = 0) => mouths(V).some((M) => M.front(p, pad));
