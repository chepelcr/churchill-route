// src/avatar/voxel.js — EL AVATAR DE TSURU, TALLADO EN VÓXELES.
//
// Cada parte del cuerpo se talla de sus TRES vistas de pixel art, de pie y en el cuadro 0, sin contorno:
//
//   V(parte) = (Frente(parte) ∪ Espalda(parte)) ∧ Lado(parte) ∧ Planta(parte)
//
// donde cada vista es la CAPA PROPIA de la parte (`composeAvatar(…, { parts: true })`): de lado, Tsuru pinta
// el torso encima del brazo cercano, así que el dibujo terminado no puede decir dónde está ese brazo, y la
// capa propia sí. Lo que no sale solo, y cómo se resuelve aquí:
//
//   * LA PIERNA SE TALLA ENTERA y se corta en la rodilla y el tobillo del FRENTE: el lado tiene el muslo una
//     fila más largo, y tallada por tramos quedaba una fila vacía en la rodilla. Lo mismo el brazo.
//   * EL PELO es frente ∪ espalda ∧ lado: de frente el pelo de atrás está tapado por la cabeza, y la espalda
//     lo muestra entero. Sin la espalda, la nuca de un pelo corto salía calva.
//   * LA PLANTA REDONDEA (`avatars.json → voxel.plan`): desde arriba una cabeza cuadrada se nota. Cada fila
//     se recorta a una superelipse de su propio ancho y fondo.
//   * LO QUE SÓLO PINTA no se talla: anteojos, aretes, collar. Su color cae en la cara de la parte que los
//     lleva, por la regla de quién pinta encima de quién (`voxel.paintOver`).
//   * LOS BOLSOS (salvo la mochila, que las vistas sí cuentan bien) toman su silueta del FRENTE y un fondo
//     AUTORADO (`voxel.bags`: delante del torso, al centro, o en la mano): de frente el bolso cruzado cuelga
//     adelante y de lado detrás, y tallado con las dos vistas quedaba donde no está.
//
// El COLOR de cada cara sale de la vista hacia la que mira: el dibujo terminado si en esa celda manda la
// misma parte (o una que puede pintarle encima: el pelo sobre la frente, los tirantes sobre el torso); si no,
// la capa propia de la parte (el antebrazo detrás de una manga corta). La tapa toma su fila de frente y la
// cara de abajo es el lado más oscuro.
//
// El resultado es UNA malla en celdas, con el índice de hueso de cada vértice (16 huesos, `BONES`), lista
// para un `SkinnedMesh`: cada parte es rígida en su hueso. Puro: sin DOM ni three.js, para correr en un
// Worker y en Node.
import AVATARS from "../assets/avatars.json" with { type: "json" };
import { carveHead } from "./heads.js";
import { greedy, rgb } from "./mesh.js";
import { composeAvatar } from "./tsuru/compose.js";
import { DEFAULT_AVATAR } from "./tsuru/schema.js";

export const BONES = ["hips", "spine", "neck", "head",
  "upperArmR", "lowerArmR", "handR", "upperArmL", "lowerArmL", "handL",
  "thighR", "shinR", "footR", "thighL", "shinL", "footL"];
export const PARENT = [-1, 0, 1, 2, 1, 4, 5, 1, 7, 8, 0, 10, 11, 0, 13, 14];
const B = Object.fromEntries(BONES.map((b, i) => [b, i]));

const VOX = AVATARS.voxel;

// Los grupos que se tallan, en orden de PRIORIDAD (el último gana la celda que dos reclaman), y a qué hueso va.
// Los miembros se cortan por filas después; `paint` son las partes que sólo dan color.
const GROUPS = [
  { id: "hips", parts: ["hips"], bone: "hips", plan: "hips" },
  { id: "neck", parts: ["neck"], bone: "neck", plan: "head" },
  { id: "legR", parts: ["legR.thigh", "legR.shin", "legR.shoe"], limb: ["thighR", "shinR", "footR"], plan: "limb" },
  { id: "legL", parts: ["legL.thigh", "legL.shin", "legL.shoe"], limb: ["thighL", "shinL", "footL"], plan: "limb" },
  { id: "torso", parts: ["torso"], bone: "spine", plan: "torso" },
  { id: "skirt", parts: ["skirt"], bone: "hips", plan: "skirt" },
  // el bolso ANTES que los brazos: la bolsa de tela cuelga al costado y el brazo va por delante
  { id: "bag", parts: ["bag"], bone: "spine", plan: "box" },
  { id: "armR", parts: ["armR.upper", "armR.lower", "armR.hand"], limb: ["upperArmR", "lowerArmR", "handR"], plan: "limb" },
  { id: "armL", parts: ["armL.upper", "armL.lower", "armL.hand"], limb: ["upperArmL", "lowerArmL", "handL"], plan: "limb" },
  { id: "head", parts: ["head"], bone: "head", plan: "head", nose: true },
  { id: "hair", parts: ["hair"], bone: "head", plan: "head", back: true },
  { id: "acc.scarf", parts: ["acc.scarf"], bone: "spine", plan: "torso" },
  { id: "acc.headband", parts: ["acc.headband"], bone: "head", plan: "head" },
  { id: "acc.cap", parts: ["acc.cap"], bone: "head", plan: "head" },
  { id: "acc.hat", parts: ["acc.hat"], bone: "head", plan: "brim" },
];

/**
 * LA CORONILLA DE REFERENCIA, en filas: de los pies a lo alto de la cabeza —sin pelo ni sombrero— de una persona
 * de estatura media (la de omisión de Tsuru, con `height` 0). Es la vara con que todo se pasa a metros: el
 * `heightM` de quien dibuja es esta coronilla. Escalar a cada quien por su propio tope cancelaba la estatura
 * de Tsuru (dos filas por paso, `compose.js → proportion`) —la persona alta salía con la cabeza más chica en
 * vez de más alta— y encogía a quien llevara pelo alto o sombrero. Con una vara fija las dos cosas se suman.
 */
let crown = 0;
/**
 * CUÁNTO MÁS GRANDE O MÁS CHICA ES ESTA PERSONA ENTERA, además de las filas que Tsuru le suma o le quita por su
 * estatura (`avatars.json → stature`). La usan las dos capas: es la misma persona en 2D y en 3D.
 */
export const statureOf = (profile) => 1 + AVATARS.stature.stepK * (profile?.height || 0);

/** La cadera de una persona tallada, en filas desde el piso: de ahí sale su zancada (`gait.js → advanceGait`). */
export const hipRows = (carved) => carved.joints[BONES.indexOf("thighR")][1];

/** Las alturas de cadera, rodilla y tobillo (celdas) que el paso necesita (`gait.js → gaitPose`), del modelo tallado. */
export function rigOf(carved) {
  const at = (name) => carved.joints[BONES.indexOf(name)];
  return { hip: hipRows(carved), knee: at("shinR")[1], ankle: at("footR")[1], tall: carved.tall, crown: carved.crown };
}

export function crownRows() {
  if (!crown) {
    const f = composeAvatar({ ...DEFAULT_AVATAR, height: 0 }, { pose: "stand", motion: "idle", frame: 0, outline: false, parts: true, direction: "front" });
    crown = f.anchorY - layerBox(f.parts.layers.head)[0];
  }
  return crown;
}

/** Las tres vistas del cuadro 0, de pie y sin contorno, con el canal de partes. */
function views(profile) {
  const body = profile.wheelchair?.enabled ? { ...profile, wheelchair: { ...profile.wheelchair, enabled: false } } : profile;
  const opts = { pose: "stand", motion: "idle", frame: 0, outline: false, parts: true };
  return {
    front: composeAvatar(body, { ...opts, direction: "front" }),
    side: composeAvatar(body, { ...opts, direction: "right" }),
    back: composeAvatar(body, { ...opts, direction: "back" }),
  };
}

/**
 * Talla un perfil de Tsuru. Devuelve la malla en CELDAS (x lateral a la IZQUIERDA de la persona, y hacia
 * adelante, z hacia arriba desde el piso; el origen al centro de los pies), las articulaciones de los 16
 * huesos en esas mismas celdas, su tope en celdas (`tall`, pelo y sombrero incluidos) y la coronilla de
 * referencia (`crown`, la misma para todos: `crownRows`) con que se escala a metros.
 */
export function carveAvatar(profile) {
  return carve(profile, false);
}

/** Misma malla que el hueso head del NPC, sin mallar el cuerpo para una escultura. */
export function carveAvatarHead(profile) {
  return carve(profile, true);
}

function carve(profile, headOnly) {
  const V = views(profile);
  const W = V.front.width, H = V.front.height;
  const floor = V.front.anchorY; // la fila de abajo de los pies es floor - 1
  const lastFront = (part) => lastRow(V.front.parts.layers[part]);
  // ——— las máscaras de cada grupo en cada vista ———
  const mirror = (grid) => grid && grid.map((row) => [...row].reverse());
  const union = (views, parts) => {
    const out = Array.from({ length: H }, () => new Uint8Array(W));
    for (const view of views) {
      if (!view) continue;
      for (const part of parts) {
        const layer = view[part];
        if (!layer) continue;
        for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (layer[r][c]) out[r][c] = 1;
      }
    }
    return out;
  };
  const backLayers = Object.fromEntries(Object.entries(V.back.parts.layers).map(([k, g]) => [k, mirror(g)]));
  // ——— la rejilla de dueños: grupo por celda (x, y, fila), el último en el orden gana ———
  const N = W * W * H;
  const owner = new Int16Array(N).fill(-1);
  const headFront = new Int16Array(H).fill(-1); // la columna de lado más adelante de la cabeza, por fila
  const at = (x, y, r) => (r * W + y) * W + x;
  const groups = [];
  for (const G of GROUPS) {
    const present = G.parts.filter((p) => V.front.parts.layers[p] || V.side.parts.layers[p] || backLayers[p]);
    if (!present.length) continue;
    let F, S, group = G;
    const bagSpec = G.id === "bag" && profile.bag && profile.bag.id !== "backpack" ? VOX.bags[profile.bag.id] : null;
    if (bagSpec) {
      // EL BOLSO: su silueta de frente, y el fondo autorado contra el torso o contra el brazo
      F = union([V.front.parts.layers], present);
      const ref = union([V.side.parts.layers], bagSpec.depth === "arm"
        ? ["armL.upper", "armL.lower", "armR.upper", "armR.lower"] : ["torso"]);
      let lo = W, hi = -1;
      for (const row of ref) for (let c = 0; c < W; c++) if (row[c]) { if (c < lo) lo = c; if (c > hi) hi = c; }
      if (hi < 0) continue;
      const n = bagSpec.cells, mid0 = Math.round((lo + hi + 1) / 2 - n / 2);
      const [y0, y1] = bagSpec.depth === "front" ? [hi + 1, hi + n] : [mid0, mid0 + n - 1];
      S = Array.from({ length: H }, () => new Uint8Array(W));
      for (let r = 0; r < H; r++) if (F[r].some(Boolean)) for (let y = Math.max(0, y0); y <= Math.min(W - 1, y1); y++) S[r][y] = 1;
      group = { ...G, bone: bagSpec.bone || G.bone };
    } else {
      F = union([V.front.parts.layers, G.back !== false ? backLayers : null], present);
      S = union([V.side.parts.layers], present);
    }
    const gi = groups.push(group) - 1;
    const plan = VOX.plan[G.plan] || null;
    if (G.id === "head") for (let r = 0; r < H; r++) for (let c = W - 1; c >= 0; c--) if (S[r][c]) { headFront[r] = c; break; }
    for (let r = 0; r < H; r++) {
      let x0 = W, x1 = -1, y0 = W, y1 = -1;
      for (let c = 0; c < W; c++) { if (F[r][c]) { x0 = Math.min(x0, c); x1 = Math.max(x1, c); } if (S[r][c]) { y0 = Math.min(y0, c); y1 = Math.max(y1, c); } }
      if (x1 < 0 || y1 < 0) continue;
      const cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2, rx = (x1 - x0 + 1) / 2, ry = (y1 - y0 + 1) / 2;
      const n = plan?.exp ?? 0, slack = plan?.slack ?? 1;
      for (let x = x0; x <= x1; x++) {
        if (!F[r][x]) continue;
        for (let y = y0; y <= y1; y++) {
          if (!S[r][y]) continue;
          if (n && rx >= (plan.minHalf ?? 1.5) && ry >= (plan.minHalf ?? 1.5)) {
            const ux = Math.abs((x + 0.5 - cx) / rx), uy = Math.abs((y + 0.5 - cy) / ry);
            if (ux ** n + uy ** n > slack) continue;
          }
          owner[at(x, y, r)] = gi;
        }
      }
    }
  }
  // ——— LA NARIZ: lo que la vista de lado saca del perfil, con un ancho AUTORADO (`voxel.nose`) ———
  const headGi = groups.findIndex((G) => G.id === "head"), faceSide = V.side.parts.layers.face;
  if (headGi >= 0 && faceSide) {
    const half = VOX.nose.halfCells, x0 = Math.round(W / 2 - half), x1 = Math.round(W / 2 + half) - 1;
    for (let r = 0; r < H; r++) {
      if (headFront[r] < 0) continue;
      for (let c = headFront[r] + 1; c < W; c++) {
        if (!faceSide[r][c]) continue;
        for (let x = x0; x <= x1; x++) if (owner[at(x, c, r)] < 0) owner[at(x, c, r)] = headGi;
      }
    }
  }
  // ——— a qué hueso va cada celda: los miembros se cortan por las filas del frente ———
  const limbCut = (G) => {
    const [a, b] = G.limb[0].startsWith("thigh")
      ? [lastFront(`${G.id}.thigh`), lastFront(`${G.id}.shin`)]
      : [lastFront(`${G.id}.upper`), lastFront(`${G.id}.lower`)];
    return (r) => B[r <= a ? G.limb[0] : r <= b ? G.limb[1] : G.limb[2]];
  };
  const boneOf = groups.map((G) => (G.limb ? limbCut(G) : () => B[G.bone]));
  const bone = new Int8Array(N).fill(-1);
  // las cajas de cada hueso y de cada GRUPO: el pivote de la cabeza es la base de la cabeza, no la punta
  // del pelo largo que cuelga del mismo hueso
  const box = Array.from({ length: BONES.length }, () => [W, -1, W, -1, H, -1]); // x0 x1 y0 y1 r0 r1
  const gbox = groups.map(() => [W, -1, W, -1, H, -1]);
  const grow = (bx, x, y, r) => {
    if (x < bx[0]) bx[0] = x; if (x > bx[1]) bx[1] = x;
    if (y < bx[2]) bx[2] = y; if (y > bx[3]) bx[3] = y;
    if (r < bx[4]) bx[4] = r; if (r > bx[5]) bx[5] = r;
  };
  for (let r = 0; r < H; r++) for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = at(x, y, r), g = owner[i];
    if (g < 0) continue;
    const b = boneOf[g](r);
    bone[i] = b;
    grow(box[b], x, y, r);
    grow(gbox[g], x, y, r);
  }
  const groupBox = (id) => { const k = groups.findIndex((G) => G.id === id); return k >= 0 && gbox[k][1] >= 0 ? gbox[k] : null; };
  // ——— el color de cada cara ———
  const allowed = (G) => new Set([...G.parts, ...(VOX.paintOver[G.id] || [])]);
  const allow = groups.map(allowed);
  // LO QUE EL COSTADO NO REPITE (`voxel.sideSkip`): los rasgos de la cara siempre, y los lentes cerca del frente
  const SK = VOX.sideSkip, always = new Set(SK.always), nearFront = new Set(SK.nearFront);
  const sideSkips = (tag, r, c) => always.has(tag)
    || (nearFront.has(tag) && headFront[r] >= 0 && c > headFront[r] - SK.frontBandCells);
  const colorFrom = (view, layers, gi, r, c, side = false) => {
    const tag = view.parts.tags[r]?.[c];
    if (tag && allow[gi].has(tag) && !(side && sideSkips(tag, r, c))) return view.cells[r][c];
    for (const part of groups[gi].parts) {
      const own = layers[part]?.[r]?.[c];
      if (own) return own;
    }
    return null;
  };
  const fallback = groups.map((G) => dominant(V.front.parts.layers, G.parts) || dominant(V.side.parts.layers, G.parts) || "#888888");
  const faceColor = (gi, x, y, r, dir) => {
    let hex = null;
    if (dir === 2) hex = colorFrom(V.front, V.front.parts.layers, gi, r, x); // mira al frente: +y es adelante… ver abajo
    else if (dir === 3) hex = colorFrom(V.back, V.back.parts.layers, gi, r, W - 1 - x);
    else if (dir === 0 || dir === 1) hex = colorFrom(V.side, V.side.parts.layers, gi, r, y, true);
    else if (dir === 4) hex = colorFrom(V.front, V.front.parts.layers, gi, r, x) || colorFrom(V.side, V.side.parts.layers, gi, r, y, true);
    else hex = colorFrom(V.side, V.side.parts.layers, gi, r, y, true) || colorFrom(V.front, V.front.parts.layers, gi, r, x);
    const base = rgb(hex || fallback[gi]);
    return dir === 5 ? base.map((v) => v * VOX.underK) : base;
  };
  // ——— LAS ARTICULACIONES, en el marco del avatar: X adelante, Y arriba, Z a la DERECHA de la persona ———
  // (el de three, con la persona mirando a +X: así el renderer sólo gira y traslada). En la rejilla la
  // columna del frente crece hacia la izquierda de la persona —de frente, su izquierda cae a la derecha de la
  // pantalla—, así que Z = centro - x.
  const cx0 = W / 2, cy0 = W / 2;
  const P = (x, y, r) => [y - cy0, floor - r, cx0 - x];
  const headMesh = carveHead({ groups, gbox, owner, bone, at, faceColor, P, W, H, floor, headBone: B.head });
  if (headOnly) return headMesh;
  const mid = (b, k) => (box[b][k] + box[b][k + 1] + 1) / 2;
  const top = (b) => box[b][4];
  const has = (b) => box[b][1] >= 0;
  const joints = new Array(BONES.length);
  const center = (b) => [mid(b, 0), mid(b, 2)];
  const gmid = (bx, k) => (bx[k] + bx[k + 1] + 1) / 2;
  const torso = groupBox("torso") || box[B.spine], head = groupBox("head") || box[B.head];
  const hips = groupBox("hips") || box[B.hips];
  const hipRow = has(B.thighR) ? top(B.thighR) : hips[5] + 1;
  joints[B.hips] = P(W / 2, gmid(hips, 2), hipRow);
  joints[B.spine] = P(W / 2, gmid(torso, 2), torso[5] + 1);
  joints[B.neck] = P(W / 2, gmid(torso, 2), torso[4]);
  joints[B.head] = P(W / 2, gmid(head, 2), head[5] + 1);
  // LOS MIEMBROS, DE LAS VISTAS Y NO DE LOS VÓXELES: bajo un vestido largo el muslo y la canilla no tienen
  // vóxeles propios (son falda), pero la pierna sigue en su capa y el pie tiene que girar en el tobillo, no en
  // la cadera. El eje de la pierna es su canilla; el del brazo, su brazo.
  const frontBox = (part) => layerBox(V.front.parts.layers[part]);
  const sideBox = (part) => layerBox(V.side.parts.layers[part]);
  const axis = (part) => {
    const f = frontBox(part), sd = sideBox(part);
    return f && sd ? [(f[2] + f[3] + 1) / 2, (sd[2] + sd[3] + 1) / 2] : null;
  };
  for (const s of ["R", "L"]) {
    const arm = axis(`arm${s}.upper`);
    if (arm) {
      const at = (seg, bone) => { const f = frontBox(`arm${s}.${seg}`); if (f) joints[B[bone]] = P(arm[0], arm[1], f[0]); };
      at("upper", `upperArm${s}`); at("lower", `lowerArm${s}`); at("hand", `hand${s}`);
    }
    const leg = axis(`leg${s}.shin`) || axis(`leg${s}.thigh`);
    if (leg) {
      const at = (seg, bone) => { const f = frontBox(`leg${s}.${seg}`); if (f) joints[B[bone]] = P(leg[0], leg[1], f[0]); };
      at("thigh", `thigh${s}`); at("shin", `shin${s}`); at("shoe", `foot${s}`);
    }
  }
  if (joints[B.thighR]) joints[B.hips] = P(W / 2, gmid(hips, 2), floor - joints[B.thighR][1]);
  for (let b = 0; b < BONES.length; b++) if (!joints[b]) joints[b] = joints[PARENT[b]] ? [...joints[PARENT[b]]] : [0, 0, 0];
  const body = greedy(owner, bone, W, H, at, faceColor, P);
  const mesh = headMesh ? merge(body, headMesh) : body;
  const tall = floor - box.reduce((m, b) => (b[1] >= 0 ? Math.min(m, b[4]) : m), H);
  return { ...mesh, joints, tall, crown: crownRows(), bones: BONES, parent: PARENT };
}

/** Dos mallas en una: los índices de la segunda corren detrás de los vértices de la primera. */
function merge(a, b) {
  const nv = a.positions.length / 3;
  const cat = (x, y, T) => { const out = new T(x.length + y.length); out.set(x); out.set(y, x.length); return out; };
  const idx = new Uint32Array(a.indices.length + b.indices.length);
  idx.set(a.indices);
  for (let i = 0; i < b.indices.length; i++) idx[a.indices.length + i] = b.indices[i] + nv;
  return {
    positions: cat(a.positions, b.positions, Float32Array), normals: cat(a.normals, b.normals, Float32Array),
    colors: cat(a.colors, b.colors, Float32Array), skin: cat(a.skin, b.skin, Uint8Array), indices: idx,
  };
}

/** La caja [fila0, fila1, col0, col1] de lo pintado en una capa, o null. */
function layerBox(grid) {
  if (!grid) return null;
  let r0 = Infinity, r1 = -1, c0 = Infinity, c1 = -1;
  grid.forEach((row, r) => row.forEach((hex, c) => {
    if (!hex) return;
    if (r < r0) r0 = r; if (r > r1) r1 = r;
    if (c < c0) c0 = c; if (c > c1) c1 = c;
  }));
  return r1 < 0 ? null : [r0, r1, c0, c1];
}

/** La última fila con algo pintado de una capa (o -1). */
function lastRow(grid) {
  if (!grid) return -1;
  for (let r = grid.length - 1; r >= 0; r--) if (grid[r].some(Boolean)) return r;
  return -1;
}

/** El color que más celdas ocupa de unas partes en una vista: el respaldo de una cara sin dibujo. */
function dominant(layers, parts) {
  const n = new Map();
  for (const part of parts) {
    const g = layers[part];
    if (!g) continue;
    for (const row of g) for (const hex of row) if (hex) n.set(hex, (n.get(hex) || 0) + 1);
  }
  let best = null, most = 0;
  for (const [hex, k] of n) if (k > most) { best = hex; most = k; }
  return best;
}
