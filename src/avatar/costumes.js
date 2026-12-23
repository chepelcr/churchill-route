// src/avatar/costumes.js — LOS TRAJES DEL PESEBRE: piezas en 3D que cuelgan de los huesos de una persona de Tsuru.
//
// La túnica y el manto se ajustan al vestido tallado y se mueven con su esqueleto. Las piezas separadas
// (el velo, la corona, la aureola, las alas, el bastón y la ofrenda) se miden en celdas desde su hueso.
//
// La misma lista la usan las dos capas: la 3D (`render/three/avatars.js`, una malla por pieza colgada de su
// hueso) y la 2D (`bake2d.js`, como `extras` del horneado). Las medidas que no salen del cuerpo están en
// `avatars.json → costumes`, y las tintas son las del pesebre (`materials.json → seasons.nativity`).
// Puro: sin DOM.
import AVATARS from "../assets/avatars.json" with { type: "json" };
import { headProfile } from "./heads.js";
import { BONES } from "./voxel.js";
import { lanternMeshes, LANTERN_HEIGHT_CELLS } from "./lantern3d.js";
import { GIFT_LEVELS, SEAL_Y, SEAL_R } from "../domain/villaLights.js";

const K = AVATARS.costumes;
const B = Object.fromEntries(BONES.map((b, i) => [b, i]));
const TAU = Math.PI * 2;
const rgb = (hex) => { const n = parseInt(hex.slice(1, 7), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const dim = (c, k) => c.map((v) => v * k);

/** Una malla que se va armando: triángulos con su color y su normal de cara. */
export function mesh() {
  const m = { positions: [], normals: [], colors: [], indices: [] };
  m.tri = (a, b, c, color) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const base = m.positions.length / 3;
    for (const p of [a, b, c]) { m.positions.push(...p); m.normals.push(nx, ny, nz); m.colors.push(...color); }
    m.indices.push(base, base + 1, base + 2);
  };
  // un cuadrilátero con sus dos caras: afuera `out`, adentro `inn`
  m.quad2 = (a, b, c, d, out, inn) => { m.tri(a, b, c, out); m.tri(a, c, d, out); m.tri(a, c, b, inn); m.tri(a, d, c, inn); };
  m.quad = (a, b, c, d, color) => { m.tri(a, b, c, color); m.tri(a, c, d, color); };
  return m;
}

/**
 * UNA LÁMINA ALREDEDOR DEL CUERPO, de `y0` a `y1`: a cada altura una elipse de semiejes (adelante `rx`,
 * de lado `rz`) que va de abajo (`r0`) a arriba (`r1`), y abierta al frente medio ángulo `open` (abajo
 * `open0`, arriba `open1`). El ángulo cuenta desde adelante (+X).
 */
function shell(m, { y0, y1, r0, r1, open0, open1, rows = 6, cols = 18, out, inn }) {
  const at = (j, i) => {
    const t = j / rows, y = y0 + (y1 - y0) * t, rx = r0[0] + (r1[0] - r0[0]) * t, rz = r0[1] + (r1[1] - r0[1]) * t;
    const open = open0 + (open1 - open0) * t;
    const a = open + (TAU - 2 * open) * (i / cols);
    return [rx * Math.cos(a), y, rz * Math.sin(a)];
  };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    // los vértices en el orden que deja la normal hacia afuera
    m.quad2(at(j, i), at(j + 1, i), at(j + 1, i + 1), at(j, i + 1), out, inn);
  }
}

/**
 * UN CASQUETE DE ESFERA alrededor de `c`, de radio `r`, desde el ángulo `lat0` hasta `lat1` (radianes desde arriba),
 * con sus dos caras; abierto al frente medio ángulo `open` (0: cerrado). Las filas bajan, así que el orden de los
 * vértices es el que deja la normal hacia afuera.
 */
function dome(m, { c, r, lat0 = 0, lat1, open = 0, rows = 5, cols = 20, out, inn }) {
  const at = (j, i) => {
    const lat = lat0 + ((lat1 - lat0) * j) / rows, a = open + ((TAU - 2 * open) * i) / cols;
    return [c[0] + r * Math.sin(lat) * Math.cos(a), c[1] + r * Math.cos(lat), c[2] + r * Math.sin(lat) * Math.sin(a)];
  };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) m.quad2(at(j, i), at(j, i + 1), at(j + 1, i + 1), at(j + 1, i), out, inn);
}

/** Un anillo (aro, corona) en el plano horizontal a la altura `y`: de radio `r`, alto `h` y grueso `w`. */
function band(m, { y, r, h, w = 0.6, color, n = 16, points = 0, tipH = 0, cx = 0, cz = 0, depthK = 1, base = false }) {
  const P = (a, rr, yy) => [cx + depthK * rr * Math.cos(a), yy, cz + rr * Math.sin(a)];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, b = ((i + 1) / n) * TAU;
    m.quad(P(a, r, y), P(a, r, y + h), P(b, r, y + h), P(b, r, y), color);             // afuera
    m.quad(P(a, r - w, y), P(b, r - w, y), P(b, r - w, y + h), P(a, r - w, y + h), dim(color, 0.8)); // adentro
    m.quad(P(a, r - w, y + h), P(b, r - w, y + h), P(b, r, y + h), P(a, r, y + h), color); // el borde de arriba
    if (base) {
      m.tri([cx, y, cz], P(a, r, y), P(b, r, y), dim(color, 0.85));
      m.tri([cx, y, cz], P(b, r, y), P(a, r, y), dim(color, 0.85));
    }
  }
  for (let i = 0; i < points; i++) {
    // las puntas de la corona: un triángulo con sus dos caras
    const a = (i / points) * TAU, d = Math.PI / points;
    const l = P(a - d * 0.6, r, y + h), rr = P(a + d * 0.6, r, y + h), t = P(a, r, y + h + tipH);
    m.tri(l, t, rr, color); m.tri(l, rr, t, dim(color, 0.8));
  }
}

/** La base se apoya en la parte superior del pelo y se centra sobre esa zona. */
function crownSeat(carved) {
  const { positions, skin } = carved;
  let top = -Infinity;
  for (let i = 0; i < skin.length; i++) {
    if (skin[i] === B.head) top = Math.max(top, positions[i * 3 + 1]);
  }
  let left = Infinity, right = -Infinity, back = Infinity, front = -Infinity;
  for (let i = 0; i < skin.length; i++) {
    const p = i * 3;
    if (skin[i] !== B.head || positions[p + 1] < top - 2) continue;
    const x = positions[p], z = positions[p + 2];
    left = Math.min(left, z); right = Math.max(right, z);
    back = Math.min(back, x); front = Math.max(front, x);
  }
  return {
    y: top + 0.04, r: K.crown.radiusCells, depthK: K.crown.depthK,
    cx: (front + back) / 2, cz: (left + right) / 2,
  };
}

const robes = new WeakMap();
const armBones = new Set([B.upperArmR, B.lowerArmR, B.upperArmL, B.lowerArmL]);

/** La túnica, las mangas y el manto comparten la superficie del vestido tallado. */
export function robedBody(carved, look) {
  let dressed = robes.get(carved);
  if (!dressed) robes.set(carved, dressed = new Map());
  const ink = look.robe[1] + look.mantle;
  if (dressed.has(ink)) return dressed.get(ink);
  const colors = carved.colors.slice(), positions = carved.positions.slice();
  const sleeve = rgb(look.robe[1]), mantle = rgb(look.mantle), waist = carved.joints[B.hips][1];
  for (let i = 0; i < carved.skin.length; i++) {
    const bone = carved.skin[i], p = i * 3;
    if (armBones.has(bone)) colors.set(sleeve, p);
    if (bone === B.hips || bone === B.spine) {
      const x = positions[p], y = positions[p + 1];
      const skirt = Math.max(0, 1 - y / waist);
      const fit = K.robe.fit + (K.robe.hemFit - K.robe.fit) * skirt;
      positions[p] *= K.robe.chestDepth + (K.robe.hemFit - K.robe.chestDepth) * skirt;
      positions[p + 2] *= fit;
      if (carved.normals[p] < -0.5 || x < -3.5) colors.set(mantle, p);
    }
  }
  const result = { ...carved, colors, positions };
  dressed.set(ink, result);
  return result;
}

/** Una caja (la ofrenda) centrada en `c`, de medidas `s`, alineada con el cuerpo. */
export function box(m, c, s, color) {
  const [x, y, z] = c, [hx, hy, hz] = s.map((v) => v / 2);
  const v = (i, j, k) => [x + i * hx, y + j * hy, z + k * hz];
  const faces = [
    [v(1, -1, -1), v(1, 1, -1), v(1, 1, 1), v(1, -1, 1), 0.85], [v(-1, -1, 1), v(-1, 1, 1), v(-1, 1, -1), v(-1, -1, -1), 0.7],
    [v(-1, 1, -1), v(-1, 1, 1), v(1, 1, 1), v(1, 1, -1), 1], [v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1), 0.6],
    [v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1), 0.8], [v(-1, -1, -1), v(-1, 1, -1), v(1, 1, -1), v(1, -1, -1), 0.8],
  ];
  for (const [a, b, cc, d, k] of faces) m.quad(a, b, cc, d, dim(color, k));
}

/** Repisa y caras biseladas de los recipientes, medidas desde el agarre de ambas manos. */
export function facetedGift(m, [x, y, z], [depth, , width], profile) {
  const corners = [[1, 0.59], [0.59, 1], [-0.59, 1], [-1, 0.59], [-1, -0.59], [-0.59, -1], [0.59, -1], [1, -0.59]];
  const rings = profile.map(([lift, scale]) => corners.map(([u, v]) => [x + u * depth * scale / 2, y + lift, z + v * width * scale / 2]));
  for (let level = 0; level < rings.length - 1; level++) {
    const a = rings[level], b = rings[level + 1], color = profile[level][2];
    for (let i = 0; i < corners.length; i++) {
      const j = (i + 1) % corners.length;
      m.quad(a[i], b[i], b[j], a[j], dim(color, i % 2 ? 0.84 : 1));
    }
  }
  const top = rings.at(-1), bottom = rings[0], topInk = profile.at(-1)[2];
  for (let i = 0; i < corners.length; i++) {
    const j = (i + 1) % corners.length;
    m.tri([x, top[0][1], z], top[j], top[i], topInk);
    m.tri([x, bottom[0][1], z], bottom[i], bottom[j], profile[0][2]);
  }
}

/** Herrajes y grabados en el plano frontal, con relieve suficiente para leerlos de lejos. */
export function giftSeal(m, [x, y, z], radius, color, points = 4) {
  const center = [x, y, z], n = points === 4 ? 4 : points * 2;
  const at = (i) => {
    const a = i / n * TAU, r = n > 4 && i % 2 ? radius * 0.42 : radius;
    return [x, y + r * Math.cos(a), z + r * Math.sin(a)];
  };
  for (let i = 0; i < n; i++) m.tri(center, at(i), at(i + 1), color);
}

/** LAS TINTAS DE UN REGALO de los Reyes: su cuerpo y su `giftStyle` (`materials.json → seasons.nativity.people`). */
export function giftInks(body, style) {
  return { body: rgb(body), metal: rgb(style.trim), dark: rgb(style.accent), enamel: rgb(style.seal), glow: rgb(style.glow) };
}

/**
 * EL CUERPO DE UN REGALO DE LOS REYES —el cofre de Melchor, el vaso de Gaspar, el relicario de Baltasar—, centrado
 * en `center` y del tamaño `size` (celdas). Lo usan el pesebre y los faroles (`lantern3d.js`), que tienen esas formas.
 */
export function giftBody(m, center, size, form, ink) {
  const [depth, , width] = size, [x, y, z] = center, { body, metal, dark } = ink;
  const front = x + depth / 2;
  if (form === "chest") {
    box(m, [x, y - 0.58, z], [depth, 3.35, width], body);
    box(m, [x, y - 1.99, z], [depth + 0.12, 0.37, width], dark);
    box(m, [x, y + 1.18, z], [depth + 0.12, 0.4, width], metal);
    box(m, [x - 0.12, y + 1.76, z], [depth * 0.94, 0.78, width * 0.96], dark);
    box(m, [x - 0.24, y + 2.22, z], [depth * 0.75, 0.16, width * 0.85], body);
    for (const side of [-1, 1]) {
      box(m, [front, y - 0.34, z + side * 2.32], [0.21, 2.74, 0.34], metal);
      box(m, [x - 0.19, y + 2.26, z + side * 1.94], [depth * 0.77, 0.12, 0.34], metal);
    }
  } else {
    const levels = GIFT_LEVELS[form === "vessel" ? "vessel" : "reliquary"].map(([lift, k, tint]) => [lift, k, ink[tint]]);
    facetedGift(m, center, size, levels);
  }
}

/** LAS PUNTAS DEL SELLO de cada forma: el cofre lleva el rombo, el vaso la de seis y el relicario la de ocho. */
export const SEAL_POINTS = { chest: 4, vessel: 6, reliquary: 8 };

function giftPieces(piece, center, look) {
  const { form } = look.giftStyle;
  const size = K.gift.sizeCells, [depth] = size, [x, y, z] = center;
  const ink = giftInks(look.gift, look.giftStyle), front = x + depth / 2;
  piece("spine", (m) => {
    giftBody(m, center, size, form, ink);
    // el sello al centro de su cara y del tamaño que cabe en ella, igual que en los faroles (`villaLights.js`)
    const points = SEAL_POINTS[form] || 8, sy = y + (SEAL_Y[form] ?? 0), r = SEAL_R[form] ?? 1.09;
    giftSeal(m, [front + 0.08, sy, z], r, ink.metal, points);
    giftSeal(m, [front + 0.10, sy, z], r * 0.65, ink.enamel);
  });
  piece("spine", (m) => {
    const sy = y + (SEAL_Y[form] ?? 0), r = SEAL_R[form] ?? 1.09;
    giftSeal(m, [front + 0.12, sy, z], r * 0.36, ink.glow, form === "vessel" ? 4 : 6);
  }, true);
}

/**
 * UN TUBO por una polilínea de puntos `pts` (celdas), de radio `r`, con `n` caras y las dos puntas tapadas. El marco
 * de cada anillo se transporta de un tramo al siguiente, así el tubo no se tuerce en las curvas.
 */
export function tube(m, pts, r, color, n = 8) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const tangents = pts.map((p, i) => unit(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)])));
  let side = unit(cross(tangents[0], Math.abs(tangents[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const rings = pts.map((p, i) => {
    const t = tangents[i];
    side = unit(cross(cross(t, side), t));
    const up = cross(t, side);
    return Array.from({ length: n }, (_, k) => {
      const a = (k / n) * TAU, c = Math.cos(a) * r, s = Math.sin(a) * r;
      return [p[0] + side[0] * c + up[0] * s, p[1] + side[1] * c + up[1] * s, p[2] + side[2] * c + up[2] * s];
    });
  });
  // una tinta por cara alrededor del tubo: luz de un lado y sombra del otro, como las caras de un vóxel
  const ink = (k) => dim(color, 0.72 + 0.28 * Math.cos(((k + 0.5) / n) * TAU - 0.6));
  for (let i = 0; i + 1 < rings.length; i++) {
    const a = rings[i], b = rings[i + 1];
    for (let k = 0; k < n; k++) { const j = (k + 1) % n; m.quad(a[k], a[j], b[j], b[k], ink(k)); }
  }
  for (const [ring, p, flip] of [[rings[0], pts[0], true], [rings.at(-1), pts.at(-1), false]]) {
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n;
      if (flip) m.tri(p, ring[j], ring[k], dim(color, 0.8)); else m.tri(p, ring[k], ring[j], dim(color, 0.8));
    }
  }
}

/**
 * EL CAYADO: un palo vertical de `y0` a `y1` en (x, z) que arriba se dobla hacia adelante en un gancho redondo
 * (`avatars.json → costumes.staff.hookCells`, cuánto da la vuelta `hookDeg`): un solo tubo, sin costuras ni aristas.
 */
function staffPoints(x, z, y0, y1) {
  const R = K.staff.hookCells, turn = (K.staff.hookDeg * Math.PI) / 180, arc = 12;
  const pts = [[x, y0, z], [x, y1 - R * 0.5, z], [x, y1, z]];
  for (let i = 1; i <= arc; i++) {
    const a = (i / arc) * turn;
    pts.push([x + R - R * Math.cos(a), y1 + R * Math.sin(a), z]);
  }
  return pts;
}
function staff(m, x, z, y0, y1, r, color) {
  tube(m, staffPoints(x, z, y0, y1), r, color);
}

/**
 * EL BASTÓN A FRANJAS: el mismo cayado partido en tramos de `stripeCells` de largo, cada uno de la tinta que le
 * toca. Un tramo comparte su punta con el siguiente, así no queda costura.
 */
function stripedStaff(m, pts, r, inks, stripe) {
  const dense = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const n = Math.max(1, Math.ceil(L / (stripe / 3)));
    for (let k = 1; k <= n; k++) dense.push([0, 1, 2].map((j) => a[j] + (b[j] - a[j]) * (k / n)));
  }
  let run = [dense[0]], walked = 0, band = 0;
  for (let i = 1; i < dense.length; i++) {
    const a = dense[i - 1], b = dense[i];
    walked += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    run.push(b);
    if (walked >= stripe || i === dense.length - 1) {
      tube(m, run, r, rgb(inks[band % inks.length]));
      run = [b]; walked = 0; band++;
    }
  }
}

/**
 * UNA CAJA ORIENTADA, como un vóxel: centro `c`, ejes `e` = [largo, ancho, grueso] (unitarios y de mano derecha) y
 * medias medidas `h`. Las caras se sombrean igual que `box`: lo de arriba claro, lo de abajo oscuro.
 */
function obox(m, c, e, h, color) {
  const v = (i, j, k) => [0, 1, 2].map((a) => c[a] + e[0][a] * i * h[0] + e[1][a] * j * h[1] + e[2][a] * k * h[2]);
  const faces = [
    [v(1, -1, -1), v(1, 1, -1), v(1, 1, 1), v(1, -1, 1)], [v(-1, -1, 1), v(-1, 1, 1), v(-1, 1, -1), v(-1, -1, -1)],
    [v(-1, 1, -1), v(-1, 1, 1), v(1, 1, 1), v(1, 1, -1)], [v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1)],
    [v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1)], [v(-1, -1, -1), v(-1, 1, -1), v(1, 1, -1), v(1, -1, -1)],
  ];
  for (const [a, b, cc, d] of faces) {
    // la normal de la cara (la misma que arma `m.tri`): arriba clara, abajo oscura, adelante un poco más clara
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [cc[0] - a[0], cc[1] - a[1], cc[2] - a[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    m.quad(a, b, cc, d, dim(color, 0.79 + 0.21 * (n[1] / l) + 0.06 * (n[0] / l)));
  }
}

/**
 * UN ALA DE PLUMAS, tallada como el resto de la gente de Tsuru: vóxeles alargados, no un abanico de triángulos.
 * Nace en el omóplato (`root`) y se abre hacia afuera y un poco hacia atrás (`sweepDeg`); por arriba corre el hueso
 * del ala, que sube hasta la muñeca y baja a la punta (`edgeCells`, pares [afuera, alto]). De él cuelgan dos capas:
 * adelante las cobertoras, cortas y claras, y detrás las plumas de vuelo, que se alargan hacia la punta y se abren
 * en abanico (`fanDeg`). Cada pluma es una caja con una punta más angosta, así el borde de abajo sale dentado.
 * `side`: +1 la derecha (+Z), -1 la izquierda.
 */
function wing(m, root, side, lit, shade, back) {
  const W = K.wings, sweep = (W.sweepDeg * Math.PI) / 180;
  const out = [-Math.sin(sweep), 0, side * Math.cos(sweep)], up = [0, 1, 0];
  const fwd = [Math.cos(sweep), 0, side * Math.sin(sweep)];
  const at = (a, b, f = 0) => [0, 1, 2].map((k) => root[k] + out[k] * a + up[k] * b + fwd[k] * f);
  const edge = (a) => {
    const E = W.edgeCells;
    for (let i = 1; i < E.length; i++) {
      if (a <= E[i][0]) { const t = (a - E[i - 1][0]) / (E[i][0] - E[i - 1][0]); return E[i - 1][1] + (E[i][1] - E[i - 1][1]) * t; }
    }
    return E.at(-1)[1];
  };
  const span = W.edgeCells.at(-1)[0];
  // los ejes de una pluma que cuelga del hueso inclinada `tilt` hacia afuera: largo, ancho y grueso, de mano derecha
  const axes = (tilt) => {
    const down = [0, 1, 2].map((k) => -up[k] * Math.cos(tilt) + out[k] * Math.sin(tilt));
    const across = [0, 1, 2].map((k) => out[k] * Math.cos(tilt) + up[k] * Math.sin(tilt));
    const normal = [down[1] * across[2] - down[2] * across[1], down[2] * across[0] - down[0] * across[2], down[0] * across[1] - down[1] * across[0]];
    return [down, across, normal];
  };
  const feather = (a, length, width, thick, f, tilt, ink) => {
    const e = axes(tilt), top = at(a, edge(a) + 0.4, f), body = length * 0.72;
    const c1 = [0, 1, 2].map((k) => top[k] + e[0][k] * body / 2);
    obox(m, c1, e, [body / 2, width / 2, thick / 2], ink);
    const c2 = [0, 1, 2].map((k) => top[k] + e[0][k] * (body + (length - body) / 2));
    obox(m, c2, e, [(length - body) / 2, width * 0.33, thick * 0.45], dim(ink, 0.94));
  };
  const count = W.flightCount;
  for (let i = 0; i < count; i++) {
    const k = i / (count - 1), a = 0.8 + k * (span - 1.6);
    const length = W.flightCells[0] + (W.flightCells[1] - W.flightCells[0]) * Math.sin(Math.min(1, k * 1.25) * Math.PI / 2) * (k > 0.85 ? 1 - (k - 0.85) * 1.6 : 1);
    feather(a, length, W.featherCells, W.thickCells, -W.thickCells * 0.6, (W.fanDeg * Math.PI) / 180 * k * k, i % 2 ? shade : lit);
  }
  for (let i = 0; i < count - 2; i++) {
    const k = i / (count - 3), a = 0.6 + k * (span - 3.2);
    feather(a, W.covertCells[0] + (W.covertCells[1] - W.covertCells[0]) * k, W.featherCells * 1.05, W.thickCells,
      W.thickCells * 0.45, (W.fanDeg * Math.PI) / 180 * 0.6 * k * k, i % 2 ? lit : back);
  }
  // el hueso del ala: una fila de vóxeles por el borde de arriba, del omóplato a la punta
  const steps = Math.ceil(span / 1.6);
  for (let i = 0; i < steps; i++) {
    const a0 = (i / steps) * span, a1 = ((i + 1) / steps) * span;
    const p0 = at(a0, edge(a0)), p1 = at(a1, edge(a1));
    const d = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], len = Math.hypot(...d);
    const e0 = d.map((v) => v / len), e2 = fwd;
    const e1 = [e2[1] * e0[2] - e2[2] * e0[1], e2[2] * e0[0] - e2[0] * e0[2], e2[0] * e0[1] - e2[1] * e0[0]];
    const thick = W.boneCells * (1 - 0.45 * (i / steps));
    obox(m, p0.map((v, k) => (v + p1[k]) / 2), [e0, e1, e2], [len / 2 + 0.15, thick / 2, W.thickCells * 0.9], back);
  }
}

/**
 * LAS PIEZAS DE UN TRAJE para un modelo tallado: [{ bone, mesh, key }] con la malla en celdas, relativa a la
 * articulación de su hueso. `look` son las tintas del personaje del pesebre (`materials.json →
 * seasons.nativity.people.<papel>` más `gold`, `light`, `wing*`); dice qué piezas lleva.
 */
export function costumePieces(carved, look, inks) {
  const J = carved.joints, at = (name) => J[B[name]];
  const neck = at("neck")[1], headBase = at("head")[1];
  const crown = headBase + K.headCells;
  const r = (name) => { const [x, y, z] = at(name); return [x, y, z]; };
  const mantle = rgb(look.mantle), gold = rgb(inks.gold);
  const out = [];
  const piece = (bone, build, unlit = false) => {
    const m = mesh();
    build(m);
    const j = r(bone);
    for (let i = 0; i < m.positions.length; i += 3) { m.positions[i] -= j[0]; m.positions[i + 1] -= j[1]; m.positions[i + 2] -= j[2]; }
    delete m.tri; delete m.quad; delete m.quad2;
    out.push({ bone, mesh: m, unlit });
  };
  if (look.veil) {
    // EL VELO, SOBRE EL PELO: una cúpula centrada en la cabeza, más ancha que la cabeza y el pelo, cerrada arriba y
    // abierta a la cara; de su borde cae por la espalda hasta pasar los hombros, un poco más ancha abajo
    const V = K.veil, hc = [at("head")[0], headBase + K.headCells / 2, at("head")[2]], R = V.radiusCells;
    const faceLat = (V.faceLatDeg * Math.PI) / 180, open = (V.openDeg * Math.PI) / 180;
    piece("head", (m) => {
      dome(m, { c: hc, r: R, lat1: faceLat, out: mantle, inn: dim(mantle, 0.8) });
      dome(m, { c: hc, r: R, lat0: faceLat, lat1: Math.PI / 2, open, rows: 3, out: mantle, inn: dim(mantle, 0.8) });
      const from = m.positions.length;
      shell(m, {
        y0: headBase - V.dropCells, y1: hc[1], r0: [R * V.flare, R * V.flare], r1: [R, R], open0: open, open1: open,
        rows: 4, out: mantle, inn: dim(mantle, 0.8),
      });
      // la cola cuelga del borde de la cúpula: centrada en la cabeza, no en el eje del cuerpo
      for (let i = from; i < m.positions.length; i += 3) { m.positions[i] += hc[0]; m.positions[i + 2] += hc[2]; }
    });
  }
  if (look.crown) {
    const C = K.crown;
    const rim = crownSeat(carved);
    piece("head", (m) => band(m, { ...rim, h: C.heightCells, color: gold, points: 6, tipH: C.tipCells, base: true }));
    piece("head", (m) => band(m, {
      ...rim, r: rim.r + 0.12, h: C.rimCells, w: 0.5, color: rgb(inks.light),
    }), true);
  }
  if (look.halo) piece("head", (m) => band(m, { y: crown + K.halo.liftCells, r: K.halo.radiusCells, h: 0.6, w: 1.1, color: rgb(inks.light), n: 20 }));
  if (look.staff) {
    const [sx, sz] = K.staff.atCells;
    piece("hips", (m) => staff(m, sx, sz, 0, crown + K.staff.aboveCells, K.staff.radiusCells, rgb(inks.gold)));
  }
  if (look.gift) {
    const [gx, gy] = K.gift.atCells;
    const center = [gx, neck - gy, 0];
    if (look.giftStyle) giftPieces(piece, center, look);
    else piece("spine", (m) => box(m, center, K.gift.sizeCells, rgb(look.gift)));
  }
  if (look.halo) {
    // las alas del ángel, desde los omóplatos
    const base = [-K.wings.backCells, neck - K.wings.downCells, 0];
    piece("spine", (m) => { for (const s of [1, -1]) wing(m, [base[0], base[1], s * K.wings.rootCells], s, rgb(inks.wingLit), rgb(inks.wingShade), rgb(inks.wingBack)); });
  }
  return out;
}

/**
 * ADÓNDE VAN LAS MANOS con ese traje, en celdas del marco de la persona: a los costados de la ofrenda, la
 * derecha al bastón, juntas al pecho para rezar, o abiertas (el ángel). null: las de su pose.
 */
export function costumeReach(carved, look) {
  const J = carved.joints, neck = J[B.neck][1];
  const pose = (R, L) => ({ R, L, elbowOut: K.robe.elbowOut });
  if (look.gift) { const [gx, gy] = K.gift.atCells, w = K.gift.sizeCells[2] / 2 + 0.6; return pose([gx, neck - gy, w], [gx, neck - gy, -w]); }
  if (look.staff) { const [sx, sz] = K.staff.atCells; return pose([sx, neck - K.staff.gripDownCells, sz], [K.pray.forwardCells, neck - K.pray.downCells, -1]); }
  if (look.veil) {
    const { forwardCells: x, downCells, halfSpreadCells: z } = K.pray;
    return pose([x, neck - downCells, z], [x, neck - downCells, -z]);
  }
  if (look.halo) return { R: [3, neck + 2, 13], L: [3, neck + 2, -13] };
  return null;
}

/**
 * LA FIGURA DEL PESEBRE como persona de Tsuru: el perfil (su peinado, su barba, su estatura del reparto en
 * `avatars.json → nativity.cast`; su piel, su pelo y su túnica de las tintas del pesebre) para el papel `role`.
 * `people` es `materials.json → seasons.nativity.people`.
 */
export function nativityProfile(role, people) {
  const cast = AVATARS.nativity.cast[role], look = people[role];
  if (!cast || !look) return null;
  return {
    v: 2, body: "standard", height: cast.height || 0, weight: 0,
    ...headProfile(cast, look),
    // El vestido largo da la forma del cuerpo de la túnica y sus pliegues.
    top: null, bottom: null, dress: { id: "long", color: look.robe[2] },
    shoes: { id: "sandals", color: look.robe[0] }, bag: null, accessories: [],
    wheelchair: { enabled: false, model: "classic", color: "#2b2f36" },
  };
}


/**
 * LO QUE LLEVA TU PERSONAJE EN LA MANO (la tienda de temporada): `held` = { cane: "candy" | "wood" | null,
 * lantern: { color, trim, glow } | null }. El bastón es el cayado de José en la mano derecha; el farol cuelga de
 * su gancho, o de la mano izquierda si no hay bastón. Y lo de la gente de la feria: `food` = { form, ink, base } en la
 * derecha, o `phone` tomando una foto con las dos. Devuelve piezas como `costumePieces`.
 */
export function heldPieces(carved, held) {
  if (!held) return [];
  const J = carved.joints, H = K.held, out = [];
  const crown = J[B.head][1] + K.headCells;
  const piece = (bone, build, unlit = false) => {
    const m = mesh();
    build(m);
    const j = J[B[bone]];
    for (let i = 0; i < m.positions.length; i += 3) { m.positions[i] -= j[0]; m.positions[i + 1] -= j[1]; m.positions[i + 2] -= j[2]; }
    delete m.tri; delete m.quad; delete m.quad2;
    out.push({ bone, mesh: m, unlit });
  };
  // el farol es el regalo de un rey (`lantern3d.js`), colgado de `top` y del alto `lanternCells`
  const hang = (bone, top) => {
    const { lit, glow } = lanternMeshes(held.lantern, H.lanternCells / LANTERN_HEIGHT_CELLS);
    for (const [M, unlit] of [[lit, false], [glow, true]]) piece(bone, (m) => {
      for (let i = 0; i < M.positions.length; i += 3) {
        m.positions.push(M.positions[i] + top[0], M.positions[i + 1] + top[1], M.positions[i + 2] + top[2]);
      }
      m.normals.push(...M.normals); m.colors.push(...M.colors); m.indices.push(...M.indices);
    }, unlit);
  };
  if (held.food) piece("hips", (m) => foodPiece(m, handAt(J, H.food.restCells), held.food, H.food));
  if (held.phone) piece("hips", (m) => { const P = H.phone, at = handAt(J, P.atCells); box(m, at, P.sizeCells, rgb(P.ink)); box(m, [at[0] - P.sizeCells[0] / 2 - 0.02, at[1], at[2]], [0.05, P.sizeCells[1] * 0.84, P.sizeCells[2] * 0.88], rgb(P.screen)); });
  if (held.cane) {
    const [sx, sz] = K.staff.atCells;
    const pts = staffPoints(sx, sz, 0, crown + K.staff.aboveCells);
    piece("hips", (m) => {
      if (held.cane === "wood") {
        tube(m, pts, K.staff.radiusCells, rgb(H.wood));
        // dos nudos de la rama, un poco más gruesos
        for (const f of [0.38, 0.7]) {
          const y = pts[1][1] * f;
          tube(m, [[sx, y - 0.35, sz], [sx, y + 0.35, sz]], K.staff.radiusCells * 1.35, rgb(H.woodKnot));
        }
      } else stripedStaff(m, pts, K.staff.radiusCells, H.candy, H.stripeCells);
    });
    if (held.lantern) hang("hips", pts.at(-1));
  } else if (held.lantern) {
    // la mano izquierda va a un punto fijo del cuerpo (`heldReach`), así que el farol cuelga de ese punto
    const [f, down, side] = H.lanternHandCells, neck = J[B.neck][1];
    hang("hips", [f, neck - down - 0.6, side]);
  }
  return out;
}

// un punto medido desde el cuello: [adelante, abajo, a su derecha], en celdas
const handAt = (J, [f, down, side]) => [f, J[B.neck][1] - down, side];
/** LA COMIDA DE LOS PUESTOS, en la mano (`simulation.json → feriaLife.hand`): `at` es la mano que la agarra. */
function foodPiece(m, at, { form, ink, base }, F) {
  const [x, y, z] = at, top = rgb(ink), low = rgb(base);
  const lump = (c, s) => { box(m, c, [s, s * 0.6, s * 0.6], top); box(m, c, [s * 0.6, s, s * 0.6], top); box(m, c, [s * 0.6, s * 0.6, s], top); };   // un copo de vóxeles
  const rod = (h, r, ink) => tube(m, [[x, y - 0.6, z], [x, y + h, z]], r, ink, 6);
  if (form === "ball") { rod(3, F.stickR, low); lump([x, y + 3.6, z], 2.6); }
  else if (form === "cloud") { rod(3.2, F.stickR, low); lump([x, y + 5.4, z], 5.2); lump([x + 0.5, y + 7.2, z - 0.6], 3.4); }
  else if (form === "stick") { box(m, [x, y, z], [1.7, 1.8, 1.7], low); tube(m, [[x, y + 0.6, z], [x, y + 5, z]], 0.62, top, 6); }
  else if (form === "cone") { for (let i = 0; i < 4; i++) box(m, [x, y - 0.6 + i * 0.8, z], [0.7 + i * 0.5, 0.8, 0.7 + i * 0.5], low); lump([x, y + 3.6, z], 2.8); }
  else if (form === "cup") { for (let i = 0; i < 3; i++) box(m, [x, y - 0.6 + i, z], [1.7 + i * 0.3, 1, 1.7 + i * 0.3], low); lump([x, y + 2.7, z], 2.4); }
  else { box(m, [x + 0.8, y + 0.7, z - 0.8], [4.4, 0.4, 4.4], low); lump([x + 0.8, y + 1.3, z - 0.8], 2.6); }
}

/** ADÓNDE VAN LAS MANOS con lo que lleva: la derecha al bastón, la izquierda adelante con el farol. `bite` 0…1: la comida a la boca. */
export function heldReach(carved, held, bite = 0) {
  if (!held) return null;
  if (held.food) { const F = K.held.food, a = handAt(carved.joints, F.restCells), b = handAt(carved.joints, F.mouthCells); return { R: a.map((v, i) => v + (b[i] - v) * bite), from: a }; }
  if (held.phone) { const P = K.held.phone, [x, y, z] = handAt(carved.joints, P.atCells), w = P.sizeCells[2] / 2; return { R: [x - 0.6, y - 0.8, z + w], L: [x - 0.6, y - 0.8, z - w] }; }
  if (!held.cane && !held.lantern) return null;
  const J = carved.joints, neck = J[B.neck][1], out = {};
  if (held.cane) { const [sx, sz] = K.staff.atCells; out.R = [sx, neck - K.staff.gripDownCells, sz]; }
  if (held.lantern && !held.cane) {
    const [f, down, side] = K.held.lanternHandCells;
    out.L = [f, neck - down, side];
  }
  out.elbowOut = K.robe.elbowOut;
  return out;
}
