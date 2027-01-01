// LA PÓLVORA EN 3D (`game/fireworks.js` dice cuál, cuándo y dónde). Cada bomba es una nube de puntos: la forma de su tipo va
// en los atributos y el sombreador la abre, la frena, la deja caer y la apaga, así que en el procesador no cuesta nada. Cada
// chispa lleva detrás sus rezagadas (`lag`), que son la estela. La luz que echan tiñe el cielo y la escena: `flash`.
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, Points, ShaderMaterial, Sprite, SpriteMaterial, Vector2, Vector3 } from "three";
import { RISE_S } from "../../game/fireworks.js";
import SIM from "../../content/simulation.json" with { type: "json" };
import { yearDots, yearWidth } from "../../domain/yearDigits.js";

const TAU = Math.PI * 2, GOLDEN = Math.PI * (3 - Math.sqrt(5));
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const ball = (n, jitter = 0) => Array.from({ length: n }, (_, i) => {
  const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), a = i * GOLDEN, k = 1 - jitter * hash(i);
  return [Math.cos(a) * r * k, y * k, Math.sin(a) * r * k, 0];
});
const starEdge = (n) => Array.from({ length: n }, (_, i) => {
  const at = i / n * 10, k = Math.floor(at), f = at - k, corner = (j) => { const r = j % 2 ? 0.42 : 1, a = Math.PI / 2 + j * TAU / 10; return [Math.cos(a) * r, Math.sin(a) * r]; };
  const [x0, y0] = corner(k), [x1, y1] = corner(k + 1);
  return [0, y0 + (y1 - y0) * f, x0 + (x1 - x0) * f, 0];
});
// chispas [x, y, z, ¿del corazón?], cuántas rezagadas, cuánto duran, cuánto caen, tamaño, cuánto titilan
const FORMS = {
  peonia: { dots: () => [...ball(150), ...ball(40).map(([x, y, z]) => [x * 0.45, y * 0.45, z * 0.45, 1])], lags: 4, life: 2, fall: 1.6, size: 1, blink: 0 },
  crisantemo: { dots: () => ball(130, 0.08), lags: 9, life: 2.5, fall: 1.9, size: 0.85, blink: 0 },
  sauce: { dots: () => ball(90, 0.35).map(([x, y, z]) => [x * 0.8, y * 0.7 + 0.25, z * 0.8, 0]), lags: 13, life: 4, fall: 3.4, size: 0.75, blink: 0.3 },
  palmera: { dots: () => Array.from({ length: 13 * 7 }, (_, i) => { const a = Math.floor(i / 7) / 13 * TAU, j = i % 7, w = 0.05; return [Math.cos(a) * 0.95 + (hash(i) - 0.5) * w, 0.5 + 0.25 * hash(Math.floor(i / 7) + 9) + (hash(i + 3) - 0.5) * w, Math.sin(a) * 0.95 + (hash(i + 7) - 0.5) * w - j * 0.004, 0]; }), lags: 14, life: 3, fall: 3.3, size: 1, blink: 0 },
  aro: { dots: () => [...Array.from({ length: 70 }, (_, i) => { const a = i / 70 * TAU; return [Math.sin(a) * 0.5, Math.sin(a) * 0.8, Math.cos(a), 0]; }), ...ball(60).map(([x, y, z]) => [x * 0.42, y * 0.42, z * 0.42, 1])], lags: 4, life: 2.1, fall: 1.5, size: 1.1, blink: 0 },
  estrella: { dots: () => [...starEdge(110), ...ball(24).map(([x, y, z]) => [x * 0.18, y * 0.18, z * 0.18, 1])], lags: 4, life: 2.4, fall: 1.1, size: 1.15, blink: 0 },
  // EL AÑO, escrito en el cielo: `radius` es la mitad de su ancho, y lo mira quien está al otro lado de `turn`
  ano: { dots: () => { const Y = SIM.newYearShow.year, k = 2 / yearWidth(Y); return yearDots(Y, 0.034).map(([x, y]) => [0, (y - 0.5) * k, x * k, 0]); }, lags: 3, life: 4.1, fall: 0.25, size: 1.5, blink: 0 },
  // papelillos: caen despacio, de dos colores
  papelillo: { dots: () => ball(170, 0.7).map(([x, y, z], i) => [x, y * 0.6, z, hash(i * 5 + 2) > 0.5 ? 1 : 0]), lags: 1, life: 4.2, fall: 1.2, size: 0.8, blink: 0.7 },
  chispas: { dots: () => ball(200, 0.55), lags: 2, life: 3, fall: 1.8, size: 1.1, blink: 1 },
};
const shapes = {};
function shapeOf(kind) {
  if (shapes[kind]) return shapes[kind];
  const F = FORMS[kind], dots = F.dots(), n = dots.length * F.lags, dir = new Float32Array(n * 3), more = new Float32Array(n * 3);
  dots.forEach(([x, y, z, core], i) => {
    for (let k = 0; k < F.lags; k++) { const j = (i * F.lags + k) * 3; dir[j] = x; dir[j + 1] = y; dir[j + 2] = z; more[j] = k; more[j + 1] = hash(i * 3 + 1); more[j + 2] = core; }
  });
  const g = shapes[kind] = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(dir, 3)); g.setAttribute("more", new BufferAttribute(more, 3));
  return g;
}
const VERT = `
attribute vec3 more; uniform vec3 origin; uniform float age, life, radius, fall, size, blink, lags, rise, climb, px; uniform vec3 ink, core; uniform vec2 turn;
varying vec4 tint;
void main() {
  vec3 p; float a, big = size;
  if (age < 0.0) {
    // subiendo: una brasa con su cola de chispas
    float q = clamp((age + rise) / rise - more.x * 0.022 - more.y * 0.1, 0.0, 1.0);
    p = origin - vec3(0.0, climb * (1.0 - q) * (1.0 - q), 0.0) + vec3(more.y - 0.5, 0.0, fract(more.y * 7.0) - 0.5) * (more.x + 1.0) * 0.05;
    a = more.y < 0.14 && q > 0.0 ? 0.75 * (1.0 - more.y * 5.0) : 0.0;
    tint = vec4(1.0, 0.82, 0.5, a); big *= 0.7;
  } else {
    float s = age - more.x * 0.045, own = life * (0.75 + 0.25 * more.y);
    float out1 = 1.0 - exp(-3.1 * max(s, 0.0));
    vec3 way = vec3(position.x * turn.x - position.z * turn.y, position.y, position.x * turn.y + position.z * turn.x);
    p = origin + way * radius * out1 - vec3(0.0, fall * s * s * 0.5, 0.0);
    float left = clamp(1.0 - s / own, 0.0, 1.0);
    a = s < 0.0 ? 0.0 : pow(left, 0.8) * pow(1.0 - more.x / lags, 1.4);
    float flick = 0.5 + 0.5 * sin(age * (34.0 + 30.0 * more.y) + more.y * 90.0);
    a *= mix(1.0, step(0.55, flick) * 1.5, blink * smoothstep(0.35, 0.8, age));
    vec3 c = mix(ink, core, more.z);
    tint = vec4(mix(vec3(1.0, 0.97, 0.88), c, smoothstep(0.02, 0.32, age)) + 0.25 * left * (1.0 - more.x / lags), a);
  }
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = a <= 0.0 ? 0.0 : clamp(big * px / -mv.z, 2.0, 60.0);
}`;
const FRAG = `
varying vec4 tint;
void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float k = smoothstep(1.0, 0.0, d); gl_FragColor = vec4(tint.rgb * (1.2 * k * k + 1.3 * smoothstep(0.5, 0.0, d)) * tint.a, 1.0); }`;

/** Lo que la pólvora alumbra en este cuadro (lineal): lo leen la luz de la escena y la bóveda (`sky3d.js`). */
export const flash = { color: new Color(0, 0, 0), k: 0, sky: 1 };

export function setupFireworks(scene) {
  const live = new Map(), spare = {}, rgb = [0, 0, 0];
  const dot = document.createElement("canvas"); dot.width = dot.height = 64;
  const g = dot.getContext("2d"), glow = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, a] of [[0, 1], [0.15, 0.55], [0.4, 0.2], [0.7, 0.05], [1, 0]]) glow.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = glow; g.fillRect(0, 0, 64, 64);
  const soft = new CanvasTexture(dot);
  function take(s, look) {
    const old = (spare[s.kind] ||= []).pop(), F = FORMS[s.kind];
    const it = old || (() => {
      const u = { origin: { value: new Vector3() }, age: { value: 0 }, life: { value: F.life }, radius: { value: 1 }, fall: { value: F.fall }, size: { value: F.size },
        blink: { value: F.blink }, lags: { value: F.lags }, rise: { value: RISE_S }, climb: { value: 30 }, px: { value: 500 }, ink: { value: new Color() }, core: { value: new Color() }, turn: { value: new Vector2(1, 0) } };
      const points = new Points(shapeOf(s.kind), new ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending }));
      const halo = new Sprite(new SpriteMaterial({ map: soft, transparent: true, depthWrite: false, fog: false, blending: AdditiveBlending }));
      points.frustumCulled = halo.frustumCulled = false; points.renderOrder = halo.renderOrder = 5;
      scene.add(points, halo);
      return { u, points, halo };
    })();
    it.u.ink.value.setStyle(s.ink, ""); it.u.core.value.setStyle(s.core, ""); it.u.radius.value = s.r; it.u.climb.value = s.h * 0.9; it.u.rise.value = s.rise; it.u.life.value = s.life ?? F.life; it.u.turn.value.set(Math.cos(s.turn), Math.sin(s.turn));
    it.halo.material.color.set(s.ink); it.halo.scale.setScalar(s.r * look.haloR);
    return it;
  }
  function drop(id, it) { it.points.visible = it.halo.visible = false; live.delete(id); spare[it.kind].push(it); }
  return {
    /** `at`: { time, fire (`pyro`), place(u, v, h) → [x, y, z] de Three } mientras haya función, o null. `heightPx`: el alto del lienzo. */
    update(at, camera, heightPx) {
      const shells = at ? at.fire.live(at.time) : [], look = at?.fire.look, now = new Set(shells);
      for (const [id, it] of live) if (!now.has(id)) drop(id, it);
      const px = heightPx / (2 * Math.tan(camera.fov * Math.PI / 360)) * 1.35;
      for (const s of shells) {
        let it = live.get(s);
        if (!it) { it = take(s, look); it.kind = s.kind; live.set(s, it); it.u.origin.value.set(...at.place(s.u, s.v, s.h)); it.halo.position.copy(it.u.origin.value); }
        const age = at.time - s.t;
        it.u.age.value = age; it.u.px.value = px; it.points.visible = true;
        it.halo.visible = age > 0 && age < 1.6; it.halo.material.opacity = Math.min(1, age / 0.05) * Math.exp(-age * 2.2) * look.haloK;
      }
      if (at) at.fire.light(at.time, rgb); else rgb.fill(0);
      if (at) { const mean = (rgb[0] + rgb[1] + rgb[2]) / 3; rgb.forEach((c, i) => { rgb[i] = (mean + (c - mean) * look.tint) * look.light; }); }
      flash.k = Math.max(...rgb); flash.sky = look?.sky ?? 1;
      flash.color.setRGB(...rgb).convertSRGBToLinear();
    },
  };
}
