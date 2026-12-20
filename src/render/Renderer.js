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
// EL MUNDO MIXTO (`3d`, el de siempre): ya no se cambia de motor al entrar al Parque Mora y Cañas o a la
// Municipalidad — eso era un salto, y el juego se trababa un momento mientras Three arrancaba. Three se carga al
// iniciar, y desde entonces cada cuadro es UN pase del lienzo en el que lo ya refinado en 3D (el tráfico, tu
// vehículo, la gente, y lo que se levanta en las zonas de `content/render-zones.json`) se entrega a una capa de
// three.js transparente encima (`sink3d.js → claimed3d / sinkAt`, `three/index.js → drawMixed`), y lo demás se
// pinta en 2D como siempre. Encima de las dos va el pase de pantalla (la noche, la lluvia, el minimapa) en su propio
// lienzo, así el tinte de la noche oscurece igual lo 2D y lo 3D. `2d` es el lienzo solo; `3d`, la escena entera.
import { setMixedFrame } from "./sink3d.js";
import {
  setupCanvas as c2dSetup, render as c2dRender, setPixiLandmarks, paintVehicle, paintVehicleModel, vehicleModelBounds,
} from "./canvas2d.js";
import { withCanvasContext } from "./c2d/gfx.js";
import { beginLightFrame } from "./c2d/lights.js";
import { beginCameraFrame } from "./camera.js";
import { updateTunnelVeil } from "./tunnelVeil.js";
import { updateFerryVeils } from "./ferryVeil.js";
import { gamePose, parkWalkPose, setCameraMode as setDirectorMode, updateCameras } from "./cameras/index.js";
import { state } from "../game/state.js";
import { tuning } from "../game/tuning.js";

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

// LAS CAPAS DEL MUNDO MIXTO, de abajo hacia arriba: el lienzo del juego (el mundo en 2D), la escena 3D
// transparente y el lienzo de encima (la noche, la lluvia, el minimapa). Fuera del mundo mixto la escena vuelve
// DEBAJO del lienzo del juego, que es como la usan la vista 3D entera y la cámara a pie.
let overCanvas = null, mixedOn = false;
function mixedFrame(tSeconds, camera, dt, prof, started) {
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
  if (canvas.style.opacity !== "1") canvas.style.opacity = "1";
  if (overCanvas.width !== canvas.width) overCanvas.width = canvas.width;
  if (overCanvas.height !== canvas.height) overCanvas.height = canvas.height;
  withCanvasContext(overCanvas.getContext("2d"), () => c2dRender(tSeconds, camera, { overOnly: true }));
  if (prof) {
    prof.render = (prof.render || 0) + performance.now() - started;
    prof.frames = (prof.frames || 0) + 1;
  }
  return true;
}
function leaveMixed() {
  if (!mixedOn) return;
  mixedOn = false;
  setMixedFrame(false);
  overCanvas?.remove();
  perspective?.hide();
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
  const world3dRequested = !!state.parkWalk;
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
  // subir la calidad en Ajustes carga Three ahí mismo
  const mode = worldRenderMode();
  if (mode === "3d" && !perspective) ensurePerspective();
  // EL MUNDO MIXTO: en `3d`, sin cámara de grabación ni paseo a pie, y ya terminado cualquier paso
  if (!directed && !captureView && fade === 0 && worldBlend === 0 && !world3dRequested
    && mode === "3d" && perspective && mixedFrame(tSeconds, camera, dt, prof, started)) return;
  leaveMixed();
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
