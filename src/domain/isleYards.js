// LAS PLANICIES DE LA ISLA y sus barandas (`feriaAssets.json → iriria.view3d.isle.walk.yards`), sin navegador.
//
// Un campo GRANDE y plano junto a un sendero se camina entero: de ese lado el sendero no lleva baranda y uno se sale a andar. Donde se acaba
// —una ladera, la orilla, el río, un nudo de pilotes— corre UNA baranda, que remata en la del sendero. Lo chiquito no se abre: ahí la baranda
// va pegada al sendero. Todo sale del terreno que se pinta: si un cerro se mueve, su baranda también. `field`: ¿es campo?; `inYard`: ¿es campo,
// o el sendero que lo cruza?
import { pondOut } from "./islePond.js";

const { floor, round, hypot, min, max, abs } = Math;

/** `G`: la isla (`isle.js → isleOf`); `posts`: los pies de los pilotes; `track(u, v, d)`, la vía a menos de `d`. */
export function yardsOf(V, G, posts) {
  const I = V.isle, S = I.walk.fence, Y = I.walk.yards, side = I.walk.halfM + I.walk.fence.outM, [u0, v0] = G.box.map((x) => floor(x) - 2), w = round(G.box[2]) + 3 - u0, h = round(G.box[3]) + 3 - v0, N = w * h;
  const z = new Float32Array(N), at = (i, j) => j * w + i;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) z[at(i, j)] = G.height(u0 + i, v0 + j);
  const z0 = (i, j) => z[at(max(0, min(w - 1, i)), max(0, min(h - 1, j)))];
  // LO PLANO: seco, de poca cuesta, sin un nudo de pilotes, ni la vía ni las góndolas a la altura de la cabeza
  const crowd = new Uint8Array(N), stamp = (m, u, v, r, f) => { for (let j = max(0, floor(v - r) - v0); j <= min(h - 1, v + r - v0 + 1); j++) for (let i = max(0, floor(u - r) - u0); i <= min(w - 1, u + r - u0 + 1); i++) if (hypot(u0 + i - u, v0 + j - v) <= r) f(at(i, j), m); };
  for (const [u, v] of posts) stamp(crowd, u, v, Y.crowdM, (k, m) => { m[k]++; });
  let flat = new Uint8Array(N); const rail = new Uint8Array(N);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = at(i, j), q = z[k], u = u0 + i, v = v0 + j; if (q < Y.dryM || G.isletOut(u, v) < 6 || crowd[k] >= Y.posts) continue;
    if (hypot(z0(i + 1, j) - z0(i - 1, j), z0(i, j + 1) - z0(i, j - 1)) / 2 > Y.slopeK) continue;
    if (G.near(u, v, 2.4).some((n) => n.z - q < 3.4 && n.z - q > -1.5) || G.flume.near(u, v, 2.8).some((n) => n.z - q < 3.4)) { rail[k] = 1; continue; }
    const O = G.cableNear(u, v, 3.4); if (O && O.q.kind === "air" && abs(O.q.p[2] - q) < 3) continue;
    flat[k] = 1;
  }
  const disc = (r) => { const out = []; for (let a = -r | 0; a <= r; a++) for (let b = -r | 0; b <= r; b++) if (hypot(a, b) <= r) out.push(a + b * w); return out; };
  const grow = (m, r, to) => { const D = disc(r), out = Uint8Array.from(m); for (let j = 4; j < h - 4; j++) for (let i = 4; i < w - 4; i++) { const k = at(i, j); if (m[k] === to) for (const d of D) out[k + d] = to; } return out; };
  const parts = (m, to, keep) => { const seen = new Uint8Array(N); for (let s = 0; s < N; s++) if (m[s] === to && !seen[s]) { const list = [s]; seen[s] = 1; for (let q = 0; q < list.length; q++) { const k = list[q], i = k % w; for (const [d, ok] of [[1, i < w - 1], [-1, i > 0], [w, k < N - w], [-w, k >= w]]) if (ok && m[k + d] === to && !seen[k + d]) { seen[k + d] = 1; list.push(k + d); } } if (!keep(list)) for (const k of list) m[k] = 1 - to; } };
  // LA FRANJA de los senderos: `band`, la de los que van por el suelo; `wall`, también la de los puentes bajitos, que encierran igual
  const band = new Uint8Array(N), wall = new Uint8Array(N); for (const t of G.trails) for (const q of t.rows) if (q.kind === "ground" || q.kind === "bridge") stamp(wall, q.p[0], q.p[1], q.w + S.outM + 0.3, (k, m) => { const d = abs(q.p[2] - z[k]); if (d < 3.6) m[k] = 1; if (q.kind === "ground" && d < 0.9) band[k] = 1; });
  const near = (m, k, r) => { for (const d of disc(r)) if (m[k + d]) return true; return false; };
  // CADA LADO de un sendero se decide aparte: se abre donde hay campo de verdad —ni angosto (`openM`) ni chiquito (`leastM2`)—, y en lo
  // demás la baranda va pegada al sendero
  parts(flat, 0, (l) => l.length > Y.speckM2); const level = Uint8Array.from(flat);
  let field = flat.map((x, k) => (x && !wall[k] ? 1 : 0)); field = grow(grow(field, Y.openM, 0), Y.openM, 1).map((x, k) => (wall[k] ? 0 : x));
  parts(field, 1, (l) => l.length > Y.leastM2 && l.some((k) => near(band, k, 1.5)));
  // LAS ESQUINAS: lo que queda encerrado entre senderos y campo se le suma entero, para que adentro no sobre ninguna baranda (lo muy parado
  // ya frena solo); donde pasa el tren, sólo hasta donde llega lo plano
  const shut = wall.map((x, k) => (x || field[k] ? 1 : 0)); parts(shut, 0, (l) => {
    if (l.length > Y.cornerM2 || !l.some((k) => near(field, k, 1))) return true; if (!l.some((k) => rail[k] || z[k] < Y.dryM)) { for (const k of l) field[k] = 1; return true; }
    let more = true; while (more) { more = false; for (const k of l) if (level[k] && !field[k] && [1, -1, w, -w].some((d) => field[k + d] && abs(z[k + d] - z[k]) < 0.6)) { field[k] = 1; more = true; } } return true;
  });
  // La orilla seca que baja de la fogata es angosta y más inclinada que una planicie.
  // Se abre sólo por el lado de la casa, lejos del borde de la cascada y hasta la arena.
  const P = I.spring;
  stamp(field, ...P.at, P.flatM + 8, (k) => {
    const u = u0 + k % w, v = v0 + floor(k / w);
    if (v < P.at[1] || wall[k] || rail[k] || z[k] < P.zM || hypot(...G.slope(u, v)) > I.climbK) return;
    const d = pondOut(P, u, v);
    if (d >= P.bankM / 2 && d <= P.flatM + 1) field[k] = 1;
  });
  // En la cumbre se puede rodear la tapa y salir al sendero.
  stamp(field, ...I.passage.at, I.passage.rM + 2.4, (k) => { field[k] = 1; });
  // el sendero que cruza un campo es parte de él
  const own = Uint8Array.from(field); for (let k = 0; k < N; k++) if (field[k]) for (const d of disc(2 * side + 1)) if (band[k + d]) own[k + d] = 1; flat = own;
  // de máscara a campo suave, y del campo su línea de 0.5
  const soft = (m) => { let a = Float32Array.from(m); for (let n = 0; n < 2; n++) { const b = new Float32Array(N); for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const k = at(i, j); b[k] = (a[k] * 4 + (a[k - 1] + a[k + 1] + a[k - w] + a[k + w]) * 2 + a[k - w - 1] + a[k - w + 1] + a[k + w - 1] + a[k + w + 1]) / 16; } a = b; } return a; };
  const F = soft(flat), C = soft(field), read = (f, u, v) => { const x = u - u0, y = v - v0, i = floor(x), j = floor(y); if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return 0; const a = x - i, b = y - j, k = at(i, j); return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + w] * (1 - a) + f[k + w + 1] * a) * b; };
  const contour = (f) => {
    const next = new Map(), pt = new Map(), cut = (k, d) => { const id = d === 1 ? k * 2 : k * 2 + 1, t = (0.5 - f[k]) / (f[k + d] - f[k]); pt.set(id, [u0 + k % w + (d === 1 ? t : 0), v0 + floor(k / w) + (d === 1 ? 0 : t)]); return id; };
    for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
      const k = at(i, j), c = [k, k + 1, k + w + 1, k + w].map((q) => f[q] > 0.5), n = c[0] + c[1] * 2 + c[2] * 4 + c[3] * 8; if (!n || n === 15) continue;
      const E = [() => cut(k, 1), () => cut(k + 1, w), () => cut(k + w, 1), () => cut(k, w)], add = (a, b) => next.set(E[a](), E[b]());
      const T = { 1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 0], [1, 2]], 6: [[0, 2]], 7: [[3, 2]], 8: [[2, 3]], 9: [[2, 0]], 10: [[0, 1], [2, 3]], 11: [[2, 1]], 12: [[1, 3]], 13: [[1, 0]], 14: [[0, 3]] }[n]; for (const [a, b] of T) add(a, b);
    }
    const loops = []; for (const s of [...next.keys()]) { if (!next.has(s)) continue; const l = []; let k = s; while (next.has(k)) { const q = next.get(k); l.push(pt.get(k)); next.delete(k); k = q; } if (l.length > 8) loops.push(l); } return loops;
  };
  // POSTES parejos sobre cada línea; se corta donde pasa un sendero y donde cruza la vía o una góndola. Donde se corta remata justo contra lo que la corta, sin dejar un portillo
  const runs = [], posted = (l, off) => {
    const len = l.reduce((n, p, i) => n + hypot(p[0] - l[(i + 1) % l.length][0], p[1] - l[(i + 1) % l.length][1]), 0), n = max(4, round(len / S.everyM)), step = len / n, pts = []; let left = 0;
    for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length], d = hypot(b[0] - a[0], b[1] - a[1]); while (left < d && pts.length < n) { pts.push([a[0] + (b[0] - a[0]) * left / d, a[1] + (b[1] - a[1]) * left / d]); left += step; } left -= d; }
    const P = pts.map(([u, v]) => [u, v, G.height(u, v)]), to = (p, q, k) => { const u = p[0] + (q[0] - p[0]) * k, v = p[1] + (q[1] - p[1]) * k; return [u, v, G.height(u, v)]; };
    // hasta dónde llega el paño que sale de `p` hacia `q`: 1 si llega entero
    const free = (p, q) => { for (let k = 0; k <= 1.001; k += 0.05) if (off(...to(p, q, min(1, k)))) return k - 0.05; return 1; };
    const reach = P.map((p, i) => free(p, P[(i + 1) % n])), s = reach.findIndex((k, i) => k === 1 && reach[(i + n - 1) % n] < 1);
    if (s < 0) { if (reach[0] === 1) runs.push([...P, P[0]]); return; }
    let run = null; for (let c = 0; c < n; c++) {
      const i = (s + c) % n, p = P[i], q = P[(i + 1) % n], w = P[(i + n - 1) % n];
      if (!run) { if (off(...p)) continue; run = [p]; const k = free(p, w); if (k > 0.1 && k < 1) run.unshift(to(p, w, k)); runs.push(run); }
      if (reach[i] === 1) run.push(q); else { if (reach[i] > 0.1) run.push(to(p, q, reach[i])); run = null; }
    }
  };
  const crossed = (u, v, q) => G.onTrail(u, v, S.outM + 0.75).some((n) => n.q.kind !== "tunnel" && n.q.kind !== "ledge" && n.z - q < 2.4 && n.z - q > -1.2) || G.near(u, v, 1.7).some((n) => !G.inside[n.i] && n.z - q < 2.2 && n.z - q > -1.2) || G.flume.near(u, v, 1.9).some((n) => n.z - q < 2.2);
  for (const l of contour(F)) posted(l, crossed);
  let grid = new Map(); const key = (a, b) => a * 1000 + b, put = (run) => { for (let i = 1; i < run.length; i++) { const e = [run[i - 1], run[i]]; for (let a = floor((min(e[0][0], e[1][0]) - 1) / 4); a <= floor((max(e[0][0], e[1][0]) + 1) / 4); a++) for (let b = floor((min(e[0][1], e[1][1]) - 1) / 4); b <= floor((max(e[0][1], e[1][1]) + 1) / 4); b++) (grid.get(key(a, b)) || grid.set(key(a, b), []).get(key(a, b))).push(e); } };
  /** ¿Hay una de estas barandas a menos de `d`? */
  const fenced = (u, v, d) => (grid.get(key(floor(u / 4), floor(v / 4))) || []).some(([a, b]) => { const x = b[0] - a[0], y = b[1] - a[1], k = max(0, min(1, ((u - a[0]) * x + (v - a[1]) * y) / (x * x + y * y || 1))); return hypot(a[0] + x * k - u, a[1] + y * k - v) < d; });
  const kept = runs.filter((r) => r.length > 1);
  return { runs: kept, fenced, index: () => { grid = new Map(); kept.forEach(put); }, inYard: (u, v) => read(F, u, v) > 0.5, field: (u, v) => read(C, u, v) > 0.5 };
}
