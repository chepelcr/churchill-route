// EL AÑO NUEVO: cuándo es (`simulation.json → newYearShow.from/to`, con la hora del servidor) y lo que pone en la playa del Faro,
// en la misma forma que lo de una temporada (`seasons.js → seasonFixtures`), para que lo pinten y lo esquiven igual.
import SIM from "./simulation.json" with { type: "json" };
import { WORLD2D as W } from "../world2d/index.js";

const NY = SIM.newYearShow, FROM = Date.parse(NY.from), TO = Date.parse(NY.to), ppm = W.PX_PER_M, RAD = Math.PI / 180;
// `seasons.js` nos lee para pintar; la hora se la pide ella misma al servidor y la deja aquí
let clock = Date.now;
export const setNewYearClock = (fn) => { clock = fn; };
export const newYearOn = (now = clock()) => now >= FROM && now < TO;
export const newYearClock = () => clock();

let props = null;
/** El año en luces y las dos torres de sonido: [] fuera de la fiesta. */
export function newYearProps() {
  if (!newYearOn()) return [];
  if (props) return props;
  const f = W.landmarkById("faro"); if (!f) return [];
  const put = (kind, id, [u, v], deg, S) => ({ kind, id, season: "ano-nuevo", x: f.x + u * ppm, y: f.y + v * ppm, angle: deg * RAD, bulbs: 0, widthM: 2, ...S });
  const S = NY.speakers;
  return props = [put("year-sign", "ano-en-luces", NY.sign.offM, NY.sign.angleDeg, { ...NY.sign, text: NY.year }),
    // se cierran hacia el público: la de la izquierda gira a un lado y la de la derecha al otro
    ...S.offM.map((at, i) => put("park-speaker", `sonido-${i}`, at, S.angleDeg + (i ? 1 : -1) * S.toeDeg, S))];
}
/** Los discos sólidos de eso: `{ x, y, r }` en px. */
export function newYearSolids() {
  return newYearProps().flatMap((q) => {
    if (q.kind === "park-speaker") return [{ x: q.x, y: q.y, r: q.widthM * 0.72 * ppm }];
    const c = Math.cos(q.angle), s = Math.sin(q.angle);
    return [-4, -2.4, -0.8, 0.8, 2.4, 4].map((u) => ({ x: q.x + u * c * ppm, y: q.y + u * s * ppm, r: 0.95 * ppm }));
  });
}
