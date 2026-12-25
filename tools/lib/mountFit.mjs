// CUÁNTO SE METE QUIEN MONTA EN SU ANIMAL: los vértices de las piernas de la persona tallada, con su pose de jinete, contra los
// bloques de la montura. Devuelve, por parte, cuántos quedan adentro y a qué hondura (metros).
import { BONES, carveAvatar, rigOf, statureOf } from "../../src/avatar/voxel.js";
import { boneMatrices, legScale } from "../../src/avatar/skeleton.js";
import { gaitPose, newGait } from "../../src/game/gait.js";
import { holidaySeat } from "../../src/render/c2d/holidaySeats.js";
import { girthM, saddle, stirrup } from "../../src/domain/carousel.js";
import AVATARS from "../../src/assets/avatars.json" with { type: "json" };

export function mountBoxes(type) {
  const boxes = [], none = () => {};
  const R = new Proxy({}, { get: (_, k) => (k === "box" ? (u, v, z0, z1, w, d) => boxes.push([u - w / 2, u + w / 2, v - d / 2, v + d / 2, z0, z1]) : none) });
  holidaySeat(R, type, 3.4);
  return boxes;
}
export function legsInside(profile, type) {
  const carved = carveAvatar(profile), cellM = AVATARS.gait.scale.walkTopM * statureOf(profile) / carved.crown, rig = { ...rigOf(carved), cellM };
  const pose = gaitPose(newGait(), rig, undefined, { rider: { seated: 1, swing: 0, bench: false, girthM, stirrupM: stirrup - (saddle - 0.35) } }), _ = (pose.scale = pose.legs ? legScale(pose) : null), { M, T } = boneMatrices(carved.joints, pose), P = carved.positions;
  const boxes = mountBoxes(type), out = {}, span = { lateral: [9, -9], z: [9, -9], rig };
  for (let i = 0; i < carved.skin.length; i++) {
    const b = carved.skin[i], n = BONES[b]; if (!/thigh|shin|foot/i.test(n)) continue;
    const J = carved.joints[b], m = M[b], v = [P[i * 3] - J[0], P[i * 3 + 1] - J[1], P[i * 3 + 2] - J[2]];
    const q = [0, 1, 2].map((r) => (m[r * 3] * v[0] + m[r * 3 + 1] * v[1] + m[r * 3 + 2] * v[2] + T[b][r]) * cellM), at = [q[0] - 0.08, q[2], q[1] + saddle - 0.35];
    const part = n.replace(/[RL]$|^[rl]_?/g, ""), o = (out[part] ??= { all: 0, in: 0, deep: 0, side: [9, 0], z: [9, -9], x: [9, -9] });
    o.all++; o.side = [Math.min(o.side[0], Math.abs(at[1])), Math.max(o.side[1], Math.abs(at[1]))]; o.z = [Math.min(o.z[0], at[2]), Math.max(o.z[1], at[2])]; o.x = [Math.min(o.x[0], at[0]), Math.max(o.x[1], at[0])];
    let deep = 0; for (const B of boxes) deep = Math.max(deep, Math.min(at[0] - B[0], B[1] - at[0], at[1] - B[2], B[3] - at[1], at[2] - B[4], B[5] - at[2]));
    if (deep > 0.02) o.in++; o.deep = Math.max(o.deep, deep);
  }
  return { out, rig };
}
