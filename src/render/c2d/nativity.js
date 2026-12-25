import LIGHTS from "../../assets/lights.json" with { type: "json" };
import { emitLight } from "./nightlights.js";
import { hexRgb } from "../lightModel.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { animalCells } from "./voxelAnimal.js";
import { WORLD2D as W } from "../../world2d/index.js";
import { NATIVITY, nativityRoof, figureSpace, curtainTop, nativityEntryFront, nativityEntryHeight, nativityHeight } from "../../domain/nativity.js";
import { reliefAt } from "../centroRelief.js";
import AVATARS from "../../assets/avatars.json" with { type: "json" };
import { normalizeAvatar, statureOf } from "../../avatar/index.js";
import { nativityProfile } from "../../avatar/costumes.js";
import { modelFor } from "../../avatar/models.js";
import { paintAvatarSprite } from "./avatar2d.js";
import { manger, mangerChild } from "./manger.js";
import { cribInfant } from "../../game/nativityShow.js";
import SIM from "../../content/simulation.json" with { type: "json" };
import { sink3d } from "../sink3d.js";
import { PX_PER_M } from "../../domain/units.js";

const INK = MATERIALS.seasons.nativity;
const { gold: GOLD, light: LIGHT, cream: CREAM, wood: WOOD, people, animals } = INK;
const tau = Math.PI * 2;
const along = (a, b, t) => a + (b - a) * t;

function star(R, u, v, z, radius, ink = LIGHT) {
  const outline = Array.from({ length: 11 }, (_, i) => {
    const a = i * Math.PI / 5, d = radius * (i % 2 ? 0.43 : 1);
    return [u + Math.sin(a) * d, v, z + Math.cos(a) * d];
  });
  R.glowLine(outline, radius * 0.085, ink);
  for (let i = 0; i < 10; i += 2) R.glowLine([[u, v, z], outline[i]], radius * 0.042, CREAM);
}

function plank(R, left, right, back, front, z0, z1, top, side = WOOD) {
  R.box((left + right) / 2, (back + front) / 2, z0, z1, right - left, front - back, { top, side });
}

// La nariz iluminada se orienta hacia el extremo de menor altura.
export function litStep(R, left, right, back, front, base, top, wood) {
  plank(R, left, right, Math.min(back,front), Math.max(back,front), base, top, wood);
  const edge = front + 0.02 * Math.sign(back-front);
  R.glowLine([[left + 0.16, edge, top], [right - 0.16, edge, top]], 0.045, LIGHT);
}

export function rail(R, from, to, item, count, heightAt = null) {
  const at = (t, lift = 0) => {
    const v = along(from[1], to[1], t), z = heightAt ? heightAt(v, t) : along(from[2], to[2], t);
    return [along(from[0], to[0], t), v, z + lift];
  };
  const segments = heightAt ? count * 2 : 1;
  const line = (z) => Array.from({ length: segments + 1 }, (_, i) => at(i / segments, z));
  R.line(line(0.91), 0.12, item.trim);
  R.line(line(0.43), 0.075, item.foliage[1]);
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    R.line([at(t), at(t, 0.94)], 0.16, item.foliage[0]);
    R.glow(at(t, 0.98), 0.09, item.lights[i % item.lights.length]);
    if (i < count) R.glow(at((i + 0.5) / count, 0.65), 0.071, item.lights[1]);
  }
}

function clipPlank(outline, line, sign) {
  return outline.flatMap((point, i) => {
    const previous = outline[(i + outline.length - 1) % outline.length];
    const inside = (point[0] - line) * sign >= 0;
    const previousInside = (previous[0] - line) * sign >= 0;
    const retained = inside ? [point] : [];
    if (inside === previousInside) return retained;
    const crossed = (line - previous[0]) / (point[0] - previous[0]);
    return [[line, along(previous[1], point[1], crossed)], ...retained];
  });
}

function deck(R, section, item, ground) {
  const { outline, edges, rails, height } = section;
  const left = Math.min(...outline.map(([u]) => u)), right = Math.max(...outline.map(([u]) => u));
  const atHeight = ([u, v]) => [u, v, height];
  const foot = ([u, v]) => [u, v, Math.min(-0.12, ground(u, v) - 0.08)];
  R.at(height, () => {
    for (const [a, b] of edges) R.poly([foot(a), foot(b), atHeight(b), atHeight(a)], WOOD);
    for (let start = left, i = 0; start < right - 0.01; start += 0.65, i++) {
      const boards = clipPlank(clipPlank(outline, start, 1), start + 0.65, -1);
      if (boards.length >= 3) R.poly(boards.map(atHeight), item.foliage[i % 2 + 1]);
    }
  });
  R.at(height + 0.91, () => {
    for (const [a, b] of rails) {
      const length = Math.hypot(a[0] - b[0], a[1] - b[1]);
      rail(R, atHeight(a), atHeight(b), item, Math.ceil(length / 1.85));
    }
  });
}

function slopingWalk(R, section, rearZ, frontZ, item, heightAt = null, frontAt = () => section.front) {
  const { left, right, back } = section;
  const at = (u, t) => {
    const v = along(back, frontAt(u), t);
    return [u, v, heightAt ? heightAt(u, v) : along(rearZ, frontZ, t)];
  };
  R.at(Math.max(rearZ, frontZ), () => {
    const steps = 14;
    for (let i = 0; i < steps; i++) {
      const v = i / steps, next = (i + 1) / steps;
      R.poly([at(left, v), at(right, v), at(right, next), at(left, next)], item.foliage[i % 3 ? 2 : 1]);
      for (const u of [left, right]) {
        const a = at(u, v), b = at(u, next);
        R.poly([a, b, [b[0], b[1], b[2] - 0.18], [a[0], a[1], a[2] - 0.18]], item.foliage[0]);
      }
    }
    for (const u of [left, right]) rail(R, at(u, 0), at(u, 1), item, 4, heightAt && ((v) => heightAt(u, v)));
  });
}

function walkways(R, item) {
  const { upper, lower, stair, ramps, entry } = NATIVITY;
  const ground = (p) => W.groundZAt(...p) + reliefAt(...p);
  const base = ground([item.x, item.y]);
  const localGround = (u, v) => ground(R.P(u, v, 0)) - base;
  const end = localGround(0, entry.front);
  deck(R, lower, item, localGround);
  deck(R, upper, item, localGround);
  for (const ramp of ramps) slopingWalk(R, ramp, upper.height, lower.height, item);
  slopingWalk(R, entry, lower.height, end + entry.lip, item, (u, v) => nativityEntryHeight(u, v, end), nativityEntryFront);
  const nose = [entry.left, entry.right].map((u) => [u, nativityEntryFront(u), end + entry.lip]);
  R.at(end + entry.lip, () => R.line(nose, 0.045, item.trim));
  for (let i = 0; i < stair.count; i++) {
    const top = along(upper.height, lower.height, i / stair.count);
    const back = along(stair.back, stair.front, i / stair.count);
    const front = along(stair.back, stair.front, (i + 1) / stair.count);
    R.at(top, () => {
      litStep(R, stair.left, stair.right, back, front, 0, top, item.foliage[2]);
    });
  }
  R.at(upper.height + 0.88, () => {
    for (const u of [stair.left, stair.right]) rail(R, [u, stair.back, upper.height], [u, stair.front, lower.height], item, 4);
  });
}

function stable(R, item) {
  const { shelter, upper } = NATIVITY, [back, front] = shelter.postV;
  const { ridge, eave, canopy, lip } = nativityRoof;
  R.at(eave - 1, () => {
    for (const u of [-shelter.postU, shelter.postU]) {
      for (const v of shelter.postV) {
        R.box(u, v, upper.height, eave, 0.57, 0.56, item.foliage[0]);
        for (const z of [upper.height + 0.22, eave - 0.35]) {
          R.box(u, v, z, z + 0.12, 0.63, 0.62, item.trim);
        }
      }
      R.line([[u, back, eave], [u, front, eave]], 0.4, item.foliage[0]);
      R.line([[u, front, eave - 1.45], [u * 0.69, front, eave]], 0.24, item.foliage[2]);
    }
    for (let u = -4.23, i = 0; u <= 4.3; u += 0.51, i++) {
      R.box(u, back, upper.height, eave, 0.47, 0.13, item.foliage[i % 3]);
    }
    for (const z of [upper.height + 1.35, eave - 1.3]) {
      R.line([[-shelter.postU, back + 0.12, z], [shelter.postU, back + 0.12, z]], 0.23, item.foliage[0]);
    }
  });
  R.at(ridge, () => {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 11; i++) {
        const v = along(back - 0.65, front + 0.65, i / 11);
        const next = along(back - 0.65, front + 0.65, (i + 1) / 11);
        R.poly([[0, v, ridge], [0, next, ridge], [side * canopy, next, eave], [side * canopy, v, eave]],
          INK.shingles[i % 3]);
      }
    }
    const beamWidth = 0.22, rafterWidth = 0.25;
    R.line([[-canopy, lip, eave], [0, lip, ridge], [canopy, lip, eave]], rafterWidth, item.trim);
    R.line([[-canopy, lip, eave], [canopy, lip, eave]], beamWidth, item.foliage[0]);
    if (item.speaker) {
      R.line([[3.35, lip, eave], [3.35, lip, eave - 0.38]], 0.1, GOLD);
      R.box(3.35, lip, eave - 1.34, eave - 0.34, 0.75, 0.5, MATERIALS.seasons.villa.cabinet);
      for (const [drop, radius] of [[0.58, 0.12], [1.02, 0.22]]) {
        const cone = R.circle([3.35, lip + 0.26, eave - drop], [1, 0, 0], [0, 0, 1], radius, 14);
        R.poly(cone, MATERIALS.seasons.villa.cone);
        R.line([...cone, cone[0]], 0.034, GOLD);
      }
    }
    // Cortina de luces y estrellas del adelanto, delante de la pared trasera. Detrás del ángel cada tira termina
    // debajo de su silueta (`curtainTop`): ninguna le cruza las alas y el borde sigue su contorno.
    for (let j = -11; j <= 11; j++) {
      const [x, y, low] = nativityRoof.curtain(j);
      R.line([[x,y,curtainTop(x, eave-0.1)],[x,y,low]],0.027,INK.crib);
      for (let i = 0; i < 3; i++) R.glow([x,y,low+0.38*i],0.064,CREAM);
      if (j % 3 === 0) star(R,x,y,low-0.18,0.192);
    }
    const lights = 35, rafterBulb = 0.099;
    const rafterFront = lip + rafterWidth / 2 + rafterBulb;
    for (let i = 0; i <= lights; i++) {
      const u = along(-canopy, canopy, i / lights), f = 1 - Math.abs(u) / canopy;
      R.glow([u, rafterFront, eave + (ridge - eave) * f], rafterBulb, item.lights[i % item.lights.length]);
    }
    // El cable rodea las cuatro caras de la viga sin tocar los empalmes de los extremos.
    const rim = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
    const strandBulb = 0.079, reach = beamWidth / 2 + 0.055, steps = rim.length * 14;
    const halfSpan = canopy - 1;
    const strand = Array.from({ length: steps + 1 }, (_, i) => {
      const [v, z] = rim[i % rim.length];
      return [along(-halfSpan, halfSpan, i / steps), lip + v * reach, eave + z * reach];
    });
    R.line(strand, 0.032, item.foliage[0]);
    for (let i = 1; i < strand.length; i += 2) {
      R.glow(strand[i], strandBulb, item.lights[((i - 1) / 2) % item.lights.length]);
    }
    // la estrella con el centro en la punta del frontón, donde se juntan las dos alas del techo
    star(R, ...nativityRoof.star, 0.93);
  });
}

// Las formas son estatuas pintadas: volúmenes facetados, pliegues y remates de metal.
function band(R, lo, hi, colors) {
  for (let i = 0; i < lo.length; i++) {
    const j = (i + 1) % lo.length;
    R.poly([lo[i], lo[j], hi[j], hi[i]], colors[i % colors.length]);
  }
}

function ellipsoid(R, at, center, radius, colors, sides = 12, bands = 5) {
  let last;
  for (let i = 0; i <= bands; i++) {
    const pitch = -Math.PI / 2 + (i / bands) * Math.PI;
    const ring = Array.from({ length: sides }, (_, j) => {
      const angle = j * tau / sides;
      return at(center[0] + radius[0] * Math.cos(angle) * Math.cos(pitch),
        center[1] + radius[1] * Math.sin(angle) * Math.cos(pitch), center[2] + radius[2] * Math.sin(pitch));
    });
    if (last) band(R, last, ring, colors);
    last = ring;
  }
}

function drapery(R, at, look) {
  const sizes = [[0.024, 0.159, 0.111], [0.21, 0.147, 0.104], [0.42, 0.097, 0.077], [0.64, 0.126, 0.083], [0.734, 0.087, 0.068], [0.774, 0.033, 0.045]];
  const rings = sizes.map(([z, u, v]) => Array.from({ length: 14 }, (_, i) => {
    const a = i * tau / 14, pleat = [1, 0.88, 1.03, 0.94][i % 4];
    return at(u * Math.cos(a) * pleat, v * Math.sin(a) * pleat, z);
  }));
  for (let i = 1; i < rings.length; i++) band(R, rings[i - 1], rings[i], look.robe);
  R.line([...rings[0], rings[0][0]], 0.065, GOLD);
  for (const s of [-1, 1]) {
    R.line([at(s * 0.072, 0.04, 0.74), at(s * 0.078, 0.087, 0.6), at(s * 0.019, 0.081, 0.426),
      at(s * 0.075, 0.094, 0.16), at(s * 0.104, 0.078, 0.027)], 0.087, look.mantle);
  }
}

function wings(R, at, item) {
  for (const side of [-1, 1]) {
    const p = (x, y, z) => at(x * side, y, z);
    for (let i = 0; i < 10; i++) {
      const k = i / 9;
      const base = p(0.085 + k * 0.255, -0.04, 0.72 + k * 0.27);
      const tip = p(0.175 + k * 0.66, -0.05 - k * 0.17, 0.22 + k * 0.82);
      const edge = p(0.102 + k * 0.54, -0.15, 0.265 + k * 0.77);
      R.poly([base, p(0.16 + k * 0.38, -0.115, 0.61 + k * 0.27), tip, edge], i % 2 ? INK.wingLit : INK.wingShade);
      R.poly([base, p(0.16 + k * 0.38, -0.115, 0.61 + k * 0.27), tip, p(0.15 + k * 0.38, 0, 0.58 + k * 0.25)], INK.wingBack);
      R.glowLine([base, tip], 0.038, item.lights[i % item.lights.length]);
    }
  }
}

const staffGrip = [0.181, 0.157, 0.59];

// LAS FIGURAS DEL PESEBRE SON PERSONAS DE TSURU con su traje (`avatar/costumes.js`): la túnica ajustada,
// el velo, la corona, la aureola y las alas, el bastón y la ofrenda en las manos. La misma
// figura en 2D (horneada desde arriba en ángulo) y en 3D (su avatar, puesto cada cuadro junto al armado fijo).
const profiles = new Map();
function profileOf(role) {
  if (!profiles.has(role)) { const p = nativityProfile(role, people); profiles.set(role, p && normalizeAvatar(p)); }
  return profiles.get(role);
}
const dressOf = (role) => ({ key: `pesebre:${role}`, look: people[role], inks: INK });
const sizeOf = (f, profile) => (f.h * AVATARS.nativity.crownK) / statureOf(profile);

function human(R, f, z0, item) {
  const profile = profileOf(f.role);
  // en 3D la pone `placeNativityPeople` cada cuadro: el armado del pesebre es una malla fija
  if (profile && sink3d()) return;
  // en el lienzo, su horneado; mientras su modelo se talla, la estatua de siempre
  if (profile && R.g && !R.shadow && modelFor(profile)) {
    R.at(z0 + f.h, () => {
      const base = R.P(f.u, f.v, 0), lean = (m) => { const p = R.P(f.u, f.v, m); return [p[0] - base[0], p[1] - base[1]]; };
      paintAvatarSprite(R.g, profile, {
        x: base[0], y: base[1], facing: R.rot + f.angle + Math.PI / 2, lean, floorZ: z0, heightM: sizeOf(f, profile),
        ppm: R.ppm, moving: false, force: true, dress: dressOf(f.role),
      });
    });
    return;
  }
  statue(R, f, z0, item);
}

// LOS DOS LUGARES DONDE ESTÁ LA FAMILIA: el pesebre del parque y, desde que nace el Niño, la tarima del Faro, con las
// mismas figuras a la misma medida. `floor`: el alto en que se para cada una, en metros del conjunto.
const crib = NATIVITY.figures.find((f) => f.role === "nino");
const PLINTH = SIM.nativityShow.family.plinthM;
const family = NATIVITY.figures.filter((f) => ["maria", "jose", "nino"].includes(f.role)).map((f) => ({ ...f, v: f.v - crib.v - 0.35, base: PLINTH[2], crib: SIM.nativityShow.family.crib }));
const castOf = (item) => item.kind === "holy-family" ? family : NATIVITY.figures;
const floorOf = (f) => f.base ?? nativityHeight(f.u, f.v, 0);
const cribOf = (item) => castOf(item).find((f) => f.role === "nino");
/** La malla del Niño (`fixedRig`), aparte de la del conjunto. */
const childRig = (R, item) => { const f = cribOf(item); mangerChild(R, f, floorOf(f), item.infant); };

/** EN 3D: cada figura, su avatar en su lugar, parada en la tarima (medida desde el centro del conjunto), y el Niño. */
export function placeNativityPeople(item, SK) {
  if (cribInfant(item)) {
    const f = cribOf(item);
    SK?.fixedRig?.(`season:${item.season}:${item.id}:nino`, item, PX_PER_M, childRig);
    SK?.illuminateCrib?.(item, f, floorOf(f));
  }

  if (!SK?.avatar) return;
  const c = Math.cos(item.angle), s = Math.sin(item.angle), ppm = PX_PER_M;
  for (const f of castOf(item)) {
    const profile = profileOf(f.role);
    if (!profile) continue; // los animales y el Niño en su pesebre van con el armado
    SK.avatar((item._people ??= {})[f.role] ??= {}, profile, {
      x: item.x + (f.u * c - f.v * s) * ppm, y: item.y + (f.u * s + f.v * c) * ppm, baseAt: [item.x, item.y], baseM: floorOf(f),
      facing: item.angle + f.angle + Math.PI / 2, heightM: sizeOf(f, profile), dress: dressOf(f.role),
    });
  }
}

// LA ESTATUA de antes, para el cuadro en que el modelo de una figura todavía se talla
function statue(R, f, z0, item) {
  const at = figureSpace(f, z0), h = f.h, look = people[f.role];
  R.at(z0 + h * 0.45, () => {
    if (look.halo) wings(R, at, item);
    drapery(R, at, look);
    if (look.staff) {
      const [u, v] = staffGrip;
      R.line([at(u, v, 0.01), at(u, v, 0.95), at(u, v + 0.074, 0.97),
        at(u, v + 0.11, 0.929)], h * 0.022, GOLD);
    }
    for (const side of [-1, 1]) {
      const shoulder = at(side * 0.114, 0, 0.702);
      const elbow = at(side * 0.13, 0.111, 0.556);
      const holdsStaff = look.staff && side === 1;
      const hand = holdsStaff ? at(...staffGrip) : at(side * 0.046, 0.157, look.veil ? 0.666 : 0.577);
      const cuff = holdsStaff ? elbow.map((value, i) => along(value, hand[i], 0.54)) : hand;
      R.line([shoulder, elbow, cuff], h * 0.068, look.robe[2]);
      if (holdsStaff) R.line([cuff, hand], h * 0.037, look.skin);
      R.ball(hand, h * 0.034, look.skin, 10);
    }
    if (look.gift) {
      const form = R.circle(at(0, 0.162, 0.636), [1, 0, 0], [0, 1, 0], h * 0.061, 12);
      const base = form.map(([x, y]) => [x, y, z0 + h * 0.574]);
      band(R, base, form, [look.gift, GOLD]);
      R.poly(form, look.gift);
      R.glow(at(0, 0.162, 0.658), h * 0.014, LIGHT);
    }
  });
  R.at(z0 + h, () => {
    const scalp = at(0, 0, 0.886);
    R.ball([scalp[0], scalp[1], scalp[2] - h * 0.014], h * 0.098, look.veil ? look.mantle : look.hair);
    R.ball(at(0, 0.047, 0.875), h * 0.076, look.skin);
    if (look.beard) ellipsoid(R, at, [0, 0.067, 0.818], [0.057, 0.036, 0.047], [look.hair], 8, 3);
    R.ball(at(0, 0.124, 0.868), h * 0.018, look.skin, 8);
    for (const side of [-1, 1]) {
      R.dot(at(side * 0.032, 0.114, 0.894), h * 0.011, INK.eye);
      R.line([at(side * 0.019, 0.116, 0.913), at(side * 0.049, 0.108, 0.91)], h * 0.007, look.hair);
      if (look.veil) {
        R.line([at(side * 0.065, 0.062, 0.94), at(side * 0.095, 0.038, 0.817), at(side * 0.127, 0.048, 0.717)], h * 0.087, look.mantle);
      }
    }
    if (look.crown) {
      const rim = R.circle(at(0, 0, 0.96), [1, 0, 0], [0, 1, 0], h * 0.097, 12);
      const tips = rim.map(([x, y, z], i) => [x, y, z + h * (i % 2 ? 0.047 : 0.092)]);
      band(R, rim, tips, [GOLD, INK.gilt]);
      R.glowLine([...rim, rim[0]], h * 0.011, LIGHT);
    }
    if (look.halo) {
      const halo = R.circle(at(0, -0.05, 1.055), [1, 0, 0], [0, 0, 1], h * 0.14, 18);
      R.glowLine([...halo, halo[0]], 0.085, LIGHT);
    }
  });
}

function animal(R, f, z0) {
  const cell = f.h / 16, at = figureSpace(f, z0);
  animalCells(animals[f.role], (u, v, bottom, width, depth, height, ink) => {
    const [x, y, z] = at(u / 16, v / 16, bottom / 16);
    R.at(z + height * cell * 0.5, () => R.box(x, y, z, z + height * cell, width * cell, depth * cell, ink, f.angle));
  }, INK);
}

// LA LUZ DEL NIÑO TAMBIÉN ALUMBRA EL SUELO DEL LIENZO (`lights.json → light.crib`): las mismas dos fuentes que en 3D
// son `PointLight` (`three/collector.js → illuminateCrib`), aquí como pozos del mapa de luz
function cribLight(R, item, f, base) {
  if (R.shadow || !R.ground) return;
  const C = LIGHTS.light.crib;
  C.lights.forEach((l, i) => {
    const at = R.ground(f.u, f.v + l.atM[0]);
    emitLight(`pesebre:${item.id}:${i}`, { x: at[0], y: at[1], rgb: hexRgb(l.color) || undefined,
      intensity: C.mapIntensity * Math.min(1, l.intensity), r: l.distanceM * 2 * PX_PER_M, heightM: base + l.atM[1], point: true });
  });
}

function figures(R, item) {
  const infant = cribInfant(item);
  for (const f of castOf(item)) {
    const height = floorOf(f);
    if (f.role === "nino") {
      manger(R, f, height, sink3d() ? null : infant);
      if (infant && !sink3d()) cribLight(R, item, f, height);
    }
    else if (animals[f.role]) animal(R, f, height);
    else human(R, f, height, item);
  }
}

export function nativity(R, item) {
  walkways(R, item);
  stable(R, item);
  figures(R, item);
}

/** La familia en el Faro: una tarima de madera con su borde de luces, sin techo — el techo es la noche. */
export function holyFamily(R, item) {
  const [w, d, h] = PLINTH;
  R.at(h, () => {
    R.box(0, 0, -0.1, h - 0.12, w, d, item.foliage[0]);
    for (let i = 0, n = 12; i < n; i++) {
      const u = -w / 2 + (i + 0.5) * w / n;
      plank(R, u - w / n / 2, u + w / n / 2, -d / 2 - 0.12, d / 2 + 0.12, h - 0.12, h, item.foliage[i % 2 + 1]);
    }
    for (const v of [-d / 2 - 0.14, d / 2 + 0.14]) R.glowLine([[-w / 2, v, h - 0.05], [w / 2, v, h - 0.05]], 0.05, LIGHT);
    for (const u of [-w / 2 - 0.02, w / 2 + 0.02]) R.glowLine([[u, -d / 2, h - 0.05], [u, d / 2, h - 0.05]], 0.05, LIGHT);
  });
  figures(R, item);
}

export function parkSpeaker(R, item) {
  const h = item.heightM, half = item.widthM / 2;
  R.at(h, () => {
    R.box(0, 0, -0.06, 0.11, half * 1.13, half * 1.04, item.trim);
    R.box(0, 0, 0.11, h * 0.82, 0.12, 0.12, item.foliage[1]);
    R.box(0, 0, h * 0.65, h, half * 1.44, half * 0.82, item.foliage[0]);
    const y = half * 0.425;
    for (const [z, r] of [[0.752, 0.21], [0.905, 0.145]]) {
      const disk = R.circle([0, y, h * z], [1, 0, 0], [0, 0, 1], half * r * 1.9, 10);
      R.poly(disk, item.foliage[2]);
      R.line([...disk, disk[0]], 0.027, item.trim);
    }
    R.glow([half * 0.49, y, h * 0.682], 0.035, item.lights[0]);
  });
}
