import MATERIALS from "../../assets/materials.json" with { type: "json" };
import {
  Color, DirectionalLight, DoubleSide, Fog, HemisphereLight, MeshBasicMaterial,
  MeshLambertMaterial, PerspectiveCamera, Scene, WebGLRenderer,
} from "three";
import { WORLD2D as W } from "../../world2d/index.js";
import { state } from "../../game/state.js";
import { nightLevel, stormLevel } from "../../game/daynight.js";
import { surfacePoint } from "./geometry.js";
import { buildTile, disposeTile } from "./world.js";
import { createCollector } from "./collector.js";
import { collectAround } from "./collect.js";
import { veilAlpha } from "../tunnelVeil.js";

const PALETTE = MATERIALS.captureLighting;

const range = 560;
const COLLECT_R = 220;   // m alrededor de lo que se mira: más allá la niebla ya se lo come
const day = new Color(PALETTE.day), night = new Color(PALETTE.night), storm = new Color(PALETTE.overcast);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;

export function setupPerspective(canvas) {
  const layer = document.createElement("canvas");
  layer.id = "game-perspective";
  layer.style.cssText = "pointer-events:none;visibility:hidden";
  layer.setAttribute("aria-hidden", "true");
  const context = layer.getContext("webgl2", { alpha: false, antialias: true });
  if (!context) return null;
  const renderer = new WebGLRenderer({ canvas: layer, context });
  canvas.before(layer);
  const scene = new Scene();
  scene.background = day.clone();
  scene.fog = new Fog(day, 115, range);
  const sky = new HemisphereLight(PALETTE.skyBounce, PALETTE.landBounce, 2.4);
  const sun = new DirectionalLight(PALETTE.sun, 1.6);
  sun.position.set(-28, 60, -17);
  scene.add(sky, sun);
  const materials = {
    ground: new MeshLambertMaterial({ color: PALETTE.white, alphaTest: 0.52, side: DoubleSide }),
    structures: new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }),
    water: new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, transparent: true, opacity: 0.72 }),
    // la Municipalidad, que se vela con el carro debajo (`tunnelVeil.js`): la misma opacidad que en el lienzo
    veiled: new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, transparent: true, opacity: 1, depthWrite: false }),
    veiledDepth: new MeshBasicMaterial({ colorWrite: false, side: DoubleSide }),
  };
  // lo que se levanta, recolectado de los pintores del lienzo cada cuadro alrededor de lo que se mira
  const collector = createCollector(materials);
  scene.add(collector.group);
  const camera = new PerspectiveCamera(66, 1, 0.09, range + 35);
  const resident = new Map();
  let width = 0, height = 0, heading = null;
  let lost = false, lastStreamTile;
  layer.addEventListener("webglcontextlost", (event) => { event.preventDefault(); lost = true; });
  layer.addEventListener("webglcontextrestored", () => { lost = false; });
  const skyColor = new Color();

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

  function draw(frame, amount, dt, shot, tSeconds = 0) {
    const { p } = state;
    const focusX = shot?.aim?.[0] ?? p.x, focusY = shot?.aim?.[1] ?? p.y;
    if (lost || !stream(focusX, focusY)) {
      hide();
      return false;
    }
    const w = frame.viewportWidth, h = frame.viewportHeight;
    if (width !== w || height !== h) {
      width = w;
      height = h;
      renderer.setPixelRatio(Math.min(2, canvas.width / w));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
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
      camera.lookAt(...surfacePoint(...shot.aim));
    } else {
      camera.position.set(x - fx * back, state.zM + high, y - fy * back);
      const yaw = clamp(shot?.yaw || 0, -Math.PI / 2, Math.PI / 2) * eased;
      const distance = mix(0.4, 19, eased);
      camera.lookAt(x + Math.cos(heading + yaw) * distance, state.zM + mix(0, eye - 1.15 + state.grade * 10, eased),
        y + Math.sin(heading + yaw) * distance);
    }
    skyColor.copy(day).lerp(storm, stormLevel() * 0.65).lerp(night, nightLevel() * 0.9);
    scene.background.copy(skyColor);
    scene.fog.color.copy(skyColor);
    sky.intensity = mix(2.3, 0.95, Math.max(nightLevel(), stormLevel() / 2));
    sun.intensity = state.inMunicipalTunnel ? 0.32 : mix(1.6, 0.12, Math.max(nightLevel(), stormLevel()));
    materials.veiled.opacity = veilAlpha();
    collectAround(collector, tSeconds, frame, focusX, focusY, COLLECT_R * W.PX_PER_M);
    // en primera persona (la vista del chofer sin ojo propio) el vehículo del jugador rodea la cámara: no se ve
    collector.setPlayerVisible(!state.attract && (!!shot?.eye || amount < 0.91));
    layer.style.visibility = "visible";
    renderer.render(scene, camera);
    return true;
  }

  function hide() {
    layer.style.visibility = "hidden";
    heading = null;
  }

  return { draw, hide };
}
