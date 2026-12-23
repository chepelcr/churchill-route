// CON QUÉ CHOCA UN JUEGO DE LA FERIA — lo mismo para el carro (`physics.js`) y para quien camina (`parkWalk.js`).
//
// Casi todos son un disco —una rueda, un carrusel—, pero la tarima del DJ y la pista de los chocones son RECTÁNGULOS, y un
// disco dejaba tablado dibujado fuera del choque. Un juego cuyo arte declara su planta (`feriaAssets.json →
// <juego>.view3d.deckK`, en fracciones del radio, en el marco del arte) choca contra ESE rectángulo, girado igual que el
// dibujo (`attractions.js → drawRide3d`): rumbo del mundo + el eje del arte (`facing`). La medida es una sola.
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import ACTORS from "../assets/actors.json" with { type: "json" };

const AT = ACTORS.attraction;
export const FACING_OFFSET = Object.freeze({ "+x": 0, "+y": -Math.PI / 2, "-x": Math.PI, "-y": Math.PI / 2 });
/** El radio con el que se dibuja y choca un juego (px). */
export const contactR = (A) => (A.r || 24) * (AT.scaleByKind?.[A.kind] ?? 1);

/** `ppm`: píxeles por metro del mundo — quien llama lo sabe, y así este módulo no arrastra el mundo entero.
 * ¿El punto `p` (px), con `padPx` de cuerpo, está adentro del juego `A`? El borde por donde sale y su normal, o null. */
export function attractionContact(A, p, padPx, ppm) {
  const r = contactR(A), dx = p.x - A.x, dy = p.y - A.y, art = FERIA[A.kind], V = art?.view3d;
  // su planta en px: la cerca con sus puertas (`gates.rectM`, metros) o la del arte (`deckK`, radios)
  const deck = V?.gates?.rectM?.map((m) => m * ppm) ?? V?.deckK?.map((k) => k * r);
  if (deck) {
    const rot = (A.ang || 0) + FACING_OFFSET[art.facing || "+x"], c = Math.cos(rot), s = Math.sin(rot);
    // en el marco del arte, desde el ORIGEN de la forma: `originK` la corre dentro de su marco
    const [ou, ov] = (art.view3d.originK || [0, 0]).map((k) => k * r);
    const u = dx * c + dy * s - ou, v = -dx * s + dy * c - ov;
    const u0 = deck[0] - padPx, v0 = deck[1] - padPx, u1 = deck[2] + padPx, v1 = deck[3] + padPx;
    if (u <= u0 || u >= u1 || v <= v0 || v >= v1) return null;
    // sale por el borde más cercano: de lado, por el costado; de frente, por el frente
    const pen = [[u - u0, -1, 0], [u1 - u, 1, 0], [v - v0, 0, -1], [v1 - v, 0, 1]].sort((a, b) => a[0] - b[0])[0];
    const lu = (pen[1] ? (pen[1] < 0 ? u0 : u1) : u) + ou, lv = (pen[2] ? (pen[2] < 0 ? v0 : v1) : v) + ov;
    return { x: A.x + lu * c - lv * s, y: A.y + lu * s + lv * c, nx: pen[1] * c - pen[2] * s, ny: pen[1] * s + pen[2] * c };
  }
  // un juego con su cerca choca donde está la cerca
  const reach = (art?.view3d?.gates?.ringM ? art.view3d.gates.ringM * ppm : r * AT.radiusScale) + padPx, d2 = dx * dx + dy * dy;
  if (d2 > reach * reach) return null;
  const d = Math.sqrt(d2) || 0.0001;
  // en el centro exacto no hay normal por dónde salir: se escoge una, o el carro se va a NaN
  const nx = d2 > 1e-6 ? dx / d : 0, ny = d2 > 1e-6 ? dy / d : -1;
  return { x: A.x + nx * reach, y: A.y + ny * reach, nx, ny };
}
