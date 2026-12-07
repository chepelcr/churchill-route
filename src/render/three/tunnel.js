import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { tunnelFloor, tunnelHalfWidth, tunnelPortals, tunnelSection, tunnelSections, tunnelSpec, tunnelTerrainOpen } from "../../game/municipalTunnel.js";
import { WORLD2D as W } from "../../world2d/index.js";
import { surfacePoint } from "./geometry.js";

const PALETTE = MATERIALS.tunnel3d;

const px = W.PX_PER_M;
const concrete = PALETTE.walls;
const trim = PALETTE.ceiling;

// el túnel es calzada: arranca donde la calle, un cordón por debajo de la acera (`ground.js`, `street.depth.kerbM`)
const KERB_M = MATERIALS.street.depth?.kerbM || 0;

function offset(p, u, elevation) {
  return surfacePoint(p.x + p.nx * u * px, p.y + p.ny * u * px, tunnelFloor(W, p) - KERB_M + elevation);
}

export function addTunnel(faces) {
  const w = tunnelHalfWidth / px, h = tunnelSpec.insideHeightM;
  for (let i = 1; i < tunnelSections.length; i++) {
    const a = tunnelSections[i - 1], b = tunnelSections[i];
    const onRoof = !tunnelTerrainOpen(a, b);
    const capA = onRoof ? h : Math.min(h, a.grade + 0.3);
    const capB = onRoof ? h : Math.min(h, b.grade + 0.3);
    faces.quad(offset(a, -w, 0), offset(b, -w, 0), offset(b, w, 0), offset(a, w, 0), PALETTE.floor);
    for (const sign of [-1, 1]) {
      const mid = (a.s + b.s) / (2 * px);
      const cell = sign === 1 && tunnelSpec.cellsM.some(m => m < mid && mid < m + tunnelSpec.cellWidthM);
      const bottom = cell ? 2.72 : 0;
      faces.quad(offset(a, sign * w, bottom), offset(a, sign * w, capA),
        offset(b, sign * w, capB), offset(b, sign * w, bottom), concrete);
      if (!onRoof) {
        faces.quad(offset(a, sign * w, capA), offset(a, sign * (w + 0.23), capA),
          offset(b, sign * (w + 0.23), capB), offset(b, sign * w, capB), PALETTE.ledge);
      }
      if (!cell && capA > 0.6 && capB > 0.6) {
        faces.quad(offset(a, sign * (w - 0.018), 0.04), offset(a, sign * (w - 0.018), 0.32),
          offset(b, sign * (w - 0.018), 0.32), offset(b, sign * (w - 0.018), 0.04), trim);
      }
      faces.quad(offset(a, sign * 3.9, 0.014), offset(b, sign * 3.9, 0.014),
        offset(b, sign * 3.99, 0.014), offset(a, sign * 3.99, 0.014), PALETTE.paint);
    }
    if (onRoof) faces.quad(offset(a, -w, h), offset(a, w, h), offset(b, w, h), offset(b, -w, h), trim);
  }
  for (const s of tunnelPortals) {
    const rim = tunnelSection(s);
    faces.quad(offset(rim, -w - 0.23, h), offset(rim, w + 0.23, h),
      offset(rim, w + 0.23, h + 0.42), offset(rim, -w - 0.23, h + 0.42), PALETTE.ledge);
  }
  for (let s = px * 2.1; s < tunnelSections.at(-1).s - px; s += px * 2.6) {
    if (s > tunnelPortals[0] && s < tunnelPortals[1]) continue;
    const a = tunnelSection(s), b = tunnelSection(s + 0.09 * px);
    faces.quad(offset(a, -w, 0.015), offset(a, w, 0.015), offset(b, w, 0.015), offset(b, -w, 0.015), PALETTE.runoff);
  }
  // Nichos al costado del paso. El relieve de las rejas queda fuera del gálibo.
  for (const distance of tunnelSpec.cellsM) {
    const a = tunnelSection(distance * px), b = tunnelSection((distance + tunnelSpec.cellWidthM) * px);
    const depth = w + 1.65, top = 2.72;
    faces.quad(offset(a, depth, 0.02), offset(a, depth, top),
      offset(b, depth, top), offset(b, depth, 0.02), PALETTE.cell);
    for (const q of [a, b]) faces.quad(offset(q, w, 0.02), offset(q, w, top),
      offset(q, depth, top), offset(q, depth, 0.02), PALETTE.barRail);
    for (const z of [0.02, top]) faces.quad(offset(a, w, z), offset(a, depth, z),
      offset(b, depth, z), offset(b, w, z), trim);
    for (let i = 0; i < 8; i++) {
      const f = tunnelSection((distance + i * 0.37) * px);
      const g = tunnelSection((distance + i * 0.37 + 0.055) * px);
      faces.quad(offset(f, w - 0.08, 0.05), offset(f, w - 0.08, 2.65),
        offset(g, w - 0.08, 2.65), offset(g, w - 0.08, 0.05), PALETTE.bars);
    }
    faces.quad(offset(a, w - 0.10, 1.3), offset(a, w - 0.10, 1.38),
      offset(b, w - 0.10, 1.38), offset(b, w - 0.10, 1.3), PALETTE.barRail);
  }
  for (let distance = 8; distance < 75; distance += 3.3) {
    const a = tunnelSection(distance * px), b = tunnelSection((distance + 1.35) * px);
    faces.quad(offset(a, -0.055, 0.017), offset(a, 0.055, 0.017),
      offset(b, 0.055, 0.017), offset(b, -0.055, 0.017), PALETTE.paint);
  }
  for (let distance = 24; distance <= 49; distance += 4.6) {
    const a = tunnelSection(distance * px), b = tunnelSection((distance + 0.4) * px);
    faces.quad(offset(a, -w, h - 0.09), offset(a, w, h - 0.09),
      offset(b, w, h - 0.09), offset(b, -w, h - 0.09), PALETTE.barRail);
    faces.quad(offset(a, -1.65, h - 0.105), offset(b, -1.65, h - 0.105),
      offset(b, 1.65, h - 0.105), offset(a, 1.65, h - 0.105), PALETTE.light);
  }
}
