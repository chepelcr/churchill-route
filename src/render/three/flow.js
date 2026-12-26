// EL AGUA QUE CORRE — la cascada, el río y las pozas de la isla (`c2d/isleWater.js`) y el túnel de LUZ que cruza el tren.
// Cada superficie sabe hacia dónde corre y dónde están su orilla y su espuma; cómo se ve es el agua de todo el juego
// (`water.js`), y aquí se arman sus láminas.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Matrix4, Mesh, ShaderMaterial, Vector2 } from "three";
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
  // EL TÚNEL DE LUZ: cada cuadrito es un pixel encendido sobre fondo oscuro. La luz corre despacio hacia quien entra y da vueltas; está entero
  // desde el aro de la entrada, y a la salida los pixeles se deshacen de a pocos. La entrada (`vRun.y` 2) es la puerta de luz holográfica. Es opaco: adentro no se ve lo de afuera, y por eso se siente como pasar a otro lado
  const lightLook = (L, turns) => new ShaderMaterial({
    side: DoubleSide, toneMapped: false, uniforms: { ...uniforms(L), uDark: { value: new Color(L.dark) }, uMelt: { value: L.meltM }, uTurn: { value: L.turnM }, uSide: { value: turns } },
    vertexShader: `${VERT} void main() { vLane = lane; vRun = run; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `${DECL} uniform vec3 uDark; uniform float uMelt, uTurn, uSide;
      vec3 hue(float x) { x = fract(x) * 3.0; return x < 1.0 ? mix(uLight, uMid, x) : x < 2.0 ? mix(uMid, uDeep, x - 1.0) : mix(uDeep, uLight, x - 2.0); }
      // LA PUERTA: un remolino de pixeles que nace en el centro, con ondas que salen hacia el aro; las láminas de atrás, cada vez más ralas
      void portal() {
        float px = uPx * 0.62, t = floor(uT * 20.0) / 20.0; vec2 g = vLane.xy / px, cell = floor(g), in1 = abs(fract(g) - 0.5), p = (cell + 0.5) * px;
        float r = length(p * vec2(1.0, 0.84)) / 2.3, a = atan(p.y, p.x) / 6.28318, back = floor(vLane.w * 64.0 + 0.5) / 64.0, born = h21(cell + back * 32.0 + 5.0);
        if (born < back * 0.95 || (back > 0.0 && max(in1.x, in1.y) > 0.42)) discard;
        float spin = a + t / vRun.x * (1.0 - back * 1.6) - pow(max(r, 0.02), 0.55) * 0.9, arm = pow(0.5 + 0.5 * cos(spin * 4.0 * 6.28318), 2.5), wave = pow(0.5 + 0.5 * cos((r * 3.2 - t * 0.55) * 6.28318), 7.0);
        float fog = vn(p * 1.3 + vec2(cos(spin * 6.28318), sin(spin * 6.28318)) * 1.6 + t * 0.2), core = 1.0 - smoothstep(0.0, 0.42, r), rim = smoothstep(0.78, 1.0, r);
        // lo holográfico: el color cambia con el lugar, y unas rayas finas barren de abajo a arriba
        vec3 ink = mix(uDark, hue(spin + r * 0.4 + fog * 0.2 + t * 0.05 + back * 0.4), clamp(0.08 + fog * 0.4 + arm * 0.85 + wave * 0.35, 0.0, 1.0));
        float line = 0.86 + 0.14 * step(0.5, fract(cell.y * 0.5 + 0.25)), sweep = exp(-pow((fract(p.y / 5.4 + 0.5 - t * 0.22) - 0.5) * 16.0, 2.0)), star = step(0.982, h21(cell + 2.0)) * (0.5 + 0.5 * sin(uT * (2.0 + 3.0 * born) + born * 40.0));
        ink = mix(ink, uFoam, clamp(core * 0.9 + rim * 0.25 + sweep * 0.3 + arm * wave * 0.6 + star, 0.0, 1.0)) * line;
        gl_FragColor = vec4(mix(uDark * 0.7 + ink * 0.4, ink * 1.15, step(max(in1.x, in1.y), 0.42)), 1.0);
      }
      void main() {
        if (vRun.y > 1.5) { portal(); return; }
        // los pixeles van enteros a lo redondo, para que no se note dónde cierra la vuelta
        float n = floor(uSide / uPx); vec2 g = vec2(vLane.w * n, vLane.y / uPx), cell = floor(g), in1 = abs(fract(g) - 0.5); float side = (cell.x + 0.5) / n, y = (cell.y + 0.5) * uPx, t = floor(uT * 20.0) / 20.0;
        float born = h21(cell * 0.137 + 3.1), k0 = smoothstep(0.0, uMelt, vLane.z + (vn(cell * 0.35) - 0.5) * 1.6); if (born > k0 * 1.02) discard;
        float ahead = y + vRun.x * t, twist = side + ahead / uTurn;
        // tres brazos que giran, y anillos que laten y vienen al encuentro
        float arm = pow(0.5 + 0.5 * cos(twist * 3.0 * 6.28318), 3.0), arm2 = pow(0.5 + 0.5 * cos((side * 2.0 - ahead / uTurn * 1.4) * 6.28318), 6.0), ring = pow(0.5 + 0.5 * cos(ahead / 5.0 * 6.28318), 10.0);
        float haze = vn(vec2(cos(side * 6.28318) * 2.2 + 7.0, ahead * 0.35)) * 0.6 + vn(vec2(sin(side * 6.28318) * 3.4 + 2.0, ahead * 0.8 + 4.0)) * 0.4;
        float star = step(0.975, h21(cell + 11.0)) * (0.5 + 0.5 * sin(uT * (1.5 + 3.0 * born) + born * 40.0));
        float k = 0.12 + haze * 0.38 + arm * 0.55 + arm2 * 0.28 + ring * 0.45, grid = step(max(in1.x, in1.y), 0.42);
        vec3 ink = hue(ahead / 26.0 + haze * 0.35 + side); ink = mix(uDark, ink, clamp(k, 0.0, 1.0)); ink = mix(ink, uFoam, clamp(max(star, ring * arm * 0.8 + smoothstep(1.05, 1.5, k) * 0.6), 0.0, 1.0));
        // el pixel que apenas nace o se va, más vivo
        ink = mix(ink, uFoam, smoothstep(0.75, 1.0, born / max(k0, 0.01)) * (1.0 - k0) * 0.8);
        gl_FragColor = vec4(mix(uDark * 0.8 + ink * 0.18, ink * 1.15, grid), 1.0);
      }`,
  });
  function build(list, W) {
    const pos = [], lane = [], run = [], index = [];
    for (const { P, Q, speed, fall, bed } of list) {
      const base = pos.length / 3, w = P[0].length;
      P.forEach((row, j) => row.forEach((p, i) => { pos.push(...W(p)); lane.push(...Q[j][i]); run.push(speed, bed ? -1 : +fall || 0); }));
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
        if (!looks.has(look)) looks.set(look, glow ? lightLook(look, list[0].roundM) : waterLook());
        s = new Mesh(build(list, W), looks.get(look)); s.name = key; s.receiveShadow = !glow;
        sheets.set(key, s); group.add(s);
      }
      s.visible = true;
    },
  };
}
