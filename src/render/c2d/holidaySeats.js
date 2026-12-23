import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { TURN, platform, saddle, bench, sleighFloor, canopyBase } from "../../domain/carousel.js";
import { buey, carreta } from "./carretas.js";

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

function deer(R, coat) {
  const hide = coat === "snow" ? ivory : V[coat];
  const tuft = coat === "snow" ? V.canopy : ivory;
  const z = saddle;
  const p = (x, y, h) => [x, y, z + h];
  const line = (pts, w, ink) => R.line(pts.map(q => p(...q)), w, ink);
  const dot = (x, y, h, r, ink) => R.dot(p(x, y, h), r, ink);
  const loft = (rows, ink) => {
    let last;
    for (const [x, h, rx, ry] of rows) {
      const ring = path(10, t => p(x + rx * Math.cos(t * TURN), ry * Math.sin(t * TURN), h));
      if (!last) R.poly(ring.slice(1), ink);
      else for (let i = 0; i < 10; i++) R.poly([last[i], last[i + 1], ring[i + 1], ring[i]], ink);
      last = ring;
    }
    R.poly(last.slice(1), ink);
  };
  loft([[-0.04,-0.69,0.4,0.14],[-0.03,-0.58,0.68,0.27],[-0.04,-0.29,0.77,0.325],[-0.05,-0.1,0.66,0.27],[-0.08,-0.04,0.42,0.2]], hide);
  loft([[0.45,-0.53,0.29,0.25],[0.51,-0.15,0.25,0.23],[0.62,0.26,0.187,0.17],[0.69,0.53,0.155,0.14]], hide);
  loft([[0.86,0.31,0.105,0.105],[0.85,0.4,0.265,0.165],[0.76,0.56,0.267,0.205],[0.69,0.69,0.16,0.137]], hide);
  loft([[0.99,0.318,0.09,0.105],[1.01,0.414,0.12,0.135],[1.02,0.467,0.074,0.088]], tuft);
  R.ball(p(1.12,0,0.452), 0.071, coat === "deer" ? V.carmine : dark);
  line([[-0.68,0,-0.19],[-0.92,0,-0.08],[-0.96,0,-0.015]],0.116,tuft);
  for (const s of [-1,1]) {
    const y = s * 0.183;
    // Corvejones, rodilla delantera y pezuñas en diagonales opuestas.
    for (const f of [-1,1]) {
      const high = s === f, x = f * (high ? 0.76 : 0.51), h = high ? -0.86 : -1.225;
      const knee = [x, y, h + 0.285], hoof = [x - (high ? 0.235 : 0.045), y, h];
      line([[f * 0.48,y,-0.4], [f * 0.515,y,-0.655], knee],0.164,hide);
      line([knee, hoof],0.114,hide);
      dot(...knee,0.107,hide);
      R.box(hoof[0],y,z+h-0.105,z+h+0.012,0.16,0.145,dark);
    }
    R.poly([p(0.57,y,-0.45),p(0.77,y * 0.69,0.34),p(0.81,0,0.28),p(0.77,0,-0.28)],tuft);
    line([[0.59,y*0.7,0.56],[0.45,y*1.7,0.69]],0.091,hide);
    dot(0.45,y*1.68,0.69,0.065,tuft);
    // Astas abiertas hacia los lados, por delante de la cabeza de quien monta.
    line([[0.69,y*0.51,0.62],[0.62,y*1.35,0.85],[0.48,y*2.1,1.02],[0.4,y*2.43,1.22]],0.082,antler);
    for (const [x,k,h] of [[0.64,1.26,0.82],[0.56,1.74,0.93],[0.47,2.1,1.04]]) {
      line([[x,y*k,h],[x+0.088,y*(k+0.2),h+0.12],[x+0.07,y*(k+0.26),h+0.255]],0.057,antler);
    }
    dot(0.837,y*1.06,0.562,0.055,dark);
    dot(0.854,y*1.26,0.583,0.022,ivory);
    line([[0.65,y,0.65],[0.745,y*1.15,0.419],[0.97,y*0.96,0.39],[1,0,0.316]],0.031,V.carmine);
    line([[0.75,y*1.15,0.423],[0.78,y,0.238],[0.26,y*1.44,0.083]],0.028,merlot);
    dot(0.753,y*1.19,0.418,0.051,gilt);
    line([[0.37,y*1.28,0.105],[0.59,y*1.25,0.015],[0.8,0,-0.03]],0.068,gold);
    dot(0.596,y*1.32,0.02,0.056,glint);
    // Manta roja, ribete de tachuelas y abeto bordado.
    const q = (x,h,d=0) => p(x-0.1,s*(0.339+d),h);
    const edge = [q(-0.358,-0.072),q(-0.306,-0.4),q(-0.21,-0.487),q(0,-0.52),q(0.21,-0.487),q(0.306,-0.4),q(0.358,-0.072)];
    R.poly(edge,scarlet);
    R.line(edge,0.054,gold);
    for (const pt of edge) R.dot(pt,0.046,glint);
    for (const h of [-0.15,-0.236]) R.poly([q(0,h,0.013),q(-0.108,h-0.17,0.013),q(0.108,h-0.17,0.013)],V.garland);
    line([[0.13,s*0.363,-0.06],[0.13,s*0.39,-0.58]],0.039,V.wood);
    R.box(0.13,s*0.39,z-0.59,z-0.54,0.193,0.09,gilt);
  }
  R.box(-0.1,0,z-0.13,z-0.046,0.718,0.69,scarlet);
  R.box(-0.1,0,z-0.05,z,0.52,0.48,merlot);
  line([[0.29,-0.18,-0.07],[0.29,-0.18,0.47],[0.29,0.18,0.47],[0.29,0.18,-0.07]],0.049,gilt);
  dot(0.8,0,-0.04,0.092,gilt);
}

function scroll(R, x, y, z, r, s) {
  R.line(path(16,t => {
    const a = TURN * 1.27 * t, k = r * (1 - 0.83 * t);
    return [x + s * k * Math.sin(a), y, z - k * Math.cos(a)];
  }),0.05,gilt);
}

// El panel exterior gira sobre su borde inferior y hace de puente.
export function gate(R) {
  R.box(0,0,0,0.48,1.42,0.075,V.lacquer);
  R.box(0,0,0.44,0.494,1.43,0.089,gilt);
  for (const s of [-1,1]) {
    scroll(R,0.192*s,-0.063,0.25,0.118,s);
    R.line([[0,-0.065,0.286],[0.22*s,-0.065,0.134],[0.53*s,-0.065,0.284]],0.031,gold);
    R.dot([0.53*s,-0.065,0.284],0.065,glint);
  }
}

export function sleighSeat(R) {
  R.box(-0.44,0,sleighFloor,bench,0.47,1.03,V.berry);
}

function sleigh(R) {
  const z = sleighFloor;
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
