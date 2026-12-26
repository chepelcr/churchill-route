// LAS MANOS AL VOLANTE, DE CERCA (`tools/shot-avatars.mjs --drive`): por fila, un vehículo con quien lo maneja; por columna, de frente
// a tres cuartos, desde atrás por encima del hombro, de costado, doblando, lo que ve quien maneja y las piernas en el asiento. La cámara mira el punto medio entre las dos manos.
import { AmbientLight, Color, DirectionalLight, Group, MeshLambertMaterial, DoubleSide, OrthographicCamera, Scene, WebGLRenderer } from "three";
import { DEFAULT_AVATAR } from "../../src/avatar/index.js";
import { FREE_K, modelNow } from "../../src/avatar/index.js";
import { createAvatarLayer } from "../../src/render/three/avatars.js";
import { Faces } from "../../src/render/three/geometry.js";
import { meshRig } from "../../src/render/three/rigMesh.js";
import { detailBody, rigBoxes } from "../../src/render/vehicleModels.js";
import { riderPose, scaledDriver } from "../../src/render/c2d/people3d.js";
import { VEHICLES, partColor } from "../../src/game/vehicles.js";
import { bumperCar } from "../../src/render/c2d/bumperCar.js";
import { kartGrips, paintKart } from "../../src/render/c2d/faroPlay.js";
import { frame } from "../../src/game/feriaMotion.js";
import REG from "../../src/assets/vehicles.json";
import ACTORS from "../../src/assets/actors.json";
import FERIA from "../../src/render/c2d/feriaAssets.json";
import MATERIALS from "../../src/assets/materials.json";

const EYES = [[3, 1.6, 2.2], [-2.4, 2.6, 1.3], [0.3, 0.5, 4], [-2.4, 2.6, 1.3], [-3, 1.7, 0], [1.2, 0.6, 2.6]];
export function buildDriveSheet(only = null, weight = 0) {
  const C = 300, keys = (only || "bici,chopper,scooter,tuktuk,cart,pickup,jeep,turbo,car,truck,bus,kart,chocon").split(",");
  const out = document.createElement("canvas"), g = out.getContext("2d"); out.width = C * EYES.length; out.height = C * keys.length; g.fillStyle = "#dfe7ea"; g.fillRect(0, 0, out.width, out.height);
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true }); renderer.setPixelRatio(1); renderer.setSize(C, C);
  const profile = { ...DEFAULT_AVATAR, weight, hair: { ...DEFAULT_AVATAR.hair, style: "short" } }; modelNow(profile);
  const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  keys.forEach((key, r) => EYES.forEach((eye, c) => {
    const turning = c === 3, scene = new Scene(), stage = new Group(), sun = new DirectionalLight(new Color("#ffffff"), 2.2); sun.position.set(3, 6, 4);
    scene.add(new AmbientLight(new Color("#ffffff"), 1.5), sun, stage);
    const layer = createAvatarLayer(stage), faces = new Faces(), rig = meshRig(faces, 0, 0, 0, 1, 0); let o;
    if (key === "kart") {
      const k = { ink: "#e0322f", wheel: turning ? 0.5 : 0, roll: 0 }, K = MATERIALS.punta.faro.play.karts; paintKart(rig, k);
      o = { X: -K.seatBackM, Y: 0, Z: 0, heightM: ACTORS.person3d.topM, seated: true, seatM: K.seatM, seatY: K.seatM, reach: kartGrips(k) };
    } else if (key === "chocon") {
      const V = { ...FERIA.chocones.view3d.car }; bumperCar(rig, frame([0, 0, 0]), "#2f9e6b", "x", V, 0, 0, { sit: (_, __, ___, F, m) => { o = { X: F.p[0], Y: F.p[2], Z: F.p[1], heightM: ACTORS.person3d.topM, rider: { seated: 1, swing: 0, bench: true }, reach: m.reach }; return true; } });
    } else {
      const mine = VEHICLES[key], T = ACTORS.actors.traffic.kinds[key], [l, w] = mine?.realM || T.realM, hw = l * FREE_K / 2, hh = w * FREE_K / 2, d = scaledDriver(mine?.driver || T.driver, FREE_K);
      const veh = mine || { color: "#c0392b" }, ink = (s) => (mine ? partColor(s, veh) : s === "$color" ? "#c0392b" : s?.startsWith?.("$") ? "#7f8c8d" : s), steer = turning ? (d.wheel ? { ang: 0, at: 0, wheel: 0.9 } : { ang: 0.4, at: 0.6 }) : null;
      const body = detailBody(key, (mine || T).body3d, mine ? mine.realM.map((m) => m / (mine.bodyK || 1)) : T.realM);
      // sin techo ni parabrisas: lo que se mira son las manos
      const roof = d.roofM ?? 9; rigBoxes(rig, body.filter((b) => !(b.z && b.z[1] * FREE_K * (mine?.bodyK || 1) > d.seatM + 0.75 * FREE_K && roof < 9)), hw, hh, ink, FREE_K * (mine?.bodyK || 1), steer);
      const u = d.at[0] * hw, v = d.at[1] * hh, pose = riderPose(rig, {}, profile, d, REG.driver3d, hw, hh, steer, u, v);
      o = { ...pose, X: u, Y: pose.baseM, Z: v, seatY: pose.seatM };
    }
    rig.flush(); stage.add(faces.mesh(material)); layer.begin(); if (c < 4) layer.draw("quien", profile, { facing: 0, ...o }); layer.end();
    const at = o.reach.R.map((q, i) => (q + o.reach.L[i]) / 2), span = Math.max(0.95, Math.hypot(...o.reach.R.map((q, i) => q - o.reach.L[i])) * 0.75);
    const cam = new OrthographicCamera(-span, span, span, -span, 0.1, 60), P = [o.X + at[0] * (c === 5 ? 0.5 : 1), o.Y + at[1] * (c === 5 ? 0.6 : 1), o.Z + at[2]];
    cam.position.set(P[0] + eye[0] * 4, P[1] + eye[1] * 4, P[2] + eye[2] * 4); cam.lookAt(...P); renderer.render(scene, cam); g.drawImage(renderer.domElement, c * C, r * C);
    layer.dispose?.();
  }));
  renderer.dispose(); g.fillStyle = "#222"; g.font = "16px sans-serif"; keys.forEach((k, r) => g.fillText(k, 6, r * C + 18));
  return out.toDataURL("image/png");
}
