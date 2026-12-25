// src/render/three/lanternTurntable.js — EL FAROL DEL TALLER EN 3D: el mismo que se lleva en la mano
// (`avatar/index.js`), girando despacio en su lienzo. Arrastrar lo gira; cambiar el diseño reemplaza la
// geometría sin volver a abrir WebGL. Se carga sólo al abrir el taller.
import {
  BufferAttribute, BufferGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, OrthographicCamera, PointLight, Scene, SRGBColorSpace, Color, WebGLRenderer,
} from "three";
import { lanternMeshes } from "../../avatar/index.js";
import { lanternDesign } from "../../domain/villaLights.js";

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function geometryOf(M) {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(M.positions), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(M.normals), 3));
  g.setAttribute("color", new BufferAttribute(new Float32Array(M.colors.map(toLinear)), 3));
  g.setIndex(new BufferAttribute(new Uint32Array(M.indices), 1));
  g.computeBoundingBox();
  return g;
}

export function mountLantern(canvas) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.outputColorSpace = SRGBColorSpace;
  const scene = new Scene(), camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const lit = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  const glowMat = new MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: DoubleSide });
  const key = new DirectionalLight(0xfff5e2, 1.9);
  key.position.set(6, 9, 5);
  const inner = new PointLight(0xffe7a0, 0, 30);
  scene.add(key, new HemisphereLight(0xfffcf5, 0x9fb7d4, 1.7), inner);
  const turn = new Group();
  scene.add(turn);
  let meshes = [], yaw = 0.5, drag = null, frame = 0, last = 0, size = 1, design = null, t0 = performance.now();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const half = size * 0.62;
    camera.top = half; camera.bottom = -half;
    camera.left = -half * w / h; camera.right = -camera.left;
    camera.position.set(0, size * 0.35, 60);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  };
  const watcher = new ResizeObserver(fit);
  watcher.observe(canvas);
  const draw = (now) => {
    frame = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (!drag && !reduced.matches) yaw += dt * 0.5;
    turn.rotation.y = yaw;
    // la luz de adentro: su color, su intensidad y, si late, el pulso
    if (design) {
      const beat = design.pulse ? 0.86 + 0.14 * Math.sin((now - t0) / 500) : 1;
      inner.intensity = 40 * design.power * beat;
    }
    renderer.render(scene, camera);
    if (!reduced.matches || drag) frame = requestAnimationFrame(draw);
  };
  const kick = () => { if (!frame) frame = requestAnimationFrame(draw); };
  canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, yaw }; canvas.setPointerCapture?.(e.pointerId); kick(); });
  canvas.addEventListener("pointermove", (e) => { if (drag) yaw = drag.yaw + (e.clientX - drag.x) * 0.012; });
  const up = () => { drag = null; };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  return {
    update(kit) {
      for (const m of meshes) { turn.remove(m); m.geometry.dispose(); }
      const built = lanternMeshes(lanternDesign(kit));
      design = built.design;
      meshes = [new Mesh(geometryOf(built.lit), lit), new Mesh(geometryOf(built.glow), glowMat)];
      // centrado en su caja: la argolla arriba, el cuerpo abajo
      const box = meshes[0].geometry.boundingBox;
      const cy = (box.min.y + box.max.y) / 2;
      for (const m of meshes) { m.position.y = -cy; turn.add(m); }
      size = Math.max(box.max.y - box.min.y, box.max.x - box.min.x, box.max.z - box.min.z);
      inner.color = new Color(design.glow);
      inner.position.set(0, (box.min.y + box.max.y) / 2 - cy - size * 0.05, 0);
      fit();
      kick();
    },
    dispose() {
      cancelAnimationFrame(frame);
      watcher.disconnect();
      for (const m of meshes) m.geometry.dispose();
      lit.dispose(); glowMat.dispose();
      renderer.dispose();
    },
  };
}
