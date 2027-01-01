// tools/lib/danceSheet.js — LA CUMBIA, TIEMPO POR TIEMPO (`node tools/shot-avatars.mjs <png> <url> --dance`): los dieciséis tiempos de la frase, de
// tres cuartos y de lado, y las tres maneras de llevar los brazos. La raya del piso no se mueve: se ve si un pie resbala.
import { AmbientLight, Color, DirectionalLight, GridHelper, Group, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { modelNow, newGait, normalizeAvatar, DEFAULT_AVATAR, TUNING } from "../../src/avatar/index.js";
import SIM from "../../src/content/simulation.json";
import { buildOf, coupleAt, figureOf } from "../../src/game/couples.js";
import { createAvatarLayer } from "../../src/render/three/avatars.js";

export function buildDanceSheet(only) {
  const C = 200, N = 8, out = document.createElement("canvas"); out.width = C * N; out.height = C * 14;
  const g = out.getContext("2d"); g.fillStyle = "#9fc6dd"; g.fillRect(0, 0, out.width, out.height); g.font = "13px monospace";
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true }); renderer.setPixelRatio(1); renderer.setSize(C, C);
  const scene = new Scene(), sun = new DirectionalLight(new Color("#ffffff"), 2.2), stage = new Group(); sun.position.set(3, 6, 4); scene.add(new AmbientLight(new Color("#ffffff"), 1.2), sun, stage, new GridHelper(4, 16, 0x446677, 0x7799aa));
  const layer = createAvatarLayer(stage), cam = new PerspectiveCamera(34, 1, 0.1, 50), him = normalizeAvatar({ ...DEFAULT_AVATAR, mood: "joy" }), her = normalizeAvatar({ ...DEFAULT_AVATAR, mood: "joy", bottom: { id: "skirt", color: "#d0268c" }, hair: { style: "long", color: "#47302a" } });
  const shot = (who, yaw, k, c, arms) => {
    modelNow(who); layer.begin(); layer.draw(arms + k, who, { X: 0, Y: 0, Z: 0, facing: 0, heightM: 2, gait: newGait(), arms, ph: c / 16 * Math.PI * 2 }); layer.end();
    cam.position.set(Math.cos(yaw) * 4.6, 1.7, Math.sin(yaw) * 4.6); cam.lookAt(0, 0.95, 0); renderer.render(scene, cam);
    g.drawImage(renderer.domElement, k % N * C, (k / N | 0) * C); g.fillStyle = "#20313c"; g.fillText(`${arms.startsWith("cumbia") ? arms.slice(6) || "suelta" : arms} ${c}`, k % N * C + 6, (k / N | 0) * C + 15);
  };
  let k = 0;
  // `--dance=swing,calipso…`: la frase de cada uno, de tres cuartos y de lado; los de falda, con ella. `punta:0.25`, de cuarto en cuarto de tiempo
  if (only) {
    out.height = C * 4 * only.length; g.fillStyle = "#9fc6dd"; g.fillRect(0, 0, out.width, out.height);
    for (const [arms, step = 1] of only.map((d) => d.split(":"))) for (const yaw of [0.4, Math.PI / 2]) for (let c = 0; c < 16; c++) shot(/Falda/.test(arms) ? her : him, yaw, k++, c * step, arms);
    renderer.dispose(); return out.toDataURL("image/png");
  }
  for (let c = 0; c < 16; c++) shot(him, 0.5, k++, c, "cumbia");
  for (let c = 0; c < 8; c += 0.5) shot(him, Math.PI / 2, k++, c, "cumbia");
  for (let c = 0; c < 8; c++) shot(him, 0.3, k++, c * 2, "cumbiaVela");
  for (let c = 0; c < 16; c++) shot(her, 0.3, k++, c, "cumbiaFalda");
  // LA PAREJA: dos frases, con sus vueltas y su giro juntos
  const C2 = SIM.newYearShow.party.couples, key = [3, 7, 11, 19].find((f) => figureOf(f, 0.3, C2).move === "vueltas"), both = [5, 9, 13, 1, 15].find((f) => figureOf(f, 0.3, C2).move === "juntos") ?? 1;
  const two = (pair, f, c) => {
    layer.begin();
    coupleAt({ x: 0, y: 0, ang: 0.35, k: 0.3, size: pair.map(buildOf) }, f * 16 + c, C2, 1).forEach((q, w) => { modelNow(pair[w]); layer.draw("par" + w, pair[w], { X: q.x, Y: 0, Z: q.y, facing: q.ang, heightM: TUNING.gait.scale.walkTopM, gait: newGait(), arms: q.dance, ph: q.ph, reach: q.reach }); }); layer.end();
    cam.position.set(1.4, 2.4, 6.6); cam.lookAt(0, 1.2, 0); renderer.render(scene, cam); g.drawImage(renderer.domElement, k % N * C, (k / N | 0) * C); g.fillStyle = "#20313c"; g.fillText(`${figureOf(f, 0.3, C2).move} ${c} ${pair.map((p) => p.height + "/" + p.weight).join(" ")}`, k % N * C + 6, (k++ / N | 0) * C + 15);
  };
  for (const [f, step, n] of [[key, 0.5, 16], [both, 1, 8], [key - 1, 1, 8]]) for (let i = 0; i < n; i++) two([him, her], f, i * step);
  // de distinto tamaño (estatura/contextura): bajito y alta, grueso y flaca, gruesos los dos
  for (const [a, b] of [[[-1, 0], [1, 0]], [[2, 2], [0, -2]], [[-2, 2], [-1, 2]]]) {
    const pair = [[him, a], [her, b]].map(([who, [height, weight]]) => normalizeAvatar({ ...who, height, weight }));
    for (let i = 0; i < 4; i++) two(pair, key - 1, i * 4); for (let i = 0; i < 4; i++) two(pair, key, 1 + i * 2);
  }
  renderer.dispose(); return out.toDataURL("image/png");
}
