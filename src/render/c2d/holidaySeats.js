import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { TURN, platform, saddle, bench, sleighFloor, sleighK, sleighHK, sleighSeatU, canopyBase, deerSlimK, girthM, stirrup } from "../../domain/carousel.js";
import { buey, carreta } from "./carretas.js";
import { animalCells, mountCells } from "./voxelAnimal.js";

const V = MATERIALS.seasons.villa;
const { bronze, gold, gilt, glint, scarlet, merlot, dark, ivory, antler } = V;
const path = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));

// Marco tangente a la órbita. +x es la marcha, -y da a la pasarela.
// LA BARRA ATRAVIESA AL VENADO delante de la montura, como en un carrusel de verdad: es de donde se agarra quien
// monta. Va unida al animal y sube y baja con él, así que es más larga que el hueco entre el plato y el techo: lo que
// sobra entra por el plato y por el techo, donde la esperan sus casquillos (`bushings`, fijos).
export const poleU = 0.3;
const poleBottom = platform - 0.5, poleTop = canopyBase + 0.5;
export function pole(R) {
  const x = poleU;
  R.line([[x, 0, poleBottom], [x, 0, poleTop]], 0.075, bronze);
  R.line(path(150, t => [x + 0.042 * Math.cos(19 * TURN * t), 0.042 * Math.sin(19 * TURN * t), poleBottom + (poleTop - poleBottom) * t]), 0.042, gilt);
}
// Los casquillos de la barra: en el plato y bajo el alero, quietos mientras la barra corre por ellos.
export function bushings(R) {
  for (const h of [platform, canopyBase - 0.2]) {
    R.line([[poleU, 0, h], [poleU, 0, h + 0.2]], 0.128, gold);
    R.dot([poleU, 0, h + 0.1], 0.107, bronze);
  }
}

/** EL VENADO: el mismo cuerpo de los animales del pesebre (`voxelAnimal.js`), con el cuello en alto y sus astas, y su arreo de fiesta. */
function deer(R, coat) {
  const snow = coat === "snow", hide = snow ? ivory : V[coat], tuft = snow ? V.canopy : ivory, { c, put } = mountCells(R, platform, saddle - platform);
  animalCells({ coats: [hide, V.deerShade[coat], tuft], hoof: dark, muzzle: tuft, antler, slim: deerSlimK }, put, { eye: dark, nostril: coat === "deer" ? V.carmine : dark });
  if (coat === "deer") put(0, 10.8, 14.2, 1.5, 0.9, 1.4, V.carmine);
  const at = (u, v, z) => [v * c, -u * c, platform + z * c], line = (pts, w, ink) => R.line(pts.map((q) => at(...q)), w, ink);
  // la manta roja, con su ribete de tachuelas y un abeto bordado
  const W = 4.35 * deerSlimK;   // media manta
  put(0, -1.2, 7.6, W * 2, 6.4, 5.6, scarlet); put(0, -1.2, 13, 5.2 * deerSlimK, 4.6, 0.45, merlot);
  for (const s of [-1, 1]) {
    for (const z of [7.6, 12.9]) put(s * (W + 0.01), -1.2, z, 0.2, 6.5, 0.5, gold);
    for (const v of [-4.3, 1.9]) put(s * (W + 0.01), v, 7.6, 0.2, 0.5, 5.6, gold);
    for (let i = 0; i < 7; i++) put(s * (W + 0.11), -4.3 + i * 1.03, 7.62, 0.2, 0.42, 0.42, glint);
    for (const [z, w] of [[8.7, 3], [9.7, 2], [10.7, 1]]) put(s * (W + 0.05), -1.2, z, 0.16, w, 1, V.garland);
    put(s * (W + 0.07), -1.2, 11.7, 0.18, 0.6, 0.6, glint);
    const z = (stirrup - platform) / c, out = s * (girthM / c + 1.6);   // el estribo, donde queda la planta
    line([[s * (W + 0.2), 0.8, 12.8], [out, 1.2, z]], 0.04, V.wood); put(out, 1.2, z - 0.55, 2.6, 1.7, 0.5, gilt);
    line([[s * 2.6, 9.2, 14.6], [s * 2.3, 4, 14.2], [s * 1.7, 1, 13.6]], 0.035, merlot);
  }
  // el collar con su campana y la jáquima
  put(0, 5, 10.6, 4.5, 3.9, 1, gold); put(0, 7.1, 9.6, 1.1, 0.9, 1.1, gilt); put(0, 9.3, 14.9, 5.2, 0.7, 0.5, V.carmine);
  line([[-1.6, 2.6, 12.6], [-1.6, 2.6, 17], [1.6, 2.6, 17], [1.6, 2.6, 12.6]], 0.049, gilt);
}

function scroll(R, x, y, z, r, s) {
  R.line(path(16,t => {
    const a = TURN * 1.27 * t, k = r * (1 - 0.83 * t);
    return [x + s * k * Math.sin(a), y, z - k * Math.cos(a)];
  }),0.05,gilt);
}

// El mismo aparejo con el trineo agrandado: a lo largo y a lo ancho todo; a lo alto, lo que está sobre su piso `z`
const roomy = (R, z) => {
  const h = (q) => (q > z ? z + (q - z) * sleighHK : q), at = (p) => [p[0] * sleighK, p[1] * sleighK, h(p[2])];
  return { box: (u, v, z0, z1, w, d, ink) => R.box(u * sleighK, v * sleighK, h(z0), h(z1), w * sleighK, d * sleighK, ink), poly: (pts, ink) => R.poly(pts.map(at), ink), line: (pts, w, ink) => R.line(pts.map(at), w, ink), dot: (p, r, ink) => R.dot(at(p), r, ink) };
};

// El panel exterior gira sobre su borde inferior y hace de puente.
export function gate(R0) {
  const R = roomy(R0, 0);
  R.box(0,0,0,0.48,1.42,0.075,V.lacquer);
  R.box(0,0,0.44,0.494,1.43,0.089,gilt);
  for (const s of [-1,1]) {
    scroll(R,0.192*s,-0.063,0.25,0.118,s);
    R.line([[0,-0.065,0.286],[0.22*s,-0.065,0.134],[0.53*s,-0.065,0.284]],0.031,gold);
    R.dot([0.53*s,-0.065,0.284],0.065,glint);
  }
}

export function sleighSeat(R) {
  R.box(sleighSeatU,0,sleighFloor,bench,0.62,1.03*sleighK,V.berry);
}

function sleigh(R0) {
  const z = sleighFloor, R = roomy(R0, z);
  R.box(0,0,z-0.093,z,1.94,1.19,merlot);
  R.box(-0.705,0,z,bench+0.374,0.099,1.05,merlot);
  R.box(0.905,0,z,z+0.645,0.1,1.15,V.lacquer);
  for (const s of [-1,1]) {
    const y = 0.586 * s;
    const side = (coords) => {
      const edge = coords.map(([x,h])=>[x,y,h+z]);
      R.poly(edge,V.lacquer);
      R.line(edge,0.065,gold);
    };
    side([[-0.704,0],[-0.704,0.57],[-0.83,1.015],[-1.04,1.134],[-0.981,0.25],[-0.897,0],[-0.704,0]]);
    side([[0.704,0],[0.704,0.545],[0.838,0.89],[0.953,0.888],[1.03,0.22],[0.95,0],[0.704,0]]);
    if (s > 0) side([[-0.73,0],[-0.73,0.62],[-0.45,0.41],[0.39,0.41],[0.73,0.59],[0.73,0]]);
    scroll(R,-1.015,y,z+1.04,0.116,-1);
    scroll(R,0.946,y,z+0.82,0.102,1);
    R.line([[-1.07,y,platform+0.04],[0.86,y,platform+0.04]],0.071,gold);
    scroll(R,0.86,y,platform+0.25,0.21,1);
  }
  // Paquetes tras el respaldo.
  for (const [y,h,ink] of [[-0.31,0.38,V.garland],[0,0.545,scarlet],[0.312,0.254,V.teal]]) {
    const top = z+0.742+h;
    R.box(-0.89,y,z+0.725,top,0.286,0.29,ink);
    R.box(-0.89,y,z+0.725,top+0.008,0.3,0.056,gilt);
    R.box(-0.89,y,top-0.047,top+0.012,0.052,0.307,gold);
    R.dot([-0.89,y,top+0.046],0.083,gilt);
  }
}

/** Una montura por su nombre: `carreta:<pintura>` o `buey:<pelaje>` (`carretas.js`), `sleigh` o un venado (`snow`, `deer`, `chestnut`). */
export function holidaySeat(R, type, orbitM) {
  const [kind, which] = type.split(":");
  if (kind === "sleigh") sleigh(R);
  else if (kind === "carreta") carreta(R, which, orbitM);
  else if (kind === "buey") buey(R, which);
  else deer(R, type);
}
