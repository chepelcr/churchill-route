// Las guirnaldas pueden pasar a varias alturas sobre el mismo punto del
// parque. Un volumen acotado a los adornos permite sumar su luz difusa sin
// proyectar la corona del tanque sobre el suelo ni gastar focos con sombra.
import { Box3, Color, Data3DTexture, LinearFilter, Vector3 } from "three";
import { LIGHT, bulbFalloff, lampLight } from "../lightModel.js";

const COARSE_M3 = 1.5e6;
export function createBulbField() {
  const bulbMap = { value: null }, bulbStrength = { value: 0 };
  const bulbOrigin = { value: new Vector3() }, bulbScale = { value: new Vector3() };
  const color = new Color(), corner = new Vector3(), bounds = new Box3();
  let previous = new Set(), cell = 1;

  function include(box, p, ppm) {
    const x = p.x / ppm, y = p.baseM + p.heightM, z = p.y / ppm, r = p.r / ppm;
    box.min.min(corner.set(x - r, y - r, z - r));
    box.max.max(corner.set(x + r, y + r, z + r));
  }

  function update(lamps, ppm, strength) {
    bulbStrength.value = lamps.length ? strength : 0;
    if (!lamps.length || (previous.size === lamps.length && lamps.every(p => previous.has(p)))) return;

    // Durante la onda solo cambia un tramo. Redibujar su zona con todas las
    // luces que la cruzan conserva las superposiciones sin acumular residuos.
    const next = new Set(lamps), dirty = new Box3();
    for (const p of previous) if (!next.has(p)) include(dirty, p, ppm);
    for (const p of next) if (!previous.has(p)) include(dirty, p, ppm);
    previous = next;
    const { min, max } = bounds;
    if (!bounds.containsBox(dirty)) {
      // Malla de un metro (o de dos) anclada al mundo. La cámara puede moverse sin
      // desplazar los centros de los texeles ni hacer oscilar el brillo.
      bounds.makeEmpty();
      for (const p of lamps) include(bounds, p, ppm);
      // un campo muy grande (la feria con toda su isla) va con texeles de dos metros: ocho veces menos memoria y armado
      const size = max.clone().sub(min); cell = size.x * size.y * size.z > COARSE_M3 ? 2 : 1;
      min.divideScalar(cell).floor().multiplyScalar(cell);
      max.divideScalar(cell).ceil().multiplyScalar(cell);
      const { x: w, y: h, z: d } = max.clone().sub(min).divideScalar(cell).addScalar(1);
      bulbOrigin.value.copy(min).subScalar(0.5 * cell);
      bulbScale.value.set(1 / w / cell, 1 / h / cell, 1 / d / cell);
      bulbMap.value?.dispose();
      const texture = new Data3DTexture(new Uint8Array(w * h * d * 4), w, h, d);
      texture.minFilter = texture.magFilter = LinearFilter;
      bulbMap.value = texture;
      dirty.copy(bounds);
    }
    const { data, width: w, height: h } = bulbMap.value.image;
    const lo = dirty.min.sub(min).divideScalar(cell).floor(), hi = dirty.max.sub(min).divideScalar(cell).ceil();
    for (let k = lo.z; k <= hi.z; k++) for (let j = lo.y; j <= hi.y; j++) {
      const row = (k * h + j) * w;
      data.fill(0, 4 * (row + lo.x), 4 * (row + hi.x + 1));
    }
    for (const p of lamps) {
      const x = (p.x / ppm - min.x) / cell, y = (p.baseM + p.heightM - min.y) / cell, z = (p.y / ppm - min.z) / cell, r = p.r / ppm / cell;
      if (x + r < lo.x || x - r > hi.x || y + r < lo.y || y - r > hi.y || z + r < lo.z || z - r > hi.z) continue;
      const L = lampLight(p);
      color.setRGB(...L.rgb).convertSRGBToLinear().multiplyScalar(255 * L.intensity * LIGHT.season.diffuseGain3d);
      for (let k = Math.max(lo.z, Math.ceil(z - r)); k <= z + r && k <= hi.z; k++) {
        for (let j = Math.max(lo.y, Math.ceil(y - r)); j <= y + r && j <= hi.y; j++) {
          const dyz = (k - z) ** 2 + (j - y) ** 2;
          if (dyz >= r * r) continue;
          for (let i = Math.max(lo.x, Math.ceil(x - r)); i <= x + r && i <= hi.x; i++) {
            const f = bulbFalloff((dyz + (i - x) ** 2) / (r * r));
            if (!f) continue;
            const at = 4 * ((k * h + j) * w + i);
            data[at] = Math.min(255, data[at] + color.r * f + 0.5);
            data[at + 1] = Math.min(255, data[at + 1] + color.g * f + 0.5);
            data[at + 2] = Math.min(255, data[at + 2] + color.b * f + 0.5);
          }
        }
      }
    }
    bulbMap.value.needsUpdate = true;
  }
  return { uniforms: { bulbMap, bulbOrigin, bulbScale, bulbStrength }, update };
}
