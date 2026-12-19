// src/render/three/turntable.js — «VER EN 3D»: TU PERSONAJE EN VÓXELES, GIRANDO EN EL EDITOR.
//
// El mismo modelo y la misma capa que el paseo (`three/avatars.js`), en un lienzo propio. Gira solo y despacio
// hasta que la persona lo toca: arrastrar lo gira y los botones de girar lo llevan a la vista elegida. Con
// «verlo caminar» camina en el lugar con el paso de verdad (`game/gait.js`). Se carga sólo si se pide: Three.js
// no viaja con el editor.
import { AmbientLight, Color, DirectionalLight, Group, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { createAvatarLayer } from "./avatars.js";
import { advanceGait, newGait } from "../../game/gait.js";
import AVATARS from "../../assets/avatars.json" with { type: "json" };
import { modelFor } from "../../avatar/models.js";
import { statureOf } from "../../avatar/voxel.js";

const V = AVATARS.preview3d;   // la luz, la cámara y el giro (`avatars.json → preview3d`)
const YAW = { front: 0, right: -Math.PI / 2, back: Math.PI, left: Math.PI / 2 };

export function mountTurntable(canvas, init = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, globalThis.devicePixelRatio || 1));
  const scene = new Scene();
  scene.add(new AmbientLight(new Color(V.ambient), V.ambientI));
  const sun = new DirectionalLight(new Color(V.sun), V.sunI);
  sun.position.set(...V.sunAt);
  scene.add(sun);
  const stage = new Group();
  scene.add(stage);
  const layer = createAvatarLayer(stage);
  const camera = new PerspectiveCamera(28, 1, 0.1, 60);
  const gait = newGait();
  const owner = {};
  let profile = init.profile, walking = !!init.walking, held = init.held || null;
  // `still`: no gira solo (la tienda lo deja de frente, un poco hacia su mano derecha); `fill`: el personaje llena
  // el alto del lienzo, sin la distancia mínima del editor
  let yaw = init.yaw ?? YAW[init.direction] ?? 0.4, target = null, touched = !!init.still;
  let raf = 0, last = 0, alive = true;

  const fit = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const watcher = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
  watcher?.observe(canvas);
  fit();

  // ARRASTRAR GIRA: horizontal, como una plataforma giratoria
  let drag = null;
  const down = (e) => { drag = { x: e.clientX, yaw }; touched = true; target = null; canvas.setPointerCapture?.(e.pointerId); };
  const move = (e) => { if (drag) yaw = drag.yaw + (e.clientX - drag.x) * 0.012; };
  const up = () => { drag = null; };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);

  const frame = (now) => {
    if (!alive) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (target !== null) {
      // al botón de girar: por el camino corto
      let d = ((target - yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
      const step = d * (1 - Math.exp(-dt * 9));
      yaw += step;
      if (Math.abs(d) < 0.002) { yaw = target; target = null; }
    } else if (!touched && !drag) yaw += V.spin * dt;
    advanceGait(gait, walking ? V.walkMS * dt : 0, dt, V.heightM * AVATARS.gait.scale.hipK);
    // en silla de ruedas, sentado en su silla (`avatar/wheelchair.js`); «caminar» la hace rodar en su lugar
    const chair = profile?.wheelchair?.enabled ? profile.wheelchair : null;
    if (profile) {
      layer.begin();
      layer.draw(owner, profile, { X: 0, Y: 0, Z: 0, facing: 0, heightM: V.heightM, gait, seated: !!chair, chair, held, rollM: chair && walking ? V.walkMS * dt : 0 });
      layer.end();
    }
    // EL ENCUADRE SIGUE AL PERSONAJE: su tope de verdad (pelo y sombrero incluidos, por su estatura); uno muy alto
    // salía cortado con la cámara fija. Se apunta a su mitad y la cámara se aleja lo que haga falta para que quepa
    const carved = profile && modelFor(profile);
    const top = (carved ? (carved.tall / carved.crown) * V.heightM * statureOf(profile) * (chair ? 0.78 : 1) : V.heightM * 1.1)
      * (held?.cane ? V.heldCaneK : 1);
    const half = Math.tan((camera.fov * Math.PI) / 360), aimY = top * 0.5;
    const d = Math.max(init.fill ? 0 : V.distM, (aimY + (init.fill ? V.fillMarginM : V.marginM)) / half / Math.min(1, camera.aspect >= 1 ? 1 : camera.aspect)), pitch = V.pitch;
    camera.position.set(Math.cos(yaw) * d * Math.cos(pitch), aimY + 0.05 + d * Math.sin(pitch), Math.sin(yaw) * d * Math.cos(pitch));
    camera.lookAt(0, aimY, 0);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return {
    update(next = {}) {
      if (next.profile) profile = next.profile;
      if (next.walking !== undefined) walking = !!next.walking;
      if (next.held !== undefined) held = next.held;
      if (next.direction && next.direction !== init.direction) {
        touched = true;
        target = YAW[next.direction] ?? target;
        init.direction = next.direction;
      }
    },
    dispose() {
      alive = false;
      cancelAnimationFrame(raf);
      watcher?.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      layer.begin(); layer.end();
      renderer.dispose();
    },
  };
}
