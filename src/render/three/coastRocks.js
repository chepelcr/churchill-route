// LA PIEDRA DE LA COSTA en la escena — la escollera que el lienzo pinta (`c2d/punta.js`), con volumen: PARED entre el malecón y la
// zona verde, y TALUD desde el canto de la explanada del Faro hasta la arena o el agua, que la deja elevada con sus malecones. Una
// malla instanciada de piedras por trozo de suelo, sobre un lomo que las sostiene. También los pilotes de los muelles.
import { Color, IcosahedronGeometry, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Euler, Vector3 } from "three";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { WORLD2D as W } from "../../world2d/index.js";
import { hash01 } from "../c2d/gfx.js";
import { edgeRails, riprapAt, riprapStones, wallBlocks } from "../c2d/punta.js";
import { lowAt, openAt } from "../coast.js";
import { surfacePoint } from "./points.js";

const RR = MATERIALS.punta.riprap, PILE = MATERIALS.punta.pile, ppm = W.PX_PER_M;
let shapes = null;
function boulder() {
  if (shapes) return shapes;
  const g = new IcosahedronGeometry(1, 1), p = g.attributes.position, seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join(); let r = seen.get(k); if (r === undefined) seen.set(k, (r = 0.82 + hash01(seen.size * 7.7 + 1) * 0.3));
    p.setXYZ(i, p.getX(i) * r, p.getY(i) * r * 0.78, p.getZ(i) * r);
  }
  // normales suaves por vértice compartido: una piedra de mar es redonda
  const sum = new Map(), v = new Vector3(); g.computeVertexNormals(); const n = g.attributes.normal, key = (i) => [p.getX(i), p.getY(i), p.getZ(i)].map((q) => q.toFixed(3)).join();
  for (let i = 0; i < p.count; i++) { const k = key(i), s = sum.get(k) || new Vector3(); s.add(v.fromBufferAttribute(n, i)); sum.set(k, s); }
  for (let i = 0; i < p.count; i++) { v.copy(sum.get(key(i))).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return (shapes = g);
}
let stone = null;
const ink = new Color(), M4 = new Matrix4(), Q = new Quaternion(), E3 = new Euler(), P3 = new Vector3(), S3 = new Vector3();

/** Las piedras del rectángulo (px) y, en `faces`, el lomo que las sostiene y los pilotes. Devuelve la malla de piedras o null. */
export function coastRocks(x0, y0, x1, y1, faces, applyLamps) {
  const list = [], inside = (x, y) => x >= x0 && x < x1 && y >= y0 && y < y1;
  for (const line of W.PUNTA?.riprap || []) {
    const rocks = riprapStones(line), B = line._aabb, p = line.pts, n = p.length / 2; if (B.x1 < x0 || B.x0 > x1 || B.y1 < y0 || B.y0 > y1) continue;
    const wide = RR.slopeWM * ppm, edge = (k) => {
      const x = p[k * 2], y = p[k * 2 + 1], R = riprapAt(line, k), gz = W.groundZAt(x, y);
      // el pie: sobre la arena, o hundido en el mar donde no hay playa
      return { x, y, R, gz, low: Math.max(gz - RR.slopeWM * 0.75, Math.min(gz - 0.8, lowAt(x - R.nx * wide, y - R.ny * wide) - 0.15)) };
    };
    const at = (e, d, lift = 0) => surfacePoint(e.x - e.R.nx * d * wide, e.y - e.R.ny * d * wide, e.gz - 0.12 + (e.low - e.gz) * d + lift);
    for (let k = 0; k + 1 < n; k++) {
      if (!inside(p[k * 2], p[k * 2 + 1]) || line._segStart[k] === undefined) continue;
      const a = edge(k), b = edge(k + 1); if (a.R.mode === "wall") continue;
      for (let j = 0; j < 4; j++) faces.quad(at(a, j / 4), at(b, j / 4), at(b, (j + 1) / 4), at(a, (j + 1) / 4), j < 2 ? RR.bed : RR.bedSide);
      for (let q = line._segStart[k]; q < line._segStart[k + 1]; q++) {
        const r = rocks[q], d = r[5], h = hash01(q * 3.17 + 5), z = a.gz - 0.12 + (a.low - a.gz) * d;
        // la primera fila asoma apenas del canto; las demás, a medio enterrar una sobre otra
        list.push([...surfacePoint(r[0], r[1], z + r[6] * (0.3 * Math.min(1, d * 5) - 0.35)), r[6], h, r[3]]);
      }
    }
    // la baranda: parales y dos tubos
    const G = MATERIALS.punta.rail, bar = (a, b, w, ink) => { const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1, nx = -dz / L * w / 2, nz = dx / L * w / 2, c = (q, e, h) => [q[0] + nx * e, q[1] + h * w / 2, q[2] + nz * e]; for (const [[e, h], [f, g]] of [[[-1, -1], [-1, 1]], [[-1, 1], [1, 1]], [[1, 1], [1, -1]], [[1, -1], [-1, -1]]]) faces.quad(c(a, e, h), c(b, e, h), c(b, f, g), c(a, f, g), ink); };
    for (const run of edgeRails(line)) run.forEach(([x, y, bare], i) => {
      if (!inside(x, y)) return;
      const z = W.groundZAt(x, y), w = G.postM * ppm / 2, c = [[-w, -w], [w, -w], [w, w], [-w, w]];
      if (!bare) for (let e = 0; e < 4; e++) { const a = c[e], b = c[(e + 1) % 4]; faces.quad(surfacePoint(x + a[0], y + a[1], z), surfacePoint(x + b[0], y + b[1], z), surfacePoint(x + b[0], y + b[1], z + G.heightM), surfacePoint(x + a[0], y + a[1], z + G.heightM), G.post); }
      if (i + 1 < run.length) { const [X, Y] = run[i + 1], Z = W.groundZAt(X, Y); for (const h of [G.heightM, G.heightM * G.midK]) bar(surfacePoint(x, y, z + h), surfacePoint(X, Y, Z + h), G.tubeM, G.ink); }
    });
  }
  // EL MURO: bloques rectangulares en hiladas trabadas, con su remate; un pelo adentro, el mortero
  const B = RR.wall, hwM = B.widthM / 2 * ppm;
  for (const line of W.PUNTA?.riprap || []) for (const { row, a, b, ink } of wallBlocks(line)) {
    if (!inside(a[0], a[1])) continue;
    const at = ([x, y, nx, ny], e, z, w = hwM) => surfacePoint(x + nx * w * e, y + ny * w * e, W.groundZAt(x, y) + z);
    const slab = (za, zb, ya, yb, w, ink) => {
      for (const e of [-1, 1]) faces.quad(at(a, e, za, w), at(b, e, zb, w), at(b, e, yb, w), at(a, e, ya, w), ink);
      faces.quad(at(a, -1, ya, w), at(b, -1, yb, w), at(b, 1, yb, w), at(a, 1, ya, w), ink);
      for (const [q, z, y] of [[a, za, ya], [b, zb, yb]]) faces.quad(at(q, -1, z, w), at(q, 1, z, w), at(q, 1, y, w), at(q, -1, y, w), ink);
    };
    const top = row === B.courses - 1, z = (H, r) => r * (H - B.capM) / B.courses, Ha = a[5], Hb = b[5];
    slab(row ? z(Ha, row) + B.jointM : -0.02, row ? z(Hb, row) + B.jointM : -0.02, z(Ha, row + 1), z(Hb, row + 1), hwM, ink);
    if (top) slab(Ha - B.capM, Hb - B.capM, Ha, Hb, hwM + 0.06 * ppm, B.cap);
    // del lado de la arena el muro sigue hasta el suelo, con los mismos bloques trabados
    const deep = Math.max(...[-1, 1].map((e) => { const x = a[0] + a[2] * e * (hwM + 1.5 * ppm), y = a[1] + a[3] * e * (hwM + 1.5 * ppm); return openAt(x, y) ? W.groundZAt(a[0], a[1]) - lowAt(x, y) : 0; }));
    if (deep > 0.1) for (let r = -1 - ((row + 1) % B.courses), h = 0.36; r * h > -deep - h - 0.2; r -= B.courses) slab(r * h + B.jointM, r * h + B.jointM, (r + 1) * h, (r + 1) * h, hwM, ink);
    if (!row) for (const e of [-1, 1]) faces.quad(at(a, e, deep > 0.1 ? -deep - 0.3 : 0, hwM * 0.93), at(b, e, deep > 0.1 ? -deep - 0.3 : 0, hwM * 0.93), at(b, e, Hb - B.capM, hwM * 0.93), at(a, e, Ha - B.capM, hwM * 0.93), B.joint);
  }
  const box = (x, y, w, z0, z1) => { const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a * w * ppm / 2, y + b * w * ppm / 2]); for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; faces.quad(surfacePoint(...a, z0), surfacePoint(...b, z0), surfacePoint(...b, z1), surfacePoint(...a, z1), PILE.ink); } };
  for (const pier of W.PIERS || []) {
    if (pier.surface !== "bridge") continue;
    const p = pier.pts, w = pier.w / 2 - PILE.widthM * ppm;
    for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dy = p[i + 3] - p[i + 1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
      for (let s = PILE.everyM * ppm / 2; s < L; s += PILE.everyM * ppm) for (const e of [-1, 0, 1]) { const x = p[i] + dx * s / L + nx * w * e, y = p[i + 1] + dy * s / L + ny * w * e; if (inside(x, y)) box(x, y, PILE.widthM, lowAt(x, y) - 0.4, W.groundZAt(x, y) - 0.1); } }
  }
  if (!list.length) return null;
  if (!stone) { stone = new MeshLambertMaterial(); applyLamps?.(stone); }
  const mesh = new InstancedMesh(boulder(), stone, list.length);
  list.forEach(([x, y, z, r, h, c], i) => { M4.compose(P3.set(x, y, z), Q.setFromEuler(E3.set(h * 6.3, h * 41, h * 17)), S3.set(r * (0.95 + h * 0.3), r * 0.95, r * (1.15 - h * 0.25))); mesh.setMatrixAt(i, M4); mesh.setColorAt(i, ink.set(c).multiplyScalar(0.72 + h * 0.4)); });
  mesh.castShadow = mesh.receiveShadow = true; mesh.computeBoundingSphere(); mesh.name = "escollera";
  return mesh;
}
