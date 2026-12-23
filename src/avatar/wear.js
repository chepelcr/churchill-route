// src/avatar/wear.js — LO QUE SE PONE ENCIMA DE TSURU: los audífonos, la camiseta sin mangas, la cadena y la pulsera de DJ
// Urtech, que también se compran. El dibujo es data (`avatars.json → wear`) y `compose.js` lo pinta de último, así que el 3D,
// el 2D, el perfil y la tienda lo llevan sin saber de él. Un perfil lo lleva en `wear: [ids]`. Puro: sin DOM.
import AVATARS from "../assets/avatars.json" with { type: "json" };
import { catalog } from "./tsuru/schema.js";

const PIECES = AVATARS.wear;
export const WEAR = Object.keys(PIECES).filter((id) => id[0] !== "_");
export const accessoryGroup = (id) => catalog.slots.accessory.find((a) => a.id === id)?.group;

/** Viste un perfil con las piezas `ids`. Lo que ocupaba su zona (el gorro bajo los audífonos) se guarda mientras tanto. */
export function wearPieces(profile, ids) {
  if (!ids.length) return profile;
  const out = { ...profile, wear: ids }, clears = ids.map((id) => PIECES[id].clears);
  out.accessories = profile.accessories.filter((a) => !clears.includes(accessoryGroup(a.id)));
  const top = ids.map((id) => PIECES[id].top).find(Boolean);
  if (top) { if (out.dress) out.bottom = { id: "jeans" }; out.dress = null; out.top = top; }
  return out;
}

/** El equipo con una pieza puesta o quitada: los audífonos piden la cabeza libre; la camiseta sin mangas, el torso. */
export function toggleWear(gear, id, on = !gear[id]) {
  const out = { ...gear, [id]: on };
  if (on && id === "headphones") out.hat = null;
  if (on && id === "sleeveless") { out.jersey = null; out.suit = false; }
  return out;
}

/** Un accesorio de Tsuru puesto o quitado: uno por zona y hasta el tope del catálogo (null si ya no cabe). */
export function toggleAccessory(profile, id, on = !profile.accessories.some((a) => a.id === id)) {
  const kept = profile.accessories.filter((a) => a.id !== id && !(on && accessoryGroup(a.id) === accessoryGroup(id)));
  if (!on) return { ...profile, accessories: kept };
  if (kept.length >= catalog.limits.accessories) return null;
  const { tint, color } = catalog.slots.accessory.find((a) => a.id === id);
  return { ...profile, accessories: [...kept, tint === false ? { id } : { id, color }] };
}

/** Tramos de celdas de una vista: `[parte, fila0, fila1, col0, col1, tinta]`. */
export function paintCells({ g, p }, T, cells, inks) {
  for (const [part, r0, r1, c0, c1, ink] of cells || []) {
    T.as(part);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) T.put(g, r, c, inks?.[ink] || p.hair.color);
  }
}

/** Una pieza encima del dibujo de Tsuru. `T`: los verbos de `compose.js`. */
export function paintWear(ctx, T, id) {
  const { g, geo, p, view } = ctx, P = PIECES[id];
  for (const arm of geo.arms) {
    const far = (hex) => (arm.far ? T.tone(hex, -0.2) : hex);
    T.asArm(arm);
    if (P.sleeveRows != null) for (let r = arm.upper.r0 + P.sleeveRows; r <= arm.upper.r1; r++)
      for (let c = arm.upper.c0; c <= arm.upper.c1; c++) T.put(g, r, c, far(p.skin));
    if (P.arm === arm.id) for (let c = arm.lower.c0; c <= arm.lower.c1; c++) T.put(g, arm.lower.r1, c, far(P.ink));
  }
  paintCells(ctx, T, P.cells?.[view], P.inks);
}
