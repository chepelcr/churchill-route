import { deckRise } from "../../domain/feriaDeck.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { ShapeUtils, Vector2 } from "three";
import { tunnelDriveAt, tunnelFloor, tunnelSpec } from "../../game/municipalTunnel.js";
import { WORLD2D as W } from "../../world2d/index.js";
import { polygonPoints } from "./points.js";
import { hash01 } from "../c2d/primitives.js";
import { sculptMesh } from "./sculpture.js";
import { alongWall, grilleStrips, openingOutline } from "../c2d/bodyGeometry.js";

const MURAL = MATERIALS.centro.mural;
const DETAIL = MATERIALS.centro.detail3d;

const inks = MATERIALS.centro.inks;
// LAS TINTAS `$x` las pone quien encola el cuerpo (el color de cada quiosco, las ventanas de un edificio): las
// mismas `vars` que lee `c2d/bodies.js`, o el cuerpo sale con la tinta chillona de lo que falta
let VARS = null;
const inkOf = (key, fallback = MATERIALS.centro.missing) =>
  (key && key[0] === "$" ? VARS && VARS[key.slice(1)] : inks[key] ?? key) || fallback;
const lerp = (a, b, t, z) => [a[0] + (b[0] - a[0]) * t, z, a[2] + (b[2] - a[2]) * t];
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const centroid = (pts) => pts.reduce((c, p) => [c[0] + p[0] / pts.length, c[1] + p[1] / pts.length, c[2] + p[2] / pts.length], [0, 0, 0]);

// UNA BARRA entre dos puntos (metros de three): prisma de sección cuadrada, medio ancho `r`
function rod(mesh, p, q, r, ink) {
  const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], len = Math.hypot(...d);
  if (len < 1e-6) return;
  const ref = Math.abs(d[1]) > 0.9 * len ? [1, 0, 0] : [0, 1, 0];
  const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const nrm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l * r); };
  const e1 = nrm(cr(d, ref)), e2 = nrm(cr(d, e1));
  const c = (o, i, j) => [o[0] + e1[0] * i + e2[0] * j, o[1] + e1[1] * i + e2[1] * j, o[2] + e1[2] * i + e2[2] * j];
  const sq = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let k = 0; k < 4; k++) {
    const [i0, j0] = sq[k], [i1, j1] = sq[(k + 1) % 4];
    mesh.quad(c(p, i0, j0), c(p, i1, j1), c(q, i1, j1), c(q, i0, j0), ink);
  }
  mesh.quad(...sq.map(([i, j]) => c(p, i, j)), ink);
  mesh.quad(...sq.map(([i, j]) => c(q, i, j)).reverse(), ink);
}

// LA PARED `i` COMO UN PLANO: de su arista de abajo (a→b) a la de arriba (ta→tb) — iguales en planta salvo en
// un cuerpo que se angosta (`taper`), cuya pared se inclina. Un punto es (u metros a lo largo de la arista de
// abajo, z metros sobre el mar, `off` metros afuera de la pared): todo lo que va pegado a la pared —bandas,
// vanos, marcos, piedras— sigue la inclinación en vez de flotar delante de ella.
function wallPlane(a, b, ta, tb) {
  const lenM = Math.hypot(b[0] - a[0], b[2] - a[2]);
  if (lenM < 1e-8) return null;
  const nx = (b[2] - a[2]) / lenM, nz = (a[0] - b[0]) / lenM, bottom = a[1], height = ta[1] - a[1];
  const P = (u, z, off = 0.022) => {
    const f = u / lenM, t = height > 1e-6 ? (z - bottom) / height : 0;
    const p = lerp3(lerp3(a, b, f), lerp3(ta, tb, f), t);
    return [p[0] + nx * off, z, p[2] + nz * off];
  };
  return { P, lenM, bottom, height };
}

// un ANILLO en la pared: lo que queda entre dos contornos, a `off` metros afuera (el frente de un marco)
function wallRing(mesh, WP, outer, inner, off, ink) {
  const toV = (pts) => pts.map(([u, z]) => new Vector2(u, z));
  const all = [...outer, ...inner];
  for (const [a, b, c] of ShapeUtils.triangulateShape(toV(outer), [toV(inner)])) {
    mesh.triangle(WP.P(all[a][0], all[a][1], off), WP.P(all[b][0], all[b][1], off), WP.P(all[c][0], all[c][1], off), ink);
  }
}
// el canto de un marco: del plano `off0` al `off1`, a lo largo del contorno
function wallReturn(mesh, WP, pts, off0, off1, ink) {
  for (let k = 0; k < pts.length; k++) {
    const p = pts[k], q = pts[(k + 1) % pts.length];
    mesh.quad(WP.P(p[0], p[1], off0), WP.P(q[0], q[1], off0), WP.P(q[0], q[1], off1), WP.P(p[0], p[1], off1), ink);
  }
}
// una caja pegada a la pared (una cornisa, una gota): de u0 a u1, de z0 a z1, saliendo `d` metros
function wallBox(mesh, WP, u0, u1, z0, z1, d, ink) {
  const q = [[u0, z0], [u1, z0], [u1, z1], [u0, z1]];
  mesh.quad(...q.map(([u, z]) => WP.P(u, z, d)), ink);
  wallReturn(mesh, WP, q, 0, d, ink);
}

// UN VANO: sus marcos escalonados (de afuera hacia adentro, cada uno sale más), el vano mismo delante del
// último, su reja y su cornisa. `frames`: [[tinta, crece m, sale m], …]; `grille`: {ink, everyM, rings, insetM};
// `cornice`: {ink, growM, gapM, hM, depthM}.
function paintOpening(mesh, WP, op, base, wallInk, edgeInk, thick = 0, edge = -1) {
  const color = inkOf(op.ink, wallInk);
  const frames = [...(op.frames || []), ...(op.rim ? [[op.rim[0], op.rim[1], DETAIL.rimDepthM]] : [])]
    .sort((a, b) => b[1] - a[1]);
  let off = 0.022;
  for (let k = 0; k < frames.length; k++) {
    const [ink, grow, depth] = frames[k], next = k + 1 < frames.length ? frames[k + 1][1] : 0;
    const outer = openingOutline(op, WP.lenM, base, grow), inner = openingOutline(op, WP.lenM, base, next);
    const front = off + (depth ?? DETAIL.frameDepthM);
    wallReturn(mesh, WP, outer, off, front, inkOf(ink, edgeInk));
    wallRing(mesh, WP, outer, inner, front, inkOf(ink, edgeInk));
    off = front;
  }
  const hole = openingOutline(op, WP.lenM, base, 0);
  // UN VANO QUE ATRAVIESA (`through`, en un cuerpo hueco): no lleva placa, la pared tiene el hueco de verdad
  // (`holedWall`) y se ve de lado a lado; su reja queda a media pared
  const through = op.through && thick > 0;
  if (frames.length && !through) wallReturn(mesh, WP, hole, off, off + 0.004, color);
  const face = through ? -thick / 2 - 0.012 : off + 0.006;
  if (!through) mesh.polygon(hole.map(([u, z]) => WP.P(u, z, face)), color, true);
  const G = op.grille;
  if (G && !op.openOn?.includes(edge)) {   // `openOn`: ahí la reja es otra, que se abre
    const gi = inkOf(G.ink), gOff = face + 0.012;
    grilleStrips(op, WP.lenM, G.barM ?? DETAIL.grilleBarM, (ua, ub, za, zb) => {
      mesh.quad(WP.P(ua, base + za, gOff), WP.P(ub, base + za, gOff),
        WP.P(ub, base + zb, gOff), WP.P(ua, base + zb, gOff), gi);
    });
  }
  const C = op.cornice;
  if (C) {
    const g = C.growM ?? 0.2, za = base + op.z[1] + (C.gapM ?? 0.1);
    wallBox(mesh, WP, op.f[0] * WP.lenM - g, op.f[1] * WP.lenM + g, za, za + (C.hM ?? 0.2), C.depthM ?? 0.18, inkOf(C.ink, edgeInk));
  }
}

// LA PIEDRA (`stones`: {inks, sizeM, gapM}): una mampostería de piezas de colores, estable por posición,
// cada una saliendo un poco distinto — el obelisco de piedra de río y concha del monumento de 1918
function paintStones(mesh, WP, S, seed) {
  const size = S.sizeM || 0.35, gap = S.gapM ?? 0.04, rows = Math.max(1, Math.round(WP.height / size));
  for (let r = 0; r < rows; r++) {
    const za = WP.bottom + WP.height * r / rows, zb = WP.bottom + WP.height * (r + 1) / rows;
    const cols = Math.max(1, Math.round(WP.lenM / size)), shift = (r % 2) * 0.5;
    for (let k = -1; k < cols; k++) {
      const h = hash01(seed * 0.37 + r * 7.31 + k * 3.17);
      const fa = Math.max(0, (k + shift + h * 0.18) / cols), fb = Math.min(1, (k + 1 + shift - 0.08 + h * 0.12) / cols);
      if (fb - fa < 0.02) continue;
      const ink = inkOf(S.inks[Math.floor(hash01(seed + r * 13.7 + k * 5.9) * S.inks.length)]);
      const off = 0.03 + hash01(seed * 1.7 + r * 2.9 + k * 11.3) * (S.reliefM ?? 0.05);
      const ua = fa * WP.lenM + gap / 2, ub = fb * WP.lenM - gap / 2, z0 = za + gap / 2 + h * gap, z1 = zb - gap / 2;
      if (ub - ua < 0.04) continue;
      mesh.quad(WP.P(ua, z0, off), WP.P(ub, z0, off), WP.P(ub, z1, off), WP.P(ua, z1, off), ink);
      // el canto de cada piedra, para que se lea en relieve
      mesh.quad(WP.P(ua, z1, 0.02), WP.P(ub, z1, 0.02), WP.P(ub, z1, off), WP.P(ua, z1, off), ink);
    }
  }
}

function details(mesh, tier, base, WP, edge, wallInk) {
  const bottom = base + tier.z0, height = tier.z1 - tier.z0;
  const band = (ua, ub, z0, z1, color, off) => mesh.quad(WP.P(ua, z0, off), WP.P(ua, z1, off), WP.P(ub, z1, off), WP.P(ub, z0, off), color);
  const lenM = WP.lenM;   // las coordenadas de three ya están en metros
  // una franja con un cuarto valor SALE de la pared esos metros (el antepecho celeste del Palacio, con las aletas
  // debajo): es una caja pegada a la pared, no un color sobre ella
  for (const [low, high, tone, out] of tier.faces?.[edge]?.bands ?? tier.bands ?? []) {
    if (out) wallBox(mesh, WP, 0, lenM, bottom + low * height, bottom + high * height, out, inkOf(tone));
    else band(0, lenM, bottom + low * height, bottom + high * height, inkOf(tone));
  }
  // LAS ALETAS (`fins`): placas de concreto perpendiculares a la pared, bajo el antepecho de arriba — el perfil de
  // las fotos: salen `depthM` arriba y abajo la punta se corta en diagonal
  const Fn = tier.fins;
  if (Fn && Fn.edges.includes(edge)) {
    const zt = base + Fn.z[1], zb = base + Fn.z[0], d = Fn.depthM, cut = (zt - zb) * (Fn.cutK ?? 0.4), ink = inkOf(Fn.ink);
    const prof = [[0, zt], [d, zt + (Fn.riseM || 0)], [d, zb + cut], [d * (Fn.tipK ?? 0.35), zb], [0, zb]];
    for (const [f0, f1] of alongWall(lenM, Fn.everyM, Fn.wM, Fn.marginM || 0)) {
      const at = (u, [o, z]) => WP.P(u, z, o + 0.022), ua = f0 * lenM, ub = f1 * lenM;
      mesh.polygon(prof.map((q) => at(ua, q)), ink, true);
      mesh.polygon(prof.map((q) => at(ub, q)), ink, true);
      for (let k = 0; k < prof.length; k++) {
        const p = prof[k], q = prof[(k + 1) % prof.length];
        mesh.quad(at(ua, p), at(ub, p), at(ub, q), at(ua, q), ink);
      }
    }
  }
  if (tier.stones) paintStones(mesh, WP, tier.stones, (tier.pts[edge * 2] || 0) * 0.13 + (tier.pts[edge * 2 + 1] || 0) * 0.07 + edge);
  // EL MURAL (`wall: "mural"`, como el de los muros del tanque): paños de color a lo largo del muro, estables por
  // posición, con la MISMA cuenta que `c2d/bodies.js → paintTier`
  const F = tier.faces && tier.faces[edge];
  if ((F && F.wall ? F.wall : tier.wall) === "mural" && lenM > MURAL.minM) {
    const pts = tier.pts, i = edge * 2, cols = Math.max(1, Math.round(lenM / MURAL.everyM));
    for (let k = 0; k < cols; k++) {
      const ink = MURAL.inks[Math.floor(hash01(pts[i] * 0.31 + pts[i + 1] * 0.17 + k * 7.7) * MURAL.inks.length)];
      band(lenM * (k + 0.06) / cols, lenM * (k + 0.94) / cols, bottom + height * 0.14, bottom + height * 0.9, ink);
    }
  }
  // LAS VENTANAS (`windows`, o las de la cara): una fila de vanos a lo largo del muro
  const Wn = F && "windows" in F ? F.windows : tier.windows;
  if (Wn && lenM > Wn.wM * 1.6) {
    const cnt = Math.max(1, Math.floor(lenM / Wn.everyM)), hw = Wn.wM / 2, ink = inkOf(Wn.ink);
    for (let k = 0; k < cnt; k++) { const c = lenM * (k + 0.5) / cnt; band(c - hw, c + hw, base + Wn.z[0], base + Wn.z[1], ink); }
  }
  // LOS VANOS: un vano sin `edge` va en TODAS las paredes, como en el lienzo (`c2d/bodies.js → paintTier`)
  for (const opening of tier.openings ?? []) {
    if (opening.edge != null && opening.edge !== edge) continue;
    paintOpening(mesh, WP, opening, base, wallInk, inkOf(tier.cap || tier.wall), tier.hollow ? hollowOf(tier) : 0, edge);
  }
  // LAS GOTAS bajo una losa (`drops`: {ink, z, rM, at: [f…]}): las bolas colgantes del tanque, entre vano y vano
  const D = tier.drops;
  if (D) for (const f of D.at) {
    const r = D.rM ?? 0.22, z = base + D.z;
    const u = f * lenM, pts = [];
    for (let k = 0; k <= 6; k++) { const a = Math.PI * k / 6; pts.push([u + Math.cos(a) * r, z - Math.sin(a) * r * 1.4]); }
    wallReturn(mesh, WP, pts, 0, r, inkOf(D.ink));
    mesh.polygon(pts.map(([pu, pz]) => WP.P(pu, pz, r)), inkOf(D.ink), true);
  }
}


// UN CUERPO HUECO (`hollow`: {wallM}): la torre del tanque, que de verdad es un cascarón con portones y vanos que
// la atraviesan. Cada pared es dos caras —la de afuera y la de adentro, a `wallM`— con los huecos de sus vanos
// `through` recortados de verdad, y el canto de cada hueco cerrando el grueso: por un portón se ve el interior y,
// por el de enfrente, el parque del otro lado.
const hollowOf = (tier) => tier.hollow.wallM ?? DETAIL.hollowWallM;
function wallFace(mesh, WP, outer, holes, off, ink) {
  const toV = (pts) => pts.map(([u, z]) => new Vector2(u, z)), all = [...outer, ...holes.flat()];
  for (const [a, b, c] of ShapeUtils.triangulateShape(toV(outer), holes.map(toV))) {
    mesh.triangle(WP.P(all[a][0], all[a][1], off), WP.P(all[b][0], all[b][1], off), WP.P(all[c][0], all[c][1], off), ink);
  }
}
function holedWall(mesh, WP, tier, base, edge, wallInk) {
  const t = hollowOf(tier), L = WP.lenM, zb = base + tier.z0, zt = base + tier.z1, e = 0.02;
  const outer = [[0, zb], [L, zb], [L, zt], [0, zt]];
  // un hueco tiene que quedar ADENTRO de su pared: el que llega al piso (un portón) arranca un pelo arriba
  const holes = (tier.openings || []).filter((op) => op.through && (op.edge == null || op.edge === edge))
    .map((op) => openingOutline(op, L, base, 0).map(([u, z]) => [Math.min(L - e, Math.max(e, u)), Math.min(zt - e, Math.max(zb + e, z))]));
  wallFace(mesh, WP, outer, holes, 0, wallInk);
  wallFace(mesh, WP, outer, holes, -t, wallInk);
  for (const h of holes) wallReturn(mesh, WP, h, 0, -t, wallInk);
}


// Cuando un faldón de la planta baja cruza la rampa, la abertura sigue su
// gálibo. Se conserva la fachada por encima del dintel.
function cutFacade(mesh, a, b, ax, bx, wall) {
  const segments = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) * 4));
  const opening = (f) => {
    const [x, , y] = lerp(a, b, f, 0);
    const tunnel = tunnelDriveAt(x * W.PX_PER_M, y * W.PX_PER_M);
    return tunnel ? Math.max(a[1], Math.min(ax[1], tunnelFloor(W, tunnel) + tunnelSpec.insideHeightM)) : null;
  };
  const cut = Array.from({ length: segments + 1 }, (_, i) => opening(i / segments));
  if (!cut.some(z => z > a[1])) return false;
  const wallSpan = (f, g, start, end) => {
    mesh.quad(lerp(a, b, f, start), lerp(ax, bx, f, ax[1]),
      lerp(ax, bx, g, ax[1]), lerp(a, b, g, end), wall);
  };
  for (const [i, start] of cut.slice(0, -1).entries()) {
    const end = cut[i + 1], f = i / segments, g = (i + 1) / segments;
    if ((start === null) === (end === null)) {
      wallSpan(f, g, start ?? a[1], end ?? a[1]);
      continue;
    }
    let lo = f, hi = g;
    for (let iteration = 0; iteration < 9; iteration++) {
      const mid = (lo + hi) / 2;
      if ((opening(mid) === null) === (start === null)) lo = mid;
      else hi = mid;
    }
    const boundary = (lo + hi) / 2;
    wallSpan(f, boundary, start ?? a[1], opening(lo) ?? a[1]);
    wallSpan(boundary, g, opening(hi) ?? a[1], end ?? a[1]);
  }
  return true;
}

// LA BARANDA de un balcón (`railing`: {ink, hM, everyM, rails}): postes y pasamanos sobre el borde de la tapa
function railing(mesh, top, R) {
  const ink = inkOf(R.ink), h = R.hM ?? 1, every = R.everyM ?? 1.2, post = R.postM ?? DETAIL.railPostM, bar = R.railM ?? DETAIL.railBarM;
  const n = top.length, rails = R.rails ?? 2;
  for (let i = 0; i < n; i++) {
    const a = top[i], b = top[(i + 1) % n], len = Math.hypot(b[0] - a[0], b[2] - a[2]), cnt = Math.max(1, Math.round(len / every));
    for (let k = 0; k < cnt; k++) { const p = lerp3(a, b, k / cnt); rod(mesh, p, [p[0], p[1] + h, p[2]], post, ink); }
    for (let r = 1; r <= rails; r++) {
      const z = h * r / rails;
      rod(mesh, [a[0], a[1] + z, a[2]], [b[0], b[1] + z, b[2]], bar, ink);
    }
  }
}

// LA CELOSÍA de concreto que corona el Palacio (`truss`): dos cuerdas y su zigzag sobre los lados largos,
// la misma cuenta que `c2d/bodies.js → paintTruss`
function truss(mesh, top, T) {
  const ink = inkOf(T.ink), h = T.h, every = T.every / W.PX_PER_M, r = DETAIL.trussM;
  for (const i of T.edges || [0, 2]) {
    const a = top[i], b = top[(i + 1) % top.length];
    if (!a || !b) continue;
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]), cnt = Math.max(2, Math.round(len / every));
    const up = (p) => [p[0], p[1] + h, p[2]];
    // `ext`: la cuerda de arriba vuela más allá de las puntas y baja en diagonal a la de abajo (el remate en V)
    const [ea, eb] = (T.ext && T.ext[i] ? T.ext[i] : [0, 0]).map((v) => v / W.PX_PER_M);
    const ux = (b[0] - a[0]) / (len || 1), uz = (b[2] - a[2]) / (len || 1);
    const A2 = [a[0] - ux * ea, a[1], a[2] - uz * ea], B2 = [b[0] + ux * eb, b[1], b[2] + uz * eb];
    rod(mesh, a, b, r, ink); rod(mesh, up(A2), up(B2), r, ink);
    if (ea) rod(mesh, a, up(A2), r, ink);
    if (eb) rod(mesh, b, up(B2), r, ink);
    for (let k = 0; k < cnt; k++) {
      const p0 = lerp3(a, b, k / cnt), pm = up(lerp3(a, b, (k + 0.5) / cnt)), p1 = lerp3(a, b, (k + 1) / cnt);
      rod(mesh, p0, pm, r * 0.8, ink); rod(mesh, pm, p1, r * 0.8, ink);
    }
  }
}

export function addBody(mesh, body, municipal = false, vars = null) {
  VARS = vars;
  try { addTiers(mesh, body, municipal); } finally { VARS = null; }
}

function addTiers(mesh, body, municipal) {
  const base = W.groundZAt(body.x, body.y) + deckRise(body.x, body.y);
  for (const tier of body.tiers) {
    if (tier.shadowOnly) continue;
    if (tier.only2d) continue;
    if (tier.facet) {
      mesh.polygon(tier.facet.map(([x, y, z]) => [x / W.PX_PER_M, base + z, y / W.PX_PER_M]), inkOf(tier.ink), tier.wallFacet);
      continue;
    }
    if (!tier.pts || tier.pts.length < 6) continue;
    // UNA ESCULTURA (`sculpt`: un busto, el paño de una columna, una corona) no es una caja: su forma
    if (tier.sculpt) { sculptMesh(mesh, tier, base, inkOf); continue; }
    const low = polygonPoints(tier.pts, base + tier.z0);
    let top = polygonPoints(tier.pts, base + tier.z1);
    // UN PISO REDONDO QUE SE ANGOSTA (`round`: [radio de abajo, radio de arriba], la cúpula del tanque): la tapa,
    // la huella achicada hacia su centro. `taper` hace lo mismo con cualquier huella: un obelisco, un pedestal en talud
    const k = tier.round && tier.round[0] > 0 ? tier.round[1] / tier.round[0] : tier.taper ?? 1;
    if (k !== 1) {
      const c = centroid(top);
      top = top.map((p) => [c[0] + (p[0] - c[0]) * k, p[1], c[2] + (p[2] - c[2]) * k]);
    }
    for (let i = 0; i < low.length; i++) {
      if (tier.hideEdges?.includes(i)) continue;
      const j = (i + 1) % low.length;
      const wallKey = tier.faces?.[i]?.wall || tier.wall;
      const wall = inkOf(wallKey === "mural" ? "white" : wallKey);
      if (municipal && tier.z0 < 4 && cutFacade(mesh, low[i], low[j], top[i], top[j], wall)) continue;
      const WP = wallPlane(low[i], low[j], top[i], top[j]);
      if (tier.hollow && WP) holedWall(mesh, WP, tier, base, i, wall);
      else mesh.quad(low[i], top[i], top[j], low[j], wall);
      if (WP) details(mesh, tier, base, WP, i, wall);
    }
    // UNA LOSA EN EL AIRE (`soffit`: el primer piso sobre la planta baja de columnas) lleva su cara de abajo
    if (tier.soffit && tier.z0 > 0) mesh.polygon([...low].reverse(), inkOf(tier.cap || tier.wall));
    const roof = tier.roof;
    if (roof?.ridge && top.length === 4) {
      const [r0, r1] = polygonPoints(roof.ridge, base + tier.z1 + roof.rise);
      // Choose the ridge end nearest each corner, for either orientation of the tier.
      for (let i = 0; i < top.length; i++) {
        const a = top[i], b = top[(i + 1) % top.length];
        const nearest = p => Math.hypot(p[0] - r0[0], p[2] - r0[2]) < Math.hypot(p[0] - r1[0], p[2] - r1[2]) ? r0 : r1;
        const ra = nearest(a), rb = nearest(b);
        const tone = ra === rb && roof.kind === "gable" ? inkOf(tier.wall) : inkOf(i % 2 ? roof.ink : roof.ink2 || roof.ink);
        if (ra === rb) mesh.triangle(a, ra, b, tone);
        else if (roof.stripes) {
          // EL TOLDO A RAYAS, como en el lienzo (`c2d/bodies.js`): bandas del alero a la cumbrera, una en `ink` y la
          // siguiente en `ink2`, en las dos caras. Alternando las tintas por cara, una cara salía entera blanca
          const n = roof.stripes, lerp = (p, q, f) => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f];
          for (let k = 0; k < n; k++) {
            const f0 = k / n, f1 = (k + 1) / n;
            mesh.quad(lerp(a, b, f0), lerp(ra, rb, f0), lerp(ra, rb, f1), lerp(a, b, f1), inkOf(k % 2 ? roof.ink2 || roof.ink : roof.ink));
          }
        } else mesh.quad(a, ra, rb, b, tone);
      }
    } else if (roof?.kind === "dome") {
      // LA CÚPULA ES REDONDA: anillos que se cierran hacia la clave, no un cono
      const c = centroid(top), K = DETAIL.domeRings;
      let prev = top;
      for (let r = 1; r <= K; r++) {
        const a = r / K * Math.PI / 2, s = Math.cos(a), y = base + tier.z1 + roof.rise * Math.sin(a);
        const ring = top.map((p) => [c[0] + (p[0] - c[0]) * s, y, c[2] + (p[2] - c[2]) * s]);
        const ink = inkOf(roof.ink2 && r > K * 0.6 ? roof.ink2 : roof.ink || tier.cap);
        for (let i = 0; i < top.length; i++) { const j = (i + 1) % top.length; mesh.quad(prev[i], ring[i], ring[j], prev[j], ink); }
        prev = ring;
      }
    } else if (roof?.kind === "cone") {
      const center = top.reduce((a, p) => [a[0] + p[0] / top.length, a[1], a[2] + p[2] / top.length], [0, base + tier.z1 + roof.rise, 0]);
      top.forEach((a, i) => mesh.triangle(a, center, top[(i + 1) % top.length], inkOf(roof.ink || tier.cap)));
    } else if (!tier.openTop) mesh.polygon(top, inkOf(tier.cap || tier.wall));   // `openTop`: por ahí sube una escalera
    if (tier.mosaic && !tier.roof) mosaic(mesh, tier, base);
    if (tier.railing) railing(mesh, top, tier.railing);
    if (tier.truss) truss(mesh, top, tier.truss);
  }
}

// EL MOSAICO ANTIGUO EN 3D (`tier.mosaic`, el piso de la Capitanía y de las iglesias viejas): las MISMAS losetas que
// pinta el lienzo (`c2d/bodies.js → buildMosaic`) —de `everyM`, alineadas con la primera arista de la huella, con su
// fondo, su rombo y su centro, un cuadro sí y otro no con las tintas cambiadas—, como caras un pelo sobre la tapa.
// Sin esto la tapa salía de un solo color: el crema del fondo
function mosaic(mesh, tier, base) {
  const { everyM, inks } = tier.mosaic, pts = tier.pts, ppm = W.PX_PER_M, s = everyM * ppm;
  if (!(s > 0)) return;
  let ex = pts[2] - pts[0], ey = pts[3] - pts[1];
  const el = Math.hypot(ex, ey) || 1; ex /= el; ey /= el;
  const nx = -ey, ny = ex, ox = pts[0], oy = pts[1];
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    const dx = pts[i] - ox, dy = pts[i + 1] - oy, u = dx * ex + dy * ey, v = dx * nx + dy * ny;
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  const at = (u, v, lift) => {
    u = Math.max(u0, Math.min(u1, u)); v = Math.max(v0, Math.min(v1, v));
    return [(ox + ex * u + nx * v) / ppm, base + tier.z1 + lift, (oy + ey * u + ny * v) / ppm];
  };
  const quad = (pp, lift, ink) => mesh.polygon(pp.map(([u, v]) => at(u, v, lift)), ink);
  const [bg, rh, dot, alt] = [inks[0], inks[1], inks[2], inks[3] || inks[0]].map(inkOf);
  for (let i = Math.floor(u0 / s); i * s < u1; i++) for (let j = Math.floor(v0 / s); j * s < v1; j++) {
    const a = i * s, b = j * s, c = (i + j) & 1, m = s / 2, r = s * 0.36, q = s * 0.11;
    if (c) quad([[a, b], [a + s, b], [a + s, b + s], [a, b + s]], 0.004, alt);
    // el rombo y el centro sólo en una loseta entera: recortados contra el borde se deformarían
    if (a < u0 || a + s > u1 || b < v0 || b + s > v1) continue;
    quad([[a + m, b + m - r], [a + m + r, b + m], [a + m, b + m + r], [a + m - r, b + m]], 0.008, c ? bg : rh);
    quad([[a + m - q, b + m - q], [a + m + q, b + m - q], [a + m + q, b + m + q], [a + m - q, b + m + q]], 0.012, dot);
  }
}

export function inTile(tile, x, y) {
  return x >= tile.x && y >= tile.y && x < tile.x + W.TILE_PX && y < tile.y + W.TILE_PX;
}
