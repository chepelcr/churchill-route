import MATERIALS from "../../assets/materials.json" with { type: "json" };
// Carrusel del Pacífico. La feria y el parque usan las mismas monturas, armazón y cinemática.
import { mounts, saddleHeight, seatPose, TURN } from "../../domain/carousel.js";

const V = MATERIALS.seasons.villa;
const gold = V.gold, brass = V.brass, cream = V.canopy, teal = V.teal;
const berry = V.berry, wine = V.wine, wood = V.wood, dark = V.dark;
const polar = (a, r, h) => [Math.cos(a) * r, Math.sin(a) * r, h];
const series = (n, f) => Array.from({ length: n }, (_, i) => f(i * TURN / n, i));

function drum(R, r, z, top, side, lid, n = 32) {
  const ring = series(n, (a) => polar(a, r, top));
  for (let i = 0; i < n; i++) {
    const p = ring[i], q = ring[(i + 1) % n];
    R.poly([[p[0], p[1], z], [q[0], q[1], z], q, p], side);
  }
  if (lid) R.poly(ring, lid);
}

function star(R, center, a, size, color) {
  const pt = (i) => {
    const s = i * Math.PI / 5, r = size * (i % 2 ? 0.48 : 1);
    const dx = Math.sin(s) * r;
    return [center[0] - Math.sin(a) * dx, center[1] + Math.cos(a) * dx, center[2] + Math.cos(s) * r];
  };
  for (let i = 0; i < 10; i++) R.poly([center, pt(i), pt(i + 1)], color);
}

export function carouselFrame(R, { rM: r, holiday = false }) {
  const red = holiday ? berry : V.fair, trim = holiday ? teal : wine;
  const sectors = 16, step = TURN / sectors;
  R.at(0.25, () => {
    drum(R, r, 0, 0.16, trim, brass);
    drum(R, r * 0.986, 0.16, 0.23, gold, wood);
    drum(R, r * 0.966, 0.23, 0.35, red, V.deck);
    for (let i = 0; i < 32; i++) {
      const a = i * TURN / 32;
      R.line([polar(a, r * 0.22, 0.355), polar(a, r * 0.954, 0.355)], 0.014, wood);
      R.dot(polar(a, r * 0.913, 0.37), 0.054, gold);
    }
    for (const k of [0.42, 0.87, 0.947]) {
      const rim = series(40, (a) => polar(a, r * k, 0.36));
      R.line([...rim, rim[0]], 0.027, gold);
    }
  });
  R.at(2, () => {
    const c = r * 0.19;
    drum(R, c, 0.35, 4.8, trim, null, 12);
    for (const h of [0.36, 0.56, 2.88, 4.6]) drum(R, c + 0.09, h, h + 0.12, gold, brass);
    for (let i = 0; i < 12; i++) {
      const a = i * TURN / 12, m = a + Math.PI / 12;
      R.line([polar(a, c, 0.63), polar(a, c, 2.91)], 0.054, gold);
      const oval = (k) => series(10, (b) => polar(m + 0.19 * k * Math.cos(b), c + (1 - k) * 0.09, 1.75 + 0.91 * k * Math.sin(b)));
      R.poly(oval(1), gold);
      R.poly(oval(0.86), V.glass);
      star(R, polar(m, c + 0.04, 1.75), m, 0.135, cream);
    }
    for (const a of [0, TURN / 3, 2 * TURN / 3]) {
      R.line([polar(a, c, 2.93), polar(a, r * 0.77, 4.9)], 0.12, brass);
    }
  });
  R.at(5.1, () => {
    drum(R, r * 0.98, 4.82, 4.96, gold, cream);
    R.poly(series(32, a => polar(a, r * 0.98, 4.815)), cream);
    for (let i = 0; i < sectors; i++) {
      const a = i * step, b = a + step, m = a + step / 2;
      const p = (t, h, k = 1) => polar(a + step * t, r * k, h);
      // Faldón festoneado, cornisas y guirnalda con medallón por paño.
      const curve = Array.from({ length: 7 }, (_, j) => p(j / 6, 4.85 - 0.21 * Math.sin(j * Math.PI / 6)));
      for (let j = 0; j < 6; j++) R.poly([curve[j], curve[j + 1], p((j + 1) / 6, 5.24), p(j / 6, 5.24)], trim);
      R.line(curve, 0.058, gold);
      R.line([p(0, 5.21), p(1, 5.21)], 0.09, gold);
      const axis = [-Math.sin(m), Math.cos(m), 0];
      for (const [d, radius, color] of [[0.012, 0.245, gold], [0.03, 0.195, red]]) {
        R.poly(R.circle(polar(m, r + d, 4.95), axis, [0, 0, 1], radius, 16), color);
      }
      star(R, polar(m, r + 0.05, 4.95), m, 0.16, cream);
      for (const f of [0.12, 0.88]) R.glow(p(f, 5.01, 1.012), 0.061, V.light);
      R.glow(polar(a, r * 0.81, 4.745), 0.076, V.light);
      R.line([polar(a, r * 0.19, 4.78), polar(a, r, 4.78)], 0.055, brass);
      if (holiday) {
        R.line([p(0.74, 4.78), p(1, 4.7), p(1.26, 4.78)], 0.085, V.garland);
        R.dot(p(1, 4.68, 1.01), 0.113, berry);
      }
      // Dos pendientes sobre costillas de latón.
      const rings = [[1.03, 5.26], [0.52, 5.74], [0.092, 6.4]];
      for (let j = 1; j < rings.length; j++) {
        const [k, h] = rings[j - 1], [l, z] = rings[j];
        R.poly([p(0, h, k), p(1, h, k), p(1, z, l), p(0, z, l)], i % 2 ? cream : red);
      }
      R.line(rings.map(([k, h]) => p(0, h, k)), 0.042, gold);
      R.line([polar(a, 1.03 * r, 5.26), polar(b, 1.03 * r, 5.26)], 0.07, brass);
    }
  });
  R.at(6.58, () => {
    drum(R, r * 0.1, 6.35, 6.5, gold, brass, 16);
    R.line([[0, 0, 6.48], [0, 0, 6.81]], 0.09, gold);
    if (holiday) {
      for (const a of [0, Math.PI / 2]) star(R, [0, 0, 6.87], a, 0.395, gold);
      R.glow([0, 0, 6.88], 0.145, cream);
    } else R.ball([0, 0, 6.79], 0.24, gold);
  });
}

function mount(R, pose, type, scale) {
  const { u, v, angle, lift } = pose, c = Math.cos(angle), s = Math.sin(angle);
  // Alargar el lomo y ensanchar el pecho manteniendo los cascos sobre el plato.
  const sx = type === "boat" ? 1 : 1 + 0.36 * scale, sy = type === "boat" ? 1 : 1 + 0.21 * scale;
  const sz = type === "boat" ? 1 : 1 + scale * ((saddleHeight - 0.35) / 1.25 - 1);
  const pt = (x, y, z) => [u + x * sx * c - y * sy * s, v + x * sx * s + y * sy * c, 0.35 + (z - 0.35) * sz + lift];
  const fixed = (x, h) => [u + x * sx * c, v + x * sx * s, h];
  const block = (x, y, z, w, d, h, color) => {
    const [a, b, l] = pt(x, y, z);
    R.box(a, b, l, l + h * sz, w * sx, d * sy, color, angle);
  };
  const line = (points, w, ink) => R.line(points.map(q => pt(...q)), w * sy, ink);
  R.at(1.55 + lift, () => {
    if (type === "boat") {
      // Panga abierta por estribor para embarcar a nivel del plato.
      block(0, 0, 0.36, 1.95, 1.08, 0.09, teal);
      for (const y of [-0.51, 0.51]) {
        const bow = [[-1, y, 0.46], [0.9, y, 0.46], [1.29, 0, 0.9], [0.75, y, 0.8], [-1, y, 0.8]];
        if (y > 0) R.poly(bow.map(q => pt(...q)), cream);
        else block(-0.87, y, 0.42, 0.23, 0.08, 0.38, cream);
        line(bow.slice(1, 4), 0.07, gold);
        if (y > 0) line(bow.slice(3), 0.08, teal);
      }
      block(-0.99, 0, 0.44, 0.1, 1.08, 0.39, cream);
      block(-0.69, 0, 0.72, 0.41, 1, 0.09, wood);
      return;
    }
    const deer = type === "deer", pale = type === "ivory";
    const hide = deer ? V.deer : pale ? V.ivory : V.bay, mane = pale ? V.mane : dark;
    // Volúmenes facetados con secciones elípticas, igual que la talla de los animales del portal.
    const loft = (rows, ink) => {
      let prev;
      for (const [x, z, rx, ry] of rows) {
        const ring = series(10, a => pt(x + rx * Math.cos(a), ry * Math.sin(a), z));
        if (!prev) R.poly(ring, ink);
        else for (let i = 0; i < 10; i++) {
          const j = (i + 1) % 10;
          R.poly([prev[i], prev[j], ring[j], ring[i]], ink);
        }
        prev = ring;
      }
      R.poly(prev, ink);
    };
    loft([[0, 1.02, 0.38, 0.13], [0, 1.16, 0.64, 0.26], [0, 1.4, 0.68, 0.29], [0, 1.56, 0.46, 0.17]], hide);
    loft([[0.4, 1.26, 0.25, 0.21], [0.52, 1.75, 0.19, 0.17], [0.63, 2.02, 0.16, 0.13]], hide);
    loft([[0.93, 1.71, 0.12, 0.11], [0.86, 1.85, 0.24, 0.15], [0.71, 2.04, 0.24, 0.18], [0.64, 2.13, 0.15, 0.12]], hide);
    line([[0.49, 0, 2.04], [0.3, 0, 1.74], [0.13, 0, 1.49]], 0.16, mane);
    line([[-0.51, 0, 1.45], [-0.82, 0, 1.23], [-0.92, 0, 0.88], [-1.04, 0, 0.79]], 0.16, mane);
    block(-0.06, 0, 1.35, 0.58, 0.6, 0.18, gold);
    block(-0.06, 0, 1.4, 0.51, 0.62, 0.16, teal);
    block(-0.07, 0, 1.51, 0.45, 0.46, 0.09, wood);
    for (const side of [-1, 1]) {
      const y = side * 0.17;
      for (const f of [-1, 1]) {
        const raised = side === f, x = f * (raised ? 0.75 : 0.47), h = raised ? 0.89 : 0.57;
        line([[f * 0.42, y, 1.25], [x, y, h + 0.22], [x - 0.13, y, h]], 0.128, hide);
        block(x - 0.11, y, h - 0.09, 0.17, 0.15, 0.105, dark);
      }
      line([[0.61, y * 0.58, 2.06], [0.53, y, 2.26]], 0.082, hide);
      if (deer) {
        line([[0.63, y, 2.05], [0.54, y * 1.7, 2.34], [0.4, y * 2, 2.48]], 0.059, wood);
        line([[0.54, y * 1.7, 2.34], [0.65, y * 2, 2.46]], 0.046, wood);
      }
      R.dot(pt(0.8, y, 2.005), 0.051, dark);
      R.dot(pt(0.81, y * 1.17, 2.018), 0.019, cream);
      line([[0.64, y, 2.1], [0.91, y, 1.82], [0.26, y * 1.55, 1.55]], 0.034, berry);
      R.dot(pt(0.89, y, 1.84), 0.046, gold);
      line([[0.1, y * 1.9, 1.46], [0.1, y * 1.9, 1.22]], 0.028, wood);
      block(0.1, y * 1.9, 1.2, 0.17, 0.065, 0.042, gold);
    }
    R.dot(pt(1.054, 0, 1.8), 0.075, deer ? berry : dark);
    // Pilar detrás de la grupa, separado de la cabeza y del ala de los sombreros.
    R.line([fixed(-1.13, 0.36), fixed(-1.13, 4.8)], 0.077, gold);
    line([[-1.13, 0, 1.26], [-0.48, 0, 1.26]], 0.082, brass);
    line([[0.23, -0.16, 1.59], [0.23, -0.16, 1.99], [0.23, 0.16, 1.99], [0.23, 0.16, 1.59]], 0.051, gold);
    R.line([fixed(-0.3, 0.35), pt(-0.3, 0, 1.08)], 0.08, brass);
    for (const z of [0.44, 4.62]) {
      R.line([fixed(-1.13, z), fixed(-1.13, z + 0.15)], 0.129, brass);
    }
  });
}

export function carouselSeats(R, r, phase) {
  const scale = Math.min(1, Math.max(0, (r - 4) / 1.2));
  mounts.forEach((type, i) => mount(R, seatPose(i, phase, r), type, scale));
}

export function carousel(R, { rM, t, ph }) {
  carouselFrame(R, { rM });
  carouselSeats(R, rM, t * TURN / 15 + ph);
}
