// EL SUMIDERO 3D — por dónde el arte de Canvas se vuelve escena de three.js sin reescribirse.
//
// Todo lo que se levanta en este juego pasa por cinco cuellos de botella del lienzo: el aparejo
// (`c2d/rig3d.js → makeRig`: mobiliario, tráfico, el jugador, la feria, los barcos, el ferri, los
// portones), la cola de cuerpos (`c2d/bodies.js → queueBody`: edificios de OSM, el centro cívico, los
// cuerpos de receta de los lotes, las graderías), la gente (`c2d/people3d.js → paintPerson3d`), los
// árboles (`c2d/flora.js → paintFlora`) y los faroles (`c2d/lights.js → paintStanding`). Cuando hay un
// sumidero puesto, cada uno de esos le ENTREGA lo que iba a pintar —en METROS, con su receta— en vez de
// pintarlo, y el resto del pintor sigue igual: lo plano se pinta en el lienzo que le toque (uno de un
// píxel cuando se recolecta para la cámara de grabación, el de siempre cuando la capa 3D del juego es
// dueña sólo de lo que se levanta).
//
// Sin three adentro, a propósito: lo importan los pintores de Canvas, y el juego 2D no puede arrastrar
// three.js por eso. Sin sumidero puesto, cada enganche es una sola comparación con null.
let current = null;

/** El sumidero puesto, o null (lo de siempre: pintar). */
export const sink3d = () => current;

/** Corre `fn` con `sink` puesto y lo saca al terminar, aunque `fn` falle. */
export function withSink3d(sink, fn) {
  const previous = current;
  current = sink;
  try { return fn(); }
  finally { current = previous; }
}
