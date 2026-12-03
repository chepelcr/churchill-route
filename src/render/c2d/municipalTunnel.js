import MATERIALS from "../../assets/materials.json" with { type: "json" };
import {
  tunnelHalfWidth, tunnelLength, tunnelSection, tunnelSections, tunnelSpec,
  tunnelBounds, tunnelTerrainOpen,
} from "../../game/municipalTunnel.js";
import { WORLD2D as W } from "../../world2d/index.js";
import { ctx } from "./gfx.js";

const PALETTE = MATERIALS.tunnel2d;

const px = W.PX_PER_M;
const half = tunnelHalfWidth;
const side = (p, distance) => [p.x + p.nx * distance, p.y + p.ny * distance];

function strip(a, b, left, right, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(...side(a, left));
  ctx.lineTo(...side(b, left));
  ctx.lineTo(...side(b, right));
  ctx.lineTo(...side(a, right));
  ctx.closePath();
  ctx.fill();
}

const portals = tunnelLength ? [
  tunnelSection(tunnelSpec.rampM[0] * 0.88 * px),
  tunnelSection(tunnelLength - tunnelSpec.rampM[1] * 0.88 * px),
] : [];

export function drawMunicipalTunnel(view, inside) {
  if (view.x0 > tunnelBounds.x1 || view.x1 < tunnelBounds.x0 || view.y0 > tunnelBounds.y1 || view.y1 < tunnelBounds.y0) return;
  for (let i = 1; i < tunnelSections.length; i++) {
    const a = tunnelSections[i - 1], b = tunnelSections[i];
    const open = tunnelTerrainOpen(a, b);
    if (inside === open) continue;
    strip(a, b, -half - 1.15, half + 1.15, open ? PALETTE.rampEdge : PALETTE.roofEdge);
    strip(a, b, -half + 0.35, half - 0.35, open ? PALETTE.rampFloor : PALETTE.insideFloor);
    strip(a, b, -half + 1.3, -half + 1.9, PALETTE.paint);
    strip(a, b, half - 1.9, half - 1.3, PALETTE.paint);
  }
  if (inside) {
    for (const meters of tunnelSpec.cellsM) {
      const a = tunnelSection(meters * px), b = tunnelSection((meters + tunnelSpec.cellWidthM) * px);
      strip(a, b, half - 1.2, half - 0.2, PALETTE.cell);
      for (let i = 0; i < 7; i++) {
        const start = (meters + 0.37 * i) * px;
        strip(tunnelSection(start), tunnelSection(start + 0.06 * px), half - 1.1, half - 0.18, PALETTE.bar);
      }
    }
    return;
  }
  for (const p of portals) {
    const a = tunnelSection(p.s - 0.6 * px), b = tunnelSection(p.s + 0.6 * px);
    strip(a, b, -half - 2, half + 2, PALETTE.portal);
    strip(a, b, -half - 2, -half + 0.3, PALETTE.portalStripe);
    strip(a, b, half - 0.3, half + 2, PALETTE.portalStripe);
  }
}
