// Toda luminaria visible aporta luz aunque no tenga un foco con sombra.
// Una sola pasada suma discos en coordenadas del mundo. El suelo, las fachadas
// y los personajes leen el resultado en su posición real, incluso en las rampas.
import {
  AdditiveBlending, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4,
  OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector3, WebGLRenderTarget,
} from "three";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { createBulbField } from "./bulbField.js";
import { faroWash } from "./faroWash.js";
import { createCaveLight } from "./caveLight.js";

const L = MATERIALS.light3d;

export function createLampField(renderer) {
  const scene = new Scene(), camera = new OrthographicCamera(-1, 1, 1, -1, 0, 2);
  const clearColor = new Color(), bulbs = createBulbField(), caves = createCaveLight();
  const target = new WebGLRenderTarget(L.mapSize, L.mapSize, { depthBuffer: false });
  const area = { value: new Vector3() }, map = { value: target.texture };
  const ink = new ShaderMaterial({
    uniforms: { falloff: { value: L.falloffK } },
    transparent: true, blending: AdditiveBlending, premultipliedAlpha: true,
    depthTest: false, depthWrite: false,
    vertexShader: `
      attribute vec4 profile;
      varying vec4 vProfile;
      varying vec2 vUv;
      varying vec4 vLight;
      void main() {
        vProfile = profile;
        vUv = uv * 2.0 - 1.0;
        // Alfa acumula la altura de las fuentes ponderada por su intensidad.
        float power = dot(instanceColor, vec3(0.333333));
        vLight = vec4(instanceColor, power * instanceMatrix[3].z / 16.0);
        gl_Position = vec4((instanceMatrix * vec4(position, 1.0)).xy, 0.0, 1.0);
      }`,
    fragmentShader: `
      uniform float falloff;
      varying vec4 vProfile;
      varying vec2 vUv;
      varying vec4 vLight;
      void main() {
        // Distancia al poste en fracciones del radio de la lámpara.
        // Inversa cuadrática con centro finito y borde que llega suave a cero.
        float d2 = dot(vUv, vUv);
        // Perfil reservado al faro. Los dos haces comparten el mismo eje
        // en metros del mundo y la misma caída radial que el lienzo.
        if (vProfile.y < 0.0) {
          float d = sqrt(d2);
          float axis = abs(dot(vUv, vProfile.zw)) / max(d, 0.0001);
          float beam = smoothstep(vProfile.x, 1.0, axis);
          float fade = max(0.0, min(smoothstep(-vProfile.y * 0.55, -vProfile.y * 1.5, d), (1.0 - d) / 0.915));
          gl_FragColor = vLight * beam * fade;
          return;
        }
        float edge = max(0.0, 1.0 - d2*d2);
        // Las farolas bajas concentran más luz en su base, sin acortar
        // el radio del halo donde se encuentra con la siguiente farola.
        // Luz «soft»: un baño parejo, sin la caída brusca de un poste
        float k = vProfile.x < 0.0 ? -vProfile.x : max(falloff, vProfile.y * 0.49);
        float pool = edge * edge / (1.0 + k * d2);
        // Descontar solo lo que el foco cercano aporta a ESTE punto.
        // Restarlo en todo el disco oscurecía los bordes al acercar la cámara.
        float direct = max(0.0, vProfile.x) * pool;
        if (vProfile.x > 0.0 && vProfile.y > 0.0) {
          float c = inversesqrt(1.0 + d2 * vProfile.y);
          direct = vProfile.x * c*c*c * smoothstep(vProfile.z, vProfile.w, c);
        }
        gl_FragColor = vLight * max(0.0, pool - direct);
      }`,
  });
  let batch;
  const matrix = new Matrix4(), color = new Color();

  function update(view, ppm, lights, decor = [], strength = 0) {
    bulbs.update(decor, ppm, strength); faroWash.update();
    if (!lights.length) { area.value.z = 0; return; }
    if (!batch || lights.length > batch.instanceMatrix.count) {
      if (batch) { scene.remove(batch); batch.geometry.dispose(); batch.dispose(); }
      const capacity = 2 ** Math.ceil(Math.log2(Math.max(64, lights.length)));
      const quad = new PlaneGeometry(1, 1);
      quad.setAttribute("profile", new InstancedBufferAttribute(new Float32Array(4 * capacity), 4).setUsage(DynamicDrawUsage));
      batch = new InstancedMesh(quad, ink, capacity);
      batch.frustumCulled = false;
      batch.instanceMatrix.setUsage(DynamicDrawUsage);
      scene.add(batch);
    }
    // Fijar el mapa a metros enteros de texel para que no tiemble al caminar.
    const step = Math.ceil((Math.max(view.x1 - view.x0, view.y1 - view.y0) / ppm + 4) * 4 / L.mapSize) / 4;
    const snap = v => Math.round(v / ppm / step) * step;
    const x = snap((view.x0 + view.x1) / 2), z = snap((view.y0 + view.y1) / 2), k = 1 / (step * L.mapSize);
    area.value.set(x, z, k);
    const profile = batch.geometry.getAttribute("profile");
    let count = 0;
    for (const { X, G, Z, Lt, radius, gain, direct, lens, cone, penumbra, beacon, wash } of lights) {
      if (!Lt.intensity) continue;
      const size = 4 * radius * k;
      matrix.makeScale(size, size, 1).setPosition(2 * (X - x) * k, 2 * (Z - z) * k, G + Lt.heightM);
      batch.setMatrixAt(count, matrix);
      // El cono de los postes se atenúa por ángulo y distancia. Las luces
      // puntuales y las torres inclinadas conservan su reparto propio.
      const ratio = lens && radius > 2 * lens ? radius / lens : 0;
      if (beacon) profile.setXYZW(count, Math.cos(beacon.half), -(beacon.fromK || 0.06), Math.cos(beacon.angle), Math.sin(beacon.angle));
      else if (wash) profile.setXYZW(count, -wash, 0, 0, 1);
      else profile.setXYZW(count, direct, ratio * ratio, ratio ? Math.cos(cone) : 0, ratio ? Math.cos(cone * (1 - penumbra)) : 1);
      color.setRGB(...Lt.rgb).convertSRGBToLinear().multiplyScalar(gain * Lt.intensity);
      batch.setColorAt(count++, color);
    }
    profile.needsUpdate = true;
    batch.count = count;
    batch.instanceMatrix.needsUpdate = true;
    if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
    const previous = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
    renderer.getClearColor(clearColor);
    try {
      renderer.setRenderTarget(target);
      renderer.setClearColor(0, 0);
      renderer.render(scene, camera);
    } finally {
      renderer.setRenderTarget(previous);
      renderer.setClearColor(clearColor, alpha);
    }
  }

  // Se añade al material existente para respetar la textura y el relieve del
  // parque. El plano luminoso queda sobre el suelo y se desvanece a la altura
  // de las lámparas, sin iluminar los techos desde abajo.
  function apply(material) {
    const original = material.onBeforeCompile, key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => key + "|lampField";
    material.onBeforeCompile = function (shader, renderer) {
      original.call(this, shader, renderer);
      Object.assign(shader.uniforms, bulbs.uniforms, caves.uniforms, faroWash.uniforms);
      shader.uniforms.lampArea = area;
      shader.uniforms.lampMap = map;
      shader.vertexShader = "varying vec3 vLampWorld;\n" + shader.vertexShader.replace(
        "#include <project_vertex>", `#include <project_vertex>
        vec4 lampAt = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          lampAt = instanceMatrix * lampAt;   // sin esto el público de las graderías se alumbraba como si estuviera en el origen
        #endif
        vLampWorld = (modelMatrix * lampAt).xyz;`);
      shader.fragmentShader = `varying vec3 vLampWorld;
        uniform sampler2D lampMap;
        uniform vec3 lampArea;
        uniform highp sampler3D bulbMap;
        uniform vec3 bulbOrigin, bulbScale;
        uniform float bulbStrength;
        ${caves.head}
        ${faroWash.head}` + shader.fragmentShader.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
        vec3 response = diffuseColor.rgb;
        #ifdef PHONG
          // El barniz devuelve una fracción de la luz ambiente y de los focos
          // incluso con pintura oscura. Sin luz incidente no hay reflejo.
          reflectedLight.indirectSpecular += irradiance * RECIPROCAL_PI * material.specularColor;
          response += material.specularColor;
        #endif
        vec2 lampOffset = (vLampWorld.xz - lampArea.xy) * lampArea.z;
        if (lampArea.z > 0.0 && all(lessThan(abs(lampOffset), vec2(0.5)))) {
          vec4 light = texture2D(lampMap, lampOffset + 0.5);
          float height = 16.0 * light.a / max(dot(light.rgb, vec3(0.333333)), 0.015);
          float amount = 1.0 - smoothstep(height - 1.2, height + 0.75, vLampWorld.y);
          // Una pared o una cara reciben luz lateral. Bajo un alero solo
          // queda el rebote del suelo. La normal ya incluye la postura del NPC.
          float up = dot(normal, viewMatrix[1].xyz);
          float diffuseK = 0.5 + 0.5 * max(up, -0.8);
          reflectedLight.indirectDiffuse += response * light.rgb * amount * diffuseK;
        }
        if (bulbStrength > 0.0) {
          vec3 uvw = (vLampWorld - bulbOrigin) * bulbScale;
          if (all(greaterThanEqual(uvw, vec3(0.0))) && all(lessThanEqual(uvw, vec3(1.0)))) {
            reflectedLight.indirectDiffuse += response * texture(bulbMap, uvw).rgb * bulbStrength;
          }
        }${caves.body}${faroWash.body}`);
    };
    return material;
  }
  return { apply, update, caves: caves.update };
}
