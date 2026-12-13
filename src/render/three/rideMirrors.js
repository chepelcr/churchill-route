// Los doce cristales son planos. La cámara virtual está al otro lado de cada
// plano y sólo ve lo que cabe por su ventana, desde el cristal hacia el parque.
import { Frustum, Matrix4, PerspectiveCamera, Sphere, Vector3, WebGLRenderTarget } from "three";
import { mirrorLayout, mirrorCount } from "../../domain/carousel.js";

export const mirrorColumns = 4, mirrorRows = mirrorCount / mirrorColumns;
const reach = 20;

export function setReflectionCamera(camera, panel, eye, world) {
  const { normal, tangent, distance, halfWidth, low, high } = panel;
  const depth = normal.dot(eye) - distance;
  if (depth <= 0.06) return false;
  const offset = tangent.dot(eye);
  camera.position.copy(eye).addScaledVector(normal, -2 * depth).applyMatrix4(world);
  const direction = panel.forward.copy(normal).transformDirection(world);
  camera.lookAt(direction.add(camera.position));
  camera.near = depth;
  camera.far = depth + 48;
  camera.projectionMatrix.makePerspective(
    -halfWidth - offset, halfWidth - offset, high - eye.y, low - eye.y, camera.near, camera.far,
  );
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.updateMatrixWorld();
  return true;
}

export function reflectionPanels(radius) {
  const layout = mirrorLayout(radius);
  return Array.from({ length: mirrorCount }, (_, i) => {
    const a = 2 * Math.PI * i / mirrorCount;
    const normal = new Vector3(Math.cos(a), 0, Math.sin(a));
    const center = normal.clone().multiplyScalar(layout.distance);
    center.y = (layout.low + layout.high) / 2;
    return {
      ...layout, i, normal, center, forward: new Vector3(), tangent: new Vector3(-normal.z,0,normal.x),
      last: -1, score: 0,
    };
  });
}

export function createRideMirrors(renderer, glass, radius) {
  const panels = reflectionPanels(radius);
  const mobile = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  const width = mobile ? 64 : 128, height = mobile ? 288 : 576;
  const atlas = new WebGLRenderTarget(mirrorColumns * width, mirrorRows * height);
  atlas.scissorTest = true;
  const camera = new PerspectiveCamera(), eye = new Vector3();
  const frustum = new Frustum(), vp = new Matrix4(), bounds = new Sphere(new Vector3(), 1.45);
  const weights = new Float32Array(mirrorCount);
  const uniforms = glass.material.uniforms;
  uniforms.park.value = atlas.texture;
  uniforms.live.value = weights;
  const active = [];
  let frame = 0;

  function reflect(scene, viewer, photo = false) {
    weights.fill(0);
    frame++;
    viewer.getWorldPosition(eye);
    glass.worldToLocal(eye);
    const distance = eye.length();
    if (distance > reach || eye.y > 8.4 || eye.y < 0) return 0;
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(viewer.projectionMatrix, viewer.matrixWorldInverse));
    active.length = 0;
    for (const panel of panels) {
      const depth = eye.dot(panel.normal) - panel.distance;
      if (depth < 0.1) continue;
      bounds.center.copy(panel.center).applyMatrix4(glass.matrixWorld);
      if (!frustum.intersectsSphere(bounds)) continue;
      const face = depth / panel.center.distanceTo(eye);
      if (face < 0.13) continue;
      // Favorecer los paneles de frente sin dejar que los laterales queden congelados.
      panel.score = (frame - panel.last) * (0.5 + face);
      active.push(panel);
    }
    if (!active.length) return 0;
    active.sort((a,b) => b.score - a.score);
    // Una sola vista por cuadro. Al tomar una foto sí se sincronizan todos los cristales visibles.
    const budget = photo ? active.length : 1;
    const old = renderer.getRenderTarget(), shadows = renderer.shadowMap;
    const auto = shadows.autoUpdate, needs = shadows.needsUpdate, visible = glass.visible;
    try {
      glass.visible = false;
      shadows.autoUpdate = shadows.needsUpdate = false;
      for (let k = 0; k < budget; k++) {
        const panel = active[k], i = panel.i;
        if (!setReflectionCamera(camera, panel, eye, glass.matrixWorld)) continue;
        atlas.viewport.set(i % mirrorColumns * width, Math.floor(i / mirrorColumns) * height, width, height);
        atlas.scissor.copy(atlas.viewport);
        renderer.setRenderTarget(atlas);
        renderer.render(scene, camera);
        panel.last = frame;
      }
    } finally {
      renderer.setRenderTarget(old);
      shadows.autoUpdate = auto;
      shadows.needsUpdate = needs;
      glass.visible = visible;
    }
    const blend = Math.min(1, (reach - distance) / 4);
    for (const p of active) if (p.last >= 0 && frame - p.last <= 6) weights[p.i] = blend;
    return budget;
  }

  return { reflect, dispose: () => atlas.dispose() };
}
