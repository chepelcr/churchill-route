// El modelo, el piso del peatón y las barandas usan las mismas medidas.
const upper = {
  front: -2, height: 2.12,
  outline: [[-6.7, -11.95], [6.05, -12.55], [9.04, -10.5], [8.28, -6.15], [8, -2],
    [-10.28, -2], [-9.75, -5], [-9.13, -8.45]],
};
const lower = {
  back: 4, front: 9, height: 0.82,
  outline: [[-10.85, 4], [9.1, 4], [10, 5.25], [10.35, 7.25], [8, 7.65],
    [2.7, 9], [-2.7, 9], [-8.85, 10.05], [-11.4, 8.15]],
};
const stair = { left: -2.2, right: 2.2, back: upper.front, front: lower.back, count: 8 };
const ramps = [
  { left: -8.4, right: -5.8, back: upper.front, front: lower.back },
  { left: 5.4, right: 8, back: upper.front, front: lower.back },
];
// El canto sigue el borde norte del sendero diagonal tras girar el conjunto.
const entry = { left: -2.7, right: 2.7, back: lower.front, front: 16.26, skew: -0.17, lip: 0.12 };
const shelter = { postU: 4.5, postV: [-10.6, -6.25], eaves: 7.4, ridge: 9.45 };
const ridge = upper.height + shelter.ridge, lip = shelter.postV[1] + 0.68;
export const nativityRoof = {
  ridge, lip, eave: upper.height + shelter.eaves, canopy: 5.2,
  star: [0, lip + 0.18, ridge],
  curtain: j => [j * 0.34, shelter.postV[0] + 0.35, 5.1 + 0.49 * Math.cos(j * 1.77)],
};
const crib = { role: "nino", u: 0, v: -8, h: 1.65, radius: 1.02, angle: 0 };
// EL ÁNGEL CUELGA PEGADO A LA PARED DE ATRÁS. Sus alas (`TUNING.costumes.wings` del paquete) nacen en los omóplatos y
// llegan 0,73 m detrás de la espalda y 1,72 m a cada lado; a esta profundidad la punta queda a 5 cm de las tablas
// (cara de adelante en `shelter.postV[0] + 0,065`).
const angel = { role: "angel", u: 0, v: -9.75, h: 2.45, radius: 0, angle: 0, base: upper.height + shelter.eaves - 1.68 };
// SU SILUETA DE FRENTE, medida sobre el modelo tallado del ángel con su traje (`avatar/index.js`, 0,0514 m por
// celda): la túnica hasta el ruedo (media anchura `hemM`) y, más afuera, el borde de abajo de las plumas, que nace a
// `wingLowM` sobre los pies a `wingRootM` del eje y sube `wingRiseM` hasta la punta, a `spanM`.
const angelSilhouette = { hemM: 0.51, wingRootM: 0.1, wingLowM: 0.86, wingRiseM: 0, spanM: 1.75 };

/**
 * Hasta dónde sube una tira de la cortina de estrellas que cuelga en `u`: las que pasan detrás del ángel terminan
 * debajo de su silueta (con `clearM` de aire), así ninguna le cruza las alas y el borde de la cortina dibuja su
 * contorno. `top`: la altura de siempre, la del alero.
 */
export function curtainTop(u, top, clearM = 0.12) {
  const S = angelSilhouette, d = Math.abs(u - angel.u);
  if (d > S.spanM + clearM) return top;
  const under = d <= S.hemM ? 0
    : S.wingLowM + S.wingRiseM * Math.max(0, Math.min(1, (d - S.wingRootM) / (S.spanM - S.wingRootM)));
  return Math.min(top, angel.base + under - clearM);
}
const facingCrib = (figure) => ({ ...figure, angle: Math.atan2(figure.u - crib.u, crib.v - figure.v) });
const figures = [
  ...[
    { role: "melchor", u: -5.35, v: 6.3, h: 6.55, radius: 1.2 },
    { role: "gaspar", u: 5.45, v: 6.22, h: 7.1, radius: 1.25 },
    { role: "baltasar", u: -4.55, v: -3.65, h: 7.4, radius: 1.25 },
  ].map(facingCrib),
  { role: "maria", u: -2.35, v: -8.8, h: 4.45, radius: 0.93, angle: -0.35 },
  { role: "jose", u: 2.35, v: -8.85, h: 5.85, radius: 1.05, angle: 0.32 },
  crib,
  ...[
    { role: "vaca", u: 6.5, v: -8.2, h: 3.25, radius: 1.57 },
    { role: "burro", u: -6.8, v: -8.65, h: 3.3, radius: 1.45 },
    { role: "oveja", u: 4.85, v: -4.1, h: 1.95, radius: 1.07 },
  ].map(facingCrib),
  angel,
];

function edges(outline) {
  return outline.map((a, i) => [a, outline[(i + 1) % outline.length]]);
}

function withRails(terrace, openings) {
  const outlineEdges = edges(terrace.outline);
  const rails = outlineEdges.flatMap(([a, b]) => {
    const v = a[1];
    if (v !== b[1]) return [[a, b]];
    const doors = openings.filter((walk) => v === walk.back || v === walk.front).sort((x, y) => x.left - y.left);
    if (!doors.length) return [[a, b]];
    const right = Math.max(a[0], b[0]);
    let left = Math.min(a[0], b[0]);
    const segments = [];
    for (const door of doors) {
      if (door.right <= left || door.left >= right) continue;
      if (door.left > left) segments.push([[left, v], [door.left, v]]);
      left = door.right;
    }
    if (left < right) segments.push([[left, v], [right, v]]);
    return segments;
  });
  return { ...terrace, rails, edges: outlineEdges };
}

export const NATIVITY = {
  upper: withRails(upper, [stair, ...ramps]),
  lower: withRails(lower, [stair, ...ramps, entry]),
  stair, ramps, entry, shelter, figures,
};

export function figureSpace(f, z0) {
  const c = Math.cos(f.angle), s = Math.sin(f.angle), h = f.h;
  return (u, v, z) => [f.u + (u * c - v * s) * h, f.v + (u * s + v * c) * h, z0 + z * h];
}

const inside = (box, u, v) => u >= box.left && u <= box.right && v >= box.back && v <= box.front;
const between = (a, b, t) => a + (b - a) * t;

function edgeDistanceSquared(u, v, [x, y], [bx, by]) {
  const dx = bx - x, dy = by - y;
  const t = Math.min(1, Math.max(0, ((u - x) * dx + (v - y) * dy) / (dx * dx + dy * dy)));
  return (u - x - t * dx) ** 2 + (v - y - t * dy) ** 2;
}

function onTerrace(terrace, u, v) {
  let contained = false;
  for (const [a, b] of terrace.edges) {
    if ((a[1] > v) !== (b[1] > v) && u < a[0] + (b[0] - a[0]) * (v - a[1]) / (b[1] - a[1])) contained = !contained;
  }
  return contained || terrace.edges.some(([a, b]) => edgeDistanceSquared(u, v, a, b) < 1e-10);
}

export const nativityEntryFront = (u) => entry.front + entry.skew * u;

export function nativityEntryHeight(u, v, end) {
  // La curva descansa sobre la loma hasta pasar su cresta y baja al sendero.
  const crest = entry.back + 1.75;
  const t = Math.max(0, Math.min(1, (v - crest) / (nativityEntryFront(u) - crest)));
  return between(lower.height, end + entry.lip, t * t * (3 - 2 * t));
}

export function nativityHeight(u, v, entryEnd) {
  if (onTerrace(NATIVITY.upper, u, v)) return upper.height;
  if (onTerrace(NATIVITY.lower, u, v)) return lower.height;
  if (u >= entry.left && u <= entry.right && v >= entry.back && v <= nativityEntryFront(u)) {
    return nativityEntryHeight(u, v, entryEnd);
  }
  if (inside(stair, u, v)) {
    const i = Math.ceil((stair.front - v) / (stair.front - stair.back) * stair.count);
    return between(lower.height, upper.height, i / stair.count);
  }
  for (const ramp of ramps) if (inside(ramp, u, v)) {
    return between(upper.height, lower.height, (v - ramp.back) / (ramp.front - ramp.back));
  }
  return null;
}

// `r`: el radio del cuerpo de quien camina (m). Medido sólo su centro, medio cuerpo atravesaba barandas y postes.
export function nativityBlocked(u, v, r = 0) {
  if (u < -12 - r || u > 11 + r || v < -14 - r || v > 17 + r) return false;
  if (figures.some((f) => f.radius && Math.hypot(u - f.u, v - f.v) < f.radius + 0.15 + r)) return true;
  // los postes del techo: un cuadrado de 0,88 m, contra el cuerpo entero
  if (Math.abs(Math.abs(u) - shelter.postU) < 0.44 + r && shelter.postV.some((z) => Math.abs(z - v) < 0.44 + r)) return true;
  // la pared de atrás del establo, de poste a poste, detrás de María y José
  if (Math.abs(u) < shelter.postU + 0.44 && Math.abs(v - (shelter.postV[0] + 0.12)) < 0.3 + r) return true;
  const rail = (0.17 + r) ** 2;
  for (const { rails } of [NATIVITY.upper, NATIVITY.lower]) {
    if (rails.some(([a, b]) => edgeDistanceSquared(u, v, a, b) < rail)) return true;
  }
  // Los pasamanos separan las rampas de los taludes y del hueco junto a la escalera.
  if (v > upper.front - r && v < lower.back + r) {
    return [stair, ...ramps].some((box) => Math.min(Math.abs(u - box.left), Math.abs(u - box.right)) < 0.17 + r);
  }
  return v > entry.back && v < nativityEntryFront(u)
    && Math.min(Math.abs(u - entry.left), Math.abs(u - entry.right)) < 0.17 + r;
}
