// tools/lib/avatarSheet.js — LA HOJA DE LOS AVATARES, armada DENTRO de la página (Vite la sirve y le reescribe
// las importaciones, así que usa los mismos módulos que el juego, con la misma instancia de cada uno).
//
// Una fila por perfil: el sprite de Tsuru de frente, y el mismo avatar en vóxeles de frente, a tres cuartos,
// de lado, de espaldas, caminando, corriendo y sentado. La pose sale de `game/gait.js`, con la misma fase
// para todas las filas, así que dos hojas del mismo código salen idénticas.
import {
  AmbientLight, Color, DirectionalLight, Group, OrthographicCamera, Scene, WebGLRenderer,
} from "three";
import { composeAvatar, normalizeAvatar, randomAvatar, catalog, DEFAULT_AVATAR, Raster, lookFor } from "../../src/avatar/index.js";
import AVATARS from "../../src/assets/avatars.json" with { type: "json" };
import { modelNow } from "../../src/avatar/models.js";
import { createAvatarLayer } from "../../src/render/three/avatars.js";
import { advanceGait, newGait } from "../../src/game/gait.js";

const CELL = 150;      // lado de cada recuadro, en píxeles
const COLUMNS = [
  { label: "Tsuru", sprite: true },
  { label: "frente", yaw: 0 },
  { label: "3/4", yaw: -Math.PI / 4 },
  { label: "lado", yaw: -Math.PI / 2 },
  { label: "espalda", yaw: Math.PI },
  { label: "camina", yaw: -Math.PI / 2, speed: 1.4 },
  { label: "corre", yaw: -Math.PI / 3, speed: 4.6 },
  { label: "sentado", yaw: -Math.PI / 2, seated: true },
];

export function sampleProfiles() {
  const rows = [["omisión", DEFAULT_AVATAR]];
  for (const ex of catalog.examples) rows.push([ex.label, normalizeAvatar(ex.profile)]);
  for (let k = 0; k < 4; k++) rows.push([`azar ${k}`, randomAvatar(`hoja:${k}`)]);
  return rows;
}

/** Arma la hoja y la devuelve como dataURL PNG. */
export function buildSheet(rows = sampleProfiles()) {
  const W = CELL * COLUMNS.length, H = CELL * rows.length + 24;
  const out = document.createElement("canvas");
  out.width = W; out.height = H;
  const g = out.getContext("2d");
  g.fillStyle = "#e9e4d8"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#3a3128"; g.font = "12px monospace"; g.textBaseline = "middle";
  COLUMNS.forEach((c, i) => g.fillText(c.label, i * CELL + 6, 12));

  const renderer = new WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, alpha: true });
  renderer.setPixelRatio(1);
  renderer.setSize(CELL, CELL);
  const scene = new Scene();
  scene.add(new AmbientLight(new Color("#ffffff"), 1.2));
  const sun = new DirectionalLight(new Color("#ffffff"), 2.2);
  sun.position.set(3, 6, 4);
  scene.add(sun);
  const stage = new Group();
  scene.add(stage);
  const layer = createAvatarLayer(stage);
  const camera = new OrthographicCamera(-1.5, 1.5, 1.5, -1.5, 0.1, 50);

  rows.forEach(([label, profile], r) => {
    const y0 = 24 + r * CELL;
    modelNow(profile);
    COLUMNS.forEach((col, c) => {
      const x0 = c * CELL;
      if (col.sprite) {
        const sp = composeAvatar(profile, { direction: "front" });
        const raster = new Raster(sp.width, sp.height);
        raster.grid(sp.cells, 0, 0);
        const tmp = document.createElement("canvas");
        tmp.width = sp.width; tmp.height = sp.height;
        tmp.getContext("2d").putImageData(new ImageData(raster.data, sp.width, sp.height), 0, 0);
        const k = Math.floor((CELL - 16) / sp.height);
        g.imageSmoothingEnabled = false;
        g.drawImage(tmp, x0 + (CELL - sp.width * k) / 2, y0 + CELL - 8 - sp.height * k, sp.width * k, sp.height * k);
        g.fillStyle = "#3a3128";
        g.fillText(label, x0 + 6, y0 + 10);
        return;
      }
      // una fase fija por columna: la misma hoja para el mismo código
      const gait = newGait();
      if (col.speed) for (let i = 0; i < 240; i++) advanceGait(gait, col.speed / 60, 1 / 60, 0.48);
      if (col.speed) gait.phase = 0.2;
      layer.begin();
      // sentada, quien usa silla de ruedas va en la suya (`avatar/wheelchair.js`)
      const chair = col.seated && profile.wheelchair.enabled ? profile.wheelchair : null;
      layer.draw(label + col.label, profile, { X: 0, Y: 0, Z: 0, facing: 0, heightM: 2, gait, seated: !!col.seated, chair });
      layer.end();
      // la cámara mira al avatar desde `yaw` (0 = de frente), un poco desde arriba
      const d = 6, pitch = 0.18;
      camera.position.set(Math.cos(col.yaw) * d * Math.cos(pitch), 1.25 + d * Math.sin(pitch), Math.sin(col.yaw) * d * Math.cos(pitch));
      camera.lookAt(0, 1.25, 0);
      renderer.render(scene, camera);
      g.drawImage(renderer.domElement, x0, y0);
    });
  });
  renderer.dispose();
  return out.toDataURL("image/png");
}

/**
 * LA GENTE DEL PUERTO: una fila por guardarropa (`avatars.json → wardrobes`) con ocho personas de su grupo, a
 * tres cuartos y caminando, como se las ve en el paseo. Muestra la variedad que el azar con semilla da.
 */
export function buildPeopleSheet(perRow = 8) {
  const wardrobes = Object.keys(AVATARS.wardrobes).filter((k) => !k.startsWith("_"));
  // y dos filas más: la misma persona de muy baja a muy alta, y de muy delgada a muy robusta
  const sliders = [["estatura", "height"], ["complexión", "weight"]];
  const C = 130, W = C * perRow + 90, H = C * (wardrobes.length + sliders.length) + 10;
  const out = document.createElement("canvas");
  out.width = W; out.height = H;
  const g = out.getContext("2d");
  g.fillStyle = "#e9e4d8"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#3a3128"; g.font = "12px monospace"; g.textBaseline = "middle";
  const renderer = new WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, alpha: true });
  renderer.setPixelRatio(1);
  renderer.setSize(C, C);
  const scene = new Scene();
  scene.add(new AmbientLight(new Color("#ffffff"), 1.2));
  const sun = new DirectionalLight(new Color("#ffffff"), 2.2);
  sun.position.set(3, 6, 4);
  scene.add(sun);
  const stage = new Group();
  scene.add(stage);
  const layer = createAvatarLayer(stage);
  const camera = new OrthographicCamera(-1.5, 1.5, 1.5, -1.5, 0.1, 50);
  wardrobes.forEach((w, r) => {
    g.fillText(w, 6, 5 + r * C + C / 2);
    for (let i = 0; i < perRow; i++) {
      const profile = lookFor(w, i * 7919);
      modelNow(profile);
      const gait = newGait();
      for (let k = 0; k < 120; k++) advanceGait(gait, 1.2 / 60, 1 / 60, 0.48);
      gait.phase = (i * 0.137) % 1;
      shoot(`${w}:${i}`, profile, gait, 90 + i * C, 5 + r * C);
    }
  });
  const base = [3, 5, 7, 11, 13].map((i) => lookFor("puerto", i)).find((p) => !p.wheelchair.enabled);
  sliders.forEach(([label, key], j) => {
    const r = wardrobes.length + j;
    g.fillText(label, 6, 5 + r * C + C / 2);
    for (let v = -2; v <= 2; v++) {
      const profile = normalizeAvatar({ ...base, height: 0, weight: 0, [key]: v });
      modelNow(profile);
      shoot(`${key}:${v}`, profile, newGait(), 90 + (v + 2) * C, 5 + r * C);
    }
  });
  renderer.dispose();
  return out.toDataURL("image/png");

  function shoot(owner, profile, gait, px, py) {
    layer.begin();
    layer.draw(owner, profile, { X: 0, Y: 0, Z: 0, facing: 0, heightM: 2, gait, chair: profile.wheelchair.enabled ? profile.wheelchair : null, seated: profile.wheelchair.enabled });
    layer.end();
    const yaw = -Math.PI / 4, d = 6, pitch = 0.2;
    camera.position.set(Math.cos(yaw) * d * Math.cos(pitch), 1.25 + d * Math.sin(pitch), Math.sin(yaw) * d * Math.cos(pitch));
    camera.lookAt(0, 1.25, 0);
    renderer.render(scene, camera);
    g.drawImage(renderer.domElement, px, py);
  }
}

/**
 * EL PASO, FASE POR FASE: una persona de costado puro en ocho momentos de su ciclo, una fila por velocidad
 * (caminar, trotar, correr). Es lo único que deja juzgar una POSE: en la hoja grande el que corre es un recuadro
 * a tres cuartos en una sola fase, y un cuclillas a media zancada no se ve.
 */
export function buildGaitSheet(profile = DEFAULT_AVATAR, speeds = [[1.4, "camina"], [3.2, "trota"], [4.6, "corre"]], phases = 8) {
  const C = 170, W = C * phases, H = (C + 18) * speeds.length;
  const out = document.createElement("canvas");
  out.width = W; out.height = H;
  const g = out.getContext("2d");
  g.fillStyle = "#e9e4d8"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#3a3128"; g.font = "12px monospace"; g.textBaseline = "middle";
  const renderer = new WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, alpha: true });
  renderer.setPixelRatio(1);
  renderer.setSize(C, C);
  const scene = new Scene();
  scene.add(new AmbientLight(new Color("#ffffff"), 1.2));
  const sun = new DirectionalLight(new Color("#ffffff"), 2.2);
  sun.position.set(3, 6, 4);
  scene.add(sun);
  const stage = new Group();
  scene.add(stage);
  const layer = createAvatarLayer(stage);
  const camera = new OrthographicCamera(-1.35, 1.35, 1.35, -1.35, 0.1, 50);
  modelNow(profile);
  speeds.forEach(([speed, label], r) => {
    const y0 = r * (C + 18);
    g.fillStyle = "#3a3128";
    g.fillText(`${label} ${speed} m/s`, 6, y0 + 9);
    const gait = newGait();
    for (let i = 0; i < 240; i++) advanceGait(gait, speed / 60, 1 / 60, 0.48);
    for (let k = 0; k < phases; k++) {
      gait.phase = k / phases;
      layer.begin();
      layer.draw(`paso${r}`, profile, { X: 0, Y: 0, Z: 0, facing: 0, heightM: 2, gait });
      layer.end();
      camera.position.set(0, 1.15, -6);
      camera.lookAt(0, 1.15, 0);
      renderer.render(scene, camera);
      g.drawImage(renderer.domElement, k * C, y0 + 18);
      g.fillText(`${(k / phases).toFixed(3)}`, k * C + 6, y0 + 30);
    }
  });
  renderer.dispose();
  return out.toDataURL("image/png");
}
