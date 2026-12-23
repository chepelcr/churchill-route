// src/avatar/performers.js — LOS ARTISTAS DEL PUERTO: gente con nombre y aspecto propio (DJ Urtech en la feria), no sacada de
// un guardarropa.
//
// Es un perfil de Tsuru más las piezas que lleva encima (`wear.js`: los audífonos, la camiseta sin mangas, la cadena) y lo
// que es sólo suyo (`cells`), y todo es data (`avatars.json → performers.<id>`). `compose.js` lo pinta de último,
// así que el 3D, el 2D y el perfil lo llevan sin saber de él. Puro: sin DOM.
import AVATARS from "../assets/avatars.json" with { type: "json" };
import { normalizeAvatar } from "./tsuru/schema.js";
import { paintCells, paintWear } from "./wear.js";

const looks = new Map();
/** El perfil de un artista, siempre el mismo objeto; null si no existe. */
export function performerLook(id) {
  const P = AVATARS.performers?.[id];
  if (!P) return null;
  if (!looks.has(id)) looks.set(id, { ...normalizeAvatar(P.profile), performer: id, wear: P.wear });
  return looks.get(id);
}

/** Lo suyo encima del dibujo de Tsuru: las piezas que lleva y sus propias celdas. `T`: los verbos de `compose.js`. */
export function paintExtras(ctx, T) {
  const P = AVATARS.performers?.[ctx.p.performer];
  if (P) paintCells(ctx, T, P.cells[ctx.view]);
  for (const id of ctx.p.wear || []) paintWear(ctx, T, id);
}
