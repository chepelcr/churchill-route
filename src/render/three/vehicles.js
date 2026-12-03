import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { Group } from "three";
import { state, traffic, parked } from "../../game/state.js";
import { WORLD2D as W } from "../../world2d/index.js";
import { Faces, surfacePoint } from "./geometry.js";

const PALETTE = MATERIALS.captureVehicles;

function block(faces, x, y, z, dx, dy, h, side, top = side) {
  const a = [x - dx / 2, z, y - dy / 2], b = [x + dx / 2, z, y - dy / 2];
  const c = [x + dx / 2, z, y + dy / 2], d = [x - dx / 2, z, y + dy / 2];
  const upper = [a, b, c, d].map(p => [p[0], z + h, p[2]]);
  [a, b, c, d].forEach((v, i, corners) => faces.quad(v, upper[i], upper[(i + 1) % 4], corners[(i + 1) % 4], side));
  faces.quad(upper[0], upper[3], upper[2], upper[1], top);
}

export function vehicleScene(material) {
  const PPM = W.PX_PER_M;
  const ambient = new Faces();
  block(ambient, 0, 0, 0.27, 0.93, 0.84, 0.63, PALETTE.trafficBody);
  block(ambient, 0.05, 0, 0.88, 0.43, 0.73, 0.62, PALETTE.trafficGlass, PALETTE.trafficRoof);
  const prototype = ambient.mesh(material);
  const others = Array.from({ length: 32 }, () => prototype.clone());
  const group = new Group();
  group.add(...others);
  let player = null, last = null;

  function renderVehicles(blend, override) {
    if (last !== state.veh) {
      if (player) {
        group.remove(player);
        player.geometry.dispose();
      }
      last = state.veh;
      const faces = new Faces(), vx = last.w / (2 * PPM), vy = last.h / (2 * PPM);
      const color = value => value === "$color" ? last.color : value === "$roof" ? last.roof : value;
      for (const part of last.body3d || []) {
        block(faces, part.at[0] * vx, part.at[1] * vy, part.z[0],
          part.size[0] * 2 * vx, part.size[1] * 2 * vy, part.z[1] - part.z[0],
          color(part.side || part.ink || last.color), color(part.top || part.ink || last.roof));
      }
      if (!faces.positions.length) block(faces, 0, 0, 0, vx * 1.7, vy * 1.7, last.heightM || 1.5, last.color);
      player = faces.mesh(material);
      group.add(player);
    }
    const { p } = state;
    player.position.set(...surfacePoint(p.x, p.y, state.zM));
    player.rotation.y = -p.a;
    player.rotation.z = Math.atan(state.grade);
    player.visible = !state.attract && (override || blend < 0.91);
    let i = 0;
    for (const collection of [traffic, parked]) for (const v of collection) {
      if (i === others.length || Math.hypot(v.x - p.x, v.y - p.y) > 740) continue;
      const mesh = others[i++];
      mesh.visible = true;
      mesh.position.set(...surfacePoint(v.x, v.y, W.groundZAt(v.x, v.y)));
      mesh.rotation.y = -v.a;
      mesh.scale.set((v.w || 16) / PPM, 1, (v.h || 10) / PPM);
    }
    for (; i < others.length; i++) others[i].visible = false;
  }
  return { group, renderVehicles };
}
