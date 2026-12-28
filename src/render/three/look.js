// CÓMO RESPONDE CADA MATERIAL A LA LUZ (`effects.json → view3d.look`), sumado al material de siempre después de `lampField.apply`:
//   · GRANO: ruido hecho una vez en una textura que se repite — su pendiente es el mapa de normales, y lleva también la rugosidad;
//   · BRILLO del sol según esa rugosidad, sólo donde el sol de verdad pega (lee la luz directa, que ya trae la sombra);
//   · MOJADO: con lluvia el suelo se oscurece, se alisa y devuelve el cielo;
//   · CANTO de luz (Fresnel) en la gente y los vehículos, y LUZ QUE ATRAVIESA la piel y las hojas.
// `uLookK` en 0 —la vista del mapa— deja el material exactamente como era.
import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RepeatWrapping, Vector3 } from "three";
import { SHORE, waterUniforms } from "./water.js";
import { MEAN_M } from "../../domain/coast.js";
import EFFECTS from "../../assets/effects.json" with { type: "json" };

export const LOOK = EFFECTS.view3d.look;
export const lookUniforms = { uLookK: { value: 0 }, uLookWet: { value: 0 }, uLookSun: { value: new Vector3(0, 1, 0) }, uLookInk: { value: new Color() }, uLookSky: { value: new Color() }, uLookGrain: { value: null } };

let grain = null;
function grainTexture() {
  if (grain) return grain;
  const n = 256, h = new Float32Array(n * n), data = new Uint8Array(n * n * 4);
  const rnd = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y, g, k) => { const a = x * g / n, b = y * g / n, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, U = u * u * (3 - 2 * u), V = v * v * (3 - 2 * v), q = (p, r) => rnd(p % g, r % g, k); return (q(i, j) * (1 - U) + q(i + 1, j) * U) * (1 - V) + (q(i, j + 1) * (1 - U) + q(i + 1, j + 1) * U) * V; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = noise(x, y, 8, 1) * 0.42 + noise(x, y, 23, 2) * 0.3 + noise(x, y, 61, 3) * 0.18 + noise(x, y, 128, 4) * 0.1;
  const at = (x, y) => h[((y + n) % n) * n + ((x + n) % n)], byte = (v) => Math.max(0, Math.min(255, 127.5 + v * 127.5));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4;
    data[i] = byte((at(x - 1, y) - at(x + 1, y)) * 7); data[i + 1] = byte((at(x, y - 1) - at(x, y + 1)) * 7);
    data[i + 2] = 255 * noise(x, y, 12, 6); data[i + 3] = 255 * h[y * n + x];
  }
  grain = new DataTexture(data, n, n, RGBAFormat); grain.wrapS = grain.wrapT = RepeatWrapping; grain.magFilter = LinearFilter; grain.minFilter = LinearMipmapLinearFilter; grain.generateMipmaps = true; grain.anisotropy = 4; grain.needsUpdate = true;
  return grain;
}

const f = (x) => Number(x || 0).toFixed(4);
/** `applyLamps` y la respuesta `kind`, en uno: lo que reciben las capas que arman sus propios materiales. */
export const lampsAnd = (applyLamps, kind) => applyLamps && ((material) => applyLook(applyLamps(material), kind));
/** Le suma a `material` la respuesta `kind` de `view3d.look.kinds`. Va DESPUÉS de `applyLamps`, que declara `vLampWorld`. */
export function applyLook(material, kind) {
  const K = LOOK.kinds[kind]; if (!K || material.userData.look) return material;
  material.userData.look = kind; lookUniforms.uLookGrain.value ??= grainTexture();
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => `${key}|look:${kind}`;
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    if (!shader.fragmentShader.includes("vLampWorld")) return;
    Object.assign(shader.uniforms, lookUniforms);
    // lo que el mar moja: la arena y las piedras de la orilla (`water.js → SHORE`)
    if (K.shore) for (const u of ["uT", "uTide", "uWash", "uWaves", "uTop", "uFoam", "uWaterGrid"]) shader.uniforms[u] = waterUniforms[u];
    shader.fragmentShader = `uniform float uLookK, uLookWet; uniform vec3 uLookSun, uLookInk, uLookSky; uniform sampler2D uLookGrain;\n${K.blocks ? "float lookHash(vec2 p) { vec3 a = fract(mod(p.xyx, 509.0) * vec3(0.1031, 0.1030, 0.0973)); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }\nfloat lookSoil(vec3 c) { " + (K.blocks === "soil" ? "float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)); return smoothstep(0.3, 0.45, (hi - lo) / max(hi, 0.001)) * step(c.b, min(c.r, c.g)) * step(c.r, c.g * 1.9);" : "return 1.0;") + " }\n" : ""}${K.shore ? `uniform float uT, uTide, uWash; uniform sampler2D uWaves; uniform vec3 uTop, uFoam; ${SHORE}` : ""}` + shader.fragmentShader
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        float lookRough = 0.5, lookNear = 0.0, lookPuddle = 0.0, blockTone = 1.0; vec3 lookUp = viewMatrix[1].xyz;
        ${K.blocks ? `float blockK = 0.0;
        #ifdef USE_MAP
        if (uLookK > 0.0) {
          // el dibujo del suelo también se toma por cuadritos: así una mancha, o donde se juntan el zacate y la arena, no sale borrosa
          vec2 wx = dFdx(vLampWorld.xz), wy = dFdy(vLampWorld.xz), ux = dFdx(vMapUv), uy = dFdy(vMapUv); float det = wx.x * wy.y - wx.y * wy.x, px = max(length(wx), length(wy));
          blockK = uLookK * lookSoil(diffuseColor.rgb);
          ${K.shore ? `// debajo del agua el fondo es parejo: es transparente, y a parches se vería el agua a parches
          blockK *= smoothstep(-0.2, 0.1, vLampWorld.y - ${f(MEAN_M)} - uTide);` : ""}
          float near = 1.0 - smoothstep(0.3, 0.7, px / ${f(LOOK.blocks.smallM)});
          if (blockK * near > 0.0 && abs(det) > 1e-9) {
            vec2 to = (floor(vLampWorld.xz / ${f(LOOK.blocks.smallM)}) + 0.5) * ${f(LOOK.blocks.smallM)} - vLampWorld.xz, k = vec2(to.x * wy.y - to.y * wy.x, to.y * wx.x - to.x * wx.y) / det;
            vec3 snap = textureGrad(map, vMapUv + ux * k.x + uy * k.y, ux, uy).rgb;
            #ifdef USE_COLOR
              snap *= vColor.rgb;
            #endif
            diffuseColor.rgb = mix(diffuseColor.rgb, snap, near * uLookK * min(blockK / uLookK, lookSoil(snap)));
          }
        }
        #endif` : ""}
        ${K.shore ? `{ waterSize(vLampWorld.xz); float shoreH = vLampWorld.y - ${f(MEAN_M)} - uTide; if (shoreH < 0.6) { vec4 s = shoreInk(vLampWorld.xz, shoreH, uT, diffuseColor.rgb); diffuseColor.rgb = ${K.shore < 1 ? `mix(diffuseColor.rgb, diffuseColor.rgb * 0.62, s.a)` : "s.rgb"}; } }` : ""}
        if (uLookK > 0.0) {
          lookNear = uLookK * (1.0 - smoothstep(${f(LOOK.farM * 0.35)}, ${f(LOOK.farM)}, distance(cameraPosition, vLampWorld)));
          ${K.bump || K.gloss ? `vec3 face = abs(inverseTransformDirection(normal, viewMatrix)); bool lies = face.y > max(face.x, face.z);
          vec2 q = lies ? vLampWorld.xz : (face.x > face.z ? vLampWorld.zy : vLampWorld.xy);
          vec4 g = texture2D(uLookGrain, q / ${f(K.scaleM)}), fine = texture2D(uLookGrain, q.yx / ${f(K.scaleM * 0.23)});
          vec2 slope = ((g.rg - 0.5) + (fine.rg - 0.5) * 0.7) * ${f(K.bump)} * lookNear; lookRough = clamp(g.b * 0.7 + fine.a * 0.45, 0.0, 1.0);
          ${K.wet ? `lookPuddle = uLookWet * smoothstep(0.45, 0.7, face.y) * smoothstep(0.35, 0.72, texture2D(uLookGrain, q / 23.0).a + uLookWet * 0.22); slope *= 1.0 - 0.85 * lookPuddle;
          diffuseColor.rgb *= 1.0 - 0.34 * uLookWet * uLookK * smoothstep(0.3, 0.7, face.y);` : ""}
          vec3 tilt = lies ? vec3(slope.x, 0.0, slope.y) : (face.x > face.z ? vec3(0.0, slope.y, slope.x) : vec3(slope.x, slope.y, 0.0));
          ${K.blocks ? `// EN CUADROS, como el suelo de la isla: bloques de un solo tono y, de cerca, cuadritos adentro. En "soil", sólo la tierra, la arena y el zacate
          if (blockK > 0.0) {
            float px = max(length(dFdx(q)), length(dFdy(q)));
            vec2 big = floor(q / ${f(LOOK.blocks.bigM)}), small = floor(q / ${f(LOOK.blocks.smallM)});
            float far1 = 1.0 - smoothstep(0.25, 0.7, px / ${f(LOOK.blocks.bigM)}), far2 = 1.0 - smoothstep(0.25, 0.6, px / ${f(LOOK.blocks.smallM)});
            tilt *= 1.0 - 0.85 * blockK;
            blockTone = 1.0 + blockK * ((floor(lookHash(big) * 4.0) / 3.0 - 0.5) * ${f(LOOK.blocks.big)} * far1 + (floor(lookHash(small + 71.0) * 4.0) / 3.0 - 0.5) * ${f(LOOK.blocks.small)} * far2);
          }` : ""}
          normal = normalize(normal + (viewMatrix * vec4(tilt, 0.0)).xyz);
          diffuseColor.rgb *= ${K.blocks ? `blockTone * mix(1.0, 1.0 + (g.a + fine.a - 1.0) * ${f(K.tone)} * lookNear, 1.0 - 0.8 * blockK)` : `1.0 + (g.a + fine.a - 1.0) * ${f(K.tone)} * lookNear`};` : ""}
        }`)
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
        if (uLookK > 0.0) {
          vec3 lookV = normalize(vViewPosition), lookS = (viewMatrix * vec4(uLookSun, 0.0)).xyz, lookH = normalize(lookV + lookS);
          float lookNV = clamp(dot(normal, lookV), 0.0, 1.0), lookHit = clamp(dot(reflectedLight.directDiffuse, vec3(0.333)) / max(0.03, dot(diffuseColor.rgb, vec3(0.333))), 0.0, 1.0);
          ${K.gloss ? `reflectedLight.directDiffuse += uLookInk * lookHit * uLookK * ${f(K.gloss)} * (1.0 - 0.75 * lookRough) * pow(clamp(dot(normal, lookH), 0.0, 1.0), mix(70.0, 9.0, lookRough));` : ""}
          ${K.wet ? `float lookF = pow(1.0 - lookNV, 4.0);
          reflectedLight.indirectDiffuse += uLookSky * uLookK * (lookPuddle * (0.1 + 0.75 * lookF) + uLookWet * 0.12 * lookF);
          reflectedLight.directDiffuse += uLookInk * lookHit * lookPuddle * pow(clamp(dot(normal, lookH), 0.0, 1.0), 160.0) * 2.0;` : ""}
          ${K.rim ? `reflectedLight.indirectDiffuse += (uLookSky * 0.55 + uLookInk * 0.3) * uLookK * ${f(K.rim)} * pow(1.0 - lookNV, 3.2) * (0.35 + 0.65 * clamp(dot(normal, lookUp) * 0.5 + 0.5, 0.0, 1.0));` : ""}
          ${K.through ? `float lookBack = pow(clamp(dot(-lookV, lookS), 0.0, 1.0), 3.0) * 0.7 + clamp(-dot(normal, lookS), 0.0, 1.0) * 0.3;
          reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(${K.tint.map(f).join()}) * uLookInk * lookBack * uLookK * ${f(K.through)};` : ""}
        }`);
  };
  return material;
}
