import {
  Box3, DirectionalLight, DoubleSide, Group, HemisphereLight, MeshLambertMaterial,
  OrthographicCamera, Scene, Vector3, WebGLRenderer,
} from "three";
import { createAvatarLayer } from "./avatars.js";
import { dressForVilla } from "../../avatar/holiday.js";
import { riderPose, scaledDriver } from "../c2d/people3d.js";
import { FREE_K, modelNow, rigOf, statureOf } from "../../avatar/index.js";
import { state } from "../../game/state.js";
import VEHICLE_REG from "../../assets/vehicles.json" with { type: "json" };
import { meshRig } from "./rigMesh.js";
import { Faces } from "./geometry.js";
import { rigBoxes, displayBody } from "../vehicleModels.js";
import { partColor } from "../../game/vehicles.js";
import { hangLantern, vehicleLanternDesign } from "../c2d/villa.js";

// LO QUE OCUPA QUIEN MANEJA, de su modelo tallado: la gente se pinta en una sola malla para todos, así que no se le puede medir la caja
// a su grupo (salía enorme, y los vehículos chiquitos). Alcanza la cabeza con su pelo o sombrero y el tronco; los brazos y las
// piernas van sobre el vehículo.
export function riderBox({ profile, o }) {
  const carved = modelNow(profile), rig = rigOf(carved), P = carved.positions, top = o.seated ? rig.tall - rig.hip + rig.seatDrop : rig.tall; let r = 0;
  for (let i = 0; i < P.length; i += 3) if (P[i + 1] > rig.hip) r = Math.max(r, Math.abs(P[i]), Math.abs(P[i + 2]));
  let cell = o.heightM / rig.crown * statureOf(profile); if (o.seated && o.headroomM != null) cell = Math.min(cell, o.headroomM * 0.97 / top);
  const y = o.seated ? o.seatM : o.Y; return new Box3(new Vector3(o.X - r * cell, y, o.Z - r * cell), new Vector3(o.X + r * cell, y + top * cell, o.Z + r * cell));
}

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
  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || !model) return;
    renderer.setSize(w, h, false);
    const half = Math.max(height, width * h / w) * 0.55;
    camera.top = half; camera.bottom = -half;
    camera.left = -half * w / h; camera.right = -camera.left;
    camera.updateProjectionMatrix();
  };
  // Medir una vez con la pose resuelta, incluido el pelo. La diagonal cubre
  // toda la vuelta sin variar el zoom al girar. El mínimo evita ampliar una
  // bici o una moto hasta llenar la tarjeta como si fuera un carro.
  const frameModel = (withRider) => {
    const box = model.geometry.boundingBox.clone();
    if (withRider) box.union(riderBox(seat));
    holder.position.copy(box.getCenter(new Vector3())).negate();
    const size = box.getSize(new Vector3());
    width = Math.hypot(size.x, size.z);
    height = Math.max(3.3 * FREE_K, size.y + width * 0.35);
    fit();
  };
  const draw = () => {
    if (!model) return;
    people.begin();
    const ready = seat && people.draw(rider, seat.profile, seat.o);
    people.end();
    if (seat && !seat.framed) {
      clearTimeout(retry);
      if (ready) { frameModel(true); seat.framed = true; }
      else retry = setTimeout(draw, 150);
    }
    turn.rotation.y = yaw;
    renderer.render(scene, camera);
  };
  const resize = () => { fit(); draw(); };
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
  const watcher = new ResizeObserver(resize);
  watcher.observe(canvas);
  let current;
  return {
    update(key, veh) {
      const faces = new Faces(), rig = meshRig(faces, 0, 0, 0, 1, 0);
      const K = veh.realM ? FREE_K : 1, [l, w] = veh.realM || [5.2, 5.2 * veh.h / veh.w];
      const hwM = l * K / 2, hhM = w * K / 2;
      rigBoxes(rig, displayBody(key, veh), hwM, hhM, spec => partColor(spec, veh), K * (veh.bodyK || 1));
      // QUIEN MANEJA: tu personaje con la misma pose que en el juego (la biela de la bici se arma en este aparejo)
      const d = veh.driver && scaledDriver(veh.driver, K);
      const me = dressForVilla(state.player?.avatar, state.progress?.holiday?.gear, true);
      if (d && me) {
        const u = d.at[0] * hwM, v = d.at[1] * hhM;
        const pose = riderPose(rig, rider, me, d, VEHICLE_REG.driver3d, hwM, hhM, null, u, v);
        seat = { profile: me, o: { ...pose, X: u, Y: pose.baseM, Z: v, facing: 0, seatY: pose.seatM } };
      } else seat = null;
      // EL FAROL que se colgó en el garaje, del mismo gancho que en el juego
      hangLantern(rig, vehicleLanternDesign(), key, hwM, hhM, (veh.heightM || 1.5) * K, K);
      rig.flush();
      if (model) { holder.remove(model); model.geometry.dispose(); }
      model = faces.mesh(material);
      model.geometry.computeBoundingBox();
      holder.add(model);
      if (key !== current) {
        current = key;
        cancelAnimationFrame(frame);
        yaw = -0.68;
        if (!reduced.matches) frame = requestAnimationFrame(tick);
      }
      frameModel(false);
      draw();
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
