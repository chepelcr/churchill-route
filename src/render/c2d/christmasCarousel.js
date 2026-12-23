// Tallado por secciones en metros. COMO UN CARRUSEL DE VERDAD, la base queda fija y todo lo demás gira junto: el
// plato, el centro con sus espejos y el techo (`rotor`), y cada venado sube y baja con su barra.
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { TURN, platform, roofLift, rimRadius, mirrorCount, mirrorLayout, canopyBase, mounts, seatPose, saddle, bench, sleighK } from "../../domain/carousel.js";
import { poleU } from "./holidaySeats.js";

const crystal = (R, points, ink) => R.glowPoly ? R.glowPoly(points, ink) : R.poly(points, ink);
const sample = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n, i));
const polar = (a, r, h) => [Math.cos(a) * r, Math.sin(a) * r, h];
const panel = (a, r) => (x, h, d = 0) =>
  [(r + d) * Math.cos(a) - x * Math.sin(a), (r + d) * Math.sin(a) + x * Math.cos(a), h];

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

// Gira los puntos de un aparejo alrededor del eje del carrusel (el techo y el centro van con el plato).
function spun(R, spin) {
  if (!spin) return R;
  const c = Math.cos(spin), s = Math.sin(spin);
  const at = ([x, y, z]) => [x * c - y * s, x * s + y * c, z];
  return { ...R,
    poly: (pts, ink) => R.poly(pts.map(at), ink),
    glowPoly: R.glowPoly && ((pts, ink) => R.glowPoly(pts.map(at), ink)),
    line: (pts, w, ink) => R.line(pts.map(at), w, ink),
    glowLine: (pts, w, ink) => R.glowLine(pts.map(at), w, ink),
    dot: (p, r, ink) => R.dot(at(p), r, ink),
    glow: (p, r, ink) => R.glow(at(p), r, ink),
    ball: (p, r, ink) => R.ball(at(p), r, ink) };
}


/**
 * EL ARMADO DE UN CARRUSEL EN SU TEMA (`materials.json → carousels.<tema>`): sus tintas sobre las de la villa, si lleva
 * guirnaldas de Navidad y qué monturas trae. El de la villa y el de la feria son el mismo carrusel tallado.
 */
const kits = new Map();
export function carouselKit(theme) {
  if (kits.has(theme)) return kits.get(theme);
  const T = MATERIALS.carousels[theme], V = { ...MATERIALS.seasons.villa, ...T.inks };
  const { gold, gilt, glint, bronze, brass, merlot, lacquer, scarlet, lamp, amber } = V;

  // sin Navidad, donde iba la guirnalda va un festón dorado con su bombillo en cada pico
  function festoon(R, r, h, n, size) {
    for (let i = 0; i < n; i++) {
      const at = (t) => polar(a0 + t * TURN / n, r + 0.03, h - size * 0.9 * Math.sin(Math.PI * t)), a0 = i * TURN / n;
      R.line(sample(6, at), size * 0.42, gold);
      R.glow(at(0), size * 0.62, i % 2 ? amber : lamp);
    }
  }

  // EL ESPEJO ES UN MOSAICO DE VIDRIOS, sin reflejo: una sola capa de cuadros de tonos de espejo, y nada detrás que
  // pelee por la misma profundidad (la capa de vidrio y el brillo de abajo se veían como un reflejo a medias).
  function pixelMirror(R, p, b, d, low, spring, panelIndex) {
    const columns = 4, rows = 22, top = spring + b;
    const cellW = 2 * b / columns, cellH = (top - low) / rows, gap = 0.006;
    const topAt = x => Math.abs(x) <= b ? spring + Math.sqrt(Math.max(0, b * b - x * x)) : spring;
    for (let row = 0; row < rows; row++) for (let col = 0; col < columns; col++) {
      const x0 = -b + col * cellW, x1 = x0 + cellW;
      const z0 = low + row * cellH, z1 = Math.min(z0 + cellH, topAt(Math.max(Math.abs(x0), Math.abs(x1))));
      if (z1 - z0 < cellH * 0.35) continue;
      const pattern = (panelIndex * 7 + row * 5 + col * 11) % 13;
      const ink = pattern < 2 ? V.mirrorShade : pattern === 4 ? V.mirrorLight : pattern === 8 ? V.silver : V.mirror;
      R.poly([p(x0 + gap, z0 + gap, d), p(x1 - gap, z0 + gap, d),
        p(x1 - gap, z1 - gap, d), p(x0 + gap, z1 - gap, d)], ink);
    }
  }
  function garlands(R, r, h, n, size) {
    if (!T.garlands) return festoon(R, r, h, n, size);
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
    for (let i = 0; i < 128; i++) {
      const a = TURN * i / 128;
      R.glow(polar(a, m + 0.034, 0.395), 0.072, amber);
      R.glow(polar(a, m + 0.07, 0.395), 0.062, lamp);
    }
  }

  // EL ESCUDO DE LUZ, sobre cada espejo: un escudo alargado de vidrio ámbar con la punta hacia el arco, su marco
  // dorado, tres rayos y el foco de la punta. Ocupa la franja que va del espejo al alero.
  function shield(R, p, w, top, tip) {
    const height = top - tip, shoulder = top - 0.72 * height;
    const outline = (k, d, cap = top) => [p(-w * k, cap, d), ...sample(10, t =>
      p(-w * k * 0.55 * Math.cos(Math.PI * t), shoulder - 0.28 * height * k * Math.sin(Math.PI * t), d)), p(w * k, cap, d)];
    R.poly(outline(1, 0.015), gold);
    crystal(R, outline(0.85, 0.03, top - 0.05), amber);
    for (let i = -1; i <= 1; i++) {
      R.glowLine([p(i * w * 0.26, shoulder - 0.06 + Math.abs(i) * 0.09, 0.07), p(i * w * 0.46, top - 0.11, 0.07)],
        0.11, i ? V.light : lamp);
    }
    R.glow(p(0, shoulder - 0.03, 0.09), 0.142, lamp);
  }

  // Ventanas arqueadas en planos tangentes, del piso del plato hasta el alero: un marco de bronce, el espejo de
  // cuadros, el escudo de luz encima y, entre ventana y ventana, una pilastra dorada con sus focos.
  function mirrorPanels(R, r) {
    const { center: c, halfWidth, low, spring, high } = mirrorLayout(r);
    const n = mirrorCount, w = c * Math.tan(Math.PI / n);
    for (let j = 0; j < n; j++) {
      const a = TURN * j / n, p = panel(a, c);
      const arch = (b, d) => [p(-b, low, d), ...sample(10, t => p(-b * Math.cos(t * Math.PI), spring + b * Math.sin(t * Math.PI), d)), p(b, low, d)];
      R.poly([p(-w, platform), p(w, platform), p(w, canopyBase + 0.04), p(-w, canopyBase + 0.04)], merlot);
      R.poly(arch(w * 0.97, 0.012), bronze);
      // el fondo plateado: entre cuadro y cuadro se ve una junta fina de espejo, no el bronce del marco
      R.poly(arch(halfWidth, 0.022), V.silver);
      pixelMirror(R, p, halfWidth, 0.03, low, spring, j);
      shield(R, p, w, canopyBase - 0.1, high + 0.1);
      R.line([p(-w, 0.9), p(-w, canopyBase)], 0.061, gold);
      for (let k = 0; k < 5; k++) R.glow(p(-w, 1.6 + k * (canopyBase - 2) / 4, 0.05), 0.07, k % 2 ? amber : lamp);
      R.dot(p(-w, 3.74, 0.04), 0.082, gilt);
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
    if (R.shadow) {
      // El perfil de la cubierta basta para la sombra. Los frisos quedan dentro.
      R.poly(ring(32, a => polar(a, radius, canopyBase)));
      lathe(R, [[radius, canopyBase], ...[1, 0.6, 0.3, 0].map(t => {
        const [x, , z] = surface(0, t);
        return [x, z];
      }), [0.08, height]], 32);
      return;
    }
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

  /** LO QUE GIRA: el centro con sus espejos, su columna y el techo, con la guirnalda que cuelga bajo el alero. */
  function rotor(R, item, flat = false) {
    const r = item.widthM / 2, c = r * 0.27;
    if (flat) { R.at(5, () => canopy(R, r, item.heightM, true)); return; }
    R.at(2, () => {
      mirrorPanels(R, r);
      lathe(R, [[c, 0.76], [c, 0.91, merlot], [c, 0.99, gold], [c - 0.08, 1.01, glint]], 32);
      // sólo el capitel bajo el alero: sin la banda de bronce, los espejos y sus escudos quedan a la vista
      lathe(R, [[c, canopyBase - 0.07], [c + 0.14, canopyBase + 0.02, brass]], 32);
    });
    R.at(5, () => {
      garlands(R, rimRadius(r) + 0.025, canopyBase - 0.38, 20, 0.09);
      canopy(R, r, item.heightM);
    });
  }

  /**
   * El carrusel en el lienzo: la base fija y, girada `spin` (la fase del plato), lo que gira. `part`: "base" sólo la
   * base (en 3D el resto lo arma `three/holidayRide.js`, que lo hace girar), "all" todo.
   */
  function christmasFrame(R, item, flat, { part = "all", spin = 0 } = {}) {
    const r = item.widthM / 2;
    if (R.shadow) {
      const rim = rimRadius(r), core = mirrorLayout(r).center;
      R.poly(ring(32, a => polar(a, r, 0)));
      lathe(R, [[r, 0], [rim, platform], [core, platform], [core, canopyBase]], 32);
      canopy(R, r, item.heightM, true);
      // Desde el sol rasante se ven también las monturas que el toldo oculta en planta.
      for (let i = 0; i < mounts.length; i++) {
        const { u, v, angle, lift } = seatPose(i, spin, r);
        if (/^(sleigh|carreta)/.test(T.seats[i % T.seats.length])) {
          R.box(u, v, platform, bench + 0.6, 2.1 * (T.seats[i % T.seats.length] === "sleigh" ? sleighK : 1), 1.2 * (T.seats[i % T.seats.length] === "sleigh" ? sleighK : 1), bronze, angle);
        } else {
          const x = Math.cos(angle), y = Math.sin(angle), z = saddle + lift;
          const pole = h => [u + poleU * x, v + poleU * y, h];
          R.line([pole(platform), pole(canopyBase)], 0.11, bronze);
          R.box(u, v, z - 0.6, z, 1.45, 0.57, bronze, angle);
          R.line([pole(z - 0.28), [u + 0.8 * x, v + 0.8 * y, z + 0.66]], 0.39, bronze);
        }
      }
      return;
    }
    if (flat) {
      // A plomo el toldo tapa las monturas y los espejos. Dibujar sólo los bordes visibles.
      R.at(0.5, () => {
        R.poly(ring(48, a => polar(a, r, 0.12)), lacquer);
        for (const p of ring(48, a => polar(a, r * 0.95, 0.39))) R.glow(p, 0.09, lamp);
      });
      if (part !== "base") rotor(spun(R, spin), item, true);
      return;
    }
    R.at(0.5, () => plinth(R, r));
    if (part !== "base") rotor(spun(R, spin), item);
  }

  const kit = { christmasFrame, rotor, mirrorPanels, inks: V, seats: T.seats };
  kits.set(theme, kit);
  return kit;
}
export const { christmasFrame, rotor, mirrorPanels } = carouselKit("villa");
