// EL SHOW DEL DJ — sus láseres, sus cabezas móviles y su pantalla de LED, en METROS del marco de la tarima (u a lo
// ancho, v hacia el público, h desde el tablado). Una sola cuenta para las tres cosas que la leen: el haz que se ve en
// 3D (`three/beams.js`), el mismo haz proyectado en el lienzo, y la LUZ que tira (`nightlights.js → emitLight`): lo que
// alumbra cae donde el haz llega. Puro, sin DOM. Medidas y tintas: `feriaAssets.json → dj.view3d.show` y `.screen`.
const TAU = Math.PI * 2, RAD = Math.PI / 180;
const pick = (list, i) => list[((i % list.length) + list.length) % list.length];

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
 * Los haces de este instante: `{ kind, i, at, d, o, end, ink, lands, rM }`. `at` es donde cuelga el aparato, `d` hacia
 * dónde mira y `o` su lente: el haz va de `o` a `end` por el eje del aparato. `kind` "laser" es una raya fina que barre por
 * encima del público, y la que baja termina en el tablado (`lands`); "wash" es una cabeza móvil: un cono ancho que
 * siempre cae sobre la pista, con `rM` de pozo.
 */
export function djBeams(V, rM, t) {
  const S = V.show, L = S.lasers, W = S.wash, out = [];
  for (let i = 0; i < L.count; i++) {
    const at = hangAt(V, rM, "back", i, L.count), k = L.count > 1 ? i / (L.count - 1) - 0.5 : 0;
    const yaw = (-k * L.crossDeg + Math.sin(t * L.speed * TAU + i * 0.83) * L.sweepDeg) * RAD;
    const el = (L.tiltDeg + Math.sin(t * L.speed * 0.71 * TAU + i * 1.9) * L.nodDeg) * RAD;
    at[1] += L.outM;
    const d = [Math.sin(yaw) * Math.cos(el), Math.cos(yaw) * Math.cos(el), Math.sin(el)];
    const o = lens(at, d, L.bodyM);
    const floor = d[2] < 0 ? -o[2] / d[2] : Infinity, len = Math.min(L.lengthM, floor);
    out.push({ kind: "laser", i, at, d, o, end: [o[0] + d[0] * len, o[1] + d[1] * len, o[2] + d[2] * len],
      ink: pick(L.inks, i), lands: floor <= L.lengthM, rM: L.spotM });
  }
  const [, , , v1] = deckOf(V, rM);
  for (let i = 0; i < W.count; i++) {
    const at = hangAt(V, rM, "front", i, W.count), a = t * W.speed * TAU + i * 2.1;
    const end = [at[0] * W.gatherK + Math.sin(a) * W.panM, v1 + W.reachM[0] + (W.reachM[1] - W.reachM[0]) * (0.5 + 0.5 * Math.sin(a * 0.7 + i)), 0];
    const l = Math.hypot(...end.map((v, k) => v - at[k])), d = end.map((v, k) => (v - at[k]) / l), o = lens(at, d, W.bodyM);
    // cada compás cambia de color, corrido de una cabeza a la otra
    out.push({ kind: "wash", i, at, d, o, end, ink: pick(W.inks, i + Math.floor(t * V.pump.speed / 4)), lands: true, rM: W.poolM });
  }
  return out;
}

/**
 * LA PANTALLA COMO MATRIZ DE LED: rectángulos en el cuadrado unidad (x de izquierda a derecha, y de abajo arriba), con
 * su tinta. Un ecualizador de celdas, que es el pixel art de la casa; `whole` funde cada columna en un solo rectángulo
 * (desde arriba, con la cámara del juego, las celdas no se distinguen).
 */
export function ledCells(S, t, whole = false) {
  const out = [], n = S.bars, rows = S.rows, beat = t * S.beatHz * TAU, w = 1 / n, h = 1 / rows, g = S.gapK;
  for (let i = 0; i < n; i++) {
    const level = Math.max(1, Math.round(rows * (0.12 + 0.8 * Math.abs(Math.sin(beat * 0.5 + i * 0.7) * Math.sin(beat * 0.13 + i * 1.9)))));
    const ink = pick(S.palette, i + Math.floor(t * S.beatHz));
    if (whole) { out.push([(i + g) * w, g * h, (i + 1 - g) * w, (level - g) * h, ink]); continue; }
    for (let j = 0; j < level; j++) out.push([(i + g) * w, (j + g) * h, (i + 1 - g) * w, (j + 1 - g) * h, j === level - 1 ? S.wave : ink]);
  }
  return out;
}
