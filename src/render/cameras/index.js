import { faroRoof, stairPose } from "../../game/faroWalk.js";
import { trampolineAt } from "../../game/faroPlay.js";
import { isleRoof } from "../../game/isleWalk.js";
import { deckRise } from "../../domain/feriaDeck.js";
import { villaTour } from "./villaTour.js";
import { RIDES, dirToWorld, toRide, toWorld } from "../../game/feriaVisit.js";
import FERIA from "../c2d/feriaAssets.json" with { type: "json" };
import { attractionContact } from "../../game/attractionContact.js";
import { gameEye } from "../camera.js";
import { coasterTrack } from "../../game/coasterTrack.js";
import { vaultView } from "../../domain/isleVault.js";
import { followRide } from "./rideFollow.js";
import { armOf, followArm, mixArm, poseOf, swapPose, turn } from "./rideCamera.js";
import { duration as lightDuration } from "../../domain/villaLights.js";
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
import FOOTBALL from "../../content/football.json" with { type: "json" };
import { shotPoint } from "../../game/shootout.js";
import EFFECTS from "../../assets/effects.json" with { type: "json" };
import { WORLD2D as W } from "../../world2d/index.js";
import { parkCameraClear, parkWalkFloor, walkerReachM, walkerTopM } from "../../game/parkWalk.js";
import { duskPose } from "../../game/nativityShow.js";
import { state as gameState } from "../../game/state.js";
import { tuning } from "../../game/tuning.js";
import { reliefAt } from "../centroRelief.js";
import { autopilot, createDrone, DRONE, stepDrone } from "../../game/drone.js";

const V = EFFECTS.view3d;
const CAM = V.cameras;
const MOUNT = CAM.mount;
const SHOT_CAMERA = FOOTBALL.penalties.world.camera;
const RAD = Math.PI / 180;
const ppm = W.PX_PER_M;
const ground = (xm, ym) => W.groundZAt(xm * ppm, ym * ppm);
const smooth = (k) => k * k * (3 - 2 * k);
const lerp = (a, b, k) => a + (b - a) * k;
const lerp3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

// ── LA ORIENTACIÓN SE MEZCLA GIRANDO, NO PROMEDIANDO VECTORES ────────────────────────────────────────────────
// Promediar el «arriba» de dos poses sirve mientras se parezcan: entre una cámara que mira al sur y la vista de
// arriba con el norte arriba los dos «arriba» son opuestos, su promedio pasa por cero a mitad del paso y la imagen
// salta media vuelta en un cuadro. Cada pose se vuelve una rotación (sus ejes: derecha, arriba, atrás, en metros) y
// el paso las mezcla con un slerp: la cámara GIRA de una a otra por el camino más corto
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
const unit3 = (a) => { const l = len3(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const metres = (p) => [p[0] / ppm, p[1] / ppm, p[2]];
function frameOf(pose) {
  const d = sub3(metres(pose.aim), metres(pose.eye)), f = unit3(d);
  let r = cross3(f, pose.up || [0, 0, 1]);
  if (len3(r) < 1e-6) r = cross3(f, Math.abs(f[2]) < 0.9 ? [0, 0, 1] : [0, -1, 0]);
  r = unit3(r);
  return { r, u: cross3(r, f), b: [-f[0], -f[1], -f[2]], dist: len3(d) };
}
function quatOf({ r, u, b }) {
  // la matriz de columnas r, u, b
  const [m00, m10, m20] = r, [m01, m11, m21] = u, [m02, m12, m22] = b, tr = m00 + m11 + m22;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; return [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]; }
  if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; return [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; return [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]; }
  const s = Math.sqrt(1 + m22 - m00 - m11) * 2; return [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s];
}
function slerp(a, b, k) {
  let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  if (dot < 0) { b = b.map((v) => -v); dot = -dot; }
  if (dot > 0.9995) { const q = a.map((v, i) => v + (b[i] - v) * k), l = Math.hypot(...q); return q.map((v) => v / l); }
  const th = Math.acos(dot), s = Math.sin(th), wa = Math.sin((1 - k) * th) / s, wb = Math.sin(k * th) / s;
  return a.map((v, i) => v * wa + b[i] * wb);
}
function axesOf([x, y, z, w]) {
  return {
    u: [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
    b: [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)],
  };
}
/** La pose a mitad de camino: el ojo en línea recta, la orientación girando (slerp), la apertura en línea recta. */
function blendPose(A, B, e) {
  const eye = lerp3(A.eye, B.eye, e), fa = frameOf(A), fb = frameOf(B);
  const { u, b } = axesOf(slerp(quatOf(fa), quatOf(fb), e)), dist = lerp(fa.dist, fb.dist, e), m = metres(eye);
  return {
    eye, aim: [(m[0] - b[0] * dist) * ppm, (m[1] - b[1] * dist) * ppm, m[2] - b[2] * dist],
    up: u, fovDeg: lerp(A.fovDeg, B.fovDeg, e),
  };
}

/** La pose equivalente a la vista del juego para el marco `frame` (`camera.js → beginCameraFrame`). */
export function gamePose(frame) {
  const gz = W.groundZAt(frame.x, frame.y);
  const { h, fov } = gameEye(frame);
  const r = frame.rotation || 0;
  return {
    eye: [frame.x, frame.y, gz + h], aim: [frame.x, frame.y, gz],
    // el arriba de la pantalla, en el mundo: el giro de la cámara del juego deshecho
    up: [-Math.sin(r), -Math.cos(r), 0], fovDeg: fov, game: true,
  };
}

// Del mapa al hombro y de vuelta. El eje vertical de la pantalla y el
// ojo se construyen juntos alrededor del punto de interés. Al cruzar ±π
// se conserva el sentido elegido al empezar, aunque la cámara se acomode.
export function doorPose(above, follow, focus, blend, walk) {
  const north = Math.atan2(above.up[1], above.up[0]);
  const [x, y, z] = sub3(metres(follow.aim), metres(follow.eye));
  const delta = Math.atan2(y, x) - north;
  const last = walk.doorTurn ?? 0;
  const turn = last + Math.atan2(Math.sin(delta - last), Math.cos(delta - last));
  walk.doorTurn = turn;
  const yaw = north + turn * blend;
  // Bajar primero y extender el brazo sólo hasta la distancia de paseo.
  // Girar con el radio de la vista aérea barría varias cuadras de lado.
  const arm = Math.hypot(x, y) * blend;
  const height = lerp(-z, above.eye[2] - above.aim[2], (1 - blend) ** 3);
  const pitch = Math.atan2(height, arm);
  const c = Math.cos(yaw), s = Math.sin(yaw), h = Math.sin(pitch);
  const settle = smooth(Math.max(0, (blend - .55) / .45));
  const aim = lerp3(lerp3(above.aim, focus, smooth(Math.min(1, blend / .32))), follow.aim, settle);
  return {
    eye: [aim[0] - c * arm * ppm, aim[1] - s * arm * ppm, aim[2] + height],
    aim, up: [c * h, s * h, Math.cos(pitch)], fovDeg: lerp(above.fovDeg, follow.fovDeg, blend),
  };
}

/**
 * Cámara de juego detrás del peatón, con la misma interpolación que el director (`effects.json → view3d.cameras.walk`).
 *
 * NO VA PEGADA. El ojo sigue con un resorte de amortiguación crítica y la distancia de choque se suaviza (se acerca
 * rápido, se aleja despacio): antes iba clavado al peatón y la distancia saltaba de a 0,42 m. La distancia sale del
 * ajuste «Zoom de la cámara» y del pellizco de la partida (`state.walkZoom`). El estado del resorte vive en `walk.cam`.
 */
export function parkWalkPose(frame, walk, reducedMotion, dt = 1 / 60) {
  const view = walkPose(frame, walk, reducedMotion, dt);
  if (walk.lift) {
    // Seguir la misma vuelta del caracol. La cuerda entre la cámara y
    // la silla no cruza el tronco, ni atraviesa el piso de la casa.
    const { x, y } = walk.actor, { L, radial, up, focus } = walk.lift;
    if (focus > 0) {
      const z = walk.faroZ ?? walk.isleZ;
      const { radius } = L.deck, tower = L.hall === "faro";
      const eyeR = tower ? 2.14 : 2.42, arc = tower ? 0.98 : 1.13;
      const back = radial + (up ? -arc : arc);
      const dx = eyeR * Math.cos(back) - radius * Math.cos(radial);
      const dy = eyeR * Math.sin(back) - radius * Math.sin(radial);
      // Con movimiento reducido el norte queda fijo en la vista cenital.
      const follow = reducedMotion
        ? { eye: [x, y, z + (tower ? 3.8 : 4.8)], aim: [x, y, z], up: [0, -1, 0], fovDeg: 62 }
        : { eye: [x + dx * ppm, y + dy * ppm, z + (tower ? 3.14 : 3.35)],
          aim: [x, y, z + (tower ? 1.98 : 1.72)], up: [0, 0, 1], fovDeg: 90 };
      view.pose = focus === 1 ? follow : blendPose(view.pose, follow, focus);
    }
  }
  walk.eyeInside = eyeInside(walk, view.pose.eye);
  return view;
}
// EL OJO ADENTRO DE UNO: entrando a tus ojos en un juego, o contra una pared, la cámara cruza tu cabeza. Ahí tu personaje no se
// dibuja (`entities.js → drawParkWalk`): si no, se le ve por dentro. Se mide con SU cuerpo: gordo, alto o con afro llega más lejos.
function eyeInside(walk, eye) {
  const trip = walk.visit; if (trip?.drive || walk.play || walk.phase !== "walking") return false;
  const F = trip?.feria && trip.rider && trip.seatFrame, { x, y } = walk.actor, up = F ? dirToWorld(trip.ride, F.up) : [0, 0, 1];
  const o = F ? toWorld(trip.ride, F.p) : [x, y, W.groundZAt(x, y) + reliefAt(x, y) + deckRise(x, y) + (walk.footHeightM || 0)], d = [(eye[0] - o[0]) / ppm, (eye[1] - o[1]) / ppm, eye[2] - o[2]];
  const r = walkerReachM(), h = Math.max(0, Math.min(walkerTopM() - r, d[0] * up[0] + d[1] * up[1] + d[2] * up[2]));
  return Math.hypot(d[0] - up[0] * h, d[1] - up[1] * h, d[2] - up[2] * h) < r + 0.12;
}
function walkPose(frame, walk, reducedMotion, dt) {
  const trip = walk.visit, mounted = trip && (trip.feria || (trip.ride && trip.center && !reducedMotion));
  const view = walkerPose(frame, walk, reducedMotion, dt);
  if (!mounted) {
    // al bajarse, la cámara vuelve a ser de quien camina sin saltar
    const H = walk.handoff;
    if (!H) return view;
    H.k += dt / MOUNT.handoffS;
    if (H.k >= 1 || walk.photo || reducedMotion) { walk.handoff = null; return view; }
    followArm(H.arm, personArm(walk, H.arm.yaw), dt, MOUNT);
    return { blend: 1, pose: poseOf(mixArm(H.arm, armOf(view.pose, ppm, H.arm.dist), smooth(H.k)), ppm) };
  }
  walk.handoff = null;
  trip.fixed = reducedMotion;
  trip.turns ??= { seat: {}, out: {} };
  trip.cam ??= { ...armOf(view.pose, ppm, MOUNT.backM), v: 0 };
  const pose = trip.feria ? feriaPose(walk, trip, dt) : carouselPose(walk, trip, dt);
  // Conservar el ojo seguro del vagón y girar sólo la mira. Se respeta la
  // vista elegida (a bordo o desde afuera) y su orientación al salir.
  if (!reducedMotion && trip.kind === "iriria" && trip.seatFrame) {
    const { V } = trip.ride, H = V.isle.hollow;
    const k = vaultView(H, coasterTrack(V), trip.M.s - (trip.seat + 1) * V.coaster.gapM);
    if (k === 0 || k === 1) trip.turns.vault = null;
    if (k > 0) {
      const aim = toWorld(trip.ride, [...H.at, H.floorM + H.highM * 0.58]);
      const vault = { eye: pose.eye, aim, up: [0, 0, 1], fovDeg: 92 };
      // Con los dos brazos a cero se gira en el ojo del pasajero. Recordar
      // el lado del giro si la curva o el dedo nos hacen cruzar los 180°.
      if (k === 1) return { blend: 1, pose: { ...vault, free: 1 } };
      const arm = mixArm(armOf(pose, ppm, 0), armOf(vault, ppm, 0), k, trip.turns.vault ??= {});
      return { blend: 1, pose: poseOf(arm, ppm) };
    }
  }
  return { blend: 1, pose };
}
/** El brazo detrás de la persona, mirando hacia `yaw`. */
function personArm(walk, yaw, back = MOUNT.backM / Math.max(0.7, Math.min(1.5, gameState.walkZoom || 1))) {
  const { x, y } = walk.actor, feet = W.groundZAt(x, y) + reliefAt(x, y) + deckRise(x, y) + (walk.footHeightM || 0);
  return { p: [x / ppm, y / ppm, feet + MOUNT.pivotM], yaw, pitch: -MOUNT.downDeg * RAD, dist: back, fov: MOUNT.fovDeg, up: [0, 0, 1] };
}
// EL LETRERO DEL PORTÓN está a la altura del ojo de quien va por la plataforma: cerca de uno, la cámara pasa por debajo.
const clamp01 = (k) => Math.max(0, Math.min(1, k));
function underSign(trip, arm) {
  if (trip.stage !== "enter" && trip.stage !== "away") return arm;
  const G = trip.gates[trip.stage === "enter" ? "in" : "out"], [gx, gy, gz] = toWorld(trip.ride, [...G.p, (trip.ride.V.standZ || 0) + (G === trip.gates.out && trip.ride.V.gates.outZ || 0)]), flat = Math.cos(arm.pitch) * arm.dist;
  const d = Math.hypot(arm.p[0] - Math.cos(arm.yaw) * flat - gx / ppm, arm.p[1] - Math.sin(arm.yaw) * flat - gy / ppm);
  const k = smooth(clamp01((MOUNT.signM[0] - d) / (MOUNT.signM[0] - MOUNT.signM[1]))), top = gz + RIDES.gate.heightM - RIDES.gate.boardM - MOUNT.signGapM;
  const over = arm.p[2] - Math.sin(arm.pitch) * arm.dist - top;
  return k > 0 && over > 0 ? { ...arm, pitch: Math.asin(Math.max(-0.7, Math.min(0.7, (arm.p[2] - top - over * (1 - k)) / arm.dist))) } : arm;
}
// hacia dónde queda el punto del camino que uno va a pisar en `aheadM` metros; null si ya casi llega
function headingAhead({ ride, path, leg }, actor) {
  let left = MOUNT.aheadM, p = toRide(ride, actor); const from = p;
  for (let i = leg.step; i < path.length && left > 0; i++) { const d = Math.hypot(path[i][0] - p[0], path[i][1] - p[1]), k = d > left ? left / d : 1; p = [p[0] + (path[i][0] - p[0]) * k, p[1] + (path[i][1] - p[1]) * k]; left -= d; }
  return Math.hypot(p[0] - from[0], p[1] - from[1]) < 0.9 ? null : Math.atan2(p[1] - from[1], p[0] - from[0]) + ride.rot;
}
// UN JUEGO DE LA FERIA (`game/feriaVisit.js`): detrás de uno hasta la plataforma, de frente al sentarse, y a los ojos de
// quien va sentado, que se ladean y se voltean con el juego. Con movimiento reducido, sólo de afuera.
function feriaPose(walk, trip, dt) {
  const { ride, stage } = trip, R = ride.V.ride, actor = walk.actor, leaving = stage === "leave";
  let want;
  // esperando el turno, la cámara es de quien juega: gira alrededor de uno con el dedo
  if (stage === "walk" && trip.there) { want = personArm(walk, actor.ang + MOUNT.sideDeg * RAD + trip.wait.yaw); want.pitch = Math.max(-1.2, Math.min(0.2, want.pitch - trip.wait.pitch)); }
  else if (stage === "enter" || stage === "walk") want = personArm(walk, actor.ang + MOUNT.sideDeg * RAD * (stage === "walk" ? 1 : 0.4));
  else if (stage === "away" || (leaving && trip.k < MOUNT.offK)) {   // (ya casi de pie, se va acomodando: si no, se quedaba quieta y arrancaba de golpe)
    // de cara al tramo que sigue y no a cada paso: en las esquinas del camino la cámara iba y venía
    const ahead = (trip.heading = headingAhead(trip, actor) ?? trip.heading ?? actor.ang);
    // DETRÁS DE UNO: el brazo se alarga con lo que ya se alejó del juego, para no quedar metido en él, y bajando gradas el ojo va
    // por encima de las que dejó atrás
    const E = trip.exit, back = MOUNT.backM / Math.max(0.7, Math.min(1.5, gameState.walkZoom || 1)), last = E.at;
    E.goneM = (E.goneM || 0) + (last ? Math.hypot(actor.x - last[0], actor.y - last[1]) / ppm : 0); E.at = [actor.x, actor.y];
    want = personArm(walk, ahead, Math.min(back, MOUNT.closeM + E.goneM * 0.4));
    const T = (E.tread ??= []); T.push([E.goneM, want.p[2]]); while (T[0][0] < E.goneM - want.dist - 0.5) T.shift();
    const over = Math.max(...T.map((q) => q[1])) - want.p[2]; if (over > 0.1) want.pitch = -Math.asin(Math.min(0.85, (over + 0.7) / want.dist));
  }
  else {
    // el ojo se queda en la plataforma, por donde uno llegó (o por donde va a salir), y se corre un poco hacia la cara de
    // quien va sentado: se le ve de frente al sentarse y al pararse
    const F = trip.seatFrame, f = F && dirToWorld(ride, F.f), max = MOUNT.frontDeg * RAD, look = trip.facing + (leaving ? Math.PI : 0);
    want = personArm(walk, look + Math.max(-max, Math.min(max, f ? turn(look, Math.atan2(f[1], f[0]) + Math.PI) : 0)), MOUNT.closeM);
    if (leaving && trip.inside > 0.95) trip.cam = { ...want, v: 0 };
  }
  if (R.walkDownDeg && (stage === "enter" || stage === "away")) {
    const u = toRide(ride, actor)[1], edge = ride.V.landing.edgeM;   // adentro del casco, desde arriba: de frente, el ojo se metía entre las bancas
    want.pitch = -(MOUNT.downDeg + (R.walkDownDeg - MOUNT.downDeg) * smooth(clamp01((edge + 0.9 - Math.abs(u)) / 1.2))) * RAD;
  }
  let arm = followArm(trip.cam, want, dt, MOUNT);
  if (leaving || stage === "away") {
    // saliendo, la cámara es de quien juega: el dedo la gira de una vez, y al rato de soltarla vuelve detrás de uno
    const E = trip.exit; E.idleS += dt;
    if (E.idleS > RIDES.trail.lookS) { const k = Math.exp(-dt * RIDES.trail.turnK); E.yaw = turn(0, E.yaw) * k; E.pitch *= k; }
    arm = { ...arm, yaw: arm.yaw + E.yaw, pitch: Math.max(-1.2, Math.min(0.35, arm.pitch - E.pitch)) };
    const low = arm.p[2] - MOUNT.pivotM + 0.35, z = arm.p[2] - Math.sin(arm.pitch) * arm.dist; if (z < low) arm.pitch = Math.asin((arm.p[2] - low) / arm.dist);   // (mirando hacia arriba, no baja del piso)
    trip.shown = arm;
  }
  arm = underSign(trip, arm);
  if (trip.out > 0 && !trip.fixed && trip.seatFrame) {
    // en tercera persona, con quien se montó
    const q = followRide({ V: ride.V, M: trip.M, seat: trip.seat, F: trip.seatFrame, orbit: trip.orbit, zoom: 1 / Math.max(0.7, Math.min(1.5, gameState.walkZoom || 1)), dt, mem: (trip.follow ??= {}),
      clear: (p) => { const [x, y] = toWorld(ride, p); return !(W.ATTRACTIONS || []).some((B) => B !== ride.A && (FERIA[B.kind]?.view3d?.topM || 0) > p[2] - 1 && attractionContact(B, { x, y }, ppm * 0.6, ppm)); } });
    const seen = { eye: toWorld(ride, q.eye), aim: toWorld(ride, q.aim), up: dirToWorld(ride, q.up), fovDeg: q.fovDeg };
    // de los ojos a verse montado, o al revés: derecho de una a la otra, sin pasar por la plataforma
    if (trip.inside > 0) {
      const F = trip.seatFrame, feet = toWorld(ride, F.p), mid = swapPose(seatPose(walk, trip, dt), seen, smooth(trip.out / (trip.out + trip.inside)), { p: feet, f: dirToWorld(ride, F.f), s: dirToWorld(ride, F.s), up: dirToWorld(ride, F.up) }, ppm, (trip.turns.swap ??= {})), all = Math.min(1, trip.out + trip.inside);
      if (all >= 0.999) return mid;
      return { ...blendPose(poseOf(arm, ppm), mid, smooth(all)), free: 1 };
    }
    if (trip.turns.swap) trip.turns.swap.d = null;
    if (trip.out >= 1) return { ...seen, free: 1 };
    if (seen.up[2] < 0.35) return { ...blendPose(poseOf(arm, ppm), seen, smooth(trip.out)), free: 1 };
    const out = armOf(seen, ppm);
    arm = mixArm(arm, out, smooth(trip.out), trip.turns.out);
  } else if (trip.out > 0) {
    const [cx, cy, cz] = toWorld(ride, [0, 0, 0]), el = Math.atan2(R.viewUpM * MOUNT.outUpK - R.aimM * 0.6, R.viewM) + trip.orbit.pitch;
    const out = { p: [cx / ppm, cy / ppm, cz + R.aimM], yaw: trip.away + trip.orbit.yaw + Math.PI, pitch: -el, dist: R.viewM / (gameState.walkZoom || 1), fov: RIDES.outFovDeg, up: [0, 0, 1] };
    const low = cz + 1.2 - out.p[2]; if (Math.sin(el) * out.dist < low) out.pitch = -Math.asin(low / out.dist);
    arm = mixArm(arm, out, smooth(trip.out), trip.turns.out);
  }
  const inside = smooth(trip.inside);
  if (!(inside > 0) || !trip.seatFrame) { trip.turns.seat.d = null; return poseOf(arm, ppm); }
  const seat = seatPose(walk, trip, dt);
  if (inside >= 1) return { ...seat, free: 1 };
  // de cabeza no hay brazo que valga: ahí se gira derecho a donde mira
  if (seat.up[2] < 0.35) return { ...blendPose(poseOf(arm, ppm), seat, inside), free: 1 };
  return poseOf(mixArm(arm, armOf(seat, ppm, 0), inside, trip.turns.seat), ppm);
}
function seatPose(walk, trip, dt) {
  const { ride } = trip, actor = walk.actor, S = RIDES.seat, L = trip.look;
  const F = trip.seatFrame, f = dirToWorld(ride, F.f), up = dirToWorld(ride, F.up), side = dirToWorld(ride, F.s), feet = toWorld(ride, F.p);
  if (trip.drive) {
    const C = RIDES.chase, a = Math.atan2(f[1], f[0]) + L.yaw, z = feet[2];
    trip.chase = trip.chase === undefined ? a : trip.chase + turn(trip.chase, a) * (1 - Math.exp(-dt * 5));
    return { eye: [actor.x - Math.cos(trip.chase) * C.backM * ppm, actor.y - Math.sin(trip.chase) * C.backM * ppm, z + C.upM], aim: [actor.x + Math.cos(trip.chase) * 2.5 * ppm, actor.y + Math.sin(trip.chase) * 2.5 * ppm, z + 1.1], up: [0, 0, 1], fovDeg: C.fovDeg };
  }
  const at = (x, z) => [0, 1, 2].map((i) => feet[i] + (f[i] * x + up[i] * z) * (i < 2 ? ppm : 1)), cl = Math.cos(L.pitch);
  const eye = at(S.aheadM, S.eyeM + (ride.V.ride.eyeUpM || 0)), d = [0, 1, 2].map((i) => (f[i] * Math.cos(L.yaw) + side[i] * Math.sin(L.yaw)) * cl + up[i] * (Math.sin(L.pitch) - S.downM / 6));
  return { eye, aim: [eye[0] + d[0] * 6 * ppm, eye[1] + d[1] * 6 * ppm, eye[2] + d[2] * 6], up, fovDeg: S.fovDeg };
}
// EL CARRUSEL DE LA VILLA: detrás de quien sube; montado, la cámara gira por fuera del alero mirando la montura, a su
// altura; y al bajar se le ve de frente, viniendo.
function carouselPose(walk, trip, dt) {
  const arm = followArm(trip.cam, personArm(walk, trip.outward + Math.PI), dt, MOUNT);   // siempre desde afuera hacia el plato
  const yaw = trip.outward + 0.23, radius = trip.center.widthM / 2 + 3.12, cx = trip.center.x / ppm, cy = trip.center.y / ppm;
  const seat = armOf({ eye: [(cx + Math.cos(yaw) * radius) * ppm, (cy + Math.sin(yaw) * radius) * ppm, trip.base + 3.02], aim: [trip.center.x, trip.center.y, trip.base + 2.59], fovDeg: 58 }, ppm, MOUNT.backM);
  trip.inside = Math.max(0, Math.min(1, (trip.inside || 0) + (trip.boarding < 0.4 ? dt : -dt) / MOUNT.insideS));
  // montado, el brazo de caminar espera ya donde se le va a ver bajar
  if (trip.inside >= 1) Object.assign(trip.cam, seat, { v: 0 });
  const pose = poseOf(mixArm(arm, seat, smooth(trip.inside), trip.turns.seat), ppm);
  // dónde quedó el ojo, para esconder sólo lo que se le mete adelante (`rideSight.js`)
  trip.eye = { x: pose.eye[0], y: pose.eye[1] };
  return pose;
}
function walkerPose(frame, walk, reducedMotion, dt = 1 / 60) {
  const C = CAM.walk, actor = walk.actor, a = walk.cameraFacing, c = Math.cos(a), s = Math.sin(a);
  const walking = walk.phase === "walking";
  const height = W.groundZAt(actor.x, actor.y) + reliefAt(actor.x, actor.y) + deckRise(actor.x, actor.y)
    + (walking ? walk.footHeightM : 0);
  const trip = walk.visit;
  const dusk = duskPose(walk);
  if (dusk) return { blend: 1, pose: dusk };
  if (walk.greeting && walk.host) {
    // Primer plano de la guía. La franja inferior queda para el diálogo.
    const { x, y, ang, z = W.groundZAt(x, y) } = walk.host;
    const back = 5.1 * ppm;
    return { blend: 1, pose: {
      eye: [x + Math.cos(ang) * back, y + Math.sin(ang) * back, z + 2.35],
      aim: [x, y, z + 1.05], up: [0, 0, 1], fovDeg: 51, free: 1,
    } };
  }
  // Con movimiento reducido, dos encuadres fijos. Al soltar la cuerda se ve el parque entero.
  if (walk.lights?.view && !walk.photo && !trip) {
    const show = walk.lights, t = (gameState.villaClock || 0) - show.start;
    if (t >= 0 && t < lightDuration) {
      const level = (x,y) => W.groundZAt(x,y) + reliefAt(x,y);
      if (reducedMotion && walk.bellPull) return { blend: 1, pose: villaTour(show, 0, ppm, level) };
      return { blend: 1, pose: villaTour(show, t, ppm, level, reducedMotion) };
    }
  }
  if (reducedMotion && trip?.ride && trip.center) {
    // Movimiento reducido: un encuadre fijo por fuera del alero, a la altura de las monturas.
    const yaw = trip.center.angle - Math.PI / 2, radius = (trip.center.widthM / 2 + 9.4) * ppm;
    trip.eye = { x: trip.center.x + Math.cos(yaw) * radius, y: trip.center.y + Math.sin(yaw) * radius };
    return { blend: 1, pose: { eye: [trip.eye.x, trip.eye.y, trip.base + 4.4], aim: [trip.center.x, trip.center.y, trip.base + 3.4], up: [0, 0, 1], fovDeg: 58, free: 1 } };
  }
  if (trip && !trip.ride && !trip.feria && trip.outward != null) {
    const a = trip.outward - 1.16;
    return { blend: 1, pose: {
      eye: [actor.x + Math.cos(a) * 3.4 * ppm, actor.y + Math.sin(a) * 3.4 * ppm, height + 2.1],
      aim: [actor.x - Math.cos(trip.outward) * 0.5 * ppm, actor.y - Math.sin(trip.outward) * 0.5 * ppm, height + 1.36],
      up: [0, 0, 1], fovDeg: 47, free: 1,
    } };
  }
  // EN EL TRAMPOLÍN el ojo va por fuera de la red, sin buscar paredes (los que brincan al lado lo pegaban a la espalda), y mira entre la lona y quien brinca
  if (walking && walk.play?.kind === "jump" && !walk.play.out && !walk.photo && walk.play.body) {
    const J = CAM.jump, T = trampolineAt(), ground = W.groundZAt(T.x, T.y), B = walk.play.body, high = Math.max(0, B.z), r = (J.backM / (gameState.walkZoom || 1) + high * J.backPerM) * ppm, k = 1 - Math.exp(-Math.min(0.05, dt) * J.rate);
    const v = (walk.play.eye ??= { z: 0, x: 0, y: 0 }); v.z += (high - v.z) * k; v.x += ((actor.x - T.x) * J.followK - v.x) * k; v.y += ((actor.y - T.y) * J.followK - v.y) * k;
    return { blend: 1, pose: { eye: [T.x + v.x - c * r, T.y + v.y - s * r, ground + J.eyeM + v.z * J.eyeK + Math.sin(walk.cameraPitch) * J.tiltM], aim: [T.x + v.x, T.y + v.y, ground + J.aimM + v.z * J.aimK], up: [0, 0, 1], fovDeg: J.fovDeg, free: 1 } };
  }
  // de los pies al pelo ocupa a lo sumo `fillK` del alto de la pantalla; sólo el pellizco acerca más que eso
  const topM = walkerTopM(), fitM = topM / 2 / Math.tan(C.fovDeg * C.fillK * RAD / 2);
  const wantM = Math.min(C.maxDistM, Math.max(C.minDistM, walkerReachM() + 0.9, Math.max(fitM, C.backM / (tuning.zoom || 1)) / (gameState.walkZoom || 1)));
  const stairs = walking && stairPose(walk, topM, gameState.walkZoom || 1);
  if (stairs) {
    // En ambos descansillos el resorte parte del último ojo del caracol.
    const [x, y, z] = stairs.eye;
    walk.cam = { x, y, z, vx: 0, vy: 0, dist: Math.hypot(x - actor.x, y - actor.y), fov: stairs.fovDeg };
    return { blend: 1, pose: stairs };
  }
  const transitionRoom = walking ? 0 : Math.sin(Math.PI * walk.progress);
  const back = (wantM + 2 * transitionRoom) * Math.cos(walk.cameraPitch) * ppm;
  let limit = back;
  // adentro de una cueva el brazo se encoge, y el ojo sube o baja con lo que de verdad mide: si no, se pegaba al techo
  const roofOver = (x, y) => isleRoof(x, y, height) ?? faroRoof(x, y, height);
  const covered = roofOver(actor.x, actor.y) !== null, armM = covered && walk.cam ? Math.min(wantM, Math.max(1.2, walk.cam.dist / ppm)) : wantM;
  const tilt = Math.sin(walk.cameraPitch), wantZ = height + C.eyeUpM + tilt * armM
    // donde no cabe el brazo, el ojo sube por encima del hombro en vez de meterse en la persona
    + Math.max(0, 1 - (covered ? armM : walk.cam ? Math.min(wantM, walk.cam.dist / ppm) : wantM) / Math.min(C.shoulderM, wantM)) * (C.shoulderUpM + Math.max(0, topM - 2.8));
  for (let step = C.probeStepM * ppm; step < back; step += C.probeStepM * ppm) {
    if (!parkCameraClear(actor.x - c * step, actor.y - s * step, wantZ)) { limit = Math.max(0, step - C.clearM * ppm); break; }
  }
  const k = Math.min(0.05, Math.max(0, dt));
  let cam = walk.cam;
  if (!cam || reducedMotion) {
    cam = walk.cam = { dist: limit, x: actor.x - c * limit, y: actor.y - s * limit, vx: 0, vy: 0, z: null, fov: C.fovDeg };
  }
  // la distancia de choque: se acerca rápido (que no se meta en la pared) y se aleja despacio (que no salte)
  cam.dist += (limit - cam.dist) * (1 - Math.exp(-k * (limit < cam.dist ? C.distInRate : C.distOutRate)));
  // el ojo, con un resorte de amortiguación crítica hacia donde le toca estar
  const tx = actor.x - c * cam.dist, ty = actor.y - s * cam.dist, w = C.eyeOmega;
  cam.vx += (w * w * (tx - cam.x) - 2 * w * cam.vx) * k;
  cam.vy += (w * w * (ty - cam.y) - 2 * w * cam.vy) * k;
  cam.x += cam.vx * k; cam.y += cam.vy * k;
  // …pero nunca más lejos de lo que el choque deja: el resorte no puede meter el ojo en la pared
  const ox = cam.x - actor.x, oy = cam.y - actor.y, od = Math.hypot(ox, oy);
  if (od > cam.dist + 0.01 && od > 0) { cam.x = actor.x + ox / od * cam.dist; cam.y = actor.y + oy / od * cam.dist; }
  // adentro de un túnel o del cerro, el ojo no pasa del techo
  const roof = roofOver(cam.x, cam.y);
  // …y el suelo del cerro, que ahí queda por encima, no lo empuja contra la bóveda
  const floor = parkWalkFloor(cam.x, cam.y) + 0.62;
  const eyeZ = Math.min(roof === null ? Infinity : roof - 0.45, Math.max(roof === null ? floor : Math.min(floor, height + C.coverUpM), wantZ));
  cam.z = cam.z === null ? eyeZ : cam.z + (eyeZ - cam.z) * (1 - Math.exp(-k * C.floorRate));
  cam.fov += (C.fovDeg + (walk.running ? C.runFovDeg : 0) - cam.fov) * (1 - Math.exp(-k * 4));
  const local = walk.progress;
  const blend = reducedMotion ? (walk.phase === "boarding" ? 0 : 1) : local * local * (3 - 2 * local);
  // mira a la mitad de la persona, vista desde el ojo: tanto aire bajo los pies como sobre el pelo. Alzar la mirada la baja
  const awayM = Math.max(1.6, cam.dist / ppm), upM = cam.z - height, middle = (Math.atan2(topM - upM, awayM) - Math.atan2(upM, awayM)) / 2;
  const aimUpM = upM + Math.tan(middle) * (awayM + C.aimAheadM) + Math.max(0, Math.sin(C.levelPitch) - tilt) * C.lookUpM;
  const follow = {
    eye: [cam.x, cam.y, cam.z],
    aim: [actor.x + c * ppm * C.aimAheadM, actor.y + s * ppm * C.aimAheadM, height + aimUpM],
    up: [0, 0, 1], fovDeg: cam.fov,
  };
  if (walk.photo?.subject) {
    follow.aim = [actor.x, actor.y, height + (gameState.player?.avatar?.wheelchair?.enabled ? 1.08 : 1.55)];
    return { blend: 1, pose: { ...follow, free: 1 } };
  }
  if (walk.direct && walk.intro) {
    // el lugar entero desde arriba, quieto `holdS`, y de ahí a la persona (`effects.json → cameras.entrance`)
    const I = walk.intro, progress = smooth(Math.max(0, Math.min(1, (I.elapsed - I.holdS) / (I.duration - I.holdS))));
    const x = actor.x + (I.offM?.[0] || 0) * ppm, y = actor.y + (I.offM?.[1] || 0) * ppm;
    const overhead = { eye: [x, y, height + I.heightM], aim: [x, y, height], up: [0, 1, 0], fovDeg: I.fovDeg };
    return { blend: 1, pose: { ...blendPose(overhead, follow, progress), free: 1 } };
  }
  if (walking) return { pose: { ...follow, free: 1 }, blend: 1 };
  const { p, veh, zM } = gameState;
  const focus = [(p.x + actor.x) / 2, (p.y + actor.y) / 2, (zM ?? 0) + (veh.heightM || 1.6) * .5];
  const pose = doorPose(gamePose(frame), follow, focus, blend, walk);
  // El asiento ya está a escala de paseo antes de separar al conductor.
  return { pose: { ...pose, free: blend, vehicleReal: smooth(Math.min(1, local / .2)) }, blend };
}

/**
 * LA CÁMARA DE LOS PENALES (`game/shootout.js`): baja de la vista del juego a detrás del que tira, como la del parque, y
 * entre un turno y el otro gira hasta quedar detrás del portero. El encuadre es `football.json → penalties.world.camera`;
 * la apertura se abre en una pantalla angosta para que el arco quepa entero.
 */
export function shootoutPose(frame, shoot, reducedMotion) {
  const { G } = shoot, level = W.groundZAt(G.F.cx, G.F.cy), aspect = frame.viewportWidth / frame.viewportHeight;
  const place = ({ eye, aim, spanM }) => {
    // metros de verdad sobre la cancha: a lo ancho, alto, desde el arco
    const at = ([x, h, z]) => { const [wx, wy] = shotPoint(shoot, x / shoot.kx, 0, z / shoot.kz); return [wx, wy, level + h]; };
    const far = Math.hypot(eye[2] - aim[2], eye[0] - aim[0]);
    return { eye: at(eye), aim: at(aim), up: [0, 0, 1], fovDeg: Math.max(34, Math.min(76, 2 * Math.atan(spanM / 2 / far / aspect) / RAD)) };
  };
  const C = SHOT_CAMERA, view = smooth(shoot.view), low = view === 0 ? place(C.shoot) : view === 1 ? place(C.keep) : blendPose(place(C.shoot), place(C.keep), view);
  // a media vuelta la cámara sube, o pasaría a través del arco y de quien tira
  if (view > 0 && view < 1) { const lift = Math.sin(view * Math.PI) * C.swingM; low.eye[2] += lift; low.aim[2] += lift * 0.25; }
  // detrás del portero el ojo queda sobre la gradería: se corta lo que hay antes del arco (y nunca el suelo que se ve abajo)
  if (view > 0.5) {
    const { b, dist } = frameOf(low), half = low.fovDeg / 2 * RAD, down = Math.asin(b[2]) + half, H = low.eye[2] - level;
    low.nearM = (view - 0.5) * 2 * Math.min(-C.keep.eye[2] - C.keep.clipM, down > 0 ? H / Math.sin(down) * Math.cos(half) * 0.98 : dist);
  }
  const blend = reducedMotion ? +(shoot.progress > 0) : smooth(shoot.progress);
  shoot.pose = blend === 1 ? low : blendPose(gamePose(frame), low, blend);
  shoot.aspect = aspect;
  return { pose: { ...shoot.pose, free: blend }, blend };
}
// el rayo de un punto de la pantalla (−1…1, arriba positivo), en metros. El mundo cuenta `y` hacia abajo, así que la
// derecha de la pantalla es −r
function rayOf(shoot, nx, ny) {
  const { r, u, b } = frameOf(shoot.pose), t = Math.tan(shoot.pose.fovDeg / 2 * RAD);
  return { eye: metres(shoot.pose.eye), d: [0, 1, 2].map((i) => -b[i] - r[i] * nx * t * shoot.aspect + u[i] * ny * t) };
}
// LA RESORTERA vive en el piso, alrededor de quien tira: `side` metros a su derecha y `back` hacia la cámara
/** De la resortera a la pantalla (−1…1); null si queda detrás del ojo. */
export function slingToScreen(shoot, side, back) {
  if (!shoot.pose) return null;
  const { G, end, shooter } = shoot, { r, u, b } = frameOf(shoot.pose), t = Math.tan(shoot.pose.fovDeg / 2 * RAD), eye = metres(shoot.pose.eye);
  const p = [shooter.x / ppm + end * (-side * G.sa - back * G.ca), shooter.y / ppm + end * (side * G.ca - back * G.sa), W.groundZAt(G.F.cx, G.F.cy) + 0.05];
  const v = p.map((q, i) => q - eye[i]), dot = (a) => a[0] * v[0] + a[1] * v[1] + a[2] * v[2], z = -dot(b);
  return z > 0.1 ? [-dot(r) / z / t / shoot.aspect, dot(u) / z / t] : null;
}
/** Hacia dónde cae en el piso «derecho para abajo» de la pantalla desde los pies (radianes desde `back`): la cámara no
 *  está justo detrás de quien tira, y la flecha y el jalón al centro van derechos para quien mira. */
export function slingDown(shoot) {
  const foot = slingToScreen(shoot, 0, 0), p = foot && pickSling(shoot, foot[0], foot[1] - 0.3);
  return p ? Math.atan2(p.side, p.back) : 0;
}
/** …y de la pantalla a la resortera; null si apunta por encima del horizonte. */
export function pickSling(shoot, nx, ny) {
  if (!shoot.pose) return null;
  const { eye, d } = rayOf(shoot, nx, ny), { G, end, shooter } = shoot, k = (W.groundZAt(G.F.cx, G.F.cy) + 0.05 - eye[2]) / d[2];
  if (!(k > 0)) return null;
  const x = eye[0] + d[0] * k - shooter.x / ppm, y = eye[1] + d[1] * k - shooter.y / ppm;
  return { side: end * (y * G.ca - x * G.sa), back: -end * (x * G.ca + y * G.sa) };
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
    // `opts.start` (una pose): dónde arranca el dron si no es la pose de la que se viene — con el mundo en 3D la vista
    // del juego mira desde muy alto, y bajar de ahí a la velocidad del dron tomaría veinte segundos: el aparato
    // arranca más abajo y el paso del director (`durationS`) lleva la cámara de una pose a la otra
    start(ctx, opts = {}, from = null) {
      const P = opts.start || from || gamePose(ctx.frame);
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
    pose = {
      ...blendPose(T.from, pose, e),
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
