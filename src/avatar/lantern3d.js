// src/avatar/lantern3d.js — EL FAROL EN 3D: el regalo de un rey del pesebre hecho farol.
//
// La forma es la del regalo (`costumes.js → giftBody`: el cofre, el vaso o el relicario, la misma geometría que
// llevan Melchor, Gaspar y Baltasar), el sello va en las cuatro caras con su estrella de 4, 6 u 8 puntas y su luz
// al centro, y arriba una argolla para colgarlo. Lo usan la mano del personaje y el bastón (`heldPieces`), el
// taller de faroles (`render/three/lanternTurntable.js`) y el vehículo. Las tintas salen de `villaLights.js →
// lanternDesign`, que las lee del pesebre.
import AVATARS from "../assets/avatars.json" with { type: "json" };
import { mesh, giftBody, giftInks, tube } from "./costumes.js";
import { lanternDesign, sealPoints } from "../domain/villaLights.js";

const SIZE = AVATARS.costumes.gift.sizeCells;   // [fondo, alto, ancho] del regalo, en celdas
const TOP = 2.9;                                 // lo más alto del cuerpo (el vaso), sobre su centro
const TAU = Math.PI * 2;
// EL SELLO VA AL CENTRO DE SU CARA, no al del regalo: el cofre tiene la tapa arriba y la cara es la caja de abajo;
// el vaso y el relicario, su piso más ancho. Alturas sobre el centro del regalo, en celdas (`costumes.js → giftBody`)
export const SEAL_Y = { chest: -0.58, vessel: -0.16, reliquary: -0.07 };
const rgb = (hex) => { const n = parseInt(hex.slice(1, 7), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

/**
 * UN SELLO EN UNA CARA: estrella de `points` puntas (4 es el rombo) de radio `r`, en el plano perpendicular al eje
 * `axis` (0 = x, 2 = z) del lado `sign`, centrada en `c`.
 */
function seal(m, c, r, color, points, axis, sign) {
  const n = points === 4 ? 4 : points * 2;
  const at = (i) => {
    const a = (i / n) * TAU, rr = n > 4 && i % 2 ? r * 0.42 : r;
    const p = [...c];
    p[1] += rr * Math.cos(a);
    p[axis === 0 ? 2 : 0] += rr * Math.sin(a) * (axis === 0 ? 1 : -1);
    return p;
  };
  // las dos caras: el sello es una lámina y se ve igual de cualquier lado
  for (let i = 0; i < n; i++) { m.tri(c, at(i), at(i + 1), color); m.tri(c, at(i + 1), at(i), color); }
}

/**
 * LAS DOS MALLAS DEL FAROL (`{ lit, glow }`, en celdas): el cuerpo con la luz del sol y lo que brilla solo (el
 * centro de cada sello). El origen es el punto de donde cuelga —lo alto de la argolla— y el farol baja hacia -y,
 * con el frente hacia +x. `scale` lo agranda o achica entero.
 */
export function lanternMeshes(kit, scale = 1) {
  const d = lanternDesign(kit);
  const ink = giftInks(d.color, { trim: d.trim, accent: d.accent, seal: d.enamel, glow: d.glow });
  const lit = mesh(), glow = mesh();
  const [depth, , width] = SIZE;
  // el cuerpo cuelga bajo la argolla: su centro, `TOP` más la argolla por debajo del origen
  const ring = 1.1, cy = -(TOP + ring * 1.6);
  const center = [0, cy, 0];
  giftBody(lit, center, SIZE, d.shape, ink);
  // el sello en las cuatro caras: el herraje, el esmalte y la luz
  const points = sealPoints(d.motif);
  const faces = [[0, 1, depth / 2], [0, -1, depth / 2], [2, 1, width / 2], [2, -1, width / 2]];
  for (const [axis, sign, half] of faces) {
    const c = [0, cy + SEAL_Y[d.shape], 0];
    c[axis] = sign * half;
    const o = (k) => { const q = [...c]; q[axis] += sign * k; return q; };
    seal(lit, o(0.08), 1.09, ink.metal, points, axis, sign);
    seal(lit, o(0.10), 0.71, ink.enamel, 4, axis, sign);
    seal(glow, o(0.12), 0.39, ink.glow, points === 6 ? 4 : 6, axis, sign);
  }
  // la argolla: un poste corto desde la tapa y un aro de herraje arriba
  const lidTop = cy + TOP;
  tube(lit, [[0, lidTop - 0.2, 0], [0, -ring * 1.9, 0]], 0.26, ink.metal, 6);
  const loop = Array.from({ length: 17 }, (_, i) => {
    const a = (i / 16) * TAU;
    return [0, -ring + ring * Math.cos(a) * 0.9, ring * Math.sin(a) * 0.9];
  });
  tube(lit, loop, 0.2, ink.metal, 6);
  if (scale !== 1) for (const M of [lit, glow]) for (let i = 0; i < M.positions.length; i++) M.positions[i] *= scale;
  for (const M of [lit, glow]) { delete M.tri; delete M.quad; delete M.quad2; }
  return { lit, glow, design: d, heightCells: (-cy + 2.3) * scale };
}

/** El alto del farol entero (argolla incluida), en celdas, a escala 1: para encuadrarlo. */
export const LANTERN_HEIGHT_CELLS = TOP + 1.1 * 1.6 + 2.3;
export const lanternGlowColor = (kit) => rgb(lanternDesign(kit).glow);
