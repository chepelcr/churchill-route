// Tallado por secciones en metros. El pabellón queda fijo, el plato gira y cada venado sube por su varilla.
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { TURN, platform, roofLift, rimRadius, mirrorCount, mirrorLayout } from "../../domain/carousel.js";

const V = MATERIALS.seasons.villa;
const { gold, gilt, glint, bronze, brass, merlot, lacquer, scarlet, lamp, amber } = V;
const crystal = (R, points, ink) => R.glowPoly ? R.glowPoly(points, ink) : R.poly(points, ink);
const sample = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n, i));
const polar = (a, r, h) => [Math.cos(a) * r, Math.sin(a) * r, h];
const panel = (a, r) => (x, h, d = 0) =>
  [(r + d) * Math.cos(a) - x * Math.sin(a), (r + d) * Math.sin(a) + x * Math.cos(a), h];

function pixelMirror(R, p, b, d, low, spring, panelIndex) {
  const columns = 4, rows = 18, top = spring + b;
  const cellW = 2 * b / columns, cellH = (top - low) / rows, gap = 0.012;
  const palette = [V.mirror, V.mirror, "#dce8ef", "#fdfefe", V.silver];
  const topAt = x => Math.abs(x) <= b ? spring + Math.sqrt(Math.max(0, b * b - x * x)) : spring;
  for (let row = 0; row < rows; row++) for (let col = 0; col < columns; col++) {
    const x0 = -b + col * cellW, x1 = x0 + cellW;
    const z0 = low + row * cellH, z1 = z0 + cellH;
    if (z1 > topAt(Math.max(Math.abs(x0), Math.abs(x1)))) continue;
    const pattern = (panelIndex * 7 + row * 5 + col * 11) % 13;
    const ink = pattern < 2 ? palette[2] : pattern === 4 ? palette[3] : pattern === 8 ? palette[4] : palette[0];
    R.poly([p(x0 + gap, z0 + gap, d), p(x1 - gap, z0 + gap, d),
      p(x1 - gap, z1 - gap, d), p(x0 + gap, z1 - gap, d)], ink);
  }
}
const ring = (n, f) => sample(n, t => f(t * TURN)).slice(0, n);

// Perfil torneado, con el color de cada intervalo en su borde superior.
function lathe(R, rows, sides = 64) {
  let prev;
  for (const [r, z, ink] of rows) {
    const next = ring(sides, a => polar(a, r, z));
    if (prev) for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      R.poly([prev[i], prev[j], next[j], next[i]], ink);
    }
    prev = next;
  }
}

function garlands(R, r, h, n, size) {
  for (let i = 0; i < n; i++) {
    const a = i * TURN / n, p = panel(a, r + 0.022);
    const arc = (t, z) => polar(a + (0.06 + 0.88 * t) * TURN / n, r + 0.015,
      h - size * (0.72 * Math.sin(Math.PI * t) + z));
    for (let j = 0; j < 10; j++) {
      const l = j / 10, u = (j + 1) / 10;
      R.poly([arc(l, 0), arc(l + 0.05, 0.33), arc(u, 0), arc(u, 0.96), arc(l + 0.05, 1.14), arc(l, 0.96)], j % 2 ? V.pine : V.garland);
      R.dot(arc(l + 0.04, 0.28), size * 0.37, V.pineLight);
    }
    for (const s of [-1, 1]) {
      const q = (x, y) => p(x * size * s, h + y * size, 0.028);
      R.poly([q(0, -0.5), q(0.88, 0.17), q(1.05, -0.76)], gilt);
      R.poly([q(0, -0.5), q(0.82, -1.57), q(0.36, -1.38), q(0.25, -1.68)], gold);
    }
    R.dot(p(0, h - size * 0.52, 0.075), size * 0.53, glint);
  }
}

function plinth(R, r) {
  const m = r * 0.91, k = rimRadius(r);
  lathe(R, [[r - 0.05, 0], [r, 0.035, brass], [r, 0.23, lacquer], [r - 0.03, 0.26, gold],
    [m, 0.26, V.carmine], [m, 0.31, bronze], [m, 0.48, merlot], [m + 0.02, 0.51, gilt],
    [m, 0.56, lacquer], [k, 0.56, lacquer], [k, 0.78, V.drum], [k - 0.03, platform, gold],
    [k - 0.13, platform, glint], [k - 0.15, platform - 0.025, brass]]);
  R.poly(ring(64, a => polar(a, k - 0.14, platform - 0.024)), V.lacquer);
  garlands(R, r, 0.19, 32, 0.082);
  garlands(R, k, 0.73, 20, 0.09);
  // Una guirnalda independiente sigue el borde superior de los espejos.
  garlands(R, k + 0.025, mirrorLayout(r).high, 20, 0.09);
  for (let i = 0; i < 128; i++) {
    const a = TURN * i / 128;
    R.glow(polar(a, m + 0.034, 0.395), 0.072, amber);
    R.glow(polar(a, m + 0.07, 0.395), 0.062, lamp);
  }
}

// Ventanas arqueadas en planos tangentes. La misma abertura recibe el espejo de Three.
export function mirrorPanels(R, r, glass) {
  const { center: c, halfWidth, low, spring, distance } = mirrorLayout(r);
  const n = mirrorCount, w = c * Math.tan(Math.PI / n);
  for (let j = 0; j < n; j++) {
    const a = TURN * j / n, p = panel(a, c);
    const arch = (b, d) => [p(-b, low, d), ...sample(10, t => p(-b * Math.cos(t * Math.PI), spring + b * Math.sin(t * Math.PI), d)), p(b, low, d)];
    if (glass) {
      R.poly(arch(halfWidth, distance - c), V.mirror);
      pixelMirror(R, p, halfWidth, distance - c + 0.002, low, spring, j);
      continue;
    }
    R.poly([p(-w, platform), p(w, platform), p(w, 4.99+roofLift), p(-w, 4.99+roofLift)], merlot);
    R.poly(arch(w * 0.89, 0.012), bronze);
    pixelMirror(R, p, w * 0.82, 0.026, low, spring, j);
    R.poly(arch(w * 0.82, 0.024), glint);
    R.line([p(-w, 0.9), p(-w, 5.62)], 0.061, gold);
    const cup = (k, d) => [p(-w * k, 4.86, d), ...sample(8, t =>
      p(-w * k * 0.55 * Math.cos(Math.PI * t), 4.04 - 0.32 * k * Math.sin(Math.PI * t), d)), p(w * k, 4.86, d)];
    R.poly(cup(1, 0.015), gold);
    crystal(R, cup(0.85, 0.03), amber);
    for (let i = -1; i <= 1; i++) {
      R.glowLine([p(i * w * 0.26, 3.98 + Math.abs(i) * 0.09, 0.07), p(i * w * 0.46, 4.8, 0.07)], 0.11, i ? V.light : lamp);
    }
    R.glow(p(0, 4.01, 0.09), 0.142, lamp);
    R.poly([p(-w*.82,5.07,.02),p(w*.82,5.07,.02),p(w*.82,5.78,.02),p(-w*.82,5.78,.02)],bronze);
    R.glowLine([p(-w*.72,5.4,.05),p(0,5.68,.06),p(w*.72,5.4,.05)],.09,amber);
    R.glow(p(0,5.34,.08),.137,lamp);
    R.dot(p(-w, 3.74, 0.04), 0.082, gilt);
    for (const s of [-1, 1]) R.line([p(-w, 4.58, 0.048), p(-w + s * 0.102, 3.87, 0.048), p(-w, 3.81, 0.048)], 0.031, bronze);
  }
}

function lanternFrieze(R, r, a, step) {
  const p = (x, z, d = 0) => polar(a + x * step, r + d, z+roofLift);
  const top = x => 5.83 + 0.38 * (1 + Math.cos(TURN * x)) / 2;
  const bottom = x => 4.88 - 0.19 * Math.cos(Math.PI * x) ** 2;
  for (let i = -5; i < 5; i++) {
    const x = i / 10, y = (i + 1) / 10;
    R.poly([p(x, bottom(x)), p(y, bottom(y)), p(y, top(y)), p(x, top(x))], lacquer);
  }
  const edge = (t, k, d) => {
    const x = 0.412 * k * Math.cos(t);
    return p(x, 5.39 + k * Math.sin(t) * (0.31 + 0.065 * Math.cos(8 * t)), d);
  };
  R.poly(ring(32, t => edge(t, 1.1, 0.047)), bronze);
  for (let i = 0; i < 24; i++) {
    const a = i * TURN / 24, b = (i + 1) * TURN / 24;
    crystal(R, [edge(a, 1, 0.078), edge(b, 1, 0.078), p(0, 5.39, 0.156)], [V.light, V.cream, glint, lamp][i % 4]);
    R.poly([edge(a, 1, 0.079), edge(b, 1, 0.079), edge(b, 1.1, 0.05), edge(a, 1.1, 0.05)], i % 3 ? gilt : gold);
  }
  for (const s of [-1, 1]) {
    for (const dir of [-1, 1]) {
      const scroll = sample(10, t => {
        const b = 1.52 * Math.PI * t, k = 1 - t * 0.75;
        return p(s * (0.107 + k * 0.092 * Math.cos(b)), 5.39 + dir * (0.398 + 0.164 * k * Math.sin(b)), 0.115);
      });
      R.line(scroll, 0.055, gold);
    }
    R.dot(p(0, 5.39 + 0.468 * s, 0.108), 0.109, gilt);
    R.glow(p(0.272 * s, 5.39, 0.157), 0.105, lamp);
  }
  R.glow(p(0, 5.39, 0.158), 0.135, lamp);
  const rosette = (k, d) => ring(16, t => p(0.5 + k * 0.07 * Math.cos(t), 5.39 + k * 0.365 * Math.sin(t), d));
  R.poly(rosette(1, 0.084), gold);
  R.poly(rosette(0.8, 0.105), brass);
  R.dot(p(0.5, 5.39, 0.134), 0.133, gilt);
  for (const s of [-1, 1]) R.dot(p(0.5, 5.39 + 0.278 * s, 0.145), 0.074, glint);
}

function canopy(R, r, height, flat) {
  const step = TURN / 16, radius = r * 0.97;
  const surface = (a, t, d = 0) => polar(a, 0.24 + (radius - 0.24) * t,
    5.87 + roofLift + (height - 6.54 - roofLift) * (1 - t) ** 2.25 + d);
  R.poly(ring(64, a => polar(a, radius, 4.95+roofLift)), V.canopy);
  for (let i = 0; i < 16; i++) {
    const a = i * step;
    R.line([polar(a, r * 0.25, 4.9+roofLift), polar(a, radius, 4.9+roofLift)], 0.087, bronze);
    for (const d of [0.41, 0.6, 0.8]) R.glow(polar(a, r * d, 4.838+roofLift), 0.077, lamp);
    if (!flat) lanternFrieze(R, radius, a, step);
    // El paño rojo sube detrás de cada copete. La cinta de pedrería cae en el valle.
    for (let k = 0; k < 8; k++) {
      const l = a + (k - 2.5) * step / 8, h = l + step / 8;
      for (let j = 0; j < 10; j++) {
        const t = j / 10, u = (j + 1) / 10;
        R.poly([surface(l, t), surface(h, t), surface(h, u), surface(l, u)],
          k < 5 ? (k === 0 ? V.carmine : scarlet) : [bronze, gold, gilt][k - 5]);
      }
    }
    for (const s of [-1, 1]) R.line(sample(10, t => surface(a + step * (0.5 + s * 0.1875), t, 0.014)), 0.039, gold);
    for (let j = 1; j < 20; j += flat ? 4 : 1) {
      const t = j / 20;
      for (let b = 0; b < (j < 7 ? 1 : 3); b++) {
        const x = a + step * (0.5 + (b === 1 ? -0.116 : b === 2 ? 0.116 : 0));
        const pt = surface(x, t + (b ? 0.021 : 0), 0.042);
        if ((i + j * 3 + b) % 11 === 0) R.glow(pt, 0.068, lamp);
        else R.dot(pt, 0.032 + t * 0.041, (j + b) % 2 ? glint : gilt);
      }
    }
  }
  lathe(R, [[0.24, height - 0.69], [0.31, height - 0.63, gold], [0.29, height - 0.55, glint],
    [0.2, height - 0.52, brass], [0.23, height - 0.44, gilt], [0.14, height - 0.25, gold],
    [0.07, height - 0.21, glint], [0.08, height - 0.09, brass]], 20);
  R.ball([0, 0, height - 0.108], 0.11, gilt);
}

export function christmasFrame(R, item, flat) {
  const r = item.widthM / 2, c = r * 0.27;
  if (flat) {
    // A plomo el toldo tapa las monturas y los espejos. Dibujar sólo los bordes visibles.
    R.at(0.5, () => {
      R.poly(ring(48, a => polar(a, r, 0.12)), lacquer);
      for (const p of ring(48, a => polar(a, r * 0.95, 0.39))) R.glow(p, 0.09, lamp);
    });
    R.at(5, () => canopy(R, r, item.heightM, true));
    return;
  }
  R.at(0.5, () => plinth(R, r));
  R.at(2, () => {
    mirrorPanels(R, r, false);
    lathe(R, [[c, 0.76], [c, 0.91, merlot], [c, 0.99, gold], [c - 0.08, 1.01, glint]], 32);
    lathe(R, [[c, 4.76], [c + 0.06, 4.85, gilt], [c+0.06,4.8+roofLift,bronze], [c + 0.18, 4.97+roofLift, brass]], 32);
  });
  R.at(5, () => canopy(R, r, item.heightM));
}
