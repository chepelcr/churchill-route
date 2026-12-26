// LA PIEDRA DE LA COSTA en la escena — la escollera que el lienzo pinta (`c2d/punta.js`), con volumen: PARED entre el malecón y la
// zona verde, y TALUD desde el canto de la explanada del Faro hasta la arena o el agua, que la deja elevada con sus malecones. Una
// malla instanciada de piedras por trozo de suelo, sobre el terreno, que baja con ellas (`../coast.js → talus`). También los pilotes de los muelles.
import { Color, IcosahedronGeometry, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Euler, Vector3 } from "three";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { WORLD2D as W } from "../../world2d/index.js";
import { hash01 } from "../c2d/gfx.js";
import { edgeRails, riprapAt, riprapStones, stonePts, wallBlocks } from "../c2d/punta.js";
import { lowAt, openAt, talusFoot } from "../coast.js";
import { surfacePoint } from "./points.js";

const RR = MATERIALS.punta.riprap, PILE = MATERIALS.punta.pile, ppm = W.PX_PER_M;
const shapes = [];
function boulder(detail) {
  if (shapes[detail]) return shapes[detail];
  const g = new IcosahedronGeometry(1, detail), p = g.attributes.position, seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join(); let r = seen.get(k); if (r === undefined) seen.set(k, (r = 0.82 + hash01(seen.size * 7.7 + 1) * 0.3));
    p.setXYZ(i, p.getX(i) * r, p.getY(i) * r * 0.78, p.getZ(i) * r);
  }
  // normales suaves por vértice compartido: una piedra de mar es redonda
  const sum = new Map(), v = new Vector3(); g.computeVertexNormals(); const n = g.attributes.normal, key = (i) => [p.getX(i), p.getY(i), p.getZ(i)].map((q) => q.toFixed(3)).join();
  for (let i = 0; i < p.count; i++) { const k = key(i), s = sum.get(k) || new Vector3(); s.add(v.fromBufferAttribute(n, i)); sum.set(k, s); }
  for (let i = 0; i < p.count; i++) { v.copy(sum.get(key(i))).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return (shapes[detail] = g);
}
let stone = null;
const ink = new Color(), M4 = new Matrix4(), Q = new Quaternion(), E3 = new Euler(), P3 = new Vector3(), S3 = new Vector3();

/** Las piedras del rectángulo (px), en las mallas que devuelve, y en `faces` el muro, la baranda y los pilotes. */
export function coastRocks(x0, y0, x1, y1, faces, applyLamps) {
  const list = [], inside = (x, y) => x >= x0 && x < x1 && y >= y0 && y < y1;
  for (const line of W.PUNTA?.riprap || []) {
    const rocks = riprapStones(line), B = line._aabb, p = line.pts, n = p.length / 2; if (B.x1 < x0 || B.x0 > x1 || B.y1 < y0 || B.y0 > y1) continue;
    const edge = (k) => {
      const x = p[k * 2], y = p[k * 2 + 1], R = riprapAt(line, k), gz = W.groundZAt(x, y);
      // el pie: sobre la arena, o hundido en el mar donde no hay playa
      return { x, y, R, gz, low: talusFoot(gz, R.wide / ppm, lowAt(x - R.nx * R.wide, y - R.ny * R.wide)) };
    };
    for (let k = 0; k + 1 < n; k++) {
      if (!inside(p[k * 2], p[k * 2 + 1]) || line._segStart[k] === undefined) continue;
      const a = edge(k); if (a.R.mode === "wall") continue;
      for (let q = line._segStart[k]; q < line._segStart[k + 1]; q++) {
        const r = rocks[q], d = r[5], h = hash01(q * 3.17 + 5), z = a.gz - 0.1 + (a.low - a.gz) * d, rM = r[6];
        // ninguna asoma sobre el piso; las de la base van a medio enterrar y las sueltas encima
        list.push([...surfacePoint(r[0], r[1], Math.min(a.gz - 0.06 - rM * 0.7, z + rM * (r[7] ? -0.12 : 0.22))), rM, h, r[3], r[7]]);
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
  // EL MURITO DE PIEDRITAS, como la base del Faro: el cuerpo de mortero y, un pelo afuera, sus piedras. Del lado de la arena llega hasta el suelo
  const B = RR.wall, hwM = B.widthM / 2 * ppm, OUT = 0.025, ROW = 0.24;
  for (const line of W.PUNTA?.riprap || []) for (const q of wallBlocks(line)) {
    const { a, b } = q; if (!inside(a[0], a[1])) continue;
    const at = ([x, y, nx, ny], e, z) => surfacePoint(x + nx * hwM * e, y + ny * hwM * e, W.groundZAt(x, y) + z), Ha = a[5], Hb = b[5];
    const mix = (A, C, u) => A.map((v, i) => v + (C[i] - v) * u);
    const drop = (e) => { const x = a[0] + a[2] * e * (hwM + 1.5 * ppm), y = a[1] + a[3] * e * (hwM + 1.5 * ppm); return openAt(x, y) ? Math.max(0, W.groundZAt(a[0], a[1]) - lowAt(x, y)) : 0; };
    if (!q.kind) {
      for (const e of [-1, 1]) { const low = -drop(e) - 0.3; faces.quad(at(a, e, low), at(b, e, low), at(b, e, Hb), at(a, e, Ha), B.joint); }
      faces.quad(at(a, -1, Ha), at(b, -1, Hb), at(b, 1, Hb), at(a, 1, Ha), B.joint);
      for (const [c, H] of [[a, Ha], [b, Hb]]) faces.quad(at(c, -1, -0.3), at(c, 1, -0.3), at(c, 1, H), at(c, -1, H), B.joint);
      continue;
    }
    const lay = (place) => { const P = stonePts(q).map(place); for (let i = 1; i + 1 < P.length; i++) faces.triangle(P[0], P[i], P[i + 1], q.ink); };
    if (q.kind === "cap") { lay(([u, v]) => mix(at(a, v * 2 - 1, Ha + OUT), at(b, v * 2 - 1, Hb + OUT), u)); continue; }
    const e = q.kind === "side" ? 1 : -1, k = e * (1 + OUT * ppm / hwM), deep = drop(e);
    lay(([u, v]) => mix(at(a, k, v * Ha), at(b, k, v * Hb), u));
    if (deep > 0.1) for (let r = 1; (r * q.rows - q.row - 1) * ROW < deep; r++) lay(([u, v]) => mix(at(a, k, (v - r) * q.rows * ROW), at(b, k, (v - r) * q.rows * ROW), u));
  }
  // EL ESCALONCITO de la acera gris a la playa: el bordillo claro y su cara hacia la arena
  const CB = MATERIALS.malecon.curb;
  for (const { pts: p, w } of W.PUNTA?.curb || []) for (let i = 0; i + 3 < p.length; i += 2) {
    if (!inside(p[i], p[i + 1])) continue;
    const dir = (k) => { const A = Math.max(0, k - 2), C = Math.min(p.length - 2, k + 2), dx = p[C] - p[A], dy = p[C + 1] - p[A + 1], L = Math.hypot(dx, dy) || 1; return [-dy / L * w / 2, dx / L * w / 2]; };
    const n0 = dir(i), n1 = dir(i + 2), at = (k, n, e, z) => surfacePoint(p[k] + n[0] * e, p[k + 1] + n[1] * e, W.groundZAt(p[k], p[k + 1]) + z), H = CB.riseM;
    faces.quad(at(i, n0, -1, H), at(i + 2, n1, -1, H), at(i + 2, n1, 1, H), at(i, n0, 1, H), CB.ink);
    for (const [e, low, ink] of [[1, -CB.dropM - 0.25, CB.side], [-1, 0, CB.ink]]) faces.quad(at(i, n0, e, low), at(i + 2, n1, e, low), at(i + 2, n1, e, H), at(i, n0, e, H), ink);
  }
  const box = (x, y, w, z0, z1) => { const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a * w * ppm / 2, y + b * w * ppm / 2]); for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; faces.quad(surfacePoint(...a, z0), surfacePoint(...b, z0), surfacePoint(...b, z1), surfacePoint(...a, z1), PILE.ink); } };
  for (const pier of W.PIERS || []) {
    if (pier.surface !== "bridge") continue;
    const p = pier.pts, w = pier.w / 2 - PILE.widthM * ppm;
    for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dy = p[i + 3] - p[i + 1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
      for (let s = PILE.everyM * ppm / 2; s < L; s += PILE.everyM * ppm) for (const e of [-1, 0, 1]) { const x = p[i] + dx * s / L + nx * w * e, y = p[i + 1] + dy * s / L + ny * w * e; if (inside(x, y)) box(x, y, PILE.widthM, lowAt(x, y) - 0.4, W.groundZAt(x, y) - 0.1); } }
  }
  if (!list.length) return [];
  if (!stone) { stone = new MeshLambertMaterial(); applyLamps?.(stone); }
  return [true, false].map((base) => {
    const some = list.filter((q) => !!q[6] === base); if (!some.length) return null;
    const mesh = new InstancedMesh(boulder(base ? 0 : 1), stone, some.length);
    some.forEach(([x, y, z, r, h, c], i) => { M4.compose(P3.set(x, y, z), Q.setFromEuler(E3.set(h * 6.3, h * 41, h * 17)), S3.set(r * (0.95 + h * 0.3), r * 0.95, r * (1.15 - h * 0.25))); mesh.setMatrixAt(i, M4); mesh.setColorAt(i, ink.set(c).multiplyScalar((0.72 + h * 0.4) * (base ? RR.base.shadeK : 1))); });
    mesh.castShadow = !base; mesh.receiveShadow = true; mesh.computeBoundingSphere(); mesh.name = "escollera"; return mesh;
  }).filter(Boolean);
}
