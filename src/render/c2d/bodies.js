// LOS CUERPOS 2.5D — el pintor de todo lo que se levanta «como los edificios nuevos».
//
// Un cuerpo es una pila de bloques ya llevados a píxeles de mundo
// (`bodyGeometry.js → buildBody`): cada uno una huella que sube de `z0` a `z1`
// metros, con su tapa, sus paredes, bandas, ventanas, vanos y techo. Se
// levanta con el MISMO pinhole que los edificios del mundo (`depth.js`), y
// todos los bloques de un cuerpo comparten UN vector —el del cuerpo entero—
// o cada uno se inclinaría por su lado.
//
// Nació en `centro.js` para el centro cívico; vive aparte desde que la
// Capitanía, los quioscos y los cañones se pintan igual. Dos cosas que hace:
//
// * UNA COLA POR CUADRO. Quien quiera un cuerpo lo ENCOLA (`queueBody`) en su
//   pasada —el suelo, los hitos— y `flushBodies` los pinta todos juntos
//   DESPUÉS de la gente y el tráfico: la tapa se corre alejándose de la
//   cámara y tapa lo que camina detrás. Pintado en la pasada de hitos, un
//   peatón salía parado en el techo de un quiosco.
// * PRIMERO TODAS LAS SOMBRAS, DESPUÉS TODOS LOS CUERPOS, de lejos a cerca:
//   ninguna sombra cae encima de otro cuerpo.
//
// Las tintas son llaves de `materials.json → centro.inks` (la paleta de todos
// los cuerpos); una llave `$x` la pone quien encola (el color de cada quiosco).
import { WORLD2D as W } from "../../world2d/index.js";
import { ctx, flatPath, hash01, label, lastT, mixColor, withCanvasContext } from "./gfx.js";
import { castShadow, keepOff, shadowGroup, sunShadow } from "./shadows.js";
import { facingEdges, parallaxOffset } from "./depth.js";
import { alongWall, buildBody, grilleStrips, openingOutline } from "./bodyGeometry.js";
import { paintAt } from "./shapes.js";
import { state } from "../../game/state.js";
import { nightLevel } from "../../game/daynight.js";
import { sink3d, sinkAt, bodyPoint, claimHere } from "../sink3d.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import EFFECTS from "../../assets/effects.json" with { type: "json" };

const M = MATERIALS.centro;
const INK = M.inks;
let VARS = null;   // las tintas `$x` del cuerpo que se está pintando
// CUÁNTO SE CORRE UN PUNTO (x, y) A `z` METROS — `off(x, y, z)` → [dx, dy]. Sin `perspective` en la
// receta es el MISMO vector para todo el cuerpo (el de su centro), que es lo de siempre; con él, cada
// punto se corre según dónde ESTÁ. A una altura dada el pinhole es una escala alrededor de la cámara,
// así que un cuerpo grande —la UTN mide 75 m— deja de inclinarse entero hacia donde mira su centro: de
// costado, la fachada se hundía hacia el fondo porque se corría como si estuviera en medio de la cuadra.
let OFF = (x, y, z) => [0, 0];
const PAR = EFFECTS.parallax;
const ink = (key) => (key && key[0] === "$" ? VARS && VARS[key.slice(1)] : INK[key]) || M.missing;

// ───────────────────────────── las estructuras ─────────────────────────────
// una pared: el tramo [f0, f1] de la arista `i`, levantado de za a zb
function wallQuad(T, i, f0, f1, za, zb, path = ctx) {
  const pts = T.pts, j = (i + 2) % pts.length;
  const px = pts[i], py = pts[i + 1], ex = pts[j] - px, ey = pts[j + 1] - py;
  const x0 = px + ex * f0, y0 = py + ey * f0, x1 = px + ex * f1, y1 = py + ey * f1;
  const A0 = TP(T, x0, y0, za), A1 = TP(T, x1, y1, za), B0 = TP(T, x0, y0, zb), B1 = TP(T, x1, y1, zb);
  const a0 = OFF(A0[0], A0[1], za), a1 = OFF(A1[0], A1[1], za), b0 = OFF(B0[0], B0[1], zb), b1 = OFF(B1[0], B1[1], zb);
  path.moveTo(A0[0] + a0[0], A0[1] + a0[1]);
  path.lineTo(A1[0] + a1[0], A1[1] + a1[1]);
  path.lineTo(B1[0] + b1[0], B1[1] + b1[1]);
  path.lineTo(B0[0] + b0[0], B0[1] + b0[1]);
  path.closePath();
}
// UN CUERPO QUE SE ANGOSTA (`taper`, la fracción de su huella que queda arriba): el punto (x, y) de la
// huella, a `z` metros, corrido hacia el centro — el obelisco de piedra, el pedestal en talud de un busto
function TP(T, x, y, z) {
  if (!T.taper || T.taper === 1) return [x, y];
  const c = T._c || (T._c = polyCenter(T.pts)), k = 1 + (T.taper - 1) * Math.max(0, Math.min(1, (z - T.z0) / ((T.z1 - T.z0) || 1)));
  return [c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k];
}
const shade = (color, lit) => (lit ? mixColor(color, M.wall.lit, M.wall.litMix) : mixColor(color, M.wall.dark, M.wall.darkMix));

// un punto de la pared `i`: `f` a lo largo de la arista (0…1) y `z` metros de alto, ya corrido por el pinhole
function wallPt(T, i, f, z, inset = 0) {
  const pts = T.pts, j = (i + 2) % pts.length;
  const dx = pts[j] - pts[i], dy = pts[j + 1] - pts[i + 1], d = inset / (Math.hypot(dx, dy) || 1);
  const [x, y] = TP(T, pts[i] + dx * f - dy * d, pts[i + 1] + dy * f + dx * d, z);
  const [ox, oy] = OFF(x, y, z);
  return [x + ox, y + oy];
}

function trace(path, points) {
  path.moveTo(...points[0]);
  for (let k = 1; k < points.length; k++) path.lineTo(...points[k]);
  path.closePath();
}

function openingPoints(T, i, op, lenM, grow = 0, inset = 0) {
  return openingOutline(op, lenM, 0, grow, 14).map(([u, z]) => wallPt(T, i, u / lenM, z, inset));
}

function openingPath(T, i, op, lenM, grow, path = ctx) {
  trace(path, openingPoints(T, i, op, lenM, grow));
}

function paintOpenGate(T, i, op, lenM, lit, ppm) {
  const inset = (T.hollow.wallM ?? M.detail3d.hollowWallM) * ppm;
  const front = openingPoints(T, i, op, lenM), back = openingPoints(T, i, op, lenM, 0, inset);
  ctx.save();
  ctx.beginPath(); trace(ctx, front); ctx.clip();
  for (let k = 0; k < front.length; k++) {
    const j = (k + 1) % front.length;
    ctx.fillStyle = shade(ink(T.wall), lit && k === 0);
    ctx.beginPath(); trace(ctx, [front[k], front[j], back[j], back[k]]); ctx.fill();
  }
  if (op.grille) {
    ctx.fillStyle = ink(op.grille.ink);
    // El hierro conserva una lectura mínima en la vista cenital a escala de juego.
    const bar = Math.max(0.075, op.grille.barM ?? M.detail3d.grilleBarM);
    grilleStrips(op, lenM, bar, (a, b, z0, z1) => {
      const point = (u, z) => wallPt(T, i, u / lenM, z, inset / 2);
      ctx.beginPath(); trace(ctx, [point(a, z0), point(b, z0), point(b, z1), point(a, z1)]); ctx.fill();
    });
  }
  ctx.restore();
}

// LA CORTINA QUE SE ENROLLA CON EL DÍA (`tiers[].roll`: {slat}): un bloque delgado —la cortina del
// frente de una bahía, sus rejas a los lados— que de día está ENROLLADO arriba, en su caja, y de noche
// baja hasta el piso; al atardecer baja y al amanecer sube, siguiendo el MISMO continuo del cielo que apaga
// las sombras y prende las lámparas (`nightLevel`), así que no hay un segundo reloj que se le desfase al
// cielo. Abierta, lo de adentro se ve —en la ACON, la isla con sus bombas—, que es la diferencia con
// pintarla como un vano oscuro. `M.roll.band` dice en qué tramo de ese continuo se mueve: entero tardaría
// un minuto —hora y media de juego—, y una cortina baja de un tirón. Sin ciclo del día (una etapa con su
// clima fijo) sigue al clima: de noche cerrada, si no abierta.
function rolledDown() {
  const [a, b] = M.roll.band, x = Math.max(0, Math.min(1, (nightLevel() - a) / (b - a)));
  return x * x * (3 - 2 * x);
}

function capPath(T, z) {
  const p = new Path2D(), pts = T.pts;
  for (let i = 0; i < pts.length; i += 2) {
    const [x, y] = TP(T, pts[i], pts[i + 1], z), o = OFF(x, y, z);
    if (i) p.lineTo(x + o[0], y + o[1]); else p.moveTo(x + o[0], y + o[1]);
  }
  p.closePath();
  return p;
}

// EL ESTAMPADO: un cartel pintado en la pared `i`, del zócalo al alero. Sus partes vienen del hito
// (`VARS._decal`: `parts` en su propio marco `box` [x, y, ancho, alto]) y se llevan a la pared con una
// afín: el ancho del cartel a lo largo de la arista, su alto de la tapa al pie. Una pared que en la
// pantalla mide menos de `decalMinPx` no lo lleva: sería una raya de colores.
// Un cuerpo puede llevar MÁS DE UN cartel: el bloque nombra el suyo con `decal.key` y el cartel sale de
// `VARS._decal_<key>` (la losa de la bahía de la ACON dice BOMBA ACON S.A. en su canto de Calle 4); sin llave, `VARS._decal`.
const decalOf = (T) => VARS && (T.decal.key ? VARS[`_decal_${T.decal.key}`] : VARS._decal);
function paintDecal(T, i, lo, hi, lit) {
  const D = decalOf(T), [bx, by, bw, bh] = D.box, pts = T.pts, j = (i + 2) % pts.length;
  let ex = pts[j] - pts[i], ey = pts[j + 1] - pts[i + 1];
  const hx = hi[0] - lo[0], hy = hi[1] - lo[1];
  if (Math.hypot(hx, hy) < M.decalMinPx) return;
  // EL CARTEL SE LEE DE IZQUIERDA A DERECHA MIRANDO LA CARA DESDE AFUERA, y eso no depende del sentido en que se
  // recorre la huella: la pared se ve tendida, del pie (`lo`) a la tapa (`hi`), y el ancho del cartel tiene que
  // girar hacia el pie como el x de un texto gira hacia su y. Si no, se arranca de la otra punta. Bajando la
  // cámara (`?camaraBaja=`) el nombre de la Municipalidad salía en espejo
  let x0 = pts[i], y0 = pts[i + 1];
  if (ex * (-hy) - ey * (-hx) < 0) { x0 = pts[j]; y0 = pts[j + 1]; ex = -ex; ey = -ey; }
  const m = M.decalMargin;   // el cartel no toca las esquinas ni el zócalo
  const ox = x0 + ex * m + lo[0] + hx * (1 - m), oy = y0 + ey * m + lo[1] + hy * (1 - m);
  const ux = ex * (1 - 2 * m) / bw, uy = ey * (1 - 2 * m) / bw;            // una unidad del cartel a lo ancho
  const vx = -hx * (1 - 2 * m) / bh, vy = -hy * (1 - 2 * m) / bh;          // …y a lo alto (+y del cartel = hacia el pie)
  ctx.save();
  ctx.transform(ux, uy, vx, vy, ox - ux * bx - vx * by, oy - uy * bx - vy * by);
  ctx.fillStyle = D.bg; ctx.fillRect(bx, by, bw, bh);
  paintAt(D.parts, 0, 0, { g: ctx });
  if (!lit) { ctx.fillStyle = M.decalShade; ctx.fillRect(bx, by, bw, bh); }
  ctx.restore();
}

// EL MOSAICO ANTIGUO sobre una tapa: losetas de cemento de `everyM` alineadas con la PRIMERA arista
// de la huella (la del marco del lugar), cada una con su fondo, su rombo y su centro, y un cuadro sí
// y otro no con las tintas cambiadas — el piso de las iglesias viejas. `inks`: [fondo, rombo,
// centro, fondo alterno]. Se pinta en tres trazos por tinta, no por loseta.
function paintMosaic(T, cap, o, ppm) {
  const { everyM, inks } = T.mosaic, s = everyM * ppm;
  if (!(s > 1.2)) return;
  // LAS LOSETAS SE ARMAN UNA VEZ. La tapa sólo se TRASLADA con la cámara (`o`, su corrimiento a esa
  // altura), así que el mosaico entero es el mismo dibujo corrido: se arma sin corrimiento, se guarda
  // en la huella y cada cuadro se pinta bajo un `translate`. Armarlo por cuadro eran cientos de
  // losetas recalculadas en el piso de cada iglesia vieja a la vista.
  const M2 = T._mosaic && T._mosaic.s === s ? T._mosaic : (T._mosaic = buildMosaic(T.pts, s));
  ctx.save(); ctx.clip(cap); ctx.translate(o[0], o[1]);
  ctx.fillStyle = ink(inks[3] || inks[0]); ctx.fill(M2.alt);
  ctx.fillStyle = ink(inks[1]); ctx.fill(M2.rhomb[0]);
  ctx.fillStyle = ink(inks[0]); ctx.fill(M2.rhomb[1]);
  ctx.fillStyle = ink(inks[2]); ctx.fill(M2.dot);
  ctx.strokeStyle = ink(inks[2]); ctx.globalAlpha = 0.35; ctx.lineWidth = Math.max(0.4, s * 0.05); ctx.stroke(M2.grout);
  ctx.restore();
}

function buildMosaic(pts, s) {
  const n = pts.length;
  let ex = pts[2] - pts[0], ey = pts[3] - pts[1];
  const el = Math.hypot(ex, ey) || 1; ex /= el; ey /= el;
  const nx = -ey, ny = ex, ox = pts[0], oy = pts[1];
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let i = 0; i < n; i += 2) {
    const dx = pts[i] - ox, dy = pts[i + 1] - oy, u = dx * ex + dy * ey, v = dx * nx + dy * ny;
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  const P = (u, v) => [ox + ex * u + nx * v, oy + ey * u + ny * v];
  // sin `closePath`: sólo se rellenan, y en un camino de cientos de losetas el cierre es cuadrático (ver `paintShadow`)
  const quad = (path, pp) => { path.moveTo(pp[0][0], pp[0][1]); for (let k = 1; k < 4; k++) path.lineTo(pp[k][0], pp[k][1]); };
  const alt = new Path2D(), rhomb = [new Path2D(), new Path2D()], dot = new Path2D(), grout = new Path2D();
  for (let i = Math.floor(u0 / s); i * s < u1; i++) for (let j = Math.floor(v0 / s); j * s < v1; j++) {
    const a = i * s, b = j * s, c = (i + j) & 1, m = s / 2;
    if (c) quad(alt, [P(a, b), P(a + s, b), P(a + s, b + s), P(a, b + s)]);
    const r = s * 0.36;
    quad(rhomb[c], [P(a + m, b + m - r), P(a + m + r, b + m), P(a + m, b + m + r), P(a + m - r, b + m)]);
    const q = s * 0.11;
    quad(dot, [P(a + m - q, b + m - q), P(a + m + q, b + m - q), P(a + m + q, b + m + q), P(a + m - q, b + m + q)]);
    grout.moveTo(...P(a, b)); grout.lineTo(...P(a + s, b)); grout.moveTo(...P(a, b)); grout.lineTo(...P(a, b + s));
  }
  return { s, alt, rhomb, dot, grout };
}

// UNA CARA DE TECHO (`facet`): el plano entre sus vértices, cada uno corrido a SU altura. Clara si mira al
// sol, como las caras de un techo con cumbrera; una cara de pared (un hastial) se sombrea como pared.
function paintFacet(T, at, sun) {
  const P = T.facet;
  ctx.beginPath();
  P.forEach(([x, y, z], i) => { const o = OFF(x, y, z); if (i) ctx.lineTo(x + o[0], y + o[1]); else ctx.moveTo(x + o[0], y + o[1]); });
  ctx.closePath();
  // la normal del plano, en planta: hacia dónde baja la cara
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const lit = -(nx * sun.dx + ny * sun.dy) * Math.sign(nz || 1) > 0;
  ctx.fillStyle = T.wallFacet ? shade(ink(T.ink), lit) : mixColor(ink(T.ink2), ink(T.ink), lit ? 1 : 0.15);
  ctx.fill();
  if (!T.noSeam) { ctx.strokeStyle = M.roofSeam; ctx.lineWidth = 0.6; ctx.stroke(); }
  if (T.capText) paintCapText(T);          // el nombre, sobre el último faldón que se pinta
}

// Silueta continua entre dos secciones circulares unidas por sus tangentes.
function roundWallPath([x0, y0, r0], [x1, y1, r1]) {
  const path = new Path2D();
  const dx = x1 - x0, dy = y1 - y0, length = Math.hypot(dx, dy);
  if (length <= Math.abs(r0 - r1)) {
    const larger = r0 >= r1;
    path.arc(larger ? x0 : x1, larger ? y0 : y1, Math.max(r0, r1), 0, Math.PI * 2);
  } else {
    const axis = Math.atan2(dy, dx), a = Math.acos((r0 - r1) / length);
    path.arc(x0, y0, r0, axis + a, axis - a + Math.PI * 2);
    path.arc(x1, y1, r1, axis - a, axis + a);
  }
  path.closePath();
  return path;
}

function paintRoundTier(T, at, sun) {
  const [base, top] = T.round;
  const [cx, cy] = polyCenter(T.pts);
  const ring = (f) => {
    const [dx, dy] = at(T.z0 + (T.z1 - T.z0) * f);
    return [cx + dx, cy + dy, base + (top - base) * f];
  };
  const bottom = ring(0), upper = ring(1);
  const dx = upper[0] - bottom[0], dy = upper[1] - bottom[1];
  const axis = Math.hypot(dx, dy) > 0.1 ? Math.atan2(dy, dx) + Math.PI / 2 : 0;
  let nx = Math.cos(axis), ny = Math.sin(axis);
  if (nx * sun.dx + ny * sun.dy > 0) { nx = -nx; ny = -ny; }
  const paint = (path, inkKey) => {
    const [x, y] = bottom, color = ink(inkKey);
    const gradient = ctx.createLinearGradient(x - nx * base, y - ny * base, x + nx * base, y + ny * base);
    gradient.addColorStop(0, shade(color, false));
    gradient.addColorStop(0.45, color);
    gradient.addColorStop(1, shade(color, true));
    ctx.fillStyle = gradient;
    ctx.fill(path);
  };
  paint(roundWallPath(bottom, upper), T.wall);
  for (const [a, b, inkKey] of T.bands || []) paint(roundWallPath(ring(a), ring(b)), inkKey);
}

function polyCenter(points) {
  let x = 0, y = 0;
  for (let i = 0; i < points.length; i += 2) { x += points[i]; y += points[i + 1]; }
  return [x / (points.length / 2), y / (points.length / 2)];
}

const onWall = (op, i) => op.edge == null || op.edge * 2 === i;
const edgeLength = (pts, i) => {
  const j = (i + 2) % pts.length;
  return Math.hypot(pts[j] - pts[i], pts[j + 1] - pts[i + 1]);
};

function paintWalls(T, vis, sunlit, ppm) {
  const h = T.z1 - T.z0, pts = T.pts, n = pts.length;
  const zAt = (f) => T.z0 + h * f;
  // ---- las paredes que miran a la cámara
  if (h > 0) for (const i of vis) {
    const lit = sunlit.has(i);
    // UNA CARA PUEDE SER DISTINTA DE LAS OTRAS (`faces`, por arista): la fachada de la UTN es azul y
    // blanca, su costado de Calle 3 es de murales y el de atrás concreto pelado. Sin `faces`, igual que siempre.
    const F = T.faces && T.faces[i / 2];
    const wall = F && F.wall ? F.wall : T.wall, bands = F && F.bands ? F.bands : T.bands;
    const mural = wall === "mural";
    const j = (i + 2) % n, lenM = edgeLength(pts, i) / ppm;
    const openings = (T.openings || []).filter((op) => onWall(op, i));
    const through = T.hollow && openings.filter((op) => op.through);
    if (through?.length) {
      const wallPath = new Path2D();
      wallQuad(T, i, 0, 1, T.z0, T.z1, wallPath);
      for (const op of through) openingPath(T, i, op, lenM, 0, wallPath);
      ctx.save(); ctx.clip(wallPath, "evenodd");
    }
    ctx.fillStyle = shade(ink(mural ? "white" : wall), lit);
    ctx.beginPath(); wallQuad(T, i, 0, 1, T.z0, T.z1); ctx.fill();
    for (const [f0, f1, key] of bands || []) {
      ctx.fillStyle = shade(ink(key), lit);
      ctx.beginPath(); wallQuad(T, i, 0, 1, zAt(f0), zAt(f1)); ctx.fill();
    }
    if (T.stones) paintStones(T, i, lit, ppm);
    if (T.roll && T.roll.slat) {
      // las tablillas quedan del tamaño que tienen: se cuentan desde la caja hacia abajo, no se aprietan
      const every = M.roll.slatEveryM, w = M.roll.slatM;
      ctx.fillStyle = shade(ink(T.roll.slat), lit);
      ctx.beginPath();
      for (let z = T.z1 - every; z > T.z0 + w; z -= every) wallQuad(T, i, 0, 1, z - w, z);
      ctx.fill();
    }
    if (mural && lenM > M.mural.minM) {
      // el mural: paños de color a lo largo del muro, estables por posición. Un muro recto se parte
      // en paños; en uno curvo cada tramo del arco ya es un paño.
      const cols = Math.max(1, Math.round(lenM / M.mural.everyM));
      for (let k = 0; k < cols; k++) {
        ctx.fillStyle = M.mural.inks[Math.floor(hash01(pts[i] * 0.31 + pts[i + 1] * 0.17 + k * 7.7) * M.mural.inks.length)];
        ctx.beginPath(); wallQuad(T, i, (k + 0.06) / cols, (k + 0.94) / cols, zAt(0.14), zAt(0.9)); ctx.fill();
      }
    }
    const Wn = F && "windows" in F ? F.windows : T.windows;
    if (Wn && lenM > Wn.wM * 1.6) {
      const cnt = Math.max(1, Math.floor(lenM / Wn.everyM)), hw = Wn.wM / 2 / lenM;
      const za = Wn.z[0], zb = Wn.z[1];
      ctx.fillStyle = shade(ink(Wn.ink), lit);
      ctx.beginPath();
      for (let k = 0; k < cnt; k++) { const c = (k + 0.5) / cnt; wallQuad(T, i, c - hw, c + hw, za, zb); }
      ctx.fill();
    }
    // LAS ALETAS (`fins`): placas de concreto bajo el antepecho, a lo largo de la cara. Desde arriba se les ve el
    // canto, una franja por aleta en la pared; en 3D salen de verdad (`three/bodies.js`)
    const Fn = T.fins;
    if (Fn && Fn.edges.includes(i / 2)) {
      ctx.fillStyle = shade(ink(Fn.ink), lit);
      ctx.beginPath();
      for (const f of alongWall(lenM, Fn.everyM, Fn.wM, Fn.marginM || 0)) wallQuad(T, i, f[0], f[1], Fn.z[0], Fn.z[1]);
      ctx.fill();
    }
    if (T.decal && decalOf(T) && T.decal.edges.includes(i / 2)) {
      const mx = (pts[i] + pts[j]) / 2, my = (pts[i + 1] + pts[j + 1]) / 2;
      paintDecal(T, i, OFF(mx, my, T.z0), OFF(mx, my, T.z1), lit);
    }
    for (const op of openings) {
      // `rim`: [tinta, metros] — el marco que rodea el vano (el cerco blanco de un óculo ciego), el mismo
      // contorno crecido, pintado antes
      if (op.rim) { ctx.fillStyle = shade(ink(op.rim[0]), lit); ctx.beginPath(); openingPath(T, i, op, lenM, op.rim[1]); ctx.fill(); }
      // `frames`: los marcos escalonados, el de más afuera primero (en 3D cada uno sale un poco más)
      if (op.frames) for (const fr of [...op.frames].sort((a, b) => b[1] - a[1])) {
        ctx.fillStyle = shade(ink(fr[0]), lit); ctx.beginPath(); openingPath(T, i, op, lenM, fr[1]); ctx.fill();
      }
      if (!T.hollow || !op.through) {
        ctx.fillStyle = shade(ink(op.ink), lit);
        ctx.beginPath(); openingPath(T, i, op, lenM, 0); ctx.fill();
      }
      // `cornice`: la moldura que vuela sobre el dintel
      const Cn = op.cornice;
      if (Cn && lenM > 0) {
        const g = (Cn.growM ?? 0.2) / lenM, za = op.z[1] + (Cn.gapM ?? 0.1);
        ctx.fillStyle = shade(ink(Cn.ink), lit); ctx.beginPath(); wallQuad(T, i, op.f[0] - g, op.f[1] + g, za, za + (Cn.hM ?? 0.2)); ctx.fill();
      }
    }
    if (through?.length) {
      ctx.restore();
      for (const op of through) paintOpenGate(T, i, op, lenM, lit, ppm);
    }
  }
}

function paintTier(T, at, vis, sunlit, sun, ppm, paintInterior = null) {
  if (T.facet) { paintFacet(T, at, sun); return; }
  if (T.sculpt) { paintSculpt(T, sun); return; }
  if (T.round) {
    paintRoundTier(T, at, sun);
    if (T.roof?.kind === "dome") paintDome(T, T.roof, at);
    return;
  }
  const o1 = at(T.z1), pts = T.pts, n = pts.length;
  if (T.hollow && vis.length) {
    const openings = new Path2D();
    for (const i of vis) {
      const lenM = edgeLength(pts, i) / ppm;
      for (const op of T.openings || []) if (op.through && onWall(op, i)) openingPath(T, i, op, lenM, 0, openings);
    }
    // El piso y las caras del fondo se ven por los vanos del frente.
    ctx.save(); ctx.clip(openings);
    ctx.fillStyle = ink(T.wall); ctx.fill(capPath(T, T.z0));
    const far = Array.from({ length: n / 2 }, (_, k) => k * 2).filter((i) => !vis.includes(i));
    paintWalls(T, far, sunlit, ppm);
    paintInterior?.();
    ctx.restore();
  }
  paintWalls(T, vis, sunlit, ppm);
  // ---- la tapa
  const cap = capPath(T, T.z1);
  ctx.fillStyle = ink(T.cap); ctx.fill(cap);
  if (T.stains) {
    // el concreto manchado: unas cuantas manchas, quietas, recortadas a la tapa
    ctx.save(); ctx.clip(cap);
    ctx.fillStyle = ink(T.stains);
    let cx = 0, cy = 0, r = 0;
    for (let i = 0; i < n; i += 2) { cx += pts[i] / (n / 2); cy += pts[i + 1] / (n / 2); }
    for (let i = 0; i < n; i += 2) r = Math.max(r, Math.hypot(pts[i] - cx, pts[i + 1] - cy));
    for (let k = 0; k < 9; k++) {
      const a = hash01(cx * 0.13 + k * 3.1) * 6.283, d = hash01(cy * 0.11 + k * 5.3) * r * 0.95;
      const rr = r * (0.05 + hash01(k * 9.7 + cx) * 0.07);
      ctx.beginPath(); ctx.ellipse(cx + o1[0] + Math.cos(a) * d, cy + o1[1] + Math.sin(a) * d, rr, rr * 0.62, a * 2.3, 0, 6.283); ctx.fill();
    }
    ctx.restore();
  }
  if (T.mosaic) paintMosaic(T, cap, o1, ppm);
  if (T.capText) paintCapText(T);
  if (T.edge) { ctx.strokeStyle = ink(T.edge); ctx.lineWidth = 1; ctx.stroke(cap); }
  if (T.parapet) {
    // las almenas: el pretil, con sus dientes
    ctx.strokeStyle = ink(T.parapet); ctx.lineWidth = M.parapet.width;
    ctx.setLineDash(M.parapet.dash); ctx.lineCap = "butt"; ctx.stroke(cap); ctx.setLineDash([]);
    ctx.lineWidth = 0.7; ctx.stroke(cap);
  }
  const R = T.roof;
  if (R && R.kind === "dome") paintDome(T, R, at);
  else if (R && R.ridge) paintRidgeRoof(T, R, at, sun, sunlit);
  if (T.truss) paintTruss(T, at);
  if (T.railing) paintRailing(T);
}

// LA PIEDRA (`stones`): la mampostería de colores del obelisco, en las paredes que miran a la cámara — la misma
// cuenta que `three/bodies.js → paintStones`, a la medida de lo que se alcanza a ver desde arriba
function paintStones(T, i, lit, ppm) {
  const S = T.stones, pts = T.pts, j = (i + 2) % pts.length;
  const lenM = Math.hypot(pts[j] - pts[i], pts[j + 1] - pts[i + 1]) / ppm, h = T.z1 - T.z0, size = S.sizeM || 0.35;
  const rows = Math.max(1, Math.round(h / size)), seed = pts[i] * 0.13 + pts[i + 1] * 0.07 + i / 2;
  for (let r = 0; r < rows; r++) {
    const cols = Math.max(1, Math.round(lenM / size)), shift = (r % 2) * 0.5;
    for (let k = -1; k < cols; k++) {
      const hh = hash01(seed * 0.37 + r * 7.31 + k * 3.17);
      const fa = Math.max(0, (k + shift + hh * 0.18) / cols), fb = Math.min(1, (k + 1 + shift - 0.08 + hh * 0.12) / cols);
      if (fb - fa < 0.02) continue;
      ctx.fillStyle = shade(ink(S.inks[Math.floor(hash01(seed + r * 13.7 + k * 5.9) * S.inks.length)]), lit);
      ctx.beginPath(); wallQuad(T, i, fa, fb, T.z0 + h * (r + 0.1) / rows, T.z0 + h * (r + 0.92) / rows); ctx.fill();
    }
  }
}

// LA BARANDA de un balcón (`railing`): el pasamanos —la tapa repetida a su alto— y un poste cada tanto
function paintRailing(T) {
  const R = T.railing, z = T.z1 + (R.hM ?? 1), pts = T.pts, n = pts.length;
  ctx.strokeStyle = ink(R.ink); ctx.lineWidth = 0.8; ctx.lineCap = "round";
  ctx.stroke(capPath(T, z));
  ctx.beginPath();
  for (let i = 0; i < n; i += 4) {
    const [x, y] = TP(T, pts[i], pts[i + 1], T.z1), a = OFF(x, y, T.z1), b = OFF(x, y, z);
    ctx.moveTo(x + a[0], y + a[1]); ctx.lineTo(x + b[0], y + b[1]);
  }
  ctx.stroke();
}

// UNA ESCULTURA DESDE ARRIBA (`sculpt`): en 3D tiene su forma (`three/sculpture.js`); en el lienzo se ve lo que
// se ve desde un dron alto — un busto son sus hombros y su cabeza, un paño o una corona su anillo
function paintSculpt(T, sun) {
  const S = T.sculpt, H = T.z1 - T.z0, ppm = W.PX_PER_M, ca = Math.cos(S.ang), sa = Math.sin(S.ang);
  const at = (z) => OFF(S.x, S.y, T.z0 + z), color = ink(S.ink || T.wall);
  if (S.kind === "bust") {
    const o = at(H * 0.4), oh = at(H * 0.86);
    ctx.fillStyle = shade(color, false);
    ctx.beginPath(); ctx.ellipse(S.x + o[0], S.y + o[1], S.w / 2 * ppm, S.d / 2 * ppm, S.ang + Math.PI / 2, 0, 6.283); ctx.fill();
    // la cabeza, corrida un poco al frente, con su lado de sol
    const hx = S.x + oh[0] + ca * 0.03 * H * ppm, hy = S.y + oh[1] + sa * 0.03 * H * ppm, r = 0.2 * H * ppm;
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(hx, hy, r, 0, 6.283); ctx.fill();
    ctx.fillStyle = shade(color, true); ctx.beginPath(); ctx.arc(hx - sun.dx * 0.12, hy - sun.dy * 0.12, r * 0.55, 0, 6.283); ctx.fill();
    return;
  }
  const o = at(H);
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(S.x + o[0], S.y + o[1], S.w / 2 * ppm, 0, 6.283); ctx.fill();
}

// EL NOMBRE PINTADO SOBRE EL TECHO (`capText`: {lines, atM, heightM, ink, maxWM?, weight?, rotDeg?, zM?}), sin píldora —
// como el del DJ sobre su dosel (`feriaRigs.js → stage`)—. Una tapa plana con el pinhole es la huella
// ESCALADA alrededor de la cámara (1 + z/H), así que las letras van al punto ya corrido y con esa misma
// escala; sin perspectiva el corrimiento es parejo y la escala 1. `maxWM`: lo más ancho que puede ir la
// línea más larga, en metros —si no cabe, se achica todo el bloque—. Sobre un faldón (`facet`) va a `zM`, la
// altura a la que se lee el nombre en ese techo inclinado.
function paintCapText(T) {
  const C = T.capText, z = C.zM ?? T.z1, o = OFF(C.x, C.y, z), d = OFF(C.x + 100, C.y, z), s = 1 + (d[0] - o[0]) / 100;
  const hPx = C.heightM * C.ppm, D = M.capText;
  ctx.save();
  ctx.translate(C.x + o[0], C.y + o[1]); ctx.rotate(C.ang); ctx.scale(s, s);
  ctx.font = `${C.weight || D.weight} ${hPx.toFixed(2)}px ${D.family}`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = ink(C.ink);
  if (C.maxWM) {
    const w = Math.max(...C.lines.map((l) => ctx.measureText(l).width));
    if (w > C.maxWM * C.ppm) { const k = C.maxWM * C.ppm / w; ctx.scale(k, k); }
  }
  const gap = (C.lineK || D.lineK) * hPx;
  C.lines.forEach((l, i) => ctx.fillText(l, 0, (i - (C.lines.length - 1) / 2) * gap));
  ctx.restore();
}

// Perfil de una cúpula redonda con el mismo desplazamiento que su eje.
export function domeOutline(x, y, radius, dx, dy) {
  const path = new Path2D(), angle = Math.atan2(dy, dx);
  path.ellipse(x, y, Math.hypot(radius, dx, dy), radius, angle, -Math.PI / 2, Math.PI / 2);
  path.ellipse(x, y, radius, radius, angle, Math.PI / 2, 3 * Math.PI / 2);
  path.closePath();
  return path;
}

// La cúpula sigue el mismo desplazamiento que su alero y su ápice.
function paintDome(T, R, at) {
  const pts = T.pts, n = pts.length, rings = 4;
  const [cx, cy] = polyCenter(pts);
  if (R.smoothRadius) {
    const [ex, ey] = at(T.z1), [tx, ty] = at(T.z1 + R.rise);
    const x = cx + ex, y = cy + ey, r = R.smoothRadius;
    const dx = tx - ex, dy = ty - ey;
    const glow = ctx.createRadialGradient(x + dx * 0.45, y + dy * 0.45, 0,
      x, y, Math.hypot(r, dx, dy));
    glow.addColorStop(0, ink(R.ink));
    glow.addColorStop(0.5, mixColor(ink(R.ink), ink(R.ink2), 0.25));
    glow.addColorStop(1, ink(R.ink2));
    ctx.fillStyle = glow;
    ctx.fill(domeOutline(x, y, r, dx, dy));
    return;
  }
  for (let k = 0; k <= rings; k++) {
    const a = (k / (rings + 1)) * Math.PI / 2, s = Math.cos(a), o = at(T.z1 + R.rise * Math.sin(a));
    ctx.fillStyle = mixColor(ink(R.ink), ink(R.ink2), k / rings);
    ctx.beginPath();
    for (let i = 0; i < n; i += 2) {
      const x = cx + (pts[i] - cx) * s + o[0], y = cy + (pts[i + 1] - cy) * s + o[1];
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.closePath(); ctx.fill();
  }
  const top = at(T.z1 + R.rise);
  ctx.fillStyle = ink(R.ink); ctx.beginPath(); ctx.arc(cx + top[0], cy + top[1], 1.1, 0, 6.283); ctx.fill();
}

// un techo con cumbrera (dos aguas, cuatro aguas, pirámide, medio cono): cada
// arista del alero sube a la punta de cumbrera que le queda más cerca
function paintRidgeRoof(T, R, at, sun, sunlit) {
  const pts = T.pts, n = pts.length, zt = T.z1 + R.rise;
  const [ax, ay, bx, by] = R.ridge, apex = ax === bx && ay === by;
  const end = (x, y) => (apex || Math.hypot(x - ax, y - ay) <= Math.hypot(x - bx, y - by) ? 0 : 1);
  const ta = OFF(ax, ay, zt), tb = OFF(bx, by, zt);
  const rx = [ax + ta[0], bx + tb[0]], ry = [ay + ta[1], by + tb[1]];
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n, px = pts[i], py = pts[i + 1], qx = pts[j], qy = pts[j + 1];
    // el alero de esta arista: su corrimiento en cada punta (iguales sin `perspective`); a lo largo, lineal
    const ep = OFF(px, py, T.z1), eq = OFF(qx, qy, T.z1);
    const eave = [ep[0], ep[1]], eAt = (f) => [px + (qx - px) * f + ep[0] + (eq[0] - ep[0]) * f, py + (qy - py) * f + ep[1] + (eq[1] - ep[1]) * f];
    const ea = end(px, py), eb = end(qx, qy), tri = ea === eb;
    // la cara: clara si le da el sol. Un hastial (la cara triangular de un dos aguas) es pared.
    // Un techo a un agua tiene dos: los triángulos de sus puntas y la pared alta que corre bajo su cumbrera.
    const under = R.kind === "shed" && !tri && Math.min(Math.hypot(px - ax, py - ay), Math.hypot(px - bx, py - by)) < 0.5
      && Math.min(Math.hypot(qx - ax, qy - ay), Math.hypot(qx - bx, qy - by)) < 0.5;
    const gableEnd = (tri && !apex && (R.kind === "gable" || R.kind === "shed")) || under;
    // una lona a rayas no tiene «cara clara de otro color»: las dos caras son la lona, con su luz o su sombra
    ctx.fillStyle = gableEnd ? shade(ink(T.wall), sunlit.has(i)) : R.stripes ? shade(ink(R.ink), sunlit.has(i)) : mixColor(ink(R.ink2), ink(R.ink), sunlit.has(i) ? 1 : 0.15);
    ctx.beginPath();
    ctx.moveTo(px + ep[0], py + ep[1]); ctx.lineTo(qx + eq[0], qy + eq[1]);
    ctx.lineTo(rx[eb], ry[eb]);
    if (!tri) ctx.lineTo(rx[ea], ry[ea]);
    ctx.closePath(); ctx.fill();
    if (R.stripes && !tri) {
      // el toldo a rayas: bandas que van del alero a la cumbrera, una sí y una no en la segunda tinta
      const n = R.stripes, lit = sunlit.has(i);
      ctx.fillStyle = shade(ink(R.ink2), lit);
      ctx.beginPath();
      for (let k = 1; k < n; k += 2) {
        const f0 = k / n, f1 = (k + 1) / n;
        ctx.moveTo(...eAt(f0));
        ctx.lineTo(...eAt(f1));
        ctx.lineTo(rx[ea] + (rx[eb] - rx[ea]) * f1, ry[ea] + (ry[eb] - ry[ea]) * f1);
        ctx.lineTo(rx[ea] + (rx[eb] - rx[ea]) * f0, ry[ea] + (ry[eb] - ry[ea]) * f0);
        ctx.closePath();
      }
      ctx.fill();
    }
    // EL ESTAMPADO DEL TOLDO: en la cara que da a la calle, sobre las rayas
    if (T.decal && T.decal.roof && !tri && decalOf(T) && T.decal.edges.includes(i / 2)) {
      const D = decalOf(T), [bx0, by0, bw, bh] = D.box, F = M.decalRoof;
      const ex = (qx - px), ey = (qy - py), [mx, my] = eAt(0.5);
      const rmx = (rx[ea] + rx[eb]) / 2, rmy = (ry[ea] + ry[eb]) / 2;          // el medio de la cumbrera
      const L = Math.hypot(ex, ey), ux = ex / L, uy = ey / L, hx = mx - rmx, hy = my - rmy;
      const sw = Math.min(L * F.widthK, Math.hypot(hx, hy) * F.heightK * bw / bh);   // el cartel conserva su proporción
      const cx = rmx + hx * 0.5, cy = rmy + hy * 0.5, H = Math.hypot(hx, hy) || 1;
      const ax = ux * sw / bw, ay = uy * sw / bw, cxv = hx / H * sw * bh / bw / bh, cyv = hy / H * sw * bh / bw / bh;
      ctx.save();
      ctx.transform(ax, ay, cxv, cyv, cx - ax * (bx0 + bw / 2) - cxv * (by0 + bh / 2), cy - ay * (bx0 + bw / 2) - cyv * (by0 + bh / 2));
      ctx.fillStyle = D.bg; ctx.fillRect(bx0, by0, bw, bh);
      paintAt(D.parts, 0, 0, { g: ctx });
      ctx.strokeStyle = F.frame; ctx.lineWidth = F.frameW; ctx.strokeRect(bx0, by0, bw, bh);
      ctx.restore();
    }
    if (R.seams && !tri) {
      // las láminas de zinc: una costura cada tanto, del alero a la cumbrera
      const len = Math.hypot(qx - px, qy - py), cnt = Math.floor(len / R.seams);
      ctx.strokeStyle = M.roofSeam; ctx.lineWidth = 0.6; ctx.beginPath();
      for (let k = 1; k < cnt; k++) {
        const f = k / cnt;
        ctx.moveTo(...eAt(f));
        ctx.lineTo(rx[ea] + (rx[eb] - rx[ea]) * f, ry[ea] + (ry[eb] - ry[ea]) * f);
      }
      ctx.stroke();
    }
  }
  if (!apex) { ctx.strokeStyle = M.roofRidge; ctx.lineWidth = 1.1; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(rx[0], ry[0]); ctx.lineTo(rx[1], ry[1]); ctx.stroke(); }
  if (R.cross) {
    // LA CRUZ ESTÁ DE PIE, como todo lo demás: un palo que sube de la punta del techo y su travesaño
    // a dos tercios, los dos corridos por el mismo pinhole. `crossAng` es hacia dónde MIRA (rumbo del
    // mundo): el travesaño va a escuadra de esa mirada.
    const first = R.crossAt === 0, K = M.cross, ppm = W.PX_PER_M;
    const bx0 = apex || first ? ax : bx, by0 = apex || first ? ay : by, z0 = T.z1 + R.rise;
    const foot = OFF(bx0, by0, z0), head = OFF(bx0, by0, z0 + K.heightM), mid = OFF(bx0, by0, z0 + K.heightM * K.barAt);
    const ang = R.crossAng == null ? 0 : R.crossAng, hx = -Math.sin(ang) * K.barM * ppm / 2, hy = Math.cos(ang) * K.barM * ppm / 2;
    ctx.lineCap = "butt";
    for (const [color, w, dx, dy] of [[K.shade, K.widthPx + 1, 0.7, 0.9], [ink(R.cross), K.widthPx, 0, 0]]) {
      ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath();
      ctx.moveTo(bx0 + foot[0] + dx, by0 + foot[1] + dy); ctx.lineTo(bx0 + head[0] + dx, by0 + head[1] + dy);
      ctx.moveTo(bx0 + mid[0] - hx + dx, by0 + mid[1] - hy + dy); ctx.lineTo(bx0 + mid[0] + hx + dx, by0 + mid[1] + hy + dy);
      ctx.stroke();
    }
  }
}

// la celosía de concreto del Palacio: dos cuerdas y su zigzag, sobre los lados largos (o los de `edges`)
// LA CELOSÍA (`truss`): las dos cuerdas y su zigzag sobre las aristas que diga. Con `ext` ({arista: [antes,
// después]} px) la cuerda de arriba VUELA más allá de la punta y baja en diagonal hasta la de abajo — el remate
// en V de las celosías del Palacio, que pasan de largo sobre la punta de cada ala
function paintTruss(T, at) {
  const pts = T.pts, lo = at(T.z1), hi = at(T.z1 + T.truss.h), X = T.truss.ext || {};
  ctx.strokeStyle = ink(T.truss.ink); ctx.lineWidth = 1.3; ctx.lineJoin = "round"; ctx.lineCap = "round";
  for (const i of (T.truss.edges || [0, 2]).map((e) => e * 2)) {
    const j = (i + 2) % pts.length, px = pts[i], py = pts[i + 1], ex = pts[j] - px, ey = pts[j + 1] - py;
    const L = Math.hypot(ex, ey) || 1, ux = ex / L, uy = ey / L, [ea, eb] = X[i / 2] || [0, 0];
    const cnt = Math.max(2, Math.round(L / T.truss.every));
    ctx.beginPath();
    ctx.moveTo(px + lo[0], py + lo[1]); ctx.lineTo(px + ex + lo[0], py + ey + lo[1]);
    ctx.moveTo(px - ux * ea + hi[0], py - uy * ea + hi[1]); ctx.lineTo(px + ex + ux * eb + hi[0], py + ey + uy * eb + hi[1]);
    if (ea) { ctx.moveTo(px + lo[0], py + lo[1]); ctx.lineTo(px - ux * ea + hi[0], py - uy * ea + hi[1]); }
    if (eb) { ctx.moveTo(px + ex + lo[0], py + ey + lo[1]); ctx.lineTo(px + ex + ux * eb + hi[0], py + ey + uy * eb + hi[1]); }
    ctx.moveTo(px + lo[0], py + lo[1]);
    for (let k = 0; k < cnt; k++) {
      ctx.lineTo(px + ex * (k + 0.5) / cnt + hi[0], py + ey * (k + 0.5) / cnt + hi[1]);
      ctx.lineTo(px + ex * (k + 1) / cnt + lo[0], py + ey * (k + 1) / cnt + lo[1]);
    }
    ctx.stroke();
  }
}

// la sombra de una estructura: el barrido de cada cuerpo, en UN solo relleno
function paintShadow(S) {
  if (!(sunShadow(1).alpha > 0.002)) return;
  // una estructura no se mueve: su barrido se guarda en ella hasta que el sol lo corra (la cortina que baja también cuenta)
  const s1 = sunShadow(1), roll = S.tiers.some((T) => T.roll) ? rolledDown() : 0, was = S._shade;
  if (!was || keepOff() || Math.hypot(was.dx - s1.dx, was.dy - s1.dy) * S.zMax > 0.4 || was.roll !== roll) S._shade = { dx: s1.dx, dy: s1.dy, roll, path: shadowOf(S) };
  castShadow(ctx, () => ctx.fill(S._shade.path));
}
function shadowOf(S) {
  const out = new Path2D();
  // SIN `closePath`: este camino es sólo para RELLENAR, y `fill()` cierra cada subcamino por su cuenta
  // —mismos píxeles—. En Chromium cada `closePath` cuesta proporcional al largo del camino entero, así
  // que con cientos de costados en un solo camino el cierre explícito se vuelve CUADRÁTICO: medido,
  // 1 600 cuadriláteros son 16,6 ms con cierre y 0,29 sin él, y estas sombras eran 4 ms de cuadro
  // en el centro (ver `tools/bench-closepath.mjs`).
  const poly = (pts, dx, dy) => {
    out.moveTo(pts[0] + dx, pts[1] + dy);
    for (let i = 2; i < pts.length; i += 2) out.lineTo(pts[i] + dx, pts[i + 1] + dy);
  };
  for (const T of S.tiers) {
    // `noShadow`: lo tapa la sombra de otro (los escalones de una grada, que tira su sombra de una vez
    // con un bloque `shadowOnly`): cientos de caras con su barrido cada una costaban milisegundos
    if (T.noShadow || T.only3d) continue;
    if (T.roll && rolledDown() <= 0.002) continue;      // la cortina enrollada en su caja
    const top = T.z1 + (T.roof ? T.roof.rise * 0.6 : 0);
    if (top < M.shadowMinM) continue;
    const sh = sunShadow(top);
    if (!sh.dx && !sh.dy) continue;
    const pts = T.pts, n = pts.length;
    poly(pts, 0, 0); poly(pts, sh.dx, sh.dy);
    for (let i = 0; i < n; i += 2) {
      const j = (i + 2) % n, px = pts[i], py = pts[i + 1], qx = pts[j], qy = pts[j + 1];
      // cada costado con el MISMO giro que las huellas: en un relleno `nonzero`
      // dos giros contrarios que se montan abren un hueco
      if ((qx - px) * sh.dy - (qy - py) * sh.dx >= 0) {
        out.moveTo(px, py); out.lineTo(qx, qy); out.lineTo(qx + sh.dx, qy + sh.dy); out.lineTo(px + sh.dx, py + sh.dy);
      } else {
        out.moveTo(px, py); out.lineTo(px + sh.dx, py + sh.dy); out.lineTo(qx + sh.dx, qy + sh.dy); out.lineTo(qx, qy);
      }
    }
  }
  return out;
}

// las paredes que la cámara ve, arista por arista: la que tiene la cámara del lado de afuera
function visibleEdges(pts, cam) {
  const out = [];
  for (let i = 0; i < pts.length; i += 2) {
    const j = (i + 2) % pts.length, mx = (pts[i] + pts[j]) / 2, my = (pts[i + 1] + pts[j + 1]) / 2;
    if (facingEdges(pts, mx - cam.x, my - cam.y).includes(i)) out.push(i);
  }
  return out;
}

export function bodyTopOffset(S, cam, ppm) {
  return S.leanPerM ? { dx: S.leanPerM.dx * S.zMax, dy: S.leanPerM.dy * S.zMax }
    : parallaxOffset(cam, S.x, S.y, S.zMax, ppm);
}

// Se proyecta el centro de cada pieza sobre el eje entre el Palacio y la cámara.
// Los pisos de cada ala usan el mismo centro y se pintan de abajo hacia arriba.
function nearOrder(S, cam) {
  const dx = cam.x - S.x, dy = cam.y - S.y;
  const distance = (T) => {
    const [x, y] = polyCenter(T.nearPts || T.pts);
    return dx * (x - S.x) + dy * (y - S.y);
  };
  return S.tiers.filter((T) => !T.only3d).map((T, i) => [T, distance(T), i])
    .sort((a, b) => a[1] - b[1] || (a[0].sortZ ?? a[0].z1) - (b[0].sortZ ?? b[0].z1) || a[2] - b[2])
    .map((e) => e[0]);
}

const hollowInteriors = new WeakMap();

function interiorTiers(S, shell) {
  if (hollowInteriors.has(shell)) return hollowInteriors.get(shell);
  const outline = flatPath(shell.pts, true);
  // Prueba en el sistema del mundo: las huellas todavía no están proyectadas.
  ctx.save(); ctx.resetTransform();
  const inside = S.tiers.filter((T) => T !== shell && T.z0 >= shell.z0 && T.z1 <= shell.z1 &&
    T.pts.every((x, i) => i % 2 || ctx.isPointInPath(outline, x, T.pts[i + 1])));
  ctx.restore();
  hollowInteriors.set(shell, inside);
  return inside;
}

function paintStructure(S, ppm, pill = null) {
  // UN GRUPO DE CUERPOS PEGADOS SE INCLINA JUNTO: quien lo arma le pone a cada uno el MISMO vector
  // por metro (`leanPerM`), así la pared que comparten dos vecinos sube a la par y ninguno le monta
  // el techo al otro ni deja su base al descubierto. Sin él, el vector del centro de este cuerpo.
  const cam = state.cam;
  const ro = bodyTopOffset(S, cam, ppm);
  if (S.perspective && !S.leanPerM) {
    // la escala alrededor de la cámara, con el MISMO tope que todo lo demás: se mide el corrimiento sin
    // tope en el centro del cuerpo a su altura máxima y, si pasa del tope, se encoge toda la altura
    const H = PAR.cameraHeightM, cap = PAR.maxOffsetPx || 0;
    const raw = Math.hypot(S.x - cam.x, S.y - cam.y) * S.zMax / H, sq = cap > 0 && raw > cap ? cap / raw : 1;
    OFF = (x, y, z) => { const k = z / H * sq; return [(x - cam.x) * k, (y - cam.y) * k]; };
  } else OFF = (x, y, z) => { const k = z / S.zMax; return [ro.dx * k, ro.dy * k]; };
  const sun = sunShadow(S.zMax);
  const shell = S.tiers.find((T) => T.hollow);
  const interior = shell ? interiorTiers(S, shell) : [];
  const paintPart = (T, paintInside) => {
    if (T.shadowOnly || T.only3d) return;
    let z0 = null;
    if (T.roll) {                        // la cortina: su borde de abajo baja desde la caja con el atardecer
      const c = rolledDown();
      if (c <= 0.002) return;
      z0 = T.z0; T.z0 = T.z1 - (T.z1 - z0) * c;
    }
    // lo que se corre por el CENTRO del bloque (la cúpula, la celosía, las manchas de la tapa)
    const [tcx, tcy] = polyCenter(T.pts);
    const at = (z) => OFF(tcx, tcy, z);
    let vis = S.perspective ? visibleEdges(T.pts, cam) : ro.dx || ro.dy ? facingEdges(T.pts, ro.dx, ro.dy) : [];
    // UNA PARED COMPARTIDA NO SE VE (`hideEdges`, por arista): dos pabellones pegados a la misma altura levantaban
    // cada uno su pared del medio, y vista de lado esa pared se pintaba sobre el techo del vecino —los techos
    // salían escalonados, como cajas apiladas—. La pared que da a otro cuerpo igual o más alto no se pinta
    if (T.hideEdges) vis = vis.filter((i) => !T.hideEdges.includes(i / 2));
    const sunlit = new Set(facingEdges(T.pts, sun.dx, sun.dy));
    paintTier(T, at, vis, sunlit, sun, ppm, paintInside);
    if (z0 != null) T.z0 = z0;
  };
  for (const T of S.sortNear ? nearOrder(S, cam) : S.tiers) {
    if (!interior.includes(T)) paintPart(T, T === shell ? () => interior.forEach((piece) => paintPart(piece)) : null);
  }
  const top = OFF(S.x, S.y, S.zMax);
  if (S.label) {
    const labelY = S.y0 + (shell ? Math.min(0, top[1]) : top[1]) - 9;
    label(S.x + top[0], labelY, S.label, M.label.fg, M.label.bg, 9);
  }
  if (pill) label(S.x + top[0], S.y0 + top[1] - (pill.size || 10), pill.text, pill.fg, pill.bg, pill.size || 10);
}


// ───────────────────────────── la cola ─────────────────────────────
const queue = [];

/** Encola un cuerpo ya armado. `vars`: sus tintas `$x`. `pill`: {text, fg, bg} sobre su techo.
 *  `veil` ({alpha, inside}): el cuerpo va ENCIMA del carro, entero en un lienzo propio que se compone con
 *  `alpha` — traslúcido, no transparente —, y antes se pinta `inside()`, lo que se ve adentro por el velo
 *  (`tunnelVeil.js`; implica `over`). */
export function queueBody(S, vars = null, pill = null, over = false, veil = null) {
  // con el sumidero 3D, el cuerpo se ENTREGA (los árboles igual lo recuerdan para no meterle la copa)
  const SK = sinkAt(...bodyPoint(S));
  if (SK) {
    remember(S); if (!S.own3d) SK.body(S, vars, veil); if (veil?.inside) veil.inside();
    // en el mundo mixto su sombra la pinta el lienzo, con las demás (`flatShadows`)
    if (SK.flatShadows && !veil) queue.push({ S, shadowOnly: true });
    return;
  }
  queue.push({ S, vars, pill, over: over || !!veil, veil }); remember(S);
}

/** Pinta un cuerpo YA, con su perspectiva y sin sombra: lo de adentro de un edificio velado (`interior.js`). */
export function paintBodyNow(S, vars = null) {
  const SK = sinkAt(...bodyPoint(S));
  if (SK) { SK.body(S, vars, null); return; }
  VARS = vars;
  paintStructure(S, W.PX_PER_M);
  VARS = null;
}

// LO QUE SE LEVANTA, RECORDADO PARA LOS ÁRBOLES. Los cuerpos de receta —la Catedral, el Mercado, la
// UTN, lo del centro cívico— no viven en los tiles: se arman y se encolan cada cuadro. Un árbol que se
// planta junto a uno necesita saber dónde está para no meterle la copa encima (`flora.js →
// buildingFit`), y los árboles se pintan ANTES que la cola. Así que la cola recuerda la planta de cada
// cuerpo que ve (sus pisos de `STAND_MIN_M` metros o más: las maceteras no tapan nada; ojo, `under` NO sirve de filtro, porque `buildBody` se lo copia también al cuerpo principal de una receta que trae `under`) y sube
// `footprintVersion` cuando aparece uno nuevo: el árbol que preguntó antes vuelve a preguntar.
const STANDING = new Map();   // cuerpo → { x0, y0, x1, y1, polys }
let footprintVersion = 0;
const STAND_MIN_M = 2;
function remember(S) {
  if (!S || STANDING.has(S) || !S.tiers) return;
  const polys = [];
  for (const T of S.tiers) if (!T.shadowOnly && (T.z1 ?? 0) >= STAND_MIN_M && T.pts && T.pts.length >= 6) polys.push(T.pts);
  STANDING.set(S, polys.length ? (() => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of polys) for (let i = 0; i < p.length; i += 2) {
      if (p[i] < x0) x0 = p[i]; if (p[i] > x1) x1 = p[i]; if (p[i + 1] < y0) y0 = p[i + 1]; if (p[i + 1] > y1) y1 = p[i + 1];
    }
    return { x0, y0, x1, y1, polys, zTop: S.zMax || Math.max(...S.tiers.map((T) => T.z1 || 0)) };
  })() : null);
  if (polys.length) footprintVersion++;
}
/** Las plantas de los cuerpos vistos hasta ahora, y su versión (cambia cuando aparece uno nuevo). */
export function standingFootprints() { return STANDING.values(); }
export function standingVersion() { return footprintVersion; }

// LO QUE VA ENCIMA DEL CARRO. Un quiosco es un toldo bajo el que el carro entra a recoger: su sombra
// se pinta con las demás, pero el cuerpo espera a `flushOverBodies`, que el compositor llama
// DESPUÉS del jugador. Lo demás sigue bajo él (el carro rebota contra un edificio; no pasa debajo).
const overQueue = [];

/** Encola cualquier otra cosa que se pinta con los cuerpos (un asta): `{x, y, paint(ppm)}`. */
export function queueBodyLike(o) {
  // con el sumidero de una recolección, lo que pinta entrega lo suyo ya; en el MUNDO MIXTO va a la cola como en 2D
  // y se entrega en su turno (`claim`): pintado al instante, lo plano que trae quedaba bajo el lote de sombras
  if (sink3d()) { o.paint(W.PX_PER_M); return; }
  queue.push({ S: o, other: true, claim: !!sinkAt(o.x, o.y) });
}

/** …y lo mismo, pero ENCIMA del carro: un arco de entrada bajo el que el carro pasa (`gate3d.js`).
 *  Encolado con los cuerpos, el carro le pasaba POR ENCIMA al rótulo de la feria y al del muelle. */
export function queueOverLike(o, top = false) {
  if (sink3d()) { o.paint(W.PX_PER_M); return; }
  (top ? overTop : overQueue).push({ S: o, other: true, claim: !!sinkAt(o.x, o.y) });
}
// …y lo que va encima de TODO lo de encima del carro: las torres de luz de un estadio, paradas sobre su
// gradería. Las graderías 3D entran a `overQueue` recién durante `flushBodies`, o sea DESPUÉS de lo que
// se encoló directo allí, y les pasaban por encima a las torres.
const overTop = [];

const built = new WeakMap();
/**
 * Arma (una vez) un cuerpo de receta —`world-props.json → bodies`— parado en (x, y) de mundo y
 * girado `ang`: metros de receta → píxeles de mundo. Se guarda por receta y lugar.
 */
export function bodyAt(spec, x, y, ang = 0, key = "") {
  let byKey = built.get(spec);
  if (!byKey) built.set(spec, (byKey = new Map()));
  const k = `${Math.round(x)},${Math.round(y)},${ang.toFixed(3)},${key}`;
  let S = byKey.get(k);
  if (!S) {
    const ppm = W.PX_PER_M, c = Math.cos(ang), s = Math.sin(ang);
    S = buildBody(spec, [0, 0], 0, { ppm, ang, at: ([u, v]) => [x + (u * c - v * s) * ppm, y + (u * s + v * c) * ppm] });
    byKey.set(k, S);
  }
  return S;
}

/** Pinta lo encolado: lo bajo primero, después de lejos a cerca; todas las sombras antes que los cuerpos. */
export function flushBodies() {
  if (!queue.length) return;
  const ppm = W.PX_PER_M, cam = state.cam;
  // `under`: va con lo bajo aunque sea alto — el mobiliario de la calle que los árboles cubren (las paradas del
  // Mercado), que si entrara por distancia saldría encima de las copas cuando la cámara está del otro lado
  const order = (q) => q.S.paintOrder ?? (!q.other && (q.S.under || q.S.zMax <= M.lowM) ? 0 : 1);
  // UNA PIEZA DE UN LUGAR GRANDE (`near`) se mide por su punto MÁS CERCANO a la cámara, no por su centro: el muro del
  // Paseo, delgado y pegado a la arcada larga, quedaba «más cerca» que el centro de la arcada aunque estuviera detrás,
  // y desde arriba se pintaba sobre su techo. Empate: el centro
  const dist = (S) => (S.near
    ? Math.hypot(Math.max(S.x0 - cam.x, 0, cam.x - S.x1), Math.max(S.y0 - cam.y, 0, cam.y - S.y1)) + 1e-3 * Math.hypot(S.x - cam.x, S.y - cam.y)
    : Math.hypot(S.x - cam.x, S.y - cam.y));
  queue.sort((a, b) => order(a) - order(b) || dist(b.S) - dist(a.S));
  ctx.lineJoin = "round";
  shadowGroup(() => { for (const q of queue) if (!q.other) paintShadow(q.S); });
  for (const q of queue) {
    if (q.shadowOnly) continue;
    if (q.other) { if (q.claim) claimHere(() => q.S.paint(ppm)); else q.S.paint(ppm); continue; }
    if (q.over) { overQueue.push(q); continue; }
    VARS = q.vars;
    paintStructure(q.S, ppm, q.pill);
  }
  VARS = null;
  queue.length = 0;
}

// EL VELO: un cuerpo entero en su propio lienzo, compuesto con un alfa. Pintado cara por cara con
// `globalAlpha`, cada pared se vería a través del techo —un esqueleto de rayos X, no un edificio
// traslúcido—; en su lienzo se tapa a sí mismo como siempre y lo que se vela es el conjunto. El lienzo es
// del tamaño del de juego pero sólo se limpia y se compone la caja del cuerpo en pantalla.
let veilCanvas = null;
function paintVeiled(q, alpha, ppm) {
  const g = ctx, S = q.S;
  if (!(alpha < 0.999) || typeof document === "undefined" || !g.canvas) {
    VARS = q.vars; paintStructure(S, ppm, q.pill); VARS = null;
    return;
  }
  const m = g.getTransform(), cam = state.cam;
  // la caja del cuerpo en el mundo, crecida por lo más que puede correrse su tapa (sin tope: peor caso)
  let lean = 0;
  for (const [x, y] of [[S.x0, S.y0], [S.x1, S.y0], [S.x1, S.y1], [S.x0, S.y1]]) {
    lean = Math.max(lean, Math.hypot(x - cam.x, y - cam.y) * S.zMax / PAR.cameraHeightM);
  }
  const pad = Math.min(lean, 400) + 4;
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (const [x, y] of [[S.x0 - pad, S.y0 - pad], [S.x1 + pad, S.y0 - pad], [S.x1 + pad, S.y1 + pad], [S.x0 - pad, S.y1 + pad]]) {
    const c = m.transformPoint({ x, y });
    bx0 = Math.min(bx0, c.x); by0 = Math.min(by0, c.y); bx1 = Math.max(bx1, c.x); by1 = Math.max(by1, c.y);
  }
  const W0 = g.canvas.width, H0 = g.canvas.height;
  const x0 = Math.max(0, Math.floor(bx0)), y0 = Math.max(0, Math.floor(by0));
  const x1 = Math.min(W0, Math.ceil(bx1)), y1 = Math.min(H0, Math.ceil(by1));
  if (x1 <= x0 || y1 <= y0) return;
  if (!veilCanvas) veilCanvas = document.createElement("canvas");
  if (veilCanvas.width !== W0 || veilCanvas.height !== H0) { veilCanvas.width = W0; veilCanvas.height = H0; }
  const lg = veilCanvas.getContext("2d");
  lg.setTransform(1, 0, 0, 1, 0, 0);
  lg.clearRect(x0, y0, x1 - x0, y1 - y0);
  lg.save();
  lg.beginPath(); lg.rect(x0, y0, x1 - x0, y1 - y0); lg.clip();
  lg.setTransform(m.a, m.b, m.c, m.d, m.e, m.f);
  lg.lineJoin = "round";
  VARS = q.vars;
  withCanvasContext(lg, () => paintStructure(S, ppm, q.pill));
  VARS = null;
  lg.restore();
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = alpha;
  g.drawImage(veilCanvas, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
  g.restore();
}

// LOS TOLDOS SE DESVANECEN, NO SALTAN: cuánto está el carro bajo cada uno, por cuerpo, caminando hacia 0 o 1
// en `overUnderFadeS` segundos. Con el reloj del render (`lastT`, ms), no con el del sim: en pausa, quieto.
const underLevel = new WeakMap();
let underT = null;
const easeIn = (k) => k * k * (3 - 2 * k);

/** Pinta lo que va encima del carro (ver `queueBody(…, over)`). */
export function flushOverBodies() {
  if (!overQueue.length && !overTop.length) return;
  const ppm = W.PX_PER_M;
  ctx.lineJoin = "round";
  const dt = underT === null ? 0 : Math.max(0, Math.min(0.1, (lastT - underT) / 1000));
  underT = lastT;
  const step = M.overUnderFadeS > 0 ? dt / M.overUnderFadeS : 1;
  // CON EL CARRO DEBAJO, EL TOLDO SE VUELVE TRANSLÚCIDO: el jugador tiene que verse recogiendo
  const p = state.p, pad = M.overUnderPadPx;
  for (const q of overQueue) {
    if (q.other) { if (q.claim) claimHere(() => q.S.paint(ppm)); else q.S.paint(ppm); continue; }
    // EL VELO (`tunnelVeil.js`): primero lo de adentro, después el edificio entero encima, traslúcido
    if (q.veil) {
      if (q.veil.inside) q.veil.inside();
      paintVeiled(q, q.veil.alpha, ppm);
      continue;
    }
    VARS = q.vars;
    // `noFade`: un cuerpo del tamaño de un estadio no se vuelve translúcido entero porque el carro esté
    // en algún lugar de su caja — eso es para un toldo de quiosco, bajo el que el carro recoge
    const under = !q.S.noFade && p && p.x > q.S.x0 - pad && p.x < q.S.x1 + pad && p.y > q.S.y0 - pad && p.y < q.S.y1 + pad;
    const was = underLevel.get(q.S) || 0;
    const k = under ? Math.min(1, was + step) : Math.max(0, was - step);
    underLevel.set(q.S, k);
    const fade = k > 0;
    if (fade) { ctx.save(); ctx.globalAlpha = 1 - easeIn(k) * (1 - M.overUnderAlpha); }
    paintStructure(q.S, ppm, fade ? null : q.pill);
    if (fade) { ctx.restore(); if (q.pill) { const S = q.S; label(S.x, S.y0 - (q.pill.size || 10), q.pill.text, q.pill.fg, q.pill.bg, q.pill.size || 10); } }
  }
  VARS = null;
  overQueue.length = 0;
  for (const q of overTop) { if (q.claim) claimHere(() => q.S.paint(ppm)); else q.S.paint(ppm); }
  overTop.length = 0;
}
