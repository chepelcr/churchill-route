// LA CARRETA DEL CARRUSEL, SUS MEDIDAS DERIVADAS (metros, en el marco de la montura): lo que tienen que saber igual el
// pintor (`render/c2d/carretas.js`) y quien se sube (`game/feriaMotion.js`). Puro; las cifras, en `materials.json`.
import MATERIALS from "../assets/materials.json" with { type: "json" };
import { platform } from "./carousel.js";

const C = MATERIALS.carousels.rides.cart, R = C.ramp;
export const cartFloor = platform + C.floorM;
/** La bisagra de la compuerta de adelante, del lado de la pasarela. */
export const rampHinge = [C.lengthM / 2 + 0.02, -(C.widthM - R.wM) / 2, platform + C.beamM[1] + 0.03];
const dip = Math.asin((rampHinge[2] - platform) / R.lenM);
/** Hasta dónde llega su pie, bajada. */
export const rampRun = Math.cos(dip) * R.lenM;
/** Cuánto va echada hacia adelante (radianes desde parada): `k` 0 cerrada, 1 abajo, apoyada en el plato. */
export const rampLean = (k) => R.leanDeg * Math.PI / 180 * (1 - k) + (Math.PI / 2 + dip) * k;
