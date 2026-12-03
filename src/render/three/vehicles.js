import CATALOG from "../../assets/vehicles.json" with { type: "json" };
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

function wheel(faces, x, z, width, radius, ink) {
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, b = (i + 1) * Math.PI / 6;
    const rim = (angle, offset) => [x + Math.cos(angle) * radius, z + Math.sin(angle) * radius, offset];
    faces.quad(rim(a, -width), rim(b, -width), rim(b, width), rim(a, width), ink);
    for (const side of [-width, width]) {
      faces.triangle([x, z, side], rim(a, side), rim(b, side), ink);
    }
  }
}

function helmet(faces, x, base, color) {
  const center = base + 0.23;
  const p = (longitude, latitude) => [x + 0.23 * Math.cos(longitude) * Math.cos(latitude),
    center + 0.23 * Math.sin(latitude), 0.22 * Math.sin(longitude) * Math.cos(latitude)];
  for (let u = 0; u < 8; u++) for (let v = 0; v < 4; v++) {
    const a = u * Math.PI / 4, b = (u + 1) * Math.PI / 4;
    const c = (v - 2) * Math.PI / 4, d = (v - 1) * Math.PI / 4;
    faces.quad(p(a, c), p(b, c), p(b, d), p(a, d), color);
  }
}

function rider(faces, pose, vx, color) {
  const { shirt, skin, pants } = CATALOG.driver3d;
  const x = pose.at[0] * vx, seat = pose.seatM;
  block(faces, x - 0.02, 0, seat - 0.22, 0.51, 0.54, 0.31, pants);
  block(faces, x + 0.08, 0, seat + 0.03, 0.46, 0.7, 0.66, shirt);
  helmet(faces, x + 0.19, seat + 0.68, pose.helmet ? color(pose.helmet) : skin);
  for (const side of [-0.33, 0.33]) {
    block(faces, x + 0.36, side, seat + 0.25, 0.58, 0.13, 0.15, shirt);
  }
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
      const twoWheels = state.vehicleKey === "scooter" || state.vehicleKey === "bici";
      const faces = new Faces(), vx = last.w / (2 * PPM) * (twoWheels ? 0.65 : 1),
        vy = last.h / (2 * PPM) * (twoWheels ? 0.62 : 1);
      const color = value => value === "$color" ? last.color : value === "$roof" ? last.roof : value;
      for (const part of last.body3d || []) {
        const base = part.z[0], extent = part.z[1] - base;
        if (twoWheels && base === 0 && part.at[1] === 0) {
          wheel(faces, part.at[0] * vx, extent / 2, part.size[1] * vy, extent / 2, color(part.ink || last.color));
          continue;
        }
        block(faces, part.at[0] * vx, part.at[1] * vy, base,
          part.size[0] * 2 * vx, part.size[1] * 2 * vy, extent,
          color(part.side || part.ink || last.color), color(part.top || part.ink || last.roof));
      }
      if (twoWheels && last.driver) rider(faces, last.driver, vx, color);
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
