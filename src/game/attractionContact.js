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

// LA PLANTA DE UN PUESTO SIN CERCA sale de las medidas con que se dibuja (`c2d/feriaRigs.js`, `feriaRides.js`), en metros: con un
// disco, las esquinas del galpón y de los mostradores se atravesaban
const BOOTH = {
  funhouse: (V, r) => [-V.widthK * r / 2, -V.depthK * r / 2, V.widthK * r / 2, Math.max(V.depthK * r / 2, V.gates.in[1])],
  shooting: (V, r) => [-V.sizeK[0] * r / 2, -V.sizeK[1] * r / 2, V.sizeK[0] * r / 2, V.sizeK[1] * r / 2 + 0.15],
  wheelstall: (V, r) => { const w = Math.max(V.counterK[0], V.boardK[0]) * r / 2; return [-w, -(V.counterK[1] / 2 + V.boardK[1]) * r, w, V.counterK[1] * r / 2]; },
};

/** `ppm`: píxeles por metro del mundo — quien llama lo sabe, y así este módulo no arrastra el mundo entero.
 * ¿El punto `p` (px), con `padPx` de cuerpo, está adentro del juego `A`? El borde por donde sale y su normal, o null. */
export function attractionContact(A, p, padPx, ppm) {
  const r = contactR(A), dx = p.x - A.x, dy = p.y - A.y, art = FERIA[A.kind], V = art?.view3d;
  if (V?.gates?.yardM) return yardContact(A, art, V.gates.yardM, dx, dy, padPx, ppm);
  // su planta en px: la cerca con sus puertas (`gates.rectM`, metros), la del arte (`deckK`, radios) o la de su puesto
  const deck = V?.gates?.rectM?.map((m) => m * ppm) ?? V?.deckK?.map((k) => k * r) ?? BOOTH[V?.form]?.(V, r / ppm).map((m) => m * ppm);
  if (deck) {
    const rot = (A.ang || 0) + FACING_OFFSET[art.facing || "+x"], c = Math.cos(rot), s = Math.sin(rot);
    // en el marco del arte, desde el ORIGEN de la forma: `originK` la corre dentro de su marco
    const [ou, ov] = (art.view3d.originK || [0, 0]).map((k) => k * r);
    const u = dx * c + dy * s - ou, v = -dx * s + dy * c - ov;
    const grow = ([a, b, c, d]) => [a - padPx, b - padPx, c + padPx, d + padPx], over = ([a, b, c, d]) => u > a && u < c && v > b && v < d;
    // la tarima lleva además sus gradas, una a cada costado (`stairsM`: [ancho, cuántas, huella])
    const [sw, sn, sd] = V.stairsM || [], mid = (deck[1] + deck[3]) / 2;
    const plan = [deck, ...(sw ? [[deck[0] - sn * sd * ppm, mid - sw * ppm / 2, deck[2] + sn * sd * ppm, mid + sw * ppm / 2]] : [])].map(grow).find(over);
    if (!plan) return null;
    const [u0, v0, u1, v1] = plan;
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
// una cerca de cualquier forma (`gates.yardM`, sus esquinas en metros): se choca donde está dibujada
function yardContact(A, art, yard, dx, dy, padPx, ppm) {
  const rot = (A.ang || 0) + FACING_OFFSET[art.facing || "+x"], c = Math.cos(rot), s = Math.sin(rot), u = (dx * c + dy * s) / ppm, v = (-dx * s + dy * c) / ppm;
  let best = null, inside = false;
  for (let i = 0, j = yard.length - 1; i < yard.length; j = i++) {
    const [au, av] = yard[j], [bu, bv] = yard[i], eu = bu - au, ev = bv - av, k = Math.max(0, Math.min(1, ((u - au) * eu + (v - av) * ev) / (eu * eu + ev * ev))), q = [au + eu * k, av + ev * k], d = Math.hypot(u - q[0], v - q[1]);
    if (!best || d < best.d) best = { q, d, e: [eu, ev] };
    if ((av > v) !== (bv > v) && u < au + (v - av) / ev * eu) inside = !inside;
  }
  if (!inside && best.d >= padPx / ppm) return null;
  // hacia afuera: del borde al punto, o al revés si ya está adentro; justo encima del borde, su normal
  const k = (inside ? -1 : 1) / (best.d || 1), l = Math.hypot(...best.e), n = best.d > 1e-6 ? [(u - best.q[0]) * k, (v - best.q[1]) * k] : [best.e[1] / l, -best.e[0] / l];
  const lu = best.q[0] * ppm + n[0] * padPx, lv = best.q[1] * ppm + n[1] * padPx;
  return { x: A.x + lu * c - lv * s, y: A.y + lu * s + lv * c, nx: n[0] * c - n[1] * s, ny: n[0] * s + n[1] * c };
}
