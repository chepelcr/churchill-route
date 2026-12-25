// EL ATRACADERO QUE SUBE Y BAJA — el ferry flota, así que su cubierta sube y baja con la marea; el muelle no. Entre los dos va la
// PLATAFORMA DE ENTRADA: con bisagra en el muelle y apoyada en la rampa del ferry, así que su inclinación es la que pida el agua en
// ese momento. De aquí leen el dibujo (`c2d/structures.js → drawLink`), la altura de quien la cruza y qué suelo queda abierto
// debajo (`coast.js`). Medidas: `materials.json → structure.ferry.model` (`rampM`, `linkM`).
import MATERIALS from "../assets/materials.json" with { type: "json" };
import { WORLD2D as W } from "../world2d/index.js";
import { ferries, routeHeading, routePoint } from "./ferries.js";

export const FM = MATERIALS.structure.ferry.model;
const ppm = W.PX_PER_M;
let list = null;
/** Los atracaderos: el casco amarrado (`x`, `y`, `a`, medio largo y ancho) y su plataforma (`tip` la punta, `ux,uy` hacia tierra). */
export function docks() {
  if (list) return list;
  list = [];
  for (const f of ferries()) for (const s of f.oneWay ? [f.dock, f.total] : [f.dock]) {
    const q = s === f.dock && f.moor ? f.moor : routePoint(f, s), a = q === f.moor ? q.a : routeHeading(f, s), e = s === f.dock ? -1 : 1, ux = Math.cos(a) * e, uy = Math.sin(a) * e, L = f.dl / 2, out = L + (FM.rampM - 0.4) * ppm, len = FM.linkM * ppm;
    list.push({ id: `${f.id}:${s === f.dock ? "a" : "b"}`, f, x: q.x, y: q.y, ux, uy, L, B: f.dw / 2, tip: [q.x + ux * out, q.y + uy * out], hinge: [q.x + ux * (out + len), q.y + uy * (out + len)], len, half: f.dw / 2 * FM.rampK * 1.12, r: out + len + 20 });
  }
  return list;
}
/** ¿Qué hay en (x, y)?: `{ D, hull }` bajo el casco amarrado, `{ D, t }` en la plataforma (0 la bisagra, 1 la punta), o null. */
export function dockAt(x, y, pad = 0) {
  for (const D of docks()) {
    const dx = x - D.x, dy = y - D.y; if (Math.abs(dx) > D.r || Math.abs(dy) > D.r) continue;
    const u = dx * D.ux + dy * D.uy, v = Math.abs(dy * D.ux - dx * D.uy), out = D.r - 20 - D.len;
    if (Math.abs(u) <= D.L + pad && v <= D.B + pad) return { D, hull: true };
    if (u > 0 && u <= out + D.len && v <= D.half + pad) return { D, t: Math.min(1, (out + D.len - u) / D.len) };
  }
  return null;
}
