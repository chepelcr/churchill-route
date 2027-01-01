// tools/lib/greetSheet.js — LAS CARAS Y EL SALUDO (`node tools/shot-avatars.mjs <png> <url> --greet`): arriba, tres personas serias,
// sonriendo y riéndose, de frente y a tres cuartos; abajo, el saludo de Piri en doce momentos.
import { AmbientLight, Color, DirectionalLight, Group, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { lookFor, modelNow, newGait, normalizeAvatar, DEFAULT_AVATAR } from "../../src/avatar/index.js";
import { GREET, gesturePose } from "../../src/avatar/gestures.js";
import { PIRI } from "../../src/domain/port.js";
import { createAvatarLayer } from "../../src/render/three/avatars.js";

export function buildGreetSheet() {
  const C = 230, N = 6, out = document.createElement("canvas"); out.width = C * N; out.height = C * 5;
  const g = out.getContext("2d"); g.fillStyle = "#9fc6dd"; g.fillRect(0, 0, out.width, out.height); g.font = "13px monospace";
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true }); renderer.setPixelRatio(1); renderer.setSize(C, C);
  const scene = new Scene(), sun = new DirectionalLight(new Color("#ffffff"), 2.2), stage = new Group(); sun.position.set(3, 6, 4); scene.add(new AmbientLight(new Color("#ffffff"), 1.2), sun, stage);
  const layer = createAvatarLayer(stage), cam = new PerspectiveCamera(34, 1, 0.1, 50);
  const shot = (who, yaw, high, far, k, label, o = {}) => {
    modelNow(who); layer.begin(); layer.draw(label, who, { X: 0, Y: 0, Z: 0, facing: 0, heightM: 2, gait: newGait(), adjustPose: o.arms ? gesturePose : undefined, ...o }); layer.end();
    cam.position.set(Math.cos(yaw) * far, high + 0.25, Math.sin(yaw) * far); cam.lookAt(0, high, 0); renderer.render(scene, cam);
    g.drawImage(renderer.domElement, k % N * C, (k / N | 0) * C); g.fillStyle = "#20313c"; g.fillText(label, k % N * C + 6, (k / N | 0) * C + 15);
  };
  const faces = [["piri", lookFor("puerto", PIRI.seed)], ["barba", normalizeAvatar({ ...DEFAULT_AVATAR, facial_hair: "beard", skin: "#7e4c31" })], ["clara", normalizeAvatar({ ...DEFAULT_AVATAR, skin: "#f6d8c2", facial_hair: "mustache", hair: { style: "curly", color: "#47302a" } })]];
  let k = 0;
  for (const [id, who] of faces) for (const yaw of [0, 0.7]) for (const mood of [null, "happy", "joy"]) shot({ ...who, mood }, yaw, 1.62, 1.75, k++, `${id} ${mood || "seria"} ${yaw}`);
  for (let i = 0; i < 12; i++) { const t = [0, .2, .4, .6, .78, .95, 1.12, 1.3, 2, 3.7, 4, 4.4][i]; shot({ ...faces[0][1], mood: "joy" }, 0.25, 1.15, 4, k++, `t=${t}`, { arms: "greet", ph: t * GREET.restRate }); }
  renderer.dispose(); return out.toDataURL("image/png");
}
