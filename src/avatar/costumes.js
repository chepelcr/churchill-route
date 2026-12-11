// src/avatar/costumes.js — LOS TRAJES DEL PESEBRE: piezas en 3D que cuelgan de los huesos de una persona de Tsuru.
//
// La túnica y el manto son CÁSCARAS ABIERTAS: con aire entre ellas y el cuerpo, abiertas al frente y más anchas
// abajo, no pintadas sobre la piel. El velo es una capucha abierta a la cara, y la corona, la aureola, las alas,
// el bastón y la ofrenda son lo que son. Cada pieza se arma en CELDAS del modelo tallado —sus medidas salen de las
// articulaciones, así una figura alta tiene la túnica larga—, relativa a la articulación del hueso del que cuelga,
// y con las DOS caras de cada lámina (adentro un tono más oscuro): por la abertura se ve el forro.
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
 * `open0`, arriba `open1`). `back` la deja sólo atrás (un manto). El ángulo cuenta desde adelante (+X).
 */
function shell(m, { y0, y1, r0, r1, open0, open1, rows = 6, cols = 18, out, inn, back = false }) {
  const at = (j, i) => {
    const t = j / rows, y = y0 + (y1 - y0) * t, rx = r0[0] + (r1[0] - r0[0]) * t, rz = r0[1] + (r1[1] - r0[1]) * t;
    const open = open0 + (open1 - open0) * t, a0 = back ? Math.PI / 2 + open : open, a1 = back ? 1.5 * Math.PI - open : TAU - open;
    const a = a0 + (a1 - a0) * (i / cols);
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
function band(m, { y, r, h, w = 0.6, color, n = 16, points = 0, tipH = 0, cx = 0, cz = 0 }) {
  const P = (a, rr, yy) => [cx + rr * Math.cos(a), yy, cz + rr * Math.sin(a)];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, b = ((i + 1) / n) * TAU;
    m.quad(P(a, r, y), P(a, r, y + h), P(b, r, y + h), P(b, r, y), color);             // afuera
    m.quad(P(a, r - w, y), P(b, r - w, y), P(b, r - w, y + h), P(a, r - w, y + h), dim(color, 0.8)); // adentro
    m.quad(P(a, r - w, y + h), P(b, r - w, y + h), P(b, r, y + h), P(a, r, y + h), color); // el borde de arriba
  }
  for (let i = 0; i < points; i++) {
    // las puntas de la corona: un triángulo con sus dos caras
    const a = (i / points) * TAU, d = Math.PI / points;
    const l = P(a - d * 0.6, r, y + h), rr = P(a + d * 0.6, r, y + h), t = P(a, r, y + h + tipH);
    m.tri(l, t, rr, color); m.tri(l, rr, t, dim(color, 0.8));
  }
}

const sleeves = new WeakMap();
const armBones = new Set([B.upperArmR, B.lowerArmR, B.upperArmL, B.lowerArmL]);

/** Ajusta el forro bajo la túnica y viste las mangas hasta la muñeca. */
export function robedBody(carved, look) {
  let dressed = sleeves.get(carved);
  if (!dressed) sleeves.set(carved, dressed = new Map());
  const ink = look.robe[2];
  if (dressed.has(ink)) return dressed.get(ink);
  const colors = carved.colors.slice(), positions = carved.positions.slice(), cloth = rgb(ink);
  for (let i = 0; i < carved.skin.length; i++) {
    const bone = carved.skin[i];
    if (armBones.has(bone)) colors.set(cloth, i * 3);
    if (bone === B.hips || bone === B.spine) {
      const inset = bone === B.hips ? 0.71 : 0.8;
      positions[i * 3] *= inset;
      positions[i * 3 + 2] *= inset;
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
  const neck = at("neck")[1], headBase = at("head")[1], shoulder = Math.abs(at("upperArmR")[2]);
  const crown = headBase + K.headCells, robeTop = neck - K.robe.collarCells;
  const r = (name) => { const [x, y, z] = at(name); return [x, y, z]; };
  const robe = rgb(look.robe[1]), robeIn = rgb(look.robe[0]), mantle = rgb(look.mantle), gold = rgb(inks.gold);
  const out = [];
  const piece = (bone, build, unlit = false) => {
    const m = mesh();
    build(m);
    const j = r(bone);
    for (let i = 0; i < m.positions.length; i += 3) { m.positions[i] -= j[0]; m.positions[i + 1] -= j[1]; m.positions[i + 2] -= j[2]; }
    delete m.tri; delete m.quad; delete m.quad2;
    out.push({ bone, mesh: m, unlit });
  };
  const half = shoulder + K.armCells; // de hombro a hombro con los brazos
  const waist = at("hips")[1], waistR = [K.robe.depthCells, shoulder - 0.4];
  const openBottom = (K.robe.openBottomDeg * Math.PI) / 180, openTop = (K.robe.openTopDeg * Math.PI) / 180;
  // El ruedo se abre abajo. Arriba la tela ciñe el torso y las mangas salen por fuera.
  piece("hips", (m) => {
    shell(m, {
      y0: K.robe.hemCells, y1: waist,
      r0: [K.robe.depthCells * K.robe.flare + K.robe.gapCells, half * K.robe.flare + K.robe.gapCells],
      r1: waistR, open0: openBottom, open1: openTop, out: robe, inn: robeIn,
    });
    shell(m, {
      y0: waist, y1: robeTop, r0: waistR, r1: [K.robe.depthCells, shoulder - 1.25],
      open0: openTop, open1: openTop, out: robe, inn: robeIn,
    });
  });
  // EL MANTO: de los hombros a la pantorrilla, por la espalda, un poco más afuera que la túnica
  piece("spine", (m) => shell(m, {
    y0: neck * K.mantle.lowK, y1: neck + K.mantle.riseCells,
    r0: [K.robe.depthCells * K.robe.flare + K.mantle.gapCells, half * K.robe.flare + K.mantle.gapCells],
    r1: [K.robe.depthCells + K.mantle.gapCells, half + K.mantle.gapCells],
    open0: (K.mantle.openDeg * Math.PI) / 180, open1: (K.mantle.openDeg * Math.PI) / 180, back: true,
    out: mantle, inn: dim(mantle, 0.78),
  }));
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
    const C = K.crown, [hx, , hz] = at("head");
    const rim = { y: crown + C.liftCells, r: C.radiusCells, cx: hx - 0.8, cz: hz };
    piece("head", (m) => band(m, { ...rim, h: C.heightCells, color: gold, points: 6, tipH: C.tipCells }));
    piece("head", (m) => band(m, {
      ...rim, y: rim.y - 0.21, r: rim.r + 0.16, h: C.rimCells, w: 0.5, color: rgb(inks.light),
    }), true);
  }
  if (look.halo) piece("head", (m) => band(m, { y: crown + K.halo.liftCells, r: K.halo.radiusCells, h: 0.6, w: 1.1, color: rgb(inks.light), n: 20 }));
  if (look.staff) {
    const [sx, sz] = K.staff.atCells;
    piece("hips", (m) => staff(m, sx, sz, 0, crown + K.staff.aboveCells, K.staff.radiusCells, rgb(inks.gold)));
  }
  if (look.gift) {
    const [gx, gy] = K.gift.atCells;
    piece("spine", (m) => box(m, [gx, neck - gy, 0], K.gift.sizeCells, rgb(look.gift)));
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
  if (look.gift) { const [gx, gy] = K.gift.atCells, w = K.gift.sizeCells[2] / 2 + 0.6; return { R: [gx, neck - gy, w], L: [gx, neck - gy, -w] }; }
  if (look.staff) { const [sx, sz] = K.staff.atCells; return { R: [sx, neck - K.staff.gripDownCells, sz], L: [K.pray.forwardCells, neck - K.pray.downCells, -1] }; }
  if (look.veil) return { R: [K.pray.forwardCells, neck - K.pray.downCells, 0.8], L: [K.pray.forwardCells, neck - K.pray.downCells, -0.8] };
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
    // la túnica de abajo en el tono claro de su manto de color: por la abertura de adelante se ve que va abierto
    top: null, bottom: null, dress: { id: "long", color: look.robe[2] },
    shoes: { id: "sandals", color: look.robe[0] }, bag: null, accessories: [],
    wheelchair: { enabled: false, model: "classic", color: "#2b2f36" },
  };
}
