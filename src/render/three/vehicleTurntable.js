import {
  DirectionalLight, DoubleSide, HemisphereLight, MeshLambertMaterial,
  OrthographicCamera, Scene, Vector3, WebGLRenderer,
} from "three";
import { meshRig } from "./rigMesh.js";
import { Faces } from "./geometry.js";
import { rigBoxes, displayBody } from "../vehicleModels.js";
import { partColor } from "../../game/vehicles.js";

// Un solo contexto y una malla por visor. Cambiar de vehículo o pintura
// reemplaza el búfer de geometría sin volver a iniciar WebGL.
export function mountVehicle(canvas) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  const scene = new Scene(), camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
  const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  const keyLight = new DirectionalLight(0xfff5e2, 2.1);
  keyLight.position.set(5, 8, 4);
  scene.add(keyLight, new HemisphereLight(0xfffcf5, 0xb0cbec, 2.05));
  camera.position.set(0, 7, 19);
  camera.lookAt(0, 0, 0);
  let model, width, height, yaw = -0.68, drag, frame, last = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const draw = () => {
    if (!model) return;
    model.rotation.y = yaw;
    renderer.render(scene, camera);
  };
  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || !model) return;
    renderer.setSize(w, h, false);
    const half = Math.max(height, width * h / w) * 0.55;
    camera.top = half; camera.bottom = -half;
    camera.left = -half * w / h; camera.right = -camera.left;
    camera.updateProjectionMatrix();
    draw();
  };
  const tick = now => {
    if (now - last >= 33) {
      yaw += Math.min(now - last, 50) * 0.00032;
      last = now;
      draw();
    }
    frame = requestAnimationFrame(tick);
  };
  const down = e => {
    cancelAnimationFrame(frame);
    drag = { x: e.clientX, yaw };
    canvas.setPointerCapture(e.pointerId);
  };
  const move = e => {
    if (!drag) return;
    yaw = drag.yaw + (e.clientX - drag.x) * 0.014;
    draw();
  };
  const up = () => { drag = null; };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("lostpointercapture", up);
  const watcher = new ResizeObserver(fit);
  watcher.observe(canvas);
  let current;
  return {
    update(key, veh) {
      const faces = new Faces(), rig = meshRig(faces, 0, 0, 0, 1, 0);
      const [l, w] = veh.realM || [5.2, 5.2 * veh.h / veh.w];
      rigBoxes(rig, displayBody(key, veh), l / 2, w / 2, spec => partColor(spec, veh));
      rig.flush();
      if (model) { scene.remove(model); model.geometry.dispose(); }
      model = faces.mesh(material);
      model.geometry.center();
      model.geometry.computeBoundingBox();
      const size = model.geometry.boundingBox.getSize(new Vector3());
      width = Math.hypot(size.x, size.z);
      height = size.y + width * 0.35;
      scene.add(model);
      if (key !== current) {
        current = key;
        cancelAnimationFrame(frame);
        yaw = -0.68;
        if (!reduced.matches) frame = requestAnimationFrame(tick);
      }
      fit();
    },
    dispose() {
      cancelAnimationFrame(frame);
      watcher.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("lostpointercapture", up);
      model?.geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
