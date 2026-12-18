// Una receta del catálogo alimenta el mismo aparejo en Canvas y Three.js.
import { lightBand, wreathPoint } from "../../domain/villaLights.js";
import { lighting } from "../../game/villa.js";
import { gardenScene, bell } from "./villaGardens.js";
import { mailbox, pavilion, ride, workshop, gifts } from "./villa.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { seasonFixtures, villa } from "../../content/seasons.js";
import { PX_PER_M } from "../../domain/units.js";
import { reliefAt } from "../centroRelief.js";
import { WORLD2D as W } from "../../world2d/index.js";
import { state } from "../../game/state.js";
import { ctx } from "./gfx.js";
import { parallaxOffset } from "./depth.js";
import { makeRig } from "./rig3d.js";
import { queueOverLike } from "./bodies.js";
import { registerLampSource } from "./nightlights.js";
import { nativity, parkSpeaker, placeNativityPeople } from "./nativity.js";
import { sink3d } from "../sink3d.js";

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
  const show = lighting();
  for (let i = 0; i < item.bulbs; i++) {
    const t = i / Math.max(1, item.bulbs - 1);
    const power = show && lightBand(show.time, item.waveStart, t);
    R.glow(locate(t, i), radius * (1 + 0.65 * (power || 0)), power ? show.color : colorAt(item.lights, i));
  }
}

function starOutline(radius, at, points = 5) {
  return rings(2 * points + 1, (_, i) => {
    const a = i * Math.PI / points, r = radius * (i % 2 ? 0.47 : 1);
    return at(Math.sin(a) * r, Math.cos(a) * r);
  });
}

function christmasTree(R, item) {
  const h = item.heightM, r = item.widthM / 2;
  // el follaje termina en `tip`; encima va la pirámide dorada y sobre su punta la estrella, cuyo tope es el alto
  const base = h * 0.075, tip = h * 0.84;
  const radius = (z) => r * Math.max(0.075, 1 - (z - base) / (tip - base));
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
  // LA PUNTA DEL ÁRBOL, como un adorno de verdad: el follaje cierra en una punta (antes quedaba cortado en un disco) y
  // esa punta entra en un casquillo dorado, un tubo un poco más ancho abajo, con un collar arriba; la estrella se
  // apoya en él por el ángulo de abajo, entre sus dos puntas bajas: casquillo y estrella, uno encima del otro.
  const topperRadius = h * 0.072, topperZ = h - topperRadius, apex = topperZ - topperRadius * 0.47;
  const rim = lower;
  R.at(tip, () => band(R, rim, rings(24, () => [0, 0, tip + 0.4]), item.foliage));
  R.at(tip + 0.5, () => {
    const foot = tip + 0.2, sides = 16, ring = (r, z) => rings(sides, (t) => polar(r, t * TAU, z));
    const low = ring(0.15, foot), high = ring(0.1, apex - 0.06);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      R.poly([low[i], low[j], high[j], high[i]], i % 2 ? M.starShade : M.star);
    }
    const collarLow = ring(0.135, apex - 0.08), collarHigh = ring(0.135, apex + 0.02);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      R.poly([collarLow[i], collarLow[j], collarHigh[j], collarHigh[i]], M.starShade);
    }
    R.poly(collarHigh, M.star);
  });
  R.at(h, () => {
    // Las espirales intercaladas dejan focos desde la copa hasta el pie.
    bulbs(R, item, (t, i) => {
      const z = base + (tip - base) * Math.pow(t, 1.42);
      return polar(radius(z) + 0.07, t * TAU * 15.25 + (i % 2) * Math.PI, z);
    }, 0.13);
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
    topper(R, topperRadius, topperZ, pulse ? show.color : null, pulse || 0);
  });
}

// Una tinta más oscura del mismo tono (la cara en sombra de una tinta que no está en el registro: la del encendido).
const shadeOf = (hex, k) => "#" + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * k)
  .toString(16).padStart(2, "0")).join("");

/**
 * LA ESTRELLA DE LA PUNTA: dos estrellas de alambre iluminado cruzadas y una tercera acostada en medio. Cada alambre
 * es una banda con su grueso y, pegado a su borde de afuera y al de adentro, un filete oscuro de 2 cm (`starEdge`):
 * se calcula del mismo contorno, así sigue cada punta y cada ángulo sin despegarse. Cada estrella va un poco más
 * tenue que la anterior (`tones`), así se lee cuál va delante. `pulse`: cuánto la alcanza la ola del encendido.
 */
function topper(R, radius, z, color, pulse) {
  const ink = color || M.star, tones = [0.92, 0.8, 0.7];
  const half = (0.17 + 0.095 * pulse) / 2, edge = 0.02, thick = 0.035;
  // el contorno corrido `d` hacia afuera (negativo: hacia adentro). En una estrella regular la bisectriz de cada
  // vértice es radial: la punta (36°) se corre 3,24·d y el ángulo de adentro 1,24·d, y eso es el corrimiento exacto
  const outline = (scale, d, at, depth) => rings(10, (_, i) => {
    const a = i * Math.PI / 5, r0 = radius * scale * (i % 2 ? 0.47 : 1) + d * (i % 2 ? 1.24 : 3.24);
    return at(Math.sin(a) * r0, Math.cos(a) * r0, depth);
  });
  const ribbon = (A, B, tint, glow) => {
    for (let i = 0; i < 10; i++) {
      const j = (i + 1) % 10;
      (glow ? R.glowPoly || R.poly : R.poly)([A[i], A[j], B[j], B[i]], tint);
    }
  };
  const star = (at, scale, tone, edged) => {
    const lit = shadeOf(ink, tone), o = half + (edged ? edge : 0);
    for (const depth of [-thick, thick]) {
      ribbon(outline(scale, -half, at, depth), outline(scale, half, at, depth), lit, true);
      if (!edged) continue;
      ribbon(outline(scale, half, at, depth), outline(scale, o, at, depth), M.starEdge);
      ribbon(outline(scale, -o, at, depth), outline(scale, -half, at, depth), M.starEdge);
    }
    // los cantos de la banda brillan como el alambre: oscuros, de lado se veían como un filete ancho
    for (const d of [o, -o]) ribbon(outline(scale, d, at, -thick), outline(scale, d, at, thick), lit, true);
    return { path: outline(scale, 0, at, 0), lit };
  };
  for (const [k, a] of [[0, 0], [1, Math.PI / 2]]) {
    const ca = Math.cos(a), sa = Math.sin(a);
    const { path, lit } = star((u, v, d) => [u * ca - d * sa, u * sa + d * ca, z + v], 1, tones[k], true);
    for (let i = 0; i < 10; i += 2) R.glowLine([path[i], [0, 0, z], path[(i + 4) % 10]], 0.11, shadeOf(lit, 0.88));
  }
  // la acostada se ve casi siempre de canto: sin filete, que la cruzaría como una raya
  star((u, v, d) => [u, v, z + d], 0.8, tones[2], false);
  if (pulse) R.glow([0, 0, z], pulse * radius * 0.23, ink);
}

function arch(R, item) {
  const half = item.widthM / 2, h = item.heightM, rise = Math.min(h * 0.44, half), base = h - rise;
  const point = (t) => [-Math.cos(t * Math.PI) * half, 0, base + Math.sin(t * Math.PI) * rise];
  R.at(2, () => {
    for (const side of [-1, 1]) {
      R.box(side * half, 0, 0, 0.3, 0.61, 0.64, item.trim);
      R.line([[side * half, 0, 0.25], [side * half, 0, base]], 0.39, item.foliage[0]);
      for (let i = 1; i <= 4; i++) {
        R.glow([side * half, 0, base * i / 5], 0.14, colorAt(item.lights, i));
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
  const half = item.widthM / 2, h = item.heightM, depth = Math.min(7.6, item.widthM * 0.82);
  const rise = Math.min(half, h * 0.43), shoulder = h - rise, hoops = 5;
  const ground = (x, y) => W.groundZAt(x, y) + reliefAt(x, y);
  const origin = ground(item.x, item.y);
  const foot = (u, v) => {
    const [x, y] = R.P(u, v, 0);
    return [u, v, ground(x, y) - origin - 0.04];
  };
  const point = (t, y) => {
    if (t < 0.19) return [-half, y, 0.16 + (shoulder - 0.16) * t / 0.19];
    if (t > 0.81) return [half, y, 0.16 + (shoulder - 0.16) * (1 - t) / 0.19];
    const a = Math.PI * (t - 0.19) / 0.62;
    return [-half * Math.cos(a), y, shoulder + rise * Math.sin(a)];
  };
  R.at(h, () => {
    // El pulso llega por los dos cantos del adoquín y sube por los arcos.
    const show = lighting();
    if (show) for (let j = 0; j < 17; j++) {
      const power = lightBand(show.time + 0.24, item.waveStart, j/16);
      if (power) for (const side of [-1,1]) {
        const [x,y,z] = foot(side * half * 0.69, (item.reverse ? -1 : 1) * (j/16 - 0.5) * (depth + 5));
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
    bulbs(R, item, (t, i) => {
      const strip = Math.floor(t * 9.99), y = depth * (t * 9.99 % 1 - 0.5);
      const [x, , z] = point((strip + 0.5) / 10 + 0.032 * Math.cos(y * 2 + i * 0.28), y);
      return [x, y, z + 0.12];
    }, 0.16);
    for (const y of [positions[0], positions.at(-1)]) {
      const trim = rings(13, (_, i) => point(0.35 + i * 0.025, y));
      R.line(trim, 0.3, item.foliage[0]);
      trim.forEach((p, i) => R.glow(p, 0.15, i % 3 ? item.lights[0] : M.bow));
      // El lazo va por fuera de la guirnalda (0,15 m de radio y sus focos encima): a 0,14 m del eje quedaba
      // enterrado en el follaje. Se ata al frente, un poco bajo la cima, mirando hacia quien llega.
      const outward = Math.sign(y);
      forwardBow(R, 0, y + outward * 0.42, h - 0.1, 0.72);
    }
  });
}

function tankWreath(R, item) {
  const r = item.widthM / 2, h = item.heightM;
  const crown = h * 0.863;
  R.at(crown, () => {
    const radius = r + 0.52;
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
    for (const height of [11.78,14.2,16.22]) {
      const band = rings(72,(t,i)=>polar(r+0.32,TAU*t,height-0.36*Math.sin(t*TAU*6)**2));
      R.line([...band,band[0]],0.046,M.villa.pine);
      band.forEach((p,i)=>R.glow(p,0.107,color(i,i/72)));
    }
    for (const side of [-1,1]) for (const end of [-1,1]) {
      const line = Array.from({length:36},(_,i)=>[side*4.59,end*4.59,0.45+i*0.317]);
      R.line(line,0.038,M.villa.pine);
      line.forEach((p,i)=>R.glow(p,0.103,color(i,i/36)));
    }
  });
}

function villaLamp(R) {
  const { pine, merlot, scarlet, ivory, gold } = M.villa;
  R.at(4.3, () => {
    R.box(0,0,-0.07,0.31,0.36,0.36,pine);
    R.box(0,0,0.3,3.65,0.145,0.145,pine);
    for (const z of [0.3, 3.41]) R.box(0,0,z,z+0.103,0.215,0.215,gold);
    R.box(0,0,3.54,3.63,0.58,0.58,merlot);
    R.glow([0,0,3.91],0.39,ivory);
    R.box(0,0,4.17,4.28,0.68,0.68,scarlet);
    R.box(0,0,4.28,4.37,0.4,0.4,merlot);
    R.glow([0,0,4.39],0.08,gold);
    if (villa()) {
      const vine = Array.from({length:35},(_,i)=>[0.125*Math.cos(i*0.76),0.125*Math.sin(i*0.76),0.52+i*0.081]);
      R.line(vine,0.106,M.villa.garland);
      for(let j=1;j<vine.length;j+=4) R.glow(vine[j],0.071,j%8===1?gold:ivory);
      bow(R,0,0.14,3.22,0.36);
    }
  });
}

function garland(R, item) {
  const { pine, gold, ivory, glint, teal } = M.villa;
  const show = lighting(), palette = [glint, ivory, gold, ivory, teal];
  R.at(item.heightM, () => {
    R.box(0,0,-0.12,0.23,0.23,0.23,pine);
    R.line([[0,0,0],[0,0,item.heightM-0.08]],0.103,pine);
    const lit = show && show.time >= item.waveStart;
    R.glow([0,0,item.heightM],0.15,lit ? show.color : glint);
    if (item.last) return;
    const [x,y] = R.ground(item.dx,5);
    const ground = (a,b) => W.groundZAt(a,b)+reliefAt(a,b);
    const delta = ground(x,y) - ground(item.x,item.y);
    const arc = rings(13, (_, i) => {
      const t = i / 12;
      return [item.dx*t,5*t,item.heightM-0.1+delta*t-0.84*Math.sin(Math.PI*t)];
    });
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
  "park-speaker": parkSpeaker,
  "christmas-mail": mailbox,
  carousel: ride,
  "lantern-workshop": workshop,
  "gift-display": gifts,
};

export function isSeasonArch(item) {
  return item.kind === "holiday-arch" || item.kind === "light-tunnel";
}

export function seasonArchTouchesCrown(item, crown, radius) {
  const c = Math.cos(item.angle), s = Math.sin(item.angle);
  const lift = parallaxOffset(state.cam, item.x, item.y, item.heightM, PX_PER_M);
  const crownHeight = (crown.hBase + crown.hTop) / 2;
  const dx = crown.x + (crown.lean?.dx || 0) + crown.lift.dx * crownHeight - item.x - lift.dx / 2;
  const dy = crown.y + (crown.lean?.dy || 0) + crown.lift.dy * crownHeight - item.y - lift.dy / 2;
  const halfWidth = item.widthM * PX_PER_M / 2 + Math.abs(lift.dx * c + lift.dy * s) / 2;
  const halfDepth = (item.kind === "light-tunnel" ? Math.min(7.6, item.widthM * 0.82) / 2 : 0.5) * PX_PER_M
    + Math.abs(lift.dy * c - lift.dx * s) / 2;
  const u = Math.max(0, Math.abs(dx * c + dy * s) - halfWidth);
  const v = Math.max(0, Math.abs(dy * c - dx * s) - halfDepth);
  const spread = radius + Math.hypot(crown.lift.dx, crown.lift.dy) * (crown.hTop - crown.hBase) / 2;
  return u * u + v * v <= spread * spread;
}

export function drawSeasonFixtures(fixtures) {
  for (const item of fixtures) {
    if (state.parkWalk?.visit?.ride && isSeasonArch(item)) {
      const center = state.parkWalk.visit.center;
      if (center && Math.hypot(item.x - center.x, item.y - center.y) < 17 * PX_PER_M) continue;
    }
    queueOverLike({ x: item.x, y: item.y, paint() {
      const sink = sink3d();
      if (item.kind === "nativity" && sink?.fixedRig) {
        if (W.tileResident(item.x, item.y)) {
          sink.fixedRig(`season:${item.season}:${item.id}`, item, PX_PER_M, nativity);
          placeNativityPeople(item, sink); // las figuras, personas de Tsuru: cada cuadro, junto al armado fijo
        }
        return;
      }
      if (item.kind === "carousel" && sink?.fixedRig) {
        if (!W.tileResident(item.x, item.y)) return;
        sink.fixedRig(`season:${item.season}:${item.id}`, item, PX_PER_M, pavilion);
      }
      const R = makeRig(ctx, item.x, item.y, item.angle, PX_PER_M, state.cam, "cam", M.shade, item.heightM + 0.5);
      recipes[item.kind](R, item);
      R.flush();
    } }, item.kind === "tank-wreath");
  }
}

registerLampSource((view, pad) => seasonFixtures(view, pad)
  .filter((item) => item.kind !== "park-speaker")
  .map((item) => ({
    x: item.x, y: item.y, type: "warm",
    r: item.kind === "light-tunnel" || item.kind === "nativity" ? item.widthM * PX_PER_M * 0.85 : 26,
    intensity: item.kind === "christmas-tree" || item.kind === "nativity" ? 0.34 : 0.18,
  })));
