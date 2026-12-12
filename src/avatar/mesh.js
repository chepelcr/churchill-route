// Operaciones de malla comunes al cuerpo y las cabezas, sin DOM ni Three.
/** "#rrggbb" → [r, g, b] en 0..1 (con caché: son pocas tintas). */
const RGB = new Map();
export function rgb(hex) {
  let c = RGB.get(hex);
  if (!c) {
    const n = parseInt(hex.slice(1), 16);
    c = [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
    RGB.set(hex, c);
  }
  return c;
}

/**
 * MALLADO VORAZ: por cada una de las seis direcciones, cada rebanada junta en un rectángulo las caras
 * vecinas del mismo hueso y el mismo color. Una cara existe donde la celda de al lado no es del MISMO hueso
 * (entre huesos distintos sí, porque al animarse se separan). `toFrame` lleva un punto de la rejilla (x, y,
 * fila) al marco del avatar, y la vuelta de cada cara se decide ahí, con su normal: CCW vista desde afuera.
 */
export function greedy(owner, bone, W, H, at, faceColor, toFrame, withGroups = false) {
  // `W` es el ancho de una rejilla cúbica en planta (W × W × H) o las tres medidas [ancho, fondo, alto]
  const dims = Array.isArray(W) ? W : [W, W, H];
  const P = [], Nn = [], C = [], S = [], I = [], Gv = [];
  // `view` dice de qué vista sale el color: 0/1 lados, 2 frente, 3 espalda, 4 tapa, 5 abajo
  const DIRS = [
    { axis: 0, sign: -1, view: 0 }, { axis: 0, sign: 1, view: 1 },
    { axis: 1, sign: 1, view: 2 }, { axis: 1, sign: -1, view: 3 },
    { axis: 2, sign: -1, view: 4 }, { axis: 2, sign: 1, view: 5 },
  ];
  const get = (x, y, r) => (x < 0 || y < 0 || r < 0 || x >= dims[0] || y >= dims[1] || r >= dims[2] ? -1 : bone[at(x, y, r)]);
  const colorKey = new Map();
  for (const D of DIRS) {
    const a = D.axis, u = (a + 1) % 3, v = (a + 2) % 3;
    const du = dims[u], dv = dims[v];
    const mask = new Int32Array(du * dv);
    const keys = [];
    // la normal de la cara en el marco del avatar (X adelante, Y arriba, Z derecha)
    const gridN = [0, 0, 0]; gridN[a] = D.sign;
    const N3 = [gridN[1], -gridN[2], -gridN[0]];
    const q = [0, 0, 0], n = [0, 0, 0];
    for (let s = 0; s < dims[a]; s++) {
      mask.fill(-1);
      keys.length = 0;
      colorKey.clear();
      for (let j = 0; j < dv; j++) for (let i = 0; i < du; i++) {
        q[a] = s; q[u] = i; q[v] = j;
        const b = get(q[0], q[1], q[2]);
        if (b < 0) continue;
        n[0] = q[0]; n[1] = q[1]; n[2] = q[2]; n[a] += D.sign;
        if (get(n[0], n[1], n[2]) === b) continue;
        const gi = owner[at(q[0], q[1], q[2])];
        const col = faceColor(gi, q[0], q[1], q[2], D.view);
        const k = withGroups ? `${b}|${gi}|${col[0]}|${col[1]}|${col[2]}` : `${b}|${col[0]}|${col[1]}|${col[2]}`;
        let id = colorKey.get(k);
        if (id === undefined) { id = keys.push({ b, col, g: gi }) - 1; colorKey.set(k, id); }
        mask[j * du + i] = id;
      }
      const plane = D.sign > 0 ? s + 1 : s;
      for (let j = 0; j < dv; j++) for (let i = 0; i < du;) {
        const id = mask[j * du + i];
        if (id < 0) { i++; continue; }
        let w = 1;
        while (i + w < du && mask[j * du + i + w] === id) w++;
        let h = 1;
        grow: while (j + h < dv) {
          for (let k = 0; k < w; k++) if (mask[(j + h) * du + i + k] !== id) break grow;
          h++;
        }
        for (let y = 0; y < h; y++) for (let k = 0; k < w; k++) mask[(j + y) * du + i + k] = -1;
        const corner = (ii, jj) => { const p = [0, 0, 0]; p[a] = plane; p[u] = ii; p[v] = jj; return toFrame(p[0], p[1], p[2]); };
        const c = [corner(i, j), corner(i + w, j), corner(i + w, j + h), corner(i, j + h)];
        // CCW vista desde afuera: si el producto vectorial no apunta como la normal, se invierte la vuelta
        const e1 = [c[1][0] - c[0][0], c[1][1] - c[0][1], c[1][2] - c[0][2]];
        const e2 = [c[2][0] - c[0][0], c[2][1] - c[0][1], c[2][2] - c[0][2]];
        const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const ok = cr[0] * N3[0] + cr[1] * N3[1] + cr[2] * N3[2] > 0;
        const base = P.length / 3;
        for (const p of c) P.push(p[0], p[1], p[2]);
        for (let k = 0; k < 4; k++) {
          Nn.push(N3[0], N3[1], N3[2]); C.push(keys[id].col[0], keys[id].col[1], keys[id].col[2]); S.push(keys[id].b);
          if (withGroups) Gv.push(keys[id].g);
        }
        if (ok) I.push(base, base + 1, base + 2, base, base + 2, base + 3);
        else I.push(base, base + 2, base + 1, base, base + 3, base + 2);
        i += w;
      }
    }
  }
  return {
    positions: new Float32Array(P), normals: new Float32Array(Nn), colors: new Float32Array(C),
    skin: new Uint8Array(S), indices: new Uint32Array(I), groups: withGroups ? Gv : undefined,
  };
}
