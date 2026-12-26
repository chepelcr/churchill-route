// LA VÍA DE LA MONTAÑA RUSA — una curva cerrada que pasa por los puntos del registro (`feriaAssets.json → iriria.view3d.
// coaster.points`: [u, v, alto] en metros del juego), con su peralte. Puro. Se pregunta en METROS recorridos.
// Con `coaster.water` es un canal de agua: la Tuca Loca (`tuca.view3d`).
// LOS LOOPS (`coaster.loops`) se arman aparte, cada uno entre dos de esos puntos: ahí el riel da la vuelta entera y el tren va de cabeza.
const G = 9.8, STEP = 0.4, { cos, sin, hypot, sqrt, max, min } = Math;
const cache = new WeakMap();
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const l = hypot(...v) || 1; return v.map((n) => n / l); };
const lerp = (a, b, k) => a.map((n, i) => n + (b[i] - n) * k);

/** El lazo: [u, v, alto] desde `a` en el rumbo `dir`, más cerrado arriba (`topM`) que abajo (`lowM`) y corrido `b` a un lado, para
 *  que al salir no se tope con la entrada. Devuelve también a dónde sale. */
function loopOf(a, dir, { topM, lowM, sideM }) {
  const n = 160, out = [], mid = (lowM + topM) / 2, amp = (lowM - topM) / 2, left = [-dir[1], dir[0]]; let x = 0, z = 0;
  for (let i = 0; i <= n; i++) {
    const k = i / n, q = k * Math.PI * 2, y = sideM * (k - sin(q) / (2 * Math.PI));
    out.push([a[0] + dir[0] * x + left[0] * y, a[1] + dir[1] * x + left[1] * y, a[2] + z]);
    const m = (k + 0.5 / n) * Math.PI * 2, r = (mid + amp * cos(m)) * Math.PI * 2 / n; x += cos(m) * r; z += sin(m) * r;
  }
  return out;
}
/** { L, rows, at(s) }: `at` da el marco del riel { p, f, up, s } a `s` metros. */
export function coasterTrack(V) {
  const C = V.coaster;
  if (cache.has(C)) return cache.get(C);
  const P = [...C.points], fine = [], from = new Map(), into = new Map(), marks = [];
  // de atrás para adelante, que cada uno mete su punto de salida y corre los que siguen
  [...(C.loops || [])].sort((a, b) => a.after - b.after).forEach((K, k) => { const i = K.after + k, ring = loopOf(P[i], K.dir, K); P.splice(i + 1, 0, ring.at(-1)); from.set(i, { K, ring }); into.set(i + 1, K); });
  const n = P.length, ahead = (p, K, d) => [p[0] + K.dir[0] * d, p[1] + K.dir[1] * d, p[2]];
  for (let i = 0; i < n; i++) {
    // Catmull-Rom centrípeta: pasa por cada punto sin lazos ni picos donde los puntos quedan juntos
    const here = from.get(i); if (here) { marks.push([fine.length, fine.length + here.ring.length - 2, here.K]); fine.push(...here.ring.slice(0, -1)); continue; }
    const q = [-1, 0, 1, 2].map((d) => P[(i + d + n) % n]), t = [0];
    // al lazo se entra y se sale derecho
    if (from.has(i + 1)) q[3] = ahead(q[2], from.get(i + 1).K, 6); if (into.has(i)) q[0] = ahead(q[1], into.get(i), -6);
    for (let k = 0; k < 3; k++) t.push(t[k] + sqrt(hypot(...q[k + 1].map((x, j) => x - q[k][j]))));
    for (let k = 0; k < 24; k++) {
      const x = t[1] + (t[2] - t[1]) * k / 24, m = (a, b, ta, tb) => lerp(a, b, (x - ta) / (tb - ta));
      const a1 = m(q[0], q[1], t[0], t[1]), a2 = m(q[1], q[2], t[1], t[2]), a3 = m(q[2], q[3], t[2], t[3]);
      fine.push(m(m(a1, a2, t[0], t[2]), m(a2, a3, t[1], t[3]), t[1], t[2]));
    }
  }
  const len = [0]; for (let i = 0; i < fine.length; i++) { const a = fine[i], b = fine[(i + 1) % fine.length]; len.push(len[i] + hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])); }
  const L = len[fine.length], N = Math.round(L / STEP), rows = [];
  for (let i = 0, j = 0; i < N; i++) { const s = i / N * L; while (len[j + 1] < s) j++; rows.push({ loop: marks.find(([a, b]) => j >= a && j <= b)?.[2] || null, p: lerp(fine[j], fine[(j + 1) % fine.length], (s - len[j]) / (len[j + 1] - len[j])) }); }
  const wrap = (i) => rows[((i % N) + N) % N];
  // las cimas y los valles, redondeados en `smoothM` metros a cada lado: en un valle cerrado las cabezas de dos vagones se
  // juntan (`tools/test-feria-motion.mjs`)
  const w = Math.round((C.smoothM || 0) / (L / N));
  for (let pass = 0; w && pass < 2; pass++) {
    const z = rows.map((r) => r.p[2]);
    rows.forEach((r, i) => { if (r.loop) return; let sum = 0; for (let k = -w; k <= w; k++) sum += z[(((i + k) % N) + N) % N]; r.p[2] = sum / (2 * w + 1); });
  }
  rows.forEach((r, i) => { r.f = unit(wrap(i + 1).p.map((x, k) => x - wrap(i - 1).p[k])); });
  const H = max(...rows.map((r) => r.p[2])), peak = rows.findIndex((r) => r.p[2] >= H - 0.01) / N * L;
  rows.forEach((r, i) => {
    const a = wrap(i - 3).f, b = wrap(i + 3).f, turn = Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]) / (6 * L / N);
    // lo que la bajada devuelve, menos lo que el camino se va comiendo (`lossK`: al final de la vuelta, qué parte)
    r.v = sqrt(C.topMS ** 2 + 2 * G * C.fallK * max(0, H - r.p[2]) * (1 - (C.lossK || 0) * max(0, i / N * L - peak) / L));
    // el tramo despacio (`calm`): frena llegando y vuelve a agarrar vuelo al salir
    if (C.calm) { const K = C.calm, m = i / N * L; r.v = min(r.v, sqrt(K.ms ** 2 + 2 * K.easeMS2 * max(0, K.fromM - m, m - K.toM))); }
    r.lean = r.loop ? 0 : max(-C.maxBank, min(C.maxBank, turn * r.v * r.v / G));
  });
  // EL AGUA (`water`, la Tuca Loca): en lo plano manda la corriente (`floatMS`), en la caída la gravedad, y en la poza el agua la frena
  if (C.water) {
    const F = C.water, d = L / N, i0 = Math.round(peak / d); let q = F.floatMS ** 2, fell = false;
    for (let k = 0; k < N; k++) {
      const r = wrap(i0 + k), down = r.p[2] - wrap(i0 + k + 1).p[2], steep = down / d > 0.12; if (i0 + k >= N) { r.v = F.floatMS; continue; }
      if (steep) fell = true; r.v = sqrt(q);
      q = max(F.floatMS ** 2 * 0.8, q + 2 * G * C.fallK * down - (steep ? F.chuteDrag : fell ? F.poolDrag : F.drag) * (q - F.floatMS ** 2) * d);
    }
  }
  // cuánto falta para el lazo, en metros: ahí el peralte se endereza
  const loops = (C.loops || []).map((K) => { const at = rows.flatMap((r, i) => r.loop === K ? [i / N * L] : []); return { K, from: at[0], to: at.at(-1) }; }), off = (m) => min(1e9, ...loops.map(({ from, to }) => m < from ? from - m : m > to ? m - to : 0));
  const loopK = (s) => max(0, 1 - off(((s % L) + L) % L) / 7);
  const flat = rows.map((r) => r.lean);
  rows.forEach((r, i) => {
    let sum = 0; for (let k = -6; k <= 6; k++) sum += flat[((i + k) % N + N) % N];
    const m = i / N * L, bank = sum / 13 * max(0, min(1, (m - C.dockM - 4) / 9, (L - m) / 9, off(m) / 8)), left = r.loop ? [-r.loop.dir[1], r.loop.dir[0], 0] : unit(cross([0, 0, 1], r.f)), up = cross(r.f, left);
    r.up = unit(up.map((x, k) => x * cos(bank) + left[k] * sin(bank)));
  });
  const at = (s) => {
    const x = (((s % L) + L) % L) / L * N, i = Math.floor(x), k = x - i, a = wrap(i), b = wrap(i + 1), f = unit(lerp(a.f, b.f, k)), u = lerp(a.up, b.up, k), side = unit(cross(u, f));
    return { p: lerp(a.p, b.p, k), f, up: cross(f, side), s: side, v: a.v + (b.v - a.v) * k };
  };
  const T = { L, N, rows, top: peak, H, at, loopK, loops };
  cache.set(C, T);
  return T;
}

/** Un paso del tren: la cadena lo sube, la bajada lo suelta y el freno lo entra a la estación. `M.s`: la cabeza. */
export function coasterStep(V, M, dt) {
  const C = V.coaster, T = coasterTrack(V), mid = M.s - V.cars * C.gapM / 2, here = ((mid % T.L) + T.L) % T.L, left = (((C.dockM - M.s) % T.L) + T.L) % T.L;
  if (M.docked && !M.want) { M.v = 0; return; }
  // parado en la estación y le piden quedarse (bajaron unos, suben otros): no da otra vuelta para volver a parar
  if (!M.want && !M.v && (left < 0.01 || left > T.L - 0.01)) { M.docked = true; return; }
  // en la estación descansa un rato entre vuelta y vuelta, salvo que ya lleve a alguien
  if (M.want && !M.held && (left < 0.05 || left > T.L - 0.05) && (M.rest = (M.rest || 0) + dt) < C.restS) { M.v = 0; return; }
  if (left > 1 && left < T.L - 1) M.rest = 0;
  const lift = here < T.top - 1, waiting = !M.want && M.rush;
  let go = lift ? C.liftMS * (waiting ? 3 : 1) : T.at(mid).v * (waiting ? 2.2 : 1);
  const stop = !M.want || !M.held;
  if (left < T.L / 2) go = min(go, sqrt((stop ? 0.02 : C.liftMS ** 2) + 2 * C.brakeMS2 * left));
  M.v = go < (M.v || 0) ? go : min(go, (M.v || 0) + C.launchMS2 * dt);
  const step = M.v * dt;
  if (stop && left > 0.001 && step >= left - 0.01 && left < 5) { M.s = Math.round((M.s + left - C.dockM) / T.L) * T.L + C.dockM; M.v = 0; M.docked = !M.want; }
  else M.s += step;
}
/** En qué va el tren: ¿lo sube la cadena?, cuánto le falta para la estación y con cuánto pasa por lo más hondo (m/s). */
export function coasterState(V, M) {
  const C = V.coaster, T = coasterTrack(V), here = (((M.s - V.cars * C.gapM / 2) % T.L) + T.L) % T.L;
  const left = (((C.dockM - M.s) % T.L) + T.L) % T.L;
  return { lift: here < T.top - 1 && left > T.L / 2, left, top: T.fast ??= max(...T.rows.map((r) => r.v)) };
}
