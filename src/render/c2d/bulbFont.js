// LAS LETRAS DE BOMBILLOS de un rótulo de feria: cada letra es una rejilla de 5 x 7, y cada celda prendida un bombillo. Son
// geometría y no texto, así que el rótulo gira y se tapa como cualquier otra pieza. Puro.
const ROWS = {
  A: "01110 10001 10001 11111 10001 10001 10001", B: "11110 10001 10001 11110 10001 10001 11110", C: "01111 10000 10000 10000 10000 10000 01111",
  D: "11110 10001 10001 10001 10001 10001 11110", E: "11111 10000 10000 11110 10000 10000 11111", F: "11111 10000 10000 11110 10000 10000 10000",
  G: "01111 10000 10000 10011 10001 10001 01111", H: "10001 10001 10001 11111 10001 10001 10001", I: "11111 00100 00100 00100 00100 00100 11111",
  J: "00111 00010 00010 00010 00010 10010 01100", K: "10001 10010 10100 11000 10100 10010 10001", L: "10000 10000 10000 10000 10000 10000 11111",
  M: "10001 11011 10101 10101 10001 10001 10001", N: "10001 11001 11001 10101 10011 10011 10001", O: "01110 10001 10001 10001 10001 10001 01110",
  P: "11110 10001 10001 11110 10000 10000 10000", Q: "01110 10001 10001 10001 10101 10010 01101", R: "11110 10001 10001 11110 10100 10010 10001",
  S: "01111 10000 10000 01110 00001 00001 11110", T: "11111 00100 00100 00100 00100 00100 00100", U: "10001 10001 10001 10001 10001 10001 01110",
  V: "10001 10001 10001 10001 10001 01010 00100", W: "10001 10001 10001 10101 10101 11011 10001", X: "10001 10001 01010 00100 01010 10001 10001",
  Y: "10001 10001 01010 00100 00100 00100 00100", Z: "11111 00001 00010 00100 01000 10000 11111", " ": "",
  0: "01110 10001 10011 10101 11001 10001 01110", 1: "00100 01100 00100 00100 00100 00100 01110", 2: "01110 10001 00001 00110 01000 10000 11111",
  3: "11110 00001 00001 01110 00001 00001 11110", 4: "00010 00110 01010 10010 11111 00010 00010", 5: "11111 10000 11110 00001 00001 10001 01110",
  6: "01110 10000 10000 11110 10001 10001 01110", 7: "11111 00001 00010 00100 01000 01000 01000", 8: "01110 10001 10001 01110 10001 10001 01110",
  9: "01110 10001 10001 01111 00001 00001 01110",
};
// las tildes van encima de la letra, con una fila de aire: [columna, fila]
const MARKS = { "\u0301": [[2, 5], [3, 6]], "\u0303": [[0, 5], [1, 6], [2, 6], [2, 5], [3, 5], [4, 6]], "\u0308": [[1, 5], [3, 5]] }, apart = (ch) => ch.normalize("NFD");
/** Las celdas prendidas de `text`, centradas: [columna, fila], con la fila hacia arriba (de -3 a 3; las tildes, más arriba). */
export function bulbText(text) {
  const out = [], all = [...text.normalize("NFC")], half = (all.length * 6 - 1) / 2;
  all.forEach((ch, i) => {
    const [base, mark] = apart(ch), x = i * 6 + 0.5 - half;
    (ROWS[base] || "").split(" ").forEach((row, r) => [...row].forEach((on, c) => { if (on === "1") out.push([x + c, 3 - r]); }));
    for (const [c, r] of MARKS[mark] || []) out.push([x + c, r]);
  });
  return out;
}
/** ¿Hay dibujo para todo el rótulo? */
export const spells = (text) => [...text.normalize("NFC")].every((ch) => { const [base, mark] = apart(ch); return base in ROWS && (!mark || mark in MARKS); });

const tildes = (text) => /[\u0300-\u036f]/.test(text.normalize("NFD")), sets = new Map();
/**
 * UN LETRERO DE BOMBILLOS EN UNA CAJA de `w` x `h`, en una línea o en dos, como salga más grande: rectángulos [x0, y0, x1, y1] desde el centro, con y hacia
 * arriba. `gapK`: el aire entre bombillo y bombillo; con `whole`, cada corrida es una sola raya (desde arriba no se distinguen).
 */
export function bulbSign(text, w, h, { gapK = 0.12, whole = false } = {}) {
  const key = `${text}|${w.toFixed(2)}|${h.toFixed(2)}|${gapK}|${whole}`; let out = sets.get(key); if (out) return out;
  const words = text.toUpperCase().split(" "), cols = (s) => s.length * 6 - 1, tall = (s) => 7 + (tildes(s) ? 3 : 0);
  const size = (lines) => { const rows = lines.reduce((n, s) => n + tall(s), 0) + (lines.length - 1) * 3; return { lines, rows, k: Math.min(w / Math.max(...lines.map(cols)), h / rows) }; };
  const best = [[words.join(" ")], ...words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")])].map(size).reduce((a, b) => (b.k > a.k * 1.02 ? b : a));
  const { k } = best, g = gapK / 2; let top = best.rows / 2; out = [];
  for (const line of best.lines) {
    const mid = top - tall(line) + 3.5, lit = bulbText(line).map(([c, r]) => [c, mid + r]).sort((a, b) => b[1] - a[1] || a[0] - b[0]); top -= tall(line) + 3;
    for (let i = 0; i < lit.length; i++) { const [c, r] = lit[i]; let to = c; if (whole) while (lit[i + 1]?.[1] === r && lit[i + 1][0] === to + 1) { to++; i++; } const e = whole ? 0 : g; out.push([(c - 0.5 + e) * k, (r - 0.5 + e) * k, (to + 0.5 - e) * k, (r + 0.5 - e) * k]); }
  }
  if (sets.size > 60) sets.clear(); sets.set(key, out); return out;
}
/** El mismo letrero en un lienzo, de un solo relleno, con el centro en el origen; `k`, sus píxeles por metro. */
export function paintBulbs(g, sign, k, ink) { g.fillStyle = ink; g.beginPath(); for (const [x0, y0, x1, y1] of sign) g.rect(x0 * k, -y1 * k, (x1 - x0) * k, (y1 - y0) * k); g.fill(); }
