// LA ÚNICA AGUA DEL JUEGO — el mar, el estero, los ríos, las piscinas, y las lagunas, el río y las cascadas de la isla
// (`flow.js`) son este mismo material. Los colores son los del clima (`materials.json → weather`, los mismos del lienzo) y las
// perillas, `water.json → ink`. Lo que la distingue de un color plano:
//   · HONDURA: el agua opaca cambia de color según el fondo (`clearM`);
//   · OLITAS: un mapa de normales que se arma una sola vez y corre en tres tamaños;
//   · el CIELO reflejado de costado (Fresnel) y el brillo del sol en las crestas;
//   · la RED DE LUZ del sol en el fondo, y la ESPUMA que sube y baja por la orilla.
// Tres maneras de saber su hondura: `sea`, contra la cota del fondo de su mosaico; `pool`, la de cada vértice; `flow`, lo que
// corre por un cauce (`lane`: a lo ancho, a lo largo, a la orilla, espuma; `run`: velocidad y si cae).
import { Color, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, MeshLambertMaterial, RepeatWrapping, RGBAFormat, Matrix4, Vector3, Vector4 } from "three";
import { WATER_CELL_M } from "../isleGrid.js";
import WATER from "../../assets/water.json" with { type: "json" };
import MATERIALS from "../../assets/materials.json" with { type: "json" };

const K = WATER.ink;
export const waterUniforms = {
  uWaterGrid: { value: new Vector4(0, 0, 1, 0) },
  uSand: { value: new Color() }, uWash: { value: 0 }, uMarch: { value: 0 }, uT: { value: 0 }, uTide: { value: 0 }, uFlat: { value: 0 }, uTop: { value: new Color() }, uBot: { value: new Color() }, uFoam: { value: new Color() },
  uSky: { value: new Color() }, uSun: { value: new Vector3(0, 1, 0) }, uSunInk: { value: new Color() }, uSunK: { value: 0 }, uStorm: { value: 0 }, uNight: { value: 0 }, uWaves: { value: null },
  uMirror: { value: null }, uMirrorM: { value: new Matrix4() }, uMirrorK: { value: 0 },
};

// EL TEJIDO DEL AGUA: olitas (normal en rg), la red de luz (b) y las motas de la espuma (a). Se repite sin costura y se arma
// una vez, con ruido propio: nada de esto se baja de la red
let tissue = null;
function wavesTexture() {
  if (tissue) return tissue;
  const n = SIDE, TAU = Math.PI * 2, h = new Float32Array(n * n), data = new Uint8Array(n * n * 4);
  const rnd = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y, g, k) => { const a = x * g / n, b = y * g / n, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, U = u * u * (3 - 2 * u), V = v * v * (3 - 2 * v), q = (p, r) => rnd((p + g) % g, (r + g) % g, k); return (q(i, j) * (1 - U) + q(i + 1, j) * U) * (1 - V) + (q(i, j + 1) * (1 - U) + q(i + 1, j + 1) * U) * V; };
  const dirs = Array.from({ length: 14 }, (_, i) => { const a = rnd(i, 1, 9) * TAU, f = 2 + Math.floor(rnd(i, 2, 9) * 6); return [Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), rnd(i, 3, 9) * TAU, 1 / (f + 1)]; });
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (const [a, b, p, k] of dirs) s += Math.sin(TAU * (a * x + b * y) / n + p) * k; h[y * n + x] = s; }
  const pts = Array.from({ length: 36 }, (_, i) => [((i % 6) + 0.15 + rnd(i, 5, 4) * 0.7) * n / 6, (Math.floor(i / 6) + 0.15 + rnd(i, 6, 4) * 0.7) * n / 6]);
  const at = (x, y) => h[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let d1 = 1e9, d2 = 1e9; const X = x + (noise(x, y, 8, 5) - 0.5) * 26, Y = y + (noise(x, y, 8, 6) - 0.5) * 26;
    for (const [px, py] of pts) { let dx = Math.abs(X - px) % n, dy = Math.abs(Y - py) % n; dx = Math.min(dx, n - dx); dy = Math.min(dy, n - dy); const d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    const i = (y * n + x) * 4, edge = Math.max(0, 1 - (Math.sqrt(d2) - Math.sqrt(d1)) / 15), g = 5.2;
    data[i] = 127.5 + Math.max(-1, Math.min(1, (at(x - 1, y) - at(x + 1, y)) * g)) * 127; data[i + 1] = 127.5 + Math.max(-1, Math.min(1, (at(x, y - 1) - at(x, y + 1)) * g)) * 127;
    data[i + 2] = 255 * edge ** 2.4; data[i + 3] = 255 * Math.min(1, Math.max(0, noise(x, y, 24, 3) * 0.55 + noise(x, y, 64, 4) * 0.45));
  }
  tissue = new DataTexture(data, n, n, RGBAFormat); tissue.wrapS = tissue.wrapT = RepeatWrapping; tissue.magFilter = LinearFilter; tissue.minFilter = LinearMipmapLinearFilter; tissue.generateMipmaps = true; tissue.anisotropy = 1; tissue.needsUpdate = true;
  return tissue;
}

const f = (x) => Number(x).toFixed(4), S = WATER.direction, swellA = S.swellTurns * Math.PI * 2;
const Z = K.shore, PIX = MATERIALS.voxelSkin.isla, SIDE = 256;
/** LA OLA EN LA ARENA: `swash` dice hasta qué alto sobre el nivel del mar llega ahora la lengua de agua en `p`, y `shoreInk` tiñe la arena que está a
 *  `h` metros sobre él: mojada, con la lámina de agua que sube y se devuelve, y su encaje de espuma. Lo usan el agua y la playa (`look.js`), así que la
 *  orilla es una sola aunque la mitad se dibuje en cada una. Pide `uWaves`, `uTop` y `uFoam`. */
export const SHORE = `
  uniform vec4 uWaterGrid;
  const float waterC = ${f(WATER_CELL_M)};
  float waterFoot;
  // El cuadro no cambia al alejarse. Promediar las olas y el tono al perder resolución.
  void waterSize(vec2 p) {
    waterFoot = min(length(dFdx(p)), length(dFdy(p))) * ${f(PIX.minPx)};
  }
  mat2 waterAxes() { vec2 cs = uWaterGrid.zw; return mat2(cs, vec2(-cs.y, cs.x)); }
  vec2 waterIndex(vec2 p) { return floor(((p - uWaterGrid.xy) * waterAxes()) / waterC); }
  vec2 waterCell(vec2 index) { return uWaterGrid.xy + waterAxes() * ((index + 0.5) * waterC); }
  float waterTone(vec2 index) {
    vec3 a = fract(mod(index.xyx, 509.0) * vec3(0.1031, 0.1030, 0.0973));
    a += dot(a, a.yzx + 33.33);
    float t = fract((a.x + a.y) * a.z);
    return t < 0.18 ? ${f(PIX.tones[0])} : t < 0.5 ? ${f(PIX.tones[1])} : t < 0.82 ? ${f(PIX.tones[2])} : ${f(PIX.tones[3])};
  }
  // el tejido en uv, que da la vuelta cada m metros, promediado en el cuadrito entero: sin esto, en cada borde se marcaba una raya
  vec4 weave(vec2 uv, float m) { return textureLod(uWaves, uv, max(0.0, log2(max(waterC, waterFoot) / m * ${f(SIDE)}))); }
  vec2 swash(vec2 p) {
    float b = weave(p.yx / 90.0 + 0.3, 90.0).a, up = uWash;
    return vec2(${f(Z.runM)} * (0.12 + 0.88 * up) * (0.35 + 1.2 * b), up);
  }
  // Una misma mezcla a ambos lados de la línea de marea.
  vec3 waterLip() { return mix(uTop, uFoam, 0.65 + 0.22 * uWash); }
  // [color, cuánto tapa]
  vec4 shoreInk(vec2 p, float h, float t, vec3 sand) {
    p = waterCell(waterIndex(p)); vec2 s = swash(p);
    vec4 g = weave(p / 68.0, 68.0), l = weave(p / 100.0 + vec2(0.0, t * 0.006), 100.0);
    float soaked = 1.0 - smoothstep(${f(Z.wetM * 0.35)}, ${f(Z.wetM)}, h + (l.a - 0.5) * 0.12), film = 1.0 - smoothstep(s.x - 0.045, s.x + 0.01, h), low = clamp(h / max(s.x, 0.01), 0.0, 1.0);
    float lace = max((1.0 - smoothstep(0.0, 0.046, abs(h - s.x + 0.016))) * smoothstep(0.3, 0.5, g.a), film * smoothstep(0.32, 0.62, l.b + g.b * 0.35) * (0.25 + 0.55 * s.y) * smoothstep(0.0, 0.25, low));
    vec3 ink = mix(sand, mix(sand * ${f(Z.dark)}, uTop, film * 0.42), soaked);
    float inland = smoothstep(0.0, max(0.035, s.x), h);
    return vec4(mix(waterLip(), mix(ink, uFoam, lace * 0.92), inland), max(soaked, lace));
  }
`;
const HEAD = `
  uniform float uWash, uMarch, uT, uTide, uFlat, uSunK, uStorm, uNight; uniform vec3 uTop, uBot, uFoam, uSand, uSky, uSun, uSunInk; uniform sampler2D uWaves; uniform vec4 uLook;
  varying vec3 vSea; vec3 waterGlow;
  #ifdef W_SEA
    uniform sampler2D uMirror; uniform mat4 uMirrorM; uniform float uMirrorK; uniform sampler2D uBed; uniform vec4 uBedAt; uniform vec2 uBedZ;
  #endif
  ${SHORE}
  #ifdef W_POOL
    varying float vDeep;
  #endif
  #ifdef W_FLOW
    varying vec4 vLane; varying vec2 vRun; varying vec3 vHull; uniform vec2 uHalf;
  #endif
`;
const BODY = `
  {
    vec2 p = vSea.xz; float t = uT, still = uLook.w, fall = 0.0, edge = 0.0;
    vec2 index = waterIndex(p);
    #ifdef W_FLOW
      // En el cauce horizontal, llevar el centro del cuadro a las coordenadas
      // de la corriente. La cascada usa sus propios ejes de ancho y caída.
      bool onBed = vRun.y < -0.5;
      mat2 ground = mat2(dFdx(p), dFdy(p)), lane = mat2(dFdx(vLane.xy), dFdy(vLane.xy));
      vec2 flow = vLane.xy;
      if (onBed && abs(determinant(ground)) > 1e-10) flow += lane * (inverse(ground) * (waterCell(index) - p));
      if (!onBed) {
        index = floor(vLane.xy / waterC);
        flow = (index + 0.5) * waterC;
      }
      waterSize(onBed ? p : vLane.xy);
    #else
      waterSize(p);
    #endif
    #ifdef W_SEA
      float bed = texture2D(uBed, (p - uBedAt.xy) * uBedAt.zw).r * uBedZ.y + uBedZ.x, deep = vSea.y - bed;
      if (deep < 0.0 && (uFlat < 0.5 || deep < -${f(Z.wetM)})) discard;
    #endif
    #ifdef W_POOL
      float deep = vDeep;
    #endif
    #ifdef W_FLOW
      if (abs(vHull.x) < uHalf.x && abs(vHull.y) < uHalf.y && vHull.z > -0.6 && vHull.z < 1.4) discard;
      if (onBed && vLane.z <= 0.0) discard;
      fall = max(vRun.y, 0.0); float deep = onBed ? vLane.z : clamp(vLane.z * 0.7, 0.0, 1.6) + 0.35; edge = vLane.w;
    #endif
    // Cuadritos anclados al mundo (al cauce en las cascadas). El agua corre
    // dentro del patrón. El borde húmedo conserva la cota real de la marea.
    float fade = smoothstep(40.0, 260.0, distance(cameraPosition, vSea)) * (1.0 - uFlat);
    float tone = mix(waterTone(index), 1.0, max(fade, smoothstep(waterC, waterC * 2.0, waterFoot)));
    #ifdef W_FLOW
      p = flow - vec2(0.0, vRun.x * t);
    #else
      p = waterCell(index);
    #endif
    // el oleaje: crestas anchas que marchan hacia la costa, partidas por un ruido grande para que no salgan a regla
    vec2 go = vec2(${f(Math.sin(swellA))}, ${f(-Math.cos(swellA))});
    vec2 crossGo = vec2(${f(Math.sin(swellA + S.crossOffsetRad))}, ${f(-Math.cos(swellA + S.crossOffsetRad))});
    vec4 big = weave(p / 80.0 - go * t * 0.012, 80.0);
    vec4 b1 = weave(p / ${f(K.rippleM[0])} - go * t * 0.026, ${f(K.rippleM[0])});
    vec4 b2 = weave(vec2(p.y, -p.x) / ${f(K.rippleM[1])} - crossGo.yx * t * 0.036, ${f(K.rippleM[1])});
    vec4 b3 = weave(p / ${f(K.rippleM[2])} + vec2(t * 0.045, -t * 0.026), ${f(K.rippleM[2])});
    float rough = still * (1.0 + 1.1 * uStorm);
    float crossWave = sin(dot(p, crossGo) * 0.18 - t * 0.57);
    float roll = sin(dot(p, go) * 0.26 - t * ${f(2 * Math.PI / Z.everyS)} + (big.r - 0.5) * 3.0 + crossWave * 0.55);
    vec2 tilt = ((b1.rg - 0.5) * 0.85 + (b2.rg - 0.5) * 0.5 + (b3.rg - 0.5) * 0.4 * (1.0 - 0.6 * uFlat) + go * roll * 0.16) * rough;
    float seen = exp(-max(deep, 0.0) * 1.9 / uLook.x), day = uSunK;
    vec3 ink = mix(uTop, uBot, clamp(0.62 - seen * 0.62 + (big.g - 0.5) * 0.5 + tilt.x * 0.35, 0.0, 1.0));
    float crest = smoothstep(0.54, 0.98, roll) * smoothstep(0.41, 0.59, big.a) * still;
    ink = mix(ink, mix(uTop, uFoam, 0.6), crest * (0.16 + 0.5 * uStorm));
    // la red de luz: dos tejidos que se cruzan, sólo donde hay sol y el fondo está cerca
    float net = min(b1.b, b2.b);
    waterGlow = uSunInk * net * uLook.z * day * smoothstep(0.02, 0.45, deep) * exp(-max(deep, 0.0) * 0.55);

    #ifdef W_FLOW

      if (fall > 0.5) {
        // cae en racimos, más largos que anchos, a dos pasos distintos
        float a = weave(p * vec2(0.025, 0.008), 64.0).a, c = weave(p * vec2(0.04, 0.015) + vec2(0.4, -vRun.x * t * 0.005), 44.0).a, n = a * 0.6 + c * 0.5;
        ink = mix(mix(uTop, uBot, 0.25), uFoam, smoothstep(0.4, 0.72, n) * 0.85 + edge * 0.5); waterGlow *= 0.0; edge = 0.0;
      }
    #endif
    // la espuma: donde el agua se acaba, con su vaivén, y la ola que viene atrás llegando a la orilla
    float grain = big.a * 0.65 + weave(p.yx / 90.0 + t * 0.008, 90.0).a * 0.35, wash = uWash * (0.8 + 0.4 * big.r), rim = uLook.y * (0.55 + 0.9 * wash);
    float foam = (1.0 - smoothstep(rim * 0.25, rim, deep + (grain - 0.5) * rim * 1.6));
    #ifdef W_SEA
      float march = uMarch, at = mix(1.25, 0.12, march), line = 1.0 - smoothstep(0.045, 0.235, abs(deep - at + (grain - 0.5) * 0.22));
      foam = max(foam, line * smoothstep(0.0, 0.25, march) * (1.0 - smoothstep(0.88, 1.0, march)) * smoothstep(0.38, 0.6, grain) * 0.75);
      foam = max(foam, crest * uStorm * smoothstep(0.5, 0.62, grain));
      foam *= 0.75 + 0.25 * uWash;
    #endif
    foam = clamp(foam + edge * smoothstep(0.35, 0.75, grain + edge * 0.4), 0.0, 1.0) * 0.9;
    #ifdef W_POOL
      waterGlow += vec3(0.02, 0.36, 0.72) * uNight * (0.45 + net * 0.75) * smoothstep(0.0, 0.8, deep);   // los focos de adentro
    #endif
    diffuseColor.rgb = mix(ink, uFoam, foam) * tone; waterGlow *= 1.0 - foam;
    #ifdef W_SEA
      diffuseColor.rgb = mix(waterLip(), diffuseColor.rgb, smoothstep(0.0, 0.13, deep));
      // En el mapa la franja mojada se pinta sobre la arena del lienzo.
      if (deep < 0.0) {
        vec4 s = shoreInk(vSea.xz, -deep, t, uSand);
        if (s.a < 0.05) discard;
        diffuseColor.rgb = mix(uSand, s.rgb, s.a);
        waterGlow = vec3(0.0); foam = 0.0; tilt = vec2(0.0);
      }
    #endif
    waterTilt = tilt * (1.0 - fall) * (1.0 - 0.6 * foam); waterFoam = foam;
  }
`;
const LIGHT = `
  {
    vec3 N = normalize(vec3(-waterTilt.x, 1.0, -waterTilt.y)), V = normalize(cameraPosition - vSea), H = normalize(V + uSun);
    if (uFlat > 0.5) V = vec3(0.0, 1.0, 0.0);
    // cerca del horizonte las olitas se promedian: sin esto el mar de lejos hierve
    float far = smoothstep(30.0, 420.0, distance(cameraPosition, vSea)) * (1.0 - uFlat); N = normalize(mix(N, vec3(0.0, 1.0, 0.0), far * 0.75));
    float fres = pow(1.0 - clamp(dot(normalize(mix(N, vec3(0.0, 1.0, 0.0), 0.55)), V), 0.0, 1.0), 4.0) * ${f(K.fresnel)} * (1.0 - waterFoam);
    float spark = pow(clamp(dot(N, H), 0.0, 1.0), mix(260.0, 70.0, far)) * ${f(K.glint)} * uSunK * (1.0 - waterFoam);
    #ifdef W_FLOW
      if (vRun.y > -0.5) fres *= 0.5;
    #endif
    vec3 lit = mix(outgoingLight, diffuseColor.rgb, uFlat) + waterGlow * mix(0.8, 0.55, uFlat);
    vec3 above = uSky;
    #ifdef W_SEA
      if (uMirrorK > 0.0 && uFlat < 0.5) { // lo que hay encima del agua, corrido por las olitas y más mientras más lejos
        vec4 m = uMirrorM * vec4(vSea + vec3(waterTilt.x, 0.0, waterTilt.y) * (0.5 + 3.0 * far), 1.0); vec4 seen = texture2D(uMirror, clamp(m.xy / m.w, 0.002, 0.998));
        seen.a = clamp(seen.a, 0.0, 1.0) * uMirrorK; above = mix(uSky, seen.rgb, seen.a); fres = max(fres, seen.a * 0.42 * pow(1.0 - clamp(V.y, 0.0, 1.0), 1.5) * (1.0 - waterFoam));
      }
    #endif
    lit = mix(lit, above, fres * (1.0 - uFlat)) + uSunInk * spark * (1.0 - 0.6 * uFlat);
    // desde arriba, el lomo de cada olita recoge un poco de luz: es lo que la hace ver mojada en el mapa
    lit += uFlat * uTop * (tiltLight(waterTilt)) * 0.3;
    outgoingLight = lit;
  }
`;

/** El material del agua. `kind`: `sea` | `pool` | `flow`; `own`: sus uniformes propios (el fondo del mosaico, el casco). */
export function waterMaterial(kind, applyLamps, own = {}) {
  waterUniforms.uWaves.value ??= wavesTexture();
  const L = kind === "sea" ? K : { ...K, ...K.pool }, look = new Vector4(L.clearM, L.foamM, L.caustics, kind === "sea" ? 1 : L.waveK);
  const m = new MeshLambertMaterial({ side: DoubleSide, transparent: false, depthWrite: true });
  m.defines = { ["W_" + kind.toUpperCase()]: 1 }; m.customProgramCacheKey = () => "agua:" + kind;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, waterUniforms, { uLook: { value: look }, ...own });
    s.vertexShader = s.vertexShader.replace("void main() {", `varying vec3 vSea; uniform float uTide;
      #ifdef W_POOL
        attribute float deep; varying float vDeep;
      #endif
      #ifdef W_FLOW
        attribute vec4 lane; attribute vec2 run; varying vec4 vLane; varying vec2 vRun; uniform mat4 uHull; varying vec3 vHull;
      #endif
      void main() {`).replace("#include <begin_vertex>", `#include <begin_vertex>
      #ifdef W_SEA
        transformed.y += uTide;
      #endif
      #ifdef W_POOL
        vDeep = deep;
      #endif
      #ifdef W_FLOW
        vLane = lane; vRun = run; vHull = (uHull * vec4(position, 1.0)).xyz;
      #endif
      vSea = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace("void main() {", `${HEAD} vec2 waterTilt; float waterFoam;
      float tiltLight(vec2 q) { return clamp(dot(q, vec2(-0.75, -0.65)) * 1.6, -0.35, 0.8); }
      void main() {`).replace("#include <color_fragment>", `#include <color_fragment>\n${BODY}`).replace("#include <opaque_fragment>", `${LIGHT}\n#include <opaque_fragment>`);
  };
  if (applyLamps) applyLamps(m);
  return m;
}
