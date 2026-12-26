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
import { ACERA_PX, aabbInView, blendPalette, ctx, flatAABB, flatMultiPath, flatPath, hash01, sandCut, weatherColors } from "./gfx.js";
import { SURFACE } from "../../domain/vocabulary.generated.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { PX_PER_M } from "../../domain/units.js";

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
// EL PISO ES DE LADRILLITO, del mismo tamaño que el de las mantarrayas: gris en la explanada del Faro (`esplanade`) y color arena en el malecón (`band`). Va como tinta sobre
// el relleno (el color sigue siendo el del clima), en un mosaico que se repite: son miles de piezas y a trazo no alcanza
const BRICK = MATERIALS.punta.fan.brickM, BN = 8, BPX = 40, bricks = {};
function brickPattern(style, ang, x, y) {
  if (!bricks[style]) {
    const BR = M[style].bricks, [L, H] = BRICK.map((q) => Math.round(q * BPX)), cv = document.createElement("canvas"); cv.width = L * BN; cv.height = H * BN;
    const g = cv.getContext("2d"), w = Math.max(1, BR.jointM * BPX);
    for (let j = 0; j < BN; j++) for (let i = -1; i < BN; i++) {
      const u = i * L + (j % 2) * L / 2, q = hash01(((i + BN) % BN) * 3.7 + j * 11.3);
      if (q < BR.toned) { g.fillStyle = BR.tones[Math.floor(q / BR.toned * BR.tones.length)]; g.fillRect(u, j * H, L, H); }
      g.fillStyle = BR.joint; g.fillRect(u, j * H, w, H);
    }
    g.fillStyle = BR.joint; for (let j = 0; j < BN; j++) g.fillRect(0, j * H, cv.width, w);
    bricks[style] = ctx.createPattern(cv, "repeat");
  }
  bricks[style].setTransform(new DOMMatrix().translate(x, y).rotate(ang * 180 / Math.PI).scale(PX_PER_M / BPX));
  return bricks[style];
}
function paintBricks(path, ang, x, y) { ctx.fillStyle = brickPattern("esplanade", ang, x, y); ctx.fill(path, "evenodd"); }
// LAS FRANJAS DEL PASEO RETRO (`materials.json → malecon.retro`). Se arman a lo largo del borde de la calle, que la banda trae punto por punto
// junto con el de la playa: así cada losa queda a escuadra con la calle aunque ella doble. Siguen hacia adentro para cubrir la acera.
const RT = M.retro;
let wear = null;
function wearPattern(x, y) {
  if (!wear) {
    const K = RT.wear, N = 512, cv = document.createElement("canvas"); cv.width = cv.height = N; const g = cv.getContext("2d");
    const wrap = (px, py, r, f) => { for (const a of [-N, 0, N]) for (const b of [-N, 0, N]) if (px + a > -r && px + a < N + r && py + b > -r && py + b < N + r) f(px + a, py + b); };
    for (let i = 0; i < K.stains; i++) wrap(hash01(i * 3.1) * N, hash01(i * 7.7) * N, 70, (X, Y) => { const r = 22 + hash01(i * 1.9) * 46, q = g.createRadialGradient(X, Y, 0, X, Y, r), ink = i % 3 ? K.dark : K.light; q.addColorStop(0, `${ink}0.13)`); q.addColorStop(1, `${ink}0)`); g.fillStyle = q; g.fillRect(X - r, Y - r, r * 2, r * 2); });
    for (let i = 0; i < K.spots; i++) { g.fillStyle = `${i % 3 ? K.dark : K.light}${(0.1 + hash01(i * 0.7) * 0.16).toFixed(2)})`; const r = 0.6 + hash01(i * 2.3) * 1.5; g.fillRect(hash01(i * 1.31) * N, hash01(i * 4.17) * N, r, r); }
    g.strokeStyle = `${K.dark}0.3)`; g.lineWidth = 0.9;
    for (let i = 0; i < K.cracks; i++) { let X = 40 + hash01(i * 9.1) * (N - 80), Y = 40 + hash01(i * 5.3) * (N - 80), a = hash01(i * 2.2) * 6.28; g.beginPath(); g.moveTo(X, Y); for (let k = 0; k < 9; k++) { a += (hash01(i * 11 + k) - 0.5) * 1.3; X = Math.max(2, Math.min(N - 2, X + Math.cos(a) * 9)); Y = Math.max(2, Math.min(N - 2, Y + Math.sin(a) * 9)); g.lineTo(X, Y); } g.stroke(); }
    wear = ctx.createPattern(cv, "repeat");
  }
  wear.setTransform(new DOMMatrix().translate(x, y).scale(RT.wear.tileM * PX_PER_M / 512)); return wear;
}
/** Losas a lo largo de la línea `P`, de `near` a `far` px a su derecha y `step` de largo, en grupos con su caja: `{ box, inks, joints }`. */
function slabsAlong(P, near, far, step, stop = Infinity, head = null) {
  const cuts = []; let next = 0, gone = 0;
  for (let i = 0; i + 1 < P.length && !(P[i][0] > stop); i++) { const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); while (L && next <= gone + L) { const k = (next - gone) / L; cuts.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); next += step; } gone += L; }
  // la última termina justo en `stop`, sin dejar una tirita
  if (stop < Infinity && cuts.length > 1) { const i = P.findIndex((q) => q[0] >= stop); if (i > 0) { const a = P[i - 1], b = P[i], k = (stop - a[0]) / (b[0] - a[0] || 1); while (cuts.length > 1 && cuts.at(-1)[0] > stop - step * 0.4) cuts.pop(); cuts.push([stop, a[1] + (b[1] - a[1]) * k]); } }
  // a escuadra: hacia dónde cruza cada corte, promediado con sus vecinos para que dos losas no se monten
  const lines = cuts.map((a, i) => { const u = cuts[Math.max(0, i - 2)], w = cuts[Math.min(cuts.length - 1, i + 2)], L = Math.hypot(w[0] - u[0], w[1] - u[1]) || 1; return { a, d: [-(w[1] - u[1]) / L, (w[0] - u[0]) / L] }; });
  if (head) lines[0].d = head;
  const at = (l, r) => [l.a[0] + l.d[0] * r, l.a[1] + l.d[1] * r], groups = [];
  for (let i = 0; i + 1 < lines.length; i++) {
    if (i % 12 === 0) groups.push({ xs: [], ys: [], inks: RT.inks.map(() => new Path2D()), joints: new Path2D() });
    const g = groups.at(-1), l = lines[i], r = lines[i + 1], q = [at(l, near), at(r, near), at(r, far), at(l, far)], ink = g.inks[i % RT.inks.length];
    for (const v of q) { g.xs.push(v[0]); g.ys.push(v[1]); }
    q.forEach((v, k) => ink[k ? "lineTo" : "moveTo"](...v)); ink.closePath(); g.joints.moveTo(...q[0]); g.joints.lineTo(...q[3]);
  }
  for (const g of groups) g.box = { x0: Math.min(...g.xs), x1: Math.max(...g.xs), y0: Math.min(...g.ys), y1: Math.max(...g.ys) };
  // el cordón del principio va entero de este lado de la línea: a caballo sobre ella, la banda le cortaba la mitad y la acera no, y se veía quebrado
  const half = RT.endM * PX_PER_M / 2, first = lines[0] && { a: [lines[0].a[0] + lines[0].d[1] * half, lines[0].a[1] - lines[0].d[0] * half], d: lines[0].d };
  return { groups, x: lines.at(-1)?.a[0] ?? -Infinity, ends: [first, lines.at(-1)].map((l) => [at(l, near), at(l, far)]) };
}
// la tinta de la franja ya puesta sobre su concreto, en un solo relleno: en dos, la orilla suavizada de cada tira dejaba una rayita clara donde se juntan
const slabInks = new Map();
function slabInk(i, base) {
  const key = i + base; if (slabInks.has(key)) return slabInks.get(key);
  const nums = (c) => (c[0] === "#" ? [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)) : c.match(/[\d.]+/g).map(Number)), b = nums(base), q = RT.inks[i] ? nums(RT.inks[i]) : [0, 0, 0, 0], k = q[3] ?? 1;
  const ink = `rgb(${[0, 1, 2].map((n) => Math.round(b[n] + (q[n] - b[n]) * k)).join()})`; slabInks.set(key, ink); return ink;
}
function paintSlabs(groups, view, joint, width, x, y) {
  const base = blendPalette(M.esplanade, "clear").fill;
  for (const g of groups) {
    if (!aabbInView(g.box, view, 0)) continue;
    g.inks.forEach((k, i) => { ctx.fillStyle = slabInk(i, base); ctx.fill(k); ctx.fillStyle = wearPattern(x, y); ctx.fill(k); });
    ctx.strokeStyle = joint; ctx.lineWidth = width; ctx.stroke(g.joints);
  }
}
const pointsOf = (p, n = p.length >> 1) => Array.from({ length: n }, (_, i) => [p[i * 2], p[i * 2 + 1]]);
function stripesOf(B) {
  if (B._stripes) return B._stripes;
  // de la explanada a la vuelta del parqueo de la Concha (`punta.thin.stripes`); en adelante es baldosa. El primer corte va por el de la banda
  const p = B.polys?.[0] || B.poly, P = pointsOf(p, p.length >> 2), a = P[0], b = p.slice(-2), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return (B._stripes = slabsAlong(P, -RT.reachM * PX_PER_M, RT.farM * PX_PER_M, RT.stripeM * PX_PER_M, W.PUNTA?.thin?.stripes?.[1] ?? Infinity, [(b[0] - a[0]) / L, (b[1] - a[1]) / L]));
}
// LAS ACERAS DE LAS CUADRAS QUE DAN AL PASEO (`W.PUNTA.townBlocks`, sus esquinas): losas con su diagonal de ladrillo por los cuatro costados. Salen
// del contorno de la cuadra y no de cada calle: así en la esquina las dos aceras se juntan en una diagonal, de la punta de afuera a la de adentro
function blockSlabs(b) {
  const P = pointsOf(b), n = P.length, area = P.reduce((m, p, i) => { const q = P[(i + 1) % n]; return m + p[0] * q[1] - q[0] * p[1]; }, 0), sg = Math.sign(area) || 1, step = RT.town.slabM * PX_PER_M;
  // el contorno corrido `d` px hacia adentro: cada esquina, donde se cruzan sus dos lados corridos
  const E = P.map((p, i) => { const q = P[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return { u: [(q[0] - p[0]) / L, (q[1] - p[1]) / L] }; });
  const inset = (d) => P.map((p, i) => { const a = E[(i + n - 1) % n].u, c = E[i].u, k = 1 + a[0] * c[0] + a[1] * c[1], nx = -(a[1] + c[1]) * sg, ny = (a[0] + c[0]) * sg; return k < 0.04 ? p : [p[0] + nx * d / k, p[1] + ny * d / k]; });
  const O = inset(-UNDER), I = inset(ACERA_PX + 3), g = { inks: RT.inks.map(() => new Path2D()), joints: new Path2D(), box: b._box }; let c = 0;
  for (let i = 0; i < n; i++) {
    const o0 = O[i], o1 = O[(i + 1) % n], i0 = I[i], i1 = I[(i + 1) % n], u = E[i].u, on = (p) => (p[0] - o0[0]) * u[0] + (p[1] - o0[1]) * u[1], L = on(o1), a = on(i0), z = on(i1), count = Math.max(1, Math.round(L / step)); if (z <= a) continue;
    const out = (s) => [o0[0] + u[0] * s, o0[1] + u[1] * s], inn = (s) => { const k = (Math.max(a, Math.min(z, s)) - a) / (z - a); return [i0[0] + (i1[0] - i0[0]) * k, i0[1] + (i1[1] - i0[1]) * k]; };
    for (let k = 0; k < count; k++, c++) {
      const s0 = L * k / count, s1 = L * (k + 1) / count, q = [out(s0), out(s1), inn(k + 1 === count ? z : s1), inn(k ? s0 : a)], mx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, my = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4;
      if (![[mx, my], [mx - u[1] * sg * 4, my + u[0] * sg * 4]].some((p) => W.surfaceAt(p[0], p[1]) === SURFACE.ACERA)) continue;
      const ink = g.inks[c % RT.inks.length]; q.forEach((v, w) => ink[w ? "lineTo" : "moveTo"](...v)); ink.closePath();
      g.joints.moveTo(...q[0]); g.joints.lineTo(...q[3]); if (k && k + 1 < count) { g.joints.moveTo(...q[k % 2]); g.joints.lineTo(...q[k % 2 ? 3 : 2]); }
    }
  }
  return [g];
}
function paintTownWalks(view) {
  for (const b of W.PUNTA?.townBlocks || []) {
    b._box ??= { x0: Math.min(...b.filter((_, i) => i % 2 === 0)) - UNDER, x1: Math.max(...b.filter((_, i) => i % 2 === 0)) + UNDER, y0: Math.min(...b.filter((_, i) => i % 2)) - UNDER, y1: Math.max(...b.filter((_, i) => i % 2)) + UNDER };
    if (!aabbInView(b._box, view, 0)) continue;
    if (!b._slabs) { if ([b._box.x0, b._box.x1].some((x) => [b._box.y0, b._box.y1].some((y) => !W.tileResident(x, y)))) continue; b._slabs = blockSlabs(b); }
    paintSlabs(b._slabs, view, RT.brick, RT.brickM * PX_PER_M, 0, 0);
  }
}
/** El piso de la banda `B` adentro de `path`: ladrillito en la explanada, franjas en el Paseo, baldosa en lo demás. */
function paintFloor(B, path, view, rule = "evenodd") {
  if (B.style === "esplanade") { const e = W.MALECON.find((q) => q.style === "esplanade"); ctx.fillStyle = maleconColors(B).fill; ctx.fill(path, rule); ctx.fillStyle = brickPattern("esplanade", e.ang || 0, e.x0, e.y0); ctx.fill(path, rule); return; }
  const S = B.id === RT.band ? stripesOf(B) : null, rest = !S || view.x1 > S.x - 200;
  if (rest) { ctx.fillStyle = maleconColors(B).fill; ctx.fill(path, rule); ctx.fillStyle = brickPattern("band", B.ang || 0, B.x0, B.y0); ctx.fill(path, rule); }
  if (!S || view.x0 > S.x + 200) return;
  ctx.save(); ctx.clip(path, rule);
  paintSlabs(S.groups, view, RT.joint, 0.12 * PX_PER_M, B.x0, B.y0);
  // donde empiezan y donde terminan, un cordoncito de piedra de lado a lado: ahí se juntan los dos pisos
  paintEnds(S);
  ctx.restore();
}
function paintEnds(S) { ctx.beginPath(); for (const [a, b] of S.ends) { ctx.moveTo(...a); ctx.lineTo(...b); } ctx.strokeStyle = RT.endInk; ctx.lineWidth = RT.endM * PX_PER_M; ctx.lineCap = "butt"; ctx.stroke(); }

// One pass over the sea front in view. Called straight after the land base and
// BEFORE the roads, so the acera band and the asphalt still paint over anything
// of ours that reached the kerb — the promenade tucks under the street exactly
// like a park's green skirt does.
// el malecón va a la altura de la acera, un cordón sobre la calle (`depth`, de `streets.js`): a ras, sus franjas quedaban corridas de las de la acera
const atWalk = (depth) => { if (!depth?.aceraK) return; const [x, y] = depth.about, k = 1 + depth.aceraK; ctx.translate(x, y); ctx.scale(k, k); ctx.translate(-x, -y); };
function drawMalecon(view, depth = null) {
  ctx.save(); atWalk(depth); paintBands(view); ctx.restore();
}
function paintBands(view) {
  const arr = W.MALECON;
  if (!arr || !arr.length) return;
  for (const B of arr) {
    if (!aabbInView(bandAABB(B), view, 8)) continue;
    const C = maleconColors(B);          // sand along the playa, stone at La Punta
    const path = bandPath(B);
    paintFloor(B, path, view);
    // the sea wall: a kerb all the way round, so the promenade reads as a
    // defined space rather than as a differently-coloured stretch of sand
    // `kerb: false` es un brazo que se SUMA a otra banda: su contorno pasaría
    // por la mitad del piso que comparten, y ahí no hay ningún muro
    if (B.kerb === false) continue;
    ctx.strokeStyle = C.kerb; ctx.lineWidth = 2; ctx.lineJoin = "round";
    ctx.stroke(path);
    // …y el cordón de las franjas por encima de ese contorno, para que salga parejo hasta la acera
    if (B.id === RT.band) { ctx.save(); ctx.clip(path, "evenodd"); paintEnds(stripesOf(B)); ctx.restore(); }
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
const CALZADA = new Set([SURFACE.ROAD, SURFACE.PASEO]), DEEP = 80, STEP = 10, RUN = 20, UNDER = 8, SEAM = 12, LAP = 3;
const clamp = (a, b) => ({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) });
const holds = (B, x, y) => x > B.x0 && x < B.x1 && y > B.y0 && y < B.y1 && (B.polys && B.polys.length ? B.polys : [B.poly]).reduce((c, p) => { for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > y) !== (p[j + 1] > y) && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; }, false);
/** De la calle hacia afuera por (nx, ny): `[desde, hasta, banda]` de la acera que toca el malecón, o null. */
function walkAcross(x, y, nx, ny, half, cap) {
  const at = (d) => W.surfaceAt(x + nx * d, y + ny * d), far = half + DEEP, slack = half + (cap ? ACERA_PX : 10); let d = half * 0.5;
  while (d < far && CALZADA.has(at(d))) d += 2; const kerb = d;
  if (cap && kerb > slack) return null;                       // en la punta, un rayo que sigue por otra calle no dice nada
  // el pavimento de la explanada ya pasa por ahí (frente al Faro es todo acera en el ráster): basta la franja de la calle
  // (también donde la banda se angosta hasta caber debajo de la acera: pasado el parqueo del Parque Marino)
  const pave = (d) => W.MALECON.find((b) => holds(b, x + nx * d, y + ny * d)), near = at(kerb + 6) === SURFACE.ACERA && (pave(half + ACERA_PX + 5) || pave(half + ACERA_PX * 0.7));
  // …hasta la orilla de la banda, si se acaba antes que la franja: si no, el piso le pasa por encima a la piedra
  if (near && kerb <= slack) { let end = half + ACERA_PX + 5; while (end > half + ACERA_PX * 0.7 && !holds(near, x + nx * end, y + ny * end)) end -= 1; return [half - UNDER, end, near]; }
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
    const rays = row.slice(k, k + RUN + 1), skip = Math.min(k, SEAM), wide = row.slice(k - skip, k + RUN + 1 + SEAM), xs = rays.map((r) => r[0]), ys = rays.map((r) => r[1]);
    out.push({ rays, wide, skip, runs: null, box: { x0: Math.min(...xs) - pad, y0: Math.min(...ys) - pad, x1: Math.max(...xs) + pad, y1: Math.max(...ys) + pad } });
  }
  return (road._walk = out);
}
function walkRuns(chunk, half) {
  if (chunk.runs) return chunk.runs;
  const { box, wide, skip, rays } = chunk, runs = [];
  if (!(W.MALECON || []).some((B) => aabbInView(bandAABB(B), box, 0))) return (chunk.runs = runs);
  for (const x of [Math.max(0, box.x0), box.x1]) for (const y of [Math.max(0, box.y0), box.y1]) if (!W.tileResident(x, y)) return runs;   // todavía no llega
  // se miran también los rayos vecinos (`SEAM`), para que el corte entre dos tramos no se note
  const hits = wide.map(([x, y, a, cap]) => walkAcross(x, y, Math.cos(a), Math.sin(a), half, cap)), std = (B) => [half - UNDER, half + ACERA_PX + 5, B];
  // un hueco corto entre dos tiras (la entrada de una cancha, una celda suelta) es la misma acera; y dos o tres rayos de otra banda, la de al lado
  for (let i = 0; i < hits.length;) {
    let e = i; while (e < hits.length && (hits[e]?.[2] || null) === (hits[i]?.[2] || null)) e++;
    const p = hits[i - 1], n = hits[e], near = p || n, long = e - i;
    if (!hits[i] ? p && n ? long <= SEAM : near && long <= 3 && !wide[i][3] : long <= 3 && near && near[2] !== hits[i][2] && (!p || !n || p[2] === n[2])) for (let q = i; q < e; q++) hits[q] = hits[q] ? [hits[q][0], hits[q][1], near[2]] : std(near[2]);
    i = e;
  }
  let run = null, over = false;
  rays.forEach(([x, y, a], i) => {
    const q = hits[i + skip], nx = Math.cos(a), ny = Math.sin(a); if (!q) {
      // la explanada remata en un muro: su piso llega hasta él, y no hasta el último rayo que la tocó
      if (run?.B.style === "esplanade" && hits[i + skip - 1]) { const h = hits[i + skip - 1]; run.a.push([x + nx * h[0], y + ny * h[0]]); run.b.push([x + nx * h[1], y + ny * h[1]]); }
      else if (run && i && !rays[i][3]) {
        const B = run.B, [X, Y] = rays[i - 1]; let lo = 0, hi = 1, q0 = null;
        for (let n = 0; n < 6; n++) { const m = (lo + hi) / 2, q = walkAcross(X + (x - X) * m, Y + (y - Y) * m, nx, ny, half, false); if (q?.[2] === B) { lo = m; q0 = q; } else hi = m; }
        if (q0) { const px = X + (x - X) * lo, py = Y + (y - Y) * lo; run.a.push([px + nx * q0[0], py + ny * q0[0]]); run.b.push([px + nx * q0[1], py + ny * q0[1]]); }
      }
      run = null; return;
    }
    // las franjas pasan dos px sobre su propia banda: a ras, quedaba una rayita de acera entre las dos
    const lap = q[2].id === RT.band && q[1] > half + ACERA_PX + 4 ? 2 : 0, from = [x + nx * q[0], y + ny * q[0]], to = [x + nx * (q[1] + lap), y + ny * (q[1] + lap)];
    // donde cambia el piso, cada tira pasa un poco sobre la otra: las franjas van de últimas y las corta su propio principio
    if (run && run.B !== q[2]) { for (const r of rays.slice(i, i + LAP)) { const c = Math.cos(r[2]), s = Math.sin(r[2]); run.a.push([r[0] + c * q[0], r[1] + s * q[0]]); run.b.push([r[0] + c * q[1], r[1] + s * q[1]]); } run = null; over = true; }
    if (!run) { runs.push((run = { B: q[2], a: [], b: [] })); if (over) for (const r of rays.slice(Math.max(0, i - LAP), i)) { const c = Math.cos(r[2]), s = Math.sin(r[2]); run.a.push([r[0] + c * q[0], r[1] + s * q[0]]); run.b.push([r[0] + c * q[1], r[1] + s * q[1]]); } over = false; }
    run.a.push(from); run.b.push(to);
    const w = i === rays.length - 1 && wide[i + skip + 1];   // y un poquito sobre el tramo que sigue
    if (w && lap && hits[i + skip + 1]?.[2] === q[2]) { const k = 0.2, X = (w[0] - x) * k, Y = (w[1] - y) * k; run.a.push([from[0] + X, from[1] + Y]); run.b.push([to[0] + X, to[1] + Y]); }
  });
  return (chunk.runs = runs.filter((r) => r.a.length > 1).map(({ B, a, b }) => { const path = new Path2D(); [...b, ...a.reverse()].forEach((q, i) => path[i ? "lineTo" : "moveTo"](q[0], q[1])); path.closePath(); return { B, path }; }));
}
/** Un pedazo de suelo de La Punta en el piso de la explanada (la acera que rodea la bahía del Faro). */
function paintEsplanade(path) { const e = W.MALECON?.find((q) => q.style === "esplanade"); if (!e) return false; ctx.fillStyle = maleconColors(e).fill; ctx.fill(path); paintBricks(path, e.ang || 0, e.x0, e.y0); return true; }
/** LA GUÍA PARA QUIEN VE POCO: la franja amarilla de canaletas por el centro de la acera (`materials.json → malecon.tactile`). */
function paintTactile(q, view) {
  const T = MATERIALS.malecon.tactile, ppm = W.PX_PER_M, n = T.grooves, P = q.pts; q._box ??= flatAABB(P); if (!aabbInView(q._box, view, 8)) return;
  const wide = T.widthM * ppm; q._path ??= flatPath(P, false);
  ctx.lineCap = "butt"; ctx.lineJoin = "round"; ctx.strokeStyle = T.ink; ctx.lineWidth = wide; ctx.stroke(q._path);
  q._grooves ??= Array.from({ length: n }, (_, k) => { const d = ((k + 0.5) / n - 0.5) * wide, path = new Path2D(); for (let i = 0; i < P.length; i += 2) { const a = Math.max(0, i - 2), b = Math.min(P.length - 2, i + 2), dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], L = Math.hypot(dx, dy) || 1; path[i ? "lineTo" : "moveTo"](P[i] - dy / L * d, P[i + 1] + dx / L * d); } return path; });
  ctx.strokeStyle = T.groove; ctx.lineWidth = T.grooveM * ppm; for (const g of q._grooves) ctx.stroke(g);
  ctx.strokeStyle = T.joint; ctx.lineWidth = wide; ctx.setLineDash([T.jointM * ppm, (T.tileM - T.jointM) * ppm]); ctx.stroke(q._path); ctx.setLineDash([]);
}
/** EL BORDILLO CLARO de la acera a la playa (`punta.curb`, `materials.json → malecon.curb`), con la rayita de sombra del escalón. */
function paintCurb(q, view) {
  q._box ??= flatAABB(q.pts); if (!aabbInView(q._box, view, 8)) return; q._path ??= flatPath(q.pts, false);
  // la acera que pinta la calle es más ancha: del bordillo hacia afuera, arena (en 3D ese piso se quita y se ve la playa, más abajo)
  const wide = 6, out = (q.w + wide) / 2;
  q._out ??= (() => { const P = q.pts, r = []; for (let i = 0; i < P.length; i += 2) { const a = Math.max(0, i - 2), b = Math.min(P.length - 2, i + 2), dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], L = Math.hypot(dx, dy) || 1; r.push(P[i] - dy / L * out, P[i + 1] + dx / L * out); } return flatPath(r, false); })();
  ctx.save(); ctx.lineCap = "butt"; ctx.lineJoin = "round"; if (sandCut()) ctx.globalCompositeOperation = "destination-out"; ctx.strokeStyle = weatherColors().sand; ctx.lineWidth = wide; ctx.stroke(q._out); ctx.restore();
  ctx.lineCap = "butt"; ctx.lineJoin = "round"; ctx.strokeStyle = M.curb.side; ctx.lineWidth = q.w * 1.5; ctx.stroke(q._path); ctx.strokeStyle = M.curb.ink; ctx.lineWidth = q.w; ctx.stroke(q._path);
}
/** Se llama con la acera ya pintada y antes del asfalto. `depth`: cuánto sube la acera alrededor de la cámara (`paintRoadNetwork`). */
function paintMaleconWalk(view, roads, depth) {
  if (!W.MALECON?.some((B) => aabbInView(bandAABB(B), view, DEEP)) && !W.PUNTA?.tactile?.some((q) => aabbInView((q._box ??= flatAABB(q.pts)), view, 8))) return;
  ctx.save();
  atWalk(depth);
  paintTownWalks(view);
  for (const last of [false, true]) for (const road of roads) {
    if (road.bridge || road.cls === "bridge" || !road.pts || road.pts.length < 4) continue;
    for (const c of walkChunks(road)) {
      if (!aabbInView(c.box, view, 0)) continue;
      for (const { B, path } of walkRuns(c, road.w / 2)) if ((B.id === RT.band) === last) paintFloor(B, path, clamp(c.box, view), "nonzero");
    }
  }
  for (const q of W.PUNTA?.curb || []) paintCurb(q, view);
  for (const q of W.PUNTA?.tactile || []) paintTactile(q, view);
  ctx.restore();
}

/** Un pedazo de suelo suelto en el piso de una banda, por su id (la acera de una bahía de parqueo). */
function paintBandFloor(id, path, view) { const B = W.MALECON?.find((q) => q.id === id); if (B) paintFloor(B, path, view); return !!B; }

export { paintBandFloor, BALDOSA as BALDOSA_PX, drawMalecon, paintEsplanade, paintMaleconWalk };
