// tools/lib/clearHead.mjs — ¿SE METE UN BRAZO EN LA CABEZA O EN EL PELO? Cuenta los vértices del antebrazo y la mano que caen adentro de la cabeza
// de alguien (la suya o la de su pareja), con el peinado que lleve. La cabeza se mira por columnas: lo que va del vértice más bajo al más alto.
import { BONES, boneMatrices, carveAvatar } from "../../src/avatar/index.js";

const HEAD = new Set(BONES.map((b, i) => [b, i]).filter(([b]) => b === "head" || b.startsWith("hair")).map(([, i]) => i));
export const ARM = new Set(BONES.map((b, i) => [b, i]).filter(([b]) => /^(lowerArm|hand|thumb|index|fingers)/.test(b)).map(([, i]) => i));
const bodies = new Map();
export const bodyOf = (look) => { const k = JSON.stringify(look); if (!bodies.has(k)) bodies.set(k, carveAvatar(look)); return bodies.get(k); };
/** Los vértices de unos huesos donde los deja la pose, en celdas desde la raíz. */
function placed(m, pose, bones) {
  const { M, T } = boneMatrices(m.joints, pose), out = [], P = m.positions;
  for (let i = 0; i < m.skin.length; i++) {
    const b = m.skin[i]; if (!bones.has(b)) continue;
    const J = m.joints[b], s = pose.scale ? [0, 1, 2].map((a) => pose.scale[b * 3 + a]) : [1, 1, 1], v = [0, 1, 2].map((a) => (P[i * 3 + a] - J[a]) * s[a]), q = M[b];
    out.push([0, 1, 2].map((r) => q[r * 3] * v[0] + q[r * 3 + 1] * v[1] + q[r * 3 + 2] * v[2] + T[b][r]));
  }
  return out;
}
/** `to`: de la raíz de quien lleva el brazo a la de quien lleva la cabeza, en celdas (sin decirla, la suya). Devuelve cuántos vértices se meten. */
export function inHead(arms, head, to = (v) => v) {
  const cols = new Map(), key = (x, z) => Math.round(x) + ":" + Math.round(z);
  for (const [x, y, z] of placed(head.m, head.pose, HEAD)) { const k = key(x, z), c = cols.get(k); if (!c) cols.set(k, [y, y]); else { c[0] = Math.min(c[0], y); c[1] = Math.max(c[1], y); } }
  let n = 0; for (const v of placed(arms.m, arms.pose, ARM)) { const [x, y, z] = to(v), c = cols.get(key(x, z)); if (c && y > c[0] + 0.4 && y < c[1] - 0.4) n++; }
  return n;
}
