// EL REFLEJO DEL MAR (`effects.json → view3d.mirror`): con el ojo cerca del agua, el mundo se pinta otra vez desde debajo del espejo
// —el ojo volteado sobre la cota de la marea—, en chiquito y cada `every` cuadros, y `water.js` lo lee movido por las olitas.
// Donde no hay nada que reflejar queda transparente y el agua sigue mostrando el cielo. Lo lleva `quality.<nivel>.reflect`.
import { Color, HalfFloatType, LinearFilter, Matrix4, PerspectiveCamera, Plane, Vector2, Vector3, Vector4, WebGLRenderTarget } from "three";
import EFFECTS from "../../assets/effects.json" with { type: "json" };
import { waterUniforms as U } from "./water.js";

const M = EFFECTS.view3d.mirror;

export function createMirror(renderer) {
  const eye = new PerspectiveCamera(), size = new Vector2(), at = new Vector3(), dir = new Vector3(), up = new Vector3(), plane = new Plane(), cut = new Vector4(), q = new Vector4(), was = new Color();
  const bias = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  let target = null;
  const off = () => { U.uMirrorK.value = 0; if (target) { target.dispose(); target = null; U.uMirror.value = null; } };
  /** `turn`: el cuadro (el espejo va en los que no rehacen la sombra del cielo). `level`: la cota del agua, en metros. `hide(on)`: esconde y repone lo que no se refleja (el agua misma). */
  function update(turn, scene, camera, level, hide) {
    const over = camera.position.y - level, k = Math.min(1, Math.max(0, (M.eyeM - over) / (M.eyeM * 0.3)));
    if (over < 0.15 || k <= 0) { U.uMirrorK.value = 0; return; }
    U.uMirrorK.value = k * M.k; if (target && turn % M.every !== 1 % M.every) return;
    renderer.getDrawingBufferSize(size); const s = Math.min(1, M.widthPx / size.x), w = Math.max(1, Math.round(size.x * s)), h = Math.max(1, Math.round(size.y * s));
    if (!target || target.width !== w || target.height !== h) { target?.dispose(); target = new WebGLRenderTarget(w, h, { type: HalfFloatType, magFilter: LinearFilter, minFilter: LinearFilter }); }
    // el ojo, su rumbo y su arriba, volteados sobre el agua
    camera.getWorldDirection(dir); up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    eye.position.set(camera.position.x, 2 * level - camera.position.y, camera.position.z); eye.up.set(up.x, -up.y, up.z);
    eye.lookAt(at.set(eye.position.x + dir.x, eye.position.y - dir.y, eye.position.z + dir.z));
    eye.updateMatrixWorld(); eye.projectionMatrix.copy(camera.projectionMatrix);
    U.uMirrorM.value.copy(bias).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    // el plano cercano se inclina hasta el agua: lo de abajo no se cuela, y ningún material se recompila (Lengyel)
    plane.setComponents(0, 1, 0, -level - 0.02).applyMatrix4(eye.matrixWorldInverse); cut.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const P = eye.projectionMatrix.elements; q.set((Math.sign(cut.x) + P[8]) / P[0], (Math.sign(cut.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); cut.multiplyScalar(2 / cut.dot(q));
    P[2] = cut.x; P[6] = cut.y; P[10] = cut.z + 1; P[14] = cut.w; eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    const shadows = renderer.shadowMap.autoUpdate, auto = renderer.autoClear, back = scene.background, alpha = renderer.getClearAlpha(), before = renderer.getRenderTarget(); renderer.getClearColor(was);
    U.uMirror.value = null; hide(true); scene.background = null; renderer.shadowMap.autoUpdate = false; renderer.autoClear = true; renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(target); renderer.render(scene, eye); renderer.setRenderTarget(before);
    renderer.setClearColor(was, alpha); renderer.autoClear = auto; renderer.shadowMap.autoUpdate = shadows; scene.background = back; hide(false);
    U.uMirror.value = target.texture;
  }
  return { update, off };
}
