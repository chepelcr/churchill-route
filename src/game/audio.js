// Procedural WebAudio SFX. Every call on `sfx` is a safe
// no-op until the AudioContext unlocks on the first user gesture (autoplay
// policy) and when imported outside a browser (inventory script safety).
//
// One-shots build tiny throwaway node graphs; the continuous engine and
// drift voices are created once and steered with setTargetAtTime.
import { ENGINE_VOICES } from "./vehicles.js";
import AUDIO from "../assets/audio.json" with { type: "json" };
import SIM from "../content/simulation.json" with { type: "json" };
import FERIA from "../render/c2d/feriaAssets.json" with { type: "json" };
import {
  encodeWav, noise as noiseStep, playRecipe, recipeDuration, renderRecipe,
  seededNoise, tone as toneStep,
  castBells,
} from "../audio/recipe.js";
import { createRadio } from "../audio/radio.js";
import { beatOf, createDjSet, songAt } from "../audio/djSet.js";
import { createPlaylist, createShelf } from "../audio/recorded.js";
import { createLiveDesk, openMesa } from "../audio/liveDesk.js";
import { newYearOn } from "../content/newYear.js";
import { STAGE_ACT } from "../domain/vocabulary.generated.js";
import { isOrchestra, setStageAct, stageAct } from "./stageAct.js";
import { tuning } from "./tuning.js";
import { renderSong } from "../audio/carol.js";

const MUTE_KEY = "churchill_muted_v1";
const VOL_KEY = "churchill_volume_v1";
const GROUP_KEY = (g) => `churchill_${g}_vol_v1`;   // churchill_music_vol_v1, churchill_sfx_vol_v1
const STATION_KEY = "churchill_station_v1";
const GROUPS = Object.fromEntries(
  Object.entries(AUDIO.mixer.groups || {}).filter(([id]) => !id.startsWith("_")));
const RADIO = AUDIO.radio || { order: [], default: null, level: 0.5, duck: 0.9 };
const BROWSER = typeof window !== "undefined";

let ctx = null;         // AudioContext, created on first gesture
let master = null;      // master gain (mute = 0)
// THE BUSES. There was exactly ONE gain node in this game until 2026-08-14 —
// the master — so mixing was not something you could do badly, it was something
// you could not do at all: ambience could not be set quieter than the SFX.
// Every bus ships at 1.0 and a gain of 1 in series is arithmetically
// transparent, so the balance is unchanged by their existence.
//   voice -> bus -> master -> destination
// `master` is what mute and the volume slider drive; the buses are the mix.
const buses = {};       // { sfx, engine, ambience, music }
let noiseBuf = null;    // shared 1s white-noise buffer (seeded in renderOffline)
let engineV = null;     // { oscA, oscB, filter, gain }
let driftV = null;      // { src, filter, gain }
let fountainV = null;   // { jet, spray, body, level } — a PARK fountain
let poolV = null;       // { lap, edge, level }        — the Balneario
let wavesV = null;
let ridesV = [];        // [{ id, motor, sub, cut, … }] — los juegos de la feria que se oyen a la vez
let isleV = [];          // los parlantes de la isla: { f, g, lfo, deep }
let iceCreamV = null;   // { gain, nextAt } — cart melody while carrying
// EL DJ EN VIVO (`audio.json → voices.dj.source: "stream"`): un `<audio>` que entra por el MISMO filtro y la misma ganancia
// que el set procedural, así que acercarse se oye igual. Lejos se suelta, para no gastar datos y volver a entrar en vivo.
const DJ = AUDIO.voices.dj;
// LO QUE SUENA EN LA TARIMA, según quién toca (`game/stageAct.js`): la lista de la orquesta, con su descanso para el aplauso; o el set de DJ Urtech,
// que en la fiesta de fin de año es de cumbia, swing criollo, calipso y tambito (`voices.dj.party`)
// (grabadas por la orquesta: `recording`; las de siempre, que son de sintetizador, las toca la banda del juego)
const DJ_SET = { ...DJ, get restS() { return isOrchestra() ? DJ.orchestra.restS : 0; }, get songs() { return isOrchestra() ? ORCHESTRA : newYearOn() ? DJ.party.songs : DJ.songs; } };
let djUrl = DJ.source === "stream" ? DJ.streamUrl : "", live = null, liveRetryAt = 0;
function djLiveStop() {
  if (!live) return;
  const { el, node } = live;
  live = null;
  node.disconnect(); el.pause(); el.removeAttribute("src"); el.load();
}
/** ¿Está sonando la transmisión? La conecta al acercarse (`near`) y la suelta al alejarse. */
function djLive(near) {
  if (!djUrl || !near) { if (live) djLiveStop(); return false; }
  if (!live && Date.now() >= liveRetryAt) {
    const el = new Audio();
    el.crossOrigin = "anonymous"; el.preload = "none"; el.src = djUrl;
    const node = ctx.createMediaElementSource(el), me = live = { el, node, on: false };
    node.connect(djV.filter);
    const fail = () => { if (live !== me) return; djLiveStop(); liveRetryAt = Date.now() + DJ.retryS * 1000; };
    el.addEventListener("playing", () => { me.on = true; });
    el.addEventListener("waiting", () => { me.on = false; });
    el.addEventListener("error", fail); el.addEventListener("ended", fail);
    el.play().catch(fail);
  }
  return !!live?.on;
}
let djV = null;         // { gain, filter, level, act, set } — la tarima de la feria
// LA VILLA NAVIDEÑA (`audio.json → villa`): sus canciones en ciclo. Una sola reproducción para todos los parlantes,
// que se pausa al salir del parque y sigue donde iba al volver
const VILLA = AUDIO.villa || { playlist: [], songs: {}, level: 0.75 };
const SHOW_SONGS = [SIM.nativityShow.song, SIM.newYearShow.song];
// LAS CANCIONES GRABADAS POR LA ORQUESTA, estén en la lista que estén (la fiesta de la feria, una emisora, los parlantes del Faro)
const BAND = [...DJ.party.songs, ...(AUDIO.radio?.songs || [])], bandSong = (id) => BAND.find((s) => s.id === id);
const ORCHESTRA = DJ.orchestra.playlist.map(bandSong);
// En la fiesta la orquesta abre con «El Año Viejo»; si no, cada visita empieza la lista en otra de sus canciones, y de ahí sigue en orden.
function stageSet(dest, desk) {
  const first = isOrchestra() && newYearOn() ? 0 : Math.floor(Math.random() * DJ_SET.songs.length);
  return createDjSet(ctx, dest, noiseBuf, DJ_SET, first, createShelf(openStageSong), desk);
}
// LA ORQUESTA DE CERCA (`audio/liveDesk.js`): cada músico en el orden de la tarima
const SEATS = FERIA.dj.view3d.band.players.map((P) => P.id);
let beachV = null;      // los parlantes de la playa del Faro: { list, ears }
let villaGain = null, showGain = null, villaIndex = 0;
const villaTracks = {};   // id → descarga comprimida, búfer de reproducción y posición
let radioSets = {};      // emisora con `playlist` -> { gain, set }: las canciones grabadas
let radioV = null;      // createRadio(…) — the stations, on the music bus

function loadMuted() {
  try { return localStorage.getItem(MUTE_KEY) === "1"; } catch { return false; }
}
function saveMuted(m) {
  try { localStorage.setItem(MUTE_KEY, m ? "1" : "0"); } catch { /* private mode */ }
}
function loadVolume() {
  try {
    const v = parseFloat(localStorage.getItem(VOL_KEY));
    return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
  } catch { return 1; }
}
function saveVolume(v) {
  try { localStorage.setItem(VOL_KEY, String(v)); } catch { /* private mode */ }
}
function loadGroupVolume(g) {
  try {
    const v = parseFloat(localStorage.getItem(GROUP_KEY(g)));
    if (Number.isFinite(v)) return Math.max(0, Math.min(1, v));
  } catch { /* private mode */ }
  return GROUPS[g]?.default ?? 1;
}
function loadStation() {
  try {
    const v = localStorage.getItem(STATION_KEY);
    if (v === "off" || RADIO.order.includes(v)) return v;
  } catch { /* private mode */ }
  return RADIO.default || "off";
}
// Which player group a bus belongs to (the slider that moves it).
function groupOf(bus) {
  for (const [g, spec] of Object.entries(GROUPS)) if (spec.buses.includes(bus)) return g;
  return null;
}
function busGain(id) {
  const g = groupOf(id);
  return AUDIO.mixer.buses[id].gain * (g ? sfx.groupVolume[g] : 1);
}
// THE VOICES GO THROUGH THEIR BUS. Until the radio, every continuous voice was
// connected straight to the master and only the one-shots used the buses — so
// a Music slider would have moved the menu blips and left DJ Urtech alone.
// Each voice names its bus in `audio.json → voices`.
function busOf(voice) {
  return buses[AUDIO.voices[voice]?.bus] || master;
}

function unlock() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = sfx.muted ? 0 : sfx.volume;
  master.connect(ctx.destination);

  for (const [id, spec] of Object.entries(AUDIO.mixer.buses)) {
    if (id.startsWith("_")) continue;
    const g = ctx.createGain();
    g.connect(master);
    buses[id] = g;
    g.gain.value = busGain(id);
  }

  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  // Engine: two detuned saws through a lowpass, silent until sfx.engine()
  const oscA = ctx.createOscillator(), oscB = ctx.createOscillator();
  oscA.type = "sawtooth"; oscB.type = "sawtooth";
  oscA.frequency.value = 42; oscB.frequency.value = 42; oscB.detune.value = 6;
  const ef = ctx.createBiquadFilter();
  ef.type = "lowpass"; ef.frequency.value = 500; ef.Q.value = 0.7;
  const eg = ctx.createGain(); eg.gain.value = 0;
  oscA.connect(ef); oscB.connect(ef); ef.connect(eg); eg.connect(busOf("engine"));
  oscA.start(); oscB.start();
  engineV = { oscA, oscB, filter: ef, gain: eg };

  // Drift: looped noise through a bandpass, silent until sfx.drift()
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf; src.loop = true;
  const df = ctx.createBiquadFilter();
  df.type = "bandpass"; df.frequency.value = 1400; df.Q.value = 1.2;
  const dg = ctx.createGain(); dg.gain.value = 0;
  src.connect(df); df.connect(dg); dg.connect(busOf("drift"));
  src.start();
  driftV = { src, filter: df, gain: dg };

  // FUENTE — a park fountain. THREE noise beds, because that is what separates
  // a fountain from generic water: the JET (a narrow, resonant hiss where the
  // stream leaves the nozzle), the SPLASH the jet makes landing in the basin,
  // and the basin's own BODY. The old voice had only the last two and read as
  // shower noise. On top of them go the irregular droplet "plips" fired in
  // sfx.fountain() — irregular TIMING is what the ear reads as water, which is
  // why none of this is on a periodic LFO the way the surf is.
  const wJet = ctx.createBufferSource();
  wJet.buffer = noiseBuf; wJet.loop = true;
  const wJetF = ctx.createBiquadFilter();
  wJetF.type = "bandpass"; wJetF.frequency.value = 5200; wJetF.Q.value = 2.2;
  const wJetG = ctx.createGain(); wJetG.gain.value = 0;
  wJet.connect(wJetF); wJetF.connect(wJetG); wJetG.connect(busOf("fountain"));
  wJet.start();
  const wSpray = ctx.createBufferSource();
  wSpray.buffer = noiseBuf; wSpray.loop = true;
  const wSprayF = ctx.createBiquadFilter();
  wSprayF.type = "bandpass"; wSprayF.frequency.value = 2400; wSprayF.Q.value = 0.6;
  const wSprayG = ctx.createGain(); wSprayG.gain.value = 0;
  wSpray.connect(wSprayF); wSprayF.connect(wSprayG); wSprayG.connect(busOf("fountain"));
  wSpray.start();
  const wBody = ctx.createBufferSource();
  wBody.buffer = noiseBuf; wBody.loop = true;
  const wBodyF = ctx.createBiquadFilter();
  wBodyF.type = "lowpass"; wBodyF.frequency.value = 620; wBodyF.Q.value = 0.5;
  const wBodyG = ctx.createGain(); wBodyG.gain.value = 0;
  wBody.connect(wBodyF); wBodyF.connect(wBodyG); wBodyG.connect(busOf("fountain"));
  wBody.start();
  // …and the one periodic thing a fountain DOES have: the jet flutters. Fast
  // and shallow (2.6 Hz, tiny depth) — enough that the bed is not frozen, far
  // from the 3.2 Hz wobble on a dark lowpass that used to read as an engine.
  const jetLfo = ctx.createOscillator();
  jetLfo.type = "sine"; jetLfo.frequency.value = 2.6;
  const jetLfoG = ctx.createGain(); jetLfoG.gain.value = 0;
  jetLfo.connect(jetLfoG); jetLfoG.connect(wJetG.gain);
  jetLfo.start();
  fountainV = { jet: wJetG, jetLfo: jetLfoG, spray: wSprayG, body: wBodyG, level: 0 };

  // PISCINA — the Balneario. It is not a fountain and it should not sound like
  // one: nothing is falling. It is a body of SEA WATER in a cuadra, lapping at
  // its kerb, with people in it. So a dark lap bed on a slow LFO (0.35 Hz — a
  // pool slops faster than the open gulf breathes but far slower than a jet
  // flutters), a quiet bright edge for the wet-tile shimmer, and the splashes
  // that make it a balneario fired as one-shots in sfx.pool().
  const pLap = ctx.createBufferSource();
  pLap.buffer = noiseBuf; pLap.loop = true;
  const pLapF = ctx.createBiquadFilter();
  pLapF.type = "lowpass"; pLapF.frequency.value = 520; pLapF.Q.value = 0.7;
  const pLapG = ctx.createGain(); pLapG.gain.value = 0;
  pLap.connect(pLapF); pLapF.connect(pLapG); pLapG.connect(busOf("pool"));
  pLap.start();
  const pEdge = ctx.createBufferSource();
  pEdge.buffer = noiseBuf; pEdge.loop = true;
  const pEdgeF = ctx.createBiquadFilter();
  pEdgeF.type = "bandpass"; pEdgeF.frequency.value = 1800; pEdgeF.Q.value = 1.1;
  const pEdgeG = ctx.createGain(); pEdgeG.gain.value = 0;
  pEdge.connect(pEdgeF); pEdgeF.connect(pEdgeG); pEdgeG.connect(busOf("pool"));
  pEdge.start();
  const lapLfo = ctx.createOscillator();
  lapLfo.type = "sine"; lapLfo.frequency.value = 0.35;
  const lapLfoG = ctx.createGain(); lapLfoG.gain.value = 0;
  lapLfo.connect(lapLfoG); lapLfoG.connect(pLapG.gain);
  lapLfo.start();
  poolV = { lap: pLapG, lapLfo: lapLfoG, edge: pEdgeG, level: 0 };

  // Dos capas de ruido filtrado. La rompiente y la espuma comparten el reloj del mar.
  const sSwell = ctx.createBufferSource();
  sSwell.buffer = noiseBuf; sSwell.loop = true;
  const sSwellF = ctx.createBiquadFilter();
  sSwellF.type = "lowpass"; sSwellF.frequency.value = 380; sSwellF.Q.value = 0.4;
  const sSwellG = ctx.createGain(); sSwellG.gain.value = 0;
  sSwell.connect(sSwellF); sSwellF.connect(sSwellG); sSwellG.connect(busOf("waves"));
  sSwell.start();
  const sFoam = ctx.createBufferSource();
  sFoam.buffer = noiseBuf; sFoam.loop = true;
  const sFoamF = ctx.createBiquadFilter();
  sFoamF.type = "bandpass"; sFoamF.frequency.value = 1500; sFoamF.Q.value = 0.5;
  const sFoamG = ctx.createGain(); sFoamG.gain.value = 0;
  sFoam.connect(sFoamF); sFoamF.connect(sFoamG); sFoamG.connect(busOf("waves"));
  sFoam.start();
  wavesV = { swell: sSwellG, foam: sFoamG, foamFilter: sFoamF, level: 0 };

  // DJ URTECH — the set outside La Takería, on the Paseo.
  //
  // Everything else in this file is AMBIENCE; this is MUSIC: a set of songs (`voices.dj.songs`), mixed one into the
  // next by `src/audio/djSet.js`, which owns the bar clock and drops what is queued when you leave.
  //
  // DISTANCE IS A FILTER, NOT A FADER. A sound system heard from two blocks
  // away is not quieter techno, it is the kick and nothing else — so the level
  // opens `djF`'s cutoff as well as the gain, and the bass and hats arrive as
  // you get close. That is what makes driving toward it feel like arriving.
  const djG = ctx.createGain(); djG.gain.value = 0;
  const djF = ctx.createBiquadFilter();
  djF.type = "lowpass"; djF.frequency.value = DJ.filter.farHz; djF.Q.value = 0.9;
  // POR QUÉ LADO LLEGA CADA CANAL (`djSound.js → stageSound`): cuatro llaves, de cada canal a cada oído
  djF.channelCount = 2; djF.channelCountMode = "explicit";
  const djS = ctx.createChannelSplitter(2), djM = ctx.createChannelMerger(2);
  const ears = [[0, 0, 1], [1, 0, 0], [0, 1, 0], [1, 1, 1]].map(([from, to, k]) => { const g = ctx.createGain(); g.gain.value = k; djS.connect(g, from); g.connect(djM, 0, to); return g.gain; });
  djM.connect(djG); djG.connect(busOf("dj"));
  // de cerca, la orquesta por su mesa; los parlantes se atrasan lo mismo que ella, para que entre los dos no haya eco
  const nearG = ctx.createGain(), late = ctx.createDelay(0.1); nearG.gain.value = 0; nearG.connect(busOf("dj"));
  const desk = createLiveDesk(ctx, nearG, SEATS.length, () => import("../audio/liveDesk.worklet.js?worker&url").then((m) => m.default));
  late.delayTime.value = desk.lagS; djF.connect(late); late.connect(djS);
  djV = { gain: djG, near: nearG, desk, filter: djF, ears, level: 0, act: stageAct(), set: stageSet(djF, desk) };

  // ICE-CREAM CART — its music box plays while you drive it. Notes are scheduled into this dedicated gain so a
  // delivery, spill, pause or vehicle swap can silence an in-flight phrase
  // immediately instead of waiting for the last scheduled note to finish.
  const iceCreamG = ctx.createGain();
  iceCreamG.gain.value = 0;
  iceCreamG.connect(busOf("icecream"));
  iceCreamV = { gain: iceCreamG, nextAt: 0, n: 0 };

  // LA RADIO — see `src/audio/radio.js`. It lives on the music bus, so the
  // Music slider is all it answers to besides the general volume and mute.
  // LOS JUEGOS DE LA FERIA: unas pocas voces iguales —motor (dos osciladores por un filtro), viento y rodar (ruido por el suyo)—
  // que se reparten los juegos más cercanos (`sfx.rides`). Los números de cada juego son del registro.
  // Una voz de relevo deja entrar al próximo juego mientras el anterior se apaga.
  ridesV = Array.from({ length: AUDIO.voices.rides.voices + 1 }, () => {
    const range = ctx.createBiquadFilter(), pan = ctx.createStereoPanner?.() ?? ctx.createGain();
    range.type = "lowpass"; range.frequency.value = AUDIO.voices.rides.nearHz; range.Q.value = -3;
    range.connect(pan); pan.connect(busOf("rides"));
    const osc = (type) => { const o = ctx.createOscillator(); o.type = type; o.start(); return o; };
    const bed = (type) => { const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = noiseBuf; n.loop = true; n.loopStart = Math.random() * 0.3; f.type = type; g.gain.value = 0; n.connect(f); f.connect(g); g.connect(range); n.start(0, Math.random() * 0.7); return { f, g }; };
    const a = osc("sawtooth"), b = osc("square"), cut = ctx.createBiquadFilter(), motor = ctx.createGain();
    cut.type = "lowpass"; motor.gain.value = 0; b.detune.value = -1207;
    a.connect(cut); b.connect(cut); cut.connect(motor); motor.connect(range);
    return { id: null, a, b, cut, motor, range, pan, air: bed("bandpass"), roll: bed("lowpass"), rub: bed("bandpass"), ring: bed("bandpass") };
  });

  // LA ISLA: por parlante, un fondo de ruido filtrado que respira (la marea sumada a su ganancia)
  isleV = Array.from({ length: AUDIO.voices.isle.voices + 1 }, () => {
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), deep = ctx.createGain();
    n.buffer = noiseBuf; n.loop = true; g.gain.value = 0; deep.gain.value = 0;
    n.connect(f); f.connect(g); g.connect(busOf("isle")); lfo.connect(deep); deep.connect(g.gain); n.start(0, Math.random() * 0.8); lfo.start();
    return { id: null, f, g, lfo, deep };
  });

  radioV = createRadio(ctx, busOf("radio"), noiseBuf, AUDIO.stations || {});
  radioV.setStation(sfx.station === "off" ? null : sfx.station);
  // las emisoras que son una lista de canciones: el mismo plato del DJ, que las mezcla cuando van al mismo tempo
  for (const [id, st] of Object.entries(AUDIO.stations || {})) if (st.playlist) {
    const gain = ctx.createGain(), songs = st.playlist.map(bandSong);
    gain.gain.value = 0; gain.connect(busOf("radio"));
    radioSets[id] = { gain, set: createDjSet(ctx, gain, noiseBuf, { ...DJ, songs, recordedLevel: RADIO.recordedLevel }, Math.floor(Math.random() * songs.length), createShelf(openSong)) };
  }
}

/** Una canción de la orquesta, bajada y abierta. */
async function openSong(song) {
  const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  return new Offline(2, 1, 32000).decodeAudioData(await villaFile(song.recording));
}
/** La misma, para la tarima: con la ficha que dice qué es de cada músico (`<recording>.mesa.bin`), si este aparato la va a usar. */
async function openStageSong(song) {
  const wants = isOrchestra() && tuning.quality().liveBand;
  const [tape, mesa] = await Promise.all([openSong(song), wants ? villaFile(song.recording.replace(/\.\w+$/, ".mesa.bin")).then((b) => openMesa(b, SEATS)).catch(() => null) : null]);
  tape.mesa = mesa;
  return tape;
}

if (BROWSER) {
  // PERSISTENT gesture listeners (not {once}): iOS Safari / mobile Chrome can
  // keep (or re-put) the context "suspended" after creation, and resume() only
  // works inside a user gesture — so every tap re-kicks it until it runs.
  const kick = () => {
    unlock();
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
  };
  window.addEventListener("pointerdown", kick);
  window.addEventListener("touchend", kick); // iOS honors resume best on touchend
  window.addEventListener("keydown", kick);
}

// ---- one-shot builders -----------------------------------------------------

// The two builders are the SHARED interpreter now (`src/audio/recipe.js`),
// bound to this module's live context and default destination. They stay as
// local names because the coded recipes below and the continuous voices call
// them dozens of times, and because the destination default — the sfx bus,
// falling back to the master before the buses exist — is this module's policy
// rather than the interpreter's.
function tone(opts) {
  const { destination, ...step } = opts;
  toneStep(ctx, destination || buses.sfx || master, step);
}

function noiseHit(opts) {
  const { destination, ...step } = opts;
  noiseStep(ctx, destination || buses.sfx || master, noiseBuf, step);
}

// Per-vehicle engine character — oscillator flavour, pitch range (base..base+
// span Hz over the speed range), filter opening and loudness — read from the
// vehicle's own record in `src/assets/vehicles.json`. The synthesis below is
// engine; WHICH voice a vehicle has is part of what that vehicle IS, and
// keeping it here meant adding a vehicle in one file and hearing it in another.
// Las bicis no tienen motor, y cada vehículo —las lanchas también— trae su sonido propio (`voice.call`). Un vehículo
// autorado en el editor sin `voice` suena como la scooter.
const DEFAULT_VOICE = ENGINE_VOICES.scooter;
// cuándo toca el próximo sonido propio del vehículo, y en qué marcha va (`vehicleSounds`, `engine`)
let callV = { key: null, at: 0, roll: 0 };

// THE STEP LIST IS DATA, THE PLAYER IS CODE — `src/assets/audio.json`.
//
// A one-shot is an ordered list of `tone` and `noise` steps with an offset, so
// a three-note arpeggio is three steps rather than three hand-written timers.
// `bus` names which mixer bus it lands on.
//
// TWO RECIPES KEEP THEIR CODE and say so in the registry: `horn` loops over an
// interval table doubling each note with a twin detuned 0.6 % so the pair
// BEATS — that beating is what makes a horn read as air rather than a bass note
// — and `combo` is a function of the streak, not a fixed list. Expressing
// either as JSON would be arithmetic in JSON.
function playSteps(spec) {
  playRecipe(ctx, buses[spec.bus] || master, noiseBuf, spec);
}

// SONIDOS PERSONALIZADOS. A recipe authored in the world editor lands here at
// runtime, exactly the way `theme` and `strings` do — so a new sound ships
// without a rebuild and without an app release. It is the same step vocabulary
// the built-ins use, which is the whole reason this was worth making data: an
// authored sound is not a second kind of thing.
//
// AUTHORED WINS over a built-in of the same id, so a custom `coin` replaces the
// stock one; that is what makes it a customisation rather than an addition
// nobody can reach. Anything the sanitiser rejects simply never arrives, and
// `sfx.play` on an unknown id has always been a no-op.
const AUTHORED = {};

/** Install authored recipes (from `content.ui.sounds`). Replaces the previous
 *  set rather than merging, so clearing a sound in the editor restores the
 *  built-in — the same rule `applyTheme` follows for a cleared token. */
export function applySounds(sounds = {}) {
  for (const id of Object.keys(AUTHORED)) {
    delete AUTHORED[id];
    if (BUILT_IN[id]) RECIPES[id] = BUILT_IN[id];
    else delete RECIPES[id];
  }
  for (const [id, spec] of Object.entries(sounds || {})) {
    AUTHORED[id] = spec;
    RECIPES[id] = () => playSteps(spec);
  }
  return Object.keys(AUTHORED);
}

const RECIPES = Object.fromEntries(
  Object.entries(AUDIO.recipes)
    .filter(([id]) => !id.startsWith("_"))
    .map(([id, spec]) => [id, () => playSteps(spec)]),
);

Object.assign(RECIPES, {
  // Ferry horn — the "chu… chuuu" of the Paquera boat pulling out of the
  // muelle. A short blast then a long one, each a low pair beating slightly
  // against itself (that beat is what makes a horn sound like a horn and not a
  // bass note), under a lowpass so it reads as air, not as a synth.
  horn: () => {
    const blast = (at, dur, gain) => {
      for (const f of [104, 156, 131]) {                    // root, fifth, third
        tone({ type: "sawtooth", from: f, to: f * 0.97, dur, gain: gain * (f === 104 ? 1 : 0.5),
               at, filterHz: 700 });

        tone({ type: "sawtooth", from: f * 1.006, to: f * 0.976, dur, gain: gain * 0.35,
               at, filterHz: 700 });                        // detuned twin → beating
      }
      noiseHit({ dur: dur * 0.5, gain: gain * 0.10, at, band: 500 });  // breath
    };
    blast(0, 0.42, 0.16);
    blast(0.62, 1.15, 0.19);
  },
  combo:       (n = 2) => tone({ from: 520 * (1 + 0.09 * Math.min(8, n)), dur: 0.08, gain: 0.14 }),
});

//: The stock set, snapshotted AFTER the coded recipes join it. `applySounds`
//: restores from here when an authored sound is cleared, so clearing a custom
//: `coin` in the editor puts the real one back rather than leaving silence.
const BUILT_IN = { ...RECIPES };


// ---- offline render: the sounds AS FILES ------------------------------------
//
// Unlike the villa recordings, a procedural sound cannot be dropped
// into a trailer, and it cannot be REGRESSION-TESTED
// either — you cannot diff a thing that only exists while it is playing.
//
// `renderOffline` fixes both with one move: it re-runs a recipe into an
// `OfflineAudioContext` and hands back the PCM. `tools/render-audio.mjs` writes
// those out as WAVs for video editing, and the same buffer hashed is the audio
// equivalent of the pixel diff every art change in this repo has to pass.
//
// THE NOISE BUFFER IS SEEDED HERE, and that is the whole reason the hash is
// worth anything: the live one is `Math.random()`, so two renders of the same
// recipe would never agree and a diff of them would mean nothing. A fixed LCG
// gives the same white noise every time — the same SOUND, since white noise is
// white noise, but a reproducible one.
export async function renderOffline(name, arg, seconds = null, rate = 44100) {
  const OAC = typeof window !== "undefined"
    && (window.OfflineAudioContext || window.webkitOfflineAudioContext);
  if (!OAC) return null;
  // AUTHORED FIRST. An export or a preview has to show what the game will
  // actually play, and a custom sound REPLACES the built-in of the same id —
  // reading the static registry here would export the stock `coin` while the
  // game plays somebody else's.
  const spec = AUTHORED[name] || AUDIO.recipes[name];
  const busGains = Object.fromEntries(
    Object.entries(AUDIO.mixer.buses)
      .filter(([id]) => !id.startsWith("_"))
      .map(([id, b]) => [id, b.gain]));

  // A DATA recipe renders straight through the shared interpreter. A CODED one
  // (`horn`, `combo`) has to be run, so the module's own context is swapped for
  // the offline one and put back — the only reason this function is not two
  // lines. `buses` is rebuilt in the offline graph so an export is mixed the
  // way the game is.
  if (spec) return renderRecipe(OAC, spec, { buses: busGains, seconds, rate });

  const dur = seconds || 2.5;
  const off = new OAC(1, Math.ceil(rate * dur), rate);
  const saved = { ctx, master, noiseBuf, buses: { ...buses } };
  ctx = off;
  master = off.createGain();
  master.gain.value = 1;
  master.connect(off.destination);
  for (const [id, gain] of Object.entries(busGains)) {
    const g = off.createGain();
    g.gain.value = gain;
    g.connect(master);
    buses[id] = g;
  }
  noiseBuf = seededNoise(off);
  try {
    RECIPES[name]?.(arg);
    const buffer = await off.startRendering();
    return buffer.getChannelData(0);
  } finally {
    ctx = saved.ctx; master = saved.master; noiseBuf = saved.noiseBuf;
    for (const k of Object.keys(buses)) delete buses[k];
    Object.assign(buses, saved.buses);
  }
}

/** Every sound the game can play, for a catalog or an export. */
export function soundCatalog() {
  return Object.keys(RECIPES).map((id) => ({
    id,
    bus: AUDIO.recipes[id]?.bus || "sfx",
    authored: !!AUTHORED[id],
    coded: !AUDIO.recipes[id] && !AUTHORED[id],
    seconds: (AUTHORED[id] || AUDIO.recipes[id])
      ? recipeDuration(AUTHORED[id] || AUDIO.recipes[id]) : null,
  }));
}

export { encodeWav };

// ---- public facade ---------------------------------------------------------

// La portada descarga los archivos una vez. Solo se expande la pista actual
// y, cerca del cambio, la siguiente. Así no quedan tres canciones en PCM en
// el teléfono. El contexto fuera de línea no requiere un gesto ni emite audio.
async function villaFile(file) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(import.meta.env.BASE_URL + file, { signal: controller.signal });
    if (!response.ok) throw Error(`HTTP ${response.status}`);
    return await response.arrayBuffer();
  } finally {
    clearTimeout(timeout);
  }
}

function villaTrack(id, decode = true) {
  const song = VILLA.songs[id];
  const tr = villaTracks[id] ??= { offset: 0, retryAt: 0 };
  if (tr.buffer || tr.decoding || tr.retryAt > Date.now()) return tr;
  const file = song.file || song.recording;
  if (file && !tr.download) {
    tr.download = villaFile(file).catch(error => {
      if (song.file) villaFailed(id, tr, error);
      return null;
    });
  }
  if (decode) {
    const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
    tr.decoding = (async () => {
      if (song.file) {
        const data = await tr.download;
        // decodeAudioData consume su argumento. Conservamos el original para la próxima vuelta.
        if (data) tr.buffer = await new Offline(2, 1, 32000).decodeAudioData(data.slice(0));
      } else {
        // una partitura con su grabación: la grabación, y si no se pudo bajar o abrir, el sintetizador
        const data = await tr.download;
        if (data) try { tr.buffer = await new Offline(2, 1, 32000).decodeAudioData(data.slice(0)); return; } catch { /* sin ese códec */ }
        tr.buffer = await renderSong(Offline, song, c => seededNoise(c));
      }
    })().catch(error => villaFailed(id, tr, error)).finally(() => { tr.decoding = null; });
  }
  return tr;
}

function villaFailed(id, tr, error) {
  console.warn("villancico", id, error);
  tr.download = null;
  tr.retryAt = Date.now() + 30000;
}

function villaPause(id) {
  const tr = villaTracks[id];
  if (!tr) return;
  if (tr.source) {
    const src = tr.source;
    tr.offset = Math.min(tr.buffer.duration - 0.05, ctx.currentTime - tr.startedAt);
    tr.source = null;
    try { src.stop(); } catch { /* ya terminó */ }
  }
}
function villaNext() {
  const prev = villaTracks[VILLA.playlist[villaIndex]];
  prev.offset = 0;
  if (VILLA.playlist.length > 1) prev.buffer = null;
  villaIndex = (villaIndex + 1) % VILLA.playlist.length;
}

export const sfx = {
  muted: BROWSER ? loadMuted() : true,
  volume: BROWSER ? loadVolume() : 1,
  // the two player sliders on top of the general volume, by mixer GROUP
  groupVolume: Object.fromEntries(Object.keys(GROUPS).map((g) => [g, BROWSER ? loadGroupVolume(g) : 1])),
  station: BROWSER ? loadStation() : "off",

  setGroupVolume(group, v) {
    if (!GROUPS[group]) return 0;
    const val = Math.max(0, Math.min(1, v));
    this.groupVolume[group] = val;
    try { localStorage.setItem(GROUP_KEY(group), String(val)); } catch { /* private mode */ }
    if (ctx) {
      for (const id of GROUPS[group].buses) {
        if (buses[id]) buses[id].gain.setTargetAtTime(busGain(id), ctx.currentTime, 0.02);
      }
    }
    return val;
  },
  setMusicVolume(v) { return this.setGroupVolume("music", v); },
  setSfxVolume(v) { return this.setGroupVolume("sfx", v); },
  get musicVolume() { return this.groupVolume.music ?? 1; },
  get sfxVolume() { return this.groupVolume.sfx ?? 1; },

  /** The station list in display order, with `off` first. */
  get stations() { return ["off", ...RADIO.order]; },
  setStation(id) {
    const v = id === "off" || RADIO.order.includes(id) ? id : "off";
    this.station = v;
    try { localStorage.setItem(STATION_KEY, v); } catch { /* private mode */ }
    if (radioV) radioV.setStation(v === "off" ? null : v);
    for (const [k, r] of Object.entries(radioSets)) if (k !== v) { r.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.12); r.set.close(); }
    return v;
  },
  /** Next station in the cycle (the HUD button). */
  nextStation() {
    const all = this.stations;
    return this.setStation(all[(all.indexOf(this.station) + 1) % all.length]);
  },

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    saveVolume(this.volume);
    if (master && ctx && !this.muted) master.gain.setTargetAtTime(this.volume, ctx.currentTime, 0.02);
    return this.volume;
  },

  // Un único impacto de bronce. Los parciales inarmónicos se extinguen juntos.
  strikeBell() {
    if (!ctx || this.muted || ctx.state !== "running") return;
    noiseHit({ dur: 0.035, gain: 0.07, band: 3200 });
    for (const [from, gain, dur] of [[654, 0.09, 1.85], [1079, 0.052, 1.2], [2511, 0.024, 0.76]]) {
      tone({ type: "sine", from, gain, dur });
    }
  },
  play(name, arg) {
    if (!ctx || this.muted || ctx.state !== "running") return;
    const r = RECIPES[name];
    if (r) r(arg);
  },
  /** El mismo sonido, de lejos: `k` de 0 a 1 según la distancia (el pito y la barra de una cancha). */
  playAt(name, k, pan = 0) {
    const spec = AUTHORED[name] || AUDIO.recipes[name];
    if (!spec || !(k > 0.02) || !ctx || this.muted || ctx.state !== "running") return;
    const g = ctx.createGain();
    g.gain.value = Math.min(1, k);
    const out = pan && ctx.createStereoPanner ? ctx.createStereoPanner() : g;
    if (out !== g) { out.pan.value = pan; g.connect(out); }
    out.connect(buses[spec.bus] || buses.sfx);
    playRecipe(ctx, g, noiseBuf, spec);
    setTimeout(() => out.disconnect(), Math.max(4, recipeDuration(spec)) * 1000);
  },

  // continuous voices — call every physics frame
  engine(speedRatio, boosting, vehicleKey) {
    if (!engineV || !ctx || ctx.state !== "running") return;
    const v = ENGINE_VOICES[vehicleKey] || DEFAULT_VOICE;
    const r = Math.max(0, Math.min(1.2, speedRatio || 0));
    const t = ctx.currentTime;
    this.vehicleSounds(v, r, vehicleKey, t);
    // LAS BICIS NO TIENEN MOTOR (`motor: false`): sólo su piñón y su sonido propio
    if (v.motor === false) { engineV.gain.gain.setTargetAtTime(0, t, 0.05); return; }
    // CON MARCHAS (`gears`): dentro de cada una el tono sube, y al cambiar cae `drop` de lo que subió
    let k = r;
    if (v.gears) {
      const { n, drop, sound } = v.gears, was = callV.gear ?? 0;
      let g = Math.min(n - 1, Math.floor(r * n));
      if (g === was - 1 && r * n > was - 0.3) g = was;   // justo en el límite no va y viene entre dos marchas
      const rise = Math.max(0, Math.min(1, r * n - g));
      k = (1 - drop) * (g / (n - 1)) + drop * rise;
      if (callV.gear !== undefined && g > callV.gear) this.playAt(sound, 1);
      callV.gear = g;
    }
    const f = (v.base + k * v.span) * (boosting ? 1.3 : 1);
    if (engineV.oscA.type !== v.type) { engineV.oscA.type = v.type; engineV.oscB.type = v.type; }
    engineV.oscB.detune.setTargetAtTime(v.detune, t, 0.1);
    engineV.oscA.frequency.setTargetAtTime(f, t, v.gears ? 0.035 : 0.08);
    engineV.oscB.frequency.setTargetAtTime(f, t, v.gears ? 0.035 : 0.08);
    engineV.filter.frequency.setTargetAtTime(boosting ? v.filter * 2 : v.filter * 0.7 + r * v.filter * 0.6, t, 0.1);
    engineV.gain.gain.setTargetAtTime(r > 0.02 ? v.gain * (0.6 + 0.5 * r) : 0, t, 0.09);
  },
  /** LO PROPIO DE CADA VEHÍCULO (`vehicles.json → voice`): lo que suena al rodar (`roll`: el piñón de la bici) y su
   *  sonido de vez en cuando (`call`: el chirrido, la campanita, la trompeta del Jeep). Sólo andando: parado, calla, y
   *  al arrancar no espera la vuelta entera. */
  vehicleSounds(v, r, key, t) {
    if (callV.key !== key) callV = { key, at: 0, roll: 0 };
    if (r < 0.06) { callV.idle = true; return; }
    const between = ([a, b], k) => a + (b - a) * k;
    if (v.roll && t >= callV.roll) {
      this.playAt(v.roll.sound, v.roll.level ?? 1);
      callV.roll = t + between(v.roll.everyS, Math.min(1, r));
    }
    if (!v.call) return;
    if (!callV.at) callV.at = t + between(v.call.everyS, 0) * 0.4;
    else if (callV.idle && callV.at < t) callV.at = t + 0.8;   // estuvo parado: que no suene en el mismo arranque
    callV.idle = false;
    if (t < callV.at) return;
    this.playAt(v.call.sound, v.call.level ?? 1);
    callV.at = t + between(v.call.everyS, Math.random());
  },
  drift(amount) {
    if (!driftV || !ctx || ctx.state !== "running") return;
    driftV.gain.gain.setTargetAtTime(Math.max(0, Math.min(1, amount)) * 0.12, ctx.currentTime, 0.06);
  },

  // LA CAJITA DE MÚSICA DEL CARRITO (`audio.json → voices.icecream`): sus frases son del registro; aquí sólo se
  // programan en su propia ganancia, para que cambiar de vehículo o pausar corte también las notas ya agendadas.
  // `level`: 0 callada, y cuánto suena vacío o con un churchill a bordo. Devuelve cuánto se aparta la radio.
  iceCream(carrying) {
    const C = AUDIO.voices.icecream, level = carrying === false ? 0 : carrying ? C.level.carrying : C.level.empty;
    if (!iceCreamV || !ctx || ctx.state !== "running") return 0;
    const now = ctx.currentTime;
    if (!level) {
      iceCreamV.gain.gain.setTargetAtTime(0, now, 0.035);
      iceCreamV.nextAt = now;
      return 0;
    }
    iceCreamV.gain.gain.setTargetAtTime(level, now, 0.12);
    if (now >= iceCreamV.nextAt) {
      const destination = iceCreamV.gain, t0 = 0.04;
      const phrase = C.phrases[iceCreamV.n++ % C.phrases.length];
      tone({ type: "sine", from: C.bell.hz, dur: 0.9, gain: C.bell.gain, at: t0, destination });
      for (const [f, at, dur] of phrase) {
        tone({ type: "sine", from: f, dur: dur * 1.6, gain: C.gain, at: t0 + at, destination });
        tone({ type: "triangle", from: f * 2, dur, gain: C.shineGain, at: t0 + at, destination });
      }
      for (const [f, at, dur] of C.bass) tone({ type: "triangle", from: f, dur, gain: C.bassGain, at: t0 + at, destination });
      iceCreamV.nextAt = now + C.everyS;
    }
    return C.duck * level;
  },

  // FUENTE: 0..1 by nearness to the closest PARK fountain. Jet + splash + basin
  // body, plus randomly-timed droplet "plips" — the irregular transients, not a
  // periodic LFO, are what make it read as water.
  fountain(amount) {
    if (!fountainV || !ctx || ctx.state !== "running") return;
    const a = Math.max(0, Math.min(1, amount));
    fountainV.level = a;
    const now = ctx.currentTime;
    fountainV.jet.gain.setTargetAtTime(a * 0.016, now, 0.12);
    fountainV.jetLfo.gain.setTargetAtTime(a * 0.006, now, 0.12);
    fountainV.spray.gain.setTargetAtTime(a * 0.04, now, 0.12);
    fountainV.body.gain.setTargetAtTime(a * 0.055, now, 0.12);
    if (a > 0.05 && Math.random() < a * 0.26) {
      // one droplet: random pitch + irregular timing = trickling water
      const roll = Math.random();
      if (roll < 0.6) {
        const f0 = 700 + Math.random() * 900;
        tone({ type: "sine", from: f0, to: f0 * (0.45 + Math.random() * 0.2),
               dur: 0.045 + Math.random() * 0.07, gain: 0.015 + a * 0.02, filterHz: 3200 });
      } else if (roll < 0.85) {
        noiseHit({ dur: 0.03 + Math.random() * 0.03, gain: 0.02 + a * 0.015,
                   band: 2600 + Math.random() * 1400 });
      } else {
        // an occasional deeper "bloop" — a bigger drop into the basin. Without
        // it every plip lives in the same octave and the trickle sounds fake.
        const f0 = 240 + Math.random() * 200;
        tone({ type: "sine", from: f0 * 1.7, to: f0,
               dur: 0.10 + Math.random() * 0.06, gain: 0.012 + a * 0.014, filterHz: 1400 });
      }
    }
  },

  // PISCINA: 0..1 by nearness to the Balneario. Its own voice, NOT the
  // fountain's — nothing there is falling, so a jet and droplets are the wrong
  // sound entirely. A slow dark lap against the kerb, a faint bright edge, and
  // occasional SPLASHES: a swimmer moving, which is a broadband hit that decays
  // downward, not a droplet that decays upward.
  pool(amount) {
    if (!poolV || !ctx || ctx.state !== "running") return;
    const a = Math.max(0, Math.min(1, amount));
    poolV.level = a;
    const now = ctx.currentTime;
    poolV.lap.gain.setTargetAtTime(a * 0.05, now, 0.5);
    poolV.lapLfo.gain.setTargetAtTime(a * 0.03, now, 0.5);
    poolV.edge.gain.setTargetAtTime(a * 0.012, now, 0.5);
    if (a > 0.08 && Math.random() < a * 0.05) {
      // a splash: two overlapping noise hits, the second darker and longer, so
      // it reads as the water closing over rather than as a single click
      noiseHit({ dur: 0.09 + Math.random() * 0.07, gain: 0.030 + a * 0.02,
                 band: 1500 + Math.random() * 900 });
      noiseHit({ dur: 0.16 + Math.random() * 0.10, gain: 0.020 + a * 0.015,
                 at: 0.03 + Math.random() * 0.03, band: 520 + Math.random() * 300 });
    }
  },

  // La envolvente es la misma que mueve la línea de espuma del mar.
  waves(amount) {
    if (!wavesV || !ctx || ctx.state !== "running") return;
    const a = Math.max(0, Math.min(1, amount));
    if (wavesV.level === a) return;
    const rising = a > wavesV.level, now = ctx.currentTime;
    wavesV.level = a;
    // El golpe de la ola es corto. La espuma, más brillante en la cresta, se retira más despacio.
    wavesV.swell.gain.setTargetAtTime(a * 0.084, now, rising ? 0.18 : 0.55);
    wavesV.foam.gain.setTargetAtTime(a * a * 0.045, now, rising ? 0.32 : 0.85);
    wavesV.foamFilter.frequency.setTargetAtTime(1050 + a * 950, now, 0.35);
  },

  // DJ URTECH: 0..1 by distance, called every physics frame.
  //
  // The level does two things at once. It rides the GAIN, as every other voice
  // does — and it opens the LOWPASS from `farHz` to `nearHz`, which is what turns
  // "quieter" into "closer": from down the Paseo you get the kick through the
  // wall of the night, and only at the booth do the hats and the bassline
  // arrive. One bar is scheduled at a time so driving away silences the set on
  // the next beat instead of playing out whatever was queued.
  // `heard` (`djSound.js → stageSound`): qué tan claro llega (`clear`) y por qué lado (`ears`); sin él, claro como fuerte y al centro. `live` y
  // `band`: cuánto lo pone la orquesta misma, cada músico desde su puesto; los parlantes se quedan entonces con `paK`, que es la sala
  dj(amount, room = 1, { clear = amount, ears = [1, 0, 0, 1], live: close = 0, band = null } = {}) {
    if (!djV || !ctx || ctx.state !== "running") return;
    const a = Math.max(0, Math.min(1, amount));
    djV.level = a;
    if (djV.act !== stageAct()) { djV.set.close(); djV.act = stageAct(); djV.set = stageSet(djV.filter, djV.desk); }      // subió otro
    const now = ctx.currentTime;
    // Bajar la música ante un juego fuerte, sin dejarla por debajo de `duckTo`.
    // Sólo cambia la ganancia. El filtro y el reloj de la canción siguen igual.
    const mix = Math.max(a * room, Math.min(a, DJ.duckTo));
    const k = djV.desk.ready ? close : 0, { paK, curve } = DJ.live;
    djV.gain.gain.setTargetAtTime(mix * DJ.level * (paK + (1 - paK) * (1 - k) ** curve), now, 0.25);
    djV.near.gain.setTargetAtTime(Math.max(room, DJ.duckTo) * DJ.level * DJ.live.level * k, now, 0.25);
    djV.desk.hear(k ? band : null);
    djV.filter.frequency.setTargetAtTime(DJ.filter.farHz + clear * clear * (DJ.filter.nearHz - DJ.filter.farHz), now, 0.3);
    djV.ears.forEach((g, i) => g.setTargetAtTime(ears[i], now, 0.12));
    // la transmisión en vivo, si hay una y está sonando; mientras conecta o si se cae, el set de siempre
    if (djLive(a > 0.01) || a <= 0.01) { djV.set.tick(false); return; }
    djV.set.tick(true);
  },

  /** Qué suena en la tarima y en qué golpe va (`djSet.js → beatOf`). Con el sonido apagado o de lejos (o con `still`, para grabar cuadro por cuadro),
   *  lo de un set que corre con el reloj `seconds`. `hush`: la que va a sonar todavía viene en camino, así que nadie toca. */
  stageBeat(seconds, still = false) {
    const run = songAt(DJ_SET, seconds);
    if (still || !djV || live || ctx?.state !== "running" || djV.level <= 0.01) return run;
    return djV.set.playing || { ...djV.set.cue, beats: run.beats, hush: true };
  },

  /** Los parlantes de la isla que se oyen en este cuadro: [{ id, kind, level, cues }] (`game/isleSound.js`). */
  isle(list) {
    if (!isleV.length || !ctx || ctx.state !== "running") return;
    const now = ctx.currentTime, C = AUDIO.voices.isle;
    for (const v of isleV) if (v.id != null && !list.some((q) => q.id === v.id)) { v.id = null; v.freeAt = now + 0.8; v.g.gain.setTargetAtTime(0, now, 0.25); v.deep.gain.setTargetAtTime(0, now, 0.25); }
    for (const { id, kind, level, cues } of list) {
      for (const cue of cues) this.playAt(cue, level);
      const v = isleV.find((x) => x.id === id) || isleV.find((x) => x.id == null && now >= (x.freeAt || 0)), B = C.kinds[kind].bed; if (!v) continue;
      if (v.id !== id) { v.id = id; v.f.type = B.type; v.f.frequency.value = B.hz; v.f.Q.value = B.q; v.lfo.frequency.value = B.swellHz; }
      v.g.gain.setTargetAtTime(level * B.gain * (1 - B.swellK / 2), now, 0.3); v.deep.gain.setTargetAtTime(level * B.gain * B.swellK / 2, now, 0.3);
    }
  },

  /** Los juegos de la feria que se oyen en este cuadro: [{ id, form, level, S }], del más fuerte al más bajo
   *  (`game/feriaSound.js`). Cada uno conserva su voz mientras suene; una voz que cambia de juego primero calla. */
  rides(list) {
    if (!ridesV.length || !ctx || ctx.state !== "running") return;
    const now = ctx.currentTime, C = AUDIO.voices.rides;
    const hush = (V) => {
      for (const g of [V.motor, V.air.g, V.roll.g, V.rub.g, V.ring.g]) g.gain.setTargetAtTime(0, now, 0.07);
      V.echo?.gain.setTargetAtTime(0, now, 0.06);
    };
    for (const V of ridesV) if (V.id && !list.some((r) => r.id === V.id)) { V.id = null; V.freeAt = now + 0.21; hush(V); }
    for (const { id, form, level, S, pan = 0, distance = 0, vault = 0 } of list) {
      const K = C.forms[form];
      for (const [cue, k] of S.cues) if (level * k > 0.02) this.playAt(cue, level * k, pan);
      const V = ridesV.find((v) => v.id === id) || ridesV.find((v) => !v.id && now >= (v.freeAt || 0)); if (!V) continue;
      const set = (param, to, s = 0.08) => param.setTargetAtTime(to, now, s), mix = ([a, b], k) => a + (b - a) * k;
      if (V.id !== id) { V.id = id; V.a.type = K.motor?.type || "sawtooth"; V.air.f.Q.value = K.air?.q ?? 0.8; }
      if (V.pan.pan) set(V.pan.pan, pan, 0.055);
      set(V.range.frequency, C.farHz + (C.nearHz - C.farHz) * (1 - distance) ** 2);
      // La bóveda devuelve una reflexión corta, sin realimentación. Sólo se
      // arma para las voces que pasan por ella y se silencia al reasignarlas.
      if (vault > 0 && K.echoS && !V.echo) {
        const delay = ctx.createDelay(0.2), wall = ctx.createBiquadFilter();
        V.echo = ctx.createGain(); V.echo.gain.value = 0;
        delay.delayTime.value = K.echoS; wall.frequency.value = 2100;
        V.range.connect(delay); delay.connect(wall); wall.connect(V.echo); V.echo.connect(busOf("rides"));
      }
      if (V.echo) set(V.echo.gain, vault * (K.echoK || 0), 0.1);
      if (K.motor) { const hz = mix(K.motor.hz, S.pitch) * (S.bend ?? 1); set(V.a.frequency, hz, 0.15); set(V.b.frequency, hz, 0.15); set(V.cut.frequency, mix(K.motor.cutHz, S.pitch), 0.15); }
      set(V.motor.gain, K.motor ? S.drive * level * K.motor.gain : 0);
      if (K.air) set(V.air.f.frequency, mix(K.air.hz, S.air) * (S.bend ?? 1));
      set(V.air.g.gain, K.air ? S.air * level * K.air.gain : 0);
      if (K.roll) set(V.roll.f.frequency, mix(K.roll.hz, S.pitch) * (S.bend ?? 1));
      // el roce de las ruedas en el riel: dos bandas angostas que chillan juntas, con su tono según pase
      for (const [i, B] of [V.rub, V.ring].entries()) {
        if (K.rub) { B.f.Q.value = K.rub.q[i]; set(B.f.frequency, mix(K.rub.hz, S.pitch) * (i ? K.rub.ringK : 1) * (S.bend ?? 1)); }
        set(B.g.gain, K.rub ? S.rub * level * K.rub.gain[i] : 0);
      }
      set(V.roll.g.gain, K.roll ? S.roll * level * K.roll.gain : 0);
    }
  },

  /** Pone (o quita, con null) la transmisión en vivo del DJ sin tocar el registro. */
  setDjStream(url) { djLiveStop(); djUrl = url || ""; liveRetryAt = 0; setStageAct(djUrl ? STAGE_ACT.DJ : null); },

  // LA RADIO: call every frame while it should be heard. `duck` is DJ Urtech's
  // level — the station steps aside as his set comes in, so arriving at the
  // booth still sounds like arriving. `preview` is Ajustes, a shade quieter.
  radio(duck = 0, preview = false) {
    if (!radioV || !ctx || ctx.state !== "running") return;
    const station = AUDIO.stations?.[this.station];
    const lvl = (station?.level ?? 1) * RADIO.level * (preview ? 0.7 : 1)
      // √: Urtech's own level is squared (it only LANDS in the last block), so
      // the radio steps aside over the last couple of blocks instead of only
      // once you are standing on his tarima
      * (1 - (RADIO.duck ?? 0.9) * Math.sqrt(Math.max(0, Math.min(1, duck))));
    const list = radioSets[this.station];
    radioV.tick(this.station === "off" || list ? 0 : lvl);
    if (list) { list.gain.gain.setTargetAtTime(Math.max(0, lvl), ctx.currentTime, 0.25); list.set.tick(lvl > 0.001 && !this.muted); }
  },
  preloadVilla() {
    if (!BROWSER) return;
    for (const id of VILLA.playlist) villaTrack(id, id === this.villaSong);
    villaTrack(SIM.nativityShow.song, false);
  },
  // Devuelve el tiempo de la pista para sincronizar el tambor del desfile.
  villaRadio(level) {
    const id = this.villaSong, song = VILLA.songs[id];
    if (!level || !ctx || ctx.state !== "running" || !song) {
      villaPause(id);
      return null;
    }
    if (!villaGain) {
      villaGain = ctx.createGain();
      villaGain.gain.value = 0;
      villaGain.connect(buses.music);
    }
    villaGain.gain.setTargetAtTime(level * (VILLA.level ?? 0.75) * (song.level ?? 1), ctx.currentTime, 0.08);
    const beatS = song.beatS ?? 60 / song.bpm, offsetS = song.offsetS || 0;
    const tr = villaTrack(id);
    if (!tr.buffer) {
      // Una descarga fallida en segundo plano nunca interrumpe la pista en curso.
      if (tr.retryAt > Date.now()) villaNext();
      return null;
    }
    if (!tr.source) {
      const src = ctx.createBufferSource();
      src.buffer = tr.buffer;
      src.connect(villaGain);
      src.onended = () => {
        if (tr.source !== src) return;            // la pausó la villa, no terminó
        tr.source = null; tr.offset = 0;
        villaNext();
      };
      tr.startedAt = ctx.currentTime - tr.offset;
      src.start(0, tr.offset);
      tr.source = src;
    }
    const elapsed = ctx.currentTime - tr.startedAt;
    if (tr.buffer.duration - elapsed < 10 && VILLA.playlist.length > 1) {
      villaTrack(VILLA.playlist[(villaIndex + 1) % VILLA.playlist.length]);
    }
    return (elapsed - offsetS) / beatS;
  },
  /** LOS PARLANTES DE LA PLAYA DEL FARO (`newYear.js → beachSound`): [{ k, pan }] de la torre izquierda y la derecha. Tocan la lista de
   *  `villa.faro.playlist`, una tras otra, y cada torre SU canal desde su lugar, así que caminando entre las dos se oyen pasar las trompetas.
   *  Con null, la pausa. */
  beachParty(mix) {
    const C = VILLA.faro;
    if (!mix || !ctx || ctx.state !== "running") {
      if (!beachV?.list.song) return;
      for (const E of beachV.ears) E.g.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
      beachV.list.pause(0.6);
      return;
    }
    if (!beachV) {
      const split = ctx.createChannelSplitter(2);
      beachV = { list: createPlaylist(ctx, split, C.playlist.map(bandSong), createShelf(openSong)), ears: [0, 1].map((i) => {
        const f = ctx.createBiquadFilter(), g = ctx.createGain(), pan = ctx.createStereoPanner?.() ?? null;
        f.type = "lowpass"; g.gain.value = 0;
        split.connect(f, i); f.connect(g);
        if (pan) g.connect(pan);
        (pan || g).connect(buses.music);
        return { f, g, pan };
      }) };
    }
    if (!beachV.list.play()) return;
    const now = ctx.currentTime;
    mix.forEach(({ k, pan }, i) => {
      const E = beachV.ears[i];
      E.g.gain.setTargetAtTime(k * C.level, now, 0.1);
      E.f.frequency.setTargetAtTime(C.hz[0] + (C.hz[1] - C.hz[0]) * k, now, 0.15);
      E.pan?.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), now, 0.08);
    });
  },
  /** Cuál suena ahí y en qué golpe va (`djSet.js → beatOf`), o null si está callada. */
  get beachBeat() { const L = beachV?.list; return L?.song ? beatOf(L.song, L.seconds * L.song.bpm / 60) : null; },
  /** LA MÚSICA DE LA CINEMÁTICA (`nativityShow.js`): la canción `id` entera, una vez. Devuelve su segundo, para que la
   *  cámara siga a la música y no al revés; null si todavía no suena. Con `level` 0 se queda donde va (la pausa). */
  showSong(id, level) {
    if (!level) { villaPause(id); return null; }
    const tr = villaTrack(id);
    if (!ctx || ctx.state !== "running" || !tr.buffer) return null;
    if (!showGain) { showGain = ctx.createGain(); showGain.connect(buses.music); }
    showGain.gain.setTargetAtTime(level, ctx.currentTime, 0.08);
    if (!tr.source && tr.offset < tr.buffer.duration - 0.1) {
      const src = tr.source = ctx.createBufferSource();
      src.buffer = tr.buffer;
      src.connect(showGain);
      tr.startedAt = ctx.currentTime - tr.offset;
      src.start(0, tr.offset);
    }
    return tr.source ? ctx.currentTime - tr.startedAt : null;
  },
  /** Se va armando (se toca fuera de línea). `true` cuando ya está lista. */
  castBells(names) { if (ctx) for (const name of names) castBells(ctx, AUDIO.recipes[name]); },
  prepareShowSong(id) { villaTrack(id).offset = 0; return !!villaTracks[id].buffer; },
  /** La canción que suena (o sonaría) en la villa: su id del registro. */
  get villaSong() { return VILLA.playlist[villaIndex] || null; },
  radioStop() {
    if (!radioV || !ctx) return;
    radioV.stop();
    for (const r of Object.values(radioSets)) { r.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03); r.set.stop(); }
  },
  /** What the mix is doing right now — for a probe or the console, never logic. */
  get mix() {
    return {
      engine: engineV ? engineV.gain.gain.value : null,
      iceCream: iceCreamV ? iceCreamV.gain.gain.value : null,
      radio: radioSets[sfx.station]?.gain.gain.value ?? radioV?.level ?? null,
      radioSong: radioSets[sfx.station]?.set.song ?? null,
      radioRecorded: radioSets[sfx.station]?.set.recorded ?? false,
      djRecorded: djV ? djV.set.recorded : false,
      beachSong: this.beachBeat?.song.id ?? null,
      station: radioV ? radioV.station : null,
      dj: djV ? djV.gain.gain.value : null,
      djNear: djV ? djV.near.gain.value : null, djNearGoal: DJ.level * DJ.live.level,
      swell: wavesV?.swell.gain.value ?? 0,
      foam: wavesV?.foam.gain.value ?? 0,
      isleBed: isleV.reduce((sum, v) => sum + v.g.gain.value + v.deep.gain.value, 0),
      waves: wavesV ? wavesV.level : null,
      rides: ridesV.filter((v) => v.id).map((v) => ({ id: v.id, motor: v.motor.gain.value, air: v.air.g.gain.value, roll: v.roll.g.gain.value })),
      djSong: djV ? djV.set.song : null,
      buses: Object.fromEntries(Object.entries(buses).map(([id, g]) => [id, g.gain.value])),
    };
  },

  // silence the continuous voices (menus, pause, results) but keep the
  // context alive so menu blips still play
  quiet() {
    this.villaRadio(0);
    for (const id of SHOW_SONGS) this.showSong(id, 0);
    this.beachParty(null);
    if (!ctx) return;
    if (wavesV) {
      wavesV.level = 0;
      for (const g of [wavesV.swell, wavesV.foam]) g.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    }
    for (const v of isleV) {
      v.id = null;
      v.g.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      v.deep.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    }
    if (engineV) engineV.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    if (driftV) driftV.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    if (iceCreamV) {
      iceCreamV.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      iceCreamV.nextAt = ctx.currentTime;
    }
    if (fountainV) {
      fountainV.spray.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      fountainV.body.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    }
    if (djV) {
      djLive(false);
      for (const g of [djV.gain, djV.near]) g.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      djV.set.stop();
    }
    for (const V of ridesV) {
      for (const g of [V.motor, V.air.g, V.roll.g, V.rub.g, V.ring.g]) g.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      V.echo?.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    }
    this.radioStop();
  },
  // Has the AudioContext actually unlocked? A one-shot fired before the first
  // gesture is silently dropped by the autoplay policy, so the boot horn needs
  // to know whether to arm itself for the next tap instead.
  get ready() { return !!ctx && ctx.state === "running"; },
  // the OS/browser suspends the context in the background; revive it
  resume() {
    if (ctx && ctx.state === "suspended") ctx.resume();
  },

  toggleMuted() {
    this.muted = !this.muted;
    saveMuted(this.muted);
    if (master && ctx) master.gain.setTargetAtTime(this.muted ? 0 : this.volume, ctx.currentTime, 0.02);
    return this.muted;
  },
};
