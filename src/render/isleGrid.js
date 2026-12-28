// El cerro y las láminas de agua comparten las mismas líneas en planta.
import FERIA from "./c2d/feriaAssets.json" with { type: "json" };

export function gridOf(I) {
  const side = Math.max(1, Math.round(I.blockM[0] / I.cellM)) * I.cellM;
  return { side, u: I.cliff.u[0], v: I.cliff.v };
}

const grid = gridOf(FERIA.iriria.view3d.isle);
export const WATER_CELL_M = grid.side;

// Origen en metros del mundo y ejes de la isla, tanto en WebGL como en el lienzo.
export function waterFrame(f, ppm) {
  if (!f) return [0, 0, 1, 0];
  const { x, y, c, s } = f, { u, v } = grid;
  return [x / ppm + u * c - v * s, y / ppm + u * s + v * c, c, s];
}
