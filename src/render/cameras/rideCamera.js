// LA CÁMARA DE SUBIRSE Y BAJARSE DE UN JUEGO — los de la feria y el carrusel de la villa, con la misma.
//
// Va DETRÁS de la persona, a la altura de sus hombros, por la entrada, la escalera y la plataforma; ahí se queda, así que
// cuando se da vuelta para sentarse se le ve de frente. Sentada, la cámara da la vuelta a su alrededor y se le mete a los
// ojos. Al bajar es al revés: sale de sus ojos a verlo de frente, y retrocede mientras viene caminando por la salida — detrás
// quedaría metida en el juego.
//
// Todo es UN brazo: `{ p, yaw, pitch, dist, fov, up }` — un punto en metros, hacia dónde se mira y a cuántos metros por
// detrás va el ojo. Pasar de una cámara a otra es mezclar brazos, así que el horizonte nunca se ladea ni la cámara salta
// por arriba, que es lo que hacía mezclar dos poses opuestas. Perillas: `effects.json → view3d.cameras.mount`. Puro.
const { sin, cos, atan2, hypot, min, max, exp, PI } = Math;
const mix = (a, b, k) => a + (b - a) * k;
const mix3 = (a, b, k) => a.map((v, i) => mix(v, b[i], k));
export const smooth = (k) => { k = max(0, min(1, k)); return k * k * (3 - 2 * k); };
export const turn = (a, b) => atan2(sin(b - a), cos(b - a));

/** El brazo de una pose (ojo y mira en px de mundo, alto en metros). `dist`: a cuántos metros del ojo queda su punto. */
export function armOf({ eye, aim, up = [0, 0, 1], fovDeg }, ppm, dist = null) {
  const e = [eye[0] / ppm, eye[1] / ppm, eye[2]], d = [aim[0] / ppm - e[0], aim[1] / ppm - e[1], aim[2] - e[2]], flat = hypot(d[0], d[1]), len = hypot(flat, d[2]) || 1;
  const l = dist ?? len;
  return { p: e.map((v, i) => v + d[i] / len * l), yaw: atan2(d[1], d[0]), pitch: atan2(d[2], flat), dist: l, fov: fovDeg, up };
}
export function poseOf({ p, yaw, pitch, dist, fov, up }, ppm) {
  const f = [cos(yaw) * cos(pitch), sin(yaw) * cos(pitch), sin(pitch)], eye = p.map((v, i) => v - f[i] * dist), aim = eye.map((v, i) => v + f[i] * max(3, dist));
  return { eye: [eye[0] * ppm, eye[1] * ppm, eye[2]], aim: [aim[0] * ppm, aim[1] * ppm, aim[2]], up, fovDeg: fov, free: 1 };
}
/** De un brazo a otro. `keep` recuerda por qué lado se dio la vuelta, para no cambiar de lado a medio camino. */
export function mixArm(a, b, k, keep = null) {
  if (k <= 0) { if (keep) keep.d = null; return a; }
  let d = turn(a.yaw, b.yaw);
  if (keep) { if (keep.d != null) d += Math.round((keep.d - d) / (2 * PI)) * 2 * PI; keep.d = d; }
  if (k >= 1) return b;
  // el brazo se acorta antes de terminar de girar: la vuelta se da pegada a la persona y no por dentro del juego
  const near = b.dist < a.dist ? 1 - (1 - k) ** 1.7 : k ** 1.7, up = mix3(a.up, b.up, k), l = hypot(...up) || 1;
  return { p: mix3(a.p, b.p, near), yaw: a.yaw + d * k, pitch: mix(a.pitch, b.pitch, k), dist: mix(a.dist, b.dist, near), fov: mix(a.fov, b.fov, k), up: up.map((v) => v / l) };
}
/** DE UNA VISTA A OTRA YENDO MONTADO (los ojos y «verte montado»): se mezclan en el marco del asiento `F` { p (px, px, m), f, s, up }, así que el
 *  juego puede ir dando vueltas o de cabeza y la cámara sólo da la media vuelta que le toca, siempre por el mismo lado. */
export function swapPose(a, b, k, F, ppm, keep) {
  const axes = [F.f, F.s, F.up], o = F.p, dot = (d, e) => d[0] * e[0] + d[1] * e[1] + d[2] * e[2];
  const local = (q) => { const m = (p) => { const d = [(p[0] - o[0]) / ppm, (p[1] - o[1]) / ppm, p[2] - o[2]]; return axes.map((e) => dot(d, e)); }; return { eye: m(q.eye), aim: m(q.aim), up: axes.map((e) => dot(q.up || [0, 0, 1], e)), fovDeg: q.fovDeg }; };
  const q = poseOf(mixArm(armOf(local(a), 1, 0), armOf(local(b), 1), k, keep), 1), dir = (d) => [0, 1, 2].map((i) => axes[0][i] * d[0] + axes[1][i] * d[1] + axes[2][i] * d[2]), at = (p) => { const d = dir(p); return [o[0] + d[0] * ppm, o[1] + d[1] * ppm, o[2] + d[2]]; };
  return { eye: at(q.eye), aim: at(q.aim), up: dir(q.up), fovDeg: q.fovDeg, free: 1 };
}
/** El brazo que sigue a alguien: se acerca a `want` sin saltar. El punto va con la persona; su alto y el giro, suaves. */
export function followArm(cam, want, dt, K) {
  const k = (rate) => 1 - exp(-rate * min(0.1, max(0, dt)));
  // el giro arranca y para suave, con velocidad tope: un cambio de rumbo de quien camina no es un latigazo
  const d = turn(cam.yaw, want.yaw), top = K.turnDegS * PI / 180, v = max(-top, min(top, d * K.turnRate));
  cam.v = mix(cam.v || 0, v, k(6));
  cam.yaw += cam.v * dt;
  cam.p = [mix(cam.p[0], want.p[0], k(14)), mix(cam.p[1], want.p[1], k(14)), mix(cam.p[2], want.p[2], k(K.liftRate))];
  // lo demás también arranca suave: al levantarse, el brazo se alarga un metro, y de golpe se sentía como un tirón
  const R = (cam.r ??= { pitch: 0, dist: 0, fov: 0 });
  for (const key of ["pitch", "dist", "fov"]) { R[key] = mix(R[key], (want[key] - cam[key]) * K.zoomRate, k(K.easeRate)); cam[key] += R[key] * dt; }
  cam.up = [0, 0, 1];
  return cam;
}
