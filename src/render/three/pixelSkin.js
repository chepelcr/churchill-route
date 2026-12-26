// LA PIEL DE VÓXELES CHIQUITOS: lo redondo, hecho de cuadritos escalonados. La malla sigue siendo suave y liviana; quien la vuelve de
// bloques es el material: por cada punto camina el rayo del ojo por la retícula de cubos de `cellM` metros y se queda con el primer cubo
// cuyo centro cae adentro de la superficie. Cada cubo se ve con su tapa y sus costados, a su alto: una loma sale en gradas, una copa en
// cubos, una pared a escuadra queda lisa. El color se toma del centro del cubo (y de hasta `ditherM` más allá: dos tintas que se juntan
// quedan salpicadas) con un tono al azar siempre igual. De lejos el cubo crece al doble, y otra vez, hasta `farM`, para que siempre se note en la pantalla (`minPx` puntos); más allá se apaga solo.
// Son los mismos cuadritos de los avatares. Las perillas, `materials.json → voxelSkin`.
const f = (x) => Number(x).toFixed(4);
const swap = (src, at, more) => { if (!src.includes(at)) throw new Error(`pixelSkin: falta ${at}`); return src.replace(at, more); };
const STEPS = 7;

export function pixelSkin(material, { cellM, farM = cellM, minPx = 3, ditherM, tones, patchK, sides, stairK = 1 }) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey(), lit = !material.isMeshBasicMaterial, c = "pixC";
  material.customProgramCacheKey = () => `${key}|pixel${[cellM, farM, minPx, ditherM, tones, patchK, sides, stairK]}`;
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    // todo se mide desde el ojo y en el marco de la pieza: en metros de mundo a los flotantes no les alcanza la precisión
    shader.vertexShader = "varying vec3 vPix; varying mat3 vPixTurn; flat varying vec3 vPixEye;\n" + swap(shader.vertexShader, "#include <begin_vertex>", `#include <begin_vertex>
      mat4 pixAt = modelMatrix;
      #ifdef USE_INSTANCING
        pixAt = modelMatrix * instanceMatrix;
      #endif
      vec3 pixK = vec3(length(pixAt[0].xyz), length(pixAt[1].xyz), length(pixAt[2].xyz)); mat3 pixR = mat3(pixAt[0].xyz / pixK.x, pixAt[1].xyz / pixK.y, pixAt[2].xyz / pixK.z);
      vec3 pixEye = transpose(pixR) * (cameraPosition - pixAt[3].xyz);
      vPixEye = pixEye; vPix = position * pixK - pixEye; vPixTurn = mat3(viewMatrix) * pixR;`);
    let F = `varying vec3 vPix; varying mat3 vPixTurn; flat varying vec3 vPixEye;
      float pixHash(vec3 p) { p = fract(mod(p, 509.0) * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      vec3 pixFace;
      ` + shader.fragmentShader;
    F = swap(F, "#include <color_fragment>", `
      vec3 pixX = dFdx(vPix), pixY = dFdy(vPix), pixN = cross(pixX, pixY), pixDir = normalize(vPix), pixGoX = dFdx(vColor.rgb), pixGoY = dFdy(vColor.rgb);
      pixN = normalize(pixN + vec3(0.0, 1e-12, 0.0)); if (dot(pixN, pixDir) > 0.0) pixN = -pixN;
      float pixPx = length(vPix) * max(length(dFdx(pixDir)), length(dFdy(pixDir)));
      float pixC = min(${f(farM)}, ${f(cellM)} * exp2(max(0.0, ceil(log2(max(pixPx, 1e-5) * ${f(minPx)} / ${f(cellM)})))));
      float pixNear = 1.0 - smoothstep(0.4, 0.95, pixPx / pixC), pixShade = 1.0;
      vec3 pixBase = floor(vPixEye / pixC), pixFrac = vPixEye - pixBase * pixC;
      pixFace = pixN; vec3 pixInk = vColor.rgb;
      if (pixNear > 0.0) {
        vec3 at = vPix + pixFrac, o = at - pixDir * (0.87 * ${c} / max(-dot(pixDir, pixN), 0.25)), cell = floor(o / ${c}), go = sign(pixDir), inv = 1.0 / max(abs(pixDir), vec3(1e-5));
        vec3 left = ((cell + max(go, 0.0)) * ${c} - o) * go * inv, face = pixN; float hit = 0.0;
        for (int i = 0; i < ${STEPS}; i++) {
          vec3 axis = left.x <= left.y && left.x <= left.z ? vec3(1.0, 0.0, 0.0) : left.y <= left.z ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0);
          cell += axis * go; left += axis * ${c} * inv;
          if (dot(pixN, (cell + 0.5) * ${c} - at) <= 0.0) { face = -axis * go; hit = 1.0; break; }
        }
        vec3 id = cell + pixBase; float t = pixHash(id);
        vec3 to = (cell + 0.5) * ${c} - at + (vec3(pixHash(id + 11.0), pixHash(id + 29.0), pixHash(id + 47.0)) - 0.5) * ${f(ditherM * 2)};
        float a = dot(pixX, pixX), b = dot(pixX, pixY), d = dot(pixY, pixY), det = a * d - b * b;
        if (det > 1e-16) { float p = dot(pixX, to), q = dot(pixY, to); vec3 g = (pixGoX * (p * d - q * b) + pixGoY * (q * a - p * b)) / det; pixInk = clamp(pixInk + g * min(1.0, 0.16 / max(max(abs(g.r), max(abs(g.g), abs(g.b))), 0.0001)), vColor.rgb * 0.6, min(vColor.rgb * 1.7 + 0.02, 1.0)); }
        float tone = t < 0.18 ? ${f(tones[0])} : t < 0.5 ? ${f(tones[1])} : t < 0.82 ? ${f(tones[2])} : ${f(tones[3])};
        pixFace = normalize(mix(pixN, face, pixNear * ${f(stairK)}));
        pixShade = mix(1.0, tone * (face.y > 0.5 ? 1.0 : face.y < -0.5 ? ${f(sides[2])} : abs(face.x) > 0.5 ? ${f(sides[0])} : ${f(sides[1])}), pixNear * mix(0.4, 1.0, hit));
        pixInk = mix(vColor.rgb, pixInk, pixNear); pixShade *= 1.0 + (pixHash(floor(id / 6.0)) - 0.5) * ${f(patchK)};
      }
      diffuseColor.rgb *= pixInk * pixShade;`);
    if (lit) F = swap(F, "#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n      normal = normalize(vPixTurn * pixFace);");
    shader.fragmentShader = F;
  };
  return material;
}
