// LAS PLANICIES DE LA ISLA y sus barandas (`feriaAssets.json → iriria.view3d.isle.walk.yards`), sin navegador.
//
// Lo plano que un sendero toca se camina entero: ahí el sendero no lleva baranda y uno se sale a andar. Donde se acaba —una ladera, la
// orilla, el río, un nudo de pilotes— corre UNA baranda, la misma para toda la isla. Sale del terreno que se pinta: si un cerro se mueve,
// su baranda también. La costa que queda por fuera de los senderos no lleva: ahí nadie llega.
const { floor, round, hypot, min, max, abs } = Math;

/** `G`: la isla (`isle.js → isleOf`); `posts`: los pies de los pilotes; `track(u, v, d)`, la vía a menos de `d`. */
export function yardsOf(V, G, posts) {
  const I = V.isle, Y = I.walk.yards, side = I.walk.halfM + I.walk.fence.outM, [u0, v0] = G.box.map((x) => floor(x) - 2), w = round(G.box[2]) + 3 - u0, h = round(G.box[3]) + 3 - v0, N = w * h;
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
  // el sendero que va por el suelo es parte de su planicie
  for (const t of G.trails) for (const q of t.rows) if (q.kind === "ground") stamp(flat, q.p[0], q.p[1], q.w + I.walk.fence.outM, (k, m) => { if (abs(z[k] - q.p[2]) < 0.9) m[k] = 1; });
  const disc = (r) => { const out = []; for (let a = -r | 0; a <= r; a++) for (let b = -r | 0; b <= r; b++) if (hypot(a, b) <= r) out.push(a + b * w); return out; };
  const grow = (m, r, to) => { const D = disc(r), out = Uint8Array.from(m); for (let j = 4; j < h - 4; j++) for (let i = 4; i < w - 4; i++) { const k = at(i, j); if (m[k] === to) for (const d of D) out[k + d] = to; } return out; };
  const parts = (m, to, keep) => { const seen = new Uint8Array(N); for (let s = 0; s < N; s++) if (m[s] === to && !seen[s]) { const list = [s]; seen[s] = 1; for (let q = 0; q < list.length; q++) { const k = list[q], i = k % w; for (const [d, ok] of [[1, i < w - 1], [-1, i > 0], [w, k < N - w], [-w, k >= w]]) if (ok && m[k + d] === to && !seen[k + d]) { seen[k + d] = 1; list.push(k + d); } } if (!keep(list)) for (const k of list) m[k] = 1 - to; } };
  const level = Uint8Array.from(flat);
  parts(flat, 0, (l) => l.length > Y.speckM2);                       // un bulto suelto no lleva corral
  flat = grow(grow(flat, Y.openM, 0), Y.openM, 1);                    // ninguna planicie más angosta que esto
  parts(flat, 0, (l) => l.length > Y.speckM2);
  // LOS CORRALITOS: entre senderos y planicie queda a veces una esquina o un montículo encerrado. Se le suma entero a la planicie, para
  // que adentro no sobre ninguna baranda (lo muy parado ya frena solo); donde pasa el tren, sólo hasta donde llega lo plano
  const path = Uint8Array.from(flat); for (const t of G.trails) for (const q of t.rows) if (q.kind === "ground" || q.kind === "bridge") stamp(path, q.p[0], q.p[1], q.w + I.walk.fence.outM, (k, m) => { if (abs(q.p[2] - z[k]) < 3.6) m[k] = 1; });
  const shut = Uint8Array.from(path); parts(path, 0, (l) => { if (l.length > Y.cornerM2) return true; if (!l.some((k) => rail[k] || z[k] < Y.dryM)) return false; let more = true; while (more) { more = false; for (const k of l) if (level[k] && !flat[k] && [1, -1, w, -w].some((d) => flat[k + d] && abs(z[k + d] - z[k]) < 0.6)) { flat[k] = 1; more = true; } } return true; });
  const got = [], strip = new Uint8Array(N); for (let k = 0; k < N; k++) if (path[k] && !shut[k]) { flat[k] = 1; got.push(k); }
  // el sendero que quedaba entre los dos se abre también: era un corredor con baranda a cada lado
  for (const t of G.trails) for (const q of t.rows) if (q.kind === "ground") stamp(strip, q.p[0], q.p[1], q.w + I.walk.fence.outM, (k, m) => { if (abs(z[k] - q.p[2]) < 0.9) m[k] = 1; });
  for (const c of got) stamp(flat, u0 + c % w, v0 + floor(c / w), 2 * side + 0.6, (k, m) => { if (strip[k]) m[k] = 1; });
  const trod = new Uint8Array(N); for (const t of G.trails) for (const q of t.rows) if (q.kind === "ground" || q.kind === "bridge") { const k = at(round(q.p[0]) - u0, round(q.p[1]) - v0); if (abs(z[k] - q.p[2]) < 0.9) trod[k] = 1; }
  parts(flat, 1, (l) => l.length > Y.leastM2 && l.some((k) => trod[k]));
  // de máscara a campo suave, y del campo su línea de 0.5
  const soft = (m) => { let a = Float32Array.from(m); for (let n = 0; n < 2; n++) { const b = new Float32Array(N); for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const k = at(i, j); b[k] = (a[k] * 4 + (a[k - 1] + a[k + 1] + a[k - w] + a[k + w]) * 2 + a[k - w - 1] + a[k - w + 1] + a[k + w - 1] + a[k + w + 1]) / 16; } a = b; } return a; };
  const F = soft(flat), read = (f, u, v) => { const x = u - u0, y = v - v0, i = floor(x), j = floor(y); if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return 0; const a = x - i, b = y - j, k = at(i, j); return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + w] * (1 - a) + f[k + w + 1] * a) * b; };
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
  const S = I.walk.fence, runs = [], posted = (l, off) => {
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
  const crossed = (u, v, q) => G.onTrail(u, v, I.walk.fence.outM - 0.1).some((n) => n.q.kind !== "tunnel" && n.q.kind !== "ledge" && n.z - q < 2.4 && n.z - q > -1.2) || G.near(u, v, 1.7).some((n) => !G.inside[n.i] && n.z - q < 2.2 && n.z - q > -1.2) || G.flume.near(u, v, 1.9).some((n) => n.z - q < 2.2);
  for (const l of contour(F)) posted(l, crossed);
  const grid = new Map(), key = (a, b) => a * 1000 + b, put = (run) => { for (let i = 1; i < run.length; i++) { const e = [run[i - 1], run[i]]; for (let a = floor((min(e[0][0], e[1][0]) - 1) / 4); a <= floor((max(e[0][0], e[1][0]) + 1) / 4); a++) for (let b = floor((min(e[0][1], e[1][1]) - 1) / 4); b <= floor((max(e[0][1], e[1][1]) + 1) / 4); b++) (grid.get(key(a, b)) || grid.set(key(a, b), []).get(key(a, b))).push(e); } };
  // La que corre pegada a un puente bajito sobra: ahí ya está la del puente, que por debajo no deja pasar. Se quita ese tramo y lo que
  // sigue nace en la orilla del puente
  const deck = (u, v, z) => { let best = null; for (const { q } of G.along(u, v, side + 1)) if (q.kind === "bridge" && abs(q.p[2] - z) < 1.8) for (const e of [-1, 1]) { const p = [q.p[0] + q.s[0] * e * (q.w + S.outM), q.p[1] + q.s[1] * e * (q.w + S.outM), z], d = hypot(p[0] - u, p[1] - v); if (d < S.joinM * 1.2 && !(best?.d <= d)) best = { p, d }; } return best?.p; };
  for (const run of runs.splice(0)) {
    const round = run[0] === run.at(-1), on = run.map((p) => deck(...p)); if (round) { runs.push(run); continue; }
    let cur = [on[0] || run[0]]; for (let i = 1; i < run.length; i++) { const m = [0, 1, 2].map((k) => (run[i - 1][k] + run[i][k]) / 2); if (on[i - 1] && on[i] && deck(...m)) { if (cur.length > 1) runs.push(cur); cur = [on[i]]; } else cur.push(on[i] || run[i]); }
    if (cur.length > 1) runs.push(cur);
  }
  runs.forEach(put);
  /** ¿Hay una de estas barandas a menos de `d`? */
  const fenced = (u, v, d) => (grid.get(key(floor(u / 4), floor(v / 4))) || []).some(([a, b]) => { const x = b[0] - a[0], y = b[1] - a[1], k = max(0, min(1, ((u - a[0]) * x + (v - a[1]) * y) / (x * x + y * y || 1))); return hypot(a[0] + x * k - u, a[1] + y * k - v) < d; });
  return { runs: runs.filter((r) => r.length > 1), fenced, inYard: (u, v) => read(F, u, v) > 0.5 };
}
