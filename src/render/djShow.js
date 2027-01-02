// EL SHOW DEL DJ — sus láseres, sus cabezas móviles y su pantalla de LED, en METROS del marco de la tarima (u a lo
// ancho, v hacia el público, h desde el tablado). Una sola cuenta para las tres cosas que la leen: el haz que se ve en
// 3D (`three/beams.js`), el mismo haz proyectado en el lienzo, y la LUZ que tira (`nightlights.js → emitLight`): lo que
// alumbra cae donde el haz llega. Puro, sin DOM. Medidas y tintas: `feriaAssets.json → dj.view3d.show` y `.screen`.
const TAU = Math.PI * 2, RAD = Math.PI / 180;
const pick = (list, i) => list[((i % list.length) + list.length) % list.length];

const over = (a, b) => (b && typeof b === "object" && !Array.isArray(b) && a && typeof a === "object" && !Array.isArray(a) ? Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, k in b ? over(a[k], b[k]) : a[k]])) : b), views = new WeakMap();
/** LA TARIMA SEGÚN QUIÉN SUBE: el registro la trae como la de DJ Urtech, y la orquesta le cambia lo suyo (`dj.view3d.band.stage`): la pista sin logo, los focos, la pantalla. */
export function stageView(V, orchestra) { if (!orchestra || !V.band?.stage) return V; let q = views.get(V); if (!q) views.set(V, (q = over(V, V.band.stage))); return q; }

/** El borde de la tarima en metros: [u0, v0, u1, v1]. */
export const deckOf = (V, rM) => V.deckK.map((k) => k * rM);

/** Dónde cuelga la cabeza `i` de `n` de un puente (`"front"` o `"back"`), en metros del marco. */
export function hangAt(V, rM, bridge, i, n) {
  const [u0, v0, u1, v1] = deckOf(V, rM), m = V.trussInM * 3;
  const u = u0 + m + (u1 - u0 - 2 * m) * (n > 1 ? i / (n - 1) : 0.5);
  return [u, bridge === "front" ? v1 - V.trussInM : v0 + V.trussInM, V.trussM - 0.25];
}

/** El aparato: cuelga en `at` y mira hacia `d`; su lente —de donde sale el haz— queda en la punta de su cuerpo. */
const lens = (at, d, body) => at.map((v, k) => v + d[k] * (body[0] + 0.02));

/**
 * EL DJ ES SÓLIDO: a cuántos metros de `o` un haz hacia `d` le pega, o Infinity. Su cuerpo son cilindros parados sobre su
 * grada (`show.solid`: `[radio, desde, hasta]` en fracciones de su estatura `djM`, que no es la misma a pie que desde arriba).
 */
export function hitDj(V, djM, o, d) {
  const u = o[0] - V.booth.atM[0], v = o[1] - (V.booth.atM[1] - V.djBackM), base = V.deckM + V.djRiser.sizeM[2];
  let best = Infinity;
  for (const [r, lo, hi] of V.show.solid.partsK) {
    const a = d[0] ** 2 + d[1] ** 2, b = u * d[0] + v * d[1], q = b * b - a * (u * u + v * v - (r * djM) ** 2);
    if (q <= 0 || a < 1e-9) continue;
    let s0 = (-b - Math.sqrt(q)) / a, s1 = (-b + Math.sqrt(q)) / a;
    const h0 = base + lo * djM - o[2], h1 = base + hi * djM - o[2];
    if (Math.abs(d[2]) < 1e-6) { if (h0 > 0 || h1 < 0) continue; }
    else { s0 = Math.max(s0, Math.min(h0 / d[2], h1 / d[2])); s1 = Math.min(s1, Math.max(h0 / d[2], h1 / d[2])); }
    if (s0 <= s1 && s0 > 0) best = Math.min(best, s0);
  }
  return best;
}

/**
 * Los haces de este instante: `{ kind, i, at, d, o, end, ink, lands, rM }`. `at` es donde cuelga el aparato, `d` hacia
 * dónde mira y `o` su lente: el haz va de `o` a `end` por el eje del aparato. `kind` "laser" es una raya fina que barre por
 * encima del público, y la que baja termina en el tablado (`lands`) o en el DJ si le pega (`hit`, con `djM` su estatura); "wash" es una cabeza móvil: un cono ancho que
 * siempre cae sobre la pista, con `rM` de pozo; "key" es el foco de quien toca, del frente hacia atrás, quieto (`ground`: dónde
 * tocaría el suelo de la feria, que es a donde apunta la luz de verdad; `of`: su receta, que pueden ser varios, colgados a `atU` del centro).
 */
export function djBeams(V, rM, t, djM = 0) {
  const S = V.show, L = S.lasers, W = S.wash, out = [];
  for (let i = 0; i < L.count; i++) {
    const at = hangAt(V, rM, "back", i, L.count), k = L.count > 1 ? i / (L.count - 1) - 0.5 : 0;
    const yaw = (-k * L.crossDeg + Math.sin(t * L.speed * TAU + i * 0.83) * L.sweepDeg) * RAD;
    const el = (L.tiltDeg + Math.sin(t * L.speed * 0.71 * TAU + i * 1.9) * L.nodDeg) * RAD;
    at[1] += L.outM;
    const d = [Math.sin(yaw) * Math.cos(el), Math.cos(yaw) * Math.cos(el), Math.sin(el)];
    const o = lens(at, d, L.bodyM);
    const floor = d[2] < 0 ? -o[2] / d[2] : Infinity, hit = djM ? hitDj(V, djM, o, d) : Infinity, len = Math.min(L.lengthM, floor, hit);
    out.push({ kind: "laser", i, at, d, o, end: [o[0] + d[0] * len, o[1] + d[1] * len, o[2] + d[2] * len],
      ink: pick(L.inks, i), lands: Math.min(floor, hit) <= L.lengthM, hit: hit === len, rM: L.spotM });
  }
  const [, , , v1] = deckOf(V, rM);
  for (let i = 0; i < W.count; i++) {
    const at = hangAt(V, rM, "front", i, W.count), a = t * W.speed * TAU + i * 2.1;
    const end = [at[0] * W.gatherK + Math.sin(a) * W.panM, v1 + W.reachM[0] + (W.reachM[1] - W.reachM[0]) * (0.5 + 0.5 * Math.sin(a * 0.7 + i)), 0];
    const l = Math.hypot(...end.map((v, k) => v - at[k])), d = end.map((v, k) => (v - at[k]) / l), o = lens(at, d, W.bodyM);
    // cada compás cambia de color, corrido de una cabeza a la otra
    out.push({ kind: "wash", i, at, d, o, end, ink: pick(W.inks, i + Math.floor(t * V.pump.speed / 4)), lands: true, rM: W.poolM });
  }
  [S.key || []].flat().forEach((K, i) => {
    const at = [K.atU || 0, v1 - V.trussInM, V.trussM - 0.35], aim = [K.aimM[0], K.aimM[1], V.deckM + K.aimM[2]];
    const l = Math.hypot(...aim.map((v, k) => v - at[k])), d = aim.map((v, k) => (v - at[k]) / l), o = lens(at, d, K.bodyM);
    const down = (h) => { const q = (h - o[2]) / d[2]; return [o[0] + d[0] * q, o[1] + d[1] * q, h]; }, end = down(V.deckM + 0.02);
    out.push({ kind: "key", i, of: K, at, d, o, end, ground: down(0), aim, ink: K.ink, lands: true, rM: K.poolM * Math.hypot(...end.map((v, k) => v - o[k])) / l });
  });
  return out;
}

/** Qué escena del logo va en la pantalla ahora: `"stack"` (entero, al centro) o `"wide"` (a lo ancho). */
export const logoScene = (S, t) => (S.logo && Math.floor(t * S.beatHz / S.logo.beats) % 2 ? "wide" : "stack");

/** Las baldosas del piso de LED: `[u0, v0, u1, v1, tinta | null]` en metros de la tarima; la que no late va apagada (`null`). */
export function floorTiles(F, t, beatHz) {
  const out = [], [n, m] = F.tiles, [W, D] = F.sizeM, side = (W - F.logoM * 1.24) / 2 - 0.4, w = side / n, h = (D - 0.8) / m, g = F.gapK, beat = Math.floor(t * beatHz);
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    // la onda sale del logo hacia afuera, una columna por golpe, con unas cuantas sueltas
    const on = (i - beat % n + n) % n === 0 || (i * 7 + j * 13 + beat * 5) % 11 === 0;
    const a = F.atM[0] + s * (W / 2 - 0.4 - side + (i + g) * w), b = a + s * w * (1 - 2 * g), v = F.atM[1] - D / 2 + 0.4 + (j + g) * h;
    out.push([Math.min(a, b), v, Math.max(a, b), v + h * (1 - 2 * g), on ? pick(F.palette, beat + j) : null]);
  }
  return out;
}

/**
 * LA PANTALLA COMO MATRIZ DE LED: rectángulos en el cuadrado unidad (x de izquierda a derecha, y de abajo arriba), con
 * su tinta. Un ecualizador de celdas, que es el pixel art de la casa; `whole` funde cada columna en un solo rectángulo
 * (desde arriba, con la cámara del juego, las celdas no se distinguen). `scene`, si no es la que le toca al logo ("bars": sólo columnas); `k`, cuánto
 * suena: en el descanso entre una canción y la otra las columnas se acuestan.
 */
export function ledCells(S, t, whole = false, { scene = logoScene(S, t), k = 1 } = {}) {
  const out = [], n = S.bars, rows = S.rows, beat = t * S.beatHz * TAU, w = 1 / n, h = 1 / rows, g = S.gapK;
  const L = S.logo, wide = scene === "wide", low = (L && wide ? L.lowK : 1) * k;
  for (let i = 0; i < n; i++) {
    if (L && scene === "stack" && Math.abs((i + 0.5) / n - 0.5) < L.clearK / 2) continue;   // el lugar del logo
    const level = Math.max(1, Math.round(rows * low * (0.12 + 0.8 * Math.abs(Math.sin(beat * 0.5 + i * 0.7) * Math.sin(beat * 0.13 + i * 1.9)))));
    const ink = pick(S.palette, i + Math.floor(t * S.beatHz));
    if (whole) { out.push([(i + g) * w, g * h, (i + 1 - g) * w, (level - g) * h, ink]); continue; }
    for (let j = 0; j < level; j++) out.push([(i + g) * w, (j + g) * h, (i + 1 - g) * w, (j + 1 - g) * h, j === level - 1 ? S.wave : ink]);
  }
  return out;
}
