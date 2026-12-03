import {
  BufferGeometry, Color, Float32BufferAttribute, Mesh, ShapeUtils, Vector2,
} from "three";
import { PX_PER_M } from "../../domain/units.js";

const colors = new Map();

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

  triangle(a, b, c, ink) {
    let color = colors.get(ink);
    if (!color) {
      color = new Color(ink);
      colors.set(ink, color);
    }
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
