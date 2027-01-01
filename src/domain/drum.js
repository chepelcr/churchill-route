// drum.js — CÓMO SE TOCA EL TAMBOR DE LA VILLA, puro (sin mundo ni pantalla): dónde están los dos palillos y las manos en cada tiempo.
//
// El tambor y sus correas los lleva puestos el modelo (del paquete de avatares: `gear.js`), y dice dónde le quedó el parche
// (`carved.drum`, en celdas). Aquí, en METROS del marco de quien lo toca (adelante, a su derecha, arriba), va el golpe.
// LAS MANOS SE CALCULAN ANTES DE DIBUJAR NADA: dentro de `R.at(…)` se harían al vaciar el aparejo, con la persona ya dibujada, y el
// tamborilero se quedaba con los brazos caídos.
const R0 = 0.32;   // el radio con que se midió el golpe

/** El parche de quien lo lleva, en metros; mientras su modelo se talla, el de una persona media. `cellM`: una celda de su cuerpo. */
export const drumHead = (drum, cellM) => (drum ? { at: [drum.at[0] * cellM, drum.at[2] * cellM, drum.at[1] * cellM], r: drum.r * cellM } : { at: [0.59, 0, 1.27], r: R0 });

// inclinar los palillos y las manos con la columna de quien saluda
function bowed([x, y, h], angle) {
  const c = Math.cos(angle), s = Math.sin(angle), z = h - 0.9;
  return [x * c + z * s, y, z * c - x * s + 0.9];
}

/** Los palillos en el tiempo `beat` (una negra por mano, alternadas): [{ side, hand, tip, butt }], de la izquierda (-1) a la derecha (1). */
export function drumSticks({ at: [x, y, top], r }, beat, { hideRight = false, bow = 0, lift = 0 } = {}) {
  const k = r / R0, put = (p) => { const q = bow ? bowed(p, bow) : p; return [q[0], q[1], q[2] + lift]; };
  return (hideRight ? [-1] : [-1, 1]).map((side) => {
    const raise = Math.abs(Math.sin((beat + (side > 0 ? 0 : 1)) * Math.PI / 2)) ** 0.82;
    const hand = put([x - 0.27 * k, y + side * 0.32 * k, top + (0.1 + 0.18 * raise) * k]);
    const tip = put([x + (0.06 - 0.15 * raise) * k, y + side * 0.105 * k, top + (0.02 + 0.55 * raise) * k]);
    return { side, hand, tip, butt: hand.map((v, i) => v - (tip[i] - v) * 0.22) };
  });
}

/** Las manos de quien toca, como las pide el avatar (`reach`: adelante, arriba, a su derecha) desde la altura de sus pies, `lift`. */
export function drumReach(sticks, lift = 0) {
  const reach = { hold: {} };
  for (const { side, hand, tip } of sticks) {
    const s = side > 0 ? "R" : "L", d = tip.map((v, i) => v - hand[i]);
    reach[s] = [hand[0], hand[2] - lift, hand[1]];
    reach.hold[s] = { along: [d[0], d[2], d[1]], r: 0.018 };
  }
  return reach;
}
