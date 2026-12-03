import SPEC from "../assets/municipal-tunnel.json" with { type: "json" };
import { WORLD2D as W } from "../world2d/index.js";
import { PX_PER_M } from "../domain/units.js";

export const tunnelSpec = SPEC;
export const tunnelHalfWidth = SPEC.insideWidthM * PX_PER_M / 2;
const lot = W.PARCELS.find(({ id }) => id === SPEC.parcel);
const c = Math.cos(lot?.ang || 0), sn = Math.sin(lot?.ang || 0);
export const tunnelPoints = lot ? SPEC.pointsM.map(([u, v]) => [
  lot.cx + (u * c - v * sn) * PX_PER_M,
  lot.cy + (u * sn + v * c) * PX_PER_M,
]) : [];
const points = tunnelPoints;
const pad = tunnelHalfWidth + 3 * W.CELL;
const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
export const tunnelBounds = { x0: Math.min(...xs) - pad, x1: Math.max(...xs) + pad,
  y0: Math.min(...ys) - pad, y1: Math.max(...ys) + pad };
let run = 0;
export const tunnelSegments = points.slice(1).map(([x1, y1], i) => {
  const [x, y] = points[i];
  const length = Math.hypot(x1 - x, y1 - y);
  const segment = { x, y, dx: (x1 - x) / length, dy: (y1 - y) / length, length, run };
  run += length;
  return segment;
});
export const tunnelLength = run;
export const tunnelPortals = [
  W.PX_PER_M * SPEC.rampM[0] * 0.88,
  tunnelLength - W.PX_PER_M * SPEC.rampM[1] * 0.88,
];

export function nearOpenRamp(x, y, paddingM = 0) {
  const sample = tunnelAt(x, y);
  return !!sample && (sample.s <= tunnelPortals[0] || sample.s >= tunnelPortals[1])
    && sample.distance <= tunnelHalfWidth + paddingM * PX_PER_M;
}

export function tunnelAt(x, y) {
  const { x0, y0, x1, y1 } = tunnelBounds;
  if (x < x0 || x > x1 || y < y0 || y > y1) return null;
  let best;
  for (const seg of tunnelSegments) {
    const projection = (x - seg.x) * seg.dx + (y - seg.y) * seg.dy;
    const offset = Math.max(0, Math.min(seg.length, projection));
    const rx = x - seg.x - offset * seg.dx;
    const ry = y - seg.y - offset * seg.dy;
    const distance = Math.hypot(rx, ry);
    if (!best || distance < best.distance) {
      const s = seg.run + offset;
      best = { s, distance, grade: tunnelDepth(s), projection, seg };
    }
  }
  return best;
}

export function tunnelDepth(s) {
  const inM = s / PX_PER_M, outM = (tunnelLength - s) / PX_PER_M;
  return SPEC.depthM * Math.max(0, Math.min(1, inM / SPEC.rampM[0], outM / SPEC.rampM[1]));
}

export function tunnelFloor(W, sample) {
  const [x0, y0] = points[0], [x1, y1] = points.at(-1);
  const mix = sample.s / tunnelLength;
  return W.groundZAt(x0, y0) * (1 - mix) + W.groundZAt(x1, y1) * mix - sample.grade;
}

export function tunnelGradeAlong(sample, angle) {
  const before = tunnelDepth(Math.max(0, sample.s - PX_PER_M));
  const after = tunnelDepth(Math.min(tunnelLength, sample.s + PX_PER_M));
  const heading = sample.seg.dx * Math.cos(angle) + sample.seg.dy * Math.sin(angle);
  return (before - after) / 2 * heading;
}

// Match the join of the walls, floor and mouth silhouettes in both views.
export function tunnelSection(s) {
  const seg = tunnelSegments.find((part) => s <= part.run + part.length) || tunnelSegments.at(-1);
  const index = tunnelSegments.indexOf(seg);
  const next = tunnelSegments[index + 1] || seg;
  const previous = tunnelSegments[index - 1] || seg;
  const offset = Math.max(0, Math.min(seg.length, s - seg.run));
  const adjacent = offset < 0.00001 ? previous : offset > seg.length - 0.00001 ? next : seg;
  const dx = seg.dx + adjacent.dx, dy = seg.dy + adjacent.dy;
  const length = Math.hypot(dx, dy);
  return { s, grade: tunnelDepth(s), x: seg.x + seg.dx * offset, y: seg.y + seg.dy * offset, nx: -dy / length, ny: dx / length };
}

export const tunnelSections = tunnelPoints.length ? [...new Set([
  0, tunnelLength,
  ...tunnelSegments.map((seg) => seg.run),
  ...SPEC.cellsM.flatMap(s => [s * PX_PER_M, (s + SPEC.cellWidthM) * PX_PER_M]),
  ...SPEC.rampM.flatMap((meters, i) => [0.88, 1].map((ratio) =>
    i ? tunnelLength - meters * ratio * PX_PER_M : meters * ratio * PX_PER_M)),
])].sort((a, b) => a - b).map(tunnelSection) : [];

export function tunnelTerrainOpen(a, b) {
  return Math.min(a.grade, b.grade) < SPEC.depthM * 0.88 - 0.0001;
}

export function tunnelDriveAt(x, y) {
  const sample = tunnelAt(x, y);
  if (!sample || sample.distance > tunnelHalfWidth) return null;
  if ((sample.s === 0 && sample.projection < 0)
    || (sample.s === tunnelLength && sample.projection > sample.seg.length)) return null;
  return sample;
}

export function tunnelMouthAt(x, y) {
  const sample = tunnelAt(x, y);
  if (!sample || (sample.s > 4 * PX_PER_M && tunnelLength - sample.s > 4 * PX_PER_M)) return false;
  const { seg, projection } = sample;
  const lateral = Math.abs((x - seg.x) * seg.dy - (y - seg.y) * seg.dx);
  const outside = Math.max(0, -projection, projection - seg.length);
  // Autoriza el paso antes de que la trompa del vehículo toque el cordón.
  return lateral <= tunnelHalfWidth && outside <= 6 * PX_PER_M;
}
