// Una receta del catálogo alimenta el mismo aparejo en Canvas y Three.js.
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { seasonFixtures } from "../../content/seasons.js";
import { PX_PER_M } from "../../domain/units.js";
import { state } from "../../game/state.js";
import { ctx } from "./gfx.js";
import { makeRig } from "./rig3d.js";
import { queueOverLike } from "./bodies.js";
import { registerLampSource } from "./nightlights.js";

const TAU = Math.PI * 2;
const M = MATERIALS.seasons;

const rings = (n, point) => Array.from({ length: n }, (_, i) => point(i / n, i));
const polar = (r, a, h) => [r * Math.cos(a), r * Math.sin(a), h];
const colorAt = (colors, i) => colors[i % colors.length];

function band(R, lower, upper, palette) {
  for (let i = 0; i < lower.length; i++) {
    const j = (i + 1) % lower.length;
    R.poly([lower[i], lower[j], upper[j], upper[i]], colorAt(palette, i));
  }
}

function bulbs(R, item, locate, radius) {
  for (let i = 0; i < item.bulbs; i++) {
    R.glow(locate(i / Math.max(1, item.bulbs - 1), i), radius, colorAt(item.lights, i));
  }
}

function star(R, height, gold) {
  const shape = rings(10, (t, i) => polar(i % 2 ? 0.69 : 1.48, t * TAU - Math.PI / 2, 0));
  R.poly(shape.map(([x, y]) => [x, y, height - 0.65]), gold);
  for (const ry of [-0.15, 0.15]) {
    R.poly(shape.map(([x, y]) => [x, ry, height - 1.48 - y]), gold);
  }
}

function christmasTree(R, item) {
  const h = item.heightM, r = item.widthM / 2;
  R.at(0.35, () => {
    const skirt = rings(16, (t) => polar(r * 0.56, t * TAU, 0.24));
    R.poly(skirt, M.treeSkirt, item.trim, 0.14);
    R.box(0, 0, 0.18, h * 0.19, 0.95, 0.95, M.trunk);
    for (const [u, v, w, d, top, color] of [
      [-1.55, 0.1, 1.1, 0.92, 0.84, M.giftWrap[0]],
      [-0.95, 1.28, 0.76, 0.86, 0.72, M.giftWrap[1]],
      [1.35, 0.55, 1.1, 0.79, 0.75, M.giftWrap[2]],
      [0.35, -1.4, 0.89, 0.9, 0.96, M.giftWrap[3]],
    ]) {
      R.box(u, v, 0.25, top, w, d, color, u);
      R.box(u, v, top, top + 0.035, w, d * 0.14, item.trim, u);
      R.box(u, v, top, top + 0.035, w * 0.14, d, item.trim, u);
    }
  });
  const tiers = 9;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers, z = h * (0.12 + 0.72 * t), width = r * (1 - t * 0.9);
    R.at(z, () => {
      const rim = rings(18, (a, k) => polar(width * (k % 2 ? 0.9 : 1), a * TAU, z - (k % 2 ? 0 : 0.17)));
      const crown = rings(18, (a) => polar(width * 0.49, a * TAU, Math.min(h - 0.85, z + h * 0.17)));
      band(R, rim, crown, item.foliage);
      R.poly(crown, item.foliage[0]);
    });
  }
  R.at(h + 0.1, () => {
    bulbs(R, item, (t, i) => {
      const tier = Math.floor(t * (tiers - 0.01));
      const s = tier / tiers, z = h * (0.12 + 0.72 * s) + 0.08 + (i % 3) * 0.16;
      return polar(r * (1 - s * 0.9) * 0.96, i * 2.39996, z);
    }, 0.24);
    for (let i = 0; i < tiers; i++) {
      const s = i / tiers, width = r * (1 - s * 0.9), z = h * (0.13 + 0.72 * s);
      for (let k = 0; k < 6; k++) {
        const t = k / 6 * TAU + i * 0.5;
        R.dot(polar(width * 0.85, t, z), 0.29, k % 2 ? M.ornament : item.trim);
      }
    }
    star(R, h, M.star);
  });
}

function arch(R, item) {
  const half = item.widthM / 2, h = item.heightM, rise = Math.min(h * 0.44, half), base = h - rise;
  const point = (t) => [-Math.cos(t * Math.PI) * half, 0, base + Math.sin(t * Math.PI) * rise];
  R.at(2, () => {
    for (const side of [-1, 1]) {
      R.box(side * half, 0, 0, 0.3, 0.61, 0.64, item.trim);
      R.line([[side * half, 0, 0.25], [side * half, 0, base]], 0.39, item.foliage[0]);
      for (let i = 1; i <= 4; i++) {
        R.glow([side * half, 0, base * i / 5], 0.14, colorAt(item.lights, i));
      }
    }
  });
  R.at(h, () => {
    R.line(rings(19, (_, i) => point(i / 18)), 0.45, item.foliage[0]);
    R.line(rings(19, (_, i) => {
      const [x, , z] = point(i / 18);
      return [x, -0.19, z - 0.09];
    }), 0.14, item.foliage.at(-1));
    bulbs(R, item, (t, i) => {
      const [x, , z] = point(t);
      return [x, i % 2 ? -0.22 : 0.22, z + (i % 3) * 0.11];
    }, 0.14);
    R.poly([[-0.8, -0.52, h + 0.2], [0, -0.13, h + 0.27], [0.83, -0.52, h + 0.2],
      [0.69, 0.45, h + 0.2], [0, 0.16, h + 0.27], [-0.69, 0.45, h + 0.2]], M.bow);
    R.glow([0, 0, h + 0.3], 0.24, item.trim);
  });
}

function treeLights(R, item) {
  const h = item.heightM, r = item.widthM / 2;
  const point = (t) => polar(r * (0.84 + 0.12 * Math.sin(t * Math.PI)), t * TAU * 2.65, h * (0.56 + t * 0.43));
  R.at(h, () => {
    R.line(rings(36, (_, i) => point(i / 35)), 0.049, item.foliage[0]);
    bulbs(R, item, (t) => point(t), 0.13);
  });
}

const recipes = { "christmas-tree": christmasTree, "holiday-arch": arch, "tree-lights": treeLights };

export function drawSeasonFixtures(view) {
  for (const item of seasonFixtures(view)) {
    // Las guirnaldas y los arcos pueden pasar por encima del carro.
    queueOverLike({ x: item.x, y: item.y, paint() {
      const R = makeRig(ctx, item.x, item.y, item.angle, PX_PER_M, state.cam, "cam", M.shade, item.heightM + 0.5);
      recipes[item.kind](R, item);
      R.flush();
    } });
  }
}

registerLampSource((view, pad) => seasonFixtures(view, pad)
  .filter((item) => item.kind !== "tree-lights")
  .map((item) => ({
    x: item.x, y: item.y, type: "warm",
    r: item.kind === "christmas-tree" ? 30 : 15,
    intensity: item.kind === "christmas-tree" ? 0.46 : 0.19,
  })));
