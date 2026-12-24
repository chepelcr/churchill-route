import {
  BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Float32BufferAttribute, Group, Mesh, ShapeUtils, Vector2,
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

  triangle(a, b, c, ink, normals = null) {
    // `ink` puede traer una tinta por punta
    const many = Array.isArray(ink), color = colorOf(many ? ink[0] : ink);
    this.sig = (Math.imul(this.sig, 31) + (quant(a[0]) * 73856093 ^ quant(a[1]) * 19349663 ^ quant(a[2]) * 83492791
      ^ quant(b[0]) * 2654435761 ^ quant(c[2]) * 40503 ^ (many ? inkId(ink[0]) * 31 + inkId(ink[1]) * 7 + inkId(ink[2]) : inkId(ink)))) | 0;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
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
  chunks() {
    const count = this.n / 9; if (!count) return [];
    const groups = count <= CHUNK_TRIS * 1.5 ? [Uint32Array.from({ length: count }, (_, i) => i)] : clusters(this._p, count);
    return groups.map((ids) => {
      const take = (from) => { const to = new Float32Array(ids.length * 9); for (let k = 0; k < ids.length; k++) { const o = ids[k] * 9, d = k * 9; for (let i = 0; i < 9; i++) to[d + i] = from[o + i]; } return to; };
      return { positions: take(this._p), normals: take(this._n), colors: take(this._c) };
    });
  }

  /** Lo mismo que `mesh`, en trozos si es grande: cada trozo sólo se dibuja si la cámara (o la luz que tira la sombra) lo alcanza. */
  mesh3d(material) {
    if (this.n / 9 <= CHUNK_TRIS * 1.5) return this.mesh(material);
    const root = new Group();
    for (const c of this.chunks()) root.add(chunkMesh(c, material));
    return root;
  }
}
export function chunkMesh(c, material) {
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(c.positions, 3)); geo.setAttribute("normal", new BufferAttribute(c.normals, 3)); geo.setAttribute("color", new BufferAttribute(c.colors, 3));
  const mesh = new Mesh(geo, material); mesh.matrixAutoUpdate = false; return mesh;
}

// LO GRANDE VA EN TROZOS. La isla era una malla de medio millón de triángulos: con una esquina en pantalla se dibujaba
// entera, y otra vez para cada mapa de sombras. Se parte por la media de su lado más largo hasta que cada trozo sea chico;
// son los mismos triángulos, así que la imagen no cambia.
const CHUNK_TRIS = 5000;
function clusters(P, count) {
  const mid = [0, 1, 2].map((k) => { const m = new Float32Array(count); for (let t = 0; t < count; t++) m[t] = P[t * 9 + k] + P[t * 9 + 3 + k] + P[t * 9 + 6 + k]; return m; });
  const out = [], todo = [Uint32Array.from({ length: count }, (_, i) => i)];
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
