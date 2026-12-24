// EL REEL DE LA FERIA — un dron de verdad (`src/game/drone.js`) volando entre los juegos, toma por toma.
//
// Cada toma es un PLAN DE VUELO: puntos `{ b, at: [este, sur, alto], look: [juego, este, sur, alto] }` en METROS desde el juego
// que nombra (`ref`), con el tiempo en COMPASES (`b`) del set de DJ Urtech. Los lugares se le preguntan al mundo.
// Cada toma suena con su canción (`song`, desde el compás `from`), y los cortes caen en el uno: de aquí sale también el
// plan de la mezcla (`plan`), que es lo que `tools/render-dj.mjs` toca.
import { tuning } from "/src/game/tuning.js";
import { WORLD2D as W } from "/src/world2d/index.js";
import { state } from "/src/game/state.js";
import { setupCanvas } from "/src/render/canvas2d.js";
import { setupPerspective } from "/src/render/three/index.js";
import { beginCameraFrame } from "/src/render/camera.js";
import { beginLightFrame } from "/src/render/c2d/lights.js";
import { startExplore } from "/src/game/modes.js";
import { loadProgress } from "/src/game/progress.js";
import { advanceEntities } from "/src/game/physics.js";
import { maintainStreaming, setSpawnCamera } from "/src/game/spawns.js";
import { DEFAULT_AVATAR } from "/src/avatar/index.js";
import { motionOf, rideAt } from "/src/game/feriaRides.js";
import { deckRise } from "/src/domain/feriaDeck.js";
import { autopilot, createDrone, stepDrone } from "/src/game/drone.js";
import audio from "/src/assets/audio.json";
import "@fontsource/bungee/400.css";
import "@fontsource/space-grotesk/700.css";
import { FPS, SHOTS, BARS } from "./plan.js";

const dt = 1 / FPS, ppm = W.PX_PER_M, bar = 240 / (audio.voices.dj.bpm || audio.voices.dj.songs[0].bpm);
const ground = (x, y) => W.groundZAt(x * ppm, y * ppm) + deckRise(x * ppm, y * ppm);
export const frames = Math.round(BARS * bar * FPS);
export const startOf = SHOTS.map((s, i) => Math.round(SHOTS.slice(0, i).reduce((n, q) => n + q.bars, 0) * bar * FPS));

export async function setup(index) {
  const shot = SHOTS[index], canvas = document.querySelector("canvas"), feria = W.FERIA[0];
  const place = (name) => { const A = name === "entrada" ? feria.entrance : W.ATTRACTIONS.find((a) => a.id === name); return [A.x / ppm, A.y / ppm]; };
  // los rótulos del mundo llevan la letra del juego
  await Promise.all(["400 40px Bungee", "700 40px 'Space Grotesk'"].map((f) => document.fonts.load(f)));
  tuning.setResolution("alta");
  setupCanvas(canvas);
  state.progress = loadProgress(); state.player = { name: "Puerto", avatar: DEFAULT_AVATAR };
  await W.ready(feria.cx, feria.cy, 2400, 2000);
  // el vehículo se queda en la calle, detrás de la cámara
  startExplore({ x: feria.entrance.x - 330, y: feria.entrance.y - 70, weather: "night" });
  state.attract = false;
  const focus = place(shot.look || shot.ref);
  state.cam.x = focus[0] * ppm; state.cam.y = focus[1] * ppm;
  setSpawnCamera(state.cam.x, state.cam.y); maintainStreaming();
  const view = setupPerspective(canvas), screen = document.querySelector("#game-perspective");
  const base = place(shot.ref), plan = {
    points: shot.path.map(({ b, at, look, ...rest }) => {
      const L = place(look[0]);
      return { t: b * bar, at: [base[0] + at[0], base[1] + at[1], at[2]], look: [L[0] + look[1], L[1] + look[2], look[3]], ...rest };
    }),
  };
  // los juegos ya andan cuando empieza la toma, y el dron ya viene volando
  const rides = W.ATTRACTIONS.map((A) => [A, rideAt(A)]).filter(([, r]) => r?.ride);
  let clock = startOf[index] / FPS - Math.round(shot.warmS * FPS) * dt;
  const step = () => { clock += dt; state.showS = clock; for (const [A, r] of rides) motionOf(A, r.V, clock, 0); advanceEntities(dt, false); state.cam.x = focus[0] * ppm; state.cam.y = focus[1] * ppm; };
  for (let i = 0; i < Math.round(shot.warmS * FPS); i++) { step(); if (i % 60 === 0) { maintainStreaming(); await new Promise((r) => setTimeout(r)); } }
  for (const [A, r] of rides) if (shot.set?.[A.id]) Object.assign(motionOf(A, r.V, clock, 0), shot.set[A.id]);
  const p0 = plan.points[0], drone = createDrone({ x: p0.at[0], y: p0.at[1], z: ground(...p0.at) + p0.at[2] });
  const d0 = p0.look.map((v, i) => v - p0.at[i]); drone.yaw = Math.atan2(d0[1], d0[0]); drone.pitch = Math.atan2(d0[2], Math.hypot(d0[0], d0[1]));
  { const c = autopilot(drone, plan, 0, ground); [drone.vx, drone.vy, drone.vz] = c.velocity; }
  const pose = () => {
    const c = Math.cos(drone.pitch) * 10;
    return { eye: [drone.x * ppm, drone.y * ppm, drone.z], up: [0, 0, 1], free: 1, fovDeg: shot.fovDeg || 74,
      aim: [(drone.x + Math.cos(drone.yaw) * c) * ppm, (drone.y + Math.sin(drone.yaw) * c) * ppm, drone.z + Math.sin(drone.pitch) * 10] };
  };
  const t0 = startOf[index], draw = (n, t) => { beginLightFrame(); return view.draw(beginCameraFrame(), 1, dt, pose(), t, 0); };
  for (let i = 0; i < 14; i++) { draw(0, t0 / FPS); await new Promise((r) => setTimeout(r, 60)); }
  let last = 0;
  return (n) => {
    for (; last < n; last++) { step(); stepDrone(drone, autopilot(drone, plan, (last + 1) * dt, ground), dt, ground); }
    if (!draw(n, (t0 + n) / FPS)) throw Error("Faltan mosaicos");
    return screen.toDataURL("image/jpeg", 0.96).split(",")[1];
  };
}
