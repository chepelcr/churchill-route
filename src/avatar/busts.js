// Como en el pesebre, el reparto viste al avatar de Tsuru. Sólo cambia el
// acabado de las tintas y el destino de la malla, que aquí es el bronce fijo.
import AVATARS from "../assets/avatars.json" with { type: "json" };
import { DEFAULT_AVATAR, normalizeAvatar } from "./tsuru/schema.js";
import { mixHex, tone } from "./tsuru/raster.js";
import { rgb } from "./mesh.js";
import { headProfile } from "./heads.js";
import { carveAvatarHead, headBackOf } from "./voxel.js";

const portraits = new Map();

export function portraitHead(id, inks) {
  const key = JSON.stringify([id, inks]);
  if (portraits.has(key)) return portraits.get(key);
  const { recipes, palette } = AVATARS.heads;
  const paints = Object.fromEntries(Object.entries(palette).map(([name, [ink, tint]]) => [name, tone(inks[ink], tint)]));
  const profile = normalizeAvatar({ ...DEFAULT_AVATAR, ...headProfile(recipes[id], paints) });
  const head = carveAvatarHead(profile), { normals, colors, indices } = head;
  // la MISMA cabeza que su NPC, que en el cuerpo va corrida hacia atrás sobre el cuello (`voxel.headBackCells`): el
  // bronce la asienta donde siempre, así que vuelve esas celdas adelante
  const back = headBackOf(profile) || 0;
  const positions = Float32Array.from(head.positions, (v, i) => (i % 3 === 0 ? v + back : v));
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const [i, value] of positions.entries()) {
    lo[i % 3] = Math.min(lo[i % 3], value);
    hi[i % 3] = Math.max(hi[i % 3], value);
  }
  // Conservar el contraste de ojos y brillos, llevando también boca y rubor al bronce.
  const triangleInks = [];
  const bronze = (r, g, b) => mixHex(paints.line, paints.shine, 0.2126 * r + 0.7152 * g + 0.0722 * b);
  const tints = recipes[id].frontTint || [];
  for (let j = 0; j < indices.length; j += 3) {
    const i = indices[j] * 3;
    const tint = tints.find(({ min, max }) => {
      for (let k = j; k < j + 3; k++) {
        const v = indices[k] * 3;
        const x = positions[v], y = positions[v + 1] - lo[1], z = positions[v + 2];
        if (x < min[0] || x > max[0] || y < min[1] || y > max[1] || z < min[2] || z > max[2]) return false;
      }
      return true;
    });
    triangleInks.push(tint ? bronze(...rgb(paints[tint.ink])) : bronze(colors[i], colors[i + 1], colors[i + 2]));
  }
  const result = { positions, normals, indices, triangleInks, paints, lo, hi, fit: recipes[id].fit };
  portraits.set(key, result);
  return result;
}
