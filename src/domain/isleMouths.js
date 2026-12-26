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
  const add = (o, f, s, up, halfM, highM, full, seed, own, sky, rows, start, go) => {
    // un punto del marco: a `k` metros de la boca y `d` hacia adentro. Por los costados baja a plomo; el del túnel de luz da la vuelta entera
    const at = (a, k, d = 0) => { const low = !full && (a < 0 || a > Math.PI), x = (low ? (a < 0 ? 1 : -1) : cos(a)) * (halfM + k), y = (low ? (a < 0 ? a : Math.PI - a) : sin(a)) * (highM + k); return o.map((c, e) => c + s[e] * x + up[e] * y + f[e] * d); };
    const xy = (p) => { const d = p.map((x, e) => x - o[e]), on = (q) => d[0] * q[0] + d[1] * q[1] + d[2] * q[2]; return [on(s), on(up)]; };
    const [from, to, n] = full ? [0, TAU, 14] : own ? [-0.28, Math.PI + 0.28, 11] : sky ? [0, Math.PI, 13] : [-0.24, Math.PI + 0.24, 10];
    // cada raya es una piedra del marco que sigue: sus dos orillas son las mismas juntas, y su tono, el mismo
    const joint = (a) => { const [x, y] = xy(at(a, 0)), [x1, y1] = xy(at(a, 1)), l = hypot(x1 - x, y1 - y); return { a, x, y, dx: (x1 - x) / l, dy: (y1 - y) / l }; }, turn = (p, l) => { const [x, y] = xy(p); return l.dx * (y - l.y) - l.dy * (x - l.x); };
    const joints = Array.from({ length: n + 1 }, (_, i) => from + (to - from) * i / n).map((a) => (a >= 1.5 * Math.PI ? a - TAU : a)).filter((a, i) => !full || i < n).sort((a, b) => a - b);
    const fan = [[-Math.PI / 2, Math.PI / 2], [Math.PI / 2, Math.PI * 1.5]].map(([a0, a1]) => { const cuts = joints.filter((a) => a > a0 && a < a1), ends = [a0, ...cuts, a1]; return ends.slice(1).map((a, i) => { const m = (ends[i] + a) / 2, q = full && m < 0 ? m + TAU : m, stone = q < from || q > to ? -1 : floor((q - from) / (to - from) * n), c = joint(from + (to - from) * (stone + 0.5) / n); return { end: i < cuts.length ? joint(a) : null, stone, out: (p) => { const [x, y] = xy(p); return (x - c.x) * c.dx + (y - c.y) * c.dy - L.longM; } }; }); });
    // por dónde pasa alguien —un sendero, la vía, la góndola—: ahí no va ninguna piedra del portal
    const busy = (p) => G.along(p[0], p[1], V.isle.walk.halfM + 0.45).some((q) => p[2] > q.z - 0.15 && p[2] < q.z + 3) || G.near(p[0], p[1], 2.1).some((r) => p[2] > r.z - 1 && p[2] < r.z + 3.4 && !(G.inside[r.i] && !(p[2] < r.z + 3))) || ((O) => !!O && p[2] > O.q.p[2] - 1.35 && hypot(O.d / O.q.half, max(0, p[2] - O.q.p[2] + 1) / (O.q.high + 1)) < 0.99)(G.cableNear(p[0], p[1], 5));
    // EL PORTAL (todas menos la gruta y el túnel de luz): su frente es un plano, `face`, a lo más salido del cerro alrededor del arco; `floor`, el
    // alto de su piso. `slope`, hasta dónde se hunde el cerro a los lados, que el portal tapa por detrás
    const built = !own && !full, low = sky ? -0.42 : up === flat ? 0 : -1.2, seen = []; let front = 0, back = 0;
    if (built) { for (let q = 1; q < 12; q++) for (const k of [0, 0.6, 1.2]) { const d = G.faceAt(at(Math.PI * q / 12, k), f); if (d !== null) seen.push(d); } front = max(-2.4, Math.min(0.6, ...seen)) - 0.15;
      // si por ahí pasa la vía o dobla un sendero, el portal se queda más adentro
      const hit = (d) => [0, 1, 2, 3, 4, 5, 6, 7, 8].some((q) => [0, 0.5, 1].some((k) => busy(at(Math.PI * q / 8, k, d))));
      if (up === flat && !sky) while (front < 0.4 && hit(front)) front += 0.2;
      back = Math.min(front + 7, max(front + 0.6, ...seen.map((d) => d + 0.5))); }
    // NINGUNA LLEVA BORDE: la boca es el corte mismo del cerro, con sus cuadros hasta la orilla. `front`, donde empieza el piso: lo más salido de la
    // ladera a ras de suelo; `back`, donde el cerro ya la tapa entera: de ahí para adentro es túnel, y hasta ahí llega el grueso del corte
    if (built) {
      const skin = (x, y) => G.faceAt(o.map((c, e) => c + s[e] * x * halfM + up[e] * y), f), foot = [-0.9, -0.45, 0, 0.45, 0.9].map((x) => skin(x, 0.15)).filter((d) => d !== null).sort((a, b) => a - b);
      front = max(-1, Math.min(0.5, foot[1] ?? 0)); back = Math.min(5.2, max(front + 0.4, ...Array.from({ length: 25 }, (_, q) => skin(cos(Math.PI * q / 24), sin(Math.PI * q / 24) * highM)).slice(2, 23).filter((d) => d !== null)) + 0.15);
    }
    // `rise`: a qué alto va su sendero en la cara del portal (si ya viene subiendo o bajando, el piso lo sigue); `dig`, hasta dónde se le abre el cerro
    const mid0 = at(0, -halfM, front), step = built && up === flat && !sky ? G.along(mid0[0], mid0[1], 1.2).filter(({ q }) => Math.abs(q.p[2] - o[2]) < 2.5).sort((a, b) => a.d - b.d)[0] : null, rise = step ? step.z - o[2] : low, dig = Math.min(low, rise - 0.12);
    const porch = built && up === flat && !sky && Math.abs(rise - 0.1) < 0.2 && Math.abs(G.height(...o.map((c, e) => c + f[e] * (front - 0.8)).slice(0, 2)) - o[2] - low) < 0.6 ? 1.2 : 0;
    const local = (p) => { const [x, y] = xy(p); return [x, y, p.reduce((t, c, e) => t + (c - o[e]) * f[e], 0)]; }, spot = (x, y, d) => o.map((c, e) => c + s[e] * x + up[e] * y + f[e] * d);
    // el contorno del hueco, en puntos: con él se corta el cerro y se arma el grueso, así que calzan sin rendija
    const sill = built ? Math.min(low, dig) - 0.02 : low, arch = (i) => (i < 0 ? [halfM, sill] : i > 24 ? [-halfM, sill] : [cos(Math.PI * i / 24) * halfM, sin(Math.PI * i / 24) * highM]), ring = Array.from({ length: 27 }, (_, i) => arch(i - 1));
    // lo que queda de un pedazo de terreno al quitarle el hueco: por cada lado del arco, lo que cae afuera
    const carve = (P) => { const out = []; let left = P; for (let i = 0; i < 27 && left.length > 2; i++) { const [a, b] = [ring[i], ring[(i + 1) % 27]], off = left.map((p) => { const [x, y] = xy(p); return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]); }), side = (e) => { const Q = []; left.forEach((p, k) => { const n = (k + 1) % left.length, u = off[k] * e, v = off[n] * e; if (u >= 0) Q.push(p); if (u * v < 0) Q.push(p.map((c, q) => c + (left[n][q] - c) * u / (u - v))); }); return Q; }, gone = side(-1); if (off.some((x) => x < -1e-9) && gone.length > 2) out.push(gone); left = side(1); }
      // la orilla del corte, de donde arranca el grueso: [punto, punto, lado del arco]
      const lips = []; if (left.length > 2) for (let k = 0; k < left.length; k++) { const p = left[k], n = left[(k + 1) % left.length], [x, y] = xy(p), [x1, y1] = xy(n); for (let i = 0; i < 27; i++) { const [a, b] = [ring[i], ring[(i + 1) % 27]], w = (x, y) => Math.abs((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) < 1e-6; if (w(x, y) && w(x1, y1) && hypot(x1 - x, y1 - y) > 1e-6) { lips.push([p, n, i]); break; } } }
      return { out, lips, left }; };
    // el punto [x, y] del arco en el fondo del corte, según va el túnel ahí: ahí monta el grueso, sin rendija aunque el túnel doble
    let deep = null; if (built) { const n = rows.length, N0 = (i) => (up === flat ? rows[i] : rows[(i + n) % n]); let i = start; while (N0(i + go) && local(N0(i).p)[2] < back) i += go; const q = N0(i), S3 = q.s || side3(q), e = S3[0] * s[0] + S3[1] * s[1] + S3[2] * s[2] < 0 ? -1 : 1, drop = up === flat ? (sky ? -1 : -0.1) : 0; deep = { p: [q.p[0], q.p[1], q.p[2] + drop], s: [S3[0] * e, S3[1] * e, (S3[2] || 0) * e], up: up === flat ? flat : q.up, i }; }
    const tube = (x, y) => deep.p.map((c, e) => c + deep.s[e] * x + deep.up[e] * (y < 0 ? max(low, y) : y));
    // parte un pedazo por la profundidad: [lo de adelante de `a`, lo de adentro]
    const parted = (P, a) => [-1, 1].map((e) => { const L = P.map((p) => (local(p)[2] - a) * e), Q = []; P.forEach((p, k) => { const n = (k + 1) % P.length, u = L[k], v = L[n]; if (u >= 0) Q.push(p); if (u * v < 0) Q.push(p.map((c, x) => c + (P[n][x] - c) * u / (u - v))); }); return Q; });
    out.push({ seed, rise, dig, tube, ring, carve, parted, sill, inside: (p) => { const [x, y] = xy(p); return y > sill && hypot(x / halfM, max(0, y) / highM) < 1; }, holds3: (P) => { if (!built) return false; const L = P.map(local), lo = (e) => Math.min(...L.map((q) => q[e])), hi = (e) => Math.max(...L.map((q) => q[e])); return lo(0) < halfM && hi(0) > -halfM && lo(1) < highM && hi(1) > sill && hi(2) > front - 2.6 && lo(2) < back; }, built, busy, porch, face: front, back, floor: low, local, spot,
      o, f, s, up, halfM, highM, own, sky, rail: up !== flat, full, at, range: [from, to], count: n, fan, turn, side: (p) => xy(p)[0], n: [-f[0], -f[1], 0.25],
      // lo de enfrente, que va despejado: `pad`, cuánto se aparta de la orilla lo que se quiera parar ahí
      front: (p, pad = 0) => { const [x, y] = xy(p), d = p.reduce((t, c, e) => t + (c - o[e]) * f[e], 0); return d > -5.5 && d < 1 && y > 0.3 && hypot(x / (halfM + pad), y / (highM + pad)) < 1; },
      holds: (p) => { const [x, y] = xy(p); return y > 0 && hypot(x / halfM, y / highM) < 0.97 && Math.abs(p.reduce((t, c, e) => t + (c - o[e]) * f[e], 0)) < 3; },
      reaches: (P) => hypot(P[0][0] - o[0], P[0][1] - o[1]) < max(halfM, highM) + L.longM + 9 && P.some((p) => { const [x, y] = xy(p), d = p.reduce((t, x, e) => t + (x - o[e]) * f[e], 0); return d > -7 && d < 4 && hypot(x, y) < max(halfM, highM) + L.longM + 1.5; }) });
  };
  for (const t of G.trails) t.rows.forEach((q, i) => { if (q.kind !== "tunnel") return; for (const d of [-1, 1]) { const n = t.rows[i + d]; if (!n || n.kind === "tunnel" || G.hallAt(n.p[0], n.p[1], n.p[2] + 1)) continue; add([q.p[0], q.p[1], q.p[2] - 0.1], [q.f[0] * -d, q.f[1] * -d, 0], [q.s[0], q.s[1], 0], flat, W.halfM, W.heightM, false, i, t.well, false, t.rows, i, -d); } });
  G.T.rows.forEach((r, i) => { const a = G.inside[i], b = G.inside[(i + 1) % G.T.rows.length]; if (a === b) return; const lit = G.lit[i], up = lit ? (H.upM - H.lowM) / 2 : 0, d = b ? 1 : -1; add(r.p.map((x, e) => x + r.up[e] * up), r.f.map((x) => x * d), side3(r), r.up, lit ? H.halfM : N.halfM, lit ? (H.upM + H.lowM) / 2 : N.heightM, !!lit, i, lit, false, G.T.rows, i, d); });
  // las del teleférico: donde su cable entra o sale de la peña (los dos carriles comparten el tronco: cada boca, una vez)
  const under = (q) => q && q.kind !== "air" && G.height(q.p[0], q.p[1]) > q.p[2] - 1;
  for (const rows of Object.values(G.cable.lanes)) rows.forEach((q, i) => { if (!under(q)) return; for (const d of [-1, 1]) { const n = rows[i + d], o = [q.p[0], q.p[1], q.p[2] - 1]; if (!n || under(n) || out.some((M) => hypot(M.o[0] - o[0], M.o[1] - o[1]) < 2)) continue; add(o, [q.f[0] * -d, q.f[1] * -d, 0], [q.s[0], q.s[1], 0], flat, q.half, q.high + 1, false, i, false, true, rows, i, -d); } });
  rayMouths.set(V, out); return out;
}
/** El portal donde ya va metida esta fila de un sendero, si la hay: ahí no van tablas, ni baranda, ni rótulo. */
export const pocketOf = (V, p) => mouths(V).find((M) => { if (!M.built || M.sky || M.rail) return false; const [x, y, d] = M.local(p); return d > M.face - 0.05 && d < 3 && Math.abs(x) < M.halfM && y > M.dig - 0.6 && y < 1.1; });
/** ¿Topa con las piedras de un portal un cuerpo de `body` metros en (u, v), con los pies a `z`? */
export const inPortal = (V, u, v, z, body) => mouths(V).some((M) => { if (!M.built || M.sky || M.rail || Math.abs(z - M.o[2]) > 1.3) return false; const [x, , d] = M.local([u, v, z]); return Math.abs(x) > M.halfM - body && Math.abs(x) < M.halfM + 0.8 && d > M.face - 0.2 && d < M.back; });
/** ¿Va este punto en el pedacito de túnel que se arma entre la cara del portal y el cerro? */
export const inPorch = (V, m) => mouths(V).some((M) => { if (!M.built) return false; const [x, y, d] = M.local(m); return d > M.face - 1 && d < M.back + 1.5 && Math.abs(x) < M.halfM + 1.5 && y > -2 && y < M.highM + 1; });
/** El pedazo de un polígono del forro que queda detrás de la cara de su portal: nada del túnel sale del cerro. */
export function behindMouths(V, P) {
  for (const M of mouths(V)) {
    if (!M.built || hypot(P[0][0] - M.o[0], P[0][1] - M.o[1]) > 14) continue; const L = P.map(M.local);
    // (sólo lo de su propio túnel: a otro que pasa por debajo no se le corta nada)
    if (!L.some(([x, y, d]) => Math.abs(x) < M.halfM + 1.5 && y > (M.rail ? -3.8 : M.sky ? -1.6 : -1) && y < M.highM + 1.5 && d < M.face && d > -9)) continue;
    const out = []; P.forEach((a, i) => { const j = (i + 1) % P.length, x = L[i][2] - M.face, y = L[j][2] - M.face; if (x >= 0) out.push(a); if (x * y < 0) out.push(a.map((c, e) => c + (P[j][e] - c) * x / (x - y))); }); P = out; if (P.length < 3) return [];
  }
  return P;
}
/** Lo contrario, para lo que llega de afuera —las tablas de un sendero—: el pedazo que queda delante de la cara, cortado derecho con ella.
 *  `into`: cuánto entra; ahí va un pelito por encima del piso del túnel. */
export function beforeMouths(V, P, into = 0) {
  for (const M of mouths(V)) {
    if (!M.built || M.sky || M.rail || hypot(P[0][0] - M.o[0], P[0][1] - M.o[1]) > 7) continue; const L = P.map(M.local);
    if (!L.every(([x, y, d]) => Math.abs(x) < M.halfM + 1 && y > M.dig - 1.6 && y < 1.6 && d < 5) || !L.some((q) => q[2] > M.face)) continue; const end = M.face + into;
    const out = []; P.forEach((a, i) => { const j = (i + 1) % P.length, x = end - L[i][2], y = end - L[j][2]; if (x >= 0) out.push(a); if (x * y < 0) out.push(a.map((c, e) => c + (P[j][e] - c) * x / (x - y))); }); P = into ? out.map((p) => (M.local(p)[2] > M.face ? [p[0], p[1], p[2] + 0.035] : p)) : out; if (P.length < 3) return [];
  }
  return P;
}
/** ¿Este punto tapa la boca de algún túnel? */
export const blocksMouth = (V, p, pad = 0) => mouths(V).some((M) => M.front(p, pad));
