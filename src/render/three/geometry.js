import {
  BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Float32BufferAttribute, Group, InterleavedBuffer, InterleavedBufferAttribute, Mesh, ShapeUtils, Vector2,
} from "three";
import MATERIALS from "../../assets/materials.json" with { type: "json" };

const colors = new Map();
// una tinta del registro → un Color de three. `rgba(...)` pierde su alfa (three la ignora y avisa por cada una);
// una tinta que falta sale con la de lo que falta (`centro.missing`, chillona a propósito), no rompe la malla
export function colorOf(ink) {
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
export const inkId = (ink) => { let id = inkIds.get(ink); if (id === undefined) { id = inkIds.size + 1; inkIds.set(ink, id); } return id; };

// LAS CARAS VIVEN EN MEMORIA TIPADA QUE SE REUSA. Eran arreglos de JS que crecían con `push(...a, ...b, ...c)` por
// triángulo y se tiraban en cada pasada: con el búfer dinámico (la gente, el tráfico, el jugador) eso era basura
// nueva cada cuadro y el recolector de basura cortaba el paso del caminante. Ahora cada `Faces` guarda tres
// `Float32Array` que crecen al doble cuando hace falta, `reset()` las vacía sin soltarlas, y `positions`,
// `normals` y `colors` son VISTAS (`subarray`) de lo usado: quien preguntaba `positions.length` sigue igual.
const START_FLOATS = 9 * 64;
function grown(arr, need) {
  let size = arr.length || START_FLOATS;
  while (size < need) size *= 2;
  const next = new Float32Array(size);
  next.set(arr.subarray(0, Math.min(arr.length, need)));
  return next;
}

export class Faces {
  _p = new Float32Array(0);
  _c = new Float32Array(0);
  _n = new Float32Array(0);
  n = 0;            // floats usados en cada arreglo (9 por triángulo)
  sig = 0;

  get positions() { return this._p.subarray(0, this.n); }
  get colors() { return this._c.subarray(0, this.n); }
  get normals() { return this._n.subarray(0, this.n); }

  /** Vacía sin soltar la memoria. */
  reset() { this.n = 0; this.sig = 0; return this; }

  _room(more) {
    const need = this.n + more;
    if (need <= this._p.length) return;
    this._p = grown(this._p, need); this._c = grown(this._c, need); this._n = grown(this._n, need);
  }

  /** Suma las caras de `f` al final (el búfer dinámico arma lo de toda la pasada así). */
  append(f) {
    if (!f.n) return;
    this._room(f.n);
    this._p.set(f._p.subarray(0, f.n), this.n);
    this._c.set(f._c.subarray(0, f.n), this.n);
    this._n.set(f._n.subarray(0, f.n), this.n);
    this.n += f.n;
  }

  /** Lo agregado desde `n`, para sumarlo a otras (`append`). */
  from(n) { return { n: this.n - n, _p: this._p.subarray(n), _c: this._c.subarray(n), _n: this._n.subarray(n) }; }

  /** Suma { positions, normals, colors }. */
  put({ positions, normals, colors }) { this.append({ n: positions.length, _p: positions, _n: normals, _c: colors }); }

  triangle(a, b, c, ink, normals = null) {
    // `ink` puede traer una tinta por punta
    const many = Array.isArray(ink), color = colorOf(many ? ink[0] : ink);
    this.sig = (Math.imul(this.sig, 31) + (quant(a[0]) * 73856093 ^ quant(a[1]) * 19349663 ^ quant(a[2]) * 83492791
      ^ quant(b[0]) * 2654435761 ^ quant(c[2]) * 40503 ^ (many ? inkId(ink[0]) * 31 + inkId(ink[1]) * 7 + inkId(ink[2]) : inkId(ink)))) | 0;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const length = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (length < 1e-8) return;
    this._room(9);
    const P = this._p, C = this._c, N = this._n, o = this.n;
    P[o] = a[0]; P[o + 1] = a[1]; P[o + 2] = a[2];
    P[o + 3] = b[0]; P[o + 4] = b[1]; P[o + 5] = b[2];
    P[o + 6] = c[0]; P[o + 7] = c[1]; P[o + 8] = c[2];
    const lx = nx / length, ly = ny / length, lz = nz / length;
    for (let k = o; k < o + 9; k += 3) {
      const q = many && k > o ? colorOf(ink[(k - o) / 3]) : color;
      C[k] = q.r; C[k + 1] = q.g; C[k + 2] = q.b;
      const n = normals?.[(k - o) / 3];
      N[k] = n ? n[0] : lx; N[k + 1] = n ? n[1] : ly; N[k + 2] = n ? n[2] : lz;
    }
    this.n = o + 9;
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

  /** Los triángulos repartidos en trozos `{ positions, normals, colors }`, cada uno con su propia memoria. */
  chunks() { return chunksOf(this); }

  /** Lo mismo que `mesh`, en trozos si es grande: cada trozo sólo se dibuja si la cámara (o la luz que tira la sombra) lo alcanza. */
  mesh3d(material) {
    if (this.n / 9 <= CHUNK_TRIS * 1.5) return this.mesh(material);
    const root = new Group();
    for (const c of this.chunks()) root.add(chunkMesh(c, material));
    return root;
  }
}
/** Un trozo del hilo aparte viene APRETADO (`packed`): la normal en bytes y el color en 16 bits, un tercio menos que copiar a la tarjeta. */
export const packed = ({ positions, normals, colors }) => {
  const n = positions.length / 3, N = new Int8Array(n * 4), C = new Uint16Array(n * 4);
  for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) { N[v * 4 + k] = Math.round(normals[v * 3 + k] * 127); C[v * 4 + k] = Math.round(Math.min(1, Math.max(0, colors[v * 3 + k])) * 65535); }
  return { positions, normals: N, colors: C };
};
export function chunkMesh(c, material) {
  const geo = new BufferGeometry(), tight = c.colors instanceof Uint16Array, put = (a) => (tight ? new InterleavedBufferAttribute(new InterleavedBuffer(a, 4), 3, 0, true) : new BufferAttribute(a, 3));
  geo.setAttribute("position", new BufferAttribute(c.positions, 3)); geo.setAttribute("normal", put(c.normals)); geo.setAttribute("color", put(c.colors));
  const mesh = new Mesh(geo, material); mesh.matrixAutoUpdate = false; return mesh;
}

// LO GRANDE VA EN TROZOS. La isla era una malla de medio millón de triángulos: con una esquina en pantalla se dibujaba
// entera, y otra vez para cada mapa de sombras. Se parte por la media de su lado más largo hasta que cada trozo sea chico;
// son los mismos triángulos, así que la imagen no cambia.
const CHUNK_TRIS = 5000;
const allOf = (count) => Uint32Array.from({ length: count }, (_, i) => i);
/** `f`: { positions, normals, colors }; `only`: de cuáles triángulos (todos, si no se dice). */
export function chunksOf(f, only = null) {
  const P = f.positions, count = only ? only.length : P.length / 9; if (!count) return [];
  const groups = count <= CHUNK_TRIS * 1.5 ? [only || allOf(count)] : clusters(P, only || allOf(count));
  return groups.map((ids) => {
    const take = (from) => { const to = new Float32Array(ids.length * 9); for (let k = 0; k < ids.length; k++) { const o = ids[k] * 9, d = k * 9; for (let i = 0; i < 9; i++) to[d + i] = from[o + i]; } return to; };
    return { positions: take(P), normals: take(f.normals), colors: take(f.colors) };
  });
}
function clusters(P, all) {
  const count = P.length / 9, mid = [0, 1, 2].map((k) => { const m = new Float32Array(count); for (const t of all) m[t] = P[t * 9 + k] + P[t * 9 + 3 + k] + P[t * 9 + 6 + k]; return m; });
  const out = [], todo = [all];
  while (todo.length) {
    const ids = todo.pop();
    if (ids.length <= CHUNK_TRIS) { out.push(ids); continue; }
    let axis = 0, wide = -1;
    for (let k = 0; k < 3; k++) { let a = Infinity, b = -Infinity; for (const t of ids) { const v = mid[k][t]; if (v < a) a = v; if (v > b) b = v; } if (b - a > wide) { wide = b - a; axis = k; } }
    // por la media de ese lado, sin ordenar: ordenar medio millón costaba dos segundos
    const m = mid[axis]; let sum = 0; for (const t of ids) sum += m[t];
    const at = sum / ids.length; let a = 0, b = ids.length - 1;
    while (a <= b) { if (m[ids[a]] < at) a++; else { const q = ids[a]; ids[a] = ids[b]; ids[b--] = q; } }
    const half = a > 0 && a < ids.length ? a : ids.length >> 1;
    todo.push(ids.subarray(0, half), ids.subarray(half));
  }
  return out;
}

// UNA MALLA QUE SE RELLENA CADA CUADRO SIN CREARSE DE NUEVO. El búfer dinámico creaba un `BufferGeometry` con
// tres atributos nuevos y soltaba el anterior en cada pasada; aquí los atributos se reservan con holgura (crecen
// a 1,5 veces lo pedido sólo cuando no alcanza), se copian las caras de la pasada y se dibuja sólo lo usado.
export function uploadDynamic(mesh, f) {
  let g = mesh.geometry;
  const have = g.getAttribute("position");
  if (!have || have.array.length < f.n) {
    // crecer es geometría nueva: soltar la vieja libera sus búferes en la GPU (cambiarle los atributos no)
    g.dispose();
    g = mesh.geometry = new BufferGeometry();
    const size = Math.max(START_FLOATS, Math.ceil(f.n * 1.5 / 9) * 9);
    for (const name of ["position", "normal", "color"]) {
      const attr = new BufferAttribute(new Float32Array(size), 3);
      attr.setUsage(DynamicDrawUsage);
      g.setAttribute(name, attr);
    }
  }
  for (const [name, view] of [["position", f.positions], ["normal", f.normals], ["color", f.colors]]) {
    const attr = g.getAttribute(name);
    attr.array.set(view);
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, f.n);
    attr.needsUpdate = true;
  }
  g.setDrawRange(0, f.n / 3);
}

// ── DE LEJOS, MENOS CARAS ──
// La isla son 1,2 millones de triángulos, y desde la feria la mayoría mide menos de un punto de la pantalla. `lighter` junta en
// uno los vértices que caen en el mismo cubo de `cellM` metros (su promedio, con su color y su normal) y bota las caras que
// quedan sin área. Lo largo y delgado —un riel, un poste, un mecate— se deja como estaba: junto se borraría.
export function lighter(P, N, C, cellM, fixed = null) {
  const count = P.length / 9, V = count * 3, at = new Int32Array(V), box = [Infinity, Infinity, Infinity];
  for (let i = 0; i < P.length; i++) if (P[i] < box[i % 3]) box[i % 3] = P[i];
  let size = 1024; while (size < V) size *= 2;
  const table = new Int32Array(size).fill(-1), kx = new Int32Array(V), ky = new Int32Array(V), kz = new Int32Array(V), sum = new Float64Array(V * 9), hits = new Int32Array(V);
  let cells = 0;
  for (let v = 0; v < V; v++) {
    const o = v * 3; let x = Math.floor((P[o] - box[0]) / cellM), y = Math.floor((P[o + 1] - box[1]) / cellM), z = Math.floor((P[o + 2] - box[2]) / cellM);
    // (un vértice de la orilla se queda donde está: su casilla es su propio punto)
    if (fixed?.has(spotKey(P, o))) { x = 1e7 + Math.round(P[o] * 500); y = Math.round(P[o + 1] * 500); z = Math.round(P[o + 2] * 500); }
    let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (size - 1), id;
    while ((id = table[h]) >= 0 && (kx[id] !== x || ky[id] !== y || kz[id] !== z)) h = (h + 1) & (size - 1);
    if (id < 0) { id = table[h] = cells++; kx[id] = x; ky[id] = y; kz[id] = z; }
    at[v] = id; hits[id]++;
    const s = id * 9; for (let k = 0; k < 3; k++) { sum[s + k] += P[o + k] - box[k]; sum[s + 3 + k] += N[o + k]; sum[s + 6 + k] += C[o + k]; }
  }
  const long2 = (cellM * 3) ** 2, seen = new Map(), p = new Float32Array(P.length), n = new Float32Array(P.length), c = new Float32Array(P.length); let to = 0;
  const side = (a, b) => (P[a] - P[b]) ** 2 + (P[a + 1] - P[b + 1]) ** 2 + (P[a + 2] - P[b + 2]) ** 2;
  for (let t = 0; t < count; t++) {
    const o = t * 9, a = at[t * 3], b = at[t * 3 + 1], d = at[t * 3 + 2];
    if (a === b || b === d || a === d) {
      if (Math.max(side(o, o + 3), side(o + 3, o + 6), side(o + 6, o)) < long2) continue;
      for (let i = 0; i < 9; i++) { p[to + i] = P[o + i]; n[to + i] = N[o + i]; c[to + i] = C[o + i]; }
      to += 9; continue;
    }
    // la misma cara dos veces (las hojas dobles, dos vueltas de una pared) se pone una
    const lo = Math.min(a, b, d), hi = Math.max(a, b, d), key = lo * 2097152 + (a + b + d - lo - hi), had = seen.get(key);
    // (los tres vértices en un solo número no caben: dos caras vecinas salían iguales, y donde iba una quedaba un hueco)
    if (had) { if (had.includes(hi)) continue; had.push(hi); } else seen.set(key, [hi]);
    for (const id of [a, b, d]) {
      const s = id * 9, h = hits[id], l = Math.sqrt(sum[s + 3] ** 2 + sum[s + 4] ** 2 + sum[s + 5] ** 2);
      for (let k = 0; k < 3; k++) {
        p[to + k] = box[k] + sum[s + k] / h; c[to + k] = sum[s + 6 + k] / h;
        // dos caras opuestas se anulan: ahí vale la normal de la cara
        n[to + k] = l > 0.2 * h ? sum[s + 3 + k] / l : N[o + k];
      }
      to += 3;
    }
  }
  return { positions: p.slice(0, to), normals: n.slice(0, to), colors: c.slice(0, to) };
}

const spotKey = (P, o) => Math.round(P[o] * 500) * 4398046511 + Math.round(P[o + 2] * 500) * 65537 + Math.round(P[o + 1] * 500);
/** Los triángulos por cuadro: { cuadro → [triángulo] }, por su centro o por lo que diga `home`. */
function split(P, corner, sectorM, home = null) {
  const by = new Map();
  for (let t = 0; t * 9 < P.length; t++) {
    const o = t * 9, key = home?.[t] ?? Math.floor(((P[o] + P[o + 3] + P[o + 6]) / 3 - corner[0]) / sectorM) + 1000 * Math.floor(((P[o + 2] + P[o + 5] + P[o + 8]) / 3 - corner[1]) / sectorM);
    let l = by.get(key); if (!l) by.set(key, l = []); l.push(t);
  }
  return by;
}

/**
 * LO GRANDE, POR SECTORES Y NIVELES (`stills.js`): un cuadriculado de `sectorM` metros, y en cada cuadro la malla entera y sus
 * versiones livianas (`cells`, los metros del cubo de cada una). `layers`: [{ near, lots, few }], una por material: `near` es todo,
 * `lots` lo que se aligera, y `few` lo que de lejos va aparte (los bombillos, más pocos y más grandes: juntando vértices se borrarían).
 * Devuelve [{ box, levels: [[trozos por material]] }].
 */
export function sectors(layers, { sectorM, cells }) {
  const at = new Map(), corner = [Infinity, Infinity];
  for (const { near } of layers) for (let i = 0; i < near.n; i += 3) { if (near._p[i] < corner[0]) corner[0] = near._p[i]; if (near._p[i + 2] < corner[1]) corner[1] = near._p[i + 2]; }
  layers.forEach(({ near, lots, few }, m) => {
    const whole = { positions: near.positions, normals: near.normals, colors: near.colors }, shapes = [whole];
    // cada cuadro se aligera por aparte y sin mover lo que comparte con el de al lado: uno puede ir entero y el otro liviano, y no queda
    // una rendija por donde se vea el mar
    const all = lots.positions, parts = split(all, corner, sectorM), fixed = new Set(), side = (v, k) => Math.floor((v - corner[k]) / sectorM);
    // lo compartido es siempre de una cara que cruza la raya
    for (let o = 0; o < all.length; o += 9) if (side(Math.min(all[o], all[o + 3], all[o + 6]), 0) !== side(Math.max(all[o], all[o + 3], all[o + 6]), 0) || side(Math.min(all[o + 2], all[o + 5], all[o + 8]), 1) !== side(Math.max(all[o + 2], all[o + 5], all[o + 8]), 1)) for (let k = 0; k < 9; k += 3) fixed.add(spotKey(all, o + k));
    const from = { positions: all, normals: lots.normals, colors: lots.colors }, some = (ids) => { const out = { positions: new Float32Array(ids.length * 9), normals: new Float32Array(ids.length * 9), colors: new Float32Array(ids.length * 9) }; ids.forEach((t, i) => { for (const q in out) for (let k = 0; k < 9; k++) out[q][i * 9 + k] = from[q][t * 9 + k]; }); return out; };
    const now = new Map([...parts].map(([key, ids]) => [key, some(ids)])), homes = [null];
    for (const c of cells) { const f = new Faces(), home = []; for (const [key, l] of now) { const q = lighter(l.positions, l.normals, l.colors, c, fixed); now.set(key, q); f.put(q); for (let t = q.positions.length / 9; t > 0; t--) home.push(key); } if (few) f.append(few); shapes.push(f); homes.push(home); }
    shapes.forEach((f, level) => {
      const P = f.positions, by = split(P, corner, sectorM, homes[level]);
      for (const [key, ids] of by) {
        let S = at.get(key); if (!S) at.set(key, S = { box: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], levels: Array.from({ length: cells.length + 1 }, () => layers.map(() => [])) });
        for (const t of ids) for (let i = 0; i < 9; i++) { const v = P[t * 9 + i], k = i % 3; if (v < S.box[k]) S.box[k] = v; if (v > S.box[k + 3]) S.box[k + 3] = v; }
        S.levels[level][m] = chunksOf(f, Uint32Array.from(ids)).map(packed);
      }
    });
  });
  return [...at.values()];
}
