// LA PASADA DE RECOLECCIÓN: el compositor del lienzo (`canvas2d.js → render`) corrido con el sumidero 3D
// puesto y sobre un lienzo de UN píxel. Cada pintor hace lo de siempre; lo que se levanta se le entrega al
// recolector en metros (`collector.js`) y lo plano cae en ese píxel y se pierde, que es lo que se quiere:
// el suelo lo pone el terreno texturizado (`terrain.js`).
//
// La vista es un cuadrado alrededor de lo que la cámara mira, en px de mundo; el marco es el de la cámara
// del juego con esa vista, así los pintores que deciden por el zoom deciden igual.
import { render as paintCanvas } from "../canvas2d.js";
import { withCanvasContext } from "../c2d/gfx.js";
import { withSink3d } from "../sink3d.js";

let pixel = null;
function onePixel() {
  if (!pixel) {
    const c = document.createElement("canvas");
    c.width = c.height = 1;
    pixel = c.getContext("2d");
  }
  return pixel;
}

/** Recolecta lo que se levanta en un cuadrado de `radiusPx` alrededor de (x, y). */
export function collectAround(collector, tSeconds, frame, x, y, radiusPx) {
  const view = { x0: x - radiusPx, y0: y - radiusPx, x1: x + radiusPx, y1: y + radiusPx };
  const at = { ...frame, x, y, rotation: 0, shakeX: 0, shakeY: 0, view, worldWidth: 2 * radiusPx, worldHeight: 2 * radiusPx };
  collector.begin();
  try {
    withCanvasContext(onePixel(), () => withSink3d(collector.sink, () => paintCanvas(tSeconds, at, { collect: true })));
  } finally {
    collector.end();
  }
}
