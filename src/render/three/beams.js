// UN HAZ DE LUZ EN EL AIRE — los láseres y las cabezas móviles del DJ (`djShow.js`), cada uno un cono sin tapas que se
// SUMA a lo que tiene detrás. No alumbra nada: la luz que cae la ponen los focos de siempre (`emitLight`). Se ve más
// denso por el medio que por el borde, como el humo cruzado por un foco, y se apaga hacia la punta (`fade`).
//
// En el mundo mixto la escena es una capa transparente sobre el lienzo: el haz suma color y NO toca el alfa, o quedaría
// un cono oscuro recortando el suelo.
import { AddEquation, BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, DynamicDrawUsage, Mesh, OneFactor, ShaderMaterial, ZeroFactor } from "three";

const SIDES = 10, VERTS = SIDES * 6, ROOM = 96, ink = new Color();
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };

export function createBeams(group) {
  const geo = new BufferGeometry();
  const attr = (name, k) => { const a = new BufferAttribute(new Float32Array(ROOM * VERTS * k), k).setUsage(DynamicDrawUsage); geo.setAttribute(name, a); return a; };
  const pos = attr("position", 3), nor = attr("normal", 3), col = attr("color", 3), soft = attr("soft", 1);
  const mesh = new Mesh(geo, new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false,
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
    vertexShader: `attribute vec3 color; attribute float soft; varying vec3 vInk, vN, vE; varying float vSoft;
      void main() { vec4 e = modelViewMatrix * vec4(position, 1.0); vInk = color; vSoft = soft; vN = normalMatrix * normal; vE = -e.xyz; gl_Position = projectionMatrix * e; }`,
    fragmentShader: `varying vec3 vInk, vN, vE; varying float vSoft;
      void main() { float f = abs(dot(normalize(vN), normalize(vE))); gl_FragColor = vec4(vInk * mix(1.0, f * f, vSoft), 1.0); }`,
  }));
  mesh.name = "haces"; mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.visible = false;
  group.add(mesh);
  let n = 0;
  return {
    begin() { n = 0; },
    /** De `a` a `b` (metros de three), con radio `r0` y `r1`; `k` la fuerza y `fade` cuánto queda en la punta. */
    add(a, b, r0, r1, color, k, { fade = 1, softK = 1 } = {}) {
      if (n >= ROOM || k <= 0.003) return;
      const d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), e1 = unit(cross(d, Math.abs(d[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0])), e2 = cross(d, e1);
      ink.set(color);
      let i = n++ * VERTS;
      const put = (th, tip) => {
        const c = Math.cos(th), s = Math.sin(th), q = tip ? b : a, r = tip ? r1 : r0, w = k * (tip ? fade : 1);
        const m = [e1[0] * c + e2[0] * s, e1[1] * c + e2[1] * s, e1[2] * c + e2[2] * s];
        pos.setXYZ(i, q[0] + m[0] * r, q[1] + m[1] * r, q[2] + m[2] * r); nor.setXYZ(i, m[0], m[1], m[2]);
        col.setXYZ(i, ink.r * w, ink.g * w, ink.b * w); soft.setX(i++, softK);
      };
      for (let j = 0; j < SIDES; j++) {
        const p = j / SIDES * Math.PI * 2, q = (j + 1) / SIDES * Math.PI * 2;
        put(p, 0); put(q, 0); put(q, 1); put(p, 0); put(q, 1); put(p, 1);
      }
    },
    end() {
      mesh.visible = n > 0;
      geo.setDrawRange(0, n * VERTS);
      if (n) for (const a of [pos, nor, col, soft]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * VERTS * a.itemSize); a.needsUpdate = true; }
    },
  };
}
