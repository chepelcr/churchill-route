// El modelo, el piso del peatón y las barandas usan las mismas medidas.
const upper = { left: -9, right: 8, back: -11, front: -2, height: 2.12 };
const lower = { left: -9.8, right: 9.8, back: 4, front: 9, height: 0.82 };
const stair = { left: -2.2, right: 2.2, back: upper.front, front: lower.back, count: 8 };
const ramps = [
  { left: -8.4, right: -5.8, back: upper.front, front: lower.back },
  { left: 5.4, right: 8, back: upper.front, front: lower.back },
];
// El canto sigue el borde norte del sendero diagonal tras girar el conjunto.
const entry = { left: -2.7, right: 2.7, back: lower.front, front: 16.2, skew: -0.17, lip: 0.12 };
const shelter = { postU: 4.5, postV: [-10.6, -6.25], eaves: 7.4, ridge: 9.45 };
const figures = [
  { role: "melchor", u: -5.35, v: 6.3, h: 6.55, radius: 1.2, angle: 0.34 },
  { role: "gaspar", u: 5.45, v: 6.6, h: 7.1, radius: 1.25, angle: -0.43 },
  { role: "baltasar", u: -4.55, v: -3.65, h: 7.4, radius: 1.25, angle: 0.28 },
  { role: "maria", u: -2.35, v: -8.8, h: 4.45, radius: 0.93, angle: -0.35 },
  { role: "jose", u: 2.35, v: -8.85, h: 5.85, radius: 1.05, angle: 0.32 },
  { role: "nino", u: 0, v: -8, h: 1.65, radius: 1.02, angle: 0 },
  { role: "vaca", u: 6.5, v: -8.2, h: 3.25, radius: 1.57, angle: 0.65 },
  { role: "burro", u: -7.1, v: -8.65, h: 3.3, radius: 1.45, angle: -0.58 },
  { role: "oveja", u: 4.85, v: -4.1, h: 1.95, radius: 1.07, angle: -0.36 },
  { role: "angel", u: 0, v: -10.2, h: 4.2, radius: 0, angle: 0, base: 9.62 },
];

export const NATIVITY = { upper, lower, stair, ramps, entry, shelter, figures };
const inside = (box, u, v) => u >= box.left && u <= box.right && v >= box.back && v <= box.front;
const between = (a, b, t) => a + (b - a) * t;

export const nativityEntryFront = (u) => entry.front + entry.skew * u;

export function nativityEntryHeight(u, v, end) {
  // La curva descansa sobre la loma hasta pasar su cresta y baja al sendero.
  const crest = entry.back + 1.75;
  const t = Math.max(0, Math.min(1, (v - crest) / (nativityEntryFront(u) - crest)));
  return between(lower.height, end + entry.lip, t * t * (3 - 2 * t));
}

export function nativityHeight(u, v, entryEnd) {
  if (inside(upper, u, v)) return upper.height;
  if (inside(lower, u, v)) return lower.height;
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

export function nativityBlocked(u, v) {
  if (figures.some((f) => f.radius && Math.hypot(u - f.u, v - f.v) < f.radius + 0.15)) return true;
  if (Math.abs(Math.abs(u) - shelter.postU) < 0.44 && shelter.postV.some((z) => Math.abs(z - v) < 0.44)) return true;
  // Los pasamanos separan las rampas de los taludes y del hueco junto a la escalera.
  if (v > upper.front && v < lower.back) {
    return [stair, ...ramps].some((box) => Math.min(Math.abs(u - box.left), Math.abs(u - box.right)) < 0.17);
  }
  return v > entry.back && v < nativityEntryFront(u)
    && Math.min(Math.abs(u - entry.left), Math.abs(u - entry.right)) < 0.17;
}
