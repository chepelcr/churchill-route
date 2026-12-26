// src/avatar/bake2d.js — LA PERSONA EN VÓXELES, VISTA DESDE ARRIBA EN ÁNGULO, PARA EL LIENZO 2D.
//
// El mundo 2D no tiene WebGL, y no tiene por qué tenerlo: cada persona se dibuja con el MISMO modelo tallado que
// la capa 3D (`voxel.js`), posado con el MISMO paso (`game/gait.js`), y rasterizado aquí en la CPU a un sprite
// chico. Una cámara ortográfica la mira desde arriba en ángulo (`avatars.json → sprite2d.elevDeg`): se le ve la
// coronilla y el cuerpo, con la luz de arriba que le da volumen, y un contorno de una celda como el pixel art de
// Tsuru. Es la misma persona en las dos capas por construcción.
//
// Se posa con las mismas cuentas que three.js usa para el `SkinnedMesh` de `three/avatars.js` (`skeleton.js`): cada
// vértice va a UN hueso, y el punto en reposo `v` termina en `M_b·(v − J_b) + T_b`. Se rasteriza al doble y se
// reduce (los bordes de la cabeza redonda no salen a escalones), con un búfer de profundidad.
//
// Puro: sin DOM. Devuelve RGBA y quien llama lo pone en un lienzo (`render/c2d/avatar2d.js`).
import AVATARS from "../assets/avatars.json" with { type: "json" };
import { BONES, apply3, boneMatrices } from "@chepelcr/tsuru-design-system/avatar3d";

const S2 = AVATARS.sprite2d;
const SS = 2; // sobremuestreo: se rasteriza al doble y se reduce

/**
 * UN CASQUETE (media esfera hacia arriba) de radio `r` celdas, centrado `lift` celdas sobre la base de su hueso:
 * el casco del chofer, el mismo de `three/avatars.js → helmetOf` (`TUNING.helmet3d` del paquete).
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
  const light = Array(S.length).fill(false);
  for (const e of extras) {
    const b = BONES.indexOf(e.bone), J = carved.joints[b], base = P.length / 3, m = e.mesh;
    for (let i = 0; i < m.positions.length; i += 3) P.push(m.positions[i] + J[0], m.positions[i + 1] + J[1], m.positions[i + 2] + J[2]);
    N.push(...m.normals); C.push(...m.colors);
    for (let i = 0; i < m.positions.length / 3; i++) {
      S.push(b);
      light.push(e.unlit);
    }
    for (const q of m.indices) I.push(base + q);
  }
  return { ...carved, positions: P, normals: N, colors: C, skin: S, indices: I, unlit: light };
}

export const hex = (s) => { const n = parseInt(s.slice(1, 7), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const INK = hex(S2.light.ink);

/**
 * El sprite de un modelo tallado posado (`pose` de `gaitPose`), visto desde el acimut `alpha` (radianes, en el
 * marco de la persona: 0 = de frente, π/2 = su lado derecho) y la elevación `elev`, a `scale` píxeles por celda.
 * `extras`: piezas colgadas de un hueso (el casco); `cutBelow`: la altura (celdas) bajo la cual no se dibuja.
 * Devuelve { width, height, data (RGBA), ax, ay }: (ax, ay) es dónde caen sus pies en el sprite.
 */
export function bakeSprite(carved, pose, alpha, elev, scale = S2.cellPx, extras = null, cutBelow = -Infinity) {
  const { M: R, T } = boneMatrices(carved.joints, pose); // giro y escala: el brazo estirado al manubrio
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
    let x = M[0] * vx + M[1] * vy + M[2] * vz + Tb[0], y = M[3] * vx + M[4] * vy + M[5] * vz + Tb[1], z = M[6] * vx + M[7] * vy + M[8] * vz + Tb[2];
    const w = (carved.blend?.[i] || 0) / 255;
    if (w) { // la piel que se dobla va entre dos huesos (`body.js` del paquete)
      const c = carved.skin2[i], q = apply3(R[c], P[i * 3] - J[c][0], P[i * 3 + 1] - J[c][1], P[i * 3 + 2] - J[c][2]);
      x += (q[0] + T[c][0] - x) * w; y += (q[1] + T[c][1] - y) * w; z += (q[2] + T[c][2] - z) * w;
    }
    wx[i] = x; wy[i] = y; wz[i] = z;
    // LA LUZ, con la normal del vértice girada con su hueso: la cabeza redonda trae normales suaves y así
    // se ve redonda, como en 3D; las caras planas de un vóxel, planas
    const qx = N[i * 3], qy = N[i * 3 + 1], qz = N[i * 3 + 2];
    const lx = M[0] * qx + M[1] * qy + M[2] * qz, ly = M[3] * qx + M[4] * qy + M[5] * qz, lz = M[6] * qx + M[7] * qy + M[8] * qz;
    const ll = Math.hypot(lx, ly, lz) || 1; // un hueso estirado no conserva el largo de la normal
    lit[i] = carved.unlit?.[i] ? 1 : A + D * Math.max(0, (lx * Lx + ly * Ly + lz * Lz) / ll);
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
    // lo que queda bajo el agua (quien nada): fuera, si los tres vértices están debajo del corte
    if (wy[i0] < cutBelow && wy[i1] < cutBelow && wy[i2] < cutBelow) continue;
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
