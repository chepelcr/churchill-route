// drum.js — CÓMO SE TOCA EL TAMBOR DE LA VILLA, puro (sin mundo ni pantalla): dónde están los dos palillos y las manos en cada tiempo.
//
// El tambor y sus correas los lleva puestos el modelo (del paquete de avatares: `gear.js`), y dice dónde le quedó el parche
// (`carved.drum`, en celdas). Aquí, en METROS del marco de quien lo toca (adelante, a su derecha, arriba), va el golpe.
// LAS MANOS SE CALCULAN ANTES DE DIBUJAR NADA: dentro de `R.at(…)` se harían al vaciar el aparejo, con la persona ya dibujada, y el
// tamborilero se quedaba con los brazos caídos.
const R0 = 0.32;   // el radio con que se midió el golpe
// las manos, en metros para ese radio: cuánto detrás del centro del parche, cuánto a cada lado, lo más adelante que llegan, a qué alto en el
// golpe, y cuánto al frente apuntan los palos
const BACK = 0.05, OUT = 0.47, FAR = 0.58, LOW = 0.09, TURN = 0.08;

/** El parche de quien lo lleva, en metros; mientras su modelo se talla, el de una persona media. `cellM`: una celda de su cuerpo. */
export const drumHead = (drum, cellM) => (drum ? { at: [drum.at[0] * cellM, drum.at[2] * cellM, drum.at[1] * cellM], r: drum.r * cellM } : { at: [0.59, 0, 1.27], r: R0 });

// inclinar los palillos y las manos con la columna de quien saluda
function bowed([x, y, h], angle) {
  const c = Math.cos(angle), s = Math.sin(angle), z = h - 0.9;
  return [x * c + z * s, y, z * c - x * s + 0.9];
}

/** Los palillos en el tiempo `beat` (una negra por mano, alternadas): [{ side, hand, tip, butt }], de la izquierda (-1) a la derecha (1). Con
 *  `raise` ([izquierda, derecha], de 0 en el parche a 1) los lleva quien ya sabe qué redoble toca. */
export function drumSticks({ at: [x, y, top], r }, beat, { hideRight = false, bow = 0, lift = 0, raise: own = null } = {}) {
  const k = r / R0, put = (p) => { const q = bow ? bowed(p, bow) : p; return [q[0], q[1], q[2] + lift]; };
  return (hideRight ? [-1] : [-1, 1]).map((side) => {
    const raise = own ? own[side > 0 ? 1 : 0] : Math.abs(Math.sin((beat + (side > 0 ? 0 : 1)) * Math.PI / 2)) ** 0.82;
    // LAS MANOS VAN A LOS LADOS DEL TAMBOR, con los antebrazos al frente, y los bolillos hacia el centro: el palo cruza la palma por debajo de los
    // dedos y sale entre el pulgar y el índice. Con las manos contra el pecho y el palo hacia adelante la muñeca se quebraba hacia afuera
    // (quien es robusto tiene el tambor más lejos: la mano llega hasta donde le da el brazo, `FAR`, y el palo apunta más al frente)
    const hx = Math.min(x - BACK * k, FAR * k), hy = side * OUT * k, tx = Math.min(x - 0.03 * k - hx, TURN * k), ty = side * 0.07 * k - hy, flat = Math.hypot(tx, ty);
    const up = (LOW + 0.15 * raise) * k, tilt = -0.19 + 1.02 * raise, long = 0.38 * k, c = long * Math.cos(tilt) / flat;
    const hand = put([hx, y + hy, top + up]), tip = put([hx + tx * c, y + hy + ty * c, top + up + long * Math.sin(tilt)]);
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
