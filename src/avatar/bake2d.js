// src/avatar/bake2d.js — LA PERSONA EN VÓXELES, VISTA DESDE ARRIBA EN ÁNGULO, PARA EL LIENZO 2D.
//
// El mundo 2D no tiene WebGL, y no tiene por qué tenerlo: cada persona se dibuja con el MISMO modelo tallado que
// la capa 3D (`voxel.js`), posado con el MISMO paso (`game/gait.js`), y rasterizado aquí en la CPU a un sprite
// chico. Una cámara ortográfica la mira desde arriba en ángulo (`avatars.json → sprite2d.elevDeg`): se le ve la
// coronilla y el cuerpo, con la luz de arriba que le da volumen, y un contorno de una celda como el pixel art de
// Tsuru. Es la misma persona en las dos capas por construcción.
//
// Se posa como three.js posa el `SkinnedMesh` de `three/avatars.js`: cada vértice va a UN hueso, cada hueso gira
// con su Euler XYZ y cuelga de su padre, y el punto en reposo `v` termina en `R_b·(v − J_b) + T_b`. Se rasteriza
// al doble y se reduce (los bordes de la cabeza redonda no salen a escalones), con un búfer de profundidad.
//
// Puro: sin DOM. Devuelve RGBA y quien llama lo pone en un lienzo (`render/c2d/avatar2d.js`).
import AVATARS from "../assets/avatars.json" with { type: "json" };
import { BONES, PARENT } from "./voxel.js";

const S2 = AVATARS.sprite2d;
const SS = 2; // sobremuestreo: se rasteriza al doble y se reduce

/** Euler XYZ → matriz 3×3 por filas, igual que three.js (`Matrix4.makeRotationFromEuler`, orden "XYZ"). */
function rotXYZ(x, y, z) {
  const a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z);
  const ae = a * e, af = a * f, be = b * e, bf = b * f;
  return [c * e, -c * f, d, af + be * d, ae - bf * d, -b * c, bf - ae * d, be + af * d, a * c];
}
const mul3 = (A, B) => [
  A[0] * B[0] + A[1] * B[3] + A[2] * B[6], A[0] * B[1] + A[1] * B[4] + A[2] * B[7], A[0] * B[2] + A[1] * B[5] + A[2] * B[8],
  A[3] * B[0] + A[4] * B[3] + A[5] * B[6], A[3] * B[1] + A[4] * B[4] + A[5] * B[7], A[3] * B[2] + A[4] * B[5] + A[5] * B[8],
  A[6] * B[0] + A[7] * B[3] + A[8] * B[6], A[6] * B[1] + A[7] * B[4] + A[8] * B[7], A[6] * B[2] + A[7] * B[5] + A[8] * B[8],
];
const apply3 = (M, x, y, z) => [M[0] * x + M[1] * y + M[2] * z, M[3] * x + M[4] * y + M[5] * z, M[6] * x + M[7] * y + M[8] * z];

/** Los huesos posados: `R[b]`, `T[b]` llevan un punto en reposo (celdas) a `R[b]·(v − J_b) + T[b]`. */
export function boneMatrices(joints, pose) {
  const R = new Array(BONES.length), T = new Array(BONES.length);
  for (let b = 0; b < BONES.length; b++) {
    const p = PARENT[b], Rl = rotXYZ(pose.rot[b * 3], pose.rot[b * 3 + 1], pose.rot[b * 3 + 2]), J = joints[b];
    if (p < 0) { R[b] = Rl; T[b] = [J[0] + pose.root[0], J[1] + pose.root[1], J[2] + pose.root[2]]; continue; }
    const o = apply3(R[p], J[0] - joints[p][0], J[1] - joints[p][1], J[2] - joints[p][2]);
    R[b] = mul3(R[p], Rl);
    T[b] = [T[p][0] + o[0], T[p][1] + o[1], T[p][2] + o[2]];
  }
  return { R, T };
}

/**
 * UN CASQUETE (media esfera hacia arriba) de radio `r` celdas, centrado `lift` celdas sobre la base de su hueso:
 * el casco del chofer, el mismo de `three/avatars.js → helmetOf` (`avatars.json → helmet3d`).
 */
export function helmetMesh(r, lift, rgb, seg = 12, rings = 5) {
  const pos = [], nor = [], col = [], idx = [];
  for (let j = 0; j <= rings; j++) {
    const th = (Math.PI / 2) * (j / rings), y = Math.cos(th), ring = Math.sin(th);
    for (let i = 0; i <= seg; i++) {
      const ph = (2 * Math.PI * i) / seg, x = ring * Math.cos(ph), z = ring * Math.sin(ph);
      pos.push(x * r, lift + y * r, z * r); nor.push(x, y, z); col.push(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
    const a = j * (seg + 1) + i, b = a + seg + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  return { positions: pos, normals: nor, colors: col, indices: idx };
}

/** El modelo con piezas colgadas de un hueso: sus puntos pasan al reposo de ese hueso (`+ J_b`). */
function withExtras(carved, extras) {
  const P = Array.from(carved.positions), N = Array.from(carved.normals), C = Array.from(carved.colors);
  const S = Array.from(carved.skin), I = Array.from(carved.indices);
  for (const e of extras) {
    const b = BONES.indexOf(e.bone), J = carved.joints[b], base = P.length / 3, m = e.mesh;
    for (let i = 0; i < m.positions.length; i += 3) P.push(m.positions[i] + J[0], m.positions[i + 1] + J[1], m.positions[i + 2] + J[2]);
    N.push(...m.normals); C.push(...m.colors);
    for (let i = 0; i < m.positions.length / 3; i++) S.push(b);
    for (const q of m.indices) I.push(base + q);
  }
  return { ...carved, positions: P, normals: N, colors: C, skin: S, indices: I };
}

export const hex = (s) => { const n = parseInt(s.slice(1, 7), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const INK = hex(S2.light.ink);

/**
 * El sprite de un modelo tallado posado (`pose` de `gaitPose`), visto desde el acimut `alpha` (radianes, en el
 * marco de la persona: 0 = de frente, π/2 = su lado derecho) y la elevación `elev`, a `scale` píxeles por celda.
 * Devuelve { width, height, data (RGBA), ax, ay }: (ax, ay) es dónde caen sus pies en el sprite.
 */
export function bakeSprite(carved, pose, alpha, elev, scale = S2.cellPx, extras = null) {
  const { R, T } = boneMatrices(carved.joints, pose);
  // LO QUE CUELGA DE UN HUESO (el casco del chofer): se suma a la malla antes de posarla, en el marco de su hueso
  if (extras?.length) carved = withExtras(carved, extras);
  const ca = Math.cos(alpha), sa = Math.sin(alpha), ce = Math.cos(elev), se = Math.sin(elev);
  const A = S2.light.ambient, D = S2.light.diffuse;
  // la cámara en el marco de la persona: su derecha, su arriba (inclinado) y hacia ella
  const rx = sa, rz = -ca, ux = -ca * se, uy = ce, uz = -sa * se, tx = ca * ce, ty = se, tz = sa * ce;
  // la luz en el mundo de la persona: `dir` = [a la derecha de quien mira, hacia arriba, hacia quien mira]
  const [lr, lu, lt] = S2.light.dir, ln = Math.hypot(lr, lu, lt) || 1;
  const Lx = (lr * rx + lt * ca) / ln, Ly = lu / ln, Lz = (lr * rz + lt * sa) / ln;
  const P = carved.positions, N = carved.normals, n = P.length / 3, J = carved.joints;
  const wx = new Float32Array(n), wy = new Float32Array(n), wz = new Float32Array(n), lit = new Float32Array(n);
  const sx = new Float32Array(n), sy = new Float32Array(n), dz = new Float32Array(n);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    const b = carved.skin[i], M = R[b], Tb = T[b], Jb = J[b];
    const vx = P[i * 3] - Jb[0], vy = P[i * 3 + 1] - Jb[1], vz = P[i * 3 + 2] - Jb[2];
    const x = M[0] * vx + M[1] * vy + M[2] * vz + Tb[0], y = M[3] * vx + M[4] * vy + M[5] * vz + Tb[1], z = M[6] * vx + M[7] * vy + M[8] * vz + Tb[2];
    wx[i] = x; wy[i] = y; wz[i] = z;
    // LA LUZ, con la normal del vértice girada con su hueso: la cabeza redonda trae normales suaves y así
    // se ve redonda, como en 3D; las caras planas de un vóxel, planas
    const qx = N[i * 3], qy = N[i * 3 + 1], qz = N[i * 3 + 2];
    const lx = M[0] * qx + M[1] * qy + M[2] * qz, ly = M[3] * qx + M[4] * qy + M[5] * qz, lz = M[6] * qx + M[7] * qy + M[8] * qz;
    lit[i] = A + D * Math.max(0, lx * Lx + ly * Ly + lz * Lz);
    sx[i] = x * rx + z * rz; sy[i] = -(x * ux + y * uy + z * uz); dz[i] = x * tx + y * ty + z * tz;
    if (sx[i] < minX) minX = sx[i]; if (sx[i] > maxX) maxX = sx[i];
    if (sy[i] < minY) minY = sy[i]; if (sy[i] > maxY) maxY = sy[i];
  }
  // el lienzo al doble, con una celda de margen para el contorno
  const k = scale * SS, m = SS * 2;
  const W = Math.ceil((maxX - minX) * k) + 2 * m, H = Math.ceil((maxY - minY) * k) + 2 * m;
  const zb = new Float32Array(W * H).fill(-Infinity), cb = new Uint8ClampedArray(W * H * 3), hit = new Uint8Array(W * H);
  const X = (i) => (sx[i] - minX) * k + m, Y = (i) => (sy[i] - minY) * k + m;
  const C = carved.colors, I = carved.indices;
  for (let t = 0; t < I.length; t += 3) {
    const i0 = I[t], i1 = I[t + 1], i2 = I[t + 2];
    // la normal de la cara ya posada; de espaldas a la cámara no se ve
    const ax = wx[i1] - wx[i0], ay = wy[i1] - wy[i0], az = wz[i1] - wz[i0];
    const bx = wx[i2] - wx[i0], by = wy[i2] - wy[i0], bz = wz[i2] - wz[i0];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    if (nx * tx + ny * ty + nz * tz <= 0) continue;
    const shade = (lit[i0] + lit[i1] + lit[i2]) / 3;
    const r = Math.min(255, C[i0 * 3] * 255 * shade), g = Math.min(255, C[i0 * 3 + 1] * 255 * shade), bl = Math.min(255, C[i0 * 3 + 2] * 255 * shade);
    const x0 = X(i0), y0 = Y(i0), x1 = X(i1), y1 = Y(i1), x2 = X(i2), y2 = Y(i2);
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (Math.abs(area) < 1e-9) continue;
    const xa = Math.max(0, Math.floor(Math.min(x0, x1, x2))), xb = Math.min(W - 1, Math.ceil(Math.max(x0, x1, x2)));
    const ya = Math.max(0, Math.floor(Math.min(y0, y1, y2))), yb = Math.min(H - 1, Math.ceil(Math.max(y0, y1, y2)));
    const d0 = dz[i0], d1 = dz[i1], d2 = dz[i2];
    for (let py = ya; py <= yb; py++) {
      const cy = py + 0.5;
      for (let px = xa; px <= xb; px++) {
        const cx = px + 0.5;
        const w0 = ((x1 - cx) * (y2 - cy) - (x2 - cx) * (y1 - cy)) / area;
        const w1 = ((x2 - cx) * (y0 - cy) - (x0 - cx) * (y2 - cy)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
        const depth = w0 * d0 + w1 * d1 + w2 * d2, q = py * W + px;
        if (depth <= zb[q]) continue;
        zb[q] = depth; hit[q] = 1;
        cb[q * 3] = r; cb[q * 3 + 1] = g; cb[q * 3 + 2] = bl;
      }
    }
  }
  // se reduce al tamaño pedido: el color promedio de lo cubierto, opaco si cubre la mitad
  const w = Math.ceil(W / SS), h = Math.ceil(H / SS), data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let cov = 0, r = 0, g = 0, b = 0;
    for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) {
      const X2 = x * SS + i, Y2 = y * SS + j;
      if (X2 >= W || Y2 >= H) continue;
      const q = Y2 * W + X2;
      if (!hit[q]) continue;
      cov++; r += cb[q * 3]; g += cb[q * 3 + 1]; b += cb[q * 3 + 2];
    }
    if (cov * 2 < SS * SS) continue;
    const o = (y * w + x) * 4;
    data[o] = r / cov; data[o + 1] = g / cov; data[o + 2] = b / cov; data[o + 3] = 255;
  }
  // EL CONTORNO de pixel art: una celda de tinta alrededor de la silueta
  const solid = new Uint8Array(w * h);
  for (let q = 0; q < w * h; q++) solid[q] = data[q * 4 + 3] > 0 ? 1 : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const q = y * w + x;
    if (solid[q]) continue;
    if ((x > 0 && solid[q - 1]) || (x < w - 1 && solid[q + 1]) || (y > 0 && solid[q - w]) || (y < h - 1 && solid[q + w])) {
      data[q * 4] = INK[0]; data[q * 4 + 1] = INK[1]; data[q * 4 + 2] = INK[2]; data[q * 4 + 3] = 255;
    }
  }
  return { width: w, height: h, data, ax: (-minX * k + m) / SS, ay: (-minY * k + m) / SS };
}
