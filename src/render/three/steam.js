// EL VAPOR — motas suaves y traslúcidas que siempre dan la cara a la cámara (`rig3d.js → R.puff`): el humito del chorreador, la
// bruma al pie de una cascada. Cada una con su tamaño en metros, su tinta y cuánto se ve. No tapan ni tiran sombra.
import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Points, ShaderMaterial, Vector2 } from "three";

const ROOM = 512, ink = new Color(), size = new Vector2();
export function createSteam(group) {
  const geo = new BufferGeometry(), attr = (name, k) => { const a = new BufferAttribute(new Float32Array(ROOM * k), k).setUsage(DynamicDrawUsage); geo.setAttribute(name, a); return a; };
  const pos = attr("position", 3), col = attr("tint", 4), rad = attr("radius", 1);
  const mesh = new Points(geo, new ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, uniforms: { highPx: { value: 720 } },
    vertexShader: `attribute vec4 tint; attribute float radius; uniform float highPx; varying vec4 vTint;
      void main() { vec4 e = modelViewMatrix * vec4(position, 1.0); vTint = tint; gl_Position = projectionMatrix * e; gl_PointSize = radius * projectionMatrix[1][1] * highPx / gl_Position.w; }`,
    fragmentShader: `varying vec4 vTint;
      void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = vTint.a * smoothstep(1.0, 0.0, d); if (a < 0.004) discard; gl_FragColor = vec4(vTint.rgb, a); }`,
  }));
  mesh.name = "vapor"; mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.visible = false;
  mesh.onBeforeRender = (r) => { r.getDrawingBufferSize(size); mesh.material.uniforms.highPx.value = size.y; mesh.material.uniformsNeedUpdate = true; };
  group.add(mesh);
  let n = 0;
  return {
    begin() { n = 0; },
    add([x, y, z], r, css, k) {
      if (n >= ROOM || k <= 0.004) return;
      ink.set(css); pos.setXYZ(n, x, y, z); col.setXYZW(n, ink.r, ink.g, ink.b, k); rad.setX(n++, r);
    },
    end() {
      mesh.visible = n > 0; geo.setDrawRange(0, n);
      if (n) for (const a of [pos, col, rad]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    },
  };
}
