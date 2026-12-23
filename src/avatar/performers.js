// src/avatar/performers.js — LOS ARTISTAS DEL PUERTO: gente con nombre y aspecto propio (DJ Urtech en la feria), no sacada de
// un guardarropa.
//
// Es un perfil de Tsuru más lo que Tsuru no trae —los audífonos, la camiseta sin mangas, la cadena—, y todo es data
// (`avatars.json → performers.<id>`): `profile`, `sleeveRows` (cuántas filas de manga le quedan), `bracelet` y `cells`, tramos
// de celdas por vista `[parte, fila0, fila1, col0, col1, tinta]` en la cuadrícula de Tsuru. `compose.js` lo pinta de último,
// así que el 3D, el 2D y el perfil lo llevan sin saber de él. Puro: sin DOM.
import AVATARS from "../assets/avatars.json" with { type: "json" };
import { normalizeAvatar } from "./tsuru/schema.js";

const looks = new Map();
/** El perfil de un artista, siempre el mismo objeto; null si no existe. */
export function performerLook(id) {
  const P = AVATARS.performers?.[id];
  if (!P) return null;
  if (!looks.has(id)) looks.set(id, { ...normalizeAvatar(P.profile), performer: id });
  return looks.get(id);
}

/** Lo suyo encima del dibujo de Tsuru. `T`: los verbos de `compose.js`. */
export function paintPerformer({ g, geo, p, view }, T) {
  const P = AVATARS.performers?.[p.performer];
  if (!P) return;
  for (const arm of geo.arms) {
    T.asArm(arm);
    const far = (hex) => (arm.far ? T.tone(hex, -0.2) : hex);
    if (P.sleeveRows != null) for (let r = arm.upper.r0 + P.sleeveRows; r <= arm.upper.r1; r++)
      for (let c = arm.upper.c0; c <= arm.upper.c1; c++) T.put(g, r, c, far(p.skin));
    if (P.bracelet && arm.id === P.bracelet.arm) for (let c = arm.lower.c0; c <= arm.lower.c1; c++) T.put(g, arm.lower.r1, c, far(P.bracelet.ink));
  }
  for (const [part, r0, r1, c0, c1, ink] of P.cells[view] || []) {
    T.as(part);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) T.put(g, r, c, P.inks[ink] || p.hair.color);
  }
}
