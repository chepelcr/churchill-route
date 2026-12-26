import { vines } from "../../src/render/c2d/isleTrails.js";
// EL TÚNEL DE LUZ DE LA ISLA, SIN LEVANTAR EL JUEGO (`tools/shot-cave.mjs --light`): visto por quien va en el tren, metro por metro, y desde afuera.
import { AmbientLight, DirectionalLight, DoubleSide, Group, MeshBasicMaterial, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import FERIA from "../../src/render/c2d/feriaAssets.json";
import { coaster } from "../../src/render/c2d/iriria.js";
import { isleWaters } from "../../src/render/c2d/isleWater.js";
import { isleOf } from "../../src/domain/isle.js";
import { createFlow } from "../../src/render/three/flow.js";
import { Faces } from "../../src/render/three/geometry.js";
import { meshRig } from "../../src/render/three/rigMesh.js";
import { waterUniforms as U } from "../../src/render/three/water.js";
import MATERIALS from "../../src/assets/materials.json";

/** `shots`: metros de la vía; uno negativo es desde afuera, a la altura de ese metro; o [ojo u, v, z, mira u, v, z], para ver el agua. */
export function buildLightSheet(shots, w = 700, h = 440) {
  const V = FERIA.iriria.view3d, T = isleOf(V).T, scene = new Scene(), flow = createFlow(scene, null);
  for (const part of ["still", "inside"]) { const F = new Faces(), R = meshRig(F, 0, 0, 0, 1, 0); coaster(R, { rM: 6, t: 0, ph: 0, V, part }); if (part === "still") vines(R, V, 0); R.flush(); scene.add(F.mesh(new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }))); }
  const sun = new DirectionalLight("#fff", 2.2), C = MATERIALS.weather.sunny; sun.position.set(40, 60, 30); scene.add(sun, new AmbientLight("#fff", 1.4));
  U.uTop.value.set(C.waterTop); U.uBot.value.set(C.waterBot); U.uFoam.value.set("#f4fcff"); U.uSky.value.set("#a9d3ea"); U.uSun.value.copy(sun.position).normalize(); U.uSunInk.value.set("#fff2d8"); U.uSunK.value = 1;
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(w, h); renderer.setClearColor("#a9d3ea");
  const out = document.createElement("canvas"), g = out.getContext("2d"); out.width = w * 2; out.height = h * Math.ceil(shots.length / 2);
  shots.forEach((s, i) => {
    flow.begin(); flow.add("luz", (p) => [p[0], p[2], p[1]], isleWaters(V).light, V.isle.holo.look, 3 + i * 0.4, true); U.uT.value = 3 + i * 0.4; flow.add("agua", (p) => [p[0], p[2], p[1]], isleWaters(V).water, V.isle.waterLook, 3 + i * 0.4);
    const free = Array.isArray(s), q = T.at(free ? 0 : Math.abs(s)), cam = new PerspectiveCamera(66, w / h, 0.1, 500), up = free || s < 0 ? [0, 0, 1] : q.up, e = free ? s.slice(0, 3) : s < 0 ? [q.p[0] + 9, q.p[1] - 9, q.p[2] + 5] : q.p.map((x, k) => x + q.up[k] * 2.1), a = free ? s.slice(3) : s < 0 ? q.p : T.at(s + 6).p.map((x, k) => x + q.up[k] * 1.9);
    cam.position.set(e[0], e[2], e[1]); cam.up.set(up[0], up[2], up[1]); cam.lookAt(a[0], a[2], a[1]); renderer.render(scene, cam); g.drawImage(renderer.domElement, (i % 2) * w, Math.floor(i / 2) * h);
  });
  renderer.dispose(); return out.toDataURL("image/png");
}
