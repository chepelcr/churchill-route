// EL NACIMIENTO — las campanas de la Catedral, la cinemática del pesebre y el final en el Faro.
//
// Existe desde que el catálogo trae al Niño (`seasons.js`, con la hora del servidor). Qué pasa y cuándo es data
// (`simulation.json → nativityShow`); aquí está el orden: repique → telón → cargar → función → telón → donde uno estaba.
// Quien entra a la villa y no la ha visto la encuentra ya cargada (`premiere`): la misma pantalla de carga de la villa
// se abre directo en la función. Mientras `showOwnsFrame()`, la partida no avanza y la cámara es de la función.
//
// El reloj de la función es la CANCIÓN: si un cuadro tarda, la cámara salta y no se despega de la música.
import SIM from "../content/simulation.json" with { type: "json" };
import AUDIO from "../assets/audio.json" with { type: "json" };
import { WORLD2D as W } from "../world2d/index.js";
import { activeNativity, faroFamily, seasonNow } from "../content/seasons.js";
import { PX_PER_M as ppm } from "../domain/units.js";
import { EXPLORE_REALM, GAME_MODE } from "../domain/vocabulary.generated.js";
import { nativityHeight } from "../domain/nativity.js";
import { glide } from "../render/cameras/villaTour.js";
import { reliefAt } from "../render/centroRelief.js";
import { holdSky, releaseSky } from "./daynight.js";
import { parade } from "./villa.js";
import { sfx } from "./audio.js";
import { fireworkSounds } from "./fireworks.js";
import { state } from "./state.js";

export const SHOW = SIM.nativityShow;
const BELLS = [...new Set(SHOW.peal.map(([, bell]) => bell))];
const SEEN_KEY = "churchill_nativity_v1";
const still = typeof window !== "undefined" ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** Ya nació el Niño: hay función. */
export const nativityOpen = () => !!activeNativity()?.infant;

let seenNow = null;   // sin almacenamiento, se recuerda por sesión
export function nativitySeen() {
  const season = activeNativity()?.season;
  if (seenNow === season) return true;
  try { return !!season && localStorage.getItem(SEEN_KEY) === season; } catch { return false; }
}
function markSeen() {
  seenNow = activeNativity()?.season ?? seenNow;
  try { localStorage.setItem(SEEN_KEY, seenNow); } catch { /* modo privado */ }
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
    sfx.showSong(SHOW.song, 0); releaseSky();
    if (state.nativityShow.drummer) Object.assign(parade, state.nativityShow.drummer);
  }
  silencePeal();
  state.nativityShow = null;
  entry = greets ? { wait: SHOW.startS, open: nativityOpen() } : null;
}

/** ¿Se puede empezar ahora, en esta partida? */
export function canWatch() {
  const walk = state.parkWalk;
  return nativityOpen() && state.running && !state.over && !state.nativityShow && !state.shootout && !state.arriving
    && state.mode === GAME_MODE.EXPLORE && state.exploreRealm === EXPLORE_REALM.CIUDAD
    && !(walk && (walk.phase !== "walking" || walk.intro || walk.visit || walk.photo || walk.library));
}

/** «Vamos a ver» y «Ver nacimiento». `bells`: con el repique antes, que es como empieza sola. */
export function startNativity(bells = false) {
  if (!canWatch()) return false;
  if (!bells) ringPeal(0.8);
  entry = null;
  sfx.prepareShowSong(SHOW.song);
  state.nativityShow = { phase: bells ? "bells" : "out", t: 0, curtain: 0, probe: null, cover: true };
  return true;
}

/** EL ESTRENO AL ENTRAR A LA VILLA: se carga detrás de la pantalla de «Preparando el parque» (`index.js → enterOnFoot`) y,
 *  al abrirse, lo primero que se ve es la función. Después se baja al parque como siempre. */
export async function premiere(stillHere) {
  if (!nativityOpen() || nativitySeen() || !load) return;
  entry = null;
  const S = state.nativityShow = { phase: "load", t: 0, time: 0, probe: 0, curtain: 0, premiere: true, back: { x: state.cam.x, y: state.cam.y } };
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
let wasOpen = false, call = false;
/** ¿Hay que avisar «algo está pasando»? La UI lo pregunta seguido: el cambio de cerrado a abierto con la hora recién
 *  cumplida es el aviso (abrir el juego más tarde no lo es: ésa ya es la entrada de siempre). */
export function nativityCall() {
  const open = nativityOpen();
  if (open && !wasOpen && !nativitySeen() && seasonNow() - activeNativity().revealAt < LIVE_MS) { call = true; ringPeal(); }
  wasOpen = open;
  if (state.nativityShow) call = false;
  return call;
}
export const dismissCall = () => { call = false; };
/** «Vamos a ver» desde la partida: empieza apenas se pueda (al bajarse del juego, por ejemplo). false: esta partida no
 *  es Recorrer, hay que ir a la villa. */
export function answerCall() {
  call = false;
  if (!state.running || state.mode !== GAME_MODE.EXPLORE || state.exploreRealm !== EXPLORE_REALM.CIUDAD || state.shootout) return false;
  entry = { wait: 0, open: true, called: true };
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
  sfx.showSong(SHOW.song, 0);
  S.dip = S.phase === "show" ? 1 : 0;
  S.time = Math.max(S.time, SHOW.skipTo); S.phase = "stay"; S.t = 0; S.glow = 0;
}

/** «Volver a la villa»: la campana mayor se va apagando sobre el parque, con la música de la villa todavía callada. */
export function leaveNativity() {
  const S = state.nativityShow;
  if (S?.phase !== "stay") return;
  const left = SHOW.strikes.filter(([at]) => at > S.time);
  silencePeal();
  strikes = left.map(([at, bell, force]) => setTimeout(() => { if (!state.paused) sfx.playAt(bell, force); }, (at - S.time) * 1000));
  if (left.length) pealAt = performance.now() - (SHOW.hushS - 2 - (left.at(-1)[0] - S.time)) * 1000;
  S.phase = "leave"; S.t = 0;
}
/** «Tomarme una foto»: tu personaje se para junto al Niño y la cámara se acerca. La toma `three/index.js → capturePhoto`. */
export function poseNativity() { const S = state.nativityShow; if (S?.phase === "stay") S.photo ??= { subject: true }; }
/** La pólvora de este cuadro (`three/fireworks.js`): { time, place }, con los metros de la familia puestos en el mundo. */
export function showFireworks() {
  const at = showOnStage() && actAt(stageTime()) === "faro" && faroFamily();
  if (!at) return null;
  const c = Math.cos(at.angle), s = Math.sin(at.angle), base = W.groundZAt(at.x, at.y);
  return { time: stageTime(), place: (u, v, h) => [at.x / ppm + u * c - v * s, base + h, at.y / ppm + u * s + v * c] };
}
const guest = {};
/** Tu personaje en la escena: { owner, x, y, facing, baseM }, mirando a la cámara, o null. */
export function showGuest() {
  const S = state.nativityShow, at = S?.photo && showOnStage() && faroFamily();
  if (!at) return null;
  const c = Math.cos(at.angle), s = Math.sin(at.angle), [u, v] = SHOW.photo.spot, [eu, ev] = SHOW.photo.view;
  const du = (eu - u) * 0.6, dv = ev - v;
  return { owner: guest, x: at.x + (u * c - v * s) * ppm, y: at.y + (u * s + v * c) * ppm, facing: Math.atan2(du * s + dv * c, du * c - dv * s), baseM: SHOW.family.plinthM[2] };
}

export const showOwnsFrame = () => !!state.nativityShow && state.nativityShow.phase !== "bells" && state.nativityShow.phase !== "open";
/** Se está pintando la función (y no todavía, o ya de nuevo, la partida). */
export const showOnStage = () => ["load", "show", "stay", "leave"].includes(state.nativityShow?.phase);

/** En qué segundo va lo que se pinta: la función, o el cuadro que se está cargando. */
const stageTime = () => state.nativityShow.probe ?? state.nativityShow.time ?? 0;

/** El Niño de una escena, o null: durante la función la cuna está vacía hasta que nace. */
export function cribInfant(item) {
  if (item.kind === "nativity" && showOnStage() && stageTime() < SHOW.birthS) return null;
  return item.infant;
}

const actAt = (time) => (time >= SHOW.acts.faro.from ? "faro" : "pesebre");

/** La cámara de la función: { eye, aim, up, fovDeg, free } en px y metros, o null. `aspect`: el ancho entre el alto. */
export function nativityPose(aspect = 2) {
  if (!showOnStage()) return null;
  const time = stageTime(), act = actAt(time), A = SHOW.acts[act];
  const at = act === "faro" ? faroFamily() : activeNativity();
  if (!at) return null;
  const t = still.matches ? A.stills.findLast((s) => s <= time) ?? A.stills[0] : time;
  const near = state.nativityShow.frame || 0, ease = near * near * (3 - 2 * near);
  const [u, v, h, au, av, ah, fov] = glide(A.keys, t).map((k, i) => k + (SHOW.photo.view[i] - k) * ease);
  const c = Math.cos(at.angle), s = Math.sin(at.angle), base = W.groundZAt(at.x, at.y) + reliefAt(at.x, at.y);
  const point = (p, q, z) => [at.x + (p * c - q * s) * ppm, at.y + (p * s + q * c) * ppm, base + z];
  // en una pantalla vertical la misma apertura deja afuera los costados: se abre un poco
  return { eye: point(u, v, h), aim: point(au, av, ah), up: [0, 0, 1], fovDeg: fov * (aspect < 1 ? 1.22 : 1), free: 1, cut: true };
}

// EL TAMBORILERO deja su desfile y le toca al Niño, a un lado de la cuna, al compás de la canción
const BEATS = AUDIO.villa.songs[SHOW.song].bpm / 60;
function seatDrummer(S) {
  const at = activeNativity();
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
  const before = S.time;
  // con la canción sonando manda ella; sin audio (o en silencio), el reloj del juego
  const song = S.skip ? null : sfx.showSong(SHOW.song, SHOW.musicLevel);
  S.time = song === null ? before + dt : Math.max(before, song);
  for (const [at, bell, force] of SHOW.strikes) if (before < at && S.time >= at) sfx.playAt(bell, force);
  for (const [sound, force] of fireworkSounds(before, S.time)) sfx.playAt(sound, force);
  if (S.cover && (S.opened = (S.opened || 0) + dt) > COVER_OUT_S) S.cover = false;
  // el telón: baja y sube en el corte al Faro (y al saltar)
  const cut = SHOW.acts.faro.from;
  S.curtain = Math.max(S.dip = Math.max(0, (S.dip || 0) - dt / SHOW.dipS), 1 - Math.abs(S.time - cut) / SHOW.dipS, 0);
  // el resplandor del nacimiento
  S.glow = S.time < SHOW.birthS - 0.5 ? 0 : S.time < SHOW.birthS ? (S.time - SHOW.birthS + 0.5) / 0.5
    : clamp01(1 - (S.time - SHOW.birthS) / SHOW.glowS);
  // al final no se quita sola: se queda en el Faro hasta que uno vuelve (`leaveNativity`) o se toma una foto
  if (S.phase === "show" && S.time >= SHOW.endS) { S.phase = "stay"; S.t = 0; markSeen(); }
  S.frame = clamp01((S.frame || 0) + (S.photo ? dt : -dt) / SHOW.photo.moveS);
}

/** Una vez por paso del sim. */
export function updateNativityShow(dt) {
  const S = state.nativityShow;
  if (!S) {
    if (!entry || !canWatch()) return;
    entry.wait -= dt;
    if (entry.wait > 0) return;
    // quien ya estaba jugando cuando nació no pierde el control: le avisa `ui/NativityShow.jsx`
    const { open, called } = entry;
    entry = null;
    if (called) { startNativity(); return; }
    if (!open) return;
    ringPeal();
    if (!nativitySeen() && state.parkWalk?.place !== "feria") startNativity(true);
    return;
  }
  S.t += dt;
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
  return (showOnStage() && (actAt(stageTime()) === "faro" ? faroFamily() : activeNativity())) || state.cam;
}

/** NADIE SE ATRAVIESA EN LA ESCENA: { x, y, r } en px de donde no se pinta a quien pasea por ahí, o null fuera de la función. */
export function stageClearing() {
  if (!showOnStage()) return null;
  const act = actAt(stageTime()), at = act === "faro" ? faroFamily() : activeNativity();
  return at && { x: at.x, y: at.y, r: SHOW.acts[act].clearM * ppm };
}

/** Cerca del pesebre, a pie: donde se ofrece volver a verla. */
export function nearNativity(walk = state.parkWalk) {
  const at = activeNativity();
  if (!walk?.actor || !at) return false;
  const c = Math.cos(at.angle), s = Math.sin(at.angle), dx = (walk.actor.x - at.x) / ppm, dy = (walk.actor.y - at.y) / ppm;
  const u = dx * c + dy * s, v = dy * c - dx * s;
  return u > -13 && u < 13 && v > -14 && v < 19;
}
