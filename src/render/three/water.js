// LA ÚNICA AGUA DEL JUEGO — el mar, el estero, los ríos, las piscinas, y las lagunas, el río y las cascadas de la isla
// (`flow.js`) son este mismo material. Los colores son los del clima (`materials.json → weather`, los mismos del lienzo) y las
// perillas, `water.json → ink`. Lo que la distingue de un color plano:
//   · HONDURA: se ve el fondo en lo bajo y se cierra hacia lo hondo (`clearM`), sobre arena de verdad;
//   · OLITAS: un mapa de normales que se arma una sola vez y corre en tres tamaños;
//   · el CIELO reflejado de costado (Fresnel) y el brillo del sol en las crestas;
//   · la RED DE LUZ del sol en el fondo, y la ESPUMA que sube y baja por la orilla.
// Tres maneras de saber su hondura: `sea`, contra la cota del fondo de su mosaico; `pool`, la de cada vértice; `flow`, lo que
// corre por un cauce (`lane`: a lo ancho, a lo largo, a la orilla, espuma; `run`: velocidad y si cae).
import { Color, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, MeshLambertMaterial, RepeatWrapping, RGBAFormat, Matrix4, Vector3, Vector4 } from "three";
import WATER from "../../assets/water.json" with { type: "json" };

const K = WATER.ink;
export const waterUniforms = {
  uT: { value: 0 }, uTide: { value: 0 }, uFlat: { value: 0 }, uTop: { value: new Color() }, uBot: { value: new Color() }, uFoam: { value: new Color() },
  uSky: { value: new Color() }, uSun: { value: new Vector3(0, 1, 0) }, uSunInk: { value: new Color() }, uSunK: { value: 0 }, uStorm: { value: 0 }, uNight: { value: 0 }, uWaves: { value: null },
  uMirror: { value: null }, uMirrorM: { value: new Matrix4() }, uMirrorK: { value: 0 },
};

// EL TEJIDO DEL AGUA: olitas (normal en rg), la red de luz (b) y las motas de la espuma (a). Se repite sin costura y se arma
// una vez, con ruido propio: nada de esto se baja de la red
let tissue = null;
function wavesTexture() {
  if (tissue) return tissue;
  const n = 256, TAU = Math.PI * 2, h = new Float32Array(n * n), data = new Uint8Array(n * n * 4);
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
  tissue = new DataTexture(data, n, n, RGBAFormat); tissue.wrapS = tissue.wrapT = RepeatWrapping; tissue.magFilter = LinearFilter; tissue.minFilter = LinearMipmapLinearFilter; tissue.generateMipmaps = true; tissue.anisotropy = 4; tissue.needsUpdate = true;
  return tissue;
}

const f = (x) => Number(x).toFixed(4), S = WATER.direction, swellA = S.swellTurns * Math.PI * 2;
const Z = K.shore;
/** LA OLA EN LA ARENA: `swash` dice hasta qué alto sobre el nivel del mar llega ahora la lengua de agua en `p`, y `shoreInk` tiñe la arena que está a
 *  `h` metros sobre él: mojada, con la lámina de agua que sube y se devuelve, y su encaje de espuma. Lo usan el agua y la playa (`look.js`), así que la
 *  orilla es una sola aunque la mitad se dibuje en cada una. Pide `uWaves`, `uTop` y `uFoam`. */
export const SHORE = `
  vec2 swash(vec2 p, float t) {
    float a = texture2D(uWaves, p / 53.0).r, b = texture2D(uWaves, p.yx / 19.0 + 0.3).a, w = fract(t / ${f(Z.everyS)} + a * 1.7), up = w < 0.3 ? sin(w / 0.3 * 1.5708) : pow(1.0 - (w - 0.3) / 0.7, 1.5);
    return vec2(${f(Z.runM)} * (0.12 + 0.88 * up) * (0.35 + 1.2 * b), up);
  }
  // [color, cuánto tapa]
  vec4 shoreInk(vec2 p, float h, float t, vec3 sand) {
    vec2 s = swash(p, t); vec4 g = texture2D(uWaves, p / 3.1), l = texture2D(uWaves, p / 5.7 + vec2(0.0, t * 0.01));
    float soaked = 1.0 - smoothstep(${f(Z.wetM * 0.35)}, ${f(Z.wetM)}, h + (l.a - 0.5) * 0.12), film = 1.0 - smoothstep(s.x - 0.02, s.x, h), low = clamp(h / max(s.x, 0.01), 0.0, 1.0);
    float lace = max((1.0 - smoothstep(0.0, 0.028, abs(h - s.x + 0.012))) * smoothstep(0.3, 0.5, g.a), film * smoothstep(0.32, 0.62, l.b + g.b * 0.35) * (0.25 + 0.55 * s.y) * smoothstep(0.0, 0.25, low));
    vec3 ink = mix(sand, mix(sand * ${f(Z.dark)}, uTop, film * 0.42), soaked);
    return vec4(mix(ink, uFoam, lace * 0.92), max(soaked, lace));
  }
`;
const HEAD = `
  uniform float uT, uTide, uFlat, uSunK, uStorm, uNight; uniform vec3 uTop, uBot, uFoam, uSky, uSun, uSunInk; uniform sampler2D uWaves; uniform vec4 uLook;
  varying vec3 vSea; vec3 waterGlow; float waterSee;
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
    #ifdef W_SEA
      float bed = texture2D(uBed, (p - uBedAt.xy) * uBedAt.zw).r * uBedZ.y + uBedZ.x, deep = vSea.y - bed;
    #endif
    #ifdef W_POOL
      float deep = vDeep;
    #endif
    #ifdef W_FLOW
      if (abs(vHull.x) < uHalf.x && abs(vHull.y) < uHalf.y && vHull.z > -0.6 && vHull.z < 1.4) discard;
      bool onBed = vRun.y < -0.5; fall = max(vRun.y, 0.0); p = vec2(vLane.x, vLane.y - vRun.x * t); float deep = onBed ? vLane.z : clamp(vLane.z * 0.7, 0.0, 1.6) + 0.35; edge = vLane.w;
    #endif
    // el oleaje: crestas anchas que marchan hacia la costa, partidas por un ruido grande para que no salgan a regla
    vec2 go = vec2(${f(Math.sin(swellA))}, ${f(-Math.cos(swellA))});
    vec4 big = texture2D(uWaves, p / 61.0 + go * t * 0.012), b1 = texture2D(uWaves, p / ${f(K.rippleM[0])} + go * t * 0.05), b2 = texture2D(uWaves, vec2(p.y, -p.x) / ${f(K.rippleM[1])} - go.yx * t * 0.07), b3 = texture2D(uWaves, p / ${f(K.rippleM[2])} + vec2(t * 0.11, -t * 0.06));
    float rough = still * (1.0 + 1.1 * uStorm), roll = sin(dot(p, go) * 0.31 - t * 0.85 + (big.r - 0.5) * 7.0);
    vec2 tilt = ((b1.rg - 0.5) * 0.85 + (b2.rg - 0.5) * 0.5 + (b3.rg - 0.5) * 0.4 * (1.0 - 0.6 * uFlat) + go * roll * 0.16) * rough;
    float seen = exp(-max(deep, 0.0) * 1.9 / uLook.x), day = uSunK;
    vec3 ink = mix(uTop, uBot, clamp(0.62 - seen * 0.62 + (big.g - 0.5) * 0.5 + tilt.x * 0.35, 0.0, 1.0));
    float comb = texture2D(uWaves, vec2(dot(p, vec2(-go.y, go.x)) / 90.0, dot(p, go) / 16.0 - t * 0.02)).a, crest = smoothstep(0.62, 1.0, roll) * smoothstep(0.5, 0.66, comb) * still;
    ink = mix(ink, mix(uTop, uFoam, 0.6), crest * (0.16 + 0.5 * uStorm));
    // la red de luz: dos tejidos que se cruzan, sólo donde hay sol y el fondo está cerca
    float net = min(texture2D(uWaves, p / 7.3 + tilt * 0.12 + t * 0.016).b, texture2D(uWaves, vec2(-p.y, p.x) / 6.1 + tilt * 0.12 - t * 0.02).b);
    waterGlow = uSunInk * net * uLook.z * day * smoothstep(0.02, 0.45, deep) * exp(-max(deep, 0.0) * 0.55);
    waterSee = mix(0.96, 0.26, seen);
    #ifdef W_FLOW
      // sobre su fondo de verdad se ve a través, como el mar; la que cae y la del canal, no
      waterSee = onBed ? waterSee * smoothstep(-0.02, 0.2, deep) : 1.0;
      if (fall > 0.5) {
        // cae en racimos, más largos que anchos, a dos pasos distintos
        float a = texture2D(uWaves, vec2(vLane.x * 0.16, (vLane.y - vRun.x * t) * 0.045)).a, c = texture2D(uWaves, vec2(vLane.x * 0.33 + 0.4, (vLane.y - vRun.x * 1.35 * t) * 0.09)).a, n = a * 0.6 + c * 0.5;
        ink = mix(mix(uTop, uBot, 0.25), uFoam, smoothstep(0.4, 0.72, n) * 0.85 + edge * 0.5); waterGlow *= 0.0; edge = 0.0;
      }
    #endif
    // la espuma: donde el agua se acaba, con su vaivén, y la ola que viene atrás llegando a la orilla
    float grain = b2.a * 0.55 + b3.a * 0.45, wash = 0.5 + 0.5 * sin(t * 1.35 + big.r * 9.0), rim = uLook.y * (0.55 + 0.9 * wash);
    float foam = (1.0 - smoothstep(rim * 0.25, rim, deep + (grain - 0.5) * rim * 1.6));
    #ifdef W_SEA
      float march = fract(t * 0.16 + big.r * 1.4), at = mix(1.25, 0.12, march), line = 1.0 - smoothstep(0.03, 0.17, abs(deep - at + (grain - 0.5) * 0.22));
      foam = max(foam, line * smoothstep(0.0, 0.25, march) * smoothstep(0.38, 0.6, grain) * 0.75);
      foam = max(foam, crest * uStorm * smoothstep(0.5, 0.62, grain));
      // en la orilla el agua se adelgaza hasta ser la lámina que moja la arena, y la espuma viene con la ola
      vec2 lap = swash(p, t); foam *= mix(0.3, 1.0, lap.y) * smoothstep(-0.01, 0.03, deep); waterSee *= smoothstep(-0.02, 0.24, deep) * 0.86 + 0.14 * step(0.0, deep);
    #endif
    foam = clamp(foam + edge * smoothstep(0.35, 0.75, grain + edge * 0.4), 0.0, 1.0) * 0.9;
    #ifdef W_POOL
      waterGlow += vec3(0.02, 0.36, 0.72) * uNight * (0.45 + net * 0.75) * smoothstep(0.0, 0.8, deep);   // los focos de adentro
    #endif
    diffuseColor.rgb = mix(ink, uFoam, foam); waterGlow *= 1.0 - foam; waterSee = max(waterSee, foam * 0.92 * step(0.01, waterSee));
    #ifdef W_SEA
      // en el mapa la arena la pinta el lienzo, y lo mojado se le pone encima desde aquí
      if (uFlat > 0.5 && deep < 0.0) { vec4 s = shoreInk(p, -deep, t, vec3(0.62, 0.45, 0.27)); diffuseColor.rgb = s.rgb; waterSee = s.a * (0.5 + 0.5 * step(0.5, foam)); waterGlow *= 0.0; foam = 0.0; tilt *= 0.0; }
    #endif
    diffuseColor.a = waterSee; waterTilt = tilt * (1.0 - fall) * (1.0 - 0.6 * foam); waterFoam = foam;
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
    outgoingLight = lit; diffuseColor.a = clamp(max(diffuseColor.a, max(fres * 0.9, spark)) * step(0.004, diffuseColor.a), 0.0, 1.0);
  }
`;

/** El material del agua. `kind`: `sea` | `pool` | `flow`; `own`: sus uniformes propios (el fondo del mosaico, el casco). */
export function waterMaterial(kind, applyLamps, own = {}) {
  waterUniforms.uWaves.value ??= wavesTexture();
  const L = kind === "sea" ? K : { ...K, ...K.pool }, look = new Vector4(L.clearM, L.foamM, L.caustics, kind === "sea" ? 1 : L.waveK);
  const m = new MeshLambertMaterial({ side: DoubleSide, transparent: true, depthWrite: kind === "flow" });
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
