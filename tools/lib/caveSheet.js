// LOS SENDEROS DE LA ISLA, DE CERCA Y SIN LEVANTAR EL JUEGO (`tools/shot-cave.mjs`): lo de adentro de los cerros, los puentes y el terreno,
// vistos desde un punto de un sendero. Sin cuadritos ni luces de la escena: sirve para ver la forma, no el acabado.
import { AmbientLight, DirectionalLight, DoubleSide, MeshBasicMaterial, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import FERIA from "../../src/render/c2d/feriaAssets.json";
import { insides, trailsOf } from "../../src/render/c2d/isleTrails.js";
import { isleOf } from "../../src/domain/isle.js";
import { Faces } from "../../src/render/three/geometry.js";
import { meshRig } from "../../src/render/three/rigMesh.js";

/** `shots`: [{ trail, k (0 a 1), yaw, pitch (grados), back, up }], cada una desde ese punto mirando a lo largo del sendero. */
export function buildCaveSheet(shots, w = 700, h = 460) {
  const V = FERIA.iriria.view3d, G = isleOf(V), scene = new Scene(), add = (paint, color) => { const F = new Faces(), R = meshRig(F, 0, 0, 0, 1, 0); paint(R); R.flush(); const m = F.mesh(new MeshBasicMaterial({ vertexColors: !color, color: color || "#ffffff", side: DoubleSide })); scene.add(m); };
  add((R) => insides(R, V)); add((R) => trailsOf(R, V));
  // el terreno, en verde: por donde se asome adentro de la cueva hay una rendija
  const U = G.trails.flatMap((t) => t.rows.map((q) => q.p)), lo = [0, 1].map((k) => Math.min(...U.map((p) => p[k])) - 4), hi = [0, 1].map((k) => Math.max(...U.map((p) => p[k])) + 4);
  add((R) => { for (let u = lo[0]; u < hi[0]; u++) for (let v = lo[1]; v < hi[1]; v++) { const P = [[u, v], [u + 1, v], [u + 1, v + 1], [u, v + 1]].map(([a, b]) => [a, b, G.height(a, b)]); if (P.some((p) => p[2] > -0.4) && !G.trails.some((t) => t.rows.some((q) => q.kind === "tunnel" && Math.hypot(q.p[0] - u - 0.5, q.p[1] - v - 0.5) < 2.4 && P[0][2] < q.p[2] + 4.6))) R.poly(P, "#7fc241"); } }, "#7fc241");
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(w, h); renderer.setClearColor("#a9d3ea"); scene.add(new AmbientLight("#fff", 2), new DirectionalLight("#fff", 1));
  const out = document.createElement("canvas"), g = out.getContext("2d"); out.width = w * 2; out.height = h * Math.ceil(shots.length / 2);
  shots.forEach((s, i) => {
    const rows = G.trails.find((t) => t.id === s.trail).rows, q = rows[Math.round((s.k ?? 0.5) * (rows.length - 1))], a = Math.atan2(q.f[1], q.f[0]) + (s.yaw || 0) * Math.PI / 180, b = (s.pitch || 0) * Math.PI / 180, cam = new PerspectiveCamera(62, w / h, 0.1, 400);
    const e = [q.p[0] - Math.cos(a) * (s.back || 0), q.p[1] - Math.sin(a) * (s.back || 0), q.p[2] + (s.up ?? 2.2)]; cam.position.set(e[0], e[2], e[1]); cam.lookAt(e[0] + Math.cos(a) * Math.cos(b), e[2] + Math.sin(b), e[1] + Math.sin(a) * Math.cos(b));
    renderer.render(scene, cam); g.drawImage(renderer.domElement, (i % 2) * w, Math.floor(i / 2) * h);
  });
  renderer.dispose(); return out.toDataURL("image/png");
}
