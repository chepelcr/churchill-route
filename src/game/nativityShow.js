// LAS FUNCIONES DE LA TEMPORADA — el nacimiento en el pesebre y el Año Nuevo en el Faro (`PLANS`), con un solo motor: las campanas,
// la cinemática, el final en que uno se queda y la foto.
//
// El nacimiento existe desde que el catálogo trae al Niño (`seasons.js`, con la hora del servidor); el Año Nuevo, entre sus fechas
// (`content/newYear.js`). Qué pasa y cuándo es data (`simulation.json → nativityShow` y `newYearShow`); aquí está el orden: repique → telón → cargar → función → telón → donde uno estaba.
// Quien entra a la villa y no la ha visto la encuentra ya cargada (`premiere`): la misma pantalla de carga de la villa
// se abre directo en la función. Mientras `showOwnsFrame()`, la partida no avanza y la cámara es de la función.
//
// El reloj de la función es la CANCIÓN: si un cuadro tarda, la cámara salta y no se despega de la música.
import SIM from "../content/simulation.json" with { type: "json" };
import AUDIO from "../assets/audio.json" with { type: "json" };
import { WORLD2D as W } from "../world2d/index.js";
import { activeNativity, faroFamily, seasonNow } from "../content/seasons.js";
import { newYearOn, newYearOpening, setNewYearStage } from "../content/newYear.js";
import { PX_PER_M as ppm } from "../domain/units.js";
import { EXPLORE_REALM, GAME_MODE } from "../domain/vocabulary.generated.js";
import { nativityHeight } from "../domain/nativity.js";
import { shotAt } from "../render/cameras/shots.js";
import { glide } from "../render/cameras/villaTour.js";
import { reliefAt } from "../render/centroRelief.js";
import { holdSky, releaseSky, setDayCycle, windSky } from "./daynight.js";
import { balconySpot, inviteToDrive } from "./faroWalk.js";
import { wavingAt } from "../avatar/gestures.js";
import { parade } from "./villa.js";
import { sfx } from "./audio.js";
import { pyro } from "./fireworks.js";
import { ambientFireworks } from "./newYear.js";
import { state } from "./state.js";

export const SHOW = SIM.nativityShow;
const BELLS = [...new Set(SHOW.peal.map(([, bell]) => bell))];
const SEEN_KEY = "churchill_nativity_v1";
const still = typeof window !== "undefined" ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** Ya nació el Niño: hay función. */
export const nativityOpen = () => !!activeNativity()?.infant;

/** LAS DOS FUNCIONES: su data (`show`), sus textos (`words`), la pantalla de carga (`cover`), cuándo hay, cuál edición es y desde
 *  cuándo se avisa en vivo. Van en orden: si no se ha visto ninguna, sale la primera. */
export const PLANS = {
  ano: { id: "ano", show: SIM.newYearShow, words: "newyear", cover: "ano", key: "churchill_newyear_v1", place: "faro",
    open: newYearOn, edition: () => SIM.newYearShow.year, liveAt: () => Date.parse(SIM.newYearShow.callAt) },
  nacimiento: { id: "nacimiento", show: SHOW, words: "nativity", cover: "nacimiento", key: SEEN_KEY, place: "villa",
    open: nativityOpen, edition: () => activeNativity()?.season, liveAt: () => activeNativity()?.revealAt },
};
/** La función que está en curso. */
export const planNow = () => state.nativityShow?.plan ?? PLANS.nacimiento;
const show = () => planNow().show;

const seenNow = {};   // sin almacenamiento, se recuerda por sesión
export function showSeen(plan) {
  const edition = plan.edition();
  if (edition && seenNow[plan.id] === edition) return true;
  try { return !!edition && localStorage.getItem(plan.key) === edition; } catch { return false; }
}
export const nativitySeen = () => showSeen(PLANS.nacimiento);
function markSeen() {
  const plan = planNow(), edition = plan.edition() ?? seenNow[plan.id];
  if (!edition) return;
  seenNow[plan.id] = edition;
  try { localStorage.setItem(plan.key, edition); } catch { /* modo privado */ }
}
/** La que sigue sola al entrar: la primera abierta que no se ha visto. */
// sola sale nada más la del nacimiento: a la de Año Nuevo invitan Piri (`nightfall`) y la portada
const nextPlan = () => (nativityOpen() && !showSeen(PLANS.nacimiento) ? PLANS.nacimiento : null);
/** ¿Se invita al Año Nuevo? En sus días (`newYearShow.opensUntil`), a quien no lo ha visto. */
export const invitesNewYear = () => newYearOpening() && !showSeen(PLANS.ano);
/** DEL SELLO DEL FARO A LA FIESTA: la cámara se abre sobre la torre, el cielo atardece hasta que es de noche y Piri avisa que se
 *  acerca el Año Nuevo (`newYearShow.dusk`). Devuelve false si no toca: sigue lo de siempre. */
export function nightfall(walk) {
  if (!invitesNewYear()) return false;
  inviteToDrive(walk);
  walk.greeting = "dusk"; walk.dusk = 0;
  const D = PLANS.ano.show.dusk;
  setDayCycle(true, D.sky[0], PLANS.ano.show.sky.moon);
  sfx.prepareShowSong(PLANS.ano.show.song);
  return true;
}
function darken(walk, dt) {
  const D = PLANS.ano.show.dusk, k = clamp01((walk.dusk += dt) / D.s);
  windSky(D.sky[0] + (D.sky[1] - D.sky[0]) * k * k * (3 - 2 * k));
}
/** Dónde está la cámara mientras anochece, o null cuando ya le toca a Piri. */
export function duskPose(walk) {
  const D = PLANS.ano.show.dusk, f = walk.greeting === "dusk" && walk.dusk < D.s && W.landmarkById("faro");
  if (!f) return null;
  const t = walk.dusk / D.s, [u, v, h, au, av, ah, fovDeg] = D.from.map((a, i) => a + (D.to[i] - a) * t), base = W.groundZAt(f.x, f.y);
  return { eye: [f.x + u * ppm, f.y + v * ppm, base + h], aim: [f.x + au * ppm, f.y + av * ppm, base + ah], up: [0, 0, 1], fovDeg, free: 1, cut: true };
}
/** «¡Vamos a verlo!»: la función, y al volver Piri sigue con el manejo. */
export function acceptNightfall(walk) {
  walk.greeting = "drive"; walk.partied = true;
  startNativity(false, PLANS.ano);
}

// ---- las campanas: se oyen igual en todo el puerto, manejando, a pie o en un menú -------------------------------
let strikes = [], pealAt = -Infinity;
/** CUANDO REPICA SE CALLA LO DEMÁS (la música de la villa, la radio): 1 mientras suenan las campanas, 0 cuando no. */
export function pealHush() {
  const s = (performance.now() - pealAt) / 1000;
  return clamp01(Math.min(s / 0.5, (SHOW.hushS - s) / 2));
}
export function ringPeal(k = 1) {
  silencePeal();
  pealAt = performance.now();
  strikes = SHOW.peal.map(([at, bell, force]) => setTimeout(() => { if (!state.paused) sfx.playAt(bell, force * k); }, at * 1000));
}
function silencePeal() { strikes.forEach(clearTimeout); strikes = []; pealAt = -Infinity; }

// ---- la función -------------------------------------------------------------------------------------------------
let load = null;     // la carga detrás del telón: la pone `index.js`, que es quien conoce al renderer
export const setShowLoader = (fn) => { load = fn; };
let entry = null;    // la entrada a Recorrer o a la villa que todavía no ha saludado: { wait, open }

/** Una partida nueva: lo que estuviera en curso se suelta, y si es Recorrer la Catedral saluda. */
export function resetNativityShow(greets = false) {
  if (state.nativityShow) {
    sfx.showSong(show().song, 0); releaseSky();
    if (state.nativityShow.drummer) Object.assign(parade, state.nativityShow.drummer);
  }
  silencePeal();
  state.nativityShow = null;
  entry = greets ? { wait: SHOW.startS, plan: nextPlan(), rings: nativityOpen() } : null;
}

/** ¿Se puede empezar ahora, en esta partida? */
export function canWatch(plan = PLANS.nacimiento) {
  const walk = state.parkWalk;
  return plan.open() && state.running && !state.over && !state.nativityShow && !state.shootout && !state.arriving
    && state.mode === GAME_MODE.EXPLORE && state.exploreRealm === EXPLORE_REALM.CIUDAD
    && !(walk && (walk.phase !== "walking" || walk.intro || walk.visit || walk.photo || walk.library));
}

/** «Vamos a ver» y «Ver nacimiento» (o «Ver la pólvora»). `bells`: con el repique antes, que es como empieza sola. */
export function startNativity(bells = false, plan = PLANS.nacimiento) {
  if (!canWatch(plan)) return false;
  if (!bells && plan === PLANS.nacimiento) ringPeal(0.8);
  entry = null;
  sfx.prepareShowSong(plan.show.song);
  state.nativityShow = { plan, phase: bells ? "bells" : "out", t: 0, curtain: 0, probe: null, cover: true };
  return true;
}

/** EL ESTRENO AL ENTRAR A PIE A LA VILLA O AL FARO: se carga detrás de la pantalla de «Preparando el parque» (`index.js → enterOnFoot`) y,
 *  al abrirse, lo primero que se ve es la función. Después se baja al parque como siempre. */
export async function premiere(stillHere, plan = PLANS.nacimiento) {
  const SHOW = plan.show;
  // al Faro se va a ver la pólvora: ésa sale siempre, y se puede saltar
  if (!plan.open() || (plan === PLANS.nacimiento && showSeen(plan)) || !load) return;
  entry = null;
  const S = state.nativityShow = { plan, phase: "load", t: 0, time: 0, probe: 0, curtain: 0, premiere: true, back: { x: state.cam.x, y: state.cam.y } };
  const mine = () => state.nativityShow === S && stillHere();
  sfx.prepareShowSong(SHOW.song);
  sfx.castBells(BELLS);
  holdSky(SHOW.sky.at, SHOW.sky.moon);
  const ok = await load(S).catch(() => false);
  for (const last = performance.now() + SHOW.loadMaxS * 1000; ok && mine() && sfx.ready && !sfx.prepareShowSong(SHOW.song) && performance.now() < last;) await new Promise(requestAnimationFrame);
  if (ok && mine()) S.ready = true;
  else if (state.nativityShow === S) { state.nativityShow = null; releaseSky(); }
}

// ---- a quien ya estaba adentro cuando nació ---------------------------------------------------------------------
const LIVE_MS = SHOW.liveMin * 60000;
const wasOpen = {};
let call = null;
/** ¿Hay que avisar «algo está pasando»? Devuelve cuál función, o null. La UI lo pregunta seguido: el cambio de cerrado a abierto con la hora recién
 *  cumplida es el aviso (abrir el juego más tarde no lo es: ésa ya es la entrada de siempre). */
export function nativityCall() {
  for (const plan of Object.values(PLANS)) {
    const at = plan.liveAt(), now = seasonNow(), live = plan.open() && now >= at;
    // a la medianoche se avisa aunque la función ya se haya visto: recién ahora es Año Nuevo
    if (live && wasOpen[plan.id] === false && (plan === PLANS.ano || !showSeen(plan)) && now - at < LIVE_MS) { call = plan; ringPeal(); }
    wasOpen[plan.id] = live;
  }
  if (state.nativityShow) call = null;
  return call;
}
export const dismissCall = () => { call = null; };
/** «Vamos a ver» desde la partida: empieza apenas se pueda (al bajarse del juego, por ejemplo). false: esta partida no
 *  es Recorrer, hay que ir a la villa. */
export function answerCall() {
  const plan = call;
  call = null;
  if (!state.running || state.mode !== GAME_MODE.EXPLORE || state.exploreRealm !== EXPLORE_REALM.CIUDAD || state.shootout) return false;
  entry = { wait: 0, plan: plan || PLANS.nacimiento, called: true };
  return true;
}

/** «Saltar» lleva al final, al Faro: calla la canción y suenan nada más las últimas campanas. Si todavía carga, llega ahí
 *  apenas esté. Antes de empezar («Ahora no») la suelta y queda el botón del pesebre. */
export function skipNativity() {
  const S = state.nativityShow;
  if (!S || S.phase === "back" || S.phase === "stay" || S.phase === "leave" || S.phase === "open") return;
  markSeen();
  if (S.phase === "bells") { state.nativityShow = null; return; }
  S.skip = true;
  if (S.phase === "show") toTheEnd(S);
}
function toTheEnd(S) {
  silencePeal();
  sfx.showSong(show().song, 0);
  S.dip = S.phase === "show" ? 1 : 0;
  S.time = Math.max(S.time, show().skipTo); S.phase = "stay"; S.t = 0; S.glow = 0;
}

/** «Volver a la villa»: la campana mayor se va apagando sobre el parque, con la música de la villa todavía callada. */
export function leaveNativity() {
  const S = state.nativityShow;
  if (S?.phase !== "stay") return;
  const left = (show().strikes || []).filter(([at]) => at > S.time);
  silencePeal();
  strikes = left.map(([at, bell, force]) => setTimeout(() => { if (!state.paused) sfx.playAt(bell, force); }, (at - S.time) * 1000));
  if (left.length) pealAt = performance.now() - (SHOW.hushS - 2 - (left.at(-1)[0] - S.time)) * 1000;
  S.phase = "leave"; S.t = 0;
}
/** «Seguir en la explanada»: se queda a pie, sin que Piri lo lleve a manejar. */
export function stayAtFaro() { if (state.parkWalk) state.parkWalk.greeting = null; leaveNativity(); }
/** «Tomarme una foto»: tu personaje se para junto al Niño y la cámara se acerca. La toma `three/index.js → capturePhoto`. */
export function poseNativity() { const S = state.nativityShow; if (S?.phase === "stay") S.photo ??= { subject: true }; }
/** La pólvora de este cuadro (`three/fireworks.js`): { time, fire, place }, con los metros de la escena puestos en el mundo; fuera de
 *  la función, la de fondo de la fiesta de Año Nuevo (`newYear.js`). */
export function showFireworks() {
  const at = showOnStage() && placeAt(stageTime());
  if (!at) return state.parkWalk && !state.nativityShow ? ambientFireworks(state.parkWalk.place) : null;
  const c = Math.cos(at.angle), s = Math.sin(at.angle), base = W.groundZAt(at.x, at.y);
  return { time: stageTime(), fire: pyro(show().fireworks), place: (u, v, h) => [at.x / ppm + u * c - v * s, base + h, at.y / ppm + u * s + v * c] };
}
const guest = {}, YEAR_BEATS = AUDIO.villa.songs[SIM.newYearShow.song].bpm / 60;
/** Tu personaje en la escena: { owner, x, y, facing, baseM, arms, mood, ph }, o null. En el Año Nuevo está en el mirador del Faro toda la
 *  función, saludando (`newYearShow.hero`); para la foto, junto al Niño o frente al año en luces, mirando a la cámara. */
export function showGuest() {
  const S = state.nativityShow, at = S && showOnStage() && placeAt(stageTime()), SHOW = show();
  if (!at) return null;
  if (!S.photo) {
    const H = SHOW.hero;
    if (!H) return null;
    const time = stageTime(), { x, y, ang, floor } = balconySpot(H.deg);
    return { owner: guest, x, y, facing: ang, baseM: floor, arms: H.dance, mood: "joy", ph: time * YEAR_BEATS / H.counts * Math.PI * 2, waving: wavingAt(H.waves, time) };
  }
  const c = Math.cos(at.angle), s = Math.sin(at.angle), [u, v] = SHOW.photo.spot, [eu, ev] = SHOW.photo.view;
  const du = (eu - u) * 0.6, dv = ev - v;
  return { owner: guest, x: at.x + (u * c - v * s) * ppm, y: at.y + (u * s + v * c) * ppm, facing: Math.atan2(du * s + dv * c, du * c - dv * s),  baseM: SHOW.family?.plinthM[2] ?? 0, mood: "happy" };
}

export const showOwnsFrame = () => !!state.nativityShow && state.nativityShow.phase !== "bells" && state.nativityShow.phase !== "open";
/** Se está pintando la función (y no todavía, o ya de nuevo, la partida). */
export const showOnStage = () => ["load", "show", "stay", "leave"].includes(state.nativityShow?.phase);

/** En qué segundo va lo que se pinta: la función, o el cuadro que se está cargando. */
const stageTime = () => state.nativityShow.probe ?? state.nativityShow.time ?? 0;

/** El Niño de una escena, o null: durante la función la cuna está vacía hasta que nace. */
export function cribInfant(item) {
  if (item.kind === "nativity" && planNow() === PLANS.nacimiento && showOnStage() && stageTime() < SHOW.birthS) return null;
  return item.infant;
}

const actAt = (time) => Object.keys(show().acts).findLast((id) => show().acts[id].from <= time) ?? Object.keys(show().acts)[0];
/** EL MARCO DE CADA ACTO: { x, y, angle } en px. En el Faro, el del nacimiento es la tarima de la familia; el de Año Nuevo, la
 *  torre, derecho con el mundo: +u al este y +v al sur. */
const tower = {};
function placeAt(time) {
  if (actAt(time) !== "faro") return activeNativity();
  if (planNow() === PLANS.nacimiento) return faroFamily();
  const f = W.landmarkById("faro");
  return f ? Object.assign(tower, { x: f.x, y: f.y, angle: 0 }) : null;
}

/** La cámara de la función: { eye, aim, up, fovDeg, free } en px y metros, o null. `aspect`: el ancho entre el alto. */
export function nativityPose(aspect = 2) {
  if (!showOnStage()) return null;
  const SHOW = show(), time = stageTime(), A = SHOW.acts[actAt(time)];
  const at = placeAt(time);
  if (!at) return null;
  const t = still.matches ? A.stills.findLast((s) => s <= time) ?? A.stills[0] : time;
  const near = state.nativityShow.frame || 0, ease = near * near * (3 - 2 * near);
  const [u, v, h, au, av, ah, fov] = (A.shots ? shotAt(A.shots, t, A.toS) : glide(A.keys, t)).map((k, i) => k + (SHOW.photo.view[i] - k) * ease);
  const c = Math.cos(at.angle), s = Math.sin(at.angle), base = W.groundZAt(at.x, at.y) + reliefAt(at.x, at.y);
  const point = (p, q, z) => [at.x + (p * c - q * s) * ppm, at.y + (p * s + q * c) * ppm, base + z];
  // en una pantalla vertical la misma apertura deja afuera los costados: se abre un poco
  return { eye: point(u, v, h), aim: point(au, av, ah), up: [0, 0, 1], fovDeg: fov * (aspect < 1 ? 1.22 : 1), free: 1, cut: true };
}

// EL TAMBORILERO deja su desfile y le toca al Niño, a un lado de la cuna, al compás de la canción
const BEATS = AUDIO.villa.songs[SHOW.song].bpm / 60;
function seatDrummer(S) {
  const at = planNow() === PLANS.nacimiento && activeNativity();
  if (!at || !parade.path.length) return;
  S.drummer ??= { x: parade.x, y: parade.y, angle: parade.angle, baseM: 0 };
  const [u, v, facing] = SHOW.drummer, c = Math.cos(at.angle), s = Math.sin(at.angle);
  parade.x = at.x + (u * c - v * s) * ppm; parade.y = at.y + (u * s + v * c) * ppm;
  parade.angle = at.angle + facing * Math.PI / 180;
  parade.beat = (S.time || 0) * BEATS;
  // parado en el tablado del pesebre, no en el suelo de abajo
  parade.baseM = nativityHeight(u, v, 0) + W.groundZAt(at.x, at.y) + reliefAt(at.x, at.y) - W.groundZAt(parade.x, parade.y) - reliefAt(parade.x, parade.y);
}

const COVER_OUT_S = 0.5;   // lo que tarda en irse la pantalla de carga (`styles.css → boot-out`)
function advance(S, dt) {
  const SHOW = S.plan.show, boomK = SHOW.boomK ?? 1;
  const before = S.time;
  // con la canción sonando manda ella; sin audio (o en silencio), el reloj del juego
  const song = S.skip ? null : sfx.showSong(SHOW.song, SHOW.musicLevel);
  S.time = song === null ? before + dt : Math.max(before, song);
  for (const [at, bell, force] of SHOW.strikes || []) if (before < at && S.time >= at) sfx.playAt(bell, force);
  for (const [sound, force] of pyro(SHOW.fireworks).sounds(before, S.time)) sfx.playAt(sound, force * boomK);
  if (S.cover && (S.opened = (S.opened || 0) + dt) > COVER_OUT_S) S.cover = false;
  // el telón: baja y sube en el corte entre dos actos (y al saltar)
  S.curtain = S.dip = Math.max(0, (S.dip || 0) - dt / SHOW.dipS);
  for (const { from } of Object.values(SHOW.acts)) if (from > 0) S.curtain = Math.max(S.curtain, 1 - Math.abs(S.time - from) / SHOW.dipS);
  // el resplandor del nacimiento
  S.glow = !SHOW.birthS || S.time < SHOW.birthS - 0.5 ? 0 : S.time < SHOW.birthS ? (S.time - SHOW.birthS + 0.5) / 0.5
    : clamp01(1 - (S.time - SHOW.birthS) / SHOW.glowS);
  // al final no se quita sola: se queda ahí hasta que uno vuelve (`leaveNativity`) o se toma una foto
  if (S.phase === "show" && S.time >= SHOW.endS) { S.phase = "stay"; S.t = 0; markSeen(); }
  S.frame = clamp01((S.frame || 0) + (S.photo ? dt : -dt) / SHOW.photo.moveS);
}

/** Una vez por paso del sim. */
export function updateNativityShow(dt) {
  const S = state.nativityShow;
  if (!S) {
    if (state.parkWalk?.greeting === "dusk") darken(state.parkWalk, dt);
    if (entry && state.parkWalk?.greeting) entry = null;   // primero la bienvenida de Piri: la función queda en su botón
    if (!entry || !canWatch(entry.plan ?? undefined)) return;
    entry.wait -= dt;
    if (entry.wait > 0) return;
    // quien ya estaba jugando cuando nació no pierde el control: le avisa `ui/NativityShow.jsx`
    const { plan, rings, called } = entry;
    entry = null;
    if (called) { startNativity(false, plan); return; }
    if (!rings && !plan) return;
    ringPeal();
    if (plan && !showSeen(plan) && state.parkWalk?.place !== "feria") startNativity(true, plan);
    return;
  }
  S.t += dt;
  const SHOW = S.plan.show;
  if (showOnStage()) seatDrummer(S);
  switch (S.phase) {
    case "bells":
      if (S.t >= SHOW.bellsS) { S.phase = "out"; S.t = 0; }
      break;
    case "out":
      // la pantalla de carga ya está puesta (`cover`): se le da un momento a pintarse antes de armar la escena
      if (S.t < 0.25) break;
      S.back = { x: state.cam.x, y: state.cam.y };
      S.phase = "load"; S.t = 0; S.time = 0; S.probe = 0;
      holdSky(SHOW.sky.at, SHOW.sky.moon);
      Promise.resolve(load?.(S)).then((ok) => { S.ready = !!ok; S.failed = !ok; }, () => { S.failed = true; });
      break;
    case "load":
      if (state.arriving) break;   // todavía detrás de la pantalla de carga de la villa
      if (S.failed) {
        S.cover = false; S.curtain = 1;
        S.phase = "leave"; S.t = SHOW.fadeS; break;
      }
      // la canción se toca fuera de línea mientras tanto; si no llega, la función va sin ella
      if (S.ready && (sfx.prepareShowSong(SHOW.song) || S.premiere || S.t > SHOW.loadMaxS || !sfx.ready)) { S.probe = null; if (S.skip) toTheEnd(S); else { S.phase = "show"; S.t = 0; } }
      break;
    case "show": case "stay":
      advance(S, dt);
      break;
    case "leave":
      S.curtain = Math.max(S.curtain, clamp01(S.t / SHOW.fadeS));
      if (!S.skip) sfx.showSong(SHOW.song, 0.001 + SHOW.musicLevel * (1 - S.curtain));
      if (S.curtain < 1) break;
      sfx.showSong(SHOW.song, 0);
      releaseSky();
      state.cam.x = S.back.x; state.cam.y = S.back.y;
      if (S.drummer) Object.assign(parade, S.drummer);
      if (state.parkWalk) state.parkWalk.cam = null;
      S.phase = "back"; S.t = 0;
      break;
    case "back":
      if (S.t >= SHOW.fadeS && W.tileResident(S.back.x, S.back.y)) { S.phase = "open"; S.t = 0; }
      break;
    case "open":
      S.curtain = 1 - clamp01(S.t / SHOW.fadeS);
      if (S.curtain <= 0) state.nativityShow = null;
      break;
  }
}

/** Dónde está parada la cámara del mundo durante la función: de ahí salen los mosaicos y la vida de alrededor. */
export function showCamera() {
  const S = state.nativityShow;
  if (S.phase === "back") return S.back;
  return (showOnStage() && placeAt(stageTime())) || state.cam;
}

/** NADIE SE ATRAVIESA EN LA ESCENA: { x, y, r } en px de donde no se pinta a quien pasea por ahí, o null fuera de la función. */
export function stageClearing() {
  if (!showOnStage()) return null;
  const r = show().acts[actAt(stageTime())].clearM * ppm, at = r && placeAt(stageTime());
  return at ? { x: at.x, y: at.y, r } : null;
}

/** Cerca del pesebre, a pie: donde se ofrece volver a verla. */
export function nearNativity(walk = state.parkWalk) {
  const at = activeNativity();
  if (!walk?.actor || !at) return false;
  const c = Math.cos(at.angle), s = Math.sin(at.angle), dx = (walk.actor.x - at.x) / ppm, dy = (walk.actor.y - at.y) / ppm;
  const u = dx * c + dy * s, v = dy * c - dx * s;
  return u > -13 && u < 13 && v > -14 && v < 19;
}

setNewYearStage(() => planNow() === PLANS.ano && showOnStage());
/** En qué segundo va la canción de la función en el Faro, para que la gente de la playa baile con ella; null fuera. */
export const beachShowS = () => (planNow() === PLANS.ano && showOnStage() ? stageTime() : null);
/** Cerca de la fiesta de la playa del Faro, a pie: donde se ofrece ver la pólvora. */
export function nearBeachParty(walk = state.parkWalk) {
  const f = walk?.actor && walk.place === "faro" && walk.towerZ == null && W.landmarkById("faro");
  return !!f && Math.hypot(walk.actor.x - f.x, walk.actor.y - f.y) < 26 * ppm;
}
