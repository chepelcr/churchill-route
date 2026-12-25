// EL MALECÓN — the paved sea front of the Paseo de los Turistas.
//
// The world says which ground is promenade (`Surface.MALECON`, class 10) and
// emits its outline rings; this decides what it LOOKS like. Two things it is
// deliberately not:
//
//   * not the centro's bulevar. That one is grey stone in a running bond
//     (`paintStone` in streets.js) — a calle the cars were taken out of. A
//     malecón is warm: sand-toned baldosa laid in a mosaic, the colour of the
//     playa it edges rather than of the town behind it.
//   * not cement only. A promenade is its planting and its furniture as much as
//     its paving, so the world plants palms and almendros along the band and
//     seats bancas facing the sea; this file draws the paving, the kerb and the
//     seat, and `flora.js` draws the trees from the tile's own arrays.
//
// The courses run in the BAND's frame (`ang`, the Paseo's own angle at that
// point), not the screen's — same rule as every parcel: the cuadrícula is not
// square to the screen, and paving that ignores that reads as a rug thrown over
// the coast.
import { WORLD2D as W } from "../../world2d/index.js";
import { ACERA_PX, aabbInView, blendPalette, ctx, flatMultiPath, hash01 } from "./gfx.js";
import { SURFACE } from "../../domain/vocabulary.generated.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { PX_PER_M } from "../../domain/units.js";
import { paintMaleconPattern } from "./systemShapes.js";

// One baldosa. Big enough to read at play zoom (the camera frames ~20
// cuadrículas), small enough that a 60 px band is four courses deep.
const BALDOSA = MATERIALS.malecon.tileM * PX_PER_M;

// LA PALETA VIVE EN `materials.json` -> `malecon`, junto a las otras del mundo.
// Dos tablas por clima: la banda cálida a lo largo de la playa y la plazoleta
// gris del Faro, que es el mismo piso en otra piedra.
const M = MATERIALS.malecon;
function maleconColors(band) {
  const table = band && band.style === "esplanade" ? M.esplanade : M.band;
  return blendPalette(table, "clear");
}

function bandPath(B) {
  if (!B._path) B._path = flatMultiPath(B.polys && B.polys.length ? B.polys : [B.poly]);
  return B._path;
}

function bandAABB(B) {
  if (!B._aabb) B._aabb = { x0: B.x0, y0: B.y0, x1: B.x1, y1: B.y1 };
  return B._aabb;
}

// The mosaic. A malecón's floor in this country is a field of square baldosas
// with a darker one dropped in now and then — a pattern, not a texture, so it
// is drawn as lines and squares rather than as noise. Clipped to the band and
// laid in its frame; the loop is bounded to the VIEW, not to the band, because
// the band is three kilometres long.
// EL PISO DE LA EXPLANADA DEL FARO es de ladrillito, del mismo tamaño que el de las mantarrayas y en gris. Va como tinta sobre
// el relleno (el color sigue siendo el del clima), en un mosaico que se repite: son miles de piezas y a trazo no alcanza
const BR = M.esplanade.bricks, BRICK = MATERIALS.punta.fan.brickM, BN = 8, BPX = 40;
let bricks = null;
function brickPattern(ang, x, y) {
  if (!bricks) {
    const [L, H] = BRICK.map((q) => Math.round(q * BPX)), cv = document.createElement("canvas"); cv.width = L * BN; cv.height = H * BN;
    const g = cv.getContext("2d"), w = Math.max(1, BR.jointM * BPX);
    for (let j = 0; j < BN; j++) for (let i = -1; i < BN; i++) {
      const u = i * L + (j % 2) * L / 2, q = hash01(((i + BN) % BN) * 3.7 + j * 11.3);
      if (q < BR.toned) { g.fillStyle = BR.tones[Math.floor(q / BR.toned * BR.tones.length)]; g.fillRect(u, j * H, L, H); }
      g.fillStyle = BR.joint; g.fillRect(u, j * H, w, H);
    }
    g.fillStyle = BR.joint; for (let j = 0; j < BN; j++) g.fillRect(0, j * H, cv.width, w);
    bricks = ctx.createPattern(cv, "repeat");
  }
  bricks.setTransform(new DOMMatrix().translate(x, y).rotate(ang * 180 / Math.PI).scale(PX_PER_M / BPX));
  return bricks;
}
function paintBricks(path, ang, x, y) { ctx.fillStyle = brickPattern(ang, x, y); ctx.fill(path, "evenodd"); }
function paintBaldosas(B, view, C) {
  if (B.style === "esplanade") { const e = W.MALECON.find((q) => q.style === "esplanade"); paintBricks(bandPath(B), e.ang || 0, e.x0, e.y0); return; }
  paintMaleconPattern(ctx, B, view, C, bandPath(B), BALDOSA);
}

// One pass over the sea front in view. Called straight after the land base and
// BEFORE the roads, so the acera band and the asphalt still paint over anything
// of ours that reached the kerb — the promenade tucks under the street exactly
// like a park's green skirt does.
function drawMalecon(view) {
  const arr = W.MALECON;
  if (!arr || !arr.length) return;
  for (const B of arr) {
    if (!aabbInView(bandAABB(B), view, 8)) continue;
    const C = maleconColors(B);          // sand along the playa, stone at La Punta
    const path = bandPath(B);
    ctx.fillStyle = C.fill;
    ctx.fill(path, "evenodd");
    paintBaldosas(B, view, C);
    // the sea wall: a kerb all the way round, so the promenade reads as a
    // defined space rather than as a differently-coloured stretch of sand
    // `kerb: false` es un brazo que se SUMA a otra banda: su contorno pasaría
    // por la mitad del piso que comparten, y ahí no hay ningún muro
    if (B.kerb === false) continue;
    ctx.strokeStyle = C.kerb; ctx.lineWidth = 2; ctx.lineJoin = "round";
    ctx.stroke(path);
  }
  // los círculos en que terminan los malecones del Faro: el mismo piso, sin costura con su malecón
  const esp = arr.find((b) => b.style === "esplanade");
  for (const h of (esp && W.PUNTA?.heads) || []) {
    if (h.x + h.r < view.x0 || h.x - h.r > view.x1 || h.y + h.r < view.y0 || h.y - h.r > view.y1) continue;
    const C = maleconColors(esp); h._path ??= (() => { const q = new Path2D(); q.arc(h.x, h.y, h.r, 0, Math.PI * 2); return q; })();
    ctx.fillStyle = C.fill; ctx.fill(h._path); paintBricks(h._path, esp.ang || 0, esp.x0, esp.y0);
  }
}

// LA ACERA DEL FRENTE DE MAR ES EL MISMO PISO, como la del Parque Mora y Cañas: donde una calle da a la explanada del Faro o al malecón del
// Paseo, la franja gris de ese lado se pinta con SU piso hasta el caño. Sale de la calle, que es la que pinta la acera: de cada punto se sale
// de la calzada (y de su bahía), se cruza la acera, y si lo que sigue es malecón, esa tira es suya. El asfalto va después y la corta en su orilla.
const CALZADA = new Set([SURFACE.ROAD, SURFACE.PASEO]), DEEP = 80, STEP = 10, RUN = 20, UNDER = 8;
const clamp = (a, b) => ({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) });
const holds = (B, x, y) => x > B.x0 && x < B.x1 && y > B.y0 && y < B.y1 && (B.polys && B.polys.length ? B.polys : [B.poly]).reduce((c, p) => { for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > y) !== (p[j + 1] > y) && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; }, false);
/** De la calle hacia afuera por (nx, ny): `[desde, hasta, banda]` de la acera que toca el malecón, o null. */
function walkAcross(x, y, nx, ny, half, cap) {
  const at = (d) => W.surfaceAt(x + nx * d, y + ny * d), far = half + DEEP; let d = half * 0.5;
  while (d < far && CALZADA.has(at(d))) d += 2; const kerb = d;
  if (cap && kerb > half + 10) return null;                       // en la punta, un rayo que sigue por otra calle no dice nada
  // el pavimento de la explanada ya pasa por ahí (frente al Faro es todo acera en el ráster): basta la franja de la calle
  const near = at(kerb + 6) === SURFACE.ACERA && W.MALECON.find((b) => holds(b, x + nx * (half + ACERA_PX + 5), y + ny * (half + ACERA_PX + 5)));
  if (near && kerb <= half + 10) return [half - UNDER, half + ACERA_PX + 5, near];
  while (d < far && at(d) === SURFACE.ACERA) d += 2;
  const edge = d; while (d < edge + 20 && at(d) !== SURFACE.MALECON && !CALZADA.has(at(d)) && at(d) !== SURFACE.WATER) d += 2;   // un sobrante entre la acera y el malecón
  if (d >= far || at(d + 1) !== SURFACE.MALECON) return null;
  let B = null; for (const k of [6, 16, 30]) B ??= W.MALECON.find((b) => b.style === "esplanade" && holds(b, x + nx * (d + k), y + ny * (d + k))) || W.MALECON.find((b) => holds(b, x + nx * (d + k), y + ny * (d + k)));
  if (!B) return null;
  // hasta donde llega la acera pintada; más allá ya está el piso del malecón, con sus adornos encima. Frente a una bahía, hasta el malecón mismo
  const band = half + ACERA_PX + 5, own = kerb <= half + 10 && holds(B, x + nx * band, y + ny * band);
  return [Math.min(kerb, half) - UNDER, own ? band : Math.max(band, d + 3), B];
}
// una calle, en tramos cortos: `{ box, rays }`, y cada uno se resuelve cuando se ve y ya llegaron sus tiles
function walkChunks(road) {
  if (road._walk) return road._walk;
  const p = road.pts, P = []; let gone = 0;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const dx = p[i + 2] - p[i], dy = p[i + 3] - p[i + 1], L = Math.hypot(dx, dy) || 1;
    for (; gone < L; gone += STEP) P.push([p[i] + dx * gone / L, p[i + 1] + dy * gone / L]);
    gone -= L;
  }
  P.push([p[p.length - 2], p[p.length - 1]]);
  const n = P.length, dir = P.map((_, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)]; return Math.atan2(b[1] - a[1], b[0] - a[0]); }), rows = [[], []];
  // los dos costados, y en cada punta media vuelta: ahí la acera es redonda
  const Q = Math.PI / 2; for (let i = 0; i < n; i++) for (const k of [0, 1]) rows[k].push([...P[i], dir[i] + (k ? Q : -Q)]);
  rows.push(Array.from({ length: 13 }, (_, k) => [...P[0], dir[0] + Q + k * Math.PI / 12, true]), Array.from({ length: 13 }, (_, k) => [...P[n - 1], dir[n - 1] - Q + k * Math.PI / 12, true]));
  const pad = road.w / 2 + DEEP, out = [];
  for (const row of rows) for (let k = 0; k + 1 < row.length; k += RUN) {
    const rays = row.slice(k, k + RUN + 1), xs = rays.map((r) => r[0]), ys = rays.map((r) => r[1]);
    out.push({ rays, runs: null, box: { x0: Math.min(...xs) - pad, y0: Math.min(...ys) - pad, x1: Math.max(...xs) + pad, y1: Math.max(...ys) + pad } });
  }
  return (road._walk = out);
}
function walkRuns(chunk, half) {
  if (chunk.runs) return chunk.runs;
  const { box, rays } = chunk, runs = [];
  if (!(W.MALECON || []).some((B) => aabbInView(bandAABB(B), box, 0))) return (chunk.runs = runs);
  for (const x of [Math.max(0, box.x0), box.x1]) for (const y of [Math.max(0, box.y0), box.y1]) if (!W.tileResident(x, y)) return runs;   // todavía no llega
  let run = null;
  for (const [x, y, a, cap] of rays) {
    const nx = Math.cos(a), ny = Math.sin(a), q = walkAcross(x, y, nx, ny, half, cap);
    if (!q || (run && run.B !== q[2])) run = null;
    if (!q) continue;
    if (!run) runs.push((run = { B: q[2], a: [], b: [] }));
    run.a.push([x + nx * q[0], y + ny * q[0]]); run.b.push([x + nx * q[1], y + ny * q[1]]);
  }
  return (chunk.runs = runs.filter((r) => r.a.length > 1).map(({ B, a, b }) => { const path = new Path2D(); [...b, ...a.reverse()].forEach((q, i) => path[i ? "lineTo" : "moveTo"](q[0], q[1])); path.closePath(); return { B, path }; }));
}
/** Un pedazo de suelo de La Punta en el piso de la explanada (la acera que rodea la bahía del Faro). */
function paintEsplanade(path) { const e = W.MALECON?.find((q) => q.style === "esplanade"); if (!e) return false; ctx.fillStyle = maleconColors(e).fill; ctx.fill(path); paintBricks(path, e.ang || 0, e.x0, e.y0); return true; }
/** Se llama con la acera ya pintada y antes del asfalto. `depth`: cuánto sube la acera alrededor de la cámara (`paintRoadNetwork`). */
function paintMaleconWalk(view, roads, depth) {
  if (!W.MALECON?.some((B) => aabbInView(bandAABB(B), view, DEEP))) return;
  const esp = W.MALECON.find((q) => q.style === "esplanade");
  ctx.save();
  if (depth?.aceraK) { const [ax, ay] = depth.about; ctx.translate(ax, ay); ctx.scale(1 + depth.aceraK, 1 + depth.aceraK); ctx.translate(-ax, -ay); }
  for (const road of roads) {
    if (road.bridge || road.cls === "bridge" || !road.pts || road.pts.length < 4) continue;
    for (const c of walkChunks(road)) {
      if (!aabbInView(c.box, view, 0)) continue;
      for (const { B, path } of walkRuns(c, road.w / 2)) {
        const C = maleconColors(B);
        ctx.fillStyle = C.fill; ctx.fill(path);
        if (B.style === "esplanade") paintBricks(path, esp.ang || 0, esp.x0, esp.y0); else paintMaleconPattern(ctx, B, clamp(c.box, view), C, path, BALDOSA, "nonzero");
      }
    }
  }
  ctx.restore();
}

export { BALDOSA as BALDOSA_PX, drawMalecon, paintEsplanade, paintMaleconWalk };
