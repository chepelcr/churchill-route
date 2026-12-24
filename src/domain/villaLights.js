import MATERIALS from "../assets/materials.json" with { type: "json" };

// LOS FAROLES SON LOS REGALOS DE LOS REYES: la forma es la del regalo (el cofre de Melchor, el vaso de Gaspar, el
// relicario de Baltasar), el símbolo es su sello (la estrella de 4, 6 u 8 puntas) y las tintas son las de cada rey.
// La fuente es UNA: `materials.json → seasons.nativity.people`, lo mismo que pinta el pesebre.
const PEOPLE = MATERIALS.seasons.nativity.people;
export const LANTERN_KINGS = ["melchor", "gaspar", "baltasar"];
export const LANTERN_FORMS = LANTERN_KINGS.map((k) => PEOPLE[k].giftStyle.form);       // chest, vessel, reliquary
export const LANTERN_SEALS = ["seal4", "seal6", "seal8"];
export const SEAL_OF_FORM = { chest: "seal4", vessel: "seal6", reliquary: "seal8" };
export const sealPoints = (motif) => Number(String(motif).replace("seal", "")) || 8;
/** Las tintas del regalo de un rey: cuerpo, herraje, sombra, esmalte del sello y luz. */
export function kingPalette(king) {
  const p = PEOPLE[king] || PEOPLE.melchor, g = p.giftStyle;
  return { color: p.gift, trim: g.trim, accent: g.accent, enamel: g.seal, glow: g.glow };
}
// los faroles de antes (papel: caja, redondo, hexagonal; corazón, copo, estrella, ola) pasan al regalo que se les parece
const LEGACY_SHAPE = { box: "chest", round: "vessel", hex: "reliquary" };
const LEGACY_MOTIF = { heart: "seal4", wave: "seal4", snow: "seal6", star: "seal8" };
/** UN FAROL COMPLETO a partir de lo guardado, de antes o de ahora: forma, sello, rey (sus tintas), luz y nombre. */
export function lanternDesign(kit = {}) {
  const shape = LANTERN_FORMS.includes(kit.shape) ? kit.shape : LEGACY_SHAPE[kit.shape] || "chest";
  const motif = LANTERN_SEALS.includes(kit.motif) ? kit.motif : LEGACY_MOTIF[kit.motif] || SEAL_OF_FORM[shape];
  const king = LANTERN_KINGS.includes(kit.king) ? kit.king : LANTERN_KINGS[LANTERN_FORMS.indexOf(shape)];
  const power = Number.isFinite(kit.power) ? Math.min(1.6, Math.max(0.4, kit.power)) : 1;
  return { shape, motif, king, ...kingPalette(king), power, pulse: !!kit.pulse, name: String(kit.name || "").slice(0, 32) };
}
/**
 * LOS PISOS DE CADA REGALO, de abajo arriba: [altura sobre su centro, ancho en fracción del mayor, tinta] — la tinta
 * es `body` (el cuerpo), `metal` (el herraje) o `dark` (la sombra). Los tallan el pesebre y los faroles en 3D
 * (`costumes.js → giftBody`), el farol del paseo (`c2d/villa.js`) y su dibujito (`ui/LanternSprite.jsx`). En celdas
 * del regalo: alto de -2.2 a 2.85.
 */
export const GIFT_LEVELS = {
  chest: [[-2.17, 1, "dark"], [-1.8, 1, "body"], [1.0, 1, "metal"], [1.38, 0.96, "dark"], [2.14, 0.8, "body"], [2.3, 0.8, "body"]],
  vessel: [[-2.18, 0.69, "metal"], [-1.7, 0.72, "body"], [-0.76, 1, "body"], [0.45, 1, "metal"], [0.75, 1, "body"],
    [1.65, 0.63, "dark"], [1.97, 0.55, "metal"], [2.45, 0.35, "dark"], [2.85, 0.24, "metal"]],
  reliquary: [[-2.20, 0.76, "metal"], [-1.87, 0.97, "dark"], [-1.46, 0.98, "body"], [-0.68, 1, "body"], [0.54, 1, "metal"],
    [0.86, 0.98, "body"], [1.94, 0.72, "body"], [2.22, 0.37, "metal"], [2.64, 0.23, "metal"]],
};
/**
 * EL SELLO VA AL CENTRO DE SU CARA Y CABE EN ELLA: el cofre tiene la tapa arriba y la cara es la caja de abajo
 * (-1.8…1.0); el vaso, la franja del medio (-0.76…0.45), que es angosta; el relicario, los dos pisos de abajo
 * del herraje (-1.46…0.54). `SEAL_Y` es el centro y `SEAL_R` el radio del herraje del sello, en celdas del regalo.
 */
export const SEAL_Y = { chest: -0.58, vessel: -0.155, reliquary: -0.46 };
export const SEAL_R = { chest: 1.09, vessel: 0.5, reliquary: 0.88 };

/** El símbolo de un sello en texto (la tarjeta del correo, el botón del taller). */
export const MOTIF_GLYPH = { seal4: "◆", seal6: "✶", seal8: "✷", heart: "♥", wave: "≈", snow: "❄", star: "★" };

// Decoraciones locales del plano Mora y Cañas. No crean pasos ni puntos de cobro.
export const gardens = [
  ["fawns", -13, -38], ["stars", -14, -75], ["flowers", 17, -70],
  ["beacon", 17, -15], ["skiff", -16, 51], ["churchill", 17, 51],
];
export const designs = [
  { name: "syrup", color: "#e8334b", trim: "#ffd875", shape: "box", motif: "heart" },
  { name: "gulf", color: "#16cabc", trim: "#fff1b7", shape: "hex", motif: "wave" },
  { name: "gold", color: "#ffbc32", trim: "#95233d", shape: "round", motif: "star" },
];
export const bellColors = [...designs,
  {name:"violet",color:"#b584ff",motif:"snow"},
  {name:"rose",color:"#ff86c7",motif:"heart"},
];
export const duration = 19;
export const treeStart = 14.8;
export const gateStart = 4.7, gateEnd = 12.9;
export const bellRadius = 3.35;

export function wreathPoint(radius, crown, t) {
  // Doce vueltas alrededor del follaje. El cable sigue el contorno, no la pared del tanque.
  const a = 2 * Math.PI * t, wrap = 12 * a;
  const r = radius + 0.64 * Math.cos(wrap);
  return [r * Math.cos(a), r * Math.sin(a), crown + 0.09 + 0.66 * Math.sin(wrap)];
}
export function colorOf(holiday, choice) {
  return holiday?.lanterns?.find(l => l.ready && l.id === holiday.active) || designs[choice] || designs[1];
}

export function addGardens(fixtures, site, toWorld) {
  const wreath = fixtures.find(p => p.kind === "tank-wreath");
  if (!wreath || !fixtures.some(p => p.kind === "carousel")) return;
  const gates = fixtures.filter(p => ["light-tunnel", "holiday-arch"].includes(p.kind));
  // Primero la esquina noroeste, luego la diagonal y los cruces. El último par mira al árbol.
  const v = p => (p.y - site.oy) * Math.cos(site.ang) - (p.x - site.ox) * Math.sin(site.ang);
  gates.sort((a, b) => v(a) - v(b));
  gates.forEach((p, i) => {
    p.waveStart = gateStart + (gateEnd - gateStart) * i / gates.length;
    // Volar hacia el parque también en las bocas que dan a la calle.
    const dot = (p.x-site.ox)*Math.sin(p.angle) - (p.y-site.oy)*Math.cos(p.angle);
    p.reverse = dot < 0;
  });
  wreath.waveStart = 0;
  for (const p of fixtures) if (p.kind === "christmas-tree") p.waveStart = treeStart;
  const prop = (kind, u, v, extra = {}) => {
    const [x, y] = toWorld(u,v);
    fixtures.push({ kind, id: kind + "-" + u + "-" + v, season: wreath.season, x, y, angle: site.ang,
      widthM: 0.68, heightM: 4.3, ...extra });
  };
  for (const side of [-1, 1]) {
    // de poste a poste caben un carro y su gente: por debajo se pasa
    for (let i = 0; i <= 3; i++) prop("villa-strand", side * (5.2 + 0.26 * i), 12 + STRAND_M * i,
      { heightM:5.45, dx: side * 0.26, last: i === 3, waveStart: 12.6 + i * 0.68 });
  }
  for (const [scene, u, v] of [...gardens, ["bell", 1.8, 9.4]]) {
    const [x, y] = toWorld(u, v);
    fixtures.push({ id: "villa-" + scene, kind: scene === "bell" ? "villa-bell" : "villa-garden",
      scene, season: wreath.season, x, y, angle: site.ang, widthM: 3, heightM: 3.8 });
  }
}

// Retardo por foco. El destello acaba en la copa y la intensidad vuelve a la normalidad.
export function lightBand(t, start, position) {
  if (t < 0 || t >= duration || start == null) return 0;
  const travel = start === treeStart ? 2.55 : start === 0 ? 1.92 : 0.89;
  const age = t - start - travel * position;
  return Math.min(1, Math.max(0, age * 6), Math.max(0, (duration - t) * 2.2));
}

// Coordenadas locales en metros. El dibujo y la iluminación deben recorrer
// el mismo cable en el mismo orden, incluso en los túneles girados.
export function treeProfile(item) {
  const h = item.heightM, r = item.widthM / 2;
  const base = h * 0.075, tip = h * 0.86, topperRadius = h * 0.072;
  const radius = z => r * Math.max(0.075, 1 - (z - base) / (tip - base));
  const bulb = (t, i) => {
    const z = base + (tip - base) * Math.pow(t, 1.42), a = t * Math.PI * 30.5 + (i % 2) * Math.PI;
    return [(radius(z) + 0.07) * Math.cos(a), (radius(z) + 0.07) * Math.sin(a), z];
  };
  return { h, r, base, tip, radius, bulb, topperRadius, topperZ: h - topperRadius };
}

export function tunnelProfile(item) {
  const half = item.widthM / 2, h = item.heightM, depth = Math.min(7.6, item.widthM * 0.82);
  const rise = Math.min(half, h * 0.43), shoulder = h - rise;
  const point = (t, y) => {
    if (t < 0.19) return [-half, y, 0.16 + (shoulder - 0.16) * t / 0.19];
    if (t > 0.81) return [half, y, 0.16 + (shoulder - 0.16) * (1 - t) / 0.19];
    const a = Math.PI * (t - 0.19) / 0.62;
    return [-half * Math.cos(a), y, shoulder + rise * Math.sin(a)];
  };
  const bulb = (t, i) => {
    const strip = Math.floor(t * 9.99), y = depth * (t * 9.99 % 1 - 0.5);
    const [x, , z] = point((strip + 0.5) / 10 + 0.032 * Math.cos(y * 2 + i * 0.28), y);
    return [x, y, z + 0.12];
  };
  const path = (side, t) => [side * half * 0.69, (item.reverse ? -1 : 1) * (t - 0.5) * (depth + 5)];
  return { half, h, depth, point, bulb, path };
}

export const tankBands = [11.78, 14.2, 16.22];
export function tankProfile(item) {
  const r = item.widthM / 2, crown = item.heightM * 0.863, radius = r + 0.52;
  const band = (height, t) => {
    const a = t * 2 * Math.PI;
    return [(r + 0.32) * Math.cos(a), (r + 0.32) * Math.sin(a), height - 0.36 * Math.sin(a * 6) ** 2];
  };
  const pillar = (side, end, i) => [side * 4.59, end * 4.59, 0.45 + i * 0.317];
  return { radius, crown, band, pillar };
}

/** Lo que hay entre dos postes de una guirnalda de la villa (m). */
export const STRAND_M = 10;
export function strandBulb(item, delta, t) {
  return [item.dx * t, STRAND_M * t, item.heightM - 0.1 + delta * t - 1.05 * Math.sin(Math.PI * t)];
}
