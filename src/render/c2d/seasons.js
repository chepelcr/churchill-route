// Una receta del catálogo alimenta el mismo aparejo en Canvas y Three.js.
import { tankOpening } from "../../domain/tank.js";
import { STRAND_M, lightBand, strandBulb, tankBands, tankProfile, treeProfile, tunnelProfile, wreathPoint } from "../../domain/villaLights.js";
import { lighting } from "../../game/villa.js";
import { cribInfant } from "../../game/nativityShow.js";
import { gardenScene, bell } from "./villaGardens.js";
import { mailbox, pavilion, ride, workshop, gifts } from "./villa.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import LIGHTS from "../../assets/lights.json" with { type: "json" };
import { seasonLights } from "../seasonLights.js";
import { seasonFixtures, villa } from "../../content/seasons.js";
import { PX_PER_M } from "../../domain/units.js";
import { reliefAt } from "../centroRelief.js";
import { WORLD2D as W } from "../../world2d/index.js";
import { state } from "../../game/state.js";
import { ctx } from "./gfx.js";
import { parallaxOffset } from "./depth.js";
import { fillRigShadow, makeRig } from "./rig3d.js";
import { sunShadow } from "./shadows.js";
import { queueOverLike } from "./bodies.js";
import { registerLampSource } from "./nightlights.js";
import { holyFamily, nativity, parkSpeaker, placeNativityPeople } from "./nativity.js";
import { eye3d, sink3d } from "../sink3d.js";
import { yearStrokes, yearWidth } from "../../domain/yearDigits.js";
import { blocksRide, box, riding } from "../rideSight.js";

const TAU = Math.PI * 2;
const M = MATERIALS.seasons;

const rings = (n, point) => Array.from({ length: n }, (_, i) => point(i / n, i));
const polar = (r, a, h) => [r * Math.cos(a), r * Math.sin(a), h];
const colorAt = (colors, i) => colors[i % colors.length];

function band(R, lower, upper, palette) {
  for (let i = 0; i < lower.length; i++) {
    const j = (i + 1) % lower.length;
    R.poly([lower[i], lower[j], upper[j], upper[i]], colorAt(palette, i));
  }
}

function bulbs(R, item, locate, radius) {
  if (R.shadow) return;
  const show = lighting();
  for (let i = 0; i < item.bulbs; i++) {
    const t = i / Math.max(1, item.bulbs - 1);
    const power = show && lightBand(show.time, item.waveStart, t);
    R.glow(locate(t, i), radius * (1 + 0.65 * (power || 0)), power ? show.color : colorAt(item.lights, i));
  }
}

/** EL AÑO EN LUCES del Faro (`simulation.json → newYearShow.sign`): los números, tubos de luz con su marco, sobre una base. */
function yearSign(R, item) {
  const { text, baseM: b, digitM: d, trim, foliage, lights } = item, half = yearWidth(text) * d / 2 + 0.35;
  R.box(0, 0, 0, b, 2 * half, 1.1, foliage[0]);   // de punta a punta de los números
  R.box(0, 0, b - 0.1, b, 2 * half + 0.16, 1.2, foliage[2]);
  for (const line of yearStrokes(text)) {
    const at = (v) => line.map(([x, y]) => [x * d, v, b + 0.18 + y * d]);
    R.line(at(-0.12), 0.46, foliage[1]);
    R.glowLine(at(0.05), 0.3, trim);
    R.glowLine(at(0.16), 0.13, lights[2]);
  }
  for (let i = 0, n = 15; i < n; i++) R.glow([-half + 0.2 + (2 * half - 0.4) * i / (n - 1), 0.58, b * 0.5], 0.07, lights[i % 2]);
}

function starOutline(radius, at, points = 5) {
  return rings(2 * points + 1, (_, i) => {
    const a = i * Math.PI / points, r = radius * (i % 2 ? 0.47 : 1);
    return at(Math.sin(a) * r, Math.cos(a) * r);
  });
}

function christmasTree(R, item) {
  const { h, r, base, tip, radius, bulb, topperRadius, topperZ } = treeProfile(item);
  R.at(0, () => {
    R.poly(rings(20, (t) => polar(r * 0.69, t * TAU, 0.14)), M.treeSkirt, item.trim, 0.14);
    R.box(0, 0, 0.1, base + 0.1, 0.84, 0.84, M.trunk);
    for (const [u, v, w, d, top, color] of [
      [-1.4, 0.1, 0.84, 0.71, 0.52, M.giftWrap[0]],
      [-0.75, 1.2, 0.73, 0.78, 0.72, M.giftWrap[1]],
      [1.27, 0.68, 0.86, 0.74, 0.62, M.giftWrap[2]],
      [0.35, -1.28, 0.83, 0.72, 0.85, M.giftWrap[3]],
    ]) {
      R.box(u, v, 0.17, top, w, d, color, u);
      R.box(u, v, top, top + 0.035, w, d * 0.14, item.trim, u);
      R.box(u, v, top, top + 0.035, w * 0.14, d, item.trim, u);
    }
  });
  const tiers = 7;
  let lower = rings(24, (t) => polar(r, t * TAU, base));
  for (let i = 1; i <= tiers; i++) {
    const z = base + (tip - base) * i / tiers;
    const upper = rings(24, (t) => polar(radius(z), t * TAU, z));
    const rim = lower;
    R.at(z, () => band(R, rim, upper, item.foliage));
    lower = upper;
  }
  // LA PUNTA DEL ÁRBOL, como un adorno de verdad: el follaje cierra en una punta (antes quedaba cortado en un disco)
  // y esa punta entra en el casquillo de la estrella, que es parte de la misma pieza (`topper`).
  const rim = lower;
  R.at(tip, () => band(R, rim, rings(24, () => [0, 0, tip + 0.4]), item.foliage));
  R.at(h, () => {
    if (R.shadow) {
      R.poly(starOutline(topperRadius, (u, v) => [u, 0, topperZ + v]));
      return;
    }
    // Las espirales intercaladas dejan focos desde la copa hasta el pie.
    bulbs(R, item, bulb, 0.13);
    for (let ring = 0; ring < 4; ring++) {
      const z = base + (tip - base) * (0.18 + ring * 0.175), n = ring < 2 ? 5 : 3;
      for (let j = 0; j < n; j++) {
        const a = j * TAU / n + ring * 0.83;
        const size = Math.min(1.12, radius(z) * 0.49);
        const outline = starOutline(size, (u, v) => polar(radius(z + v) + 0.14, a + u / radius(z), z + v), ring % 2 ? 5 : 6);
        R.glowLine(outline, 0.115, colorAt(item.lights, ring * 2 + j));
        R.dot(polar(radius(z) + 0.07, a + 0.45, z), 0.19, M.ornament);
        for (const point of outline.filter((_, i) => i % 2 === 0)) R.glow(point, 0.095, colorAt(item.lights, ring * 2 + j));
      }
    }
    const show = lighting();
    const pulse = show && lightBand(show.time, item.waveStart, 1);
    topper(R, topperRadius, topperZ, pulse ? show.color : null, pulse || 0, tip);
  });
}

// Mezcla dos tintas #rrggbb (`k` 0: la primera, 1: la segunda).
const mixInk = (a, b, k) => "#" + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k)
  + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");

/**
 * LA ESTRELLA DE LA PUNTA, como el adorno de tienda: una sola estrella maciza de cinco puntas, tallada en facetas
 * (cada punta tiene su lomo, con una cara clara y una en sombra) y estriada en abanico desde el centro, de frente al
 * paseo (+v). Es satinada y la luz le sale de adentro: cada faceta va del color del corazón (`starCore`), en el
 * centro, al oro (`star` / `starShade`) en el borde, y brilla sola sin encandilar. Se apoya por el ángulo de abajo
 * en el collar del casquillo, sobre el mismo eje. `pulse`: cuánto la alcanza la ola del encendido, que la tiñe.
 */
function topper(R, radius, z, color, pulse, foliageTop) {
  const depth = radius * 0.15, bands = 4, grooves = 3;
  const tint = (ink) => color ? mixInk(ink, color, 0.55 + 0.25 * pulse) : ink;
  const core = tint(M.starCore), lit = tint(M.star), shade = tint(M.starShade);
  const at = (u, h, d) => [u, d, z + h];
  const vertex = (i) => {
    const a = i * Math.PI / 5, r0 = radius * (i % 2 ? 0.45 : 1);
    return [Math.sin(a) * r0, Math.cos(a) * r0];
  };
  const lerp = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
  for (const side of [1, -1]) {
    const apex = at(0, 0, side * depth);
    for (let i = 0; i < 10; i++) {
      // la faceta va del centro al filo de la punta: de un ángulo de adentro a la punta, o de la punta al siguiente
      const [u0, h0] = vertex(i), [u1, h1] = vertex(i + 1);
      const A = at(u0, h0, 0), B = at(u1, h1, 0);
      const bright = (i % 2 === 0) === (side > 0), rim = bright ? lit : shade;
      for (let g = 0; g < grooves; g++) {
        const g0 = g / grooves, g1 = (g + 1) / grooves;
        const E0 = lerp(A, B, g0), E1 = lerp(A, B, g1);
        for (let k = 0; k < bands; k++) {
          const f0 = k / bands, f1 = (k + 1) / bands;
          // la luz de adentro: el corazón claro y el borde de oro; las estrías alternan un pelo de tono
          const ink = mixInk(core, rim, Math.pow((f0 + f1) / 2, 0.85) * (g % 2 ? 0.94 : 1));
          const quad = [lerp(apex, E0, f0), lerp(apex, E1, f0), lerp(apex, E1, f1), lerp(apex, E0, f1)];
          (R.glowPoly || R.poly)(k === 0 ? [apex, quad[2], quad[3]] : quad, ink);
        }
      }
    }
  }
  // UN FILETE DE UN CENTÍMETRO en el canto, plano y en el plano de la estrella: una tira por fuera del contorno, con
  // cada vértice corrido por su bisectriz (inglete exacto). Un trazo, en 3D, no baja de 5 cm.
  const edge = 0.01, pts = Array.from({ length: 10 }, (_, i) => vertex(i));
  const rim = pts.map((p, i) => {
    const a = pts[(i + 9) % 10], b = pts[(i + 1) % 10];
    // el contorno va en sentido horario (u a la derecha, alto hacia arriba): la normal de afuera es (-dh, du)
    const n1 = [-(p[1] - a[1]), p[0] - a[0]], n2 = [-(b[1] - p[1]), b[0] - p[0]];
    const l1 = Math.hypot(...n1), l2 = Math.hypot(...n2);
    const m = [n1[0] / l1 + n2[0] / l2, n1[1] / l1 + n2[1] / l2], lm = Math.hypot(...m);
    const k = edge / ((m[0] / lm) * (n1[0] / l1) + (m[1] / lm) * (n1[1] / l1));
    return [p[0] + (m[0] / lm) * k, p[1] + (m[1] / lm) * k];
  });
  for (let i = 0; i < 10; i++) {
    const j = (i + 1) % 10;
    R.poly([at(...pts[i], 0), at(...pts[j], 0), at(...rim[j], 0), at(...rim[i], 0)], M.starEdge);
  }
  socket(R, z - radius * 0.45, foliageTop, core, lit, shade);
  if (pulse) R.glow(at(0, 0, depth), pulse * radius * 0.18, color);
}

/**
 * EL CASQUILLO DE LA ESTRELLA, como el del adorno de tienda y del mismo oro satinado: un cuello delgado que entra
 * por el ángulo de abajo de la estrella, un escalón, el cuerpo que se angosta hacia abajo hasta un aro, y la punta
 * del follaje metida adentro. Cada cara del tubo va de la sombra a la luz según mira al frente (el paseo).
 */
function socket(R, notch, foliageTop, core, lit, shade) {
  const sides = 20, light = Math.PI * 0.72;
  const ring = (r, h) => rings(sides, (t) => polar(r, t * TAU, h));
  const inkAt = (i) => {
    const facing = 0.5 + 0.5 * Math.cos((i + 0.5) / sides * TAU - light);
    return facing > 0.5 ? mixInk(lit, core, (facing - 0.5) * 1.4) : mixInk(shade, lit, facing * 2);
  };
  const tube = (r0, z0, r1, z1, cap) => {
    const a = ring(r0, z0), b = ring(r1, z1);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      (R.glowPoly || R.poly)([a[i], a[j], b[j], b[i]], inkAt(i));
    }
    if (cap) (R.glowPoly || R.poly)(b, shade);
  };
  const bottom = foliageTop + 0.02, shoulder = notch - 0.2;
  tube(0.115, bottom, 0.125, bottom + 0.05, true);            // el aro de abajo
  tube(0.105, bottom, 0.145, shoulder, false);                // el cuerpo, más ancho arriba
  tube(0.145, shoulder, 0.1, shoulder + 0.06, true);          // el escalón
  tube(0.065, shoulder + 0.06, 0.065, notch + 0.3, true);     // el cuello, que entra en la estrella
}

function arch(R, item) {
  const half = item.widthM / 2, h = item.heightM, rise = Math.min(h * 0.44, half), base = h - rise;
  const point = (t) => [-Math.cos(t * Math.PI) * half, 0, base + Math.sin(t * Math.PI) * rise];
  const show = lighting();
  R.at(2, () => {
    for (const side of [-1, 1]) {
      const lit = show && lightBand(show.time, item.waveStart, side < 0 ? 0 : 1);
      R.box(side * half, 0, 0, 0.3, 0.61, 0.64, item.trim);
      R.line([[side * half, 0, 0.25], [side * half, 0, base]], 0.39, item.foliage[0]);
      for (let i = 1; i <= 4; i++) {
        R.glow([side * half, 0, base * i / 5], 0.14, lit ? show.color : colorAt(item.lights, i));
      }
    }
  });
  R.at(h, () => {
    R.line(rings(19, (_, i) => point(i / 18)), 0.45, item.foliage[0]);
    R.line(rings(19, (_, i) => {
      const [x, , z] = point(i / 18);
      return [x, -0.19, z - 0.09];
    }), 0.14, item.foliage.at(-1));
    bulbs(R, item, (t, i) => {
      const [x, , z] = point(t);
      return [x, i % 2 ? -0.22 : 0.22, z + (i % 3) * 0.11];
    }, 0.14);
    R.poly([[-0.8, -0.52, h + 0.2], [0, -0.13, h + 0.27], [0.83, -0.52, h + 0.2],
      [0.69, 0.45, h + 0.2], [0, 0.16, h + 0.27], [-0.69, 0.45, h + 0.2]], M.bow);
    R.glow([0, 0, h + 0.3], 0.24, item.trim);
  });
}

function bow(R, x, y, z, size) {
  for (const side of [-1, 1]) {
    const k = side * size;
    R.poly([[x, y, z], [x + k, y - size * 0.55, z], [x + k * 0.9, y + size * 0.38, z]], M.bow);
    R.line([[x, y, z], [x + k * 0.35, y + size * 0.9, z - size * 0.18]], size * 0.24, M.bow);
  }
  R.glow([x, y, z + 0.05], size * 0.16, M.star);
}

function forwardBow(R, x, y, z, size) {
  for (const side of [-1, 1]) {
    const k = side * size;
    R.poly([[x, y, z], [x + k, y, z + size * 0.42], [x + k * 0.82, y, z - size * 0.12]], M.bow);
    R.line([[x, y, z], [x + k * 0.28, y, z - size * 0.88]], size * 0.24, M.bow);
  }
  R.glow([x, y, z], size * 0.16, M.star);
}

function tunnel(R, item) {
  const { half, h, depth, point, bulb, path } = tunnelProfile(item), hoops = 5;
  const ground = (x, y) => W.groundZAt(x, y) + reliefAt(x, y);
  const origin = ground(item.x, item.y);
  const foot = (u, v) => {
    const [x, y] = R.P(u, v, 0);
    return [u, v, ground(x, y) - origin - 0.04];
  };
  R.at(h, () => {
    // El pulso llega por los dos cantos del adoquín y sube por los arcos.
    const show = lighting();
    if (show) for (let j = 0; j < 17; j++) {
      const power = lightBand(show.time + 0.24, item.waveStart, j/16);
      if (power) for (const side of [-1,1]) {
        const [x,y,z] = foot(...path(side, j / 16));
        R.glow([x,y,z+0.17],0.13 * power,show.color);
      }
    }
    const positions = rings(hoops, (_, i) => depth * (i / (hoops - 1) - 0.5));
    for (const y of positions) {
      const ribs = [foot(-half, y), ...rings(15, (_, i) => point(0.19 + 0.62 * i / 14, y)), foot(half, y)];
      R.line(ribs, 0.10, M.metal);
    }
    for (const t of [0.08, 0.25, 0.43, 0.57, 0.75, 0.92]) {
      R.line(positions.map((y, i) => point(t + (i % 2 ? 0.032 : -0.032), y)), 0.05, M.metal);
    }
    bulbs(R, item, bulb, 0.16);
    for (const y of [positions[0], positions.at(-1)]) {
      const trim = rings(13, (_, i) => point(0.35 + i * 0.025, y));
      R.line(trim, 0.3, item.foliage[0]);
      trim.forEach((p, i) => {
        const lit = show && lightBand(show.time, item.waveStart, 0.35 + i * 0.025);
        R.glow(p, 0.15, lit ? show.color : i % 3 ? item.lights[0] : M.bow);
      });
      // El lazo va por fuera de la guirnalda (0,15 m de radio y sus focos encima): a 0,14 m del eje quedaba
      // enterrado en el follaje. Se ata al frente, un poco bajo la cima, mirando hacia quien llega.
      const outward = Math.sign(y);
      forwardBow(R, 0, y + outward * 0.42, h - 0.1, 0.72);
    }
  });
}

function tankWreath(R, item) {
  const { radius, crown, band: bandPoint, pillar } = tankProfile(item);
  R.at(crown, () => {
    const torus = rings(72, t => polar(radius, t * TAU, crown));
    R.line([...torus, torus[0]], 0.84, item.foliage[0]);
    torus.forEach(([x, y, z], i) => {
      R.dot([x, y, z + 0.12], 0.52, colorAt(item.foliage, i));
      if (i % 6 === 0) R.dot(polar(radius + 0.48, i / 72 * TAU, crown + 0.13), 0.18, M.bow);
    });
    bow(R, 0, radius + 0.28, crown + 0.32, 1.35);
    const wire = rings(item.bulbs, t => wreathPoint(radius, crown, t));
    R.line([...wire, wire[0]], 0.042, M.villa.pine);
    bulbs(R, item, (_, i) => wire[i], 0.154);
    // El hilo del depósito y las bajantes de las cuatro pilastras son
    // independientes de la espiral que abraza la corona superior.
    const show = lighting();
    const color = (i,t) => show && lightBand(show.time,0,t) ? show.color : colorAt(item.lights,i);
    for (const height of tankBands) {
      const band = rings(72, t => bandPoint(height, t));
      const shut = band.map((p) => tankOpening(Math.atan2(p[1], p[0]), p[2], Math.hypot(p[0], p[1])));
      for (let i = 0; i < 72; i++) if (!shut[i] && !shut[(i + 1) % 72]) R.line([band[i], band[(i + 1) % 72]], 0.046, M.villa.pine);
      band.forEach((p,i)=>{ if (!shut[i]) R.glow(p,0.107,color(i,i/72)); });
    }
    for (const side of [-1,1]) for (const end of [-1,1]) {
      const line = Array.from({length:36},(_, i) => pillar(side, end, i));
      R.line(line,0.038,M.villa.pine);
      line.forEach((p,i)=>R.glow(p,0.103,color(i,i/36)));
    }
  });
}

function villaLamp(R) {
  const active = !!villa();
  const { pine, merlot, scarlet, ivory, gold } = M.villa;
  R.at(4.3, () => {
    R.box(0,0,-0.07,0.31,0.36,0.36,pine);
    R.box(0,0,0.3,3.65,0.145,0.145,pine);
    for (const z of [0.3, 3.41]) R.box(0,0,z,z+0.103,0.215,0.215,gold);
    R.box(0,0,3.54,3.63,0.58,0.58,merlot);
    R.glow([0, 0, 3.91], active ? 0.32 : 0.39, active ? LIGHTS.light.season.corner.color : ivory);
    R.box(0,0,4.17,4.28,0.68,0.68,scarlet);
    R.box(0,0,4.28,4.37,0.4,0.4,merlot);
    R.glow([0,0,4.39],0.08,gold);
    if (active) {
      const vine = Array.from({length:35},(_,i)=>[0.125*Math.cos(i*0.76),0.125*Math.sin(i*0.76),0.52+i*0.081]);
      R.line(vine,0.106,M.villa.garland);
      for(let j=1;j<vine.length;j+=4) R.glow(vine[j],0.071,j%8===1?gold:ivory);
      bow(R,0,0.14,3.22,0.36);
    }
  });
}

function garland(R, item) {
  const { pine, glint } = M.villa;
  const show = lighting(), palette = item.lights;
  R.at(item.heightM, () => {
    R.box(0,0,-0.12,0.23,0.23,0.23,pine);
    R.line([[0,0,0],[0,0,item.heightM-0.08]],0.103,pine);
    const lit = show && lightBand(show.time, item.waveStart, 0);
    R.glow([0,0,item.heightM],0.15,lit ? show.color : glint);
    if (item.last) return;
    const [x,y] = R.ground(item.dx,STRAND_M);
    const ground = (a,b) => W.groundZAt(a,b)+reliefAt(a,b);
    const delta = ground(x,y) - ground(item.x,item.y);
    const arc = rings(25, (_, i) => strandBulb(item, delta, i / 24));
    R.line(arc,0.06,pine);
    arc.slice(1,-1).forEach((p,i) => {
      const power = show && lightBand(show.time, item.waveStart, (i+1)/32);
      R.glow(p,0.091 + 0.06*(power||0),power ? show.color : colorAt(palette,i));
    });
  });
}

const recipes = {
  "villa-lamp": villaLamp,
  "villa-strand": garland,
  "villa-garden": gardenScene,
  "villa-bell": bell,
  "christmas-tree": christmasTree,
  "holiday-arch": arch,
  "light-tunnel": tunnel,
  "tank-wreath": tankWreath,
  nativity,
  "holy-family": holyFamily,
  "year-sign": yearSign,
  "park-speaker": parkSpeaker,
  "christmas-mail": mailbox,
  carousel: ride,
  "lantern-workshop": workshop,
  "gift-display": gifts,
};

export function isSeasonArch(item) {
  return item.kind === "holiday-arch" || item.kind === "light-tunnel";
}

// lo que mide un arco a lo largo del sendero: un túnel es hondo, un arco suelto es una lámina
const archDepthM = (item) => item.kind === "light-tunnel" ? Math.min(7.6, item.widthM * 0.82) : 1;

export function seasonArchTouchesCrown(item, crown, radius) {
  const c = Math.cos(item.angle), s = Math.sin(item.angle);
  const lift = parallaxOffset(state.cam, item.x, item.y, item.heightM, PX_PER_M);
  const crownHeight = (crown.hBase + crown.hTop) / 2;
  const dx = crown.x + (crown.lean?.dx || 0) + crown.lift.dx * crownHeight - item.x - lift.dx / 2;
  const dy = crown.y + (crown.lean?.dy || 0) + crown.lift.dy * crownHeight - item.y - lift.dy / 2;
  const halfWidth = item.widthM * PX_PER_M / 2 + Math.abs(lift.dx * c + lift.dy * s) / 2;
  const halfDepth = archDepthM(item) / 2 * PX_PER_M
    + Math.abs(lift.dy * c - lift.dx * s) / 2;
  const u = Math.max(0, Math.abs(dx * c + dy * s) - halfWidth);
  const v = Math.max(0, Math.abs(dy * c - dx * s) - halfDepth);
  const spread = radius + Math.hypot(crown.lift.dx, crown.lift.dy) * (crown.hTop - crown.hBase) / 2;
  return u * u + v * v <= spread * spread;
}

// El suelo del mapa recibe la proyección de los mismos sólidos que se levantan
// encima. En el paseo la luz de Three ya la calcula sobre el terreno y las piezas.
const silhouettes = new WeakMap();
const moving = new Set(["carousel", "villa-garden", "villa-bell", "christmas-mail"]);
export function drawSeasonShadows(view) {
  const sun = sunShadow(1);
  if (sun.alpha < 0.003) return;
  // Incluir las copas fuera del cuadro cuya sombra entra con el sol bajo.
  const pad = 18 * PX_PER_M + 36 * Math.hypot(sun.dx, sun.dy);
  const active = !!villa();
  for (const item of seasonFixtures(view, pad)) {
    fillRigShadow(ctx, mode => {
      const fixed = !moving.has(item.kind);
      const prev = fixed && silhouettes.get(item);
      if (prev && prev.infant === cribInfant(item) && prev.active === active &&
          Math.hypot(prev.dx - sun.dx, prev.dy - sun.dy) * item.heightM < 0.1) return prev;
      const R = makeRig(ctx, item.x, item.y, item.angle, PX_PER_M, state.cam, mode, M.shade);
      recipes[item.kind](R, item);
      R.flush();
      if (fixed) silhouettes.set(item, { dx: sun.dx, dy: sun.dy, infant: cribInfant(item), active, silhouette: R.silhouette });
      return R;
    });
  }
}

// LO QUE NO CAMBIA DE UN ADORNO SE ARMA UNA VEZ (follaje, postes, alambres) y sólo sus focos van cada cuadro: la villa entera
// rearmaba sus guirnaldas en cada uno. Sólo los que no miran a quien pasa ni al espectáculo más que con sus luces.
const QUIET = new Set(["villa-lamp", "villa-strand", "holiday-arch", "light-tunnel", "tank-wreath", "park-speaker", "year-sign"]);
const SOLID = ["line", "dot", "poly", "box", "obox", "ball", "wheel", "soft", "text", "panel"], GLOW = ["glow", "glowLine", "glowPoly"];
const only = (R, off) => { const Q = { ...R }; for (const k of off) if (Q[k]) Q[k] = () => {}; return Q; };
const quiet = new WeakMap();
const resident = (item) => W.tileResident(item.x, item.y) && (item.last || item.dx == null || W.tileResident(item.x + Math.cos(item.angle) * item.dx * PX_PER_M, item.y + Math.sin(item.angle) * item.dx * PX_PER_M));

// EL AÑO SE LEE DE LOS DOS LADOS: se voltea cuando la cámara pasa por su canto, que es cuando no se nota
const seenFromBehind = ({ x, y, angle }) => { const E = eye3d(); return !!E && (E.y - y) * Math.cos(angle) < (E.x - x) * Math.sin(angle); };

export function drawSeasonFixtures(fixtures) {
  const active = !!villa();
  for (const item of fixtures) {
    // montado en el carrusel, sólo se esconde el arco que se le mete a la cámara (`rideSight.js`)
    if (riding() && isSeasonArch(item) && blocksRide(box(item.x, item.y, item.angle, item.widthM * PX_PER_M / 2,
      archDepthM(item) * PX_PER_M / 2), 0.9 * PX_PER_M)) continue;
    queueOverLike({ x: item.x, y: item.y, paint() {
      const sink = sink3d();
      if ((item.kind === "nativity" || item.kind === "holy-family") && sink?.fixedRig) {
        if (W.tileResident(item.x, item.y)) {
          sink.fixedRig(`season:${item.season}:${item.id}`, item, PX_PER_M, recipes[item.kind]);
          placeNativityPeople(item, sink); // las figuras, personas de Tsuru: cada cuadro, junto al armado fijo
        }
        return;
      }
      if (item.kind === "carousel" && sink?.fixedRig) {
        if (!W.tileResident(item.x, item.y)) return;
        sink.fixedRig(`season:${item.season}:${item.id}`, item, PX_PER_M, pavilion);
      }
      const angle = item.angle + (item.kind === "year-sign" && seenFromBehind(item) ? Math.PI : 0);
      const R = makeRig(ctx, item.x, item.y, angle, PX_PER_M, state.cam, "cam", M.shade, item.heightM + 0.5);
      if (QUIET.has(item.kind) && sink?.fixedRig && resident(item)) {
        let place = quiet.get(item);
        if (place?.active !== active || place.angle !== angle) quiet.set(item, place = { x: item.x, y: item.y, angle, active });
        sink.fixedRig(`season:${item.season}:${item.id}`, place, PX_PER_M, (Q) => recipes[item.kind](only(Q, GLOW), item));
        recipes[item.kind](only(R, SOLID), item);
      } else recipes[item.kind](R, item);
      R.flush();
    } }, item.kind === "tank-wreath");
  }
}

const terrain = (x, y) => W.groundZAt(x, y) + reliefAt(x, y);
registerLampSource((view, pad) => {
  const pack = villa(), items = seasonFixtures(view, pad);
  for (const p of pack?.plantLights || []) {
    if (p.x > view.x0 - pad && p.x < view.x1 + pad && p.y > view.y0 - pad && p.y < view.y1 + pad) items.push(p);
  }
  return seasonLights(items, !!pack, lighting(), terrain);
});
