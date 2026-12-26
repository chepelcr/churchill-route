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
// En el mundo mixto Three dibuja los modelos sobre el suelo de Canvas. Al bajar la cámara,
// la misma escena incorpora el terreno en perspectiva. Sólo se desvanece la interfaz.
// El fundido entre mundos queda para quien sí conduce en 2D y se baja del vehículo.
import { isNative } from "../app/native.js";
import { setMixedFrame } from "./sink3d.js";
import {
  setupCanvas as c2dSetup, render as c2dRender, setPixiLandmarks, paintVehicle, paintVehicleModel, vehicleModelBounds,
} from "./canvas2d.js";
import { withCanvasContext } from "./c2d/gfx.js";
import { beginLightFrame } from "./c2d/lights.js";
import { beginCameraFrame } from "./camera.js";
import { updateTunnelVeil } from "./tunnelVeil.js";
import { updateFerryVeils } from "./ferryVeil.js";
import { gamePose, parkWalkPose, shootoutPose, setCameraMode as setDirectorMode, updateCameras } from "./cameras/index.js";
import { state } from "../game/state.js";
import { nativityPose } from "../game/nativityShow.js";
import { tuning } from "../game/tuning.js";
import FOOTBALL from "../content/football.json" with { type: "json" };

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
// HAY DOS Y NADA MÁS: `3d` es el mundo mixto —lo refinado en 3D, lo que falta en Canvas— y `2d` apaga todo lo 3D
// y deja el lienzo solo. La cámara a pie y la de grabación no son otro modo: son el mismo mundo 3D visto desde el
// suelo (la escena con el suelo del lienzo como textura). «Automático» ya no existe: una preferencia vieja es `3d`.
export const WORLD_RENDER_MODES = Object.freeze(["3d", "2d"]);
const KNOWN_MODES = new Set(WORLD_RENDER_MODES);
const renderPreferenceKey = "churchill_render";

// EL MODO SALE DE LA CALIDAD GRÁFICA (`effects.json → quality.<nivel>.world`, Ajustes → Gráficos): baja es `2d`.
// `?render=` (y `?canvas`/`?pixi`) pasan por encima para esa visita
const queryMode = (() => {
  const query = new URLSearchParams(window.location.search);
  const mode = query.get("render");
  if (mode === "auto" || mode === "full") return "3d";
  if (KNOWN_MODES.has(mode)) return mode;
  if (query.has("canvas") || query.has("pixi")) return "2d";
  return null;
})();
// la preferencia vieja de 2D (`churchill_render`) pasa a ser la calidad baja, una vez
try {
  if (localStorage.getItem(renderPreferenceKey) === "2d" && !tuning.resolution) tuning.setResolution("baja");
  localStorage.removeItem(renderPreferenceKey);
} catch { /* modo privado */ }

/** El modo del mundo ahora mismo: `3d` (el mixto) o `2d`. */
export function worldRenderMode() {
  return queryMode ?? (tuning.quality().world === "2d" ? "2d" : "3d");
}

let canvas = null, perspective = null, pendingPerspective = null;
let captureView = null, visibleView = null, fade = 0, lastTime = null;
let blendCanvas = null, perspectiveFailed = false;
let walkHudBlend = 0;
const WORLD_BLEND_SECONDS = 0.36, GLOW_GONE = 0.08;   // (`GLOW_GONE`: a qué parte del descenso ya no queda ningún brillo del mapa)
const SHOT_DESCENT_S = FOOTBALL.penalties.world.descentS;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const { origin, hostname, search } = window.location;
export const captureAllowed = new URLSearchParams(search).has("capture3d")
  && !isNative()
  && (origin === "https://churchill.jcampos.dev" || ["localhost", "127.0.0.1", "[::1]"].includes(hostname));

function ensurePerspective() {
  if (canvas && !perspective && !pendingPerspective) {
    pendingPerspective = import("./three/index.js").then((three) => {
      perspective = three.setupPerspective(canvas);
    }).catch(error => { perspectiveFailed = true; console.error("No se pudo iniciar la cámara de grabación", error); });
  }
}

export async function prepareParkPerspective() {
  ensurePerspective();
  await pendingPerspective;
  return !!perspective;
}

/** ¿Está la escena 3D? `null` si no se pudo. */
export const perspectiveReady = () => (perspectiveFailed ? null : !!perspective);

/** Con la oferta de bajarse a la vista se va cargando Three.js — salvo que se haya escogido 2D en todo el mapa:
 *  quien lo escogió no quiere cargar el 3D por pasar junto al parque; se carga recién al tocar «Bajarte». */
export function prefetchParkPerspective() {
  if (worldRenderMode() !== "2d") ensurePerspective();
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
  // el mundo mixto necesita Three desde el principio: se carga al arrancar, no al llegar al parque
  if (worldRenderMode() !== "2d") ensurePerspective();
  if (captureAllowed) setCaptureView("driver");
  if (PIXI_LM && !renderPixi) {
    setPixiLandmarks(true);
    import("./pixi/index.js").then((pixi) => {
      pixi.setupPixi(canvasEl, () => setPixiLandmarks(false)); // no WebGL → canvas stands
      renderPixi = pixi.renderPixi;
    }).catch(() => setPixiLandmarks(false));
  }
}

// Sólo en el paso desde la ciudad en 2D. El fundido sigue la animación del vehículo
// en ambos sentidos, sin un reloj que pueda seguir corriendo después de subir.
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

// LAS CAPAS DEL MUNDO MIXTO, de abajo hacia arriba: el lienzo del juego (el mundo en 2D), la escena 3D
// transparente y el lienzo de encima (la noche, la lluvia, el minimapa). Fuera del mundo mixto la escena vuelve
// DEBAJO del lienzo del juego, que es como la usan la vista 3D entera y la cámara a pie.
let overCanvas = null, mixedOn = false;
function mixedFrame(tSeconds, camera, dt) {
  const layer = perspective.layer;
  if (!mixedOn) {
    canvas.after(layer);
    overCanvas ??= Object.assign(document.createElement("canvas"), { id: "game-over" });
    overCanvas.setAttribute("aria-hidden", "true");
    overCanvas.style.pointerEvents = "none";
    layer.after(overCanvas);
    mixedOn = true;
    setMixedFrame(true);
  }
  if (!perspective.drawMixed(camera, dt, { ...gamePose(camera), world: true }, tSeconds,
    () => c2dRender(tSeconds, camera, { worldOnly: true }))) { leaveMixed(); return false; }
  if (overCanvas.width !== canvas.width) overCanvas.width = canvas.width;
  if (overCanvas.height !== canvas.height) overCanvas.height = canvas.height;
  withCanvasContext(overCanvas.getContext("2d"), () => c2dRender(tSeconds, camera, { overOnly: true }));
  return true;
}
function leaveMixed() {
  if (!mixedOn) return;
  mixedOn = false;
  setMixedFrame(false);
  overCanvas.remove();
  canvas.before(perspective.layer);
}

export function render(tSeconds) {
  const prof = typeof window !== "undefined" ? window.__prof : null;
  const started = prof ? performance.now() : 0;
  const camera = beginCameraFrame();
  const elapsed = lastTime === null ? 0 : Math.max(0, tSeconds - lastTime);
  const dt = Math.min(0.05, elapsed);
  lastTime = tSeconds;
  beginLightFrame();
  const mode = worldRenderMode();
  // la cámara que baja: a pie por el parque o en los penales (mientras el vehículo se estaciona sigue la vista del juego)
  const shoot = state.shootout?.progress > 0 ? state.shootout : null, walk = state.parkWalk || shoot;
  if (mode === "3d" || walk) ensurePerspective();
  // el velo de la Municipalidad, UNA vez por cuadro y antes de los dos pintores: lo leen el lienzo y la cámara
  // de grabación, y con la grabación encima el lienzo ni se pinta
  updateTunnelVeil(tSeconds);
  updateFerryVeils(tSeconds);
  // LA FUNCIÓN DEL NACIMIENTO (`game/nativityShow.js`): la escena 3D sola, sin la interfaz del lienzo encima
  const stage = nativityPose(camera.viewportWidth / camera.viewportHeight);
  if (stage) {
    ensurePerspective();
    leaveMixed();
    if (!perspective?.draw(camera, 1, dt, stage, tSeconds)) perspective?.hide();
    canvas.style.opacity = "0";
    if (blendCanvas) { blendCanvas.remove(); blendCanvas = null; }
    return;
  }
  // Elegir la cámara antes de colocar las capas. Las dos vistas de Three comparten
  // los modelos, pero en perspectiva el lienzo de pantalla va encima de la escena.
  const directed = captureAllowed && !walk ? updateCameras({
    frame: camera, state, t: tSeconds, dt,
  }) : null;
  if (walk) fade = 0;
  else if (directed) fade = directed.blend;
  else if (captureAllowed && perspective) {
    if (captureView) visibleView = captureView;
    fade = captureView?.blend ?? Math.max(0, Math.min(1, fade + (captureView ? 1 : -1) * dt / 0.58));
  }

  const mixed = mode === "3d" && perspective && !walk && !directed && !captureView && fade === 0
    && mixedFrame(tSeconds, camera, dt);
  let opacity = 1, screenOnly = false, hudBlend = 0, blending = false, glide = 0;
  if (!mixed) {
    leaveMixed();
    const view = walk && perspective ? (shoot ? shootoutPose(camera, shoot, reducedMotion.matches) : parkWalkPose(camera, walk, reducedMotion.matches, dt)) : directed;
    if (perspective && view && (walk || mode === "3d")) {
      // Desde Recorrer la villa ya empieza en 3D, incluso con calidad baja.
      // Desde el vehículo en modo mixto también hay una sola escena durante todo el viaje.
      screenOnly = perspective.draw(camera, 1, dt, view.pose, tSeconds, 1 - view.blend, mode === "3d");
      if (screenOnly) {
        opacity = 1 - view.blend; glide = walk?.progress ?? view.blend;
        if (walk) hudBlend = view.blend;
        if (walk && !walk.direct && mode === "2d" && !reducedMotion.matches) {
          const amount = walk.progress * (walk.animation?.time ?? SHOT_DESCENT_S) / WORLD_BLEND_SECONDS;
          blending = amount < 1;
          if (blending) blendWorld(tSeconds, camera, amount);
        }
      }
    } else if (perspective && fade > 0) {
      // Cámara de grabación manual o director sobre la ciudad en 2D.
      const pose = directed?.pose ?? (visibleView === "driver" ? null : visibleView);
      if (perspective.draw(camera, fade, dt, pose, tSeconds)) {
        opacity = 1 - (directed ? fade : fade * fade * (3 - 2 * fade));
      }
    } else perspective?.hide();
    if (opacity > 0) c2dRender(tSeconds, camera, screenOnly ? { screenOnly: true, glow: Math.max(0, 1 - glide / GLOW_GONE) } : null);
    if (renderPixi && opacity === 1) renderPixi(tSeconds, camera);
  }
  if (canvas.style.opacity !== String(opacity)) canvas.style.opacity = String(opacity);
  if (!blending && blendCanvas) {
    blendCanvas.remove();
    blendCanvas = null;
  }
  if (hudBlend !== walkHudBlend) {
    walkHudBlend = hudBlend;
    canvas.parentElement?.style.setProperty("--walk-hud-progress", String(hudBlend));
  }
  if (prof) {
    prof.render = (prof.render || 0) + performance.now() - started;
    prof.frames = (prof.frames || 0) + 1;
  }
}
