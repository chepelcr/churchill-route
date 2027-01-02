// LO QUE ESTÁ PARADO EN EL TABLADO DE LA FERIA ENTRE JUEGO Y JUEGO: los postes de las guirnaldas, las patas del rótulo, las de la
// montaña rusa que caen por fuera de su cerca y los parlantes de las esquinas. UNA SOLA LISTA, en px del mundo: de ella salen el
// dibujo (`c2d/attractions.js`, `c2d/feriaSpeakers.js`), las luces (`c2d/feriaLights.js`) y el choque de quien camina
// (`game/parkWalk.js`), del vehículo (`game/physics.js`) y de la gente, que los rodea (`game/feriaLife.js`). Así lo que se ve es lo
// que estorba. Dónde van: `materials.json → feria.lighting` y `feria.speakers`. Puro: quien llama trae el lote (`W.FERIA`) y los
// juegos (`W.ATTRACTIONS`).
import ASSETS from "../render/c2d/feriaAssets.json" with { type: "json" };
import MATERIALS from "../assets/materials.json" with { type: "json" };
import { FACING_OFFSET } from "../game/attractionContact.js";
import { PX_PER_M } from "./units.js";

const FERIA = MATERIALS.feria, DECK = FERIA.deck, L = FERIA.lighting, S = FERIA.speakers, { hypot, cos, sin, min, max, round, PI } = Math;

// ── LA RAMPA DE LA ENTRADA Y SU RÓTULO ──
/** Los dos costados de la rampa, de arriba a abajo, `inset` px adentro, con sus postes: [x, y, cota (m)]. */
export function rampSides(F, pts, inset = DECK.rail3d.insetM * PX_PER_M) {
  const [sx, sy] = F.sea || [0, 1], gate = F.entrance, tx = -sy, ty = sx;
  const c = [], n = pts.length / 2;
  for (let i = 0; i < n; i++) c.push({ x: pts[i * 2], y: pts[i * 2 + 1], s: pts[i * 2] * sx + pts[i * 2 + 1] * sy, t: pts[i * 2] * tx + pts[i * 2 + 1] * ty });
  const mid = c.reduce((a, p) => a + p.t, 0) / n, out = [];
  for (const e of [-1, 1]) {
    const own = c.filter((p) => (p.t - mid) * e > 0).sort((a, b) => b.s - a.s);
    if (own.length < 2) continue;
    const a = own[0], b = own.at(-1), k = max(1, round(hypot(b.x - a.x, b.y - a.y) / (DECK.postM * PX_PER_M)));
    out.push(Array.from({ length: k + 1 }, (_, i) => {
      const q = i / k;
      return [a.x + (b.x - a.x) * q - tx * e * inset, a.y + (b.y - a.y) * q - ty * e * inset, DECK.riseM * (1 - q)];
    }));
  }
  return gate ? out : [];
}
/** Dónde va el rótulo: a la fracción `along` de la rampa (0 en la boca), con una pata a cada costado, `outPx` por fuera. */
export function gateOnRamp(F, along, outPx) {
  const pts = F.ramp?.[0], s = pts && rampSides(F, pts, -outPx);
  if (!s || s.length < 2) return null;
  const at = (r) => { const a = r[0], b = r.at(-1); return [a[0] + (b[0] - a[0]) * along, a[1] + (b[1] - a[1]) * along]; };
  const [p, q] = s.map(at).sort((a, b) => a[0] - b[0]);
  return { x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2, w: hypot(q[0] - p[0], q[1] - p[1]), ang: Math.atan2(q[1] - p[1], q[0] - p[0]) };
}
/** Dónde se para el rótulo de un lote, una vez: una pata a cada costado de la rampa. */
export const signGate = (F) => (F._gate ??= gateOnRamp(F, DECK.sign.rampFraction ?? 1, (DECK.sign.postM / 2 + DECK.sign.clearM) * PX_PER_M));

// ── LAS GUIRNALDAS ──
let strung = [], strungOf = [];
/** Las guirnaldas de la feria: { a, b (sus dos postes), sagM, hangM, bulbs: [{x, y, q}], light, poolEvery, owner, lantern }.
 *  UNA GUIRNALDA CUELGA EN EL AIRE: de un poste a otro a `hangM` de alto, con su comba HACIA ABAJO (`sagM`, en metros de alto, no
 *  hacia abajo de la pantalla). Se guarda en planta; la cámara la levanta en cada cuadro. El bombillo, en planta, es donde cae su
 *  pozo de luz. */
export function strandsOf(F, attractions) {
  if (strungOf[0] === F && strungOf[1] === attractions) return strung;
  strungOf = [F, attractions]; strung = [];
  const stalls = attractions.filter((A) => A.kind === "chinamo").sort((a, b) => a.y - b.y || a.x - b.x);
  const hang = (a, b, sagM, spacing, light, poolEvery, hangM, owner = null) => {
    const n = max(2, round(hypot(b.x - a.x, b.y - a.y) / spacing));
    strung.push({ a, b, sagM, hangM, light, poolEvery, owner, bulbs: Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n, q: i / n })) });
  };
  // los pasillos: donde no llega la luz de ningún juego (`feria.lighting.aisles`)
  if (F) {
    for (const run of L.aisles) for (let i = 1; i < run.length; i++) hang(onDeck(F, run[i - 1]), onDeck(F, run[i]), L.sagM, L.bulbSpacingM * PX_PER_M, null, 0, L.hangM);
    // una lamparita colgada al medio de cada tramo, con su distancia; en la pista del DJ, ninguna
    const N = L.lantern, D = L.floor, lit = [], floor = onDeck(F, D.at);
    for (const st of strung) {
      const b = st.bulbs[st.bulbs.length >> 1];
      if (hypot(b.x - floor.x, b.y - floor.y) < (D.rM + N.radiusM) * PX_PER_M || lit.some((o) => hypot(o.x - b.x, o.y - b.y) < N.everyM * PX_PER_M)) continue;
      lit.push(b); st.lantern = b;
    }
  }
  if (stalls.length) {
    const margin = L.strandMarginM * PX_PER_M, x0 = min(...stalls.map((A) => A.x)) - margin, x1 = max(...stalls.map((A) => A.x)) + margin, rows = [...new Set(stalls.map((A) => A.y))];
    for (let i = 1; i < rows.length; i++) { const y = (rows[i - 1] + rows[i]) / 2; hang({ x: x0, y }, { x: x1, y }, L.sagM, L.bulbSpacingM * PX_PER_M, L.food, L.poolEvery, L.hangM); }
  }
  for (const A of attractions) if (A.kind === "chocones") {
    const at = rinkCorners(A);
    at.forEach((p, i) => hang(p, at[(i + 1) % at.length], L.choconesSagM, L.choconesBulbSpacingM * PX_PER_M, L.chocones, L.choconesPoolEvery, L.choconesHangM, A.id));
  }
  return strung;
}
const onDeck = (F, [x, y]) => ({ x: F.cx + x * PX_PER_M, y: F.cy + y * PX_PER_M });
// las cuatro esquinas de la pista de los chocones
function rinkCorners(A) {
  const body = ASSETS.chocones.parts.find((p) => p.shape === "box"), c = cos(A.ang || 0), s = sin(A.ang || 0), m = L.choconesMarginPx / A.r; if (!body) return [];
  return [[body.x - m, body.y - m], [body.x + body.w + m, body.y - m], [body.x + body.w + m, body.y + body.h + m], [body.x - m, body.y + body.h + m]]
    .map(([x, y]) => ({ x: A.x + (x * c - y * s) * A.r, y: A.y + (x * s + y * c) * A.r }));
}
/** A cuántos metros sobre el tablado cuelga el cable a la fracción `q` de su largo. */
export const strandHeight = (st, q) => st.hangM - st.sagM * 4 * q * (1 - q);

// ── LOS PARLANTES ──
let boxes = null, boxesOf = null;
/** Los parlantes de la feria, los de las esquinas y los colgados: { x, y (px), ang (hacia dónde suena, rumbo del mundo), zM, corner }. */
export function speakersOf(F) {
  if (boxesOf !== F) { boxesOf = F; boxes = F ? ["corners", "hung"].flatMap((k) => S[k].at.map(([x, y, deg]) => ({ ...onDeck(F, [x, y]), ang: deg * PI / 180, zM: k === "hung" ? S.hung.upM : 0, corner: k === "corners" }))) : []; }
  return boxes;
}

// ── LO QUE ESTORBA ──
const CELL = 8 * PX_PER_M, hash = (x, y) => Math.floor(x / CELL) * 65536 + Math.floor(y / CELL), NONE = [];
let solids = null, solidsKey = null, byCell = null;
/** Todo lo parado en el tablado: [{ x, y, r }] en px. */
export function standing(F, attractions) {
  const strands = strandsOf(F, attractions); if (solidsKey === strands) return solids;
  solidsKey = strands; solids = []; byCell = new Map();
  const add = (x, y, rM) => { if (!solids.some((o) => hypot(o.x - x, o.y - y) < 0.3 * PX_PER_M)) solids.push({ x, y, r: rM * PX_PER_M }); };
  for (const { a, b } of strands) for (const p of [a, b]) add(p.x, p.y, L.postM / 2);
  const g = F?.sign && signGate(F); if (g) for (const e of [-1, 1]) add(g.x + cos(g.ang) * e * g.w / 2, g.y + sin(g.ang) * e * g.w / 2, DECK.sign.postM * 0.56);
  for (const b of speakersOf(F)) if (b.corner) add(b.x, b.y, S.corners.bodyM);
  for (const A of attractions) for (const [u, v, rM] of ASSETS[A.kind]?.view3d?.coaster?.deckFeet || NONE) {
    const t = (A.ang || 0) + FACING_OFFSET[ASSETS[A.kind].facing || "+x"]; add(A.x + (u * cos(t) - v * sin(t)) * PX_PER_M, A.y + (u * sin(t) + v * cos(t)) * PX_PER_M, rM);
  }
  for (const o of solids) for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) { const k = hash(o.x + dx * CELL, o.y + dy * CELL); if (!byCell.has(k)) byCell.set(k, []); byCell.get(k).push(o); }
  return solids;
}
/** Lo parado a menos de 8 m de (x, y). */
export function standingNear(F, attractions, x, y) { standing(F, attractions); return byCell.get(hash(x, y)) || NONE; }
/** ¿Un cuerpo de `pad` px parado en (x, y) pega con algo de eso? `leastR`: sólo con lo que mida por lo menos eso. */
export const standsIn = (F, attractions, x, y, pad, leastR = 0) => standingNear(F, attractions, x, y).some((o) => o.r >= leastR && (o.x - x) ** 2 + (o.y - y) ** 2 < (o.r + pad) ** 2);
/** UN POSTE NO FRENA A NADIE: SE LE DA LA VUELTA. Un paso (sx, sy) desde (x, y) con un cuerpo de `pad` px: hasta dónde llega,
 *  resbalando por el lado hacia donde ya iba (de frente, por la derecha) si en el camino hay algo parado. */
export function stepAround(F, attractions, x, y, sx, sy, pad) {
  const tx = x + sx, ty = y + sy;
  for (const o of standingNear(F, attractions, tx, ty)) {
    const R = o.r + pad + 0.05; if ((tx - o.x) ** 2 + (ty - o.y) ** 2 >= R * R) continue;
    const rx = x - o.x, ry = y - o.y, d = hypot(rx, ry), l = hypot(sx, sy);
    const a = Math.atan2(ry, rx) + (rx * sy - ry * sx >= 0 ? 1 : -1) * l / R, q = d >= R ? R : min(R, d + l);   // quien ya quedó encima sale de a poco
    return [o.x + cos(a) * q, o.y + sin(a) * q];
  }
  return [tx, ty];
}
