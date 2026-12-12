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
import { BONES } from "./voxel.js";

const K = AVATARS.costumes;
const B = Object.fromEntries(BONES.map((b, i) => [b, i]));
const TAU = Math.PI * 2;
const rgb = (hex) => { const n = parseInt(hex.slice(1, 7), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const dim = (c, k) => c.map((v) => v * k);

/** Una malla que se va armando: triángulos con su color y su normal de cara. */
function mesh() {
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
function box(m, c, s, color) {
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
function facetedGift(m, [x, y, z], [depth, , width], profile) {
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
function giftSeal(m, [x, y, z], radius, color, points = 4) {
  const center = [x, y, z], n = points === 4 ? 4 : points * 2;
  const at = (i) => {
    const a = i / n * TAU, r = n > 4 && i % 2 ? radius * 0.42 : radius;
    return [x, y + r * Math.cos(a), z + r * Math.sin(a)];
  };
  for (let i = 0; i < n; i++) m.tri(center, at(i), at(i + 1), color);
}

function giftPieces(piece, center, look) {
  const { form, trim, accent, seal, glow } = look.giftStyle;
  const size = K.gift.sizeCells, [depth, , width] = size, [x, y, z] = center;
  const body = rgb(look.gift), metal = rgb(trim), dark = rgb(accent), enamel = rgb(seal);
  const front = x + depth / 2;
  piece("spine", (m) => {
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
      const levels = form === "vessel"
        ? [[-2.18, 0.69, metal], [-1.7, 0.72, body], [-0.76, 1, body], [0.45, 1, metal],
          [0.75, 1, body], [1.65, 0.63, dark], [1.97, 0.55, metal], [2.45, 0.35, dark],
          [2.85, 0.24, metal]]
        : [[-2.20, 0.76, metal], [-1.87, 0.97, dark], [-1.46, 0.98, body], [-0.68, 1, body],
          [0.54, 1, metal], [0.86, 0.98, body], [1.94, 0.72, body], [2.22, 0.37, metal],
          [2.64, 0.23, metal]];
      facetedGift(m, center, size, levels);
    }
    const points = form === "chest" ? 4 : form === "vessel" ? 6 : 8;
    giftSeal(m, [front + 0.08, y, z], 1.09, metal, points);
    giftSeal(m, [front + 0.10, y, z], 0.71, enamel);
  });
  piece("spine", (m) => {
    giftSeal(m, [front + 0.12, y, z], 0.39, rgb(glow), form === "vessel" ? 4 : 6);
  }, true);
}

/** Un palo vertical (el bastón) de `y0` a `y1` en (x, z), con su gancho arriba. */
function staff(m, x, z, y0, y1, r, color) {
  const n = 6, P = (a, y, cx = x, cz = z) => [cx + r * Math.cos(a), y, cz + r * Math.sin(a)];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, b = ((i + 1) / n) * TAU;
    m.quad(P(a, y0), P(a, y1), P(b, y1), P(b, y0), dim(color, 0.75 + 0.25 * Math.cos(a - 0.6)));
  }
  // el gancho: un cuarto de vuelta hacia adelante
  let last = [x, y1, z];
  for (let k = 1; k <= 4; k++) {
    const a = (k / 4) * Math.PI, p = [x + Math.sin(a) * r * 4, y1 + Math.sin(a * 0.5) * r * 3.2, z];
    m.quad([last[0], last[1] - r, last[2] - r], [last[0], last[1] + r, last[2] + r], [p[0], p[1] + r, p[2] + r], [p[0], p[1] - r, p[2] - r], color);
    last = p;
  }
}

/** Un ala de plumas: un abanico desde la espalda hacia atrás, arriba y afuera (`side` +1 derecha, -1 izquierda). */
function wing(m, base, side, span, lit, shade, back) {
  const feathers = 7;
  for (let i = 0; i < feathers; i++) {
    const k0 = i / feathers, k1 = (i + 1) / feathers;
    const tip = (k) => [base[0] - span * (0.35 + 0.25 * k), base[1] + span * (0.95 - 0.85 * k), base[2] + side * span * (0.35 + 0.65 * k)];
    const a = tip(k0), b = tip(k1);
    m.tri(base, side > 0 ? a : b, side > 0 ? b : a, i % 2 ? lit : shade);
    m.tri(base, side > 0 ? b : a, side > 0 ? a : b, back);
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
    piece("spine", (m) => { for (const s of [1, -1]) wing(m, [base[0], base[1], s * 2], s, K.wings.spanCells, rgb(inks.wingLit), rgb(inks.wingShade), rgb(inks.wingBack)); });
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
    skin: look.skin, facial_hair: cast.facial || "none",
    hair: { style: cast.hair || "short", color: look.hair },
    // El vestido largo da la forma del cuerpo de la túnica y sus pliegues.
    top: null, bottom: null, dress: { id: "long", color: look.robe[2] },
    shoes: { id: "sandals", color: look.robe[0] }, bag: null, accessories: [],
    wheelchair: { enabled: false, model: "classic", color: "#2b2f36" },
  };
}
