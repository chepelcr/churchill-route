import MATERIALS from "../../assets/materials.json" with { type: "json" };
import {
  tunnelHalfWidth, tunnelLength, tunnelSection, tunnelSections, tunnelSpec,
  tunnelBounds, tunnelPortals, tunnelTerrainOpen,
} from "../../game/municipalTunnel.js";
import { WORLD2D as W } from "../../world2d/index.js";
import { ctx, mixColor } from "./gfx.js";

const PALETTE = MATERIALS.tunnel2d;

const px = W.PX_PER_M;
const half = tunnelHalfWidth;
const side = (p, distance) => [p.x + p.nx * distance, p.y + p.ny * distance];

function strip(a, b, left, right, color, leftB = left, rightB = right) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(...side(a, left));
  ctx.lineTo(...side(b, leftB));
  ctx.lineTo(...side(b, rightB));
  ctx.lineTo(...side(a, right));
  ctx.closePath();
  ctx.fill();
}

const portals = tunnelLength ? tunnelPortals.map(tunnelSection) : [];
const wallInset = (section) => 0.4 + section.grade * 0.64;

function drawRamp(a, b) {
  const insetA = wallInset(a), insetB = wallInset(b);
  const gradient = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  const depth = (p) => Math.min(1, p.grade / (0.88 * tunnelSpec.depthM));
  gradient.addColorStop(0, mixColor(PALETTE.openFloor, PALETTE.rampFloor, depth(a)));
  gradient.addColorStop(1, mixColor(PALETTE.openFloor, PALETTE.rampFloor, depth(b)));
  strip(a, b, -half, half, gradient);
  strip(a, b, -half, -half + insetA, PALETTE.wallLight, -half, -half + insetB);
  strip(a, b, half - insetA, half, PALETTE.wallShade, half - insetB, half);
  strip(a, b, -half - 0.85, -half, PALETTE.rampEdge);
  strip(a, b, half, half + 0.85, PALETTE.rampEdge);
  for (const sign of [-1, 1]) {
    const edgeA = sign * (half - insetA - 0.65), edgeB = sign * (half - insetB - 0.65);
    strip(a, b, edgeA - 0.21, edgeA + 0.21, PALETTE.paint, edgeB - 0.21, edgeB + 0.21);
  }
}

export function drawMunicipalTunnel(view, inside) {
  if (view.x0 > tunnelBounds.x1 || view.x1 < tunnelBounds.x0 || view.y0 > tunnelBounds.y1 || view.y1 < tunnelBounds.y0) return;
  for (let i = 1; i < tunnelSections.length; i++) {
    const a = tunnelSections[i - 1], b = tunnelSections[i];
    const open = tunnelTerrainOpen(a, b);
    if (inside === open) continue;
    if (open) drawRamp(a, b);
    else {
      strip(a, b, -half - 1.15, half + 1.15, PALETTE.roofEdge);
      strip(a, b, -half + 0.35, half - 0.35, PALETTE.insideFloor);
      strip(a, b, -half + 1.3, -half + 1.9, PALETTE.paint);
      strip(a, b, half - 1.9, half - 1.3, PALETTE.paint);
    }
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
  for (let s = 2.2 * px; s < tunnelLength; s += 2.8 * px) {
    if (s >= tunnelPortals[0] && s <= tunnelPortals[1]) continue;
    const a = tunnelSection(s), b = tunnelSection(s + 0.1 * px);
    const edge = half - Math.max(wallInset(a), wallInset(b));
    strip(a, b, -edge, edge, PALETTE.joint);
  }
  for (const p of portals) {
    const a = tunnelSection(p.s - 0.6 * px), b = tunnelSection(p.s + 0.6 * px);
    strip(a, b, -half - 2, half + 2, PALETTE.portal);
    strip(a, b, -half - 2, -half + 0.3, PALETTE.portalStripe);
    strip(a, b, half - 0.3, half + 2, PALETTE.portalStripe);
  }
}
