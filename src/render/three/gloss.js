// EL ESMALTE DE LAS CARRETAS: el mismo material brillante para lo pintado con tintas (`gloss`) y para lo que lleva una
// lámina (`sheet(src)`). SUMA el reflejo de un cielo oscuro de mentira, con los bombillos del techo, que se
// pinta una vez en un lienzo chico: las tintas no se lavan y el brillo corre por las caras cuando el plato gira, de día y de noche.
import { CanvasTexture, DoubleSide, EquirectangularReflectionMapping, MeshPhongMaterial, AddOperation, SRGBColorSpace, Texture, TextureLoader } from "three";
import MATERIALS from "../../assets/materials.json" with { type: "json" };

// una lámina, DECODIFICADA FUERA DEL CUADRO: como `<img>` se decodifica al subirla a la tarjeta, y eso detenía el juego al llegar a la feria
function sheetMap(src) {
  if (typeof createImageBitmap === "undefined") return new TextureLoader().load(src);
  const map = new Texture(); map.flipY = false;
  fetch(src).then((r) => r.blob()).then((b) => createImageBitmap(b, { imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" }))
    .then((image) => { map.image = image; map.needsUpdate = true; })
    .catch(() => new TextureLoader().load(src, (T) => { map.image = T.image; map.flipY = true; map.needsUpdate = true; }));
  return map;
}

export function createGloss(applyLamps, anisotropy) {
  const G = MATERIALS.carousels.rides.gloss, c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = 256; c.height = 128;
  const sky = g.createLinearGradient(0, 0, 0, 128);
  for (const [at, ink] of [[0, G.sky], [0.47, G.horizon], [0.53, G.ground], [1, G.ground]]) sky.addColorStop(at, ink);
  g.fillStyle = sky; g.fillRect(0, 0, 256, 128);
  g.fillStyle = G.bulb;
  for (let i = 0; i < G.bulbs; i++) for (const [y, r] of [[34, 4.5], [50, 3]]) { g.beginPath(); g.arc((i + (y > 40 ? 0.5 : 0)) / G.bulbs * 256, y, r, 0, 7); g.fill(); }
  const envMap = new CanvasTexture(c); envMap.mapping = EquirectangularReflectionMapping; envMap.colorSpace = SRGBColorSpace;
  const make = (more) => {
    const m = new MeshPhongMaterial({ side: DoubleSide, envMap, combine: AddOperation, reflectivity: G.reflect, specular: G.specular, shininess: G.shininess, ...more });
    applyLamps(m); return m;
  };
  const sheets = new Map();
  return {
    gloss: make({ vertexColors: true }),
    sheet(src) {
      if (!sheets.has(src)) {
        const map = sheetMap(src); map.colorSpace = SRGBColorSpace; map.anisotropy = anisotropy;
        sheets.set(src, make({ map, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
      }
      return sheets.get(src);
    },
  };
}
