// EL REVELADO DE LA ESCENA (`effects.json → view3d.post`), con la cámara abajo o libre: la escena se pinta en luz lineal, con lo
// que brilla por encima del blanco, y de ahí salen
//   · la SOMBRA DE CONTACTO en rincones y pies (oclusión ambiental, de la profundidad, a media resolución);
//   · la NEBLINA BAJA que se junta sobre el suelo y se enciende hacia el sol;
//   · el RESPLANDOR de las lámparas y de lo que brilla;
//   · y el tono de película (ACES), que recoge las luces altas sin quemarlas.
// `k` lo prende con la cámara que baja, sin salto. Sin tarjeta que pinte en coma flotante no hay revelado y la escena sale como antes.
import { AddEquation, Color, CustomBlending, DepthTexture, HalfFloatType, LinearFilter, Matrix4, Mesh, NearestFilter, OneFactor, OrthographicCamera, PlaneGeometry, RGBAFormat, RedFormat, ShaderMaterial, UnsignedByteType, UnsignedIntType, Vector2, Vector3, WebGLRenderTarget } from "three";
import EFFECTS from "../../assets/effects.json" with { type: "json" };

const P = EFFECTS.view3d.post, f = (x) => Number(x).toFixed(4);
const VERT = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

export function createPost(renderer) {
  const gl = renderer.getContext(); if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) return null;
  const eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new Mesh(new PlaneGeometry(2, 2)), size = new Vector2(); quad.frustumCulled = false;
  const pass = (fragmentShader, uniforms, more = {}) => new ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...more });
  const u = (value) => ({ value });
  let scene = null, ao = null, ao2 = null, blooms = [], W = 0, H = 0, S = -1;
  const soft = (w, h, type = HalfFloatType, format = RGBAFormat) => new WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type, format, magFilter: LinearFilter, minFilter: LinearFilter, depthBuffer: false });
  function free() { for (const t of [scene, ao, ao2, ...blooms]) { t?.depthTexture?.dispose(); t?.dispose(); } scene = ao = ao2 = null; blooms = []; }
  /** `k`: cuántos puntos por lado, de los de la pantalla (`pace.js`). */
  function fit(samples, k = 1) {
    renderer.getDrawingBufferSize(size); if (k < 1) size.multiplyScalar(k).floor(); if (size.x === W && size.y === H && samples === S && scene) return;
    free(); W = size.x; H = size.y; S = samples;
    scene = new WebGLRenderTarget(W, H, { type: HalfFloatType, format: RGBAFormat, magFilter: LinearFilter, minFilter: LinearFilter, samples });
    scene.depthTexture = new DepthTexture(W, H, UnsignedIntType); scene.depthTexture.minFilter = scene.depthTexture.magFilter = NearestFilter;
    ao = soft(W / 2, H / 2, UnsignedByteType, RedFormat); ao2 = soft(W / 2, H / 2, UnsignedByteType, RedFormat);
    for (let i = 0, w = W / 2, h = H / 2; i < P.bloom.levels && Math.min(w, h) > 8; i++) blooms.push(soft(w /= 2, h /= 2));
  }

  const inv = new Matrix4(), proj = u(new Matrix4()), invProj = u(new Matrix4());
  const AO = pass(`varying vec2 vUv; uniform sampler2D depth; uniform mat4 proj, invProj; uniform vec2 px; uniform float radius;
    // cada punto es el CENTRO de un píxel de la profundidad, por su número: esta pasada va a media resolución y sus centros caen justo en el
    // borde entre dos; leídos con textura, unas filas redondean a un lado y otras al otro, y salían rayas por toda la pantalla
    vec3 cell(ivec2 i) { ivec2 q = clamp(i, ivec2(0), textureSize(depth, 0) - 1); vec4 p = invProj * vec4(vec3((vec2(q) + 0.5) * px, texelFetch(depth, q, 0).r) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
    vec3 at(vec2 uv) { return cell(ivec2(floor(uv / px))); }
    void main() {
      ivec2 me = ivec2(gl_FragCoord.xy) * 2; vec2 here = (vec2(me) + 0.5) * px; vec3 p = cell(me); if (-p.z > ${f(P.ao.farM)}) { gl_FragColor = vec4(1.0); return; }
      vec3 r = cell(me + ivec2(1, 0)) - p, l = p - cell(me - ivec2(1, 0)), t = cell(me + ivec2(0, 1)) - p, b = p - cell(me - ivec2(0, 1));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
      float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853, sum = 0.0, span = min(0.12, radius * proj[1][1] * 0.5 / max(0.4, -p.z));
      for (int i = 0; i < ${P.ao.taps}; i++) {
        float k = (float(i) + 0.5) / ${f(P.ao.taps)}, a = turn + float(i) * 2.399963; vec2 o = vec2(cos(a) * px.x / px.y, sin(a)) * span * k;
        vec3 v = at(here + o) - p; float d = length(v); sum += max(0.0, dot(n, v) / (d + 1e-4) - 0.12) * smoothstep(radius * 1.6, radius * 0.3, d);
      }
      gl_FragColor = vec4(1.0 - clamp(sum / ${f(P.ao.taps)} * 2.2, 0.0, 1.0) * (1.0 - smoothstep(${f(P.ao.farM * 0.6)}, ${f(P.ao.farM)}, -p.z)));
    }`, { depth: u(null), proj, invProj, px: u(new Vector2()), radius: u(P.ao.radiusM) });
  const BLUR = pass(`varying vec2 vUv; uniform sampler2D map; uniform vec2 px; void main() { float s = 0.0; for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) s += texture2D(map, vUv + (vec2(float(x), float(y)) + 0.5) * px).r; gl_FragColor = vec4(s / 16.0); }`, { map: u(null), px: u(new Vector2()) });
  // el resplandor: se achica de a mitades y se vuelve a sumar de vuelta, así el halo es ancho y sin bordes
  const DOWN = pass(`varying vec2 vUv; uniform sampler2D map; uniform vec2 px; uniform float cut;
    vec3 take(vec2 o) { vec3 c = min(texture2D(map, vUv + o * px).rgb, vec3(12.0)); if (cut > 0.0) { float m = max(c.r, max(c.g, c.b)); c *= max(0.0, m - cut) / max(m, 1e-3) / (1.0 + 0.3 * m); } return c; }
    void main() { gl_FragColor = vec4(take(vec2(0.0)) * 0.25 + (take(vec2(1.0, 1.0)) + take(vec2(-1.0, 1.0)) + take(vec2(1.0, -1.0)) + take(vec2(-1.0, -1.0))) * 0.1875, 1.0); }`, { map: u(null), px: u(new Vector2()), cut: u(0) });
  const UP = pass(`varying vec2 vUv; uniform sampler2D map; uniform vec2 px; void main() { vec3 c = vec3(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += texture2D(map, vUv + vec2(float(x), float(y)) * px).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0); gl_FragColor = vec4(c / 16.0 * 0.72, 1.0); }`,
    { map: u(null), px: u(new Vector2()) }, { transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendEquation: AddEquation });
  const END = pass(`varying vec2 vUv; uniform sampler2D map, depth, shade, glow; uniform mat4 invView, invProj; uniform vec3 eyeAt, mistInk, sunDir, sunInk; uniform float k, glowK, aoK, mistK, groundY, exposure, dark;
    vec3 film(vec3 x) { x *= exposure; return clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main() {
      vec4 src = texture2D(map, vUv); vec3 c = src.rgb; float z = texture2D(depth, vUv).r;
      if (z < 1.0) {
        if (aoK > 0.0) c *= mix(vec3(1.0), mix(vec3(${P.ao.ink.map(f).join()}), vec3(1.0), texture2D(shade, vUv).r), aoK);
        if (mistK > 0.0) {
          vec4 v = invProj * vec4(vec3(vUv, z) * 2.0 - 1.0, 1.0); vec3 w = (invView * vec4(v.xyz / v.w, 1.0)).xyz, ray = w - eyeAt; float d = length(ray); ray /= max(d, 1e-3);
          // cuánta neblina atraviesa el rayo, que se hace rala con la altura
          float a = (eyeAt.y - groundY) / ${f(P.mist.tallM)}, dy = ray.y / ${f(P.mist.tallM)}, thick = exp(-max(a, 0.0)) * (abs(dy * d) < 1e-3 ? d : (1.0 - exp(-clamp(dy * d, -20.0, 20.0))) / dy);
          float m = (1.0 - exp(-max(0.0, thick) * mistK)) * smoothstep(3.0, 26.0, d); float hot = pow(clamp(dot(ray, sunDir), 0.0, 1.0), 6.0);
          c = mix(c, mistInk + sunInk * hot * ${f(P.mist.sunK)}, clamp(m, 0.0, ${f(P.mist.most)}));
        }
      }
      c += texture2D(glow, vUv).rgb * glowK;
      vec3 g = film(c); g = mix(vec3(dot(g, vec3(0.2126, 0.7152, 0.0722))), g, ${f(P.film.colour)});
      c = mix(clamp(c, 0.0, 1.0), clamp(g, 0.0, 1.0), k * ${f(P.film.k)} * mix(1.0, smoothstep(0.01, 0.3, max(c.r, max(c.g, c.b))), dark));
      c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;   // sin escalones en el cielo
      gl_FragColor = vec4(c, 1.0);
    }`, { map: u(null), depth: u(null), shade: u(null), glow: u(null), invView: u(inv), invProj, eyeAt: u(new Vector3()), mistInk: u(new Color()), sunDir: u(new Vector3()), sunInk: u(new Color()), k: u(1), glowK: u(0), aoK: u(0), mistK: u(0), groundY: u(0), exposure: u(1), dark: u(0) });
  const run = (material, target) => { quad.material = material; renderer.setRenderTarget(target); renderer.render(quad, eye); };

  /** Pinta `paint()` y la revela. `o`: `{ k, scale, night, mist, ao, samples, groundY, mistInk, sunDir, sunInk }`. */
  function frame(camera, o, paint) {
    fit(o.samples, o.scale); const was = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate;
    renderer.setRenderTarget(scene); paint();
    renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
    proj.value.copy(camera.projectionMatrix); invProj.value.copy(camera.projectionMatrixInverse); inv.copy(camera.matrixWorld);
    const E = END.uniforms, D = scene.depthTexture; E.aoK.value = o.ao ? P.ao.k * o.k : 0;
    if (o.ao) { AO.uniforms.depth.value = D; AO.uniforms.px.value.set(1 / W, 1 / H); run(AO, ao); BLUR.uniforms.map.value = ao.texture; BLUR.uniforms.px.value.set(1 / ao.width, 1 / ao.height); run(BLUR, ao2); }
    let from = scene; blooms.forEach((b, i) => { DOWN.uniforms.map.value = from.texture; DOWN.uniforms.px.value.set(1 / from.width, 1 / from.height); DOWN.uniforms.cut.value = i ? 0 : P.bloom.cut; run(DOWN, b); from = b; });
    for (let i = blooms.length - 1; i > 0; i--) { UP.uniforms.map.value = blooms[i].texture; UP.uniforms.px.value.set(1 / blooms[i].width, 1 / blooms[i].height); run(UP, blooms[i - 1]); }
    E.map.value = scene.texture; E.depth.value = D; E.shade.value = ao2.texture; E.glow.value = blooms[0]?.texture; E.k.value = o.k;
    E.glowK.value = (P.bloom.day + (P.bloom.night - P.bloom.day) * o.night) * o.k; E.mistK.value = o.mist * o.k; E.groundY.value = o.groundY; E.dark.value = o.night; E.exposure.value = P.film.exposure + (P.film.night - P.film.exposure) * o.night; E.eyeAt.value.copy(camera.position);
    E.mistInk.value.copy(o.mistInk); E.sunDir.value.copy(o.sunDir); E.sunInk.value.copy(o.sunInk);
    run(END, null); renderer.autoClear = was; renderer.shadowMap.autoUpdate = shadows;
  }
  return { frame, free };
}
