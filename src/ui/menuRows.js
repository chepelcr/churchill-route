// CÓMO SE ACOMODAN LAS OPCIONES DE UN MENÚ, sean las que sean: a lo sumo tres por fila, repartidas parejo y con las filas
// llenas arriba. 3 → 3 · 4 → 2,2 · 5 → 3,2 · 6 → 3,3 · 7 → 3,2,2 · 8 → 3,3,2 · 9 → 3,3,3 · 10 → 3,3,2,2. Puro.
export const MAX_PER_ROW = 3;
export function menuRows(n) {
  const rows = Math.ceil(n / MAX_PER_ROW);
  return Array.from({ length: rows }, (_, i) => Math.floor(n / rows) + (i < n % rows ? 1 : 0));
}
/** A qué opción se pasa desde `idx` subiendo (-1) o bajando (1) una fila: la que queda más de frente. */
export function rowStep(rows, idx, by) {
  let r = 0, first = 0;
  while (idx >= first + rows[r]) first += rows[r++];
  if (!rows[r + by]) return idx;
  const at = (idx - first + 0.5) / rows[r], to = by > 0 ? first + rows[r] : first - rows[r - 1];
  return to + Math.min(rows[r + by] - 1, Math.floor(at * rows[r + by]));
}
