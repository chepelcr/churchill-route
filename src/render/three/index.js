import { deckRise } from "../../domain/feriaDeck.js";
import { applyLook, lookUniforms } from "./look.js";
import { createPost } from "./post.js";
import { createMirror } from "./mirror.js";
import { createPace } from "./pace.js";
import { createFeriaDeck } from "./feriaDeck.js";
import { capturePhoto } from "../../game/photos.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import ACTORS from "../../assets/actors.json" with { type: "json" };
import {
  Color, DirectionalLight, DoubleSide, Fog, HemisphereLight, MathUtils, MeshBasicMaterial,
  Mesh, MeshLambertMaterial, MeshPhongMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Vector3, WebGLRenderer,
} from "three";
import { setEye3d, withMixed3d } from "../sink3d.js";
import { tuning } from "../../game/tuning.js";
import { autoRenderZoneAt } from "../worldRenderZones.js";
import { WORLD2D as W } from "../../world2d/index.js";
import { state } from "../../game/state.js";
import { showFireworks, showOnStage } from "../../game/nativityShow.js";
import { flash as burstLight, setupFireworks } from "./fireworks.js";
import { CLOUD, CLOUD_INK, cloudAt, cloudFar } from "../../game/isleWalk.js";
import { nightLevel, wetGrip, stormLevel, skyBlend, stormForce, lightning, lightLevel, lunarEclipse, moonlight } from "../../game/daynight.js";
import { tornado as liveTornado } from "../../game/tornado.js";
import { createStorm } from "./storm3d.js";
import { createSea } from "./sea.js";
import { setSeaSheet } from "../c2d/seaSheet.js";
import { createGloss } from "./gloss.js";
import { pixelSkin } from "./pixelSkin.js";
import { createSky } from "./sky3d.js";
import { moonGlow, moonPosition } from "../../game/sky.js";
import { ambientLight } from "../lightModel.js";
import { createLampLights } from "./lights3d.js";
import { surfacePoint } from "./points.js";
import { buildTile, disposeTile } from "./world.js";
import { createCollector } from "./collector.js";
import { collectAround } from "./collect.js";
import { createGroundDetail, setGroundAnisotropy } from "./ground.js";
import { veilAlpha } from "../tunnelVeil.js";
import { sunDirection3, sunlight } from "../sun.js";
import EFFECTS from "../../assets/effects.json" with { type: "json" };

const PALETTE = MATERIALS.captureLighting;

const range = 560;
// LA NIEBLA ES DE LA CÁMARA LIBRE: empieza a `FOG_NEAR_M` del ojo. La vista del juego mira a plomo un rectángulo
// conocido y no tiene — la niebla se corre más allá del plano lejano (`FOG_CLEAR_M`) en vez de quitarse, así el
// paso entre la vista del juego y el dron la abre de a poco y ningún material se recompila al despegar
let cloudK = 0, cloudT = 0;
const cloudInk = new Color();
// el velo que tapa el cielo cuando uno está adentro de la nube: un cuadro pegado a la pantalla
const veil = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, uniforms: { ink: { value: new Color() }, k: { value: 0 } },
  vertexShader: "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: "uniform vec3 ink; uniform float k; void main() { gl_FragColor = vec4(ink, k); \n#include <colorspace_fragment>\n }" }));
veil.frustumCulled = false;
const FOG_NEAR_M = 115, FOG_CLEAR_M = 2400;
const COLLECT_R = 220;   // m alrededor de lo que se mira: más allá la niebla ya se lo come
// A PIE la cámara va a la altura de una persona: lo de más de ~160 m lo tapan la niebla, los árboles y las casas, y
// recolectarlo cada cuadro era la mitad del trabajo. El foco, además, se queda cerca del peatón (`WALK_FOCUS_M`): a
// 140 m adelante pedía trozos de suelo que nadie veía cada vez que uno miraba al horizonte.
const WALK_COLLECT_R = 160, WALK_FOCUS_M = 30;
// …y la sombra a pie cubre lo que se ve de cerca con un mapa propio: ±50 m, con los texeles
// que diga la calidad (`effects.json → quality.<nivel>.walkShadowPx`)
const MOON = EFFECTS.view3d.moonlight, moonInk = new Color(MOON.ink);
const WALK_SHADOW_M = 50, SHADOW_MAP = 2048;
const TOUCH = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
const SHADOW_M = 120;    // m del mapa de sombras a cada lado del punto que se mira (de cerca)
const SHADOW_LOW_M = 70; // …volando bajo (o montado), alrededor de lo que hay delante de la cámara
const SHADOW_MAX_M = 260; // …y lo más que se estira para la vista de arriba
const TALLEST_M = 40;    // lo más alto que se levanta cerca de la cámara (la torre del tanque, el Palacio, una iglesia)
const flashWhite = new Color(PALETTE.flash);   // el cielo de un relámpago
const skyBounce = new Color(PALETTE.skyBounce), landBounce = new Color(PALETTE.landBounce), sunWhite = new Color(PALETTE.sun);
// la luz del cielo del modelo, por canal (`lightModel.js → ambientLight`), reusada cada cuadro
const skyLightK = new Color();
const moonWhite = new Color(0xf2f6ff), moonSky = new Color(0xbac9e4), moonBounce = new Color(0x8694b1);
const eclipse = EFFECTS.sky.moon.eclipse;
const redLight = new Color(eclipse.light), redSky = new Color(eclipse.sky), redBounce = new Color(eclipse.bounce);
const moonTint = new Color(), flashInk = new Color();
let fireworks = null;
const day = new Color(PALETTE.day);
// LA LUZ DE CADA HORA (`materials.json → captureLighting.phases`), mezclada con el continuo del cielo y la tormenta
const PHASE_LIGHT = Object.fromEntries(Object.entries(PALETTE.phases).map(([k, v]) => [k, {
  sky: new Color(v.sky), hemiSky: new Color(v.hemiSky), hemiGround: new Color(v.hemiGround), hemi: v.hemi,
  sun: new Color(v.sun), sunI: v.sunI,
}]));
const stormTint = { sky: new Color(), hemiSky: new Color(), hemiGround: new Color(), sun: new Color() };
const lit = { sky: new Color(), hemiSky: new Color(), hemiGround: new Color(), sun: new Color(), hemi: 0, sunI: 0 };
function lightNow() {
  const { from, to, k } = skyBlend();
  const a = PHASE_LIGHT[from] || PHASE_LIGHT.sunny, b = PHASE_LIGHT[to] || PHASE_LIGHT.sunny, s = PHASE_LIGHT.storm;
  const w = Math.min(1, stormLevel()), n = nightLevel();
  // UNA TORMENTA DE NOCHE SIGUE SIENDO DE NOCHE: el plomo de la tormenta se oscurece hacia la noche lo que la noche pesa
  for (const key of ["sky", "hemiSky", "hemiGround", "sun"]) {
    stormTint[key].copy(s[key]).lerp(PHASE_LIGHT.night[key], n * 0.85);
    lit[key].copy(a[key]).lerp(b[key], k).lerp(stormTint[key], w * 0.85);
  }
  const stormHemi = mix(s.hemi, PHASE_LIGHT.night.hemi * 0.8, n), stormSun = mix(s.sunI, PHASE_LIGHT.night.sunI * 0.5, n);
  lit.hemi = mix(mix(a.hemi, b.hemi, k), stormHemi, w * 0.85);
  lit.sunI = mix(mix(a.sunI, b.sunI, k), stormSun, w);
  lit.hemi *= 1 - 0.15 * n;
  return lit;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;

// corre el sol y su blanco para que el blanco caiga en la retícula de `texel` metros del plano que ve la luz
function snapToTexel(light, texel) {
  if (!(texel > 0)) return;
  const t = light.target.position, p = light.position;
  let fx = t.x - p.x, fy = t.y - p.y, fz = t.z - p.z;
  const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
  // derecha = f × arriba(0,1,0); arriba de la luz = derecha × f
  let rx = -fz, rz = fx; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
  const a = t.x * rx + t.z * rz, b = t.x * ux + t.y * uy + t.z * uz;
  const da = Math.round(a / texel) * texel - a, db = Math.round(b / texel) * texel - b;
  const sx = rx * da + ux * db, sy = uy * db, sz = rz * da + uz * db;
  t.x += sx; t.y += sy; t.z += sz;
  p.x += sx; p.y += sy; p.z += sz;
}

/** La cámara está abajo: caminando por el parque o en los penales (`game/shootout.js`). */
const onGround = () => state.parkWalk || state.shootout || showOnStage();

export function setupPerspective(canvas) {
  const layer = document.createElement("canvas");
  layer.id = "game-perspective";
  layer.style.cssText = "pointer-events:none;visibility:hidden";
  layer.setAttribute("aria-hidden", "true");
  // CON ALFA: en el mundo mixto la escena va ENCIMA del lienzo, transparente donde no hay nada levantado
  const context = layer.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: true });
  if (!context) return null;
  const renderer = new WebGLRenderer({ canvas: layer, context });
  // pedirle a la tarjeta el parte de cada sombreador detiene el cuadro hasta que lo compila: sólo desarrollando
  renderer.debug.checkShaderErrors = !!import.meta.env?.DEV;
  // EL FILTRO ANISOTRÓPICO DEL SUELO: en una tarjeta de verdad 8 es casi gratis y afila el suelo visto de costado; un
  // dibujante por software (SwiftShader, llvmpipe) emula cada muestra y ahí cuesta un tercio del cuadro: 4
  const glInfo = context.getExtension("WEBGL_debug_renderer_info");
  const glName = glInfo ? String(context.getParameter(glInfo.UNMASKED_RENDERER_WEBGL)) : "";
  const software = /swiftshader|llvmpipe|software/i.test(glName);
  setGroundAnisotropy(Math.min(renderer.capabilities.getMaxAnisotropy(), software ? 4 : EFFECTS.view3d.groundAnisotropy));
  // LA SOMBRA LA TIRA EL SOL DEL JUEGO (`sun.js`): el mismo rayo que las sombras del lienzo, ahora con un mapa
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  canvas.before(layer);
  const scene = new Scene();
  scene.background = day.clone();
  const fog = new Fog(day, FOG_NEAR_M, range);
  scene.fog = fog;
  const sky = new HemisphereLight(PALETTE.skyBounce, PALETTE.landBounce, 2.4);
  const sun = new DirectionalLight(PALETTE.sun, 1.6);
  sun.position.set(-28, 60, -17);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05; sun.shadow.radius = EFFECTS.view3d.look.shadowSoft;
  Object.assign(sun.shadow.camera, { left: -SHADOW_M, right: SHADOW_M, top: SHADOW_M, bottom: -SHADOW_M, near: 1, far: 900 });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sky, sun, sun.target);
  const storm3d = createStorm(scene);
  // EL CIELO (`sky3d.js`): la bóveda, las estrellas, el sol, la luna y las nubes, en su propia escena, pintada
  // antes que el mundo cuando la cámara puede verlo (`haze` > 0: a pie, detrás del vehículo, el dron)
  const sky3d = createSky(renderer), flatSky = scene.background;
  const lamps3d = createLampLights(scene, renderer);
  const { specular, shininess } = ACTORS.vehicle3d.shade;
  const materials = {
    applyLamps: lamps3d.apply,
    ground: new MeshLambertMaterial({ color: PALETTE.white, alphaTest: 0.52, side: DoubleSide }),
    structures: new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }),
    vehicles: new MeshPhongMaterial({ vertexColors: true, side: DoubleSide, specular, shininess }),
    lenses: new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
    // la Municipalidad, que se vela con el carro debajo (`tunnelVeil.js`): la misma opacidad que en el lienzo
    veiled: new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, transparent: true, opacity: 1, depthWrite: false }),
    veiledDepth: new MeshBasicMaterial({ colorWrite: false, side: DoubleSide }),
    // el remolino de giro del vehículo (`collector.swirl`): blanco traslúcido, sin escribir profundidad
    fx: new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, transparent: true, opacity: 0.45, depthWrite: false }),
  };
  // el suelo de cerca, pintado por el compositor del lienzo en trozos de 80 m, con la calzada un cordón más abajo
  applyLook(lamps3d.apply(materials.structures), "wall");
  applyLook(lamps3d.apply(materials.vehicles), "body");
  lamps3d.apply(materials.veiled);
  Object.assign(materials, createGloss(lamps3d.apply, Math.min(renderer.capabilities.getMaxAnisotropy(), software ? 4 : EFFECTS.view3d.groundAnisotropy)));
  const pixelSets = new Map();
  materials.pixels = (name) => {
    if (!pixelSets.has(name)) { const S = MATERIALS.voxelSkin[name]; const solid = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }); lamps3d.apply(solid); pixelSets.set(name, { solid: applyLook(pixelSkin(solid, S), name === "flora" ? "leaf" : name === "isla" ? "stone" : "wall"), glow: pixelSkin(new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }), S) }); }
    return pixelSets.get(name);
  };
  const groundDetail = createGroundDetail(materials.structures, lamps3d.apply);
  scene.add(groundDetail.group);
  // EL AGUA, una sola para todo (`water.js`): el mar y las piscinas
  const sea = createSea(scene, renderer, lamps3d.apply);
  const post = createPost(renderer), mirror = createMirror(renderer);
  const feriaDeck = createFeriaDeck(lamps3d.apply, Math.min(renderer.capabilities.getMaxAnisotropy(), software ? 4 : EFFECTS.view3d.groundAnisotropy));
  scene.add(feriaDeck.group);
  // lo que se levanta, recolectado de los pintores del lienzo cada cuadro alrededor de lo que se mira; lo que anda
  // por la calzada baja con ella
  const collector = createCollector(materials, { renderer, dropAt: groundDetail.dropAt });
  scene.add(collector.group);
  const camera = new PerspectiveCamera(66, 1, 0.09, range + 35);
  const inZone = (x, y) => autoRenderZoneAt(x, y) !== null;
  // QUÉ VA EN 3D POR LUGAR: todo (`quality.<nivel>.claim3d: "all"`) o sólo las zonas terminadas
  const everywhere = () => true;
  const resident = new Map();
  let width = 0, height = 0, heading = null;
  let lost = false, lastStreamTile;
  layer.addEventListener("webglcontextlost", (event) => { event.preventDefault(); lost = true; });
  layer.addEventListener("webglcontextrestored", () => { lost = false; });
  const skyColor = new Color(), mistInk = new Color();

  function stream(x, y) {
    const radius = range * W.PX_PER_M;
    const key = `${Math.floor(x / W.TILE_PX)}:${Math.floor(y / W.TILE_PX)}`;
    if (key !== lastStreamTile) {
      lastStreamTile = key;
      void W.ensureView(x - radius, y - radius, x + radius, y + radius, 1);
    }
    const nearby = W.visibleTiles(x - radius, y - radius, x + radius, y + radius);
    nearby.sort((a, b) =>
      Math.hypot(x - a.x - W.TILE_PX / 2, y - a.y - W.TILE_PX / 2) -
      Math.hypot(x - b.x - W.TILE_PX / 2, y - b.y - W.TILE_PX / 2));
    const needed = new Set(nearby);
    const tile = nearby.find(t => !resident.has(t));
    if (tile) {
      const group = buildTile(tile, materials);
      group.renderOrder = -2;  // terreno lejano, antes del suelo de cerca y los modelos
      scene.add(group);
      resident.set(tile, group);
    }
    for (const [tile, group] of resident) {
      if (needed.has(tile)) continue;
      scene.remove(group);
      disposeTile(group);
      resident.delete(tile);
    }
    return nearby.some(t => resident.has(t) && x >= t.x && y >= t.y && x < t.x + W.TILE_PX && y < t.y + W.TILE_PX);
  }

  // DÓNDE MIRA LA CÁMARA EN EL SUELO: el rayo del ojo al punto que mira, prolongado hasta la cota del suelo
  // (nunca más de ~140 m adelante). Ahí se traen los mosaicos y ahí se recolecta lo que se levanta
  function focusOf(shot, p) {
    if (!shot?.eye) return [p.x, p.y];
    if (shot.inShaft) return [shot.aim[0], shot.aim[1]];
    const [ex, ey, ez] = shot.eye, [ax, ay, az] = shot.aim, dz = az - ez;
    const flatM = Math.hypot(ax - ex, ay - ey) / W.PX_PER_M, ahead = onGround() ? WALK_FOCUS_M : 140;
    let k = dz < -1e-3 ? (W.groundZAt(ax, ay) - ez) / dz : ahead / Math.max(1, flatM);
    k = clamp(k, 0, ahead / Math.max(1, flatM));
    return [ex + (ax - ex) * k, ey + (ay - ey) * k];
  }
  // la sombra a pie: un mapa más chico sobre lo que se ve de cerca (cambiar el tamaño pide soltar el mapa viejo)
  // — cuántos texeles lleva lo dice la calidad: con 1024 un poste de puerta o una baranda mide dos y su sombra se borra
  let shadowSize = SHADOW_MAP;
  function shadowMode(walking) {
    const size = walking ? tuning.quality().walkShadowPx : SHADOW_MAP;
    if (size === shadowSize) return;
    shadowSize = size;
    sun.shadow.mapSize.set(size, size);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }

  // La luz de la vista cenital es la misma en ambos lados del cambio de cámara.
  // Al bajar, la hora del cielo 3D va tomando el lugar de la iluminación del mapa.
  function setLighting(mapWeight) {
    const L = lightNow();
    if (mapWeight > 0) {
      const amb = ambientLight(), st = stormLevel();
      skyLightK.setRGB(...amb).convertSRGBToLinear();
      sky.intensity = mix(L.hemi, mix(2.3, 0.95, st / 2), mapWeight);
      sky.color.copy(skyBounce).multiply(skyLightK).lerp(L.hemiSky, 1 - mapWeight);
      sky.groundColor.copy(landBounce).multiply(skyLightK).lerp(L.hemiGround, 1 - mapWeight);
      sun.color.copy(sunWhite).multiply(skyLightK).lerp(L.sun, 1 - mapWeight);
      sun.intensity = mix(L.sunI, mix(1.6, 0.12, st), mapWeight);
    } else {
      sky.intensity = L.hemi;
      sky.color.copy(L.hemiSky);
      sky.groundColor.copy(L.hemiGround);
      sun.color.copy(L.sun);
      sun.intensity = L.sunI;
    }
    // Se reutiliza la direccional del sol. La claridad difusa alcanza las
    // caras que quedan de espaldas a la luna sin volver emisiva la ropa.
    const night = nightLevel(), moon = moonGlow();
    if (night > 0) {
      const red = lunarEclipse.amount, diffuse = moon * (1 - mapWeight);
      const direct = (0.53 + 0.18 * red) * moon;
      sun.intensity = sun.intensity * (1 - night) + direct;
      sun.color.lerp(moonTint.copy(moonWhite).lerp(redLight, red), direct / (sun.intensity || 1));
      sky.color.lerp(moonTint.copy(moonSky).lerp(redSky, red), diffuse);
      sky.groundColor.lerp(moonTint.copy(moonBounce).lerp(redBounce, red), diffuse);
      sky.intensity += diffuse * (0.28 + 0.16 * red);
    }
    if (state.inMunicipalTunnel) sun.intensity = 0.32;
    return L;
  }

  // LA LUZ DE LUNA con la cámara abajo (`effects.json → view3d.moonlight`): sale de donde está la luna, y su fase dice cuánta sombra tira:
  // la de la luna llena, media la creciente o la menguante, ninguna la nueva ni la que está bajo el horizonte
  let moonShade = 0;
  function moonNight(mapWeight, L) {
    moonShade = 0;
    const k = nightLevel() * (1 - mapWeight) * (1 - 0.8 * stormLevel()) * (1 - lunarEclipse.amount);
    if (k <= 0) return;
    const lit = moonlight() ** MOON.curve * clamp(moonPosition().z / MOON.riseZ, 0, 1);
    moonShade = k * lit;
    // el cielo alumbra parejo en cualquier fase: si aclarara con la luna llena, lavaría la sombra
    sky.intensity = mix(sky.intensity, L.hemi + mix(MOON.newSky, MOON.sky, lit), k);
    sky.color.lerp(L.hemiSky, k); sky.groundColor.lerp(L.hemiGround, k);
    sun.intensity = mix(sun.intensity, MOON.direct * lit, k); sun.color.lerp(moonInk, k);
  }
  function positionSun(x, y, z, ray) {
    // Del mundo (este, sur, arriba) a Three (este, arriba, sur), como en sky3d.
    sun.target.position.set(x, y, z);
    sun.position.set(x + ray.x * 400, y + ray.z * 400, z + ray.y * 400);
  }

  // LAS SOMBRAS, POR TURNOS (`effects.json → view3d.shadowTurns`): cada mapa vuelve a dibujar el mundo entero, y rehacer el del cielo, los
  // de las lámparas y el espejo en un mismo cuadro era lo que trababa la feria de noche. El del cielo va en los cuadros pares y el
  // de la lámpara más cercana en los impares; el que se quedó lejos de donde está la luz se rehace en el acto.
  const TURNS = EFFECTS.view3d.shadowTurns, sunWas = { at: new Vector3(NaN), span: 0, map: null };
  let turn = 0, drawnAt = 0;
  const pace = createPace(EFFECTS.view3d.pace);
  sun.shadow.autoUpdate = false;
  function takeTurns() {
    turn++;
    const S = sun.shadow, span = S.camera.right, jump = !(sunWas.at.distanceTo(sun.target.position) < span * TURNS.moveK) || sunWas.span !== span || !S.map;
    // sin sol ni luna no hay sombra que hacer; pero el mapa tiene que existir, o la tarjeta no dibuja nada de lo que lo lee
    if (!S.map || S.intensity > 0.002 && (jump || turn % TURNS.sky === 0)) { S.needsUpdate = true; sunWas.at.copy(sun.target.position); sunWas.span = span; }
    lamps3d.takeTurns(turn, TURNS);
  }

  function draw(frame, amount, dt, shot, tSeconds = 0, screenAtmosphere = 0, fromMixed = false) {
    const { p } = state;
    const [focusX, focusY] = focusOf(shot, p);
    // La torre está cerrada entre la puerta y la linterna. Se conservan
    // los mosaicos ya cargados para la salida, sin generarlos a espaldas del muro.
    const enclosed = !!shot?.inShaft;
    if (mixedShown) showWorldGround(true);
    if (groundDetail.group.visible === enclosed) showTerrain(!enclosed);
    if (lost || (!enclosed && !stream(focusX, focusY))) {
      hide();
      return false;
    }
    fit(frame);
    const began = performance.now(), gap = began - drawnAt; drawnAt = began;
    if (heading == null) heading = p.a;
    heading += Math.atan2(Math.sin(p.a - heading), Math.cos(p.a - heading)) * clamp(dt * 19, 0, 1);
    const eased = amount * amount * (3 - 2 * amount);
    const x = p.x / W.PX_PER_M, y = p.y / W.PX_PER_M;
    const fx = Math.cos(heading), fy = Math.sin(heading);
    const eye = clamp((state.veh.heightM || 1.5) * 0.62 + 0.68, 1.5, 2.6);
    const back = mix(17, -state.veh.w / W.PX_PER_M * 0.10, eased);
    const high = mix(37, eye, eased);
    if (shot?.eye) {
      camera.position.set(...surfacePoint(...shot.eye));
      // `up` en ejes de mundo (x, y, z): en three es (x, z, y). A plomo, sin él, lookAt no sabe dónde es arriba
      if (shot.up) camera.up.set(shot.up[0], shot.up[2], shot.up[1]); else camera.up.set(0, 1, 0);
      if (shot.fovDeg && Math.abs(camera.fov - shot.fovDeg) > 1e-3) { camera.fov = shot.fovDeg; camera.updateProjectionMatrix(); }
      camera.lookAt(...surfacePoint(...shot.aim));
    } else {
      camera.position.set(x - fx * back, state.zM + high, y - fy * back);
      const yaw = clamp(shot?.yaw || 0, -Math.PI / 2, Math.PI / 2) * eased;
      const distance = mix(0.4, 19, eased);
      camera.lookAt(x + Math.cos(heading + yaw) * distance, state.zM + mix(0, eye - 1.15 + state.grade * 10, eased),
        y + Math.sin(heading + yaw) * distance);
    }
    // EL PLANO CERCANO SIGUE A LA ALTURA DEL OJO: a ras del suelo tiene que ser de centímetros (la gente pasa a un
    // metro del lente), pero con la vista de arriba a 200-300 m esos centímetros se comen la precisión de la
    // profundidad y el suelo de cerca, el cordón y el pie de cada pared titilan. Nada de lo que se levanta pasa de
    // `TALLEST_M`, así que lo que está más cerca que eso del ojo no existe
    const above = camera.position.y - W.groundZAt(camera.position.x * W.PX_PER_M, camera.position.z * W.PX_PER_M);
    // …y a pie la altura es la del ojo SOBRE QUIEN CAMINA: en la cumbre de la isla, a más de 40 m del mar, medida contra
    // el suelo del mundo borraba a la persona, las gradas y la peña, y se veía la bóveda de adentro del cerro
    const over = onGround() && shot?.aim ? Math.min(above, camera.position.y - shot.aim[2]) : above;
    const near = shot?.nearM || clamp((over - TALLEST_M) * 0.5, 0.09, 40);
    if (Math.abs(camera.near - near) > 0.05) { camera.near = near; camera.updateProjectionMatrix(); }
    // …y LA SOMBRA CUBRE LO QUE SE VE: de cerca, `SHADOW_M` a cada lado del punto que se mira; desde arriba, el suelo
    // que encuadra la apertura (si no, de la vista de toda la cuadra los bordes salían sin sombras)
    const walking = !!onGround() && !!shot?.eye;
    shadowMode(walking);
    // el punto que se mira puede quedar a 140 m: volando bajo, lo de cerca se salía del mapa y no tiraba sombra
    const low = !walking && !!shot?.eye && !shot.world && !shot.game && above < 40;
    const span = walking ? WALK_SHADOW_M : low ? SHADOW_LOW_M
      : clamp(1.25 * Math.max(0, above) * Math.tan(camera.fov / 2 * Math.PI / 180) * Math.max(1, camera.aspect), SHADOW_M, SHADOW_MAX_M);
    if (Math.abs(sun.shadow.camera.right - span) > 1) {
      Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span });
      sun.shadow.camera.updateProjectionMatrix();
    }
    // CUÁNTO DE CÁMARA LIBRE TIENE LA POSE, de 0 (la del juego, a plomo) a 1: con eso el vehículo toma sus
    // proporciones de verdad (`entities.js → paintPlayer3d`), se abre la niebla y aparece el cielo
    const worldView = !!shot?.world;
    const free = shot?.eye && !shot.world && !shot.game ? (shot.free ?? 1) : 0;
    const haze = worldView || shot?.game ? 0 : shot?.eye ? clamp(free, 0, 1) : 1;
    const mapWeight = fromMixed ? 1 - haze : 0;
    // Cerca de la vertical aún se ve el piso del mapa. Terminar de retirarlo
    // antes de que la cámara alcance el primer cuarto del descenso.
    const transfer = fromMixed && walking && !showOnStage() && (state.shootout ? state.shootout.progress < 1 : state.parkWalk.phase !== "walking");
    const floorWeight = transfer ? 1 - MathUtils.smoothstep(haze, 0, 0.22) : 0;
    const L = setLighting(mapWeight), darkness = nightLevel();
    skyColor.copy(L.sky);
    scene.background.copy(skyColor);
    fog.color.copy(skyColor);
    const flash = lightning();
    if (flash > 0) { sky.intensity += 3.2 * flash; skyColor.lerp(flashWhite, 0.5 * flash); scene.background.copy(skyColor); }
    // LA LLUVIA Y EL TORNADO EN 3D (`storm3d.js`): la lluvia, si la pasada de pantalla no la pinta ya; el tornado, siempre
    storm3d.update({ eye: camera.position, t: tSeconds, force: stormForce(), show: 1, tor: liveTornado(), ceilingM: above,
      groundAt: (x, y) => W.groundZAt(x, y), ppm: W.PX_PER_M, dark: darkness });
    moonNight(mapWeight, L);
    const ray = sunDirection3(), fz = W.groundZAt(focusX, focusY), FX = focusX / W.PX_PER_M, FZ = focusY / W.PX_PER_M;
    const toX = FX - camera.position.x, toZ = FZ - camera.position.z, pull = low ? Math.min(1, SHADOW_LOW_M * 0.75 / (Math.hypot(toX, toZ) || 1)) : 1;
    positionSun(camera.position.x + toX * pull, fz, camera.position.z + toZ * pull, ray);
    // LA SOMBRA ENCAJADA AL TEXEL: con el punto que mira la cámara moviéndose de a centímetros, el mapa de sombras se
    // corría por fracciones de texel y los bordes de cada sombra temblaban al caminar. Se corre el sol (y su blanco)
    // a la retícula de texeles del propio mapa, en el plano que ve la luz
    snapToTexel(sun, (2 * sun.shadow.camera.right) / sun.shadow.mapSize.x);
    sun.target.updateMatrixWorld();
    // de noche el sol no tira sombra; con la cámara abajo, la luna sí
    sun.shadow.intensity = Math.max(clamp((ray.shadowAlpha || 0) / EFFECTS.sunShadow.alphaAtNoon * 2.2, 0, 1) * clamp(sunlight(), 0, 1) * (1 - mapWeight), moonShade * MOON.shade);
    materials.veiled.opacity = veilAlpha();
    // la vista del juego en 3D mira a plomo un rectángulo conocido: se trae y se recolecta sólo eso, sin niebla
    const reachM = enclosed ? 12 : worldView ? Math.hypot(frame.worldWidth, frame.worldHeight) / 2 / W.PX_PER_M + 12
      : onGround() ? WALK_COLLECT_R : COLLECT_R;
    const trip = state.parkWalk?.visit;
    // Iriria tiene su propio suelo 3D. En marcha no se vuelve a hornear a
    // 1536 px el terreno del mapa que queda debajo del tren y de la isla.
    const riding = trip?.ride?.form === "coaster" && trip.stage === "ride";
    if (!enclosed) {
      if (!riding) groundDetail.update(focusX, focusY, tSeconds, worldView ? reachM : undefined, !worldView);
      groundDetail.setDrivingSurface(floorWeight, frame, tSeconds);
      sea.update(focusX, focusY, worldView ? reachM : range, tSeconds, haze > 0 ? sky3d.horizon : null);
    }
    feriaDeck.update(focusX, focusY, false);
    // la niebla se abre con `haze`: ninguna en la vista del juego, entera en la cámara libre; la del chofer (sin ojo
    // propio) la lleva siempre
    fog.near = mix(FOG_CLEAR_M, FOG_NEAR_M, haze);
    fog.far = mix(FOG_CLEAR_M + 1, range, haze);
    // LA NUBE: adentro del bosque nuboso la niebla se cierra alrededor del ojo (`game/isleWalk.js → cloudAt`)
    {
      const k = haze > 0 ? cloudAt(camera.position.x * W.PX_PER_M, camera.position.z * W.PX_PER_M, camera.position.y) * haze : 0, dt = clamp(tSeconds - cloudT, 0, 0.1); cloudT = tSeconds;
      cloudK += clamp(k - cloudK, -dt / CLOUD.easeS, dt / CLOUD.easeS); if (shot?.cut || dt >= 0.1) cloudK = k;
      fog.near = mix(fog.near, CLOUD.nearM, cloudK); fog.far = mix(fog.far, cloudFar(camera.position.x * W.PX_PER_M, camera.position.z * W.PX_PER_M, camera.position.y), cloudK ** 0.5);
    }
    collector.sink.vehicleReal = free;
    // las torres y las luces que se dibujan alumbran también con la cámara abajo: si no se registran, la cancha queda a oscuras
    collector.sink.collectLightEffects = true;
    setEye3d(worldView ? null : { x: camera.position.x * W.PX_PER_M, y: camera.position.z * W.PX_PER_M });
    collector.lookFrom(camera);
    collectAround(collector, tSeconds, frame, focusX, focusY, reachM * W.PX_PER_M);
    setEye3d(null);
    // La recolección ya registró los faros y las demás luces móviles de esta pose.
    {
      const lampReach = reachM * W.PX_PER_M;
      lamps3d.update({ view: { x0: focusX - lampReach, y0: focusY - lampReach, x1: focusX + lampReach, y1: focusY + lampReach },
        // un pozo se nota en la oscuridad: con el cielo claro (una tormenta a mediodía) las lámparas prenden y casi no se ven
        strength: lightLevel() * mix(clamp(1.15 - L.hemi / 2.3, 0, 1), 1, mapWeight), eye: camera.position,
        groundAt: (x, y) => W.groundZAt(x, y) + deckRise(x, y), ppm: W.PX_PER_M });
    }
    takeTurns();
    // en primera persona (la vista del chofer sin ojo propio) el vehículo del jugador rodea la cámara: no se ve
    collector.setPlayerVisible(!state.attract && (!!shot?.eye || amount < 0.91));
    // …y a la escala que pida el dron (`view3d.cameras.drone.vehicleScale`)
    collector.setPlayerScale(mix(1, EFFECTS.view3d.cameras.drone.vehicleScale, free),
      surfacePoint(state.p.x, state.p.y, (state.zM ?? 0) + groundDetail.dropAt(state.p.x, state.p.y, true)));
    layer.style.visibility = "visible";
    collector.faceCrowd(camera);
    collector.reflectRides(scene, camera, !!state.parkWalk?.photo?.pending);
    // LA PÓLVORA DEL NACIMIENTO alumbra a la gente, el suelo y el cielo con el color de cada bomba
    const burst = showFireworks();
    if (burst) fireworks ??= setupFireworks(scene);
    if (fireworks) {
      fireworks.update(burst, camera, renderer.domElement.height);
      const k = burstLight.k;
      if (k > 0.003) {
        const was = sky.intensity; sky.intensity += 1.1 * k;
        sky.color.multiplyScalar(was).lerp(flashInk.copy(burstLight.color).multiplyScalar(4.4), 0.6 * k).multiplyScalar(1 / sky.intensity);
        sky.groundColor.multiplyScalar(was).lerp(flashInk.copy(burstLight.color).multiplyScalar(2.6), 0.5 * k).multiplyScalar(1 / sky.intensity);
      }
    }
    if (haze > 0) {
      // EL CIELO PRIMERO, el mundo encima: la niebla del mundo se funde con el horizonte de la bóveda
      cloudInk.set(CLOUD_INK).multiplyScalar(mix(1, 0.13, darkness)).lerp(sky3d.horizon, 0.3);
      fog.color.copy(sky3d.horizon).lerp(cloudInk, cloudK);
      const Q = tuning.quality(), dusk = Math.max(0, 1 - Math.abs(ray.z ?? 1) * 2.2) * sunlight();
      lookUniforms.uLookK.value = Q.post ? haze : 0; lookUniforms.uLookWet.value = clamp((1 - wetGrip()) * 2.6, 0, 1);
      lookUniforms.uLookSun.value.copy(sun.position).sub(sun.target.position).normalize(); lookUniforms.uLookInk.value.copy(sun.color).multiplyScalar(sun.intensity * 0.32); lookUniforms.uLookSky.value.copy(sky3d.horizon);
      const paint = () => {
      renderer.autoClear = false;
      renderer.setClearColor(sky3d.horizon, 1);
      renderer.clear();
      sky3d.render(camera, tSeconds);
      if (cloudK > 0.01) { veil.material.uniforms.ink.value.copy(fog.color); veil.material.uniforms.k.value = cloudK * 0.94; renderer.render(veil, camera); }
      renderer.clearDepth();
      scene.background = null;
      renderer.render(scene, camera);
      scene.background = flatSky;
      renderer.autoClear = true;
      };
      if (post && Q.post) {
        const M = EFFECTS.view3d.post.mist;
        post.frame(camera, { k: haze, scale: pace.k, night: darkness, ao: !!Q.ao, samples: Q.msaa ?? 4, groundY: W.groundZAt(focusX, focusY), sunDir: lookUniforms.uLookSun.value, sunInk: lookUniforms.uLookInk.value,
          mist: mix(mix(M.clear, M.dusk, dusk), M.night, darkness) + M.storm * lookUniforms.uLookWet.value, mistInk: mistInk.copy(sky3d.horizon).multiplyScalar(0.9) }, paint);
      } else paint();
      // el espejo va al final: lee las sombras de este cuadro y sirve para el que sigue
      const EX = camera.position.x * W.PX_PER_M, EY = camera.position.z * W.PX_PER_M;
      if (!enclosed && post && Q.reflect && sea.near(EX, EY, EFFECTS.view3d.mirror.nearM)) mirror.update(turn, scene, camera, sea.levelAt(EX, EY), (on) => { sea.show(!on); collector.people.visible = !on; });   // (la gente no se reflejaba a lo que se ve, y era lo más caro del espejo)
      else mirror.off();
    } else { lookUniforms.uLookK.value = 0; renderer.render(scene, camera); }
    pace.tick(gap, performance.now() - began, 1000 / tuning.frameRateCap());
    // la foto a pie o la de la vuelta en el carrusel: las dos son lo que está en pantalla
    if (state.nativityShow?.photo) capturePhoto(state.nativityShow.photo, renderer.domElement, "faro");
    else capturePhoto(state.parkWalk?.photo || state.parkWalk?.visit?.snap, renderer.domElement, state.parkWalk?.place === "feria" ? "feria" : "mora");
    return true;
  }

  function hide() {
    groundDetail.setDrivingSurface(0);
    layer.style.visibility = "hidden";
    heading = null;
  }

  // ———————————————————————— EL MUNDO MIXTO ————————————————————————
  let mixedShown = false;
  function showTerrain(on) {
    if (!on && groundDetail.group.visible) groundDetail.setDrivingSurface(0);
    for (const g of resident.values()) g.visible = on;
    groundDetail.group.visible = on; sea.show(on);
  }
  function showWorldGround(on) {
    mixedShown = !on;
    showTerrain(on);
    // EN EL MUNDO MIXTO LA ESCENA NO CALCULA SOMBRAS: las de lo 3D las pinta el lienzo de abajo (`flatShadows`),
    // como siempre. Un mapa de sombras más un piso que las reciba a pantalla completa costaban ~27 ms por cuadro
    // rasterizando por software, y en un teléfono ese piso es relleno de pantalla entera
    sun.castShadow = on;
  }

  // EL TAMAÑO Y LA DENSIDAD DE LA ESCENA: los píxeles por píxel CSS con su tope (`view3d.pixelRatio`: a 1,5 en un
  // teléfono se veía borrosa) y el de la calidad gráfica (`quality.<nivel>.pixelRatio3d`), que puede cambiar en Ajustes
  let density = 0;
  function fit(frame) {
    const w = frame.viewportWidth, h = frame.viewportHeight, PR = EFFECTS.view3d.pixelRatio;
    const pr = Math.min(TOUCH ? PR.touch : PR.desktop, tuning.quality().pixelRatio3d ?? 2, canvas.width / w);
    if (width === w && height === h && density === pr) return;
    width = w; height = h; density = pr;
    renderer.setPixelRatio(pr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  /**
   * UN CUADRO DEL MUNDO MIXTO. `paint()` corre el pase del lienzo (el de siempre, sobre el lienzo de abajo) con el
   * sumidero del mundo mixto puesto: lo reclamado se entrega aquí y lo demás se pinta allá. `pose` es la vista del
   * juego (`cameras/index.js → gamePose`). Los modelos comparten la luz del mapa con el suelo del lienzo.
   * Devuelve false si no se pudo (sin WebGL).
   */
  function drawMixed(frame, dt, pose, tSeconds, paint) {
    if (lost) { hide(); return false; }
    fit(frame);
    showWorldGround(false);
    // Un solo trozo: aprovechar la maniobra de parqueo para tener listo el
    // suelo del cajón antes de iniciar el descenso de la cámara.
    const spot = state.autoPark?.spot;
    if (spot) groundDetail.update(spot.x, spot.y, tSeconds, 0);
    camera.position.set(...surfacePoint(...pose.eye));
    camera.up.set(pose.up[0], pose.up[2], pose.up[1]);
    if (Math.abs(camera.fov - pose.fovDeg) > 1e-3) { camera.fov = pose.fovDeg; camera.updateProjectionMatrix(); }
    camera.lookAt(...surfacePoint(...pose.aim));
    const fx = frame.x, fy = frame.y, gz = W.groundZAt(fx, fy);
    const above = camera.position.y - gz;
    const near = clamp((above - TALLEST_M) * 0.5, 0.09, 40);
    if (Math.abs(camera.near - near) > 0.05) { camera.near = near; camera.updateProjectionMatrix(); }
    lookUniforms.uLookK.value = 0;
    // LA LUZ ES LA DEL LIENZO (`render/lightModel.js`): la de día, multiplicada por la misma luz del cielo que
    // multiplica el suelo —así un carro de noche se ve como el asfalto que pisa— y los focos de las lámparas
    // cercanas encima, que sí alumbran lo que se levanta y tiran su sombra
    const darkness = nightLevel();
    setLighting(1);
    // el sol del lienzo: las sombras de lo 3D caen hacia donde caen las del 2D
    const ray = sunDirection3(), FX = fx / W.PX_PER_M, FZ = fy / W.PX_PER_M;
    positionSun(FX, gz, FZ, ray);
    sun.target.updateMatrixWorld();
    fog.near = FOG_CLEAR_M; fog.far = FOG_CLEAR_M + 1;
    // sin lluvia (la pone el lienzo encima), pero el tornado sí: el embudo 3D, visto desde arriba
    storm3d.update({ eye: camera.position, t: tSeconds, force: 0, show: 0, tor: liveTornado(), ceilingM: above,
      groundAt: (x, y) => W.groundZAt(x, y), ppm: W.PX_PER_M, dark: darkness });
    materials.veiled.opacity = veilAlpha();
    feriaDeck.update(fx, fy, true);
    collector.sink.vehicleReal = 0;
    collector.sink.collectLightEffects = true;
    collector.sink.flatShadows = true;
    const prof = typeof window !== "undefined" ? window.__prof : null;
    collector.lookFrom(camera);
    // el agua del mapa: la misma, a plomo, que el lienzo pone sobre su suelo (`c2d/seaSheet.js`)
    setSeaSheet(sea.paintOnMap(frame, tSeconds, tuning.quality().seaK ?? 1));
    collector.begin();
    try { withMixed3d(collector.sink, tuning.quality().claim3d === "all" ? everywhere : inZone, paint); }
    finally { setSeaSheet(null); collector.end(); collector.sink.flatShadows = false; }
    const t1 = prof ? performance.now() : 0;
    // El pase del mapa registra los faros en la posición actual. Si se lee antes,
    // al acelerar el vehículo se adelanta a su propia luz y tapa el haz con su sombra.
    lamps3d.update({ view: frame.view, strength: lightLevel(), eye: camera.position, mixed: true, focus: { x: fx, y: fy },
      groundAt: (x, y) => W.groundZAt(x, y) + deckRise(x, y), ppm: W.PX_PER_M });
    takeTurns();
    collector.setPlayerVisible(!state.attract);
    collector.setPlayerScale(1, surfacePoint(state.p.x, state.p.y, state.zM ?? 0));
    layer.style.visibility = "visible";
    collector.faceCrowd(camera);
    const bg = scene.background;
    scene.background = null;
    renderer.setClearColor(0x000000, 0);
    renderer.render(scene, camera);
    scene.background = bg;
    // lo que cuesta la escena del mundo mixto, aparte del pase del lienzo (`smoke-perf.mjs → mixed3d`)
    if (prof) prof.mixed3d = (prof.mixed3d || 0) + performance.now() - t1;
    return true;
  }

  // para medir y para las herramientas: qué hay en la escena y cuánto se rearma
  if (typeof window !== "undefined") window.__three = { collector: collector.stats, ground: groundDetail.stats, scene, camera, renderer };
  return { draw, hide, drawMixed, layer };
}
