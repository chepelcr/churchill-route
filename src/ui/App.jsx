import { Greeting, Passport, PortNotice } from "./Port.jsx";
import { finishIntro, localBook } from "../game/port.js";
import { earned } from "../domain/port.js";
import { study } from "../app/phaseZero.js";
import VehicleGarage from "./VehicleGarage.jsx";
import { liftOffer } from "../game/stairLifts.js";
import { inviteToDrive } from "../game/faroWalk.js";
import { faroOffer } from "../game/faroPlay.js";
import { closePhoto, dance, danceOffer } from "../game/parkWalk.js";
import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import { Game } from "../game/index.js";
import { addTime } from "../game/timers.js";
import { EXPLORE_REALM, GAME_MODE, STAGE_KIND, UI_SCREEN, VEHICLE_MEDIUM } from "../domain/vocabulary.generated.js";
import { WORLD2D as WORLD } from "../world2d/index.js";
import TitleScreen from "./screens/TitleScreen.jsx";
import RailwayMode from "./screens/RailwayMode.jsx";
import StageSelect from "./screens/StageSelect.jsx";
import HUD from "./screens/HUD.jsx";
import PauseScreen from "./screens/PauseScreen.jsx";
import ResultsScreen from "./screens/ResultsScreen.jsx";
import StageBrief from "./screens/StageBrief.jsx";
import ModeBrief from "./screens/ModeBrief.jsx";
import RealmPick from "./screens/RealmPick.jsx";
import LaunchScreen from "./screens/LaunchScreen.jsx";
import ArrivalScreen from "./ArrivalScreen.jsx";
import { LINKS as LAUNCH_LINKS, PLACES, clearLaunch, readLaunch } from "../app/launch.js";
import PassageScreen from "./screens/PassageScreen.jsx";
import PenaltiesScreen from "./screens/PenaltiesScreen.jsx";
import TutorialBrief from "./screens/TutorialBrief.jsx";
import { FingerHelp } from "./TutorialOverlay.jsx";
import { tuning } from "../game/tuning.js";
import BootScreen from "./screens/BootScreen.jsx";
import IntroScreen, { introSeen } from "./screens/IntroScreen.jsx";
import AccountScreen from "./screens/AccountScreen.jsx";
import { flipPage } from "./pageFlip.js";
import ProfileScreen from "./screens/ProfileScreen.jsx";
import AvatarScreen from "./screens/AvatarScreen.jsx";
import LibraryScreen from "./screens/LibraryScreen.jsx";
import RotatePrompt from "./RotatePrompt.jsx";
import UpdateBanner from "./UpdateBanner.jsx";
import SettingsScreen from "./screens/SettingsScreen.jsx";
import SupportersScreen from "./screens/SupportersScreen.jsx";
import ShopScreen from "./screens/ShopScreen.jsx";
import VehiclePicker from "./VehiclePicker.jsx";
import HolidayTrim from "./HolidayTrim.jsx";
import { villa, startSeasonUpdates } from "../content/seasons.js";
import { content } from "../content/remote.js";
import { applyUiContent, applyScreen } from "./theme.js";
import { NativityNotice, NativityStage } from "./NativityShow.jsx";
import { showOwnsFrame, nightfall } from "../game/nativityShow.js";
import TouchControls from "./TouchControls.jsx";
import ParkWalkControls from "./ParkWalkControls.jsx";
import GameTweaks from "./GameTweaks.jsx";
import { enterImmersive, needsRotation } from "./immersive.js";
import { keepAwake } from "./screenAwake.js";
import { sfx } from "../game/audio.js";
import { isStageLocked } from "../game/progress.js";
import { economy } from "../game/economy.js";
import { rideIds } from "../game/feriaVisit.js";
import { currentPlayer, needsOnboarding, savePlayer } from "../game/profile.js";
import { tutorialPlayed } from "../game/tutorial.js";
import { ads } from "../monetize/ads.js";
import { iap } from "../monetize/iap.js";
import { analytics } from "../monetize/analytics.js";
import useAccount, { accountsEnabled, entryPending, entrySeen } from "./useAccount.js";

const ARRIVAL_OUT_MS = 500;   // lo que dura `boot-out` (styles.css)
export default function App() {
  // screens: boot (every launch) | intro (first run only) | title | stagepick |
  //          brief | playing | paused | over | settings | supporters | shop | vehpick
  const [screen, setScreen] = useState(UI_SCREEN.BOOT);
  const [booting, setBooting] = useState(true);   // el arranque sigue encima mientras su mar baja (`BootScreen.jsx`)
  const [portrait, setPortrait] = useState(needsRotation);
  const [allowPortrait, setAllowPortrait] = useState(false);
  const showRotatePrompt = portrait && !allowPortrait;
  const [pendingStage, setPendingStage] = useState(null);
  const [pendingMode, setPendingMode] = useState(null); // story | arcade | explore
  const [pendingRealm, setPendingRealm] = useState(null); // ciudad | estero, Recorrer only
  const [selected, setSelected] = useState(null);
  const [sky, setSky] = useState("sunny");
  const [shopCtx, setShopCtx] = useState(null);         // { tab?, veh? } deep-link into the shop
  // LA BIENVENIDA: el perfil y el editor se abren «por primera vez» (nombre obligatorio, sin volver)
  // desde la intro, y como pantallas normales desde el círculo de la portada.
  const [profileFirst, setProfileFirst] = useState(false);
  const [guest, setGuest] = useState(currentPlayer);
  // LA CUENTA (`useAccount.js`): mientras hay alguien adentro, el jugador, su progreso y su billetera son los de la cuenta. El
  // enlace del correo puede llegar con el juego abierto: se atiende al salir de lo que se esté jugando.
  const [mailLink, setMailLink] = useState(null);
  const account = useAccount({ onLink: setMailLink });
  const [accountStep, setAccountStep] = useState("start");
  const player = account.me ?? guest;

  // los accesorios que ya llevabas antes de que se vendieran siguen siendo tuyos
  useEffect(() => economy.keepWorn(player.avatar), [player.avatar]);
  async function saveProfile(patch) {
    if (account.me) return account.edit(patch);
    const next = { ...guest, ...patch };
    setGuest(next);
    return savePlayer(next);
  }
  function openProfileWelcome() {
    setProfileFirst(true);
    setScreen(UI_SCREEN.PROFILE);
  }

  // UN ENLACE O UN CÓDIGO QR (`app/launch.js`): salta la portada y el tutorial y entra de una vez a su lugar. Quien no
  // tiene perfil crea su nombre y su personaje primero, sin los mensajes del puerto.
  const [launch, setLaunch] = useState(readLaunch);
  // a dónde se está entrando de una vez (`ArrivalScreen.jsx`): { id, out }
  const [arrival, setArrival] = useState(null);
  const [unavailable, setUnavailable] = useState(false);
  const entering = useRef(false);
  const driving = useRef(null);
  const configured = useRef(false);
  const canVisit = !account.me && !!localBook();
  const walk = Game.state.parkWalk;
  const greeting = walk?.greeting && canVisit;
  const stamp = canVisit && screen === UI_SCREEN.PLAYING && Game.state.portPrize?.item.type === "visit"
    ? Game.state.portPrize.item : null;
  const bookOpen = canVisit && (unavailable || !!stamp);
  const fingerHelp = tuning.fingerHelp === "pending" && screen === UI_SCREEN.PLAYING
    && !bookOpen && !walk && !booting && !arrival && !showOwnsFrame()
    && Game.state.running && !Game.state.over && !Game.state.shootout
    && Game.state.veh?.medium === VEHICLE_MEDIUM.LAND && Game.driveControl(Game.state.veh) === "touch";
  function closeFingerHelp() {
    tuning.dismissFingerHelp();
    setTick(++tickRef.current);
  }
  function closeBook() {
    if (stamp) {
      Game.state.portPrize = null;
      Game.setParkWalkStick(0, 0);
      // en los días de Año Nuevo, primero anochece y Piri invita a ver la pólvora; el manejo viene después
      if (stamp.id === "faro" && walk && !nightfall(walk)) inviteToDrive(walk);
      // El cierre no depende de que el siguiente cuadro del mundo avance
      // estando en pausa. El efecto de pantalla restablece la simulación.
      setTick(++tickRef.current);
    }
    setUnavailable(false);
  }
  const arrive = async (id, enter, next) => {
    setArrival({ id });
    // que la pantalla de carga salga YA: armar el lugar ocupa el hilo entero, y antes empezaba sin haberla pintado
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    let ready = false;
    try { ready = await enter(); } finally {
      if (!ready) setArrival(null);
      else { setScreen(next); setArrival({ id, out: true }); setTimeout(() => setArrival(null), ARRIVAL_OUT_MS); }
    }
    return ready;
  };

  async function welcome(entry = "welcome") {
    if (arrival || entering.current) return;
    entering.current = true;
    closeBook();
    if (Game.state.over) Game.quit();
    else if (Game.state.running) quit();
    try {
      if (await Game.enterWelcome(() => true, entry)) {
        setScreen(UI_SCREEN.PLAYING);
        return;
      }
    } catch (error) {
      console.warn("No se pudo cargar la explanada", error);
    } finally {
      entering.current = false;
    }
    Game.quit();
    setScreen(UI_SCREEN.TITLE);
    setUnavailable(true);
  }
  function introduceDrive() {
    enterImmersive();
    Game.quit();
    firstDrive(startTutorialRun, true);
  }
  function keepDriving() {
    enterImmersive();
    const { p, vehicleKey } = Game.state;
    Game.startExplore({ vehicleKey, realm: EXPLORE_REALM.CIUDAD, x: p.x, y: p.y, angle: p.a, story: true });
    setScreen(UI_SCREEN.PLAYING);
  }
  /** HISTORIA. Si el aparato no puede con la vista a pie, la misma ciudad al volante. */
  async function story() {
    if (arrival || entering.current) return;
    entering.current = true;
    enterImmersive();
    let ready = false;
    try { ready = await arrive("historia", () => Game.enterStory(() => screenRef.current === UI_SCREEN.TITLE), UI_SCREEN.PLAYING); }
    catch (error) { console.warn("No se pudo abrir la explanada", error); }
    finally { entering.current = false; }
    if (!ready && screenRef.current === UI_SCREEN.TITLE) { Game.quit(); driveCity(true); }
  }
  /** La misión que se ofrece en Historia: arranca aquí mismo, con el vehículo que se trae. */
  function startMission() {
    const { missionOffer, vehicleKey, p } = Game.state;
    if (missionOffer === null) return;
    enterImmersive();
    Game.state.armedBoosts = null;
    Game.startStage(missionOffer, vehicleKey, { story: true, from: { x: p.x, y: p.y, a: p.a } });
    setScreen(UI_SCREEN.PLAYING);
  }
  // `asStory`: la misma Historia al volante, para quien no puede abrirla a pie o la deja por manejar
  const inStory = useRef(false);
  function driveCity(asStory) {
    const story = asStory === true || Game.state.story;
    closeBook();
    if (Game.state.running) quit();
    pickMode(GAME_MODE.EXPLORE);
    pickRealm(EXPLORE_REALM.CIUDAD);
    inStory.current = story;
  }

  /** Lo que sigue de la entrada: la bienvenida de quien no tiene perfil, o la portada. */
  function pastEntry() {
    if (!account.me && needsOnboarding()) { if (tutorialPlayed() || introSeen()) openProfileWelcome(); else setScreen(UI_SCREEN.INTRO); return; }
    setProfileFirst(false);
    if (launch) setScreen(UI_SCREEN.LAUNCH);
    // LA BIENVENIDA SALE HASTA TENER EL SELLO DEL FARO, también para quien ya hizo el tutorial de antes; después, la portada
    else if (canVisit && !earned(localBook(), "faro") && location.hash !== "#inicio") return welcome();
    else setScreen(UI_SCREEN.TITLE);
  }
  function openAccount(step = "start") { setAccountStep(step); setScreen(UI_SCREEN.ACCOUNT); }
  useEffect(() => { if (mailLink && !booting && ![UI_SCREEN.PLAYING, UI_SCREEN.PAUSED, UI_SCREEN.ACCOUNT].includes(screen)) openAccount(); }, [mailLink, booting, screen]);

  function leaveBoot() {
    if (mailLink) { openAccount(); return; }
    // quien llega por un código QR entra de una vez a su lugar; la entrada le sale la próxima vez que abra el juego
    if (!launch && entryPending()) { openAccount(); return; }
    if (PLACES.includes(launch?.to)) Game.preloadPlaces(true);   // el lugar se va cargando mientras se crea el perfil
    if (account.me || !needsOnboarding()) return pastEntry();
    else if (launch) openProfileWelcome();
    else if (tutorialPlayed() || introSeen()) openProfileWelcome();
    else setScreen(UI_SCREEN.INTRO);
  }
  const canvasRef = useRef(null);
  const [, setTick] = useState(0);
  const tickRef = useRef(0);
  const screenRef = useRef(screen);
  // a dónde vuelven Ajustes, el editor del personaje y la biblioteca: el perfil o la pausa
  const pageFrom = useRef(UI_SCREEN.PROFILE);
  // la pausa y lo que se abre desde ella: la partida sigue detenida y el mundo no se pasea detrás
  const inPause = screen === UI_SCREEN.PAUSED
    || ([UI_SCREEN.SETTINGS, UI_SCREEN.AVATAR, UI_SCREEN.LIBRARY].includes(screen) && pageFrom.current === UI_SCREEN.PAUSED);
  const shopFrom = useRef(UI_SCREEN.TITLE);
  useEffect(() => { screenRef.current = screen; }, [screen]);
  useEffect(() => { Game.setPlayer(player); }, [player]);

  // Single render-tick + canvas attach. DO NOT depend on `screen` here or
  // you'll spawn extra game loops every time the screen changes.
  useEffect(() => {
    Game.attachCanvas(canvasRef.current);
    // Mientras sube el mar se adelantan el lugar, el visor y el personaje.
    // Los enlaces directos y el acceso explícito a Inicio conservan su destino.
    if (!launch && !mailLink && location.hash !== "#inicio" && canVisit) Game.preloadPlaces(true);
    ads.init();     // no-ops on web
    iap.init();
    analytics.init(); // no-ops without VITE_GA_ID
    const stopSeasons = startSeasonUpdates();
    content.load(); // supporters / server NPCs / lotes (cache-first, offline-safe)
    // Authored theme + copy ride the same document, so they apply on the cached
    // copy first and again when the network answers.
    applyUiContent(content.ui);
    const stopUi = content.onChange(() => {
      applyUiContent(content.ui);
      applyScreen(screenRef.current, { manifestUi: WORLD.EDITOR_UI, contentUi: content.ui });
    });
    const query = new URLSearchParams(window.location.search);
    if (query.get("editorPlay") === "1") {
      const x = Number(query.get("x"));
      const y = Number(query.get("y"));
      if (Number.isFinite(x) && Number.isFinite(y)) {
        Game.startExplore({ x, y });
        setBooting(false);   // sin arranque: al terminar mandaba a la portada a quien ya estaba jugando
        setScreen(UI_SCREEN.PLAYING);
      }
    }
    let raf, lastTick = 0;
    // EL HUD SE REFRESCA POR TIEMPO (≈15 por segundo), no cada tres cuadros: en una pantalla de 120 Hz eso eran 40
    // pasadas de React por segundo compitiendo con el cuadro del juego, y a pie se notaba
    const tick = (now) => {
      tickRef.current += 1;
      if (now - lastTick >= 66) { lastTick = now; setTick(tickRef.current); }
      // every finished run — tutorial included — shows the results/confirmation
      // screen (ResultsScreen renders a "¡Tutorial completado!" card) instead of
      // snapping straight to the menu.
      if (Game.state.over && screenRef.current === UI_SCREEN.PLAYING)
        setScreen(UI_SCREEN.OVER);
      // LA PUERTA DEL MUELLE. El sim la levanta al ENTRAR al muelle; contestarla
      // es de aquí. Sólo desde "playing" — una oferta en pie mientras el menú de
      // pausa está abierto no puede meterle una pregunta por delante.
      if (Game.state.passageOffer !== null && screenRef.current === UI_SCREEN.PLAYING)
        setScreen(UI_SCREEN.PASSAGE);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { stopSeasons(); stopUi(); cancelAnimationFrame(raf); };
  }, []);

  // Interstitial cadence: count a finished run when the results screen shows
  // (skipped for remove-ads owners, the first-runs grace, tutorial, web).
  useEffect(() => {
    if (screen !== UI_SCREEN.OVER) return;
    ads.maybeShowInterstitial(Game.state.mode);
    account.settle();
    const s = Game.state;
    if (s.mode === GAME_MODE.TUTORIAL && s.won) finishIntro();
    analytics.track("run_end", {
      mode: s.mode, stage_id: s.stage?.id || "", won: s.won ? 1 : 0,
      score: s.score, deliveries: s.deliveries, perfect: s.perfect,
    });
  }, [screen]);

  useEffect(() => {
    const onKey = (e) => {
      if (bookOpen || fingerHelp || arrival || entering.current || Game.state.parkWalk?.greeting && Game.state.parkWalk.greeting !== "hello" || e.repeat || e.target.closest?.("input, textarea, dialog")) return;
      const walk = Game.state.parkWalk;
      if (screen === UI_SCREEN.PLAYING && (walk?.photo || walk?.library)) {
        if (e.key === "Escape") {
          if (walk.library) walk.library = false;
          else closePhoto(walk);
        }
        return;
      }
      if (screen === UI_SCREEN.PLAYING && !e.repeat && e.key.toLowerCase() === "e") {
        if (showOwnsFrame() || walk?.greeting) return;
        if (Game.state.missionOffer !== null && !walk) { startMission(); return; }
        if (Game.state.penaltyOffer && !walk) { setScreen(UI_SCREEN.PENALTIES); return; }
        if (walk?.lift) return;
        const play = liftOffer(walk) || (!Game.parkWalkNearVehicle() && faroOffer(walk));
        if (play) play.run(); else if (danceOffer(walk) && !Game.parkWalkNearVehicle()) dance(walk); else void Game.toggleParkWalk();
        return;
      }
      if (e.key.toLowerCase() === "p" || e.key === "Escape") {
        if (screen === UI_SCREEN.PLAYING) setScreen(UI_SCREEN.PAUSED);
        else if (screen === UI_SCREEN.PAUSED) setScreen(UI_SCREEN.PLAYING);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [screen, bookOpen, arrival, fingerHelp]);

  // THE ONE PLACE THAT OWNS `paused`. It recomputes on every screen change, so
  // anything that pauses by writing the flag directly is undone the moment the
  // screen it opened lands here.
  const paused = bookOpen || fingerHelp || inPause || screen === UI_SCREEN.RAILWAY || screen === UI_SCREEN.PASSAGE || screen === UI_SCREEN.PENALTIES;
  useLayoutEffect(() => {
    Game.state.paused = paused;
    study?.screen(screen, paused);
  }, [screen, paused]);

  // World-editor screen contract: each main screen can override the shared
  // accent/backdrop, while individual screens opt into copy fields below.
  useEffect(() => {
    applyScreen(screen, { manifestUi: WORLD.EDITOR_UI, contentUi: content.ui });
    document.body.dataset.gameScreen = screen;
  }, [screen]);

  // Menu screens show the live world drifting behind them (attract mode).
  useEffect(() => { Game.setAttract(!inPause && [UI_SCREEN.BOOT, UI_SCREEN.INTRO, UI_SCREEN.TITLE, UI_SCREEN.STAGEPICK,
    UI_SCREEN.SUPPORTERS, UI_SCREEN.SHOP, UI_SCREEN.VEHPICK, UI_SCREEN.MODEBRIEF, UI_SCREEN.TUTBRIEF, UI_SCREEN.LAUNCH, UI_SCREEN.PROFILE, UI_SCREEN.ACCOUNT,
    UI_SCREEN.AVATAR, UI_SCREEN.LIBRARY, UI_SCREEN.SETTINGS].includes(screen)); }, [screen]);

  // Engine/drift hum only while actually driving; menu blips stay available.
  useEffect(() => {
    if (screen === UI_SCREEN.PLAYING) { sfx.resume(); return; }
    sfx.quiet();
    sfx.resume();          // no-op until the first gesture unlocks the context
  }, [screen]);

  // La pantalla del teléfono no se apaga a media vuelta de un juego, en la fila ni con las campanas
  useEffect(() => keepAwake(() => [UI_SCREEN.BOOT, UI_SCREEN.PLAYING, UI_SCREEN.LAUNCH, UI_SCREEN.RAILWAY].includes(screenRef.current)), []);

  // Auto-pause when the tab/app goes to the background mid-run.
  useEffect(() => {
    const onVis = () => {
      if (document.hidden && screenRef.current === UI_SCREEN.PLAYING && !fingerHelp &&
          !Game.state.parkWalk?.greeting && Game.state.portPrize?.item.type !== "visit") setScreen(UI_SCREEN.PAUSED);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [fingerHelp]);

  // Mobile web: the prompt and boot sequence share the usable viewport state.
  // Try fullscreen when it becomes wide, and again on a touch for browsers
  // that require a user gesture.
  useEffect(() => {
    const pointer = window.matchMedia("(pointer: coarse)");
    const { visualViewport } = window;
    const orientation = window.screen.orientation;
    let wasPortrait = needsRotation();
    let settleTimer;
    const syncViewport = () => {
      const isPortrait = needsRotation();
      setPortrait(isPortrait);
      if (wasPortrait && !isPortrait) enterImmersive();
      wasPortrait = isPortrait;
    };
    const onRotate = () => {
      syncViewport();
      // Some browsers deliver the rotate event before resizing the viewport.
      clearTimeout(settleTimer);
      settleTimer = setTimeout(syncViewport, 120);
    };
    syncViewport();
    pointer.addEventListener?.("change", syncViewport);
    window.addEventListener("resize", syncViewport);
    window.addEventListener("pageshow", syncViewport);
    window.addEventListener("orientationchange", onRotate);
    orientation?.addEventListener?.("change", onRotate);
    visualViewport?.addEventListener("resize", syncViewport);
    window.addEventListener("touchend", enterImmersive, { passive: true });
    return () => {
      clearTimeout(settleTimer);
      pointer.removeEventListener?.("change", syncViewport);
      window.removeEventListener("resize", syncViewport);
      window.removeEventListener("pageshow", syncViewport);
      window.removeEventListener("orientationchange", onRotate);
      orientation?.removeEventListener?.("change", onRotate);
      visualViewport?.removeEventListener("resize", syncViewport);
      window.removeEventListener("touchend", enterImmersive);
    };
  }, []);

  // Guardar el arranque concreto, incluidos vehículo, nivel y mejoras. Los
  // ajustes nunca cambian la partida elegida por una lección de manejo.
  function firstDrive(start, force = false) {
    const key = "churchill_drive_setup_v1";
    try { configured.current ||= localStorage.getItem(key) === "1"; } catch { /* sesión privada */ }
    if (!force && (configured.current || tutorialPlayed())) return start();
    driving.current = () => {
      configured.current = true;
      try { localStorage.setItem(key, "1"); } catch { /* sesión privada */ }
      start();
    };
    setScreen(UI_SCREEN.TUTBRIEF);
  }
  function confirmDrive() {
    const start = driving.current;
    driving.current = null;
    start?.();
  }
  function pickMode(mode) {
    inStory.current = false;
    enterImmersive();
    if (mode === GAME_MODE.TUTORIAL) {
      if (canVisit) void welcome("replay");
      else firstDrive(startTutorialRun);
    } else {
      setSelected(null);
      setSky("sunny");
      setPendingMode(mode);
      // A RUN THAT IS NOT A STAGE HAS NO STAGE — and saying so is the fix for a
      // real bug. `pendingStage` was set by `pickStage` and never cleared, so
      // once La Travesía had been selected in a session `briefStage.kind` stayed
      // CROSSING and every later Arcade or Recorrer opened the picker on BOATS.
      setPendingStage(mode === GAME_MODE.STORY ? pendingStage : null);
      setPendingRealm(null);
      // Historia picks a level first; Recorrer picks which Puntarenas, because
      // that decides the medium; Arcade goes straight to the picker.
      setScreen(mode === GAME_MODE.STORY ? UI_SCREEN.STAGEPICK
        : mode === GAME_MODE.EXPLORE ? UI_SCREEN.REALMPICK : UI_SCREEN.VEHPICK);
    }
  }
  function pickRealm(realm) {
    setPendingRealm(realm);
    setScreen(UI_SCREEN.VEHPICK);
  }
  function beginFromPicker(vehicleKey) {
    setSelected(vehicleKey);
    setScreen(pendingMode === GAME_MODE.STORY ? UI_SCREEN.BRIEF : UI_SCREEN.MODEBRIEF);
  }
  function pickStage(idx) {
    setPendingStage({ idx });
    setSelected(null);
    setScreen(UI_SCREEN.VEHPICK);
  }
  function depart(armedBoosts) {
    enterImmersive();
    if (runMedium === VEHICLE_MEDIUM.LAND) firstDrive(() => startDrive(armedBoosts));
    else startDrive(armedBoosts);
  }
  function startDrive(armedBoosts) {
    Game.state.armedBoosts = armedBoosts;
    if (pendingMode === GAME_MODE.STORY) Game.startStage(pendingStage.idx, selected);
    else if (pendingMode === GAME_MODE.EXPLORE) Game.startExplore({ vehicleKey: selected, realm: pendingRealm, story: inStory.current });
    else Game.startArcade({ vehicleKey: selected, weather: sky });
    setScreen(UI_SCREEN.PLAYING);
  }
  function nextStage() {
    const next = Game.state.stageIdx + 1;
    const stg = WORLD.STAGES[next];
    // never advance into a PRÓXIMAMENTE (MVP-locked / WIP) level — those ship
    // later; clearing the last open level returns to the menu instead.
    if (stg && !isStageLocked(next)) {
      pickStage(next);
    } else { setScreen(UI_SCREEN.TITLE); }
  }
  // Restart THIS run. It has to dispatch on the actual mode: the old fallback
  // sent anything that wasn't the tutorial or a story stage to startArcade, so
  // "restart" in Recorrer silently dropped you into a 3-minute timed Arcade run
  // instead of rebooting the open world.
  function again() {
    enterImmersive();
    const k = Game.state.vehicleKey;
    if (Game.state.mode === GAME_MODE.TUTORIAL) Game.startTutorial({ vehicleKey: k });
    // …and Recorrer restarts in the SAME Puntarenas: re-running the estuary as
    // the city would put a hull on the Paseo.
    else if (Game.state.mode === GAME_MODE.EXPLORE) Game.startExplore({ vehicleKey: k, realm: Game.state.exploreRealm, story: Game.state.story });
    else if (Game.state.stage) Game.startStage(Game.state.stageIdx, k, { story: Game.state.story });
    else Game.startArcade({ vehicleKey: k });
    setScreen(UI_SCREEN.PLAYING);
  }
  // Recorrer has no level to restart — it is the open world, with no clock and
  // no target — so it gets no restart button at all.
  const canRestart = Game.state.mode !== GAME_MODE.TUTORIAL && Game.state.mode !== GAME_MODE.EXPLORE;
  // rewarded-ad continue: revive the lost run with extra time (once per run)
  function continueRun() {
    addTime(Game.state, 60);
    Game.state.over = false; Game.state.won = false;
    Game.state.usedAdContinue = true;
    setScreen(UI_SCREEN.PLAYING);
  }
  function quit() {
    // abandoned runs never reach the results screen — count them here
    if (Game.state.running && !Game.state.over) {
      study?.quit(Game.state.mode === GAME_MODE.TUTORIAL);
      analytics.track("run_quit", { mode: Game.state.mode, score: Game.state.score, deliveries: Game.state.deliveries });
    }
    Game.quit();
    account.settle();
    setScreen(UI_SCREEN.TITLE);
  }
  function startTutorialRun() {
    enterImmersive();
    Game.startTutorial({ vehicleKey: Game.state.vehicleKey });
    setScreen(UI_SCREEN.PLAYING);
  }
  // «Ir a…» después de canjear un código: a su lugar del mundo, a la tienda o a tu personaje (`launch.js → DESTINATIONS`)
  // a la villa desde un aviso: lo que se estuviera jugando se deja, como con «Salir»
  function visitVilla() {
    enterImmersive();
    if (Game.state.running) quit();
    void arrive("villa", () => Game.enterVilla(() => true), UI_SCREEN.PLAYING);
  }
  function visitFaro() {
    enterImmersive();
    if (Game.state.running) quit();
    void arrive("faro", () => Game.enterFaro(() => true), UI_SCREEN.PLAYING);
  }
  /** La fiesta de Año Nuevo sigue en la feria. */
  function visitFeria() {
    enterImmersive();
    if (Game.state.running) quit();
    void arrive("feria", () => Game.enterFeria(() => true), UI_SCREEN.PLAYING);
  }
  function goToLink(link) {
    enterImmersive();
    if (PLACES.includes(link.to)) { setLaunch({ ...link, redeemed: true }); setScreen(UI_SCREEN.LAUNCH); return; }
    clearLaunch(); setLaunch(null);
    if (link.to === "avatar") { openPage(UI_SCREEN.AVATAR, UI_SCREEN.PROFILE); return; }
    setShopCtx(null); shopFrom.current = UI_SCREEN.TITLE; setScreen(UI_SCREEN.SHOP);
  }
  // Ajustes y la biblioteca son hojas del mismo pasaporte: se llega y se vuelve pasando la página
  const backToBook = () => flipPage(-1, () => setScreen(pageFrom.current));
  function openPage(page, from) {
    pageFrom.current = from;
    flipPage(1, () => setScreen(page));
  }

  const briefStage = pendingStage ? WORLD.STAGES[pendingStage.idx] : null;
  // THE MEDIUM IS THE RUN'S, NOT A STAGE'S. It used to be read straight off
  // `briefStage.kind`, which is only the right question when the run being
  // started IS that stage — and `pendingStage` outlived the run that set it, so
  // Arcade inherited the Travesía's water. Asked per mode, a stage that does
  // not belong to this run cannot reach the answer at all.
  const holiday = !!villa();
  const openingBook = ![UI_SCREEN.LIBRARY, UI_SCREEN.AVATAR, UI_SCREEN.SETTINGS].includes(screenRef.current);
  useEffect(() => {
    // Durante la portada, en cuanto el catálogo confirme la temporada.
    if (holiday) sfx.preloadVilla();
    document.body.classList.toggle("villa-season", holiday);
    return () => document.body.classList.remove("villa-season");
  }, [holiday]);

  const runMedium = pendingMode === GAME_MODE.STORY
    ? (briefStage?.kind === STAGE_KIND.CROSSING ? VEHICLE_MEDIUM.WATER : VEHICLE_MEDIUM.LAND)
    : pendingMode === GAME_MODE.EXPLORE && pendingRealm === EXPLORE_REALM.ESTERO
      ? VEHICLE_MEDIUM.WATER : VEHICLE_MEDIUM.LAND;

  return (
    <>
      <canvas ref={canvasRef} id="game-canvas"></canvas>
      {screen === UI_SCREEN.RAILWAY && <RailwayMode onBack={() => setScreen(UI_SCREEN.TITLE)} />}
      {booting && <BootScreen hold={showRotatePrompt} onCovered={leaveBoot} onDone={() => setBooting(false)} />}
      {(screen === UI_SCREEN.INTRO || screen === UI_SCREEN.TITLE || screen === UI_SCREEN.STAGEPICK || screen === UI_SCREEN.BRIEF || screen === UI_SCREEN.MODEBRIEF || screen === UI_SCREEN.TUTBRIEF || screen === UI_SCREEN.OVER || screen === UI_SCREEN.SETTINGS || screen === UI_SCREEN.SUPPORTERS || screen === UI_SCREEN.SHOP || screen === UI_SCREEN.VEHPICK || screen === UI_SCREEN.REALMPICK || screen === UI_SCREEN.LAUNCH || screen === UI_SCREEN.PROFILE || screen === UI_SCREEN.ACCOUNT || screen === UI_SCREEN.AVATAR || screen === UI_SCREEN.LIBRARY || screen === UI_SCREEN.PAUSED) && (
        <div className="screen-anim" key={screen}>
          {screen === UI_SCREEN.INTRO && <IntroScreen onDone={openProfileWelcome} />}
          {screen === UI_SCREEN.PROFILE && <ProfileScreen firstTime={profileFirst} player={player} opening={openingBook}
            book={canVisit ? localBook() : null} onDrive={canVisit ? driveCity : null}
            onAccount={accountsEnabled ? () => openAccount() : null} account={account}
            onBack={() => setScreen(UI_SCREEN.TITLE)}
            onSettings={() => openPage(UI_SCREEN.SETTINGS, UI_SCREEN.PROFILE)}
            onEditAvatar={() => openPage(UI_SCREEN.AVATAR, UI_SCREEN.PROFILE)}
            onLibrary={() => openPage(UI_SCREEN.LIBRARY, UI_SCREEN.PROFILE)}
            onRedeemed={goToLink}
            onNext={() => openPage(UI_SCREEN.AVATAR, UI_SCREEN.PROFILE)}
            onSave={saveProfile} />}
          {/* Los enlaces conservan su destino. El invitado nuevo conoce el Faro a pie. */}
          {screen === UI_SCREEN.AVATAR && <AvatarScreen firstTime={profileFirst} player={profileFirst ? null : player} profile={player.avatar} onSave={saveProfile}
            onBack={() => setScreen(pageFrom.current)}
            onDone={async () => {
              if (!profileFirst) { setScreen(pageFrom.current); return; }
              if (accountStep === "create" && !account.me) setScreen(UI_SCREEN.ACCOUNT);
              else if (launch) setScreen(UI_SCREEN.LAUNCH);
              else if (canVisit) await welcome();
              else setScreen(UI_SCREEN.TITLE);
              setProfileFirst(false);
            }} />}
          {screen === UI_SCREEN.ACCOUNT && <AccountScreen account={account} start={accountStep} link={mailLink} characterFirst={needsOnboarding()}
            onAnonymous={() => { setMailLink(null); entrySeen(); pastEntry(); }}
            onCharacter={(next) => { setMailLink(null); setAccountStep(next || "start"); openProfileWelcome(); }}
            onEntered={() => { setMailLink(null); setAccountStep("start"); pastEntry(); }}
            onBack={account.me || !entryPending() ? () => { setMailLink(null); setScreen(UI_SCREEN.PROFILE); } : null} />}
          {screen === UI_SCREEN.LIBRARY && <LibraryScreen onBack={backToBook} />}
          {screen === UI_SCREEN.PAUSED && <PauseScreen player={player} opening={openingBook} book={canVisit ? localBook() : null} onSave={saveProfile}
            onDrive={walk ? driveCity : null}
            onResume={() => setScreen(UI_SCREEN.PLAYING)} onRestart={canRestart ? again : null}
            onSettings={() => openPage(UI_SCREEN.SETTINGS, UI_SCREEN.PAUSED)}
            onEditAvatar={() => openPage(UI_SCREEN.AVATAR, UI_SCREEN.PAUSED)}
            onLibrary={() => openPage(UI_SCREEN.LIBRARY, UI_SCREEN.PAUSED)}
            onQuit={quit} />}
          {screen === UI_SCREEN.TITLE && !unavailable && <TitleScreen editorConfig={WORLD.EDITOR_UI?.screens?.title} player={player} onPickMode={pickMode} onStory={story} onRailway={() => { enterImmersive(); setScreen(UI_SCREEN.RAILWAY); }} onProfile={() => { setProfileFirst(false); setScreen(UI_SCREEN.PROFILE); }} onSupporters={() => setScreen(UI_SCREEN.SUPPORTERS)} onShop={() => { setShopCtx(null); shopFrom.current = UI_SCREEN.TITLE; setScreen(UI_SCREEN.SHOP); }} />}
          {screen === UI_SCREEN.SUPPORTERS && <SupportersScreen onBack={() => setScreen(UI_SCREEN.TITLE)} />}
          {screen === UI_SCREEN.SHOP && <ShopScreen deepLink={shopCtx} player={player} saveProfile={saveProfile} onBack={() => { setShopCtx(null); const back = shopFrom.current; shopFrom.current = UI_SCREEN.TITLE; setScreen(back); }} />}
          {/* The medium the pending run needs — see `runMedium`. A crossing
              stage is sailed and so is Recorrer del Estero, so the picker must
              offer boats and only boats; everything else is driven. */}
          {screen === UI_SCREEN.VEHPICK && <VehiclePicker onGo={beginFromPicker} selected={selected} onSelect={setSelected} medium={runMedium} onShop={(ctx) => { setSelected(ctx.veh); setShopCtx(ctx); shopFrom.current = UI_SCREEN.VEHPICK; setScreen(UI_SCREEN.SHOP); }} onBack={() => setScreen(pendingMode === GAME_MODE.STORY ? UI_SCREEN.STAGEPICK : pendingMode === GAME_MODE.EXPLORE && pendingRealm !== EXPLORE_REALM.CIUDAD ? UI_SCREEN.REALMPICK : UI_SCREEN.TITLE)} />}
          {screen === UI_SCREEN.REALMPICK && <RealmPick onDirect={async (id) => {
            enterImmersive();
            const enter = { penalties: Game.enterPenalties, villa: Game.enterVilla, feria: Game.enterFeria, faro: Game.enterFaro }[id];
            return arrive(id, () => enter(() => screenRef.current === UI_SCREEN.REALMPICK), id === "penalties" ? UI_SCREEN.PENALTIES : UI_SCREEN.PLAYING);
          }} onPick={pickRealm} onBack={() => setScreen(UI_SCREEN.TITLE)} />}
          {screen === UI_SCREEN.LAUNCH && launch && <LaunchScreen link={launch}
            onEnter={async () => {
              const ready = await Game.enterLaunch(launch, () => screenRef.current === UI_SCREEN.LAUNCH);
              if (ready) { clearLaunch(); setLaunch(null); setScreen(UI_SCREEN.PLAYING); analytics.track("launch_link", { link: launch.id }); }
              return ready;
            }}
            onGo={goToLink}
            onTitle={() => { clearLaunch(); setLaunch(null); setScreen(UI_SCREEN.TITLE); }} />}
          {screen === UI_SCREEN.STAGEPICK && <StageSelect onStart={pickStage} onBack={() => setScreen(UI_SCREEN.TITLE)} />}
          {(screen === UI_SCREEN.BRIEF || screen === UI_SCREEN.MODEBRIEF) && (
            <VehicleGarage vehicle={selected} onBack={() => setScreen(UI_SCREEN.VEHPICK)}
              player={player} saveProfile={saveProfile} onGo={depart}>
              {screen === UI_SCREEN.BRIEF ? <StageBrief stage={briefStage} />
                : <ModeBrief mode={pendingMode} sky={sky} setSky={setSky}
                    brief={pendingMode === GAME_MODE.EXPLORE && pendingRealm === EXPLORE_REALM.ESTERO ? "estero" : pendingMode} />}
            </VehicleGarage>
          )}
          {screen === UI_SCREEN.TUTBRIEF && <TutorialBrief onGo={confirmDrive} />}
          {screen === UI_SCREEN.OVER && <ResultsScreen onAgain={again} onNext={nextStage} onMenu={() => setScreen(UI_SCREEN.TITLE)} onContinue={continueRun}
            onDrive={keepDriving} onStory={keepDriving} onPlaza={canVisit ? () => welcome("plaza") : null} />}
          {screen === UI_SCREEN.SETTINGS && (
            <SettingsScreen
              onBack={backToBook}
              onSupporters={pageFrom.current !== UI_SCREEN.PAUSED ? () => setScreen(UI_SCREEN.SUPPORTERS) : null} />
          )}
        </div>
      )}
      {screen === UI_SCREEN.PLAYING && <NativityStage onFeria={visitFeria} onDrive={Game.state.parkWalk?.partied ? introduceDrive : driveCity} />}
      <NativityNotice screen={arrival || booting || bookOpen || fingerHelp ? null : screen} onVilla={visitVilla} onFaro={visitFaro} />
      {screen === UI_SCREEN.PLAYING && !showOwnsFrame() && !bookOpen && (greeting
        ? <Greeting onDrive={introduceDrive} onClose={quit}/>
        : fingerHelp ? <FingerHelp carrying={!!Game.state.carrying} onClose={closeFingerHelp}/>
        : <>
          <ParkWalkControls />
          <HUD onPause={() => setScreen(UI_SCREEN.PAUSED)} onPenalties={() => setScreen(UI_SCREEN.PENALTIES)} onMission={startMission} />
          {!walk && <TouchControls />}
          {canVisit && <PortNotice />}
        </>)}
      {bookOpen && <Passport player={player} stamp={stamp} onClose={closeBook}
        onWelcome={screen === UI_SCREEN.TITLE ? () => welcome() : null}
        onDrive={unavailable ? driveCity : null}/>}
      {/* El pasaje va SOBRE el mundo, no en el grupo de menús: la cortina de
          agua tiene que tapar el canvas vivo, y la pregunta se hace de pie en
          el muelle. Metida en el grupo, `screen-anim` la habría desmontado. */}
      {screen === UI_SCREEN.PASSAGE && <><HUD /><PassageScreen
        onDone={() => setScreen(UI_SCREEN.PLAYING)}
        onCancel={() => { Game.declinePassage(); setScreen(UI_SCREEN.PLAYING); }} /></>}
      {screen === UI_SCREEN.PENALTIES && <PenaltiesScreen onDone={() => setScreen(UI_SCREEN.PLAYING)} />}
      {(screen === UI_SCREEN.PLAYING || screen === UI_SCREEN.PAUSED) && <GameTweaks />}
      {holiday && ![UI_SCREEN.PLAYING, UI_SCREEN.PENALTIES, UI_SCREEN.RAILWAY].includes(screen) &&
        <HolidayTrim boot={screen === UI_SCREEN.BOOT} title={screen === UI_SCREEN.TITLE} />}
      {showRotatePrompt && <RotatePrompt onContinue={() => setAllowPortrait(true)} />}
      {arrival && <ArrivalScreen {...arrival} />}
      <UpdateBanner />
    </>
  );
}
