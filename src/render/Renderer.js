// Renderer seam — the active render backend.
//
// The game loop (src/game/index.js) only knows this interface:
//   setupCanvas(canvasEl)  — bind the canvas + size it to the viewport
//   render(tSeconds)       — draw one frame on the renderer's seconds clock
//   paintVehicle(ctx, key, veh) — the flat sprite at (0,0) facing +x
//   paintVehicleModel(ctx, key, veh) — the 3D model the player drives (UI preview)
//
// The shipped balance (user call, 2026-07-18): canvas2d paints the WHOLE
// painterly world + entities (the look we love), and a transparent Pixi
// layer ABOVE it carries landmark structures that canvas can't do justice —
// the estadio's gradas + the tunnel roof the player drives under. More
// landmarks migrate into that layer over time.
//
// LA CAPA PIXI ES OPT-IN DESDE EL 2026-11-21, porque hoy no dibuja NADA: ningún hito está migrado
// (`PIXI_MIGRATED` y `scene._MIGRATED` vacíos), la multitud y las monedas del estadio nunca se crean,
// y aun así se levantaba un segundo lienzo WebGL transparente, con antialias, a pantalla completa, que
// el navegador componía encima del juego en cada cuadro. Medido con el mismo cuadro a 2× de densidad:
// 61,6 ms con la capa y 45,4 sin ella en el centro — un cuarto del cuadro por una capa vacía, y en el
// WebView del APK es peor. Se enciende con `?pixi` o localStorage churchill_renderer = "pixi" (el día
// que se le migre algo, es encenderla por defecto otra vez); `?canvas` sigue apagándola.
//
// Three se carga bajo demanda: al entrar en una zona automática, al forzar 3D o al grabar.
import {
  setupCanvas as c2dSetup, render as c2dRender, setPixiLandmarks, paintVehicle, paintVehicleModel, vehicleModelBounds,
} from "./canvas2d.js";
import { withCanvasContext } from "./c2d/gfx.js";
import { beginLightFrame } from "./c2d/lights.js";
import { beginCameraFrame } from "./camera.js";
import { updateTunnelVeil } from "./tunnelVeil.js";
import { updateFerryVeils } from "./ferryVeil.js";
import { autoRenderZoneAt } from "./worldRenderZones.js";
import { gamePose, parkWalkPose, setCameraMode as setDirectorMode, updateCameras } from "./cameras/index.js";
import { state } from "../game/state.js";

const PIXI_LM = (() => {
  try {
    const q = new URLSearchParams(window.location.search);
    if (q.has("canvas")) return false;
    if (q.has("pixi")) return true;
    return localStorage.getItem("churchill_renderer") === "pixi";
  } catch { /* SSR/private mode */ }
  return false;
})();

export { paintVehicle, paintVehicleModel, vehicleModelBounds };

// …y se importa sólo si se pide: estática, todo Pixi viajaba en el bundle y se parseaba al arrancar
let renderPixi = null;
export const WORLD_RENDER_MODES = Object.freeze(["auto", "2d", "3d"]);
const renderPreferenceKey = "churchill_render";

export let worldRenderMode = (() => {
  const query = new URLSearchParams(window.location.search);
  const mode = query.get("render");
  if (WORLD_RENDER_MODES.includes(mode)) return mode;
  if (query.has("canvas") || query.has("pixi")) return "2d";
  try {
    const saved = localStorage.getItem(renderPreferenceKey);
    if (WORLD_RENDER_MODES.includes(saved)) return saved;
  } catch { /* modo privado */ }
  return "auto";
})();

let activeAutoZone = null;

/** Aplica la preferencia y la guarda para la próxima visita. */
export function setWorldRenderMode(mode) {
  if (!WORLD_RENDER_MODES.includes(mode)) return;
  worldRenderMode = mode;
  activeAutoZone = null;
  try { localStorage.setItem(renderPreferenceKey, mode); } catch { /* modo privado */ }
  const url = new URL(window.location.href);
  for (const key of ["render", "canvas", "pixi"]) url.searchParams.delete(key);
  if (url.href !== window.location.href) {
    try { window.history.replaceState(window.history.state, "", url); } catch { /* contexto restringido */ }
  }
}
let canvas = null, perspective = null, pendingPerspective = null;
let captureView = null, visibleView = null, fade = 0, lastTime = null;
let worldBlend = 0, blendCanvas = null;
let walkHudBlend = 0;
const WORLD_BLEND_SECONDS = 0.36;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const { origin, hostname, search } = window.location;
export const captureAllowed = new URLSearchParams(search).has("capture3d")
  && !window.Capacitor?.isNativePlatform?.()
  && (origin === "https://churchill.jcampos.dev" || ["localhost", "127.0.0.1", "[::1]"].includes(hostname));

function ensurePerspective() {
  if (canvas && !perspective && !pendingPerspective) {
    pendingPerspective = import("./three/index.js").then((three) => {
      perspective = three.setupPerspective(canvas);
    }).catch(error => console.error("No se pudo iniciar la cámara de grabación", error));
  }
}

export async function prepareParkPerspective() {
  ensurePerspective();
  await pendingPerspective;
  return !!perspective;
}

/** Con la oferta de bajarse a la vista se va cargando Three.js — salvo que se haya escogido 2D en todo el mapa:
 *  quien lo escogió no quiere cargar el 3D por pasar junto al parque; se carga recién al tocar «Bajarte». */
export function prefetchParkPerspective() {
  if (worldRenderMode !== "2d") ensurePerspective();
}

/** Un modo de cámara (`cameras/index.js`): `game`, `follow`, `drone` (con `plan` o palancas). Sólo en grabación. */
export function setCameraMode(id, opts = {}) {
  if (!captureAllowed) return false;
  if (id !== "game") ensurePerspective();
  return setDirectorMode(id, opts);
}

export function setCaptureView(view) {
  if (!captureAllowed) return false;
  const validPoint = (p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
  const driver = view?.driver === true && Number.isFinite(view.yaw);
  if (view !== null && view !== "driver" && !driver && !(validPoint(view?.eye) && validPoint(view?.aim))) return false;
  if (view?.blend !== undefined && (!Number.isFinite(view.blend) || view.blend < 0 || view.blend > 1)) return false;
  captureView = view;
  if (view) ensurePerspective();
  return true;
}
export function setupCanvas(canvasEl) {
  canvas = canvasEl;
  c2dSetup(canvasEl);
  if (captureAllowed) setCaptureView("driver");
  if (PIXI_LM && !renderPixi) {
    setPixiLandmarks(true);
    import("./pixi/index.js").then((pixi) => {
      pixi.setupPixi(canvasEl, () => setPixiLandmarks(false)); // no WebGL → canvas stands
      renderPixi = pixi.renderPixi;
    }).catch(() => setPixiLandmarks(false));
  }
}

// Durante el fundido, el mundo 2D queda entre Three y el lienzo de pantalla.
function blendWorld(t, camera, amount) {
  if (!blendCanvas) {
    blendCanvas = document.createElement("canvas");
    blendCanvas.id = "game-world-blend";
    blendCanvas.setAttribute("aria-hidden", "true");
    blendCanvas.style.pointerEvents = "none";
    canvas.before(blendCanvas);
  }
  if (blendCanvas.width !== canvas.width) blendCanvas.width = canvas.width;
  if (blendCanvas.height !== canvas.height) blendCanvas.height = canvas.height;
  blendCanvas.style.opacity = String(1 - amount * amount * (3 - 2 * amount));
  withCanvasContext(blendCanvas.getContext("2d"), () => c2dRender(t, camera, { worldOnly: true }));
}

export function render(tSeconds) {
  const prof = typeof window !== "undefined" ? window.__prof : null;
  const started = prof ? performance.now() : 0;
  const camera = beginCameraFrame();
  const elapsed = lastTime === null ? 0 : Math.max(0, tSeconds - lastTime);
  const dt = Math.min(0.05, elapsed);
  lastTime = tSeconds;
  beginLightFrame();
  activeAutoZone = worldRenderMode === "auto" && !state.attract
    ? autoRenderZoneAt(state.p.x, state.p.y, activeAutoZone)
    : null;
  const world3dRequested = !!state.parkWalk || worldRenderMode === "3d" || activeAutoZone !== null;
  // el velo de la Municipalidad, UNA vez por cuadro y antes de los dos pintores: lo leen el lienzo y la cámara
  // de grabación, y con la grabación encima el lienzo ni se pinta
  updateTunnelVeil(tSeconds);
  updateFerryVeils(tSeconds);
  let opacity = 1, screenOnly = false, hudBlend = 0;
  // EL DIRECTOR DE CÁMARAS, si hay un modo activo (o un paso en curso): manda la pose y cuánto se desvanece
  // el lienzo. Sin modo, la cámara de grabación de siempre (`setCaptureView`)
  const directed = captureAllowed && !state.parkWalk ? updateCameras({
    frame: camera, state, t: tSeconds, dt,
  }) : null;
  if (directed && perspective && world3dRequested) {
    // CON EL MUNDO EN 3D NO HAY NADA QUE FUNDIR: la vista del juego y la cámara libre son la MISMA escena, así
    // que la escena se pinta siempre y el paso entre las dos es sólo un movimiento de cámara —despegar de la
    // vista cenital del juego y volver a ella—. Lo único que se desvanece con `blend` es lo que es de la
    // pantalla del juego (la pasada `screenOnly`: gaviotas que cruzan, la noche con sus pozos de luz, la
    // lluvia), que sólo vale para esa vista
    fade = directed.blend;
    if (perspective.draw(camera, 1, dt, directed.pose, tSeconds, 1 - fade)) { screenOnly = true; opacity = 1 - fade; }
    else perspective.hide();
    if (canvas.style.opacity !== String(opacity)) canvas.style.opacity = String(opacity);
  } else if (directed && perspective) {
    fade = directed.blend;
    if (fade > 0 && perspective.draw(camera, fade, dt, directed.pose, tSeconds)) opacity = 1 - fade;
    else perspective.hide();
    if (canvas.style.opacity !== String(opacity)) canvas.style.opacity = String(opacity);
  } else if (captureAllowed && perspective && !state.parkWalk) {
    if (captureView) visibleView = captureView;
    fade = captureView?.blend ?? Math.max(0, Math.min(1, fade + (captureView ? 1 : -1) * dt / 0.58));
    if (fade > 0 && perspective.draw(camera, fade, dt, visibleView === "driver" ? null : visibleView, tSeconds)) {
      opacity = 1 - fade * fade * (3 - 2 * fade);
    } else if (fade === 0) perspective.hide();
    if (canvas.style.opacity !== String(opacity)) canvas.style.opacity = String(opacity);
  }
  if (state.parkWalk) fade = 0;
  let blending = false;
  if (!directed && (!captureView || state.parkWalk) && fade === 0) {
    if (world3dRequested) ensurePerspective();
    const step = reducedMotion.matches ? 1 : Math.min(0.08, elapsed) / WORLD_BLEND_SECONDS;
    const nextBlend = world3dRequested ? Math.min(1, worldBlend + step) : Math.max(0, worldBlend - step);
    if ((world3dRequested || nextBlend > 0) && perspective) {
      const walk = state.parkWalk ? parkWalkPose(camera, state.parkWalk, reducedMotion.matches, dt) : null;
      screenOnly = perspective.draw(camera, 1, dt, walk?.pose ?? { ...gamePose(camera), world: true }, tSeconds, 1 - (walk?.blend ?? 0));
      if (screenOnly && walk) {
        hudBlend = walk.blend;
        opacity = 1 - hudBlend;
      }
      canvas.style.opacity = String(opacity);
    } else { perspective?.hide(); canvas.style.opacity = "1"; }

    worldBlend = screenOnly ? nextBlend : 0;
    blending = screenOnly && worldBlend < 1;
    if (blending) blendWorld(tSeconds, camera, worldBlend);
  } else {
    worldBlend = screenOnly ? 1 : 0;
  }
  if (!blending && blendCanvas) {
    blendCanvas.remove();
    blendCanvas = null;
  }
  if (hudBlend !== walkHudBlend) {
    walkHudBlend = hudBlend;
    canvas.parentElement?.style.setProperty("--walk-hud-progress", String(hudBlend));
  }
  if (opacity > 0) c2dRender(tSeconds, camera, screenOnly ? { screenOnly: true } : null);
  if (renderPixi && opacity === 1) renderPixi(tSeconds, camera);
  if (prof) {
    prof.render = (prof.render || 0) + performance.now() - started;
    prof.frames = (prof.frames || 0) + 1;
  }
}
