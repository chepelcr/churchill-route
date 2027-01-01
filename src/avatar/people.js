// src/avatar/people.js — LA GENTE DEL PUERTO, VESTIDA POR SU IDENTIDAD.
//
// Cada persona que el juego dibuja es un avatar de Tsuru elegido de su GUARDARROPA (`avatars.json →
// wardrobes`, nombrado por su tipo en `npcTypes.json`) con su identidad como semilla: el mismo peatón se ve
// igual cada cuadro, y el grupo de cada guardarropa es finito (`pool`), así el caché de modelos 3D no talla
// uno por persona. Y de cada aspecto salen las TINTAS planas con que el lienzo 2D la dibuja de lejos
// (`avatarInks`): la camisa, el pantalón o la falda, la piel, el pelo o el sombrero, el bolso.
//
// Puro: sin DOM. La identidad puede ser cualquier cosa estable (un número, un texto, un id).
import AVATARS from "../assets/avatars.json" with { type: "json" };
import { randomAvatar, seedOf, spread } from "./random.js";
import { avatarKey, pieceColor, crownRows } from "@chepelcr/tsuru-design-system/avatar3d";

const looks = new Map();

/** El aspecto de alguien de un guardarropa, por su identidad. Siempre el mismo objeto para la misma persona. */
export function lookFor(wardrobe, identity) {
  const id = AVATARS.wardrobes?.[wardrobe] ? wardrobe : "puerto";
  const pool = AVATARS.wardrobes[id].pool || 24;
  const slot = seedOf(String(identity ?? 0)) % pool;
  // quien tiene nombre (Piri) conserva su cuerpo; los demás se reparten la estatura y la contextura
  const key = `${id}:${slot}`, own = AVATARS.builds[identity], name = own ? `${key}:${identity}` : key;
  let look = looks.get(name);
  if (!look) { look = inMood({ ...randomAvatar(key, id), ...(own || spread(id, slot, pool)) }, moodOf(id, slot)); looks.set(name, look); }
  return look;
}

/** La cara de cada quien, fija como su ropa: cuántos sonríen y cuántos se ríen lo dice su guardarropa (`moods`: fracciones). */
function moodOf(id, slot) {
  const { happy = 0, joy = 0 } = AVATARS.moods[id] || AVATARS.moods.todos, k = (slot * 0.61803398875 + 0.13) % 1;
  return k < joy ? "joy" : k < joy + happy ? "happy" : null;
}
const moody = new WeakMap();
/** El mismo aspecto con esa cara (`happy` sonríe, `joy` se ríe; null, seria). Siempre el mismo objeto para la misma pareja. */
export function inMood(look, mood) {
  if (!look || (look.mood || null) === (mood || null)) return look;
  let faces = moody.get(look);
  if (!faces) moody.set(look, (faces = {}));
  if (!mood) { const { mood: _, ...plain } = look; return (faces.plain ??= plain); }
  return (faces[mood] ??= { ...look, mood });
}

/** La identidad de una persona del juego: lo que tenga de estable, en ese orden. */
export function identityOf(pe) {
  return pe.seed ?? pe.id ?? pe.name ?? (Number.isFinite(pe.hue) ? Math.round(pe.hue * 997) : `${Math.round(pe.x)}:${Math.round(pe.y)}`);
}

const DARK = 0.7;
const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16), f = (v) => Math.round(v * k).toString(16).padStart(2, "0");
  return `#${f(n >> 16 & 255)}${f(n >> 8 & 255)}${f(n & 255)}`;
};
const inks = new Map();

/**
 * Las tintas planas de un aspecto, para la figura de cajas del lienzo (`people3d.js`): la de arriba y la de
 * abajo con su costado más oscuro, la piel, el pelo (o el sombrero, que desde arriba es lo que se ve) y el
 * bolso. Cacheadas por aspecto.
 */
export function avatarInks(profile) {
  const key = avatarKey(profile);
  let k = inks.get(key);
  if (k) return k;
  const upper = profile.dress ? pieceColor("dress", profile.dress) : pieceColor("top", profile.top);
  const lower = profile.dress ? pieceColor("dress", profile.dress) : pieceColor("bottom", profile.bottom);
  const head = profile.accessories.find((a) => a.id === "hat" || a.id === "cap");
  k = {
    body: upper, bodySide: shade(upper, DARK),
    pants: lower, pantsSide: shade(lower, DARK),
    skin: profile.skin,
    hair: profile.hair.style === "bald" ? profile.skin : profile.hair.color,
    hat: head ? { brim: pieceColor("accessory", head), crown: shade(pieceColor("accessory", head), 0.85), cap: head.id === "cap" } : null,
    bag: profile.bag ? pieceColor("bag", profile.bag) : null,
    shoe: pieceColor("shoes", profile.shoes),
    chair: profile.wheelchair.enabled ? profile.wheelchair.color : null,
    // LA ESTATURA Y LA COMPLEXIÓN, en fracciones de la coronilla de referencia (`voxel.js → crownRows`): por
    // cada paso, una fila más en la canilla y otra en el torso, y una columna más a cada lado
    // (`compose.js → proportion`). El lienzo las multiplica por la estatura con que dibuja.
    riseK: (profile.height || 0) / crownRows(), girthK: (profile.weight || 0) / crownRows(),
  };
  inks.set(key, k);
  return k;
}
