// CUÁNTO OCUPA UNA PERSONA SENTADA EN UN JUEGO, en metros y en el marco de su asiento (adelante, a la derecha, arriba de los
// pies): el mismo modelo tallado y la misma pose con que se pinta (`three/avatars.js`), vértice por vértice, por partes.
import { normalizeAvatar } from "../../src/avatar/index.js";
import { BONES, carveAvatar, rigOf, statureOf } from "../../src/avatar/voxel.js";
import { boneMatrices } from "../../src/avatar/skeleton.js";
import { gaitPose, newGait } from "../../src/game/gait.js";
import { lookFor } from "../../src/avatar/people.js";
import AVATARS from "../../src/assets/avatars.json" with { type: "json" };

export const riderLook = (i, over = {}) => normalizeAvatar({ ...lookFor("feria", `m${i}`), wheelchair: { enabled: false }, ...over });
/** La más grande que puede sentarse: alta, gruesa y con afro. */
export const biggest = () => riderLook("grande", { height: 2, weight: 2, hair: { style: "afro", color: "#222222" } });

/** { head, body, legs, arms }: cada una [adelante mín, máx, lado mín, máx, abajo, arriba]. */
export function seatedBody(profile, opts = {}) {
  const carved = carveAvatar(profile), cellM = AVATARS.gait.scale.walkTopM * statureOf(profile) / carved.crown, rig = { ...rigOf(carved), cellM };
  const pose = gaitPose(newGait(), rig, undefined, { rider: { seated: 1, swing: 0, bench: true }, ...opts }), { M, T } = boneMatrices(carved.joints, pose), P = carved.positions, out = {};
  for (let i = 0; i < carved.skin.length; i++) {
    const b = carved.skin[i], J = carved.joints[b], m = M[b], v = [P[i * 3] - J[0], P[i * 3 + 1] - J[1], P[i * 3 + 2] - J[2]];
    const q = [0, 1, 2].map((r) => (m[r * 3] * v[0] + m[r * 3 + 1] * v[1] + m[r * 3 + 2] * v[2] + T[b][r]) * cellM);
    const n = BONES[b], part = n === "head" || n === "neck" ? "head" : /arm|hand/i.test(n) ? "arms" : /thigh|shin|foot/.test(n) ? "legs" : "body";
    const B = (out[part] ??= [9, -9, 9, -9, 9, -9]);
    for (const [k, c] of [[0, q[0]], [1, q[2]], [2, q[1]]]) { B[k * 2] = Math.min(B[k * 2], c); B[k * 2 + 1] = Math.max(B[k * 2 + 1], c); }
  }
  return out;
}
