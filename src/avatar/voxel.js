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
import { carveShoes } from "./shoes.js";
import { greedy, rgb } from "./mesh.js";
import { composeAvatar } from "./tsuru/compose.js";
import { DEFAULT_AVATAR } from "./tsuru/schema.js";

export const BONES = ["hips", "spine", "neck", "head",
  "upperArmR", "lowerArmR", "handR", "upperArmL", "lowerArmL", "handL",
  "thighR", "shinR", "footR", "thighL", "shinL", "footL"];
export const PARENT = [-1, 0, 1, 2, 1, 4, 5, 1, 7, 8, 0, 10, 11, 0, 13, 14];
const B = Object.fromEntries(BONES.map((b, i) => [b, i]));

const VOX = AVATARS.voxel;
// lo que se pone en la cabeza y la tapa por arriba (`carve` → la forma redonda de la cabeza)
const HAT_GROUPS = new Set(["acc.cap", "acc.hat", "acc.santa", "acc.bandHat", "acc.headband"]);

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
  { id: "acc.bandHat", parts: ["acc.bandHat"], bone: "head", plan: "head" },
  { id: "acc.santa", parts: ["acc.santa"], bone: "head", plan: "head" },
  { id: "acc.santaTail", parts: ["acc.santaTail"], bone: "head", plan: "head" },
  { id: "acc.pompom", parts: ["acc.pompom"], bone: "head", plan: "head" },
  { id: "acc.drum", parts: ["acc.drum"], bone: "spine", plan: "box" },
  { id: "acc.cap", parts: ["acc.cap"], bone: "head", plan: "head" },
  { id: "acc.hat", parts: ["acc.hat"], bone: "head", plan: "brim" },
  { id: "acc.headphones", parts: ["acc.headphones"], bone: "head", plan: "box" },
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
  return { hip: hipRows(carved), hipX: at("thighR")[0], hipZ: Math.abs(at("thighR")[2]), knee: at("shinR")[1], ankle: at("footR")[1], tall: carved.tall, crown: carved.crown,
    seatDrop: seatDropOf(carved), shinFront: shinFrontOf(carved), hipsBack: hipsBackOf(carved) };
}

/** CUÁNTO SE EXTIENDE LA PELVIS DETRÁS DE LA ARTICULACIÓN DEL MUSLO (celdas): sentada, el muslo acostado arranca en
 *  la articulación y la pelvis, más delgada, queda atrás y más alta — un escalón. `gait.js → seatedLegs` arranca
 *  el muslo desde ahí, y cadera y muslo se leen como un solo bloque sobre el asiento. */
function hipsBackOf(carved) {
  if (!carved.positions || !carved.skin) return 0;
  const hips = BONES.indexOf("hips"), J = carved.joints[BONES.indexOf("thighR")], P = carved.positions;
  let back = 0;
  for (let i = 0; i < carved.skin.length; i++) if (carved.skin[i] === hips) back = Math.max(back, J[0] - P[i * 3]);
  return back;
}

/** CUÁNTO SOBRESALE LA CANILLA DELANTE DE LA RODILLA (celdas): sentada, eso asoma más allá del final del muslo y
 *  la silueta baja en dos escalones; `gait.js → seatedLegs` corre la rodilla eso hacia atrás. */
function shinFrontOf(carved) {
  if (!carved.positions || !carved.skin) return 0;
  const shin = BONES.indexOf("shinR"), J = carved.joints[shin], P = carved.positions;
  let front = 0;
  for (let i = 0; i < carved.skin.length; i++) if (carved.skin[i] === shin) front = Math.max(front, P[i * 3] - J[0]);
  return front;
}

/**
 * CUÁNTO QUEDA DEL CUERPO DEBAJO DE LA CADERA CON EL MUSLO AL FRENTE (celdas): la articulación está ARRIBA del muslo,
 * así que sentada, con el muslo a 90°, lo que era su parte de atrás queda abajo — y la cadera misma tiene su
 * fondo, que no cuenta. Sentar la ARTICULACIÓN en el banco metía todo eso en el asiento: en el trineo la persona se hundía.
 */
const seatDrops = new WeakMap();
function seatDropOf(carved) {
  if (seatDrops.has(carved)) return seatDrops.get(carved);
  if (!carved.positions || !carved.skin) return 0;
  const thigh = BONES.indexOf("thighR"), J = carved.joints[thigh], P = carved.positions;
  let back = 0;
  for (let i = 0; i < carved.skin.length; i++) {
    const b = carved.skin[i];
    if (b === thigh) back = Math.max(back, J[0] - P[i * 3]);
  }
  // se apoya el MUSLO, no la pelvis: la pelvis de Tsuru baja más que el muslo acostado y, apoyada ella, el muslo
  // flotaba sobre el asiento con un hueco y la silueta salía en dos escalones. Lo que baja de la pelvis queda
  // dentro del asiento
  const drop = back;
  seatDrops.set(carved, drop);
  return drop;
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

/**
 * CUÁNTO SE CORRE LA CABEZA HACIA ATRÁS sobre el cuello. Con pelo, la nuca la tapa el pelo y la cabeza va
 * `headBackCells` atrás; calva, el cráneo que sobresale detrás del cuello tapa el cuello desde atrás y desde abajo
 * —la cabeza se veía flotando sobre el torso—, así que se corre `headBackBaldCells` y el cuello queda bajo el cráneo.
 */
export function headBackOf(profile) {
  return profile?.hair?.style === "bald" ? (VOX.headBackBaldCells ?? VOX.headBackCells) : VOX.headBackCells;
}

function carve(profile, headOnly) {
  const V = views(profile);
  // la cabeza sobre el cuello; el busto talla la misma y la devuelve adelante para su bronce (`busts.js`)
  V.side = alignHead(V.side, headBackOf(profile));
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
  // las celdas de un grupo: su frente por su costado, fila por fila, recortadas por su planta (`voxel.plan`), que se
  // mide sobre su propia caja o sobre la que se le pase (`box`: el pelo se redondea con la cabeza entera)
  const claimCells = (F, S, plan, fn, box = null) => {
    const BF = box?.F || F, BS = box?.S || S;
    for (let r = 0; r < H; r++) {
      let x0 = W, x1 = -1, y0 = W, y1 = -1;
      for (let c = 0; c < W; c++) { if (BF[r][c]) { x0 = Math.min(x0, c); x1 = Math.max(x1, c); } if (BS[r][c]) { y0 = Math.min(y0, c); y1 = Math.max(y1, c); } }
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
          fn(x, y, r);
        }
      }
    }
  };
  // ——— la rejilla de dueños: grupo por celda (x, y, fila), el último en el orden gana ———
  const N = W * W * H;
  const owner = new Int16Array(N).fill(-1);
  const headFront = new Int16Array(H).fill(-1); // la columna de lado más adelante de la cabeza, por fila
  const at = (x, y, r) => (r * W + y) * W + x;
  const groups = [];
  // lo que talló la cabeza y lo que el pelo ORIGINAL de Tsuru le habría tapado: la forma redonda de la cabeza y del
  // pelo sale de esas cajas (`heads.js`), las de siempre, aunque el pelo que envuelve se quede con más celdas
  const headClaim = new Uint8Array(N), origHair = new Uint8Array(N), hairUnderHat = new Uint8Array(N);
  // EL PELO SE REDONDEA CON LA CABEZA: medido sobre su propia caja, el pelo de atrás de un corto es una cáscara de
  // cinco celdas de fondo y su planta la volvía un lente, así que a los lados asomaba una franja de piel entre el pelo
  // y la cara. Medido sobre la caja de cabeza y pelo juntos, sigue la curva de la cabeza
  let headMask = null;
  const withHead = (F, S) => headMask && {
    F: F.map((row, r) => Uint8Array.from(row, (v, c) => v | headMask.F[r][c])),
    S: S.map((row, r) => Uint8Array.from(row, (v, c) => v | headMask.S[r][c])),
  };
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
    let box = null;
    if (G.id === "hair") {
      claimCells(F, S, plan, (x, y, r) => { origHair[at(x, y, r)] = 1; }, withHead(F, S));
      S = napeHair(V, wrapHair(V, S), backLayers.hair);
      box = withHead(F, S);
    }
    if (G.id === "head") {
      headMask = { F, S };
      for (let r = 0; r < H; r++) for (let c = W - 1; c >= 0; c--) if (S[r][c]) { headFront[r] = c; break; }
    }
    claimCells(F, S, plan, (x, y, r) => {
      const i = at(x, y, r);
      owner[i] = gi;
      if (G.id === "head") headClaim[i] = 1;
    }, box);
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
  // ——— EL PELO VA DEBAJO DEL SOMBRERO: Tsuru dibuja el pelo entero en su capa aunque el sombrero lo tape, y de
  // frente el pelo grande (el afro) asoma a los lados de la gorra. Tallado, eso rodeaba la gorra con pelo por los
  // lados y por arriba. De la fila de abajo del sombrero para arriba manda el sombrero: el pelo empieza debajo ———
  {
    const hairG = groups.findIndex((G) => G.id === "hair");
    const hatG = new Set(groups.map((G, g) => (HAT_GROUPS.has(G.id) && G.id !== "acc.headband" ? g : -1)).filter((g) => g >= 0));
    if (hairG >= 0 && hatG.size) {
      // la fila de abajo de la COPA del sombrero (sin el ala de un sombrero de ala, que baja más afuera)
      let bottom = -1;
      for (let r = 0; r < H; r++) for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (hatG.has(owner[at(x, y, r)])) bottom = Math.max(bottom, r);
      for (let r = 0; r < bottom; r++) for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
        const i = at(x, y, r);
        if (owner[i] === hairG) { owner[i] = -1; hairUnderHat[i] = 1; }
      }
    }
  }
  // ——— LA QUIJADA NO CUELGA DETRÁS DEL CUELLO: con la cabeza corrida hacia atrás, las filas de abajo de la cabeza
  // (donde se angosta) quedaban detrás del cuello y, sin pelo que las tapara, se veían como un chonguito en la nuca.
  // Ahí el cráneo empieza donde termina el pelo o, sin pelo, una celda detrás del cuello, como en el dibujo ———
  {
    const skull = V.side.parts.layers.head, hairG = groups.findIndex((G) => G.id === "hair");
    const neckBack = (V.side.parts.layers.neck || []).map(spanOf).find(Boolean)?.[0] ?? -1;
    let full = 0;
    for (const row of skull || []) { const sp = spanOf(row); if (sp) full = Math.max(full, sp[1] - sp[0] + 1); }
    let chin = -1;
    for (let r = (skull?.length ?? 0) - 1; r >= 0 && chin < 0; r--) if (spanOf(skull[r])) chin = r;
    if (headGi >= 0 && neckBack > 0 && chin > 0) {
      // sólo abajo (la quijada): la coronilla también se angosta, pero ahí manda el pelo
      for (let r = chin - 3; r <= chin; r++) {
        const hs = spanOf(skull[r]);
        if (!hs || hs[1] - hs[0] + 1 >= full - 1) continue;
        let hairFront = -1;
        for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (hairG >= 0 && owner[at(x, y, r)] === hairG) hairFront = Math.max(hairFront, y);
        const from = hairFront >= 0 ? hairFront + 1 : neckBack - 1;
        for (let y = 0; y < from; y++) for (let x = 0; x < W; x++) if (owner[at(x, y, r)] === headGi) owner[at(x, y, r)] = -1;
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
  const neckGi = groups.findIndex((G) => G.id === "neck"), neckInk = neckGi >= 0 ? fallback[neckGi] : null;
  const faceColor = (gi, x, y, r, dir) => {
    let hex = null;
    if (dir === 2) hex = colorFrom(V.front, V.front.parts.layers, gi, r, x); // mira al frente: +y es adelante… ver abajo
    else if (dir === 3) hex = colorFrom(V.back, V.back.parts.layers, gi, r, W - 1 - x);
    else if (dir === 0 || dir === 1) hex = colorFrom(V.side, V.side.parts.layers, gi, r, y, true);
    else if (dir === 4) hex = colorFrom(V.front, V.front.parts.layers, gi, r, x) || colorFrom(V.side, V.side.parts.layers, gi, r, y, true);
    else hex = colorFrom(V.side, V.side.parts.layers, gi, r, y, true) || colorFrom(V.front, V.front.parts.layers, gi, r, x);
    // EL CUELLO, DE LA PIEL DE LA CARA: Tsuru lo pinta en sombra (`skinShade`) para que se lea bajo la barbilla; en 3D
    // la sombra la pone la luz, y con la suya propia se veía de otro color que la cabeza
    if (gi === neckGi && (!hex || hex === neckInk)) hex = profile.skin;
    if (gi === headGi && ears.has(at(x, y, r))) hex = ears.get(at(x, y, r)); // la oreja, de su tono por todos lados
    // LA RAYA DEL PELO: Tsuru la pinta de piel arriba, al frente; en 3D era un rectángulo de piel sobre el pelo
    if (gi === hairGi && hex === profile.skin) hex = profile.hair?.color || null;
    const base = rgb(hex || fallback[gi]);
    return dir === 5 ? base.map((v) => v * VOX.underK) : base;
  };
  // ——— LAS ARTICULACIONES, en el marco del avatar: X adelante, Y arriba, Z a la DERECHA de la persona ———
  // (el de three, con la persona mirando a +X: así el renderer sólo gira y traslada). En la rejilla la
  // columna del frente crece hacia la izquierda de la persona —de frente, su izquierda cae a la derecha de la
  // pantalla—, así que Z = centro - x.
  const cx0 = W / 2, cy0 = W / 2;
  const P = (x, y, r) => [y - cy0, floor - r, cx0 - x];
  // ——— LAS OREJAS (`voxel.ears`): de frente, donde Tsuru pinta la oreja (una celda de piel en sombra a cada lado, a la
  // altura de los ojos, que sobresale de la cara); de fondo, donde la pinta de costado o, si el pelo la tapa, justo
  // delante del pelo. No se redondean: el redondeo de la cabeza se las comía y el pelo que envuelve las tapaba ———
  const hairGi = groups.findIndex((G) => G.id === "hair"), ears = new Map();
  if (headGi >= 0) {
    const FH = V.front.parts.layers.head, seenF = V.front.parts.tags, sideH = V.side.parts.layers.head;
    for (let r = 3; r < H - 3; r++) {
      const sp = spanOf(FH[r]), up = spanOf(FH[r - 3]), dn = spanOf(FH[r + 3]);
      if (!sp || !up || !dn) continue;
      const cols = [];
      for (let x = sp[0]; x < Math.min(up[0], dn[0]); x++) cols.push(x);
      for (let x = Math.max(up[1], dn[1]) + 1; x <= sp[1]; x++) cols.push(x);
      for (const x of cols) {
        if (seenF[r][x] !== "head") continue; // el pelo la tapa también en el dibujo
        const ink = V.front.cells[r][x];
        // de costado: la mancha de la oreja (su mismo tono) o, si no se ve, el medio de la cabeza
        let y0 = -1, y1 = -1;
        sideH[r]?.forEach((v, y) => { if (v && V.side.cells[r][y] === ink) { if (y0 < 0) y0 = y; y1 = y; } });
        if (y0 < 0) { const hs = spanOf(sideH[r]); if (!hs) continue; y0 = Math.round((hs[0] + hs[1]) / 2) - 1; y1 = y0 + 1; }
        let front = -1;
        for (let y = 0; y < W; y++) if (hairGi >= 0 && owner[at(x, y, r)] === hairGi) front = y;
        if (front >= y0) { y1 = front + (y1 - y0) + 1; y0 = front + 1; }
        y1 = Math.min(y1, y0 + VOX.ears.depthCells - 1);
        // (los huesos ya se repartieron: la celda que se va pierde el suyo, la oreja toma el de la cabeza)
        for (let y = 0; y < W; y++) {
          const i = at(x, y, r);
          if (owner[i] === headGi && (y < y0 || y > y1)) { owner[i] = -1; bone[i] = -1; }
        }
        for (let y = y0; y <= y1; y++) { const i = at(x, y, r); owner[i] = headGi; bone[i] = B.head; ears.set(i, ink); }
      }
    }
  }
  // la caja de la forma redonda de la cabeza: la de siempre (con el pelo original de Tsuru); el pelo se redondea con
  // la suya de ahora, que llega hasta la frente (con la de antes se le recortaba esa columna y la frente quedaba al aire)
  // UN SOMBRERO SE PONE, NO SE APOYA: lo que el sombrero le tomó a la cabeza y al pelo sigue contando para su
  // forma. Sin eso la cabeza se redondeaba en la caja que le dejaba el sombrero —una esfera entera debajo de él— y
  // el sombrero quedaba encima como una tapa; con la caja de antes, la coronilla queda adentro del sombrero
  const hats = new Set(groups.map((G, g) => (HAT_GROUPS.has(G.id) ? g : -1)).filter((g) => g >= 0));
  const shapeBox = [...gbox];
  let shared = null;
  if (headGi >= 0) {
    const sb = [W, -1, W, -1, H, -1];
    for (let r = 0; r < H; r++) for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const i = at(x, y, r), o = owner[i];
      if (o === headGi || (headClaim[i] && (hats.has(o) || (o === hairGi && !origHair[i])))) grow(sb, x, y, r);
    }
    if (sb[1] >= 0) shapeBox[headGi] = sb;
  }
  if (hairGi >= 0 && hats.size && gbox[hairGi][1] >= 0) {
    const hb = [...gbox[hairGi]];
    for (let r = 0; r < H; r++) for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const i = at(x, y, r);
      if (origHair[i] && (hats.has(owner[i]) || hairUnderHat[i])) grow(hb, x, y, r);
    }
    shapeBox[hairGi] = hb;
  }
  if (headGi >= 0 && hairGi >= 0) {
    const sb = shapeBox[headGi];
    // EL PELO PEGADO A LA CABEZA (el rapado, el corto) se redondea con ella como UNA forma: con dos, el cráneo no se
    // redondeaba donde lo toca el pelo y atrás, abajo, la cabeza quedaba cuadrada. Pegado es que no sale de lo que
    // talló la cabeza ni por los lados, ni por atrás, ni por abajo (el afro, la melena y el pelo largo sí salen)
    const hb = shapeBox[hairGi], cb = [W, -1, W, -1, H, -1];
    for (let r = 0; r < H; r++) for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (headClaim[at(x, y, r)]) grow(cb, x, y, r);
    if (sb[1] >= 0 && hb[1] >= 0 && hb[0] >= cb[0] && hb[1] <= cb[1] && hb[2] >= cb[2] && hb[3] <= cb[3] && hb[5] <= cb[5]) {
      shapeBox[headGi] = shapeBox[hairGi] = [Math.min(sb[0], hb[0]), Math.max(sb[1], hb[1]), Math.min(sb[2], hb[2]),
        Math.max(sb[3], hb[3]), Math.min(sb[4], hb[4]), Math.max(sb[5], hb[5])];
      shared = new Set([headGi, hairGi]);
    }
  }
  const headMesh = carveHead({ groups, gbox: shapeBox, keep: ears, shared, owner, bone, at, faceColor, P, W, H, floor, headBone: B.head });
  if (headOnly) return headMesh;
  // LOS ZAPATOS, con forma de zapato (`shoes.js`): salen de la rejilla gruesa como la cabeza
  const shoeMeshes = carveShoes({ owner, bone, at, faceColor, P, W, H, floor, style: profile.shoes?.id,
    feet: [{ foot: B.footR, shin: B.shinR }, { foot: B.footL, shin: B.shinL }] });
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
  let mesh = headMesh ? merge(body, headMesh) : body;
  for (const m of shoeMeshes) mesh = merge(mesh, m);
  const tall = floor - box.reduce((m, b) => (b[1] >= 0 ? Math.min(m, b[4]) : m), H);
  return { ...mesh, joints, tall, crown: crownRows(), bones: BONES, parent: PARENT };
}

/** [primera, última] columna pintada de una fila, o null. */
function spanOf(row) {
  if (!row) return null;
  let a = -1, b = -1;
  for (let c = 0; c < row.length; c++) if (row[c]) { if (a < 0) a = c; b = c; }
  return a < 0 ? null : [a, b];
}

/**
 * EL PELO ENVUELVE LA CABEZA (`voxel.hairWrap`). De costado Tsuru dibuja el pelo detrás de la oreja; de frente, el
 * flequillo sobre la frente y los mechones a los lados de la cara. Cruzadas tal cual, los mechones quedaban detrás
 * de la cara —un bloque de piel por delante del pelo— y la frente asomaba una columna de piel delante del
 * flequillo. Fila por fila, sólo hacia adelante: donde el frente cruza la cara con pelo (el flequillo, la coronilla)
 * el pelo llega hasta la frente; donde sólo lo tiene a los lados, sigue por los costados hasta `faceCells` de la
 * cara, que queda a la vista.
 */
/**
 * EL PELO DE LA NUCA. De costado Tsuru corta el afro dos filas antes que la quijada, pero de espalda lo pinta hasta la
 * barbilla; tallado con el costado, el afro terminaba arriba y la quijada colgaba debajo, oscura con la barba. Las
 * filas que la espalda tiene de pelo y el costado no, se llenan detrás de la quijada: desde el borde de atrás del pelo
 * hasta dos celdas antes del cuello, así la quijada empieza una celda detrás de él, como la barbilla del dibujo. Donde
 * la espalda tampoco tiene pelo (la nuca del corto y del rapado) la piel se sigue viendo.
 */
function napeHair(V, S, back) {
  const skull = V.side.parts.layers.head;
  const neckBack = (V.side.parts.layers.neck || []).map(spanOf).find(Boolean)?.[0] ?? -1;
  if (!skull || !back || neckBack <= 1) return S;
  let chin = -1, last = -1;
  for (let r = skull.length - 1; r >= 0 && chin < 0; r--) if (spanOf(skull[r])) chin = r;
  for (let r = Math.min(chin, S.length - 1); r >= 0 && last < 0; r--) if (spanOf(S[r])) last = r;
  if (chin < 0 || last < 0 || last >= chin) return S;
  const from = spanOf(S[last])[0], out = S.map((row) => Uint8Array.from(row));
  for (let r = last + 1; r <= chin; r++) {
    if (!spanOf(back[r])) continue;
    for (let c = from; c <= neckBack - 2; c++) out[r][c] = 1;
  }
  return out;
}

function wrapHair(V, S) {
  // lo que SE VE de frente (la etiqueta de cada celda), no la capa del pelo: ésa trae también la melena que Tsuru
  // pinta detrás de la cabeza, y entonces el medio de la cara contaba como flequillo
  const skull = V.side.parts.layers.head, skullF = V.front.parts.layers.head, seen = V.front.parts.tags;
  if (!skull || !skullF || !seen) return S;
  const hairAt = (r, c) => seen[r]?.[c] === "hair";
  // el fondo entero de la cabeza: abajo, donde la quijada se angosta hacia la barbilla, el pelo no la acompaña (se
  // metía entre la barbilla y el cuello como unas marquitas oscuras)
  let full = 0;
  for (const row of skull) { const sp = spanOf(row); if (sp) full = Math.max(full, sp[1] - sp[0] + 1); }
  const neckBack = (V.side.parts.layers.neck || []).map(spanOf).find(Boolean)?.[0] ?? -1;
  const H = S.length, kind = new Int8Array(H); // 0 nada, 1 flequillo, 2 a los lados (3 su hueco), 4 la quijada
  for (let r = 0; r < H; r++) {
    const hs = spanOf(skull[r]), hf = spanOf(skullF[r]);
    if (!hs || !hf || !spanOf(S[r])) continue;
    const mid = (hf[0] + hf[1]) / 2;
    if (hairAt(r, Math.floor(mid)) || hairAt(r, Math.ceil(mid))) { kind[r] = 1; continue; }
    // pelo a los lados de la cara: afuera de la cabeza, o encima de la oreja (la celda del borde)
    const beside = hairAt(r, hf[0] - 1) || hairAt(r, hf[1] + 1) || hairAt(r, hf[0]) || hairAt(r, hf[1]);
    if (beside && hs[1] - hs[0] + 1 >= full - 1) kind[r] = 2;
    else if (beside && neckBack > 0) kind[r] = 4; // la quijada, donde se angosta
  }
  // los rizos tienen el borde ondulado: una o dos filas sin pelo junto a la cara entre filas que sí lo tienen no
  // cortan el mechón (si no, el pelo bajaba en unas filas sí y en otras no, y la mejilla salía rayada)
  for (let r = 1; r < H - 1; r++) {
    if (kind[r]) continue;
    const hs = spanOf(skull[r]);
    if (!hs || hs[1] - hs[0] + 1 < full - 1) continue;
    const up = kind[r - 1] === 2 || (r > 1 && kind[r - 2] === 2), dn = kind[r + 1] === 2 || (r + 2 < H && kind[r + 2] === 2);
    if (up && dn) kind[r] = 3;
  }
  const out = S.map((row) => Uint8Array.from(row));
  for (let r = 0; r < H; r++) {
    if (!kind[r]) continue;
    const hs = spanOf(skull[r]), hr = spanOf(out[r]) || spanOf(out[r - 1]) || spanOf(out[r + 1]);
    if (!hs || !hr) continue;
    // la quijada: por detrás, hasta donde empieza el cuello, sin pasarlo (si no, la barbilla asomaba atrás del cuello)
    const to = kind[r] === 1 ? hs[1] : kind[r] === 4 ? neckBack - 1 : hs[1] - VOX.hairWrap.faceCells;
    for (let c = hr[0]; c <= to; c++) out[r][c] = 1;
  }
  return out;
}

/**
 * LA CABEZA SOBRE EL CUELLO (`voxel.headBackCells`). De costado Tsuru dibuja la cara del chibi hacia adelante: el
 * cuello quedaba bajo la parte de atrás de la barbilla y en 3D la cabeza se veía corrida, separada del cuello. En la
 * vista de costado que se talla, las filas de la cabeza (hasta la barbilla) se corren hacia atrás, enteras: la cabeza
 * conserva su volumen, su forma y sus colores. El pelo que cae por la espalda, debajo de la barbilla, se queda pegado
 * a la espalda y se alarga hacia atrás lo mismo, para seguir la línea del pelo de la cabeza: corrida la cabeza sola,
 * su pelo quedaba separado del que cae, y parecía que el pelo salía del cuello.
 */
function alignHead(side, d) {
  const L = side.parts.layers, skull = L.head;
  if (!d || !skull) return side;
  let chin = -1;
  for (let r = skull.length - 1; r >= 0 && chin < 0; r--) if (skull[r].some(Boolean)) chin = r;
  if (chin < 0) return side;
  const back = (row) => { const out = new Array(row.length).fill(null); for (let c = d; c < row.length; c++) out[c - d] = row[c] ?? null; return out; };
  const rows = (grid) => grid.map((row, r) => (r <= chin ? back(row) : [...row]));
  const layers = Object.fromEntries(Object.entries(L).map(([k, grid]) => [k, rows(grid)]));
  const cells = rows(side.cells), tags = rows(side.parts.tags);
  // el pelo que cae: cada tramo de pelo bajo la barbilla gana `d` columnas atrás, del color de su borde
  const hair = layers.hair;
  if (hair) {
    for (let r = chin + 1; r < hair.length; r++) {
      const row = L.hair[r];
      for (let c = 0; c < row.length; c++) {
        if (!row[c] || row[c - 1]) continue;
        for (let k = Math.max(0, c - d); k < c; k++) {
          if (tags[r][k]) continue;
          hair[r][k] = row[c]; cells[r][k] = side.cells[r][c] ?? row[c]; tags[r][k] = "hair";
        }
      }
    }
  }
  return { ...side, cells, parts: { ...side.parts, layers, tags } };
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
