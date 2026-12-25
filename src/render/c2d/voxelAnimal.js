// EL CUERPO DE LOS ANIMALES — uno solo, tallado en celdas, para los del pesebre (`nativity.js`), los bueyes del carrusel de la
// feria (`carretas.js`) y los venados del de la villa (`holidaySeats.js`). Puro: `put(u, v, z, ancho, largo, alto, tinta)`
// recibe cada bloque en celdas, con la nariz hacia +v y el suelo en 0; quien llama pone la medida de la celda y el rumbo.
//
// `a`: `coats` [pelaje, sombra, claro], `hoof`, `muzzle`, y lo que lo hace ser quien es: `horn` (cuernos), `wool` (lana),
// `tall` (orejas largas), `hump` (giba), `antler` (astas: además lleva el cuello en alto).
export const SPINE = 13;
export function animalCells(a, put, { eye, nostril }) {
  const [coat, shade, light] = a.coats, up = a.antler ? 4 : 0, w = a.slim || 1;   // `slim`: el tronco más angosto
  for (const u of [-3 * w, 3 * w]) for (const v of [-5, 3]) {
    put(u, v, 0, 2, 2, 2, a.hoof);
    put(u, v, 2, 2, 2, 5, a.wool ? a.muzzle : shade);
  }
  put(0, -1, 6, 8 * w, 13, 5, coat);
  put(0, -1, 11, 6 * w, 11, 2, light);
  put(0, 4, 7, Math.max(4.2, 5.6 * w), 4, 5.8, coat);
  if (up) put(0, 5, 10, 4, 3.4, 5, coat);
  put(0, 6.5, 9 + up, 5, 5, 5, a.wool ? a.muzzle : coat);
  put(0, 9.5, 9 + up, 4, 2, 3, a.muzzle);
  if (a.antler) put(0, -8, 9, 2.6, 1.6, 2.4, a.muzzle);
  else { put(0, -8, 7, 1, 2, 4, shade); put(0, -8.5, 6, 1.4, 1.4, 2, a.hoof); }
  for (const side of [-1, 1]) {
    put(side * 2.46, 7.5, 12 + up, 0.24, 1, 1, eye);
    put(side * 1, 10.5, 10 + up, 0.75, 0.24, 0.75, nostril);
    if (a.tall) {
      put(side * 2, 5.9, 13, 1.2, 1.4, 4, coat);
      put(side * 2, 6.6, 14, 0.7, 0.28, 2.4, a.muzzle);
    } else {
      put(side * 3, 5.5, 12 + up, 2, 1.5, 1.4, a.wool ? a.muzzle : shade);
    }
    if (a.horn) {
      put(side * 2, 5, 13.5, 1.5, 1.1, 1.5, a.horn);
      put(side * 2.6, 5, 14.8, 1, 1, 1.2, a.horn);
      put(side * 3.9, side * 2 - 2, 8, 0.45, 4, 2.8, shade);
      put(side * 3.9, side * 2 - 0.5, 10.8, 0.45, 1.6, 0.8, shade);
    }
    if (a.wool) for (const [v, lift, color] of [[-5, 9, light], [-1, 10, coat], [3, 9, light]]) {
      put(side * 3.5, v, lift, 2.3, 3.5, 3, color);
    }
    if (a.antler) {
      // las astas, abiertas hacia los lados, con sus puntas adelante
      for (const [u, v, z, w, d, h] of [[1.5, 6, 18, 0.9, 0.9, 1.8], [2.6, 5.8, 19.4, 2.4, 0.9, 0.9], [3.5, 5.6, 20, 0.9, 0.9, 2.8], [2.2, 7, 19.6, 0.8, 1.8, 0.8], [3.5, 6.7, 21.2, 0.8, 1.8, 0.8], [4.3, 5.6, 21, 1.4, 0.8, 0.8]]) put(side * u, v, z, w, d, h, a.antler);
      for (const [u, v, z] of [[4.05, -4, 9.4], [4.05, -1.6, 8.6], [4.05, -5.8, 8.2]]) put(side * u * w, v, z, 0.12, 0.9, 0.9, light);
    }
  }
  if (a.wool) put(0, 6, 13, 4, 3, 2, light);
  if (a.tall) put(0, 4, 12, 2, 3, 3, a.hoof);
  if (a.hump) { put(0, 2.6, 12, 4.4, 3.4, 2, coat); put(0, 5.4, 4.6, 1, 4.6, 4.6, shade); }
}
/** El mismo animal como montura de carrusel: +x es la marcha, los cascos en `floor` y el lomo a `spineM` de ellos. */
export function mountCells(R, floor, spineM) {
  const c = spineM / SPINE;
  return { c, put: (u, v, z, w, d, h, ink) => R.box(v * c, -u * c, floor + z * c, floor + (z + h) * c, d * c, w * c, ink) };
}
