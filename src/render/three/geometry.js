import {
  BufferGeometry, Color, Float32BufferAttribute, Mesh, ShapeUtils, Vector2,
} from "three";
import { PX_PER_M } from "../../domain/units.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };

const colors = new Map();
// una tinta del registro → un Color de three. `rgba(...)` pierde su alfa (three la ignora y avisa por cada una);
// una tinta que falta sale con la de lo que falta (`centro.missing`, chillona a propósito), no rompe la malla
function colorOf(ink) {
  let color = colors.get(ink);
  if (color) return color;
  let css = typeof ink === "string" && ink ? ink : MATERIALS.centro.missing;
  const m = /^rgba\(([^,]+),([^,]+),([^,]+),[^)]*\)$/.exec(css.replace(/\s+/g, ""));
  if (m) css = `rgb(${m[1]},${m[2]},${m[3]})`;
  try { color = new Color(css); } catch { color = new Color(MATERIALS.centro.missing); }
  colors.set(ink, color);
  return color;
}
// la FIRMA de lo armado: un hash barato de cada triángulo (al centímetro) y su tinta. Dos pasadas que arman
// lo mismo dan la misma firma, y entonces la malla de la pasada anterior se reusa sin subir nada a la GPU
const quant = (v) => Math.round(v * 100) | 0;
const inkIds = new Map();
const inkId = (ink) => { let id = inkIds.get(ink); if (id === undefined) { id = inkIds.size + 1; inkIds.set(ink, id); } return id; };

export function surfacePoint(x, y, height) {
  return [x / PX_PER_M, height, y / PX_PER_M];
}

export function polygonPoints(pts, height) {
  const points = [];
  for (let i = 0; i < pts.length; i += 2) points.push(surfacePoint(pts[i], pts[i + 1], height));
  return points;
}

export class Faces {
  positions = [];
  colors = [];
  normals = [];

  sig = 0;

  triangle(a, b, c, ink) {
    const color = colorOf(ink);
    this.sig = (Math.imul(this.sig, 31) + (quant(a[0]) * 73856093 ^ quant(a[1]) * 19349663 ^ quant(a[2]) * 83492791
      ^ quant(b[0]) * 2654435761 ^ quant(c[2]) * 40503 ^ inkId(ink))) | 0;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    if (length < 1e-8) return;
    this.positions.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) {
      this.colors.push(color.r, color.g, color.b);
      this.normals.push(nx / length, ny / length, nz / length);
    }
  }

  quad(a, b, c, d, ink) {
    this.triangle(a, b, c, ink);
    this.triangle(a, c, d, ink);
  }

  polygon(points, ink, upright = false) {
    if (points.length < 3) return;
    if (points.length === 3) {
      this.triangle(...points, ink);
      return;
    }
    const extent = points.reduce(([min, max], p) => [Math.min(min, p[0]), Math.max(max, p[0])], [Infinity, -Infinity]);
    const dropX = upright && extent[1] - extent[0] < Math.max(...points.map(p => p[2])) - Math.min(...points.map(p => p[2]));
    const contour = points.map(p => upright ? new Vector2(dropX ? p[2] : p[0], p[1]) : new Vector2(p[0], p[2]));
    for (const [a, b, c] of ShapeUtils.triangulateShape(contour, [])) this.triangle(points[a], points[b], points[c], ink);
  }

  mesh(material) {
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geo.setAttribute("normal", new Float32BufferAttribute(this.normals, 3));
    geo.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
    return new Mesh(geo, material);
  }
}
