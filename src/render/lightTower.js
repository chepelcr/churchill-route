// LA TORRE DE LUZ — un solo elemento para todas: Lito Pérez, Las Playitas y la que se ponga mañana desde el editor.
//
// Qué ES una torre es data (`assets/lights.json → types.<tipo>.tower`, en metros): el palo por tramos con sus bridas, la
// escalerilla con su jaula, la plataforma, y arriba el mástil con sus filas de reflectores. HACIA DÓNDE MIRA son dos
// ángulos que trae cada una donde se para (`yawDeg`, `tiltDeg`; `tower.head` los da por defecto):
//
//   * `yawDeg` la gira sobre su palo, a un lado o al otro de su rumbo;
//   * `tiltDeg` la baja: 0 mira al horizonte, 90 derecho al piso. El mástil se inclina hacia adelante una parte
//     (`leanK`) y los reflectores ponen el resto en su travesaño, siempre DELANTE del mástil, que así no tapa ninguno.
//
// LA LUZ SALE DE AHÍ: `towerAim` da la cabeza, el rumbo y dónde cae su pozo en el suelo, y eso mismo leen el mapa de luz
// del lienzo y el foco 3D (`from`). No hay un segundo número para la luz que se pueda separar del dibujo.
import LIGHTS from "../assets/lights.json" with { type: "json" };
import { WORLD2D as W } from "../world2d/index.js";
import { PX_PER_M } from "../domain/units.js";
import { LANDMARK_TYPE } from "../domain/vocabulary.generated.js";

const RAD = Math.PI / 180;
export const towerSpec = (type) => LIGHTS.types[type]?.tower || null;
/** Lo que una torre puesta dice de sí misma: por su id en `tower.places`, y encima lo que traiga quien la dibuja. */
export const towerPlace = (type, id, own = null) => ({ ...(towerSpec(type)?.places?.[id] || {}), ...(own || {}) });

/** Hacia dónde mira y qué alumbra. `ang` es su rumbo (radianes de mundo); en metros, desde el pie del palo. */
export function towerAim(T, ang, place = {}) {
  const H = T.head, yaw = ang + (place.yawDeg ?? H.yawDeg ?? 0) * RAD;
  const tilt = Math.max(H.minTiltDeg, Math.min(90, place.tiltDeg ?? H.tiltDeg)) * RAD;
  const mastM = place.heightM ?? T.mast.heightM, lean = tilt * H.leanK;
  const mid = H.fromM + (H.groups - 1) / 2 * H.groupM, out = H.standOffM;
  const outM = Math.sin(lean) * mid + Math.cos(tilt) * out, headM = mastM + Math.cos(lean) * mid - Math.sin(tilt) * out;
  // donde el eje de los reflectores toca el suelo, y cuánto abre ahí
  const reachM = Math.min(H.maxReachM, tilt >= Math.PI / 2 ? 0 : headM / Math.tan(tilt));
  const poolM = Math.min(H.maxPoolM, Math.hypot(headM, reachM) * Math.tan((place.spreadDeg ?? H.spreadDeg) * RAD));
  return { yaw, tilt, lean, mastM, outM, headM, reachM: reachM + outM, poolM };
}

/** El pozo de una torre parada en (x, y) px, como lámpara de `nightlights.js` y `three/lights3d.js`. */
export function towerPool(type, x, y, ang, place, ppm, intensity = 1) {
  const A = towerAim(towerSpec(type), ang, place), c = Math.cos(A.yaw), s = Math.sin(A.yaw);
  return {
    x: x + c * A.reachM * ppm, y: y + s * A.reachM * ppm, type, field: true, r: A.poolM * ppm,
    intensity: intensity * (place?.strength ?? 1) * LIGHTS.types[type].scatter.groundStrength,
    from: { x: x + c * A.outM * ppm, y: y + s * A.outM * ppm, heightM: A.headM },
  };
}

/** El rumbo de una torre suelta: hacia la cancha más cercana; sin ninguna a 90 m, el que traiga. */
export function pitchBearing(x, y, fallback) {
  let closest = (90 * PX_PER_M) ** 2, bearing = fallback;
  for (const field of W.LANDMARKS) {
    if (field.type !== LANDMARK_TYPE.STADIUM) continue;
    const dx = field.x - x, dy = field.y - y, d2 = dx * dx + dy * dy;
    if (d2 < closest) { closest = d2; bearing = Math.atan2(dy, dx); }
  }
  return bearing;
}

const add = (p, v, k) => [p[0] + v[0] * k, p[1] + v[1] * k, p[2] + v[2] * k];

// un disco grueso: dos tapas y su canto
function drum(R, o, axis, e1, e2, r, thick, ink, n = 12, cap = true) {
  const A = R.circle(o, e1, e2, r, n), B = R.circle(add(o, axis, thick), e1, e2, r, n);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; R.poly([A[i], A[j], B[j], B[i]], ink); }
  if (cap) { R.poly(A, ink); R.poly(B, ink); }
}

/**
 * La torre en un aparejo (`rig3d.js` o `three/rigMesh.js`), parada en su origen con +u hacia su rumbo. `lite` es el
 * lienzo: desde arriba los peldaños, la jaula y las cartelas miden menos de un píxel. `baseM`: de dónde sale el palo.
 */
export function towerForm(R, T, place, { baseM = 0, lit = false, lite = false } = {}) {
  const I = T.inks, M = T.mast, H = T.head, P = T.platform, L = T.ladder, A = towerAim(T, 0, place), top = A.mastM;
  const rAt = (z) => (M.baseDM + (M.topDM - M.baseDM) * Math.min(1, z / top)) / 2;
  // ── el palo, en tramos que se angostan, con una brida en cada junta
  const joints = [0, ...M.jointsK, 1].map((k) => k * top);
  R.at(top * 0.5, () => {
    for (let i = 0; i + 1 < joints.length; i++) {
      const z0 = Math.max(baseM, joints[i]), z1 = joints[i + 1];
      if (z1 > z0) R.line([[0, 0, z0], [0, 0, z1]], rAt((z0 + z1) / 2) * 2, I.mast);
    }
    for (const z of joints) if (z >= baseM && (!lite || z > 0)) {
      const r = rAt(z), f = r * M.flangeK, t = M.flangeTM;
      drum(R, [0, 0, Math.max(0, z - t / 2)], [0, 0, 1], [1, 0, 0], [0, 1, 0], f, t, I.flange, lite ? 8 : 14);
      if (lite) continue;
      for (let k = 0; k < M.gussets; k++) {
        const a = (k + 0.5) / M.gussets * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), at = (q, h) => [c * q, s * q, h];
        if (z < top) R.poly([at(r * 0.9, z + t / 2), at(f * 0.94, z + t / 2), at(r * 0.9, z + M.gussetM)], I.flange);
        if (z > 0) R.poly([at(r * 0.9, z - t / 2), at(f * 0.94, z - t / 2), at(r * 0.9, z - M.gussetM)], I.flange);
      }
    }
    // ── la escalerilla por detrás, y la jaula en lo alto
    if (lite) return;
    for (let z = Math.max(baseM, 0) + L.fromM; z < top - 0.3; z += L.stepM) R.line([[-rAt(z), -L.halfM, z], [-rAt(z) - 0.12, -L.halfM, z], [-rAt(z) - 0.12, L.halfM, z], [-rAt(z), L.halfM, z]], 0.05, I.rail);
    const hoop = (z) => Array.from({ length: 7 }, (_, i) => { const a = Math.PI / 2 + i / 6 * Math.PI; return [-rAt(z) + Math.cos(a) * L.cageRM * 1.5, Math.sin(a) * L.cageRM, z]; });
    const z0 = Math.max(baseM + L.fromM, top - L.cageM), n = Math.max(2, Math.round((top - z0) / L.hoopM));
    for (let i = 0; i <= n; i++) R.line(hoop(z0 + (top - z0) * i / n), 0.05, I.rail);
    for (const k of [1, 2, 3, 4, 5]) R.line([hoop(z0)[k], hoop(top)[k]], 0.05, I.rail);
  });
  // ── la plataforma: marco, viguetas y baranda
  const [du, dv] = P.sizeM.map((m) => m / 2), pu = P.offM, z = top;
  const ring = (h) => [[pu - du, -dv, h], [pu + du, -dv, h], [pu + du, dv, h], [pu - du, dv, h], [pu - du, -dv, h]];
  R.at(top, () => {
    R.line(ring(z), 0.12, I.flange);
    for (let i = 1; i < P.joists; i++) { const v = -dv + 2 * dv * i / P.joists; R.line([[pu - du, v, z], [pu + du, v, z]], lite ? 0.12 : 0.07, I.rail); }
    if (!lite) for (const u of [-0.33, 0.33]) R.line([[pu + du * u, -dv, z - 0.05], [pu + du * u, dv, z - 0.05]], 0.07, I.rail);
    for (const h of lite ? [P.railM] : [P.railM / 2, P.railM]) R.line(ring(z + h), 0.06, I.rail);
    const posts = lite ? 0 : P.posts;
    for (let i = 0; i <= posts; i++) for (const s of [-1, 1]) if (posts) { const v = -dv + 2 * dv * i / posts; R.line([[pu + s * du, v, z], [pu + s * du, v, z + P.railM]], 0.06, I.rail); }
    if (posts) for (const s of [-1, 1]) R.line([[pu, s * dv, z], [pu, s * dv, z + P.railM]], 0.06, I.rail);
  });
  // ── la cabeza: girada `yaw` sobre el palo, el mástil inclinado y los reflectores delante de él
  const cy = Math.cos(A.yaw), sy = Math.sin(A.yaw), side = [-sy, cy, 0];
  const pole = [Math.sin(A.lean) * cy, Math.sin(A.lean) * sy, Math.cos(A.lean)];
  const face = [Math.cos(A.tilt) * cy, Math.cos(A.tilt) * sy, -Math.sin(A.tilt)], up = [Math.sin(A.tilt) * cy, Math.sin(A.tilt) * sy, Math.cos(A.tilt)];
  const foot = [0, 0, top], poleM = H.fromM + (H.groups - 1) * H.groupM + H.overM, r = H.lampRM;
  R.at(top + 1, () => R.line([foot, add(foot, pole, poleM)], H.poleDM, I.mast));
  for (let g = 0; g < H.groups; g++) {
    const at = add(foot, pole, H.fromM + g * H.groupM), c = add(at, face, H.standOffM - H.lampTM);
    R.at(top + 2 + g, () => {
      const half = H.gapM + (H.perSide - 1) * H.pitchM + r;
      R.line([at, c], 0.14, I.flange);
      R.line([add(c, side, -half), add(c, side, half)], 0.12, I.flange);
      for (const row of H.rows === 1 ? [0] : [-0.5, 0.5]) for (const s of [-1, 1]) for (let i = 0; i < H.perSide; i++) {
        const o = add(add(c, side, s * (H.gapM + i * H.pitchM)), up, row * H.rowM), f = add(o, face, H.lampTM);
        const lens = R.circle(add(f, face, 0.015), side, up, r * 0.86, lite ? 8 : 12);
        const glass = () => { if (lit && R.glowPoly) R.glowPoly(lens, I.core); else R.poly(lens, lit ? I.core : I.glass); };
        const seen = R.faces(f, face);
        if (!seen) glass();
        if (lite) { R.line([o, f], r * 1.7, I.housing); R.poly(R.circle(seen ? f : o, side, up, r, 8), I.housing); }
        else {
          // la campana: más angosta atrás, con su aro
          const B = R.circle(add(o, face, -0.12), side, up, r * 0.5, 12), F = R.circle(f, side, up, r, 12);
          for (let k = 0; k < 12; k++) { const j = (k + 1) % 12; R.poly([B[k], B[j], F[j], F[k]], I.housing); }
          R.poly(B, I.housing); R.poly(F, I.housing);
        }
        if (seen) glass();
      }
    });
  }
}
