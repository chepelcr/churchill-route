// closures.js — LA RAYA DONDE SE CIERRA UN BARRIO, puro: una línea de norte a sur por puntos [x, y] (de arriba a abajo), que sigue recta
// más allá de sus puntas. Dónde va cada una es data (`progression.json → unlocks.closures`): por el medio de la cuadra, a lo largo de las
// calles, para que la valla quede a escuadra con la avenida que cierra y nunca en una esquina. La leen el dibujo, el choque y las entregas.

/** La x de la raya a la altura `y`. */
export function closureX(line, y) {
  if (y <= line[0][1]) return line[0][0];
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i];
    if (y <= by) return ax + (bx - ax) * (y - ay) / (by - ay);
  }
  return line.at(-1)[0];
}

/** Los tramos de la raya entre `y0` y `y1`: [[ax, ay, bx, by], …]. */
export function closureEdges(line, y0, y1) {
  const ys = [y0, ...line.map((p) => p[1]).filter((y) => y > y0 && y < y1), y1];
  return ys.slice(1).map((y, i) => [closureX(line, ys[i]), ys[i], closureX(line, y), y]);
}

/** Cuánto antes de la raya se detiene el centro de un vehículo de `w` × `h` que mira hacia `a`: la trompa la toca y no la atraviesa. */
export const closureReach = (w, h, a, pad = 4) => Math.abs(Math.cos(a)) * w / 2 + Math.abs(Math.sin(a)) * h / 2 + pad;
