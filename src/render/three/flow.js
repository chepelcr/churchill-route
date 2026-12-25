// EL AGUA QUE CORRE — la cascada, el río y las pozas de la isla (`c2d/isleWater.js`) y la cortina de LUZ que atraviesa el tren.
// Cada superficie sabe hacia dónde corre y dónde están su orilla y su espuma; cómo se ve es el agua de todo el juego
// (`water.js`), y aquí se arman sus láminas. La cortina de luz sólo SUMA color, como los láseres (`beams.js`).
import { AddEquation, BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, Matrix4, Mesh, OneFactor, ShaderMaterial, Vector2, ZeroFactor } from "three";
import { waterMaterial } from "./water.js";

const NOISE = `
  float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`;
const VERT = `attribute vec4 lane; attribute vec2 run; varying vec4 vLane; varying vec2 vRun;`;

export function createFlow(group, applyLamps) {
  const time = { value: 0 }, sheets = new Map(), looks = new Map();
  const uniforms = (L) => ({ uT: time, uPx: { value: L.pxM }, uDeep: { value: new Color(L.deep) }, uMid: { value: new Color(L.mid) }, uLight: { value: new Color(L.light) }, uFoam: { value: new Color(L.foam) } });
  // EL CASCO que va flotando (`hull`: su marco y medio largo, medio ancho): adentro de él no hay agua
  const hullOf = { m: { value: new Matrix4() }, half: { value: new Vector2() } };
  const DECL = `uniform float uT, uPx; uniform vec3 uDeep, uMid, uLight, uFoam; varying vec4 vLane; varying vec2 vRun; ${NOISE}`;
  // el agua de la isla y de la Tuca Loca es la única del juego (`water.js`); aquí sólo cambia por dónde corre
  const waterLook = () => waterMaterial("flow", applyLamps, { uHull: hullOf.m, uHalf: hullOf.half });
  const lightLook = (L) => new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false, uniforms: uniforms(L),
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
    vertexShader: `${VERT} void main() { vLane = lane; vRun = run; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `${DECL}
      void main() {
        vec2 cell = floor(vLane.xy / uPx), in1 = abs(fract(vLane.xy / uPx) - 0.5), q = (cell + 0.5) * uPx; float t = floor(uT * 18.0) / 18.0, go = vRun.x * t;
        float a = vn(vec2(q.x * 1.3, (q.y - go) * 0.45)), b = vn(vec2(q.x * 2.6 + 5.0, (q.y - go * 1.4) * 0.9)), n = a * 0.62 + b * 0.42;
        // cada cuadrito es un pixel de luz, con su rejilla; una franja más viva que baja, y el parpadeo del proyector
        float grid = step(max(in1.x, in1.y), 0.4), sweep = pow(1.0 - fract((q.y - uT * 5.0) / 9.0), 8.0), edge = smoothstep(0.0, 0.5, vLane.z);
        float k = (0.16 + smoothstep(0.42, 0.72, n) * 0.62 + smoothstep(0.74, 0.86, n) * 0.6 + sweep * 0.3) * (0.92 + 0.08 * sin(uT * 31.0)) * mix(0.35, 1.0, grid);
        vec3 ink = mix(uLight, uMid, smoothstep(0.0, 17.0, q.y)); ink = mix(ink, uDeep, smoothstep(0.35, 0.6, b) * 0.5); ink = mix(ink, uFoam, smoothstep(0.74, 0.86, n));
        k = max(k, (1.0 - smoothstep(0.06, 0.16, vLane.z)) * 0.9);
        gl_FragColor = vec4(ink * k, 1.0);
      }`,
  });
  function build(list, W) {
    const pos = [], lane = [], run = [], index = [];
    for (const { P, Q, speed, fall } of list) {
      const base = pos.length / 3, w = P[0].length;
      P.forEach((row, j) => row.forEach((p, i) => { pos.push(...W(p)); lane.push(...Q[j][i]); run.push(speed, fall ? 1 : 0); }));
      for (let j = 0; j + 1 < P.length; j++) for (let i = 0; i + 1 < w; i++) { const a = base + j * w + i; index.push(a, a + 1, a + w + 1, a, a + w + 1, a + w); }
    }
    const g = new BufferGeometry(); g.setIndex(index);
    g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("lane", new BufferAttribute(new Float32Array(lane), 4)); g.setAttribute("run", new BufferAttribute(new Float32Array(run), 2));
    g.computeVertexNormals();
    return g;
  }
  return {
    begin() { for (const s of sheets.values()) s.visible = false; },
    /** Las láminas `list` (en el marco de quien las pide, que `W` pasa a three) con el aspecto `look`; `glow`: de luz. */
    add(key, W, list, look, t, glow, hull) {
      if (hull) { const { F } = hull, o = W(F.p), ax = [F.f, F.s, F.up].map((d) => { const q = W(F.p.map((x, i) => x + d[i])); return q.map((x, i) => x - o[i]); }); hullOf.m.value.set(ax[0][0], ax[1][0], ax[2][0], o[0], ax[0][1], ax[1][1], ax[2][1], o[1], ax[0][2], ax[1][2], ax[2][2], o[2], 0, 0, 0, 1).invert(); hullOf.half.value.fromArray(hull.half); }
      time.value = t % 3600;
      let s = sheets.get(key);
      if (!s) {
        if (!looks.has(look)) looks.set(look, glow ? lightLook(look) : waterLook());
        s = new Mesh(build(list, W), looks.get(look)); s.name = key; s.receiveShadow = !glow; if (glow) s.renderOrder = 3;
        sheets.set(key, s); group.add(s);
      }
      s.visible = true;
    },
  };
}
