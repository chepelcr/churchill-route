// LOS CUADRITOS DE LA FLECHA DEL PENAL (`three/pullArrow.js`), sin nada de three: se puede probar en Node.
/**
 * `A`: `football.json → penalties.pull.arrow`; `rows`: cuántas filas de los pies a la punta; `phase`: el paso de la marcha.
 * → [fila, columna (0 = el eje), tono (-1 contorno, 0 brillo, 1 base, 2 sombra), fuerza 0…1]
 */
export function arrowCells(A, rows, phase = 0) {
  const headHalf = (A.headCells - 1) / 2, headRows = headHalf + 1, neck = rows - headRows, half = (A.shaftCells - 1) / 2, period = A.dashCells + A.gapCells;
  // cuánto mide cada fila a cada lado del eje; -1: hueco
  const width = (row) => {
    if (row >= rows || row < 0) return -1;
    if (row >= neck) return rows - 1 - row;
    // los tramos se cuentan desde la punta y marchan hacia ella
    return ((neck - 1 - row + phase) % period + period) % period < A.dashCells ? half : -1;
  };
  const inside = (row, i) => Math.abs(i) <= width(row), out = [];
  for (let row = -1; row <= rows; row++) {
    const k = row >= neck - 1 ? 1 : Math.ceil(Math.max(0.12, Math.min(1, (row + 2) / Math.max(4, neck * 0.7))) * 4) / 4;
    for (let i = -headHalf - 1; i <= headHalf + 1; i++) {
      if (inside(row, i)) {
        const w = width(row);
        out.push([row, i, w === 0 ? 0 : i === -w ? 0 : i === w ? 2 : 1, k]);
      } else if (inside(row - 1, i) || inside(row + 1, i) || inside(row, i - 1) || inside(row, i + 1)) out.push([row, i, -1, k]);
    }
  }
  return out;
}
