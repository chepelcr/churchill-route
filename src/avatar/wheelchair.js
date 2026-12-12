// src/avatar/wheelchair.js — LA SILLA DE RUEDAS: UNA SOLA PARA LAS DOS CAPAS, MEDIDA SOBRE QUIEN SE SIENTA.
//
// Tsuru trae dos modelos (`tsuru/catalog.json → slots.wheelchair`) y aquí se arman los dos, con el dibujo de su
// sprite (`tsuru/compose.js → drawChairBack/drawChairFront`):
//   · la CLÁSICA: respaldo alto con puños para empujar, el marco plegable con su cruceta, dos paletas para los pies;
//   · la DEPORTIVA: respaldo bajo y sin puños, las ruedas grandes inclinadas hacia adentro arriba, los pies metidos
//     sobre una sola barra y las ruedas antivuelco atrás.
// Las ruedas son las de Tsuru: la llanta, el aro en el tono claro de la silla, los rayos plateados y el cubo, y
// afuera el aro de empuje. Entre los rayos no hay nada: se ve a través.
//
// LA SILLA SE MIDE SOBRE EL CUERPO SENTADO (el tallado, con la pose de la silla): el asiento justo bajo los muslos,
// el respaldo contra la espalda, el ancho por la cadera y el pecho, las paletas bajo las suelas. Y la pose es de la
// silla: las rodillas según el modelo, el cuerpo alzado lo justo para que los pies descansen en el apoyapiés, y las
// manos agarradas al aro de empuje: lo empujan de atrás hacia adelante girando con la rueda y vuelven por afuera.
//
// La usan la capa 3D (`render/three/avatars.js → chairOf`: una malla quieta y una por rueda, que gira) y el horneado
// 2D (`render/c2d/avatar2d.js`, todo junto como `extras` colgado de la cadera). Medidas y tintas: `avatars.json →
// chair3d`, en celdas del avatar. Puro: sin DOM.
import AVATARS from "../assets/avatars.json" with { type: "json" };
import { BONES, rigOf } from "./voxel.js";
import { apply3, boneMatrices, reachArms } from "./skeleton.js";
import { mixHex, tone } from "./tsuru/raster.js";

const C3 = AVATARS.chair3d, RAD = Math.PI / 180, TAU = Math.PI * 2;
const B = Object.fromEntries(BONES.map((b, i) => [b, i]));
const rgb = (hex) => { const n = parseInt(hex.slice(1, 7), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const modelId = (chair) => (C3.models[chair?.model] ? chair.model : "classic");

/** Una malla que se va armando: triángulos con su color y su normal de cara (hacia afuera, por el orden). */
function mesh() {
  const m = { positions: [], normals: [], colors: [], indices: [] };
  m.tri = (a, b, c, color) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const base = m.positions.length / 3;
    for (const p of [a, b, c]) { m.positions.push(p[0], p[1], p[2]); m.normals.push(nx, ny, nz); m.colors.push(...color); }
    m.indices.push(base, base + 1, base + 2);
  };
  m.quad = (a, b, c, d, color) => { m.tri(a, b, c, color); m.tri(a, c, d, color); };
  return m;
}
const plain = (m) => ({ positions: m.positions, normals: m.normals, colors: m.colors, indices: m.indices });

/** Un tubo de `a` a `b`, de radio `r` y `n` lados, con sus tapas. */
function rod(m, a, b, r, color, n = 6) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1e-6;
  const w = [d[0] / L, d[1] / L, d[2] / L];
  const h = Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let u = [h[1] * w[2] - h[2] * w[1], h[2] * w[0] - h[0] * w[2], h[0] * w[1] - h[1] * w[0]];
  const ul = Math.hypot(...u);
  u = [u[0] / ul, u[1] / ul, u[2] / ul];
  const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]]; // (u, v, w) a derechas
  const ring = (o, i) => {
    const t = (i / n) * TAU, c = Math.cos(t) * r, s = Math.sin(t) * r;
    return [o[0] + u[0] * c + v[0] * s, o[1] + u[1] * c + v[1] * s, o[2] + u[2] * c + v[2] * s];
  };
  for (let i = 0; i < n; i++) {
    const A0 = ring(a, i), A1 = ring(a, i + 1), B0 = ring(b, i), B1 = ring(b, i + 1);
    m.quad(A0, A1, B1, B0, color);
    m.tri(b, B0, B1, color);
    m.tri(a, A1, A0, color);
  }
}

/** Una caja alineada con los ejes, de `lo` a `hi`. */
function box(m, lo, hi, color) {
  const [x0, y0, z0] = lo, [x1, y1, z1] = hi;
  m.quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], color); // +x
  m.quad([x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0], color); // −x
  m.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], color); // +y
  m.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color); // −y
  m.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color); // +z
  m.quad([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], color); // −z
}

/** Un aro alrededor del eje Z (centrado en `c`), de radio `r0` a `r1` y ancho `w`: hueco por dentro. */
function ring(m, c, r0, r1, w, color, n = 28) {
  const P = (t, r, z) => [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t), c[2] + z];
  const z0 = -w / 2, z1 = w / 2;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, b = ((i + 1) / n) * TAU;
    m.quad(P(a, r1, z0), P(b, r1, z0), P(b, r1, z1), P(a, r1, z1), color); // afuera
    m.quad(P(a, r0, z1), P(b, r0, z1), P(b, r0, z0), P(a, r0, z0), color); // adentro
    m.quad(P(a, r0, z1), P(a, r1, z1), P(b, r1, z1), P(b, r0, z1), color); // la cara de +z
    m.quad(P(b, r0, z0), P(b, r1, z0), P(a, r1, z0), P(a, r0, z0), color); // la de −z
  }
}

/** Un cilindro macizo alrededor del eje Z (una rueda chica, el cubo). */
function disc(m, c, r, w, color, n = 12) {
  const P = (t, z) => [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t), c[2] + z];
  const f = [c[0], c[1], c[2] + w / 2], k = [c[0], c[1], c[2] - w / 2];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, b = ((i + 1) / n) * TAU;
    m.quad(P(a, -w / 2), P(b, -w / 2), P(b, w / 2), P(a, w / 2), color);
    m.tri(f, P(a, w / 2), P(b, w / 2), color);
    m.tri(k, P(b, -w / 2), P(a, -w / 2), color);
  }
}

/** LA PIERNA EN LA SILLA: el muslo adelante (`gait.seat.hipDeg`), la rodilla del modelo, el pie plano, y el cuerpo
 *  alzado `liftCells` para que las suelas queden sobre el apoyapiés. Escribe las piernas y `root`. */
function seatLegs(rig, pose, M) {
  const hip = AVATARS.gait.seat.hipDeg * RAD, knee = M.kneeDeg * RAD, a = rig.hip - rig.knee, b = rig.knee - rig.ankle;
  for (const ti of [B.thighR, B.thighL]) {
    pose.rot.set([0, 0, hip], ti * 3);
    pose.rot.set([0, 0, -knee], (ti + 1) * 3);
    pose.rot.set([0, 0, -(hip - knee)], (ti + 2) * 3);
  }
  pose.root[0] = 0; pose.root[2] = 0;
  pose.root[1] = a * (Math.cos(hip) - 1) + b * (Math.cos(hip - knee) - 1) + M.liftCells;
}

const fits = new WeakMap();
/**
 * LA SILLA A LA MEDIDA DE QUIEN SE SIENTA, en celdas del marco de la persona (adelante, arriba, a su derecha) desde
 * el piso: se posa el tallado con las piernas de la silla y se mide dónde quedó cada cosa.
 */
export function chairFit(carved, chair) {
  const id = modelId(chair);
  let byModel = fits.get(carved);
  if (!byModel) fits.set(carved, (byModel = new Map()));
  let F = byModel.get(id);
  if (F) return F;
  const M = C3.models[id], W = C3.wheel, rig = rigOf(carved);
  const pose = { rot: new Float32Array(BONES.length * 3), root: [0, 0, 0] };
  seatLegs(rig, pose, M);
  const { M: Mb, T } = boneMatrices(carved.joints, pose), J = carved.joints, P = carved.positions, S = carved.skin;
  const low = new Set([B.hips, B.thighR, B.thighL]), trunk = new Set([B.hips, B.thighR, B.thighL, B.spine]);
  const feet = new Set([B.footR, B.footL]), body = [];
  let seatY = Infinity, backX = Infinity, hipHalf = 0, footY = Infinity, footX0 = Infinity, footX1 = -Infinity, footHalf = 0, footIn = Infinity;
  for (let i = 0; i < S.length; i++) {
    const b = S[i];
    if (!trunk.has(b) && !feet.has(b)) continue;
    const q = apply3(Mb[b], P[i * 3] - J[b][0], P[i * 3 + 1] - J[b][1], P[i * 3 + 2] - J[b][2]);
    const x = q[0] + T[b][0], y = q[1] + T[b][1], z = q[2] + T[b][2];
    if (low.has(b)) { seatY = Math.min(seatY, y); hipHalf = Math.max(hipHalf, Math.abs(z)); }
    if (trunk.has(b)) { backX = Math.min(backX, x); body.push(y, Math.abs(z)); }
    if (feet.has(b)) {
      footY = Math.min(footY, y); footX0 = Math.min(footX0, x); footX1 = Math.max(footX1, x);
      footHalf = Math.max(footHalf, Math.abs(z)); footIn = Math.min(footIn, Math.abs(z));
    }
  }
  const r = Math.max(W.minCells, M.wheelK * seatY), hubY = r, camber = M.camberDeg * RAD;
  // lo más ancho del tronco hasta lo alto de la rueda: la rueda pasa por afuera, también arriba si se inclina
  let half = hipHalf;
  for (let i = 0; i < body.length; i += 2) if (body[i] <= hubY + r) half = Math.max(half, body[i + 1]);
  const zW = half + W.clearCells + W.widthCells / 2 + r * Math.sin(camber);
  const kneeX = T[B.shinR][0], hipX = T[B.hips][0], railZ = hipHalf + C3.frame.railOutCells;
  F = {
    model: id, M, r, hubY, hubX: hipX + M.axleCells, zW, camber, railZ,
    seatY, seatFront: Math.max(hipX + 1, kneeX - C3.frame.seatShortCells), backX,
    backPost: backX - C3.frame.backGapCells, footY, footX0, footX1, footHalf, footIn,
    pushR: W.pushK * r, pushG: W.widthCells / 2 + W.pushGapCells + W.pushTubeCells / 2,
  };
  byModel.set(id, F);
  return F;
}

/** Cuánto avanza la silla (celdas) en un ciclo entero del empujón: la mano va con el aro y vuelve por afuera. */
export function pushCycle(fit) {
  return 2 * (C3.push.toDeg - C3.push.fromDeg) * RAD * fit.r;
}

/**
 * ADÓNDE VAN LAS MANOS: agarradas al aro de empuje. `travel` (celdas que la silla avanzó) da la fase: la mitad del
 * ciclo la mano va pegada al aro de `fromDeg` a `toDeg` (desde lo alto, hacia adelante), girando con la rueda; la
 * otra mitad vuelve despegada, por afuera y un poco más arriba. Quieta, la mano se queda donde iba.
 */
export function pushTargets(fit, travel) {
  const K = C3.push, arc = (K.toDeg - K.fromDeg) * RAD, cycle = pushCycle(fit);
  const u = ((travel % cycle) + cycle) % cycle / cycle;
  let phi, off = 0;
  if (u < 0.5) phi = K.fromDeg * RAD + (u / 0.5) * arc;
  else { const v = (u - 0.5) / 0.5; phi = K.toDeg * RAD - v * arc; off = Math.sin(v * Math.PI); }
  const dx = fit.pushR * Math.sin(phi), dy = fit.pushR * Math.cos(phi), c = fit.camber, g = fit.pushG;
  const out = { elbowOut: K.elbowOut };
  for (const [s, side] of [["R", 1], ["L", -1]]) {
    out[s] = [
      fit.hubX + dx,
      fit.hubY + dy * Math.cos(c) + g * Math.sin(c) + K.gripUpCells + off * K.liftCells,
      side * (fit.zW + g * Math.cos(c) - dy * Math.sin(c) + K.gripOutCells + off * K.liftCells * 0.5),
    ];
  }
  return out;
}

/**
 * SENTADA EN SU SILLA: sobre una pose sentada (`gait.js → gaitPose` con `seated`, que ya puso los brazos de su
 * papel), las piernas del modelo y el cuerpo alzado al apoyapiés; y si los brazos no tienen otro papel (`push`),
 * las manos al aro de empuje en la fase de `travel` (celdas). Escribe `pose` (también `pose.scale`).
 */
export function seatInChair(carved, chair, pose, travel = 0, push = true) {
  const fit = chairFit(carved, chair);
  seatLegs(rigOf(carved), pose, fit.M);
  if (push) reachArms(pose, carved.joints, pushTargets(fit, travel), C3.push.maxStretch);
  return fit;
}

const meshes = new WeakMap();
/**
 * LAS PIEZAS DE LA SILLA en el marco de la persona (celdas, desde el piso): `frame`, lo que no gira, y dos
 * `wheels` { side, hub, camber, mesh }, cada malla centrada en su cubo con el eje a lo largo de Z: quien la usa la
 * gira sobre Z (lo que rodó), la inclina sobre X (`camber`) y la pone en `hub`.
 */
export function chairMeshes(carved, chair) {
  const key = `${modelId(chair)}|${chair?.color || ""}`;
  let byKey = meshes.get(carved);
  if (!byKey) meshes.set(carved, (byKey = new Map()));
  let out = byKey.get(key);
  if (out) return out;
  const F = chairFit(carved, chair), M = F.M, W = C3.wheel, K = C3.inks, R = C3.frame;
  const hex = chair?.color || C3.models[F.model].color;
  const frame = rgb(hex), fabric = rgb(mixHex(hex, K.fabric, K.fabricMix)), rim = rgb(tone(hex, K.rimTone));
  const spoke = rgb(K.spoke), pushInk = rgb(K.pushRim), tyre = rgb(C3.tyre), grip = rgb(K.grip);
  const tube = R.tubeCells, railY = F.seatY - R.railDropCells, z = F.railZ;
  const m = mesh();

  // EL ASIENTO: la lona justo bajo los muslos, entre los dos largueros
  box(m, [F.backPost, F.seatY - R.seatCells, -z], [F.seatFront, F.seatY - 0.02, z], fabric);
  const top = F.seatY + M.backCells, low = 2 * C3.caster.radiusCells + R.forkCells;
  for (const s of [-1, 1]) {
    rod(m, [F.backPost, railY, s * z], [F.seatFront, railY, s * z], tube, frame);                 // el larguero
    rod(m, [F.backPost, M.antiTip ? railY - 1.2 : low, s * z], [F.backPost, top, s * z], tube, frame); // el poste
    if (M.handleCells) {
      // los puños: el poste se dobla hacia atrás y termina en su agarradera
      const h = [F.backPost - M.handleCells, top + 0.45, s * z], mid = [F.backPost - M.handleCells * 0.45, top + 0.25, s * z];
      rod(m, [F.backPost, top, s * z], mid, tube, frame);
      rod(m, mid, h, tube * 1.45, grip);
    }
    // el eje de la rueda: del larguero hacia afuera, a la altura del cubo
    rod(m, [F.hubX, railY, s * z], [F.hubX, F.hubY, s * z], tube, frame);
    rod(m, [F.hubX, F.hubY, s * z], [F.hubX, F.hubY, s * (F.zW - W.widthCells / 2)], tube * 0.9, frame);
    // la rueda chica de adelante, detrás de los talones, con su horquilla
    const cr = C3.caster.radiusCells, cx = F.footX0 - cr - C3.caster.heelGapCells;
    rod(m, [cx, railY, s * z], [cx, low, s * z], tube, frame);
    rod(m, [cx, low, s * z], [cx + cr * 0.35, cr, s * (z + C3.caster.widthCells / 2 + 0.15)], tube * 0.7, frame);
    disc(m, [cx + cr * 0.35, cr, s * z], cr, C3.caster.widthCells, tyre, 10);
    disc(m, [cx + cr * 0.35, cr, s * z], cr * 0.4, C3.caster.widthCells + 0.2, frame, 8);
  }
  // EL RESPALDO: la lona entre los postes, contra la espalda
  box(m, [F.backPost - 0.1, F.seatY + 1.1, -z], [F.backPost + R.backCells, top - 0.35, z], fabric);

  if (M.footrest === "plates") {
    // LA CLÁSICA: el marco de abajo, la cruceta del plegado, y una paleta por pie colgada del frente del asiento
    const cr = C3.caster.radiusCells, cx = F.footX0 - cr - C3.caster.heelGapCells, mid = (F.backPost + cx) / 2;
    for (const s of [-1, 1]) {
      rod(m, [cx, low, s * z], [F.backPost, low, s * z], tube, frame);
      rod(m, [mid - s * 0.25, railY, s * z], [mid + s * 0.25, low, -s * z], tube * 0.8, frame);
      const plateX0 = F.footX0 + (F.footX1 - F.footX0) * 0.2, plateX1 = F.footX1 - (F.footX1 - F.footX0) * 0.12;
      rod(m, [F.seatFront, railY, s * z], [plateX0 + 0.4, F.footY - 0.35, s * (F.footHalf + 0.3)], tube, frame);
      box(m, [plateX0, F.footY - 0.45, s > 0 ? F.footIn : -F.footHalf - 0.3], [plateX1, F.footY - 0.04, s > 0 ? F.footHalf + 0.3 : -F.footIn], frame);
    }
  } else {
    // LA DEPORTIVA: el frente baja hasta una sola barra bajo los pies metidos; atrás, las antivuelco
    const barX = (F.footX0 + F.footX1) / 2, len = (F.footX1 - F.footX0) * 0.62;
    for (const s of [-1, 1]) {
      rod(m, [F.seatFront, railY, s * z], [barX, F.footY - 0.3, s * (z - 0.6)], tube, frame);
      const ar = C3.antiTip.radiusCells, ax = F.backPost - C3.antiTip.backCells;
      rod(m, [F.backPost, railY - 1.2, s * z], [ax, ar + 0.2, s * z], tube * 0.8, frame);
      disc(m, [ax, ar, s * z], ar, 0.6, tyre, 8);
    }
    box(m, [barX - len / 2, F.footY - 0.42, -F.footHalf + 0.2], [barX + len / 2, F.footY - 0.04, F.footHalf - 0.2], frame);
  }

  // LAS RUEDAS GRANDES: llanta, aro, rayos cruzados, cubo y, afuera, el aro de empuje con sus soportes
  const wheels = [];
  for (const s of [-1, 1]) {
    const w = mesh(), r = F.r, hw = W.widthCells;
    ring(w, [0, 0, 0], r * W.tyreK, r, hw, tyre);
    ring(w, [0, 0, 0], r * W.rimK, r * W.tyreK, hw * 0.7, rim);
    for (let k = 0; k < W.spokes; k++) {
      const t = (k / W.spokes) * TAU + (k % 2 ? 0.12 : 0), zz = (k % 2 ? -1 : 1) * hw * 0.18;
      rod(w, [Math.cos(t) * W.hubCells * 0.8, Math.sin(t) * W.hubCells * 0.8, zz], [Math.cos(t) * r * W.rimK, Math.sin(t) * r * W.rimK, zz], W.spokeCells, spoke, 4);
    }
    disc(w, [0, 0, 0], W.hubCells, hw + 0.5, frame, 10);
    ring(w, [0, 0, s * F.pushG], F.pushR - W.pushTubeCells / 2, F.pushR + W.pushTubeCells / 2, W.pushTubeCells, pushInk);
    for (let k = 0; k < 4; k++) {
      const t = (k / 4) * TAU + 0.4, rr = r * (W.rimK + W.tyreK) / 2;
      rod(w, [Math.cos(t) * rr, Math.sin(t) * rr, s * hw * 0.3], [Math.cos(t) * F.pushR, Math.sin(t) * F.pushR, s * (F.pushG - W.pushTubeCells / 2)], W.spokeCells, pushInk, 4);
    }
    wheels.push({ side: s, hub: [F.hubX, F.hubY, s * F.zW], camber: -s * F.camber, mesh: plain(w) });
  }
  out = { fit: F, frame: plain(m), wheels };
  byKey.set(key, out);
  return out;
}

/** Una rueda en el marco de la persona: girada `spin` sobre su eje (Z), inclinada `camber` sobre X y en su cubo. */
function placeWheel(w, spin, p) {
  const cs = Math.cos(spin), sn = Math.sin(spin), cc = Math.cos(w.camber), sc = Math.sin(w.camber);
  const x1 = p[0] * cs - p[1] * sn, y1 = p[0] * sn + p[1] * cs, z1 = p[2];
  return [x1, y1 * cc - z1 * sc, y1 * sc + z1 * cc];
}

/**
 * LA SILLA PARA EL HORNEADO 2D: todas sus piezas en una malla colgada de la cadera (`bake2d.js → withExtras`), con
 * las ruedas giradas `spin`. `pose` es la de `seatInChair`: su `root` se descuenta para que la silla quede en el
 * piso aunque la cadera baje.
 */
export function chairPieces(carved, chair, pose, spin = 0) {
  const C = chairMeshes(carved, chair), hips = carved.joints[B.hips];
  const off = [hips[0] + pose.root[0], hips[1] + pose.root[1], hips[2] + pose.root[2]];
  const out = { positions: [], normals: [], colors: [...C.frame.colors], indices: [...C.frame.indices] };
  for (let i = 0; i < C.frame.positions.length; i += 3) {
    out.positions.push(C.frame.positions[i] - off[0], C.frame.positions[i + 1] - off[1], C.frame.positions[i + 2] - off[2]);
  }
  out.normals.push(...C.frame.normals);
  for (const w of C.wheels) {
    const base = out.positions.length / 3, M = w.mesh;
    for (let i = 0; i < M.positions.length; i += 3) {
      const p = placeWheel(w, spin, [M.positions[i], M.positions[i + 1], M.positions[i + 2]]);
      const n = placeWheel(w, spin, [M.normals[i], M.normals[i + 1], M.normals[i + 2]]);
      out.positions.push(p[0] + w.hub[0] - off[0], p[1] + w.hub[1] - off[1], p[2] + w.hub[2] - off[2]);
      out.normals.push(n[0], n[1], n[2]);
    }
    out.colors.push(...M.colors);
    for (const q of M.indices) out.indices.push(base + q);
  }
  return [{ bone: "hips", mesh: out }];
}
