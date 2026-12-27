// LA SALIDA DE LOS JUEGOS QUE DAN A LA ISLA — el portón de SALIDA de la montaña rusa y el de la Tuca Loca quedan al final de su pasillo
// (el puente colgante, el muelle), un poco antes de donde ese sendero se junta con los demás. Todo el pasillo es de quien sale: por
// ese portón no se entra. Cuáles son: `feriaAssets.json → $rides.trail.gates` ({ sendero: a cuántos metros de su punta }).
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import { isleOf } from "./isle.js";

let gates = null;
/** [{ id, p, n, a }]: su punto [u, v, alto], hacia dónde se sale y su rumbo, en el marco de la isla. */
export function exitGates() {
  return gates ??= Object.entries(FERIA.$rides.trail.gates).map(([id, backM]) => {
    const rows = isleOf(FERIA.iriria.view3d).trails.find((t) => t.id === id).rows; let i = rows.length - 1, d = 0;
    while (i > 0 && d < backM) { d += Math.hypot(rows[i].p[0] - rows[i - 1].p[0], rows[i].p[1] - rows[i - 1].p[1]); i--; }
    const { p, f } = rows[i], l = Math.hypot(f[0], f[1]), n = [f[0] / l, f[1] / l]; return { id, p, n, a: Math.atan2(n[1], n[0]) };
  });
}
/** Cuánto abre (0…1) con esta gente cerca (`[u, v, z]`): para quien viene por el pasillo, y hasta que termina de pasar. */
export function exitOpen(g, walkers) {
  let k = 0;
  for (const [u, v, z] of walkers) {
    const a = u - g.p[0], b = v - g.p[1], on = a * g.n[0] + b * g.n[1]; if (Math.abs(a * g.n[1] - b * g.n[0]) > 1.6 || Math.abs(z - g.p[2]) > 1.5) continue;
    k = Math.max(k, Math.min(1, on < 0 ? (on + 4) / 1.6 : (2 - on) / 0.9));
  }
  return k * k * (3 - 2 * k);
}
/** Lo que cierra el paso a quien viene de la isla: círculos [u, v, radio, alto del pie]. */
export const exitBars = () => exitGates().flatMap(({ p, n }) => [-1, 0, 1].map((e) => [p[0] - n[1] * e * 0.9, p[1] + n[0] * e * 0.9, 0.45, p[2]]));
