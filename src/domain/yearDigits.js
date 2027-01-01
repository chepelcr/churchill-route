// EL AÑO EN TRAZOS: los números del rótulo de luces del Faro y los de la pólvora salen de los mismos puntos. Puro.
// Cada dígito, en una caja de 0.62 de ancho por 1 de alto, es una o más líneas de puntos [x, y] (+y arriba).
const arc = (cx, cy, rx, ry, from, to, n = 9) => Array.from({ length: n + 1 }, (_, i) => {
  const a = (from + (to - from) * i / n) * Math.PI / 180;
  return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
});
const DIGITS = {
  0: [arc(0.31, 0.5, 0.31, 0.5, 90, 450, 22)],
  1: [[[0.12, 0.8], [0.34, 1], [0.34, 0]]],
  2: [[...arc(0.31, 0.7, 0.3, 0.3, 165, -25, 11), [0, 0], [0.62, 0]]],
  3: [[...arc(0.29, 0.75, 0.29, 0.25, 155, -90), ...arc(0.29, 0.25, 0.33, 0.25, 90, -155)]],
  4: [[[0.46, 0], [0.46, 1], [0, 0.3], [0.62, 0.3]]],
  5: [[[0.56, 1], [0.08, 1], [0.05, 0.55], ...arc(0.29, 0.31, 0.33, 0.31, 120, -150)]],
  6: [[[0.5, 1], ...arc(0.31, 0.31, 0.31, 0.31, 160, 520, 20)]],
  7: [[[0, 1], [0.62, 1], [0.2, 0]]],
  8: [arc(0.31, 0.75, 0.26, 0.25, 90, 450, 16), arc(0.31, 0.25, 0.31, 0.25, 90, 450, 16)],
  9: [[[0.12, 0], ...arc(0.31, 0.69, 0.31, 0.31, -20, 340, 20)]],
};
const STEP = 0.84;   // de un dígito al siguiente
/** El ancho de `text` cuando mide 1 de alto. */
export const yearWidth = (text) => (text.length - 1) * STEP + 0.62;
/** Las líneas de `text`, centradas en x y desde y = 0 hasta 1. */
export function yearStrokes(text) {
  const half = yearWidth(text) / 2;
  return [...text].flatMap((d, i) => DIGITS[d].map((line) => line.map(([x, y]) => [x + i * STEP - half, y])));
}
/** Puntos parejos sobre esas líneas, uno cada `gap`. */
export function yearDots(text, gap) {
  return yearStrokes(text).flatMap((line) => line.slice(1).flatMap(([x1, y1], i) => {
    const [x0, y0] = line[i], n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / gap));
    return Array.from({ length: n }, (_, k) => [x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n]);
  }));
}
