// El catálogo se proyecta una vez por adorno. Cada muestra representa un
// tramo de cable, no un foco dirigido al centro de la atracción.
import LIGHTS from "../assets/lights.json" with { type: "json" };
import MATERIALS from "../assets/materials.json" with { type: "json" };
import { NATIVITY, figureSpace, nativityEntryFront, nativityEntryHeight, nativityHeight, nativityRoof } from "../domain/nativity.js";
import { PX_PER_M } from "../domain/units.js";
import { STRAND_M, lightBand, strandBulb, tankBands, tankProfile, treeProfile, tunnelProfile, wreathPoint } from "../domain/villaLights.js";
import { hexRgb } from "./lightModel.js";

const L = LIGHTS.light.season, M = MATERIALS.seasons;
const layouts = new WeakMap(), white = hexRgb(L.corner.color);
const lerp = (a, b, t) => a + (b - a) * t;

function manger(add, ground) {
  const { upper, lower, stair, ramps, entry } = NATIVITY;
  const { star, curtain, eave, ridge, canopy, lip } = nativityRoof;
  add(star, L.star, M.nativity.light);
  for (let i = -2; i <= 2; i++) {
    const u = canopy * i / 2;
    if (i) add([u, lip + 0.224, lerp(ridge, eave, Math.abs(i) / 2)], L.small, M.nativity.light);
    add([i * 1.8, lip, eave], L.strand, M.nativity.cream);
  }
  for (let j = -9; j <= 9; j += 3) add(curtain(j), L.strand, M.nativity.cream);
  // Las figuras se dibujan aparte del techo. El Niño conserva sus propias
  // luces, que solo se encienden cuando aparece en la cuna.
  for (const f of NATIVITY.figures) {
    const look = M.nativity.people[f.role];
    if (!look) continue;
    const at = figureSpace(f, f.base ?? nativityHeight(f.u, f.v, 0));
    if (look.halo) add(at(0, -0.05, 1.055), L.strand, M.nativity.light);
    if (look.crown) add(at(0, 0, 0.96), L.small, M.nativity.light);
    if (look.giftStyle) add(at(0, 0.162, 0.658), L.small, look.giftStyle.glow);
  }

  // Los descansos, las dos rampas y la entrada no comparten una altura.
  function rail([u, v], [x, y], floor) {
    const n = Math.ceil(Math.hypot(x - u, y - v) / 2.5);
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n, z = floor(t);
      add([lerp(u, x, t), lerp(v, y, t), z + 0.9], L.small, M.nativity.light, undefined, z);
    }
  }
  for (const deck of [upper, lower]) {
    for (const [a, b] of deck.rails) rail(a, b, () => deck.height);
  }
  for (const path of [...ramps, stair]) for (const u of [path.left, path.right]) {
    rail([u, path.back], [u, path.front], t => lerp(upper.height, lower.height, t));
  }
  const end = ground(0, entry.front);
  for (const u of [entry.left, entry.right]) {
    const front = nativityEntryFront(u);
    rail([u, entry.back], [u, front], t => nativityEntryHeight(u, lerp(entry.back, front, t), end));
  }
  for (let i = 1; i < stair.count; i += 2) {
    const z = lerp(upper.height, lower.height, i / stair.count);
    add([0, lerp(stair.back, stair.front, (i + 1) / stair.count) - 0.02, z], L.strand, M.nativity.light, undefined, z);
  }
}

function layout(item, baseM, terrain) {
  const c = Math.cos(item.angle) * PX_PER_M, s = Math.sin(item.angle) * PX_PER_M;
  const ground = (u, v) => terrain(item.x + u * c - v * s, item.y + u * s + v * c) - baseM;
  const points = [];
  const add = ([u, v, heightM], profile, color, phase, floorM = 0) => {
    const lamp = {
      x: item.x + u * c - v * s, y: item.y + u * s + v * c, baseM, heightM, floorM,
      decor: true, r: profile.radiusM * PX_PER_M, intensity: profile.intensity, rgb: hexRgb(color),
    };
    points.push({ lamp, phase, path: profile === L.path });
  };
  const { kind, heightM: h, lights, bulbs } = item, r = item.widthM / 2;
  const ink = i => lights[i % lights.length];
  const sample = (stride, locate, profile) => {
    for (let i = 0; i < bulbs; i += stride) {
      const t = i / Math.max(1, bulbs - 1);
      add(locate(t, i), profile, ink(i), t);
    }
  };
  switch (kind) {
    case "nativity":
      manger(add, ground);
      break;
    case "holy-family":
      // la tarima del Faro: un baño cálido de frente, que les alumbra la cara, y otro a cada lado
      for (const side of [-1, 1]) add([side * 2.6, 4.2, 4.6], L.family, M.nativity.light);
      add([0, -3, 3.6], L.star, M.nativity.cream);
      break;
    case "year-sign":
      // el año en luces: un baño dorado de frente, que les alumbra la cara a los de la foto
      for (const side of [-1, 1]) add([side * 2.4, 2.6, 2.6], L.family, lights[0]);
      break;
    case "christmas-tree": {
      const { bulb, topperZ } = treeProfile(item);
      sample(5, bulb, L.strand);
      add([0, 0, topperZ], L.star, M.star, 1);
      break;
    }
    case "light-tunnel": {
      const { bulb, path } = tunnelProfile(item);
      sample(3, bulb, L.tunnel);
      for (const side of [-1, 1]) for (let i = 0; i <= 16; i += 4) {
        const [u, v] = path(side, i / 16), z = ground(u, v);
        add([u, v, z + 0.13], L.path, M.villa.light, i / 16, z);
      }
      break;
    }
    case "holiday-arch": {
      const rise = Math.min(h * 0.44, r), base = h - rise;
      for (const side of [-1, 1]) for (const i of [1, 3]) add([side * r, 0, base * i / 5], L.strand, ink(i), side < 0 ? 0 : 1);
      sample(4, t => [-r * Math.cos(t * Math.PI), 0, base + rise * Math.sin(t * Math.PI)], L.strand);
      break;
    }
    case "tank-wreath": {
      const { radius, crown, band, pillar } = tankProfile(item);
      sample(5, (_, i) => wreathPoint(radius, crown, i / bulbs), L.strand);
      for (const height of tankBands) for (let i = 0; i < 72; i += 6) {
        add(band(height, i / 72), L.strand, ink(i), i / 72);
      }
      for (const side of [-1, 1]) for (const end of [-1, 1]) for (let i = 2; i < 36; i += 9) {
        add(pillar(side, end, i), L.strand, ink(i), i / 36);
      }
      break;
    }
    case "villa-strand": {
      // A 5,45 m de altura, cada grupo debe alcanzar también el eje del pasillo.
      add([0, 0, h], L.avenue, ink(0), 0);
      if (item.last) break;
      const delta = ground(item.dx, STRAND_M);
      for (const i of [3, 9, 12, 15, 21]) {
        const p = strandBulb(item, delta, i / 24);
        add(p, L.avenue, ink(i / 3), i / 32, ground(p[0], p[1]));
      }
      break;
    }
    case "villa-garden":
      add([0, 0.72, 0.2], L.strand, M.villa.light, 0);
      break;
    case "villa-bell":
      for (const x of [-0.55, 0.55]) add([x, 0.115, 1.5], L.strand, M.villa.glint, 0);
      add([0, 0, 3.45], L.small, M.villa.glint, 0);
      break;
    case "tree-lights":
    case "palm-lights":
      add([0, 0, 1.2], L.small, ink(0));
      for (let i = 0; i < 4; i++) {
        const a = Math.PI * i / 2;
        add([r * 0.7 * Math.cos(a), r * 0.7 * Math.sin(a), h * 0.7], L.strand, ink(i + 1));
      }
      break;
    case "carousel":
      for (let i = 0; i < 12; i++) {
        const a = Math.PI * i / 6;
        add([r * Math.cos(a), r * Math.sin(a), 4.9], L.strand, M.villa.light);
      }
      break;
    case "lantern-workshop":
      for (const x of [-1, 1]) add([x, 0.91, 2.78], L.strand, M.villa.light);
      break;
    case "christmas-mail":
    case "gift-display":
      add([0, 0.4, 1.2], L.strand, M.villa.light);
      break;
  }
  return { baseM, points };
}

// Conservar la identidad de las fuentes mientras el color no cambie. Así
// el mapa 3D no se vuelve a calcular al mover la cámara o variar la noche.
export function seasonLights(items, active, show, terrain) {
  const out = [], wave = show && hexRgb(show.color);
  for (const item of items) {
    if (item.kind === "villa-lamp") {
      out.push({ x: item.x, y: item.y, type: "warm", heightM: item.heightM,
        intensity: active ? L.corner.intensity : 1, rgb: active ? white : undefined });
      continue;
    }
    if (item.kind === "park-speaker") continue;
    const baseM = terrain(item.x, item.y);
    let group = layouts.get(item);
    if (!group || group.baseM !== baseM || group.inks !== item.lights) {
      group = layout(item, baseM, terrain);
      group.inks = item.lights;
      layouts.set(item, group);
    }
    const start = item.kind === "villa-bell" || item.kind === "villa-garden" ? 0 : item.waveStart;
    for (const p of group.points) {
      const { lamp, phase, path } = p;
      const power = wave && phase != null ? lightBand(show.time + (path ? 0.24 : 0), start, phase) : 0;
      if (!power) {
        if (!path) out.push(lamp);
        continue;
      }
      if (p.power !== power || p.color !== show.color) {
        p.power = power;
        p.color = show.color;
        p.lit = { ...lamp, rgb: path ? wave : lamp.rgb.map((v, i) => lerp(v, wave[i], power)),
          intensity: lamp.intensity * lerp(path ? 0 : 1, L.waveBoost, power) };
      }
      out.push(p.lit);
    }
  }
  return out;
}
