// src/render/three/sky3d.js — EL CIELO EN 3D: la bóveda, las estrellas, el sol, la luna y las nubes de vóxeles.
//
// Caminando por el puerto o con el dron, arriba había un color plano. Ahora hay un cielo: una bóveda con el
// degradé de cada hora y el resplandor alrededor del sol, los cerros del otro lado del golfo en el horizonte, el
// sol donde le toca según la fecha (`game/sky.js`: el analema), la luna con su fase —es una ESFERA alumbrada
// desde donde está el sol, así que creciente, llena y menguante salen solas y la nueva no se ve—, las estrellas
// girando alrededor del polo, y nubes de vóxeles (`render/cloudShapes.js`) que derivan con el viento, se tiñen
// con el atardecer y se cierran en un techo plomizo cuando viene la tormenta.
//
// VA EN SU PROPIA ESCENA Y SE PINTA ANTES QUE EL MUNDO, con una cámara que mira igual pero ve hasta 9 km: el
// plano lejano del mundo está a 600 m (la niebla ya se lo comió) y una nube a dos kilómetros no cabría. El mundo
// se pinta encima después de limpiar la profundidad. Lo que se mide está en `effects.json → sky`.
import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight, Fog, Group,
  HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, PerspectiveCamera, Points, Quaternion, Scene,
  ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, Vector3,
} from "three";
import EFFECTS from "../../assets/effects.json" with { type: "json" };
import { skyBlend, stormLevel, nightLevel, lightning, lunarEclipse } from "../../game/daynight.js";
import { cloudCover, moonPosition, starTurn, starlight, sunPosition } from "../../game/sky.js";
import { CLOUD_GRID, cloudVoxels, eachCloud, voxelAt } from "../cloudShapes.js";
import { flash as burst } from "./fireworks.js";
import { tuning } from "../../game/tuning.js";

const SKY = EFFECTS.sky, RAD = Math.PI / 180;
const R = 6000;                    // el radio de la bóveda, m
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const mix = (a, b, t) => a + (b - a) * t;
// del mundo (este, sur, arriba) a three (x, y arriba, z al sur)
const toThree = (p, out) => out.set(p.x, p.z, p.y);

/** Los colores de una tabla por fase, mezclados con el continuo del cielo y la tormenta encima. */
function phaseMixer(table, keys, numbers = []) {
  const C = Object.fromEntries(Object.entries(table).map(([phase, v]) => [phase, {
    ...Object.fromEntries(keys.map((k) => [k, new Color(v[k])])), ...Object.fromEntries(numbers.map((k) => [k, v[k]])),
  }]));
  const out = { ...Object.fromEntries(keys.map((k) => [k, new Color()])) };
  const tint = new Color();
  return () => {
    const { from, to, k } = skyBlend(), a = C[from] || C.sunny, b = C[to] || C.sunny, s = C.storm, n = nightLevel();
    const w = Math.min(1, stormLevel()) * 0.9;
    for (const key of keys) {
      // una tormenta de noche sigue siendo de noche
      tint.copy(s[key]).lerp(C.night[key], n * 0.85);
      out[key].copy(a[key]).lerp(b[key], k).lerp(tint, w);
    }
    for (const key of numbers) out[key] = mix(mix(a[key], b[key], k), mix(s[key], C.night[key], n * 0.85), w);
    return out;
  };
}

/** La malla de una nube: una cara por cada lado de cubo que da al aire, con su tono por orientación. */
export function cloudGeometry(shape) {
  const { nx, ny, nz } = shape, pos = [], nor = [], col = [];
  const FACES = [
    [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], 1.0],      // arriba
    [[0, 0, -1], [[0, 1, 0], [1, 1, 0], [1, 0, 0], [0, 0, 0]], 0.62],    // abajo
    [[1, 0, 0], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], 0.86],
    [[-1, 0, 0], [[0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]], 0.8],
    [[0, 1, 0], [[1, 1, 0], [0, 1, 0], [0, 1, 1], [1, 1, 1]], 0.83],
    [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], 0.88],
  ];
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    if (!voxelAt(shape, x, y, z)) continue;
    const grain = 0.94 + 0.06 * hash(x * 3.1 + y * 7.7 + z * 13.3);
    for (const [n, quad, tone] of FACES) {
      if (voxelAt(shape, x + n[0], y + n[1], z + n[2])) continue;
      // centrada en planta, con la base en 0; rejilla (x, y, z arriba) → three (x, z arriba→y, y→z)
      const v = quad.map(([a, b, c]) => [x + a - nx / 2, z + c, y + b - ny / 2]);
      // más clara arriba: la luz entra por la tapa y la panza queda en sombra
      const shade = tone * grain * (0.82 + 0.18 * (z + 0.5) / nz);
      for (const i of [0, 1, 2, 0, 2, 3]) {
        pos.push(...v[i]); nor.push(n[0], n[2], n[1]); col.push(shade, shade, shade);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
  return g;
}

function glowTexture(stops) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d"), grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, a] of stops) grad.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

const DOME_VERT = `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const DOME_FRAG = `
uniform vec3 zenith; uniform vec3 horizon; uniform vec3 below; uniform vec3 glow; uniform vec3 ridge;
uniform vec3 sunDir; uniform float glowK; uniform float ridgeH; uniform float ridgeSeed; uniform float flash;
varying vec3 vDir;
float hash1(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
// el ruido da la vuelta entera en n pasos: si no cierra, los cerros salen cortados donde el ángulo salta, que es mirando al oeste
float noise1(float turn, float n, float seed) { float x = turn * n, i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash1(mod(i, n) + seed), hash1(mod(i + 1.0, n) + seed), f); }
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  // del horizonte al cenit: casi todo el cambio de color pasa en los primeros grados
  vec3 c = mix(horizon, zenith, pow(clamp(h, 0.0, 1.0), 0.48));
  // el resplandor alrededor del sol, más fuerte y más ancho pegado al horizonte
  float s = max(dot(d, normalize(sunDir)), 0.0);
  float low = 1.0 - clamp(h * 2.2, 0.0, 1.0);
  c += glow * glowK * (pow(s, 6.0) * 0.28 * (0.35 + low) + pow(s, 40.0) * 0.4);
  // los cerros del otro lado del golfo: una silueta que no se mueve
  float az = atan(d.z, d.x) / 6.2831853 + 0.5;
  float hill = ridgeH * (0.35 + 0.9 * noise1(az, 31.0, floor(ridgeSeed * 10.0)) + 0.35 * noise1(az, 107.0, floor(ridgeSeed * 31.0)));
  float far = ridgeH * (0.9 + 1.3 * noise1(az, 14.0, floor(ridgeSeed * 77.0)));
  c = mix(c, mix(ridge, c, 0.55), smoothstep(far + 0.004, far, h));
  c = mix(c, ridge, smoothstep(hill + 0.003, hill, h));
  // bajo el horizonte, el mar y la bruma
  c = mix(c, below, smoothstep(0.0, -0.03, h));
  c = mix(c, vec3(0.93, 0.95, 1.0), flash);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

const STAR_VERT = `
attribute float size; attribute float phase; attribute vec3 tint;
uniform float time; uniform float pixelRatio; uniform float twinkle;
varying vec3 vTint; varying float vGlow;
void main() {
  vTint = tint;
  vGlow = 1.0 - twinkle * (0.5 + 0.5 * sin(time * (1.3 + phase * 2.1) + phase * 40.0));
  // las del horizonte se apagan en la bruma
  vec4 world = modelMatrix * vec4(position, 1.0);
  vGlow *= smoothstep(0.02, 0.22, normalize(world.xyz - cameraPosition).y);
  gl_Position = projectionMatrix * viewMatrix * world;
  gl_PointSize = size * pixelRatio;
}`;
const STAR_FRAG = `
uniform float opacity; varying vec3 vTint; varying float vGlow;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.05, length(p)) * opacity * vGlow;
  gl_FragColor = vec4(vTint * a, a);
  #include <colorspace_fragment>
}`;

const MOON_VERT = `
varying vec3 vN; varying vec3 vP;
void main() {
  vN = normalize(mat3(modelMatrix) * normal);
  vP = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const MOON_FRAG = `
uniform vec3 sunDir; uniform vec3 lit; uniform vec3 mare; uniform float alpha;
uniform vec3 moonDir; uniform vec3 redLit; uniform vec3 redMare;
uniform float shadowOffset; uniform float night;
varying vec3 vN; varying vec3 vP;
float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
void main() {
  // la cara alumbrada es la que mira al sol: la fase sale de la geometría
  float day = smoothstep(-0.04, 0.12, dot(normalize(vN), normalize(sunDir)));
  // los mares, en bloques: la luna también es de cubitos
  vec3 cell = floor(normalize(vP) * 4.5);
  float m = step(0.62, hash3(cell)) * 0.75 + step(0.8, hash3(cell + 9.0)) * 0.25;
  vec3 c = mix(lit, mare, m);
  // Sombra curva sobre la cara visible. Conserva los mares y el terminador.
  if (abs(shadowOffset) < 3.0) {
    vec3 axis = normalize(cross(moonDir, vec3(0.0, 0.0, 1.0)));
    vec3 n = normalize(vN);
    vec2 disk = vec2(dot(n, axis), dot(n, cross(moonDir, axis)));
    float umbra = 1.0 - smoothstep(1.5, 1.95, length(disk - vec2(shadowOffset, 0.05)));
    c = mix(c, mix(redLit, redMare, m), umbra * night);
  }
  gl_FragColor = vec4(c * day, day * alpha);
  #include <colorspace_fragment>
}`;

/** `renderer`: el del mundo. Devuelve { render(camera, …), horizon } — `horizon` es el color para la niebla del mundo. */
export function createSky(renderer) {
  const scene = new Scene();
  const camera = new PerspectiveCamera(60, 1, 20, R * 1.5);
  const D = SKY.dome, domeNow = phaseMixer(D.phases, ["zenith", "horizon", "glow"], ["glowK"]);
  const ridgeDay = new Color(D.ridge.day), ridgeNight = new Color(D.ridge.night);
  const belowDay = new Color(D.below.day), belowNight = new Color(D.below.night);

  // ——— LA BÓVEDA ———
  const domeMat = new ShaderMaterial({
    vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, side: BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: {
      zenith: { value: new Color() }, horizon: { value: new Color() }, below: { value: new Color() }, glow: { value: new Color() },
      ridge: { value: new Color() }, sunDir: { value: new Vector3(0, 1, 0) }, glowK: { value: 0 },
      ridgeH: { value: Math.sin(D.ridge.heightDeg * RAD) }, ridgeSeed: { value: D.ridge.seed }, flash: { value: 0 },
    },
  });
  const dome = new Mesh(new SphereGeometry(R, 48, 24), domeMat);
  dome.renderOrder = -10; dome.frustumCulled = false;
  scene.add(dome);

  // ——— LAS ESTRELLAS: giran alrededor del polo, que en Puntarenas está a 10° sobre el horizonte norte ———
  const ST = SKY.stars, N = ST.count;
  const sp = new Float32Array(N * 3), ss = new Float32Array(N), sph = new Float32Array(N), sc = new Float32Array(N * 3);
  const tints = ST.colors.map((c) => new Color(c));
  for (let i = 0; i < N; i++) {
    // parejo sobre la esfera, y una parte apretada contra una banda: la Vía Láctea
    let z = hash(i * 1.37) * 2 - 1;
    const a = hash(i * 2.91) * Math.PI * 2, band = hash(i * 5.3) < ST.milkyWay;
    if (band) z = (hash(i * 7.7) + hash(i * 8.3) + hash(i * 9.1) - 1.5) * 0.3;
    const r = Math.sqrt(1 - z * z);
    // la banda, inclinada respecto del ecuador celeste
    const x = r * Math.cos(a), y0 = r * Math.sin(a), y = band ? y0 * 0.5 - z * 0.866 : y0, zz = band ? y0 * 0.866 + z * 0.5 : z;
    sp[i * 3] = x * R * 0.96; sp[i * 3 + 1] = y * R * 0.96; sp[i * 3 + 2] = zz * R * 0.96;
    const big = hash(i * 3.3);
    ss[i] = mix(ST.sizePx[0], ST.sizePx[1], big * big * big * (band ? 0.6 : 1));
    sph[i] = hash(i * 6.1);
    const tint = tints[Math.floor(hash(i * 4.9) * tints.length) % tints.length], dim = 0.45 + 0.55 * hash(i * 11.3);
    sc[i * 3] = tint.r * dim; sc[i * 3 + 1] = tint.g * dim; sc[i * 3 + 2] = tint.b * dim;
  }
  const starGeo = new BufferGeometry();
  starGeo.setAttribute("position", new BufferAttribute(sp, 3));
  starGeo.setAttribute("size", new BufferAttribute(ss, 1));
  starGeo.setAttribute("phase", new BufferAttribute(sph, 1));
  starGeo.setAttribute("tint", new BufferAttribute(sc, 3));
  const starMat = new ShaderMaterial({
    vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false,
    uniforms: { time: { value: 0 }, opacity: { value: 0 }, pixelRatio: { value: 1 }, twinkle: { value: ST.twinkle } },
  });
  const stars = new Points(starGeo, starMat);
  stars.frustumCulled = false;
  // el eje del mundo: apunta al norte (−z de three) y sube la latitud
  const pole = new Vector3(0, Math.sin(SKY.latitudeDeg * RAD), -Math.cos(SKY.latitudeDeg * RAD));
  const tiltToPole = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), pole), spin = new Quaternion(), zAxis = new Vector3(0, 0, 1);
  scene.add(stars);

  // ——— EL SOL: un disco y su halo ———
  const soft = glowTexture([[0, 1], [0.25, 0.55], [0.55, 0.16], [1, 0]]);
  const disc = glowTexture([[0, 1], [0.8, 1], [0.92, 0.6], [1, 0]]);
  const sunHigh = new Color(SKY.sun.high), sunLow = new Color(SKY.sun.low);
  const sunDisc = new Sprite(new SpriteMaterial({ map: disc, transparent: true, depthWrite: false, fog: false }));
  const sunHalo = new Sprite(new SpriteMaterial({ map: soft, transparent: true, depthWrite: false, fog: false, blending: AdditiveBlending }));
  const sunSize = 2 * R * 0.9 * Math.tan(SKY.sun.sizeDeg / 2 * RAD), haloSize = 2 * R * 0.9 * Math.tan(SKY.sun.haloDeg / 2 * RAD);
  sunDisc.scale.set(sunSize, sunSize, 1); sunHalo.scale.set(haloSize, haloSize, 1);
  scene.add(sunHalo, sunDisc);

  // ——— LA LUNA: una esfera alumbrada desde el sol ———
  const M = SKY.moon;
  const normalHalo = new Color(M.halo), redHalo = new Color(M.eclipse.halo);
  const moonMat = new ShaderMaterial({
    vertexShader: MOON_VERT, fragmentShader: MOON_FRAG, transparent: true, depthWrite: false, fog: false,
    uniforms: {
      sunDir: { value: new Vector3() }, lit: { value: new Color(M.lit) }, mare: { value: new Color(M.mare) }, alpha: { value: 1 },
      moonDir: { value: new Vector3() }, redLit: { value: new Color(M.eclipse.lit) }, redMare: { value: new Color(M.eclipse.mare) },
      shadowOffset: { value: -3 }, night: { value: 0 },
    },
  });
  const moon = new Mesh(new SphereGeometry(R * 0.88 * Math.tan(M.sizeDeg / 2 * RAD), 32, 20), moonMat);
  const moonHalo = new Sprite(new SpriteMaterial({ map: soft, color: new Color(M.halo), transparent: true, depthWrite: false, fog: false, blending: AdditiveBlending }));
  const moonHaloSize = 2 * R * 0.9 * Math.tan(M.haloDeg / 2 * RAD);
  moonHalo.scale.set(moonHaloSize, moonHaloSize, 1);
  scene.add(moonHalo, moon);

  // ——— LAS NUBES: una malla por variante, instanciada ———
  const CL = SKY.clouds, CS = CL.sky, cloudNow = phaseMixer(CS.phases, ["top", "under", "sun"], ["sunI", "ambient"]);
  const cloudMat = new MeshLambertMaterial({ vertexColors: true });
  const CAP = 40;
  const kinds = ["cumulus", "deck"].map((kind) => Array.from({ length: CL.variants }, (_, i) => {
    const mesh = new InstancedMesh(cloudGeometry(cloudVoxels(i, kind)), cloudMat, CAP);
    mesh.frustumCulled = false; mesh.count = 0;
    scene.add(mesh);
    return mesh;
  }));
  const hemi = new HemisphereLight(0xffffff, 0x8899aa, 1.4), sunLight = new DirectionalLight(0xffffff, 1);
  scene.add(hemi, sunLight, sunLight.target);
  const fog = new Fog(0xffffff, CS.fadeFromM, CS.reachM);
  scene.fog = fog;

  const horizon = new Color(), sunV = new Vector3(), moonV = new Vector3(), m4 = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0);
  const P = new Vector3(), S = new Vector3();
  const white = new Color(1, 1, 1);

  /**
   * Un cuadro. `view`: la cámara del mundo (se copia cómo mira); `t`: segundos; `ppm`. Pinta el cielo en el lienzo
   * del `renderer` SIN limpiar la profundidad después — eso lo hace quien llama antes de pintar el mundo.
   */
  function render(view, t) {
    const sun = sunPosition(), moonAt = moonPosition(), storm = Math.min(1, stormLevel()), night = nightLevel();
    toThree(sun, sunV); toThree(moonAt, moonV);
    camera.fov = view.fov; camera.aspect = view.aspect;
    camera.position.copy(view.position); camera.quaternion.copy(view.quaternion);
    camera.updateProjectionMatrix();
    for (const o of [dome, stars]) o.position.copy(camera.position);

    // la bóveda
    const dm = domeNow(), u = domeMat.uniforms;
    u.zenith.value.copy(dm.zenith); u.horizon.value.copy(dm.horizon); u.glow.value.copy(dm.glow);
    u.glowK.value = dm.glowK * Math.max(0, Math.min(1, (sun.z + 0.12) / 0.2)) * (1 - 0.8 * storm);
    u.sunDir.value.copy(sunV);
    u.ridge.value.copy(ridgeDay).lerp(ridgeNight, night).lerp(dm.horizon, 0.25 + 0.5 * storm);
    u.below.value.copy(belowDay).lerp(belowNight, night).lerp(dm.horizon, 0.45);
    u.flash.value = lightning() * 0.45;
    horizon.copy(dm.horizon);
    // la pólvora del nacimiento enciende el cielo y las nubes
    if (burst.k > 0.003) {
      for (const [c, k] of [[u.zenith.value, 0.035], [u.horizon.value, 0.11], [horizon, 0.07]]) { c.r += burst.color.r * k * burst.sky; c.g += burst.color.g * k * burst.sky; c.b += burst.color.b * k * burst.sky; }
    }

    // las estrellas
    const stl = starlight();
    stars.visible = stl > 0.01;
    if (stars.visible) {
      spin.setFromAxisAngle(zAxis, -starTurn());
      stars.quaternion.copy(tiltToPole).multiply(spin);
      starMat.uniforms.time.value = t;
      starMat.uniforms.opacity.value = stl * (1 - 0.45 * moonAt.lit * Math.max(0, moonAt.z));
      starMat.uniforms.pixelRatio.value = renderer.getPixelRatio();
      // cuántas, por la calidad gráfica (`effects.json → quality.<nivel>.stars`)
      starGeo.setDrawRange(0, Math.round(N * (tuning.quality().stars ?? 1)));
    }

    // el sol: blanco arriba, naranja al ras; se apaga al cruzar el horizonte y detrás del techo de la tormenta
    const sunUp = Math.max(0, Math.min(1, (sun.z + 0.06) / 0.1)) * (1 - 0.92 * storm);
    sunDisc.visible = sunHalo.visible = sunUp > 0.01;
    if (sunDisc.visible) {
      const lowK = 1 - Math.max(0, Math.min(1, sun.z / 0.35));
      sunDisc.position.copy(camera.position).addScaledVector(sunV, R * 0.9);
      sunHalo.position.copy(sunDisc.position);
      sunDisc.material.color.copy(sunHigh).lerp(sunLow, lowK);
      sunHalo.material.color.copy(sunHigh).lerp(sunLow, Math.min(1, lowK * 1.2));
      sunDisc.material.opacity = sunUp; sunHalo.material.opacity = sunUp * (0.55 + 0.35 * lowK);
      const big = 1 + 0.5 * lowK;       // al ras se ve más grande, como en las fotos del Paseo
      sunDisc.scale.set(sunSize * big, sunSize * big, 1);
    }

    // la luna: de día, pálida; la nueva (cara oscura hacia acá) no se ve porque no tiene nada alumbrado
    const moonUp = Math.max(0, Math.min(1, (moonAt.z + 0.05) / 0.1)) * (1 - 0.9 * storm);
    moon.visible = moonUp > 0.01 && moonAt.lit > 0.015;
    moonHalo.visible = moon.visible && night > 0.05;
    if (moon.visible) {
      moon.position.copy(camera.position).addScaledVector(moonV, R * 0.88);
      moonMat.uniforms.sunDir.value.copy(sunV);
      moonMat.uniforms.moonDir.value.copy(moonV);
      moonMat.uniforms.shadowOffset.value = lunarEclipse.shadowOffset;
      moonMat.uniforms.night.value = night;
      moonMat.uniforms.alpha.value = moonUp * mix(M.dayAlpha, 1, night);
      moonHalo.position.copy(moon.position);
      moonHalo.material.color.copy(normalHalo).lerp(redHalo, lunarEclipse.amount);
      moonHalo.material.opacity = 0.42 * night * moonUp * moonAt.lit;
    }

    // las nubes: su luz, su bruma y dónde está cada una
    const cl = cloudNow(), flash = lightning();
    hemi.color.copy(cl.top); hemi.groundColor.copy(cl.under); hemi.intensity = cl.ambient + 2.2 * flash;
    if (burst.k > 0.003) { hemi.color.lerp(burst.color, 0.6 * burst.k); hemi.groundColor.lerp(burst.color, 0.8 * burst.k); hemi.intensity += 1.6 * burst.k; }
    sunLight.color.copy(cl.sun).lerp(redHalo, lunarEclipse.amount * moonUp);
    sunLight.intensity = cl.sunI * (1 - 0.6 * storm);
    const key = night > 0.5 && moonAt.z > 0 ? moonV : sunV;
    sunLight.position.copy(camera.position).addScaledVector(key.y > -0.05 ? key : up, 1000);
    sunLight.target.position.copy(camera.position);
    sunLight.target.updateMatrixWorld();
    fog.color.copy(dm.horizon);
    const { cover } = cloudCover(t), wind = CL.windMS;
    for (const set of kinds) for (const mesh of set) mesh.count = 0;
    const ex = camera.position.x, ez = camera.position.z, reach = CS.reachM;
    const grow = 1 + (CS.stormGrow - 1) * storm, drop = CS.stormDropM * storm;
    eachCloud(ex - reach, ez - reach, ex + reach, ez + reach,
      { tile: CS.tileM, seed: CL.seed, dx: t * wind[0], dy: t * wind[1], cover, variants: CL.variants }, (c) => {
        if (Math.hypot(c.x - ex, c.y - ez) > reach) return;
        // con la tormenta encima, casi todas pasan a ser techo
        const set = kinds[c.high < storm * 0.9 ? 1 : 0], mesh = set[c.variant];
        if (mesh.count >= CAP) return;
        const voxel = mix(CS.voxelM[0], CS.voxelM[1], c.size) * grow * (0.25 + 0.75 * c.grow);
        P.set(c.x, mix(CS.baseM[0], CS.baseM[1], c.high) - drop, c.y);
        q.setFromAxisAngle(up, c.turn * Math.PI / 2);
        S.set(voxel, voxel * (0.8 + 0.5 * c.high), voxel);
        m4.compose(P, q, S);
        mesh.setMatrixAt(mesh.count, m4);
        mesh.setColorAt(mesh.count, white);
        mesh.count++;
      });
    for (const set of kinds) for (const mesh of set) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    renderer.render(scene, camera);
  }

  return { render, horizon, grid: CLOUD_GRID };
}
