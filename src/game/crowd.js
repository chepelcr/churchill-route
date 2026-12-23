// LA GENTE NO SE ENCIMA (`simulation.json → personalSpace`). Cada quien camina hacia lo suyo —su ruta, su paseo, la
// fila del carrusel— y antes del paso siguiente se reparten el espacio: dos que quedaron a menos de `personalM` se
// separan a lo largo de la recta que los une, cada uno la mitad de lo que se meten (todo, si el otro no se mueve: un
// caminante de acera va atado a su calle, alguien parado es un estorbo fijo), y sólo hasta donde su propio piso lo
// deja (`free`). Al cruzarse de frente, cada uno se corre además a su derecha (`passRight` de lo que se meten), que es
// lo que destraba a dos que vienen por el mismo sendero: separarlos sólo por la recta que los une los deja frente a
// frente, empujándose, para siempre.
//
// No simula a nadie: mueve un poco a los que ya se movieron, sin tocar adónde van. Es puro y no sabe del mundo; quien
// llama dice quién se mueve, quién es fijo y qué suelo vale para cada uno (`physics.js → advanceEntities`).
import SIM from "../content/simulation.json" with { type: "json" };

const P = SIM.personalSpace;
// la retícula del mundo cabe en un número: x por un millón más y (el mundo no llega al millón de celdas por lado)
const cellKey = (x, y) => x * 1e6 + y;

/**
 * Separa a la gente que se encima. `people`: lista de peatones. `ppm`: píxeles por metro.
 * `role(pe)`: "move" (se puede correr), "fixed" (estorba sin moverse) o nada (no cuenta).
 * `free(pe, x, y)`: si `pe` puede pararse en (x, y). `moving(pe)`: si va caminando (para cederse el paso).
 * Devuelve cuántos pares se encimaban.
 */
export function keepApart(people, ppm, role, free, moving = () => true) {
  const gap = P.personalM * ppm, cells = new Map(), crowd = [];
  for (const pe of people) {
    if (pe.dead) continue;
    const r = role(pe);
    if (!r) continue;
    const key = cellKey(Math.floor(pe.x / gap), Math.floor(pe.y / gap));
    let cell = cells.get(key);
    if (!cell) cells.set(key, cell = []);
    const entry = { pe, fixed: r !== "move", i: crowd.length };
    cell.push(entry);
    crowd.push(entry);
  }
  let crowded = 0;
  for (const a of crowd) {
    const cx = Math.floor(a.pe.x / gap), cy = Math.floor(a.pe.y / gap);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const b of cells.get(cellKey(cx + dx, cy + dy)) || []) {
        // cada par una sola vez, y no entre dos que no se pueden mover
        if (b.i <= a.i || (a.fixed && b.fixed)) continue;
        // una pareja que pasea junta se acomoda sola a su lado (`strollers.js`)
        if (a.pe.group && a.pe.group === b.pe.group) continue;
        if (a.pe.stroll?.leader === b.pe || b.pe.stroll?.leader === a.pe) continue;
        const ex = b.pe.x - a.pe.x, ey = b.pe.y - a.pe.y, d = Math.hypot(ex, ey);
        if (d >= gap) continue;
        crowded++;
        // dos en el mismo punto: la recta sale de quién es quién, para que no tiemble
        const ux = d > 1e-6 ? ex / d : Math.cos((a.pe.seed || 0) * 2.4), uy = d > 1e-6 ? ey / d : Math.sin((a.pe.seed || 0) * 2.4);
        const overlap = gap - d, share = a.fixed || b.fixed ? 1 : 0.5;
        const headOn = moving(a.pe) && moving(b.pe) && Math.cos(a.pe.ang - b.pe.ang) < -0.5;
        if (!a.fixed) nudge(a.pe, -ux * overlap * share, -uy * overlap * share, headOn ? overlap * P.passRight : 0, free);
        if (!b.fixed) nudge(b.pe, ux * overlap * share, uy * overlap * share, headOn ? overlap * P.passRight : 0, free);
      }
    }
  }
  return crowded;
}

// Correrse (sx, sy) y, de frente, `aside` a la derecha de hacia donde va; si ese suelo no es suyo, sólo lo que sí.
function nudge(pe, sx, sy, aside, free) {
  const rx = -Math.sin(pe.ang) * aside, ry = Math.cos(pe.ang) * aside;
  for (const [x, y] of [[pe.x + sx + rx, pe.y + sy + ry], [pe.x + sx, pe.y + sy], [pe.x + rx, pe.y + ry]]) {
    if (free(pe, x, y)) { pe.x = x; pe.y = y; return; }
  }
}
