// EL DRON — el modelo de vuelo de la cámara que vuela (`effects.json → view3d.cameras.drone`).
//
// Puro y sin DOM, como `boat.js`: lo usan la cámara de grabación (`src/render/cameras/`), las pruebas en
// Node y, el día que exista «volar sobre el puerto», el modo de juego. Lo cinematográfico ES este dron:
// no hay una cámara de curvas aparte que se teletransporta, sino un aparato con inercia que hay que pilotar.
//
//   * el estado está en METROS de mundo (x, y como el mundo a 1/ppm; z sobre el nivel del mar), con su
//     velocidad, su rumbo (`yaw`, 0 = +x, como el de los vehículos) y el cabeceo del GIMBAL (`pitch`, 0 =
//     el horizonte, −π/2 = a plomo hacia abajo);
//   * el mando son CONSIGNAS, como las palancas de una persona: o palancas en [−1, 1] (`forward`, `right`,
//     `up`, `turn`, `tilt`) o, del piloto automático, una velocidad y un rumbo y un cabeceo a los que ir.
//     Las dos pasan por los MISMOS límites —velocidad, ascenso, aceleración, respuesta, giro—, así que lo
//     que el piloto automático vuela una persona lo puede volar;
//   * nunca baja de `minAglM` sobre el suelo que le pasen.
import EFFECTS from "../assets/effects.json" with { type: "json" };

export const DRONE = EFFECTS.view3d.cameras.drone;
const RAD = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Un dron en (x, y, z) metros, mirando a `yaw` con el gimbal a `pitch`. */
export function createDrone({ x, y, z, yaw = 0, pitch = -Math.PI / 2 } = {}) {
  return { x, y, z, vx: 0, vy: 0, vz: 0, yaw, yawRate: 0, pitch, pitchRate: 0 };
}

/**
 * Un paso de `dt` segundos. `cmd`: palancas ({forward, right, up, turn, tilt} en [−1, 1]) o consignas
 * ({velocity: [vx, vy, vz] m/s, yaw: rad, pitch: rad}). `groundAt(x, y)` da la cota del suelo en metros.
 */
export function stepDrone(d, cmd, dt, groundAt = () => 0, K = DRONE) {
  if (!(dt > 0)) return d;
  const c = Math.cos(d.yaw), s = Math.sin(d.yaw);
  // la velocidad que se pide
  let tvx, tvy, tvz;
  if (cmd.velocity) [tvx, tvy, tvz] = cmd.velocity;
  else {
    const f = clamp(cmd.forward || 0, -1, 1), r = clamp(cmd.right || 0, -1, 1);
    tvx = (c * f - s * r) * K.maxSpeed; tvy = (s * f + c * r) * K.maxSpeed;
    tvz = clamp(cmd.up || 0, -1, 1) * K.maxClimb;
  }
  const h = Math.hypot(tvx, tvy);
  if (h > K.maxSpeed) { tvx *= K.maxSpeed / h; tvy *= K.maxSpeed / h; }
  tvz = clamp(tvz, -K.maxClimb, K.maxClimb);
  // …a la que se llega con la respuesta del aparato y nunca más rápido que su aceleración
  let ax = (tvx - d.vx) / K.responseS, ay = (tvy - d.vy) / K.responseS, az = (tvz - d.vz) / K.responseS;
  const a = Math.hypot(ax, ay, az);
  if (a > K.maxAccel) { ax *= K.maxAccel / a; ay *= K.maxAccel / a; az *= K.maxAccel / a; }
  d.vx += ax * dt; d.vy += ay * dt; d.vz += az * dt;
  d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
  // el piso: nunca bajo `minAglM` del suelo
  const floor = groundAt(d.x, d.y) + K.minAglM;
  if (d.z < floor) { d.z = floor; if (d.vz < 0) d.vz = 0; }
  // el rumbo: una tasa que se pide (palanca) o un rumbo al que ir (piloto automático), con su respuesta
  const maxYaw = K.maxYawRateDeg * RAD;
  const wantRate = cmd.yaw != null ? clamp(wrap(cmd.yaw - d.yaw) / K.yawResponseS, -maxYaw, maxYaw)
    : clamp(cmd.turn || 0, -1, 1) * maxYaw;
  d.yawRate += (wantRate - d.yawRate) * Math.min(1, dt / K.yawResponseS);
  d.yaw = wrap(d.yaw + d.yawRate * dt);
  // el gimbal, igual, entre sus topes
  const maxPitch = K.maxPitchRateDeg * RAD;
  const wantPitch = cmd.pitch != null ? clamp((cmd.pitch - d.pitch) / K.pitchResponseS, -maxPitch, maxPitch)
    : clamp(cmd.tilt || 0, -1, 1) * maxPitch;
  d.pitchRate += (wantPitch - d.pitchRate) * Math.min(1, dt / K.pitchResponseS);
  d.pitch = clamp(d.pitch + d.pitchRate * dt, K.minPitchDeg * RAD, K.maxPitchDeg * RAD);
  return d;
}

// ── el plan de vuelo ─────────────────────────────────────────────────────────────────────────────────────
// Un plan es una lista de puntos {t, at: [x, y, h]} — segundos y METROS de mundo, con `h` sobre el suelo — y
// a qué mirar en cada uno (`look`: [x, y, h] o el nombre de un objetivo que se mueve, como la moto). La
// trayectoria es una Catmull-Rom centrípeta por los puntos, recorrida por el tiempo de cada uno.

function catmull(p0, p1, p2, p3, u) {
  // Catmull-Rom uniforme sobre los tres ejes (los tiempos ya reparten los tramos)
  const u2 = u * u, u3 = u2 * u;
  return p1.map((_, i) => 0.5 * ((2 * p1[i]) + (-p0[i] + p2[i]) * u + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * u2
    + (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * u3));
}

/** Dónde dice el plan que hay que estar en `t` (x, y, h sobre el suelo) y el tramo en que va. */
export function planAt(plan, t) {
  const pts = plan.points;
  if (!pts.length) return null;
  if (t <= pts[0].t) return { at: pts[0].at, k: 0, u: 0 };
  if (t >= pts.at(-1).t) return { at: pts.at(-1).at, k: pts.length - 1, u: 0 };
  let k = 0;
  while (k + 1 < pts.length && pts[k + 1].t <= t) k++;
  const a = pts[k], b = pts[k + 1], u = (t - a.t) / Math.max(1e-6, b.t - a.t);
  const e = b.ease === "smooth" ? u * u * (3 - 2 * u) : u;   // `smooth`: el tramo arranca y llega despacio
  const at = catmull((pts[k - 1] || a).at, a.at, b.at, (pts[k + 2] || b).at, e);
  return { at, k, u: e };
}

/** A qué mira el plan en `t`: el punto de cada tramo mezclado por el avance; `targets` resuelve los nombres. */
export function lookAt(plan, t, targets = {}) {
  const pts = plan.points, { k, u } = planAt(plan, t) || { k: 0, u: 0 };
  const resolve = (p) => (typeof p?.look === "string" ? targets[p.look] : p?.look) || null;
  const a = resolve(pts[k]), b = resolve(pts[Math.min(pts.length - 1, k + 1)]) || a;
  if (!a) return b;
  if (!b) return a;
  return a.map((v, i) => v + (b[i] - v) * u);
}

/**
 * EL PILOTO AUTOMÁTICO: las consignas que da para seguir `plan` en `t`. Velocidad = la del plan (su
 * derivada) más `gainP` veces el desvío; rumbo y cabeceo, hacia lo que mira el plan. `groundAt` lleva las
 * alturas del plan, que están sobre el suelo, a cotas.
 */
export function autopilot(d, plan, t, groundAt = () => 0, targets = {}, K = DRONE) {
  const here = planAt(plan, t), ahead = planAt(plan, t + 0.1);
  if (!here) return { velocity: [0, 0, 0] };
  const abs = (p) => [p[0], p[1], groundAt(p[0], p[1]) + p[2]];
  const P = abs(here.at), Q = abs(ahead.at);
  const v = [(Q[0] - P[0]) / 0.1, (Q[1] - P[1]) / 0.1, (Q[2] - P[2]) / 0.1];
  const velocity = [v[0] + K.gainP * (P[0] - d.x), v[1] + K.gainP * (P[1] - d.y), v[2] + K.gainP * (P[2] - d.z)];
  const look = lookAt(plan, t, targets);
  let yaw = d.yaw, pitch = d.pitch;
  if (look) {
    const L = look.length === 3 && plan.lookAgl !== false ? [look[0], look[1], groundAt(look[0], look[1]) + look[2]] : look;
    const dx = L[0] - d.x, dy = L[1] - d.y, dz = L[2] - d.z, flat = Math.hypot(dx, dy);
    if (flat > 0.05) yaw = Math.atan2(dy, dx);
    pitch = Math.atan2(dz, Math.max(0.05, flat));
    // `pitchMinDeg` del tramo: el gimbal no baja de ahí. Siguiendo algo que pasa por debajo, la cámara PANEA
    // en vez de clavar la vista en el piso — es lo que haría quien vuela
    const pts = plan.points, k = here.k, floor = pts[Math.min(pts.length - 1, k + 1)]?.pitchMinDeg ?? pts[k]?.pitchMinDeg;
    if (floor != null) pitch = Math.max(pitch, floor * Math.PI / 180);
  }
  return { velocity, yaw, pitch };
}
