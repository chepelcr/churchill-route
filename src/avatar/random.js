// src/avatar/random.js — UNA PERSONA AL AZAR, LA MISMA CADA VEZ.
//
// `randomAvatar(semilla)` arma un perfil de Tsuru (v2) con los pesos de
// `src/assets/avatars.json → random` y lo pasa por `normalizeAvatar`, así que lo que
// sale cumple las mismas reglas que lo que arma una persona en el editor: vestido o
// arriba y abajo, un accesorio por grupo y cuatro como mucho.
//
// Dos decisiones que sostienen todo lo demás:
//
// * **CON SEMILLA, nunca `Math.random`.** La semilla es la identidad de alguien (un
//   número o un texto) y la misma semilla da la misma persona: la señora de la parada
//   no cambia de ropa cada vez que la cámara se va y vuelve, y una prueba puede
//   afirmar un aspecto.
// * **CADA RANURA TIRA DE SU PROPIA CORRIENTE** (`semilla:ranura`). Con una sola
//   corriente, subir el peso de los sombreros cambiaría el pelo de todo el puerto,
//   porque cada tirada corre las siguientes.
//
// Puro: sin DOM ni `window`, para que lo importen Node y las herramientas.

import AVATARS from "../assets/avatars.json" with { type: "json" };
import { catalog, item, normalizeAvatar } from "@chepelcr/tsuru-design-system/avatar3d";

const BASE = AVATARS.random;

/**
 * LOS PESOS DE UN GUARDARROPA (`avatars.json → wardrobes`): pisa las tablas que nombra y deja las demás. Los
 * accesorios y la silla se pisan tabla por tabla (un guardarropa que sólo cambia los sombreros no borra los
 * lentes).
 */
const dressed = new Map();
function weightsFor(wardrobe) {
  if (!wardrobe) return BASE;
  let R = dressed.get(wardrobe);
  if (R) return R;
  const W = AVATARS.wardrobes?.[wardrobe] || {};
  R = { ...BASE, ...W };
  R.accessories = { ...BASE.accessories, ...(W.accessories || {}) };
  R.wheelchair = { ...BASE.wheelchair, ...(W.wheelchair || {}) };
  dressed.set(wardrobe, R);
  return R;
}

/** FNV-1a de 32 bits sobre el texto de la semilla. */
export function seedOf(value) {
  const text = String(value);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: una corriente de números en [0, 1) a partir de un entero. */
function stream(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Una llave de una tabla de pesos (`{ llave: peso }`; las que empiezan con `_` son notas). */
function pick(rnd, table) {
  const rows = Object.entries(table).filter(([k, w]) => !k.startsWith("_") && w > 0);
  let total = 0;
  for (const [, w] of rows) total += w;
  let x = rnd() * total;
  for (const [k, w] of rows) {
    x -= w;
    if (x < 0) return k;
  }
  return rows[rows.length - 1][0];
}

/** Una pieza del catálogo, con color sólo si el catálogo la deja teñir. */
function piece(R, rnd, slot, id) {
  if (!id || id === "none") return null;
  const entry = item(slot, id);
  if (!entry) return null;
  return entry.tint === false ? { id } : { id, color: pick(rnd, (slot === "accessory" && R.eyewear[id]) || R.tint?.[id] || R.tint?.[slot] || R.clothes) };
}

/**
 * Un perfil de Tsuru al azar. `seed` es cualquier número o texto; la misma semilla
 * devuelve siempre el mismo perfil (un objeto nuevo cada vez: se puede modificar).
 */
export function randomAvatar(seed, wardrobe = null) {
  const R = weightsFor(wardrobe);
  const base = String(seed);
  const slot = (name) => stream(seedOf(`${base}:${name}`));
  const dress = slot("dress")() < R.dressChance;
  const accessories = [];
  for (const [group, table] of Object.entries(R.accessories)) {
    if (group.startsWith("_")) continue;
    const id = pick(slot(`accessory.${group}`), table);
    if (id !== "none") accessories.push(piece(R, slot(`accessory.${group}.color`), "accessory", id));
  }
  const chair = slot("wheelchair");
  const profile = {
    v: 2,
    body: "standard",
    height: Number(pick(slot("height"), R.height)),
    weight: Number(pick(slot("weight"), R.weight)),
    skin: pick(slot("skin"), R.skin),
    facial_hair: pick(slot("facialHair"), R.facialHair),
    hair: { style: pick(slot("hairStyle"), R.hairStyle), color: pick(slot("hairColor"), R.hairColor) },
    top: dress ? null : piece(R, slot("top.color"), "top", pick(slot("top"), R.top)),
    bottom: dress ? null : piece(R, slot("bottom.color"), "bottom", pick(slot("bottom"), R.bottom)),
    dress: dress ? piece(R, slot("dress.color"), "dress", pick(slot("dress.id"), R.dress)) : null,
    shoes: piece(R, slot("shoes.color"), "shoes", pick(slot("shoes"), R.shoes)),
    bag: piece(R, slot("bag.color"), "bag", pick(slot("bag"), R.bag)),
    accessories,
    wheelchair: {
      enabled: chair() < R.wheelchair.chance,
      model: pick(chair, R.wheelchair.model),
      color: pick(chair, R.wheelchair.color),
    },
  };
  return normalizeAvatar(profile);
}

/** La llave en la fracción `q` (0…1) de una tabla de pesos, de menor a mayor. */
function quantile(table, q) {
  const rows = Object.entries(table).filter(([k]) => !k.startsWith("_")).map(([k, w]) => [Number(k), w]).sort((a, b) => a[0] - b[0]);
  let x = q * rows.reduce((n, [, w]) => n + w, 0);
  for (const [k, w] of rows) if ((x -= w) < 0) return k;
  return rows.at(-1)[0];
}
/**
 * LA ESTATURA Y LA CONTEXTURA DE UN GRUPO, REPARTIDAS: con veinte personas al azar puede no salir ni una muy flaca ni una muy
 * gruesa. Aquí cada una toma su turno en las tablas `height` y `weight`, así que en todo guardarropa hay de todas y no van juntas
 * (los altos no son todos flacos). `slot` de `pool`.
 */
export function spread(wardrobe, slot, pool) {
  const R = weightsFor(wardrobe), from = (seedOf(wardrobe) % 97) / 97;
  return { height: quantile(R.height, (slot + 0.5) / pool), weight: quantile(R.weight, (slot * 0.61803398875 + from) % 1) };
}

/** Las ranuras que el catálogo de Tsuru reconoce (para la prueba y el editor). */
export const CATALOG_SLOTS = Object.keys(catalog.slots);
