// tools/lib/bandSheet.js — LA ORQUESTA DE LA TARIMA (`node tools/shot-avatars.mjs <png> <url> --band[=trompeta,trombon]`): cada músico de cerca en cuatro
// momentos de una canción de verdad, de frente y de costado; con `--band=todos`, la orquesta entera vista desde el público.
import { AmbientLight, Color, DirectionalLight, DoubleSide, Group, MeshLambertMaterial, MeshPhongMaterial, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import FERIA from "../../src/render/c2d/feriaAssets.json";
import { modelNow, newGait } from "../../src/avatar/index.js";
import { gesturePose } from "../../src/avatar/gestures.js";
import { openPapers } from "../../src/domain/band.js";
import { bandStage, lookOfPlayer } from "../../src/render/c2d/bandStage.js";
import { createAvatarLayer } from "../../src/render/three/avatars.js";
import { Faces } from "../../src/render/three/geometry.js";
import { createParts } from "../../src/render/three/parts.js";
import { meshRig } from "../../src/render/three/rigMesh.js";

export async function buildBandSheet({ who = "", song = "churchill_con_todo", papers: raw, ats = null, near = false, topM = 1.78 }) {
  const all = who === "todos", V = FERIA.dj.view3d, B = V.band, list = all ? [null] : B.players.filter((P) => !who || who.split(",").includes(P.id)), papers = openPapers(raw);
  // en el juego se tallan en otro hilo; aquí, de una vez
  for (const P of all ? B.players : list) modelNow(lookOfPlayer(B, P));
  const C = all ? 1280 : near ? 250 : 300, H = all ? 720 : near ? 250 : 300, N = all ? 1 : near ? 8 * (ats?.length || 1) : 8, out = document.createElement("canvas"), times = ats || (all ? [33, 64.5] : near ? [33] : [32, 32.5, 33, 35.25]); let seen = null;
  out.width = C * N; out.height = H * (all ? times.length + 1 : list.length); const g = out.getContext("2d"); g.font = "13px monospace";
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(C, H); renderer.setClearColor("#9fc6dd");
  const scene = new Scene(), sun = new DirectionalLight(new Color("#ffffff"), 2.3), stage = new Group(); sun.position.set(4, 9, 9); scene.add(new AmbientLight(new Color("#ffffff"), 1.25), sun, stage);
  const plain = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }), gloss = new MeshPhongMaterial({ vertexColors: true, side: DoubleSide, shininess: 60, specular: "#998866" });
  const parts = createParts(stage, { structures: plain, gloss, lenses: plain, vehicles: plain, pixels: () => ({ solid: plain, glow: plain }) }), layer = createAvatarLayer(stage), cam = new PerspectiveCamera(all ? 34 : 26, C / H, 0.1, 120), gaits = {};
  const pose = (at, only) => {
    const faces = new Faces(), R = meshRig(faces, 0, 0, 0, 1, 0, null, { onPart: (name, F, paint, opts) => parts.add(name, 0, 0, 0, 0, F, paint, opts) });
    const crew = { place(_, role, __, u, v, z, face, m) { seen = { u, v, z, face, reach: m.reach }; layer.draw(role, m.look, { X: u, Z: v, Y: z, facing: face, heightM: topM, gait: (gaits[role] ??= newGait()), seated: m.seated, seatY: m.seatM, feet: m.feet, reach: m.reach, play: m.play, adjustPose: gesturePose }); return true; } };
    parts.begin(); layer.begin(); bandStage(R, { V: only ? { ...V, band: { ...B, players: [only] } } : V, crew, beat: { at, bpm: papers.bpm, papers }, n: 99, topM }); R.flush(); layer.end(); parts.end();
    const mesh = faces.n ? faces.mesh(plain) : null; if (mesh) { mesh.material = plain; stage.add(mesh); } return () => { if (mesh) { stage.remove(mesh); mesh.geometry.dispose(); } };
  };
  const snap = (x, y, label) => { renderer.render(scene, cam); g.drawImage(renderer.domElement, x, y); g.fillStyle = "#20313c"; g.fillText(label, x + 6, y + 15); };
  if (all) {
    times.forEach((at, i) => { const off = pose(at); cam.position.set(1.5, 2.6, 19.5); cam.lookAt(0, 2.5, 3); snap(0, i * H, `${song} · golpe ${at}`); off(); });
    const off = pose(times[0]); cam.position.set(-7, 5.2, 15); cam.lookAt(0, 2.2, 3.4); snap(0, times.length * H, "de lado"); off();
  } else list.forEach((P, row) => times.forEach((at, i) => {
    const off = pose(at, P), [u, v] = P.plays === "marimba" ? [B.marimbaM[0] - P.zone * 0.55, B.marimbaM[1] - 0.2] : P.plays === "drumkit" ? [P.atM[0], P.atM[1] + 0.35] : P.atM, z = V.deckM + B.risers.reduce((h, r) => (Math.abs(v - r.atM[1]) <= r.sizeM[1] / 2 && Math.abs(u - r.atM[0]) <= r.sizeM[0] / 2 ? Math.max(h, r.sizeM[2]) : h), 0);
    const tall = P.plays === "sousaphone" ? 1.3 : 1.05;
    // `near`: cada mano de cerca —de frente, por su lado, desde arriba y desde atrás de él—, sin lo que le quede por delante; si no, el cuerpo entero de frente y de costado
    if (near) for (const [j, [s, eye]] of ["R", "L"].flatMap((s) => { const e = s === "R" ? 1 : -1; return [[s, [0.3 * e, 0.15, 1]], [s, [-1, 0.3 * e * e, 0.3 * e * e].map((v, q) => (q ? v : v * e))], [s, [0.1, 1, 0.3]], [s, [0.45 * e, 0.3, -1]]]; }).entries()) {
      const [f, h, o] = seen.reach[s], c = Math.cos(seen.face), q = Math.sin(seen.face), x = seen.u + f * c - o * q, y = seen.z + h, w = seen.v + f * q + o * c, l = Math.hypot(...eye) / near;
      cam.near = near - 0.3; cam.updateProjectionMatrix(); cam.position.set(x + eye[0] / l, y + eye[1] / l, w + eye[2] / l); cam.lookAt(x, y, w); snap((i * 8 + j) * C, row * H, `${P.id} ${s} ${at}`);
    }
    else for (const [j, yaw] of [[0, Math.PI / 2 + 0.35], [1, 0.1]]) { cam.position.set(u + Math.cos(yaw) * 5.4, z + tall + 0.9, v + Math.sin(yaw) * 5.4); cam.lookAt(u, z + tall, v + 0.15); snap((i * 2 + j) * C, row * H, `${P.id} ${at}`); }
    off();
  }));
  renderer.dispose(); return out.toDataURL("image/png");
}
