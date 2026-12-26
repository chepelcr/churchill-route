// EL TABLADO DE LA FERIA: sus tablas, su canto, su baranda y lo que lo sostiene.
//
// El mundo dice cuál suelo es (`manifest.feria`), `materials.json → feria.deck` cómo se ve y `domain/feriaDeck.js` cuánto
// sube. DOS CAPAS, UNA RECETA:
//   * en el lienzo el tablado es el plano de la pantalla —el del carro— y su canto BAJA (`drawSides`);
//   * en 3D es un piso de verdad (`three/feriaDeck.js`: con un mosaico fino de tablas, `paintBoardTile`, a `riseM`), y acá
//     sólo se ENTREGA lo que lleva cuerpo: la viga del canto, los pilotes, la rampa y la baranda. En la textura del suelo de
//     cerca no se pinta nada: horneados ahí, los pilotes y la baranda salían dibujados en el piso y corridos hacia el mar.
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { PX_PER_M } from "../../domain/units.js";
import { lowAt } from "../coast.js";
import { DECK_RISE_M, deckLevel, insideRing } from "../../domain/feriaDeck.js";
import { WORLD2D as W } from "../../world2d/index.js";
import { state } from "../../game/state.js";
import { isMixedFrame, sink3d, sinkAt } from "../sink3d.js";
import { mapEye } from "../camera.js";
import { aabbInView, blendPalette, ctx, flatMultiPath, hash01, mixColor } from "./gfx.js";
import { liftPoint, parallaxOffset } from "./depth.js";
import { makeRig } from "./rig3d.js";
import { castShadow, coverShadow, sunShadow, sweptDisc } from "./shadows.js";

const DECK = MATERIALS.feria.deck, LIGHTING = MATERIALS.feria.lighting, TAU = Math.PI * 2;
export function deckColors() { return blendPalette(DECK, "clear"); }

/** Un anillo plano corrido `d` px hacia adentro, con las esquinas a inglete. */
export function insetRing(ring, d) {
  const n = ring.length / 2, out = [];
  let area = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += ring[i * 2] * ring[j * 2 + 1] - ring[j * 2] * ring[i * 2 + 1]; }
  const sg = area >= 0 ? 1 : -1;
  const dir = (i) => { const j = (i + 1) % n, x = ring[j * 2] - ring[i * 2], y = ring[j * 2 + 1] - ring[i * 2 + 1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  for (let i = 0; i < n; i++) {
    const a = dir((i + n - 1) % n), b = dir(i), nx = -(a[1] + b[1]) * sg, ny = (a[0] + b[0]) * sg, l = Math.hypot(nx, ny) || 1;
    const k = d / Math.max(0.35, (nx * -b[1] * sg + ny * b[0] * sg) / l);
    out.push(ring[i * 2] + nx / l * k, ring[i * 2 + 1] + ny / l * k);
  }
  return out;
}

/** EL CANTO DE UN LOTE, abierto donde arranca la rampa: `[ax, ay, bx, by, esquina]` por tramo. De largo, el canto cruzaba la entrada como una raya café. */
export function rimOf(L) {
  if (L._rim) return L._rim;
  const out = [];
  for (const poly of L.polys) for (let i = 0; i < poly.length; i += 2) {
    const j = (i + 2) % poly.length, ax = poly[i], ay = poly[i + 1], dx = poly[j] - ax, dy = poly[j + 1] - ay, len = Math.hypot(dx, dy) || 1;
    let free = [[0, 1]];
    for (const r of L.ramp || []) {
      const on = [];
      for (let q = 0; q < r.length; q += 2) { const px = r[q] - ax, py = r[q + 1] - ay, t = (px * dx + py * dy) / len / len; if (Math.abs(px * dy - py * dx) / len < 2.5 && t > -0.01 && t < 1.01) on.push(t); }
      if (on.length < 2) continue;
      const lo = Math.min(...on), hi = Math.max(...on);
      free = free.flatMap(([a, b]) => [[a, Math.min(b, lo)], [Math.max(a, hi), b]]).filter(([a, b]) => b - a > 1e-3);
    }
    for (const [a, b] of free) out.push([ax + dx * a, ay + dy * a, ax + dx * b, ay + dy * b, i]);
  }
  return (L._rim = out);
}

/** LOS TRAMOS DE LA BARANDA: un poste cada `postM`, `rail3d.insetM` adentro del canto, abiertos en la boca, y los dos
 *  pasamanos de la rampa. Cada tramo es una lista de `[x, y, cota (m) sobre el terreno]`. Se arma una vez por lote. */
export function railRuns(L) {
  if (L._runs) return L._runs;
  const runs = [], gate = L.entrance, step = DECK.postM * PX_PER_M, inset = DECK.rail3d.insetM * PX_PER_M;
  for (const poly of L.polys) {
    const mouths = [gate, ...(L.mouths || [])].filter(Boolean), ring = insetRing(poly, inset), n = ring.length / 2, turn = [];
    let run = null;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = ring[i * 2], ay = ring[i * 2 + 1], bx = ring[j * 2], by = ring[j * 2 + 1];
      const k = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / step));
      for (let q = 0; q < k; q++) turn.push([ax + (bx - ax) * q / k, ay + (by - ay) * q / k]);
      // un poste justo en cada orilla de una boca: la baranda llega hasta la del puente que sale por ahí, sin dejar hueco
      const len = Math.hypot(bx - ax, by - ay) || 1, dx = (bx - ax) / len, dy = (by - ay) / len, cuts = [];
      for (const g of mouths) { const s = (g.x - ax) * dx + (g.y - ay) * dy, off = Math.abs((g.x - ax) * dy - (g.y - ay) * dx), r = g.w / 2 + 1.01; if (off < r) for (const e of [-1, 1]) { const c = s + e * Math.sqrt(r * r - off * off); if (c > 0 && c < len) cuts.push(c); } }
      if (cuts.length) { const mine = turn.splice(turn.length - k).map((p) => [(p[0] - ax) * dx + (p[1] - ay) * dy, p]); for (const c of cuts) mine.push([c, [ax + dx * c, ay + dy * c]]); mine.sort((a, b) => a[0] - b[0]); turn.push(...mine.filter(([s], i) => cuts.includes(s) || !cuts.some((c) => Math.abs(c - s) < step * 0.25)).map(([, p]) => p)); }
    }
    // empieza después de la boca, así el anillo es un solo tramo abierto
    const open = ([x, y]) => mouths.some((g) => Math.hypot(x - g.x, y - g.y) < g.w / 2 + 1), m = turn.length;
    // una boca angosta no tiene ningún poste adentro: se corta entre los dos de sus orillas
    const cut = (p, q) => open(p) || open([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]);
    const from = turn.findIndex((p, i) => cut(turn[(i + m - 1) % m], p) && !open(p));
    for (let i = 0; i < m; i++) {
      const p = turn[(Math.max(0, from) + i) % m];
      if (open(p)) { run = null; continue; }
      if (run && cut(turn[(Math.max(0, from) + i - 1) % m], p)) run = null;
      if (!run) runs.push(run = []);
      run.push([...p, DECK_RISE_M]);
    }
    if (from < 0 && run) run.push(run[0]);
  }
  // la rampa: del canto de la boca hasta la calle, bajando con ella
  for (const pts of L.ramp || []) for (const side of rampSides(L, pts)) runs.push(side);
  return (L._runs = runs);
}
/** Dónde va el rótulo: a la fracción `along` de la rampa (0 en la boca), con una pata a cada costado, `outPx` por fuera. */
export function gateOnRamp(L, along, outPx) {
  const pts = L.ramp?.[0], s = pts && rampSides(L, pts, -outPx);
  if (!s || s.length < 2) return null;
  const at = (r) => { const a = r[0], b = r.at(-1); return [a[0] + (b[0] - a[0]) * along, a[1] + (b[1] - a[1]) * along]; };
  const [p, q] = s.map(at).sort((a, b) => a[0] - b[0]);
  return { x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2, w: Math.hypot(q[0] - p[0], q[1] - p[1]), ang: Math.atan2(q[1] - p[1], q[0] - p[0]) };
}
/** Dónde se para el rótulo de un lote, una vez: una pata a cada costado de la rampa. */
export const signGate = (L) => (L._gate ??= gateOnRamp(L, DECK.sign.rampFraction ?? 1, (DECK.sign.postM / 2 + DECK.sign.clearM) * PX_PER_M));
/** Los dos costados de la rampa, de arriba a abajo, `insetM` adentro, con sus postes. */
function rampSides(L, pts, inset = DECK.rail3d.insetM * PX_PER_M) {
  const [sx, sy] = L.sea || [0, 1], gate = L.entrance, tx = -sy, ty = sx;
  const c = [], n = pts.length / 2;
  for (let i = 0; i < n; i++) c.push({ x: pts[i * 2], y: pts[i * 2 + 1], s: pts[i * 2] * sx + pts[i * 2 + 1] * sy, t: pts[i * 2] * tx + pts[i * 2 + 1] * ty });
  const mid = c.reduce((a, p) => a + p.t, 0) / n, out = [];
  for (const e of [-1, 1]) {
    const own = c.filter((p) => (p.t - mid) * e > 0).sort((a, b) => b.s - a.s);
    if (own.length < 2) continue;
    const a = own[0], b = own.at(-1), k = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / (DECK.postM * PX_PER_M)));
    out.push(Array.from({ length: k + 1 }, (_, i) => {
      const q = i / k;
      return [a.x + (b.x - a.x) * q - tx * e * inset, a.y + (b.y - a.y) * q - ty * e * inset, DECK_RISE_M * (1 - q)];
    }));
  }
  return gate ? out : [];
}

/** Los bombillos de la baranda: `{ x, y, zM (sobre el terreno), floorM }`, uno cada `bulbEvery` postes. */
export function railBulbs(L) {
  if (L._bulbs) return L._bulbs;
  const V = DECK.rail3d, out = [];
  for (const run of railRuns(L)) run.forEach(([x, y, z], i) => { if (i % V.bulbEvery === 0) out.push({ x, y, floorM: z, zM: z + V.heightM + V.bulbUpM }); });
  return (L._bulbs = out);
}

// ── lo que lleva cuerpo ── (el aparejo se para en el centro del lote; `lift`: cuánto suman las cotas del tablado)
function railForm(R, L, C, lift, lit) {
  const V = DECK.rail3d, loc = (x, y) => [(x - L.cx) / PX_PER_M, (y - L.cy) / PX_PER_M];
  for (const run of railRuns(L)) {
    const P = run.map(([x, y, z]) => [...loc(x, y), (z - DECK_RISE_M) * lift]);
    R.at(V.heightM, () => {
      for (const h of V.railsM) R.line(P.map(([u, v, z]) => [u, v, z + h]), V.tubeM, C.rail);
      for (const [u, v, z] of P) R.box(u, v, z, z + V.heightM, V.postM, V.postM, C.post);
      P.forEach(([u, v, z], i) => {
        if (i % V.bulbEvery) return;
        const at = [u, v, z + V.heightM + V.bulbUpM];
        if (lit) R.glow(at, V.bulbM, LIGHTING.bulbCore); else R.dot(at, V.bulbM, LIGHTING.bulbCore);
      });
    });
  }
}
// la viga del canto, los pilotes con su travesaño y los costados de la rampa. Es un piso DELGADO sobre pilotes que llegan al fondo del
// mar: debajo queda hueco y pasa el agua. Alturas desde el tablado
function structureForm(R, L, C) {
  const V = DECK.structure, H = DECK_RISE_M, ppm = PX_PER_M, gate = L.entrance, level = deckLevel(L);
  const foot = (u, v) => lowAt(L.cx + u * ppm, L.cy + v * ppm) - level - 0.6;
  const loc = (x, y) => [(x - L.cx) / ppm, (y - L.cy) / ppm], ringOf = (pts) => Array.from({ length: pts.length / 2 }, (_, i) => loc(pts[i * 2], pts[i * 2 + 1]));
  for (const poly of L.polys) {
    const edge = ringOf(poly), piles = ringOf(insetRing(poly, V.pileInM * ppm)), n = edge.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = edge[i], b = edge[j], wall = (p, q, z0, z1, ink) => R.poly([[...p, z0], [...q, z0], [...q, z1], [...p, z1]], ink);
      if (!i && poly === L.polys[0]) for (const [ax, ay, bx, by] of rimOf(L)) wall(loc(ax, ay), loc(bx, by), -V.beamM, -0.005, C.fascia);
      // el labio de la viga hacia adentro, que se ve de cerca
      R.poly([[...a, -V.beamM], [...b, -V.beamM], [...piles[j], -V.beamM], [...piles[i], -V.beamM]], C.edge);
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(len / V.pileM)), p = piles[i], q = piles[j];
      R.line([[...p, -H * 0.62], [...q, -H * 0.62]], V.braceM, C.edge);
      for (let m = 0; m < k; m++) {
        const u = p[0] + (q[0] - p[0]) * m / k, v = p[1] + (q[1] - p[1]) * m / k;
        R.box(u, v, foot(u, v), -V.beamM * 0.5, V.pileWM, V.pileWM, DECK.pile, Math.atan2(q[1] - p[1], q[0] - p[0]));
      }
    }
  }
  // por dentro, en hileras cada `rowM`, con la viga que las une bajo las tablas
  const g = V.rowM * ppm;
  for (const poly of L.polys.map((pts) => insetRing(pts, V.pileInM * ppm))) for (let x = L.x0 + g; x < L.x1; x += g) {
    for (let y = L.y0 + g * 0.6; y < L.y1; y += g) if (insideRing(x, y, poly)) { const [u, v] = loc(x, y); R.box(u, v, foot(u, v), -V.beamM * 0.5, V.pileWM, V.pileWM, DECK.pile); }
    // la viga llega de canto a canto, y ni un poco más: el lote no es un rectángulo
    const cross = []; for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) if ((poly[i] > x) !== (poly[j] > x)) cross.push(poly[i + 1] + (poly[j + 1] - poly[i + 1]) * (x - poly[i]) / (poly[j] - poly[i]));
    if (cross.length > 1) { const a = loc(x, Math.min(...cross))[1], b = loc(x, Math.max(...cross))[1]; R.box((x - L.cx) / ppm, (a + b) / 2, -V.beamM, -0.03, V.beamWM * 1.6, b - a, C.edge); }
  }
  if (!gate) return;
  for (const pts of L.ramp || []) for (const run of rampSides(L, pts)) {
    // un costado macizo de tablas: del tablado a la calle
    const A = [...loc(run[0][0], run[0][1])], B = [...loc(run.at(-1)[0], run.at(-1)[1])];
    R.poly([[...A, -H], [...A, 0], [...B, -H + 0.02], [...B, -H]], C.fascia);
  }
}

const place = (L) => (L._place ??= { x: L.cx, y: L.cy, angle: 0 });
function giveDeck3d(L, SK) {
  // la tinta no cambia con la hora: en 3D la hora la pone la luz
  if (!deckLevel(L) || ![[L.x0, L.y0], [L.x1, L.y0], [L.x1, L.y1], [L.x0, L.y1]].every(([x, y]) => W.tileResident(x, y))) return;
  const C = DECK.clear;
  SK.fixedRig(`feria:baranda:${L.cx}`, place(L), PX_PER_M, (R) => railForm(R, L, C, 1, true));
  SK.fixedRig(`feria:canto:${L.cx}`, (L._base ??= { ...place(L) }), PX_PER_M, (R) => structureForm(R, L, C));
}

// ── las tablas ──
/** LAS TABLAS EN EL LIENZO: el lote y su rampa, en la paleta `C` de la hora. */
export function paintPlanks(g, L, C) {
  if (!L._path) L._path = flatMultiPath(L.polys);
  if (!L._ramp && L.ramp?.length) L._ramp = flatMultiPath(L.ramp);
  const w = DECK.plankM * PX_PER_M, joist = DECK.joistM * PX_PER_M;
  const boards = (path, base) => {
    g.fillStyle = base; g.fill(path, "evenodd");
    g.save(); g.clip(path, "evenodd");
    // en el marco del lote: u a lo largo de la calle, v mar adentro
    g.translate(L.cx, L.cy); g.rotate(L.ang || 0);
    const hu = Math.max(L.x1 - L.x0, L.y1 - L.y0) * 0.6 + 60, hv = hu, n = Math.ceil(hu / w);
    g.fillStyle = C.plankAlt;
    for (let i = -n; i <= n; i++) if (i % 2 === 0) g.fillRect(i * w, -hv, w, hv * 2);
    g.strokeStyle = C.seam; g.lineWidth = 1; g.beginPath();
    for (let i = -n; i <= n; i++) { g.moveTo(i * w, -hv); g.lineTo(i * w, hv); }
    g.stroke();
    g.strokeStyle = C.joist; g.lineWidth = 2; g.beginPath();
    for (let v = -Math.ceil(hv / joist) * joist; v <= hv; v += joist) { g.moveTo(-hu, v); g.lineTo(hu, v); }
    g.stroke();
    g.restore();
  };
  if (L._ramp) boards(L._ramp, C.ramp);
  boards(L._path, C.plank);
}

/** Lo que mide el mosaico de las tablas de cerca, en metros: [a lo ancho de las tablas, a lo largo]. */
export const BOARD_TILE_M = [DECK.structure.boards.n * DECK.plankM / 4, DECK.joistM * 1.5];
/** LAS TABLAS DE CERCA, para la vista 3D (`three/feriaDeck.js`): un mosaico de `BOARD_TILE_M` que calza consigo mismo por los
 *  cuatro lados. `w`, `h`: su tamaño en píxeles. Cada tabla lleva su tono, sus vetas, a veces un nudo, y se corta en su sitio. */
export function paintBoardTile(g, w, h, C) {
  const S = DECK.structure, B = S.boards, [WM, LM] = BOARD_TILE_M, b = WM / B.n;
  g.save(); g.scale(w / WM, h / LM);
  for (let i = 0; i < B.n; i++) {
    const x = i * b, r = (q) => hash01(i * 12.7 + q * 3.31), cut = r(1) * LM;
    g.fillStyle = mixColor(i & 1 ? C.plankAlt : C.plank, C.edge, r(2) * S.jitterK); g.fillRect(x, 0, b, LM);
    g.save(); g.beginPath(); g.rect(x, 0, b, LM); g.clip();
    // las vetas ondulan con vueltas enteras de la tabla, para que el mosaico empalme
    g.lineWidth = B.streakM;
    for (let q = 0; q < B.streaks; q++) {
      const at = x + b * r(10 + q), amp = b * 0.05 * r(40 + q), turns = 1 + Math.floor(3 * r(70 + q)), ph = TAU * r(100 + q);
      g.strokeStyle = q % 3 ? B.dark : B.light; g.beginPath();
      for (let k = 0; k <= 48; k++) g.lineTo(at + amp * Math.sin(ph + TAU * turns * k / 48), LM * k / 48);
      g.stroke();
    }
    if (r(3) < B.knotK) {
      const kx = x + b * (0.3 + 0.4 * r(4)), ky = LM * (0.1 + 0.8 * r(5));
      g.fillStyle = B.knot; g.beginPath(); g.ellipse(kx, ky, B.knotM * 0.55, B.knotM, 0, 0, TAU); g.fill();
      g.strokeStyle = B.dark;
      for (const e of [1.5, 2.1]) { g.beginPath(); g.ellipse(kx, ky, B.knotM * 0.55 * e, B.knotM * e * 1.3, 0, 0, TAU); g.stroke(); }
    }
    g.restore();
    g.fillStyle = C.seam; g.fillRect(x, 0, B.seamM / 2, LM); g.fillRect(x + b - B.seamM / 2, 0, B.seamM / 2, LM);
    g.fillRect(x, cut - B.seamM / 2, b, B.seamM);
    g.fillStyle = S.nail;
    for (const e of [-0.12, 0.12]) for (const f of [0.25, 0.75]) { g.beginPath(); g.arc(x + f * b, (cut + e + LM) % LM, B.nailM / 2, 0, TAU); g.fill(); }
  }
  g.restore();
}

/** EL CANTO EN EL LIENZO: baja `sides.depthM` con el pinhole de la casa y se ve sólo donde la cámara lo deja ver. */
function drawSides(L, C, sh) {
  const cam = state.cam, S3 = DECK.sides, H = S3.depthM, down = (x, y, z = H) => liftPoint(cam, x, y, -z), sun = sunShadow(1);
  for (const ring of L.polys) {
    const n = ring.length / 2, lit = new Set(facingEdgesOf(ring, sun.dx, sun.dy));
    if (ring === L.polys[0]) for (const [ax, ay, bx, by, corner] of rimOf(L)) {
      const quad = (z, ink) => {
        const a = down(ax, ay, z), b = down(bx, by, z);
        ctx.fillStyle = ink; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(b[0], b[1]); ctx.lineTo(a[0], a[1]); ctx.closePath(); ctx.fill();
      };
      const on = lit.has(corner);
      quad(H, mixColor(C.fascia, on ? S3.lit : S3.dark, on ? S3.litK : S3.darkK));
      quad(S3.beamM, C.edge);
    }
    const rad = DECK.pilePx, step = DECK.pileM * PX_PER_M;
    for (let i = 0; i < n; i++) {
      const ax = ring[i * 2], ay = ring[i * 2 + 1], bx = ring[((i + 1) % n) * 2], by = ring[((i + 1) % n) * 2 + 1], k = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / step));
      for (let j = 0; j < k; j++) {
        const x = ax + (bx - ax) * j / k, y = ay + (by - ay) * j / k, foot = down(x, y);
        castShadow(ctx, () => ctx.fill(sweptDisc(new Path2D(), foot[0], foot[1], rad * 0.8, sh.dx * 0.25, sh.dy * 0.25)));
        ctx.strokeStyle = DECK.pile; ctx.lineWidth = rad * 1.4; ctx.lineCap = "butt";
        ctx.beginPath(); ctx.moveTo(foot[0], foot[1]); ctx.lineTo(x, y); ctx.stroke();
      }
    }
  }
}
/** Las aristas de un anillo plano cuya normal exterior mira hacia (vx, vy) — al sol. */
function facingEdgesOf(ring, vx, vy) {
  let a = 0; const n = ring.length;
  for (let i = 0; i < n; i += 2) { const j = (i + 2) % n; a += ring[i] * ring[j + 1] - ring[j] * ring[i + 1]; }
  const sgn = a >= 0 ? 1 : -1, out = [];
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n, ex = ring[j] - ring[i], ey = ring[j + 1] - ring[i + 1];
    if (ey * sgn * vx - ex * sgn * vy < 0) out.push(i);
  }
  return out;
}

/** El tablado con su canto y su baranda, antes de todo lo que se para encima. */
export function drawFeriaDeck(view) {
  for (const L of W.FERIA || []) {
    if (!L.polys?.length) continue;
    L._aabb ??= { x0: L.x0, y0: L.y0, x1: L.x1, y1: L.y1 };
    if (!aabbInView(L._aabb, view, 60)) continue;
    const C = deckColors(), SK = sinkAt(L.cx, L.cy), mixed = isMixedFrame();
    if (SK?.fixedRig) giveDeck3d(L, SK);
    // la textura del suelo de cerca no lleva tablado: arriba va el piso de verdad
    if (sink3d()) continue;
    const sh = sunShadow(DECK.heightM);
    if (!L._path) L._path = flatMultiPath(L.polys);
    // ESTÁ EN EL AIRE: la sombra cae al paseo, con el sol y con su altura
    castShadow(ctx, () => { ctx.translate(sh.dx, sh.dy); ctx.fill(L._path, "evenodd"); });
    ctx.save();
    if (mixed) {
      // en el mundo mixto lo que se para encima sale de una escena donde el piso SÍ está a `riseM`: las tablas del lienzo se
      // corren lo mismo —un plano más alto visto a plomo es el mismo plano agrandado desde el centro de la vista—
      const { x, y } = state.cam, up = deckLevel(L) - W.groundZAt(x, y), k = 1 + up / (mapEye().h - up);
      ctx.translate(x, y); ctx.scale(k, k); ctx.translate(-x, -y);
    } else drawSides(L, C, sh);
    paintPlanks(ctx, L, C);
    coverShadow(ctx, () => { ctx.fill(L._path, "evenodd"); if (L._ramp) ctx.fill(L._ramp); });   // lo de abajo del tablado no se ve por encima
    ctx.strokeStyle = C.fascia; ctx.lineWidth = DECK.fasciaPx; ctx.lineJoin = "round"; ctx.beginPath();
    for (const [ax, ay, bx, by] of rimOf(L)) { ctx.moveTo(ax, ay); ctx.lineTo(bx, by); }
    ctx.stroke();
    ctx.restore();
    if (SK) continue;
    // en 2D la misma baranda, parada en el plano de la pantalla
    const R = makeRig(ctx, L.cx, L.cy, 0, PX_PER_M, state.cam, "cam", RAIL_SHADE, 0);
    railForm(R, L, C, 0, false); R.flush();
  }
}
const RAIL_SHADE = DECK.sign.shade;

/** Los bombillos de la baranda prendidos, en el pase de la noche del lienzo (en 3D son lentes de verdad). */
export function railGlow(L, view, toScreen, zoom) {
  if (!L._aabb || !aabbInView(L._aabb, view, 60)) return;
  const V = DECK.rail3d;
  for (const b of railBulbs(L)) {
    if (b.x < view.x0 || b.x > view.x1 || b.y < view.y0 || b.y > view.y1) continue;
    const o = parallaxOffset(state.cam, b.x, b.y, V.heightM + V.bulbUpM, PX_PER_M), [x, y] = toScreen(b.x + o.dx, b.y + o.dy), r = Math.max(1.2, LIGHTING.bulbPx * zoom);
    for (const [k, ink] of [[3.2, LIGHTING.bulbGlow], [1, LIGHTING.bulbCore]]) { ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(x, y, r * k, 0, TAU); ctx.fill(); }
  }
}

