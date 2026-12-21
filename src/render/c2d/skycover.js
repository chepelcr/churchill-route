// EL MUNDO BAJO UN CIELO — la sombra de las nubes cruzando el puerto.
//
// El cielo de este juego lleva tiempo siendo un continuo: la paleta se mezcla
// entre dos fases, el sol barre, la tormenta llega en tres actos. Lo que no
// tenía era CONSECUENCIA sobre el suelo. Una nube que pasa y apaga media
// manzana durante cinco segundos es lo que convierte un cielo en tiempo.
//
// ## NO ES UNA CAPA A PANTALLA COMPLETA, Y ESO ESTÁ MEDIDO
//
// El plan pedía una capa en `multiply` a media resolución con ruido fbm. Sería
// lo obvio y es lo caro: el grano del suelo ya dejó el número escrito — **un
// relleno del tamaño del viewport cuesta ~10 ns por píxel**, o sea ~9 ms de un
// cuadro de 16,7, y ninguna perilla lo arregla.
//
// Y no hace falta, porque una sombra de nube **es** unos cuantos discos suaves.
// Se siembran con el mismo verbo que las manchas del suelo (`paintBlobs`), sobre
// la misma retícula global, con el mismo sprite pre-renderizado que se blitea.
// Son ~10 dibujos por cuadro en vez de un millón de píxeles.
//
// ## TRES COSAS QUE TIENEN QUE SER CIERTAS O SE LEE COMO UN ERROR
//
//   * **la nube DERIVA ENTERA.** Por eso el desplazamiento se aplica a la
//     RETÍCULA y no a cada disco: mover los discos sueltos las deshace, y lo que
//     se ve es un hervidero, no un cielo;
//   * **de noche no hay sombra de nube**, porque no hay sol que la proyecte. La
//     luz del día sale de `skyBlend()`, que es el dueño de «qué tan de noche
//     es» — preguntarlo con un `state.weather === "night"` sería el segundo
//     umbral para una sola pregunta, que es el error que la noche ya tuvo una
//     vez con las lámparas;
//   * **la tormenta CIERRA el cielo, no lo llena de nubes sueltas.** Con el
//     cielo tapado no hay sombras marcadas: hay penumbra pareja, y de eso ya se
//     encarga la paleta. Así que la cobertura sube con `stormLevel()` mientras
//     la tormenta se arma y vuelve a bajar cuando se cierra del todo.
import EFFECTS from "../../assets/effects.json" with { type: "json" };
import { skyBlend, stormLevel } from "../../game/daynight.js";
import { cloudCover } from "../../game/sky.js";
import { CLOUD_GRID, cloudVoxels, eachCloud } from "../cloudShapes.js";
import { sunVisibility } from "../sun.js";
import { sunShadow } from "./shadows.js";
import { tuning } from "../../game/tuning.js";

const SKY = EFFECTS.skyCover || {}, CLOUDS = EFFECTS.sky.clouds;

//: Cuánta luz de sol hay para proyectar una sombra, 0..1. Sale del mismo
//: continuo del que sale la paleta, así que la nube se apaga al anochecer al
//: mismo ritmo con el que el suelo se pone azul.
function daylight() {
  const { from, to, k, storm = 0 } = skyBlend();
  const w = (phase) => (SKY.phaseLight && SKY.phaseLight[phase] != null
    ? SKY.phaseLight[phase]
    : phase === "dawn" ? w("sunset") : 1);
  const base = w(from) + (w(to) - w(from)) * k;
  return base + (w("storm") - base) * storm;
}

// LA SILUETA de cada nube, pintada una vez por variante: sus columnas de vóxeles en negro, suavizadas. Es la MISMA
// nube que cruza encima (`c2d/clouds.js`) y que se ve desde el suelo en 3D, así que la sombra tiene su forma.
const CELL = 8, PAD = 3;
const silhouettes = new Map();
function silhouette(variant, kind) {
  const key = `${kind}:${variant}`;
  let cv = silhouettes.get(key);
  if (cv) return cv;
  const shape = cloudVoxels(variant, kind), w = (shape.nx + 2 * PAD) * CELL, h = (shape.ny + 2 * PAD) * CELL;
  const raw = document.createElement("canvas");
  raw.width = w; raw.height = h;
  const r = raw.getContext("2d");
  r.fillStyle = `rgb(${SKY.inks[0].rgb})`;   // una máscara: se tiñe después (`tinted`)
  for (let y = 0; y < shape.ny; y++) for (let x = 0; x < shape.nx; x++) {
    if (shape.top[x + shape.nx * y]) r.fillRect((x + PAD) * CELL, (y + PAD) * CELL, CELL, CELL);
  }
  cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const g = cv.getContext("2d");
  g.filter = `blur(${SKY.blurCells * CELL}px)`;
  g.drawImage(raw, 0, 0);
  silhouettes.set(key, cv);
  return cv;
}

/**
 * La sombra de las nubes sobre el rectángulo visible.
 *
 * Cada nube de la retícula (la misma de `c2d/clouds.js`, con la cobertura del cielo de `game/sky.js`) tira la
 * silueta de sus vóxeles, corrida hacia donde cae la sombra del sol a `shadowHeightM` de altura. La pinta el pase de
 * ENCIMA (`canvas2d.js`), con la transformación del mundo, así oscurece por igual el suelo, los techos, los árboles,
 * el tráfico y lo que va en 3D: la nube pasa sobre el puerto entero, también sobre tu vehículo.
 *
 * Sin `effects.json -> skyCover` no dibuja nada.
 */
export function paintSkyCover(g, view, t, worldToDevice) {
  if (!SKY.tile || tuning.quality().cloudShadows === false) return;
  const storm = stormLevel();
  // La tormenta ARMÁNDOSE es cuando más sombra de nube hay; cerrada del todo es penumbra pareja y de eso se encarga
  // la paleta. `4·s·(1-s)` es un arco que vale 0 en los dos extremos y 1 en la mitad
  const gathering = 4 * storm * (1 - storm);
  const alpha = ((SKY.baseAlpha || 0) + (SKY.stormAlpha || 0) * gathering) * daylight() * sunVisibility();
  if (alpha <= 0.001) return;
  // `t` VIENE EN SEGUNDOS: el `lastT` compartido guarda milisegundos a propósito
  const seconds = t || 0, drift = SKY.driftPxPerS || [0, 0];
  const { cover } = cloudCover(seconds);
  const sun = sunShadow(SKY.shadowHeightM || 0), grow = CLOUDS.top.sizeK * (1 + 0.5 * Math.min(1, storm));
  const prev = g.globalAlpha, ink = SKY.inks?.[0];
  if (!ink) return;
  eachCloud(view.x0 - sun.dx, view.y0 - sun.dy, view.x1 - sun.dx, view.y1 - sun.dy, { tile: SKY.tile, seed: SKY.seed || 0,
    dx: seconds * drift[0], dy: seconds * drift[1], cover, variants: CLOUDS.variants, pad: SKY.r[1] * grow * 1.4 }, (c) => {
    const kind = c.high < storm * 0.9 ? "deck" : "cumulus";
    const img = silhouette(c.variant, kind);
    const r = (SKY.r[0] + (SKY.r[1] - SKY.r[0]) * c.size) * grow * (0.35 + 0.65 * c.grow);
    const cell = 2 * r / CLOUD_GRID.nx, w = img.width / CELL * cell, h = img.height / CELL * cell;
    g.globalAlpha = prev * alpha * Math.min(1, c.grow * 1.5);
    const m = g.getTransform();
    g.translate(c.x + sun.dx, c.y + sun.dy);
    g.rotate(c.turn * Math.PI / 2);
    g.drawImage(tinted(img, ink.rgb), -w / 2, -h / 2, w, h);
    g.setTransform(m);
  });
  g.globalAlpha = prev;
}

// la silueta en la tinta del registro (una vez por silueta y tinta)
const tints = new Map();
function tinted(img, rgb) {
  let byRgb = tints.get(img);
  if (!byRgb) tints.set(img, (byRgb = new Map()));
  let cv = byRgb.get(rgb);
  if (cv) return cv;
  cv = document.createElement("canvas");
  cv.width = img.width; cv.height = img.height;
  const g = cv.getContext("2d");
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = `rgb(${rgb})`;
  g.fillRect(0, 0, cv.width, cv.height);
  byRgb.set(rgb, cv);
  return cv;
}
