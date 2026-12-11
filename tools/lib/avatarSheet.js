// tools/lib/avatarSheet.js — LA HOJA DE LOS AVATARES, armada DENTRO de la página (Vite la sirve y le reescribe
// las importaciones, así que usa los mismos módulos que el juego, con la misma instancia de cada uno).
//
// Una fila por perfil: el sprite de Tsuru de frente, y el mismo avatar en vóxeles de frente, a tres cuartos,
// de lado, de espaldas, caminando, corriendo y sentado. La pose sale de `game/gait.js`, con la misma fase
// para todas las filas, así que dos hojas del mismo código salen idénticas.
import {
  AmbientLight, Color, DirectionalLight, Group, OrthographicCamera, Scene, WebGLRenderer,
} from "three";
import { composeAvatar, normalizeAvatar, randomAvatar, catalog, DEFAULT_AVATAR, Raster } from "../../src/avatar/index.js";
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
  const camera = new OrthographicCamera(-1.2, 1.2, 1.2, -1.2, 0.1, 50);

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
      layer.draw(label + col.label, profile, { X: 0, Y: 0, Z: 0, facing: 0, heightM: 2, gait, seated: !!col.seated });
      layer.end();
      // la cámara mira al avatar desde `yaw` (0 = de frente), un poco desde arriba
      const d = 6, pitch = 0.18;
      camera.position.set(Math.cos(col.yaw) * d * Math.cos(pitch), 1 + d * Math.sin(pitch), Math.sin(col.yaw) * d * Math.cos(pitch));
      camera.lookAt(0, 1, 0);
      renderer.render(scene, camera);
      g.drawImage(renderer.domElement, x0, y0);
    });
  });
  renderer.dispose();
  return out.toDataURL("image/png");
}
