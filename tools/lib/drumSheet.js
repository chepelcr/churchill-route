// tools/lib/drumSheet.js — EL TAMBOR (`node tools/shot-avatars.mjs <png> <url> --drum`): arriba, el golpe en seis tiempos; en medio, el mismo tambor
// en tres contexturas, de frente y de costado; abajo, por detrás y de cerca, para ver las correas.
import { AmbientLight, BufferAttribute, BufferGeometry, Color, DirectionalLight, Group, Mesh, MeshLambertMaterial, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { crownRows, modelNow, newGait, normalizeAvatar, statureOf, DEFAULT_AVATAR } from "../../src/avatar/index.js";
import { band, dressForVilla } from "../../src/avatar/holiday.js";
import { drumHead, drumReach, drumSticks } from "../../src/domain/drum.js";
import { createAvatarLayer } from "../../src/render/three/avatars.js";

export function buildDrumSheet() {
  const C = 300, N = 6, H = 2.35, out = document.createElement("canvas"); out.width = C * N; out.height = C * 5;
  const g = out.getContext("2d"); g.fillStyle = "#9fc6dd"; g.fillRect(0, 0, out.width, out.height); g.font = "13px monospace";
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true }); renderer.setPixelRatio(1); renderer.setSize(C, C);
  const scene = new Scene(), sun = new DirectionalLight(new Color("#ffffff"), 2.2), stage = new Group(), wood = new MeshLambertMaterial({ color: "#a95e29" }); sun.position.set(4, 6, 3); scene.add(new AmbientLight(new Color("#ffffff"), 1.2), sun, stage);
  const layer = createAvatarLayer(stage), cam = new PerspectiveCamera(34, 1, 0.1, 50);
  const shot = (who, k, label, { yaw = 0.5, high = 1.35, far = 3.6, beat = 0 } = {}) => {
    const sticks = drumSticks(drumHead(modelNow(who).drum, H / crownRows() * statureOf(who)), beat), added = [];
    layer.begin(); layer.draw(label, who, { X: 0, Y: 0, Z: 0, facing: 0, heightM: H, gait: newGait(), reach: drumReach(sticks) }); layer.end();
    for (const { tip, butt } of sticks) {
      const pts = [butt, tip].flatMap(([u, v, h]) => [[-1, 0], [1, 0], [0, 1]].map(([a, b]) => [u, h + b * 0.018, v + a * 0.018])), geo = new BufferGeometry();
      geo.setAttribute("position", new BufferAttribute(new Float32Array(pts.flat()), 3)); geo.setIndex([0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4, 2, 0, 3, 2, 3, 5]); geo.computeVertexNormals();
      const m = new Mesh(geo, wood); added.push(m); scene.add(m);
    }
    cam.position.set(Math.cos(yaw) * far, high + 0.45, Math.sin(yaw) * far); cam.lookAt(0.2, high, 0); renderer.render(scene, cam); added.forEach((m) => { scene.remove(m); m.geometry.dispose(); });
    g.drawImage(renderer.domElement, k % N * C, (k / N | 0) * C); g.fillStyle = "#20313c"; g.fillText(label, k % N * C + 6, (k / N | 0) * C + 15);
  };
  const of = (weight, hair = "short") => dressForVilla(normalizeAvatar({ ...DEFAULT_AVATAR, weight, hair: { ...DEFAULT_AVATAR.hair, style: hair } }), band);
  for (let i = 0; i < 6; i++) shot(dressForVilla(DEFAULT_AVATAR, band), i, `tiempo ${i / 3}`.slice(0, 11), { beat: i / 3 });
  [-2, 0, 2].forEach((w, i) => { shot(of(w), 6 + i * 2, `peso ${w}`); shot(of(w), 7 + i * 2, `peso ${w} costado`, { yaw: Math.PI / 2, beat: 1 }); });
  [-2, 0, 2].forEach((w, i) => { shot(of(w), 12 + i * 2, `peso ${w} espalda`, { yaw: 2.7, high: 1.2 }); shot(dressForVilla(normalizeAvatar({ ...DEFAULT_AVATAR, weight: w }), { drum: true }), 13 + i * 2, `peso ${w} sin uniforme`, { yaw: 0.35, high: 1.25, far: 2.2, beat: 0.6 }); });
  // LAS MANOS DE CERCA: al frente y desde su lado derecho, de abajo a arriba
  for (let i = 0; i < 6; i++) for (const [row, yaw] of [[3, 0.35], [4, 1.2]]) shot(of(i < 3 ? 0 : 2), row * N + i, `mano ${i % 3 / 2}`, { yaw, high: 1.4, far: 2.3, beat: 1 + (i % 3) / 2 });
  renderer.dispose(); return out.toDataURL("image/png");
}
