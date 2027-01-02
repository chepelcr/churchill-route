// Game facade + main loop. Wires the simulation (physics) to the render
// backend and exposes the public API the React UI drives. Also mirrors the
// facade onto window.Game for the dev tweaks/deck host and debugging.
import { checkVisit } from "./port.js";
import { checkSecrets } from "./secrets.js";
import { earned } from "../domain/port.js";
import { study } from "../app/phaseZero.js";
import { updateSurf } from "./surf.js";
import { sfx } from "./audio.js";
import { collideGates, gateLeaves, gateOpen, worldGates } from "./gates.js";
import { state, traffic, pedestrians, gulls, boats, schools, animals } from "./state.js";
import { VEHICLES } from "./vehicles.js";
import { startArcade, startStage, startExplore, setWeather, setVehicle,
  crossTheEstero, declinePassage } from "./modes.js";
import { esteroMuelles } from "./ferries.js";
import { tutorialDone, tutorialStepKey } from "./tutorial.js";
import { FARO_DESTINATION, inviteToDrive, welcomeEntrance } from "./faroWalk.js";
import { villaEntrance, faroEntrance, feriaEntrance, FERIA_DESTINATION, beginParkWalk, orbitParkWalk, parkWalkAvailable, placeCopy, parkWalkNearVehicle, resetParkWalk, returnToParkVehicle, setParkWalkStick, zoomParkWalk } from "./parkWalk.js";
import { preloadHeld, preloadParts, preloadPlaces, preloadProgress, preloadTick } from "./preload.js";
import { rideIds } from "./feriaVisit.js";
import { spotOn } from "./feriaRides.js";
import { economy } from "./economy.js";
import { setStageAct } from "./stageAct.js";
import { t } from "../i18n/index.js";
import { attachTouch, attachThrottle, driveControl, setDriveStick, input } from "./input.js";
import { update } from "./physics.js";
import { setAttract, attractTick } from "./attract.js";
import { channels, esteroThings, laneAt } from "./crossing.js";
import { setTide } from "./tides.js";
import { loadProgress, saveProgress, rebuildBarriers } from "./progress.js";
import { setupCanvas, render, prepareParkPerspective, prefetchParkPerspective, captureAllowed, setCaptureView, setCameraMode } from "../render/Renderer.js";
import { PLANS, planNow, premiere, resetNativityShow, setShowLoader, showCamera } from "./nativityShow.js";
import { tuning } from "./tuning.js";
import { setDayCycle, forceStorm } from "./daynight.js";
import { modelStats } from "../avatar/index.js";
import { preloadPlayer, preparePlayer } from "../avatar/playerModels.js";
import { stillsBusy } from "../render/three/stills.js";
import { groundWork } from "../render/groundWork.js";
import EFFECTS from "../assets/effects.json" with { type: "json" };
import { WORLD2D as W } from "../world2d/index.js";
import { advanceShootout, beginShootout } from "./shootout.js";
import { groundById } from "./matches.js";
import FOOTBALL from "../content/football.json" with { type: "json" };

// Progression is loaded once at module init (before any mode start).
state.progress = loadProgress();

// ----- Loop ----------------------------------------------------------------
// EL TIEMPO DEL JUEGO ES EL DEL RELOJ, AUNQUE EL CUADRO TARDE. `dt` se recortaba a 0,05 s y el sim
// corría UNA vez por cuadro, así que un teléfono que tardaba 70 ms en dibujar jugaba en cámara lenta —
// y a saltos, porque el recorte entraba y salía con cada cuadro caro, que se siente como «se pega».
// Ahora se recorta a `MAX_DT` y se parte en SUBPASOS de a lo sumo `SUBSTEP`: el carro avanza lo que
// debe sin dar pasos más largos que antes (más largos, atravesaría la banda de una acera). A 60 cuadros
// por segundo es un paso, como siempre; a 30, también; sólo un cuadro lento paga dos o tres.
const SUBSTEP = 0.035;   // s: un poco más que un cuadro a 30 Hz, para que el temblor de rAF no lo parta en dos
const MAX_DT = 0.1;      // s: más que esto es una pausa (pestaña oculta, el GC), no un cuadro
let lastT = 0, lastRaf = null, owed = Infinity;
function loop(t) {
  // EL TOPE DE CUADROS (`tuning.frameRate`): a 30, un cuadro de rAF sí y otro no. La mitad del trabajo y,
  // sobre todo, un ritmo PAREJO — en un teléfono que no sostiene 60, el cuadro que oscila entre 20 y 45 ms
  // se ve peor que uno quieto en 33. 2 ms de holgura porque rAF no llega exacto.
  // CON UN ACUMULADOR, no con «desde el último cuadro»: en una pantalla de 90 Hz (11 ms por rAF) la cuenta vieja
  // dibujaba uno sí y uno no, o sea 45 cuadros con el tope en 60. Ahora se acumula el tiempo de cada rAF y se dibuja
  // cuando alcanza el hueco, así 90 Hz da 60 y 120 Hz da 60 exactos.
  const gap = 1000 / tuning.frameRateCap();
  owed = Math.min(gap * 2, (owed === Infinity ? gap : owed) + (lastRaf === null ? gap : t - lastRaf));
  lastRaf = t;
  if (owed < gap - 2) { requestAnimationFrame(loop); return; }
  owed = Math.max(0, owed - gap);
  const dt = Math.min(MAX_DT, (t - lastT) / 1000);
  lastT = t;
  const prof = typeof window !== "undefined" ? window.__prof : null;
  const updateStarted = prof ? performance.now() : 0;
  if (state.shootout) advanceShootout(Math.min(0.05, dt), stillMotion.matches);
  if (state.running) {
    const steps = Math.max(1, Math.ceil(dt / SUBSTEP));
    for (let k = 0; k < steps; k++) update(dt / steps, t / 1000);
    checkVisit();
    checkSecrets();
    updateSurf(t / 1000);
  } else if (state.attract) attractTick(Math.min(0.05, dt));
  if (prof) prof.update = (prof.update || 0) + performance.now() - updateStarted;
  // EL RENDERER CUENTA EN SEGUNDOS, igual que el sim. `t` viene de rAF en
  // MILISEGUNDOS y aquí se convertía sólo para `dt`, así que el render recibía
  // ms y cada dibujante decidía por su cuenta qué unidad creía tener: unos
  // convertían local (`t * 0.001`), otros venían afinados en ms (`t * 0.006`) y
  // muchos en segundos (`t * 0.7`, o el `spin` de la feria en vueltas/segundo).
  // Estos últimos corrían MIL VECES rápido — la rueda de Chicago daba 1200 rpm
  // y el resto hacía alias, que se lee como ruido y no como un error.
  preloadTick(t);
  render(t / 1000);
  requestAnimationFrame(loop);
}

const stillMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
/** LOS PENALES DE ADENTRO (`shootout.js`): con la escena 3D lista, el vehículo se estaciona y arranca el acomodo. */
async function enterShootout(id, me) {
  const car = state.p;
  await W.ready(car.x, car.y, 1200, 900);
  if (!await prepareParkPerspective() || state.p !== car || !state.running) return null;
  return beginShootout(id, me);
}

/** Recorrer → «Penales»: se aparece ya en la cancha, con su partido armado, y la pantalla de los penales sigue de ahí. */
async function enterPenalties(stillHere) {
  const id = FOOTBALL.penalties.fields[0], lm = W.landmarkById(id);
  if (!lm || !await prepareParkPerspective() || !stillHere()) return false;
  await W.ready(lm.x, lm.y, state.cam.vw || 1600, state.cam.vh || 1000);
  if (!stillHere()) return false;
  state.armedBoosts = null;
  startExplore({ x: lm.x, y: lm.y, vehicleKey: state.vehicleKey });
  for (const until = performance.now() + 4000; !groundById(id)?.match;) {
    if (performance.now() > until || !stillHere()) return false;
    await new Promise(requestAnimationFrame);
  }
  return true;
}

let attached = false;
function attachCanvas(c) {
  if (attached) return;
  attached = true;
  setupCanvas(c);
  attachThrottle(c);
  requestAnimationFrame((t) => { lastT = t; loop(t); });
}

async function toggleParkWalk() {
  if (state.parkWalk) return returnToParkVehicle();
  if (state.paused || state.parkWalkLoading) return false;
  if (!parkWalkAvailable()) {
    // cerca del parque pero andando, o con un pedido encima: se dice por qué no
    if (state.parkZone) state.storyTip = t(state.carrying ? placeCopy("park.offerBusy") : "park.stop");
    return false;
  }
  const car = state.p;
  state.parkWalkLoading = true;
  const ready = await prepareParkPerspective();
  if (ready) preparePlayer(state.player, state.progress?.holiday?.gear);
  if (state.p !== car || !state.running) return false;
  state.parkWalkLoading = false;
  if (!ready || !beginParkWalk()) {
    state.storyTip = t(ready ? "park.noFooting" : "park.requires3d");
    return false;
  }
  return true;
}

async function enterWelcome(stillHere, entry = "welcome") {
  const ready = await enterOnFoot(stillHere, welcomeEntrance, { place: FARO_DESTINATION, weather: "sunny", entry });
  if (!ready) return false;
  study?.port("view");
  return true;
}
/** HISTORIA: la ciudad abierta, a pie en la explanada del Faro y con su vehículo parqueado al lado. El día corre solo. */
const enterStory = (stillHere) => enterOnFoot(stillHere, welcomeEntrance, { place: FARO_DESTINATION, weather: undefined, entry: "plaza", story: true });
const enterVilla = (stillHere) => enterOnFoot(stillHere, villaEntrance, { intro: "villa" });
const enterFeria = (stillHere) => enterOnFoot(stillHere, feriaEntrance, { place: FERIA_DESTINATION, intro: "feria" });
/** «El Faro · Año Nuevo»: la función y después la fiesta de la playa, a pie. */
const enterFaro = (stillHere) => enterOnFoot(stillHere, faroEntrance, { place: FARO_DESTINATION, intro: "faro" });
/** Entrar por un enlace o un código (`app/launch.js`): el regalo queda guardado antes de abrir el lugar. */
async function enterLaunch(link, stillHere) {
  setStageAct(link.act);      // quien llega con el enlace de DJ Urtech lo encuentra a él en la tarima
  // si el servidor de la cuenta no contesta, se entra igual: el regalo queda para la próxima
  const gift = link.gift && await economy.claimLaunch(link.id, link.gift, rideIds()).catch(() => false);
  if (!await { feria: enterFeria, villa: enterVilla, faro: enterFaro }[link.to](stillHere)) return false;
  if (gift && state.parkWalk) state.parkWalk.welcome = t(`launch.${link.id}.gift`);   // se dice al terminar de bajar
  return true;
}
const ARRIVAL = EFFECTS.view3d.cameras.arrival;
/** Espera a que los cuadros salgan parejos y no falte nadie por tallar, a lo sumo `stepMaxS`. */
async function evenFrames(stillHere) {
  const A = ARRIVAL, times = [], until = performance.now() + A.stepMaxS * 1000;
  for (let last = performance.now(); (performance.now() < until || ((stillsBusy() || groundWork.left) && performance.now() < until + A.buildMaxS * 1000)) && stillHere();) {
    await new Promise(requestAnimationFrame);
    const now = performance.now(); times.push(now - last); last = now;
    const run = times.slice(-A.evenFrames);
    if (run.length === A.evenFrames && !modelStats().pending && !stillsBusy() && !groundWork.left && Math.max(...run) < Math.min(...run) * A.evenK + A.evenMs) break;
  }
}
/** CARGAR DETRÁS DE LA PANTALLA: se pinta la bajada por adelantado —abajo, a medio camino y arriba— hasta que los cuadros
 *  salgan parejos y no falte nadie por tallar. Después la cámara queda arriba, lista para bajar de verdad. */
async function settleArrival(stillHere) {
  const I = state.parkWalk?.intro;
  if (!I) return;
  I.hold = true;
  for (const k of [1, 0.6, 0.3, 0]) {
    I.elapsed = I.duration * k;
    if (state.parkWalk) state.parkWalk.cam = null;
    await evenFrames(stillHere);
  }
  I.elapsed = 0; I.hold = false;
}
/** LA CARGA DE UNA FUNCIÓN, detrás del telón: se pinta por adelantado un cuadro de cada tramo —lo más lejano primero— hasta que salgan parejos, y la función empieza sin tirones. */
setShowLoader(async (show) => {
  if (!await prepareParkPerspective()) return false;
  for (const at of planNow().show.probes) {
    if (state.nativityShow !== show) return false;
    show.probe = at;
    await new Promise(requestAnimationFrame);
    const { x, y } = showCamera();
    await W.ready(x, y, state.cam.vw || 1600, state.cam.vh || 1000);
    await evenFrames(() => state.nativityShow === show && !state.paused);
  }
  return true;
});

/** Entrar de una vez a pie a un lugar, de noche y con sus luces: `entrance` dice dónde se aparece. */
async function enterOnFoot(stillHere, entrance, opts) {
  state.parkWalkLoading = true;
  try {
    if (!await prepareParkPerspective() || !stillHere()) return false;
    const spot = await entrance();
    if (!spot || !stillHere()) return false;
    // Dejar los mosaicos del lugar residentes antes de mostrar la cámara.
    await W.ready(spot.x, spot.y, state.cam.vw || 1600, state.cam.vh || 1000);
    if (!stillHere()) return false;
    state.armedBoosts = null;
    preparePlayer(state.player, state.progress?.holiday?.gear);
    state.arriving = true;
    startExplore({ ...spot, weather: "night", onFoot: true, ...opts });
    if (spot.host) {
      setAttract(false);
      const walk = state.parkWalk;
      walk.host = spot.host;
      const book = state.progress?.port;
      if (opts.entry === "welcome" && book?.intro === "drive") inviteToDrive(walk);
      else if (opts.entry !== "plaza") {
        walk.greeting = "hello";
        walk.revisit = opts.entry === "replay" && earned(book, FARO_DESTINATION);
      }
      // El saludo es fijo. Basta con preparar a las dos personas y la
      // primera vista, sin esperar las mallas de toda la ciudad.
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
    } else await settleArrival(stillHere);
    if (opts.intro === "villa" && stillHere()) await premiere(stillHere);
    if (opts.intro === "faro" && stillHere()) await premiere(stillHere, PLANS.ano);
    return stillHere();
  } finally {
    state.parkWalkLoading = false;
    state.arriving = false;
  }
}

export const Game = {
  enterWelcome, enterStory, enterVilla, enterFeria, enterFaro, enterPenalties, enterLaunch,
  state, VEHICLES, startArcade, startStage, startExplore,
  ...(captureAllowed ? { setCaptureView, setCameraMode, spotOn } : {}),
  // The estero's contents, for the console and for the checks in tools/. The
  // obstacles are a module array rather than state, so without this the only
  // way to assert anything about the tide is to infer it from the boat.
  crossingThings: () => esteroThings,
  // …and the derived course itself. The buoys, the gates and the measured lane
  // are computed from the route at runtime, so the only way a check in tools/
  // can assert that a mark is standing ON WATER is to be handed them.
  crossingChannel: (id) => channels().get(id) || null,
  crossingLaneAt: (id, s) => {
    const ch = channels().get(id);
    return ch ? laneAt(ch, s) : null;
  },
  // The ambient pools. They are module arrays rather than fields on `state`,
  // which is right for the sim and means nothing outside it — a console, a
  // check in tools/ — can otherwise see whether they are populated at all.
  pools: () => ({ traffic, pedestrians, gulls, boats, schools, animals }),
  tutorialDone, tutorialStepKey, setWeather, setVehicle, setTide,
  // el reloj del día, para los checks de tools/ (`smoke-walk-perf` fuerza un atardecer a mitad de la mezcla)
  setDayClock: (at) => setDayCycle(true, at),
  // …y una tormenta de verdad (la rampa, la lluvia, el tornado si `severity` pasa de `day.tornadoAbove`)
  forceStorm: (opts) => forceStorm(opts),
  // la puerta del muelle: el sim levanta la oferta, la UI la contesta.
  // `esteroMuelles` sale por aquí porque es lo único con lo que un check puede
  // AFIRMAR EL LUGAR además del hecho — un punto del mundo se ancla en la ruta
  // que el mundo emite, nunca en un píxel escrito a mano.
  crossTheEstero, declinePassage, esteroMuelles,
  // LOS PORTONES QUE SE ABREN SOLOS (`gates.js`): su estado vive en el módulo, así que un check de tools/
  // (`smoke-gate.mjs`) no tiene otra manera de afirmar que abrió, que cerró y que choca
  gates: { list: worldGates, open: gateOpen, leaves: gateLeaves, collide: collideGates },
  attachCanvas, attachTouch, driveControl, setDriveStick,
  get driveStickLevel() { return input.stickLevel; },
  // con el menú vuelve la precarga de la feria y la villa (`preload.js`)
  setAttract: (on) => { setAttract(on); if (on) preloadPlaces(); },
  enterShootout,
  toggleParkWalk, orbitParkWalk, zoomParkWalk, parkWalkAvailable, parkWalkNearVehicle, setParkWalkStick,
  // con la oferta a la vista, Three.js se va cargando (salvo con 2D en todo el mapa): el toque no espera la descarga
  // …y tu personaje se va tallando (`avatar/index.js`), para que al bajarte ya esté
  sfx,   // para las pruebas y la consola: qué está sonando (`sfx.mix`)
  setDjStream: (url) => sfx.setDjStream(url), setStageAct,
  preloadPlaces, preloadProgress, preloadHeld, preloadParts,
  prefetchParkWalk: () => { prefetchParkPerspective(); preloadPlayer(state.player, state.progress?.holiday?.gear); },
  // EL JUGADOR (`profile.js`): la UI lo pone al arrancar y al editar, el sim lo lee de `state.player`
  setPlayer: (player) => {
    state.player = player ? { name: player.name || "", avatar: player.avatar } : null;
    // tu personaje se talla de una vez: es tu chofer en las dos capas desde la primera vuelta
    preloadPlayer(state.player, state.progress?.holiday?.gear);
  },
  pause: () => { state.paused = !state.paused; },
  quit: () => { resetParkWalk(); resetNativityShow(); state.shootout = null; state.running = false; state.over = false; state.won = false; },
  resetProgress: () => {
    // wipe the save and rebuild the fresh default (economy fields included
    // via ensureEconomy inside loadProgress)
    try { localStorage.removeItem("churchill_progress_v1"); } catch (e) {}
    state.progress = loadProgress();
    saveProgress(); rebuildBarriers();
  },
};

if (typeof window !== "undefined") window.Game = Game;
