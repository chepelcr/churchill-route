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
  // los juegos del frente se ven desde la calle, con la feria y el show de fondo
  // la rueda, de abajo hacia arriba
  { id: "rueda", song: "mar_de_leva", from: 24, bars: 2, ref: "rueda", warmS: 16, path: [
    { b: 0, at: [-13, -13, 3], look: ["rueda", 0, 0, 8] },
    { b: 1, at: [-4, -18, 9], look: ["rueda", 0, 0, 10] },
    { b: 2.2, at: [8, -18, 18], look: ["rueda", 0, 0, 10] } ] },
  // el Gusanito, al paso del tren
  { id: "gusano", song: "mar_de_leva", from: 26, bars: 2, ref: "gusano", warmS: 14, path: [
    { b: 0, at: [20, -15, 8], look: ["gusano", 3, 0, 3] },
    { b: 1, at: [4, -16, 6], look: ["gusano", 0, 0, 3.4] },
    { b: 2.2, at: [-14, -15, 7.5], look: ["gusano", -3, 0, 3.4] } ] },
  // el martillo dando la vuelta
  { id: "martillo", song: "barrio_carmen", from: 24, bars: 2, ref: "martillo", warmS: 58, path: [
    { b: 0, at: [14, 20, 3], look: ["martillo", 0, 0, 10] },
    { b: 1, at: [4, 23, 5], look: ["martillo", 0, 0, 10] },
    { b: 2.2, at: [-10, 22, 9], look: ["martillo", 0, 0, 10] } ] },
  { id: "barco", song: "barrio_carmen", from: 26, bars: 2, ref: "barco", warmS: 14, path: [
    { b: 0, at: [13, -14, 3.6], look: ["barco", 0, 0, 5] },
    { b: 1, at: [3, -16, 5], look: ["barco", 0, 0, 5] },
    { b: 2.2, at: [-9, -15, 7], look: ["barco", 0, 0, 5] } ] },
  // el pulpo, rodeado
  { id: "pulpo", song: "faro", from: 24, bars: 2, ref: "pulpo", warmS: 14, path: [
    { b: 0, at: [13, -13, 3.4], look: ["pulpo", 0, 0, 5] },
    { b: 1, at: [0, -17, 6], look: ["pulpo", 0, 0, 5] },
    { b: 2.2, at: [-14, -12, 9], look: ["pulpo", 0, 0, 5] } ] },
  { id: "carrusel", song: "faro", from: 26, bars: 2, ref: "carrusel", warmS: 14, path: [
    { b: 0, at: [-12, -10, 2.6], look: ["carrusel", 0, 0, 3.4] },
    { b: 1, at: [-2, -14, 3], look: ["carrusel", 0, 0, 3.6] },
    { b: 2.2, at: [10, -13, 5], look: ["carrusel", 0, 0, 3.6] } ] },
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
