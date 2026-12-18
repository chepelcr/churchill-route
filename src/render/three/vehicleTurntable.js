import {
  DirectionalLight, DoubleSide, Group, HemisphereLight, MeshLambertMaterial,
  OrthographicCamera, Scene, Vector3, WebGLRenderer,
} from "three";
import { createAvatarLayer } from "./avatars.js";
import { riderPose, scaledDriver } from "../c2d/people3d.js";
import { FREE_K } from "../../game/gait.js";
import { state } from "../../game/state.js";
import VEHICLE_REG from "../../assets/vehicles.json" with { type: "json" };
import { meshRig } from "./rigMesh.js";
import { Faces } from "./geometry.js";
import { rigBoxes, displayBody } from "../vehicleModels.js";
import { partColor } from "../../game/vehicles.js";

// Un solo contexto y una malla por visor. Cambiar de vehículo o pintura
// reemplaza el búfer de geometría sin volver a iniciar WebGL. Y EN EL VEHÍCULO VA TU PERSONAJE, sentado como
// cuando manejás (`people3d.js → riderPose`): las mismas proporciones de la vista 3D del juego (`realM` y la
// gente agrandados por igual, `gait.js → FREE_K`), las manos al manubrio y los pies en su apoyo.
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
  // la plataforma gira; adentro, el vehículo y quien lo maneja, corridos para que el conjunto quede al centro
  const turn = new Group(), holder = new Group();
  turn.add(holder);
  scene.add(turn);
  const people = createAvatarLayer(holder), rider = {};
  let seat = null, retry = 0;
  let model, width, height, yaw = -0.68, drag, frame, last = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const draw = () => {
    if (!model) return;
    turn.rotation.y = yaw;
    people.begin();
    // su modelo se talla aparte: mientras tanto se vuelve a mirar en un rato, aunque el visor esté quieto
    if (seat && !people.draw(rider, seat.profile, seat.o)) { clearTimeout(retry); retry = setTimeout(draw, 150); }
    people.end();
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
      const K = veh.realM ? FREE_K : 1, [l, w] = veh.realM || [5.2, 5.2 * veh.h / veh.w];
      const hwM = l * K / 2, hhM = w * K / 2;
      rigBoxes(rig, displayBody(key, veh), hwM, hhM, spec => partColor(spec, veh), K);
      // QUIEN MANEJA: tu personaje con la misma pose que en el juego (la biela de la bici se arma en este aparejo)
      const d = veh.driver && scaledDriver(veh.driver, K), me = state.player?.avatar;
      if (d && me) {
        const u = d.at[0] * hwM, v = d.at[1] * hhM;
        const pose = riderPose(rig, rider, me, d, VEHICLE_REG.driver3d, hwM, hhM, null, u, v);
        seat = { profile: me, o: { X: u, Y: pose.baseM, Z: v, facing: 0, heightM: pose.heightM, seated: pose.seated, reach: pose.reach, feet: pose.feet, seatY: pose.seatM } };
      } else seat = null;
      rig.flush();
      if (model) { holder.remove(model); model.geometry.dispose(); }
      model = faces.mesh(material);
      model.geometry.computeBoundingBox();
      const box = model.geometry.boundingBox, center = box.getCenter(new Vector3()), size = box.getSize(new Vector3());
      // el encuadre cuenta también a quien maneja: su cabeza sale por encima de una moto
      if (seat) {
        const top = Math.max(box.max.y, seat.o.Y + seat.o.heightM * 0.8);
        size.y = top - box.min.y; center.y = (top + box.min.y) / 2;
      }
      holder.position.set(-center.x, -center.y, -center.z);
      width = Math.hypot(size.x, size.z);
      height = size.y + width * 0.35;
      holder.add(model);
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
      clearTimeout(retry);
      watcher.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("lostpointercapture", up);
      model?.geometry.dispose();
      people.begin(); people.end();
      material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
