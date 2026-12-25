// LA LUZ DE LAS CUEVAS, PARA QUIEN ENTRA. La peña de adentro de los cerros de la isla ya viene alumbrada en su propia tinta
// (`c2d/isleCave.js`); la gente, las góndolas, el tren y las matas se alumbran con la luz de la escena, que de noche es casi nada. Lo que
// queda debajo del terreno está adentro del cerro —en un salón, o en el túnel de un sendero, de la vía o del cable— y recibe la luz de
// su cueva. El alto del terreno va en una textura, que se arma una sola vez. Las tintas y la fuerza, `feriaAssets.json →
// iriria.view3d.isle.caveLight`; va en el mismo parche de material que las lámparas (`lampField.js`).
// SIN LISTAS EN EL SHADER NI TEXTURAS DE UN CANAL: con las tintas en un `uniform vec3[]` recorrido por índice y el alto en una textura
// `RedFormat`, en un teléfono la gente y las góndolas salían ROJAS adentro de las dos cuevas (aquí, por software, salían bien). Las tintas
// van escritas en el propio shader y el alto en los cuatro canales.
import { Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat, Vector2, Vector4 } from "three";
import { CAVES, isleFrame, isleRoofs, isleWarm } from "../../game/isleWalk.js";

const C = CAVES.light, spot = (H) => `vec2(${H.at.map((v) => v.toFixed(2)).join(", ")})`;
// (`Color` ya pasa la tinta a lineal, que es como suma el material)
const ink = (hex) => { const c = new Color(hex); return `vec3(${[c.r, c.g, c.b].map((v) => (v * C.k).toFixed(4)).join(", ")})`; };
const half = (H) => { const d = new Uint16Array(H.z.length * 4); H.z.forEach((z, i) => d.fill(DataUtils.toHalfFloat(z), i * 4, i * 4 + 4)); const t = new DataTexture(d, H.w, H.h, RGBAFormat, HalfFloatType); t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true; return t; };

export function createCaveLight() {
  const uniforms = {
    // dónde está la isla (metros de Three) y su giro
    caveFrame: { value: new Vector4() }, caveLevel: { value: 0 }, cavePower: { value: 0 },
    caveRoof: { value: half({ z: [0], w: 1, h: 1 }) }, caveBox: { value: new Vector2() }, caveSize: { value: new Vector2(1, 1) },
  };
  let made = false;
  return {
    uniforms,
    /** `eye`: la cámara, en metros de Three; `dark`: 0 de día, 1 de noche. */
    update(eye, dark, ppm) {
      const f = isleFrame(); uniforms.cavePower.value = 0;
      if (!f || Math.hypot(eye.x - f.x / ppm, eye.z - f.y / ppm) > C.reachM || (!made && isleWarm() < 1)) return;
      if (!made) { made = true; const H = isleRoofs(); uniforms.caveRoof.value.dispose(); uniforms.caveRoof.value = half(H); uniforms.caveBox.value.set(H.u, H.v); uniforms.caveSize.value.set(H.w, H.h); }
      uniforms.caveFrame.value.set(f.x / ppm, f.y / ppm, f.c, f.s); uniforms.caveLevel.value = f.level;
      uniforms.cavePower.value = C.dayK + (1 - C.dayK) * Math.min(1, Math.max(0, dark));
    },
    head: `
        uniform vec4 caveFrame;
        uniform vec2 caveBox, caveSize;
        uniform float caveLevel, cavePower;
        uniform sampler2D caveRoof;
        vec3 caveLight(vec3 p) {
          vec2 d = p.xz - caveFrame.xy, q = vec2(d.x * caveFrame.z + d.y * caveFrame.w, d.y * caveFrame.z - d.x * caveFrame.w), k = (q - caveBox + 0.5) / caveSize;
          if (any(lessThan(k, vec2(0.0))) || any(greaterThan(k, vec2(1.0)))) return vec3(0.0);
          float under = smoothstep(${C.underM[0].toFixed(2)}, ${C.underM[1].toFixed(2)}, texture2D(caveRoof, k).r - (p.y - caveLevel));
          vec3 light = ${ink(C.inks[0])}; float best = distance(q, ${spot(CAVES.halls[0])}), other;
          ${CAVES.halls.slice(1).map((H, i) => `other = distance(q, ${spot(H)}); if (other < best) { best = other; light = ${ink(C.inks[i + 1])}; }`).join("\n          ")}
          return light * under * cavePower;
        }
`,
    // de arriba llega un poco más que de abajo, para que la persona y la góndola conserven su volumen
    body: `
        if (cavePower > 0.0) reflectedLight.indirectDiffuse += response * caveLight(vLampWorld) * (0.8 + 0.2 * dot(normal, viewMatrix[1].xyz));`,
  };
}
