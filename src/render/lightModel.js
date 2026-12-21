// LA LUZ, UNA SOLA — lo que el lienzo y la escena 3D preguntan para alumbrar lo mismo.
//
// Antes había dos luces que no se hablaban: el lienzo pintaba la noche como una manta que las lámparas perforaban
// (y encima les SUMABA su color, así que el suelo bajo un farol se lavaba hacia blanco), mientras la escena 3D del
// mundo mixto se alumbraba de día y se oscurecía con esa misma manta pintada por encima — así un carro bajo un
// farol no recibía la luz del farol, sólo el hueco de la manta.
//
// Ahora todo se ve como su color MULTIPLICADO por la luz que le llega:
//
//   luz = cielo (`ambientLight`) + Σ lámparas (`lampLight`, con la caída de `lights.json → light.stops`)
//
// El lienzo la arma como mapa de luz (`c2d/nightlights.js`); la escena 3D la recibe como un hemisferio teñido por
// el mismo cielo y un mapa de luz que se combina con focos cercanos (`three/lights3d.js`). Así una
// lámpara nueva —de un color, una intensidad o un radio nuevos— alumbra igual en las dos capas.
import LIGHTS from "../assets/lights.json" with { type: "json" };
import { LAMP_POOL_R } from "../domain/units.js";
import { moonGlow } from "../game/sky.js";
import { lunarEclipse, nightLevel } from "../game/daynight.js";
import { weatherColors } from "./c2d/gfx.js";

export const LIGHT = LIGHTS.light;

/** Un `rgba(r,g,b,a)` del clima → [r, g, b, a] (0–255 y 0–1). */
function parseTint(tint) {
  const m = /rgba?\(([^)]*)\)/.exec(tint || "");
  if (!m) return [0, 0, 0, 0];
  const [r, g, b, a = 1] = m[1].split(",").map(Number);
  return [r, g, b, Number.isFinite(a) ? a : 1];
}

/**
 * LA LUZ DEL CIELO, por canal (0–1): lo que un tinte `rgba(c, a)` puesto encima hacía con el color X —
 * X·(1−a) + c·a— escrito como un producto, X·((1−a) + a·c/255), para que la lámpara pueda SUMARSE a la luz y no
 * al color. En la vista superior, la luna aclara la noche y el eclipse tiñe la luz ambiental.
 */
export function ambientLight(tint = weatherColors().tint) {
  let [r, g, b, a] = parseTint(tint);
  // En el mapa, la claridad nocturna permite leer las calles aun sin luna.
  // El eclipse tiñe sólo la luz del cielo antes de sumar las fuentes locales.
  const map = LIGHT.mapNight, moon = moonGlow(), red = lunarEclipse.amount;
  a = Math.min(1, a * (LIGHT.skyK ?? 1)) * (1 - map.lift * nightLevel());
  a *= 1 - moon * (map.moonLift + (map.eclipseLift - map.moonLift) * red);
  const channel = (c, i) => {
    const light = 1 - a + (a * c) / 255;
    return Math.max(0, Math.min(1, light * (1 - moon * red * (1 - map.eclipseTint[i]))));
  };
  return [channel(r, 0), channel(g, 1), channel(b, 2)];
}

/** Lo que alumbra una lámpara: el color de su tipo (0–1, ya por `lampGain`), su fuerza, su radio en px y su alto. */
export function lampLight(lamp, strength = 1) {
  const spec = LIGHTS.types[lamp.type] || LIGHTS.types.warm;
  // una luz puede traer su PROPIO color (`rgb`, 0–255: el vidrio de un farol, las bombillas de un adorno) y su alto
  const halo = lamp.rgb || spec.halo || LIGHTS.types.warm.halo;
  return {
    spec,
    rgb: halo.map((c) => (c / 255) * LIGHT.lampGain),
    intensity: Math.max(0, (lamp.intensity ?? 1) * strength),
    rPx: lamp.r || LAMP_POOL_R,
    heightM: lamp.heightM ?? spec.stand25?.heightM ?? LIGHT.view3d.defaultHeightM,
  };
}

/** Un color de luz (0–1 por canal) como `rgb()` del lienzo. */
export const lightCss = (L) => `rgb(${L.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(",")})`;

const triplet = (str) => String(str).split(",").map(Number);
/**
 * LOS FAROS DE UN VEHÍCULO, como luces del mismo modelo: `lamp.beam` = { ang, hw, hh, lensX, c } (rumbo, semiejes, posición de las lentes y su
 * registro, `effects.json → vehicle.headlights`). Devuelve, en px de mundo, un cono por faro (`o` la lente, `tip` la
 * punta, `halfPx` cuánto abre) y un pozo chico por lente y por calavera, cada uno con su color de luz (0–255) y su
 * fuerza (`light.beam`), ya por lo de noche que es (`lamp.intensity`).
 */
export function beamLights(lamp) {
  const { ang, hw, hh, lensX = hw - 1, c } = lamp.beam, B = LIGHT.beam, k = Math.max(0, lamp.intensity ?? 1);
  const cs = Math.cos(ang), sn = Math.sin(ang), at = (u, v) => [lamp.x + u * cs - v * sn, lamp.y + u * sn + v * cs];
  const front = c.frontCount === 1 ? [0] : [-1, 1], rear = c.rearCount === 1 ? [0] : [-1, 1];
  const head = triplet(c.color).map((v) => v * B.gain), tail = triplet(c.tailColor).map((v) => v * B.tailGain);
  const halfPx = Math.tan(c.spread) * c.beam * 0.5, out = [];
  for (const side of front) {
    const v = side * hh * 0.55;
    out.push({ o: at(lensX, v), tip: at(hw + c.beam, v), halfPx, rgb: head, alpha: B.alpha * k });
    out.push({ o: at(lensX, v), rPx: c.lampR * B.lensK, rgb: head, alpha: B.lensAlpha * k });
  }
  for (const side of rear) out.push({ o: at(-lensX, side * hh * 0.55), rPx: c.lampR * B.lensK, rgb: tail, alpha: B.tailAlpha * k });
  return out;
}

/** Un color `#rrggbb` (o `#rgb`) → [r, g, b] 0–255; lo que no lo sea, null. */
export function hexRgb(hex) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

// Distancia al cuadrado dividida por el radio al cuadrado. La contribución
// de un foquito es finita incluso al pasar justo a su altura.
export function bulbFalloff(d2) {
  return d2 >= 1 ? 0 : (1 - d2) ** 2 / (1 + 2.4 * d2);
}
