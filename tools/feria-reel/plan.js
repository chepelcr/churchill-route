// LAS TOMAS DEL REEL DE LA FERIA, sin navegador (lo lee también la mezcla de la música). Ver `shots.js`.
export const FPS = 30;
export const SHOTS = [
  // de la calle a la feria: se baja sobre el Paseo y se cruza el portón
  { id: "entrada", song: "bajamar", from: 22, bars: 4, ref: "entrada", look: "dj_urtech", warmS: 24, fovDeg: 76, path: [
    { b: 0, at: [34, -58, 30], look: ["entrada", 0, 22, 3] },
    { b: 1.3, at: [15, -36, 17], look: ["entrada", 0, 18, 4] },
    { b: 2.3, at: [3, -15, 4.6], look: ["entrada", 0, 30, 5] },
    { b: 2.9, at: [0, 2, 3.8], look: ["dj_urtech", 0, 0, 5] },
    { b: 4.3, at: [-3, 30, 4.4], look: ["dj_urtech", 0, 0, 5] } ] },
  // Viaje a Iriria: el tren atraviesa la cascada de luz (`set`: en qué metro de la vía empieza cada quien)
  { id: "iriria", song: "mar_de_leva", from: 24, bars: 2, ref: "iriria", warmS: 2, set: { iriria: { s: 414 } }, path: [
    { b: 0, at: [30, 7, 14], look: ["iriria", 14, 31, 10] },
    { b: 1, at: [25, 9, 13], look: ["iriria", 11, 33, 11] },
    { b: 2.2, at: [17, 8, 15], look: ["iriria", 8, 36, 13] } ] },
  // la vuelta de cabeza, junto al tablado
  { id: "loop", song: "mar_de_leva", from: 26, bars: 2, ref: "iriria", warmS: 2, set: { iriria: { s: 264 } }, path: [
    { b: 0, at: [38, -2, 8], look: ["iriria", 50, 17, 9] },
    { b: 1, at: [46, -4, 10], look: ["iriria", 53, 18, 12] },
    { b: 2.2, at: [57, -3, 13], look: ["iriria", 55, 18, 11] } ] },
  // el teleférico entrando a la montaña de las gemas: detrás de una góndola, por su mismo cable
  { id: "teleferico", song: "mar_de_leva", from: 28, bars: 4, ref: "teleferico", warmS: 2, fovDeg: 80, set: { teleferico: { line: 64, v: 4 } }, path: [
    { b: 0, at: [38.6, 26.2, 25.8], look: ["teleferico", 46.5, 33.8, 32] },
    { b: 1, at: [44.8, 32.6, 31.4], look: ["teleferico", 54, 39, 33.6] },
    { b: 2, at: [51.2, 37.2, 35], look: ["teleferico", 61, 44, 34] },
    { b: 3, at: [57.6, 41.6, 36], look: ["teleferico", 68, 48.6, 33.6] },
    { b: 4.4, at: [66, 47, 36], look: ["teleferico", 80, 50, 32] } ] },
  // el martillo dando la vuelta
  { id: "martillo", song: "barrio_carmen", from: 24, bars: 2, ref: "martillo", warmS: 24, path: [
    { b: 0, at: [14, 20, 3], look: ["martillo", 0, 0, 10] },
    { b: 1, at: [4, 23, 5], look: ["martillo", 0, 0, 10] },
    { b: 2.2, at: [-10, 22, 9], look: ["martillo", 0, 0, 10] } ] },
  // los del frente se ven desde la calle, con la feria y el show de fondo
  { id: "barco", song: "barrio_carmen", from: 26, bars: 2, ref: "barco", warmS: 65, path: [
    { b: 0, at: [13, -14, 3.6], look: ["barco", 0, 0, 5] },
    { b: 1, at: [3, -16, 5], look: ["barco", 0, 0, 5] },
    { b: 2.2, at: [-9, -15, 7], look: ["barco", 0, 0, 5] } ] },
  // la rueda, de lado y de abajo hacia arriba
  { id: "rueda", song: "barrio_carmen", from: 28, bars: 2, ref: "rueda", warmS: 16, path: [
    { b: 0, at: [-15, -14, 3], look: ["rueda", 0, 0, 8] },
    { b: 1, at: [-19, -4, 9], look: ["rueda", 0, 0, 10] },
    { b: 2.2, at: [-17, 9, 18], look: ["rueda", 0, 0, 10] } ] },
  { id: "tazas", song: "faro", from: 24, bars: 2, ref: "tazas", warmS: 14, path: [
    { b: 0, at: [-12, -11, 3.4], look: ["tazas", 0, 0, 2.6] },
    { b: 1, at: [0, -14.5, 5], look: ["tazas", 0, 0, 2.6] },
    { b: 2.2, at: [12, -9, 9], look: ["tazas", 0, 0, 2] } ] },
  { id: "carrusel", song: "faro", from: 26, bars: 2, ref: "carrusel", warmS: 14, path: [
    { b: 0, at: [-12, -10, 2.6], look: ["carrusel", 0, 0, 3.4] },
    { b: 1, at: [-2, -14, 3], look: ["carrusel", 0, 0, 3.6] },
    { b: 2.2, at: [10, -13, 5], look: ["carrusel", 0, 0, 3.6] } ] },
  // el pulpo, rodeado
  { id: "pulpo", song: "faro", from: 28, bars: 2, ref: "pulpo", warmS: 14, path: [
    { b: 0, at: [13, -13, 3.4], look: ["pulpo", 0, 0, 5] },
    { b: 1, at: [0, -17, 6], look: ["pulpo", 0, 0, 5] },
    { b: 2.2, at: [-14, -12, 9], look: ["pulpo", 0, 0, 5] } ] },
  // y al final, DJ Urtech: por encima del público, hasta la mesa, y para atrás con todo el show
  { id: "dj", song: "zinc", from: 22, bars: 8, ref: "dj_urtech", warmS: 14, fovDeg: 72, path: [
    { b: 0, at: [24, -58, 12], look: ["dj_urtech", 0, 0, 5] },
    { b: 1.6, at: [11, -38, 7.5], look: ["dj_urtech", 0, 0, 5] },
    { b: 3.2, at: [5, -23, 5], look: ["dj_urtech", 0, -8, 4.4] },
    { b: 4.4, at: [-1, -18.5, 4.6], look: ["dj_urtech", 0, -8, 4] },
    { b: 5.6, at: [-4.5, -20.5, 5], look: ["dj_urtech", 0, -8, 4.2] },
    { b: 7, at: [-3, -32, 8], look: ["dj_urtech", 0, 0, 5] },
    { b: 9, at: [0, -46, 12], look: ["dj_urtech", 0, 0, 6] } ] },
];
export const BARS = SHOTS.reduce((n, s) => n + s.bars, 0);
/** La música: cada canción entra con sus tomas (`tools/render-dj.mjs`). */
export const MIX = SHOTS.reduce((out, { song, from, bars }) => {
  const last = out.at(-1); if (last?.song === song && last.from + last.bars === from) last.bars += bars; else out.push({ song, from, bars }); return out;
}, []);
