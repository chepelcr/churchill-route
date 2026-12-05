// LAS CÁMARAS — un contrato, varios modos y un director que los mezcla (`effects.json → view3d`).
//
// Un MODO es `{ id, start(ctx, opts), update(ctx) → pose }`. Una POSE es lo que necesita la vista 3D:
//   { eye: [x, y, z], aim: [x, y, z], up: [ux, uy, uz], fovDeg }
// con x, y en px de mundo (como todo el juego) y z en METROS sobre el mar; `up` en ejes de mundo (x, y, z).
// Sin three adentro, a propósito: lo lee `Renderer.js` antes de saber si la vista 3D está cargada.
//
// Los modos que salen hechos:
//   * `game`   — la pose EQUIVALENTE a la vista del juego: el ojo a `parallax.cameraHeightM` sobre el centro
//                y la apertura que encuadra el mismo suelo. Es exactamente la cámara que el pinhole del
//                lienzo dibuja a mano (`c2d/depth.js`), así que pasar del 2D al 3D no salta;
//   * `follow` — detrás del vehículo, mirando adelante (el «chofer» de la cámara de grabación, generalizado);
//   * `drone`  — el modelo de vuelo de `src/game/drone.js` con su piloto automático (un plan de vuelo) o con
//                palancas. Lo cinematográfico es esto: un aparato con inercia, no una curva que se teletransporta.
//
// El DIRECTOR tiene un modo activo y, al cambiar, un PASO de `transition.durationS` que mezcla la pose que
// se deja con la que llega. Si una de las dos es la del juego, el lienzo se desvanece (o aparece) en la
// parte `crossfade` del paso que está pegada a ella, mientras la cámara todavía está en esa pose: así
// «caer a 3D» y «volver a la vista del juego» son UN movimiento de cámara y no un fundido entre dos vistas.
// Mientras ningún modo toma la entrada, la jugabilidad es la de siempre.
import EFFECTS from "../../assets/effects.json" with { type: "json" };
import { WORLD2D as W } from "../../world2d/index.js";
import { autopilot, createDrone, DRONE, stepDrone } from "../../game/drone.js";

const V = EFFECTS.view3d;
const CAM = V.cameras;
const CAM_H = EFFECTS.parallax.cameraHeightM;
const RAD = Math.PI / 180;
const ppm = W.PX_PER_M;
const ground = (xm, ym) => W.groundZAt(xm * ppm, ym * ppm);
const smooth = (k) => k * k * (3 - 2 * k);
const lerp = (a, b, k) => a + (b - a) * k;
const lerp3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

/** La pose equivalente a la vista del juego para el marco `frame` (`camera.js → beginCameraFrame`). */
export function gamePose(frame) {
  const gz = W.groundZAt(frame.x, frame.y);
  const heightM = frame.viewportHeight / frame.zoom / ppm;   // el suelo que encuadra, de arriba a abajo
  let h = CAM_H, fov = 2 * Math.atan(heightM / 2 / h) / RAD;
  if (fov > CAM.game.maxFovDeg) { fov = CAM.game.maxFovDeg; h = heightM / 2 / Math.tan(fov / 2 * RAD); }
  if (fov < CAM.game.minFovDeg) { fov = CAM.game.minFovDeg; h = heightM / 2 / Math.tan(fov / 2 * RAD); }
  const r = frame.rotation || 0;
  return {
    eye: [frame.x, frame.y, gz + h], aim: [frame.x, frame.y, gz],
    // el arriba de la pantalla, en el mundo: el giro de la cámara del juego deshecho
    up: [-Math.sin(r), -Math.cos(r), 0], fovDeg: fov, game: true,
  };
}

const modes = {
  game: {
    start() {},
    update(ctx) { return gamePose(ctx.frame); },
  },
  follow: {
    start() {},
    update(ctx) {
      const F = CAM.follow, p = ctx.state.p, a = p.a || 0, c = Math.cos(a), s = Math.sin(a);
      const z = (ctx.state.zM ?? W.groundZAt(p.x, p.y));
      return {
        eye: [p.x - c * F.backM * ppm, p.y - s * F.backM * ppm, z + F.upM],
        aim: [p.x + c * F.lookAheadM * ppm, p.y + s * F.lookAheadM * ppm, z + 1],
        up: [0, 0, 1], fovDeg: F.fovDeg,
      };
    },
  },
  drone: {
    // `opts`: { plan } para el piloto automático (puntos en metros de mundo, `h` sobre el suelo), `targets()`
    // para lo que se mueve (la moto), o `input()` para las palancas; arranca donde esté la pose actual
    start(ctx, opts = {}, from = null) {
      const P = from || gamePose(ctx.frame);
      const dx = P.aim[0] - P.eye[0], dy = P.aim[1] - P.eye[1], dz = P.aim[2] - P.eye[2];
      const flat = Math.hypot(dx, dy) / ppm;
      this.drone = createDrone({
        x: P.eye[0] / ppm, y: P.eye[1] / ppm, z: P.eye[2],
        yaw: flat > 0.01 ? Math.atan2(dy, dx) : Math.atan2(P.up[1], P.up[0]),   // a plomo: hacia el arriba de la pantalla
        pitch: Math.atan2(dz, Math.max(0.01, flat)),
      });
      this.opts = opts;
      this.t0 = ctx.t;
    },
    update(ctx) {
      const d = this.drone, o = this.opts || {};
      if (!d) return gamePose(ctx.frame);
      const t = ctx.t - this.t0;
      const cmd = o.plan ? autopilot(d, o.plan, t, ground, o.targets ? o.targets() : {}) : (o.input ? o.input() : {});
      stepDrone(d, cmd, ctx.dt, ground);
      const c = Math.cos(d.yaw), s = Math.sin(d.yaw), cp = Math.cos(d.pitch), sp = Math.sin(d.pitch);
      const eye = [d.x * ppm, d.y * ppm, d.z];
      // el punto que mira, a 10 m a lo largo del eje del gimbal; a plomo, el arriba es hacia donde apunta
      return {
        eye, aim: [eye[0] + c * cp * 10 * ppm, eye[1] + s * cp * 10 * ppm, eye[2] + sp * 10],
        up: Math.abs(sp) > 0.995 ? [c, s, 0] : [0, 0, 1], fovDeg: (o.fovDeg ?? DRONE.fovDeg),
      };
    },
  },
};

/** Registra otro modo (un archivo y su fila de perillas en `effects.json → view3d.cameras`). */
export function defineCameraMode(id, mode) { modes[id] = mode; }

let active = "game", pending = null, last = null, transition = null;

/** Pide un modo: se aplica en el próximo cuadro, con un paso de `durationS` desde la pose de ahora. */
export function setCameraMode(id, opts = {}) {
  if (!modes[id]) return false;
  pending = { id, opts };
  return true;
}
export const cameraMode = () => (pending ? pending.id : active);

/**
 * Un cuadro del director: `ctx` = { frame, state, t (s), dt (s) }. Devuelve { pose, blend } — `blend` es
 * cuánto cubre la vista 3D (0 = el lienzo del juego, 1 = sólo 3D) — o null si la vista es la del juego.
 */
export function updateCameras(ctx) {
  if (pending) {
    const { id, opts } = pending;
    pending = null;
    const from = last || gamePose(ctx.frame);
    modes[id].start(ctx, opts, from);
    transition = id === active && !opts.restart ? null : {
      from, fromGame: !!from.game, toGame: id === "game", t0: ctx.t,
      durationS: opts.durationS ?? V.transition.durationS, crossfade: opts.crossfade ?? V.transition.crossfade,
    };
    active = id;
  }
  if (active === "game" && !transition) { last = null; return null; }
  let pose = modes[active].update(ctx), blend = 1;
  if (transition) {
    const T = transition, k = Math.min(1, (ctx.t - T.t0) / Math.max(1e-3, T.durationS)), e = smooth(k);
    const A = T.from, B = pose;
    pose = {
      eye: lerp3(A.eye, B.eye, e), aim: lerp3(A.aim, B.aim, e),
      up: lerp3(A.up, B.up, e), fovDeg: lerp(A.fovDeg, B.fovDeg, e),
      // cuánto de «cámara libre» tiene la pose (0 = la del juego): con eso se achica el vehículo de a poco
      free: T.fromGame ? e : T.toGame ? 1 - e : 1,
    };
    if (T.fromGame) blend = smooth(Math.min(1, k / T.crossfade));
    if (T.toGame) blend = Math.min(blend, 1 - smooth(Math.max(0, (k - (1 - T.crossfade)) / T.crossfade)));
    if (k >= 1) transition = null;
  }
  last = pose;
  if (active === "game" && !transition) { last = null; return { pose, blend: 0 }; }
  return { pose, blend };
}

/** El dron activo (para la lectura de velocidad y altura, y para las pruebas). */
export const activeDrone = () => (active === "drone" ? modes.drone.drone : null);
