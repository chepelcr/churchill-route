import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Game } from "../../game/index.js";
import { pushFloat } from "../../game/state.js";
import { WORLD2D as WORLD } from "../../world2d/index.js";
import { sfx } from "../../game/audio.js";
import { isTimed } from "../../game/timers.js";
import { carriedProduct, customerLine } from "../../game/delivery.js";
import { storyMission } from "../../game/missions.js";
import { stageName, useT } from "../../i18n/index.js";
import { UI_SCREEN } from "../../domain/vocabulary.generated.js";
import Icon from "../Icon.jsx";
import Slots from "../Slots.jsx";
import TutorialOverlay from "../TutorialOverlay.jsx";
import Scoreboard from "../Scoreboard.jsx";
import { scoreboard } from "../../game/matches.js";
import HUD_ART from "../../assets/hud.json";
import { isPenaltyStage, PENALTY_KICKS } from "../../game/penaltyStage.js";

const SURF = ["agua", "cuadra", "playa", "calle", "paseo", "puente", "acera"];

export default function HUD({ onPause, onPenalties, onMission }) {
  const t = useT();
  const [muted, setMuted] = useState(sfx.muted);
  const [station, setStation] = useState(sfx.station);
  // LA EMISORA SE CAMBIA SIN PARAR. One tap cycles to the next station and
  // says which over the car for a moment; Ajustes is where they are listed.
  const cycleStation = () => {
    const id = sfx.nextStation();
    setStation(id);
    if (s.p) pushFloat(s.p.x, s.p.y, 28, "♪ " + t(`radio.${id}`), "#ffe06b");
  };
  const [debug, setDebug] = useState(Game.state.debug);
  const [dismissedTip, setDismissedTip] = useState("");
  const [dismissing, setDismissing] = useState(null);
  const s = Game.state;
  const parkLeisure = !!s.parkWalk, penaltyStage = isPenaltyStage(s.stage), mission = storyMission();
  const visibleTip = s.storyTip && s.storyTip !== dismissedTip ? s.storyTip : "";
  const dismissToast = (e) => {
    e.preventDefault(); e.stopPropagation();
    if (!dismissing) setDismissing({ kind: "toast", value: s.districtToast });
  };
  const dismissTip = (e) => {
    e.preventDefault(); e.stopPropagation();
    if (!dismissing && visibleTip) setDismissing({ kind: "tip", value: visibleTip });
  };
  const finishToastDismiss = () => {
    if (Game.state.districtToast === dismissing.value) Game.state.districtToast = null;
    setDismissing(null);
  };
  const finishTipDismiss = () => {
    setDismissedTip(dismissing.value);
    setDismissing(null);
  };
  const player = s.parkWalk?.actor ?? s.p;
  const district = player ? WORLD.districtAt(player.x, player.y) : null;
  const toggleDebug = () => {
    const v = !Game.state.debug;
    Game.state.debug = v; setDebug(v);
    try { localStorage.setItem("churchill_debug", v ? "1" : "0"); } catch (e) {}
  };
  const toast = s.districtToast;
  // fade in over 0.3s, hold, fade out over the last 0.5s of the 2.6s life
  const toastOpacity = toast ? Math.max(0, Math.min(1, toast.t / 0.3, (2.6 - toast.t) / 0.5)) : 0;
  const meltPct = s.carrying ? Math.min(1, s.carrying.melt / s.carrying.total) : 0;
  // LA BARRA HABLA DE LO QUE UNO LLEVA. Decía «% hielo» y «¡Se derrite!» sobre
  // una papi-carne y sobre un ceviche, que es la parte del reparto que el
  // jugador tiene delante todo el rato. Las cuatro frases y la unidad de la
  // barra van por el MODELO de deterioro del producto, no por el churchill.
  const spoil = s.carrying ? (carriedProduct().spoil || "melt") : "melt";
  const quip = useMemo(() => {
    if (!s.carrying) return "";
    const step = meltPct < 0.2 ? 0 : meltPct < 0.5 ? 1 : meltPct < 0.8 ? 2 : 3;
    return t(`quip.${spoil}.${step}`);
  }, [meltPct, s.carrying, spoil, t]);

  // LOS BLOQUES DEL HUD. Aquí es donde el registro se gana el sueldo: cuál de
  // las cuatro tarjetas va primero, y si la pestaña del distrito o el consejo
  // aparecen, son decisiones de diseño que estaban soldadas en el JSX. El
  // `ui-layer` y sus dos filas se quedan en CSS, que es su idioma.
  //
  // Los botones de la derecha NO son un slot cada uno: sólo existen cuando hay
  // dónde pausar (`onPause`), y en la pantalla de pausa el HUD se dibuja sin
  // ellos. Eso es una condición de la REGIÓN, no un bloque que se quita.
  const SLOTS = {
    score: () => !parkLeisure && (
      <div className="hud-card score">
        <div className="lbl">{t("hud.score")}</div>
        <div className="val">{s.score.toLocaleString()}</div>
      </div>
    ),
    combo: () => !parkLeisure && (
      <div className="hud-card combo">
        <div className="lbl">{t("hud.combo")}</div>
        <div className="val">×{s.combo}</div>
      </div>
    ),
    // NO CLOCK, NO CARD. This asked for the two mode names, which is the same
    // list `physics.js` kept and one of them was already wrong; a run without a
    // clock says so in `timeLeft` itself (timers.js).
    modeCard: () => (
      <div className="hud-card">
        <div className="lbl">{mission ? t("hud.mission", { n: mission.stage.num }) : t("hud.mode")}</div>
        <div className={"val" + (mission ? " mission-name" : "")} style={mission ? null : { fontSize: 14 }}>{mission ? stageName(mission.stage) : s.parkWalk ? t("park.onFoot") : s.mode === "tutorial" ? t("hud.tutorial") : t("hud.explore")}</div>
      </div>
    ),
    timer: () => (
      <div className={"hud-card timer" + (s.timeLeft < 20 ? " urgent" : "")}>
        <div className="lbl">{t("hud.time")}</div>
        <div className="val">{Math.ceil(s.timeLeft).toString().padStart(2, "0")}s</div>
      </div>
    ),
    stageProgress: () => (
      <div className="hud-card">
        <div className="lbl">{t("hud.level", { n: String(s.stage.num).padStart(2, "0") })}</div>
        {penaltyStage ? <div className="val" style={{ fontSize: 14 }}>{t("hud.penalties")}</div>
          : <div className="val">{s.stageDeliveries}/{s.stageTarget}</div>}
      </div>
    ),
    deliveries: () => !parkLeisure && (
      <div className="hud-card">
        <div className="lbl">{t("hud.deliveries")}</div>
        <div className="val">{s.deliveries}</div>
      </div>
    ),
    tools: () => (
      <div className="hud-right">
        <button className={"hud-btn" + (debug ? " on" : "")} onClick={toggleDebug}
          aria-label="debug"><Icon name="pin" size={20} /></button>
        <button className={"hud-btn" + (station !== "off" ? " on" : "")} onClick={cycleStation}
          aria-label={t("hud.radio")} title={t(`radio.${station}`)}><Icon name="radio" size={20} /></button>
        <button className="hud-btn" onClick={() => setMuted(sfx.toggleMuted())}
          aria-label={t("settings.muted")}><Icon name={muted ? "mute" : "sound"} size={20} /></button>
        <button className="hud-btn" onClick={onPause} aria-label={t("pause.title")}><Icon name="pause" size={20} /></button>
      </div>
    ),
    debugCoords: () => (
      <div className="debug-coords">
        x {Math.round(player.x)} · y {Math.round(player.y)}
        <span className="sep"> | </span>{SURF[WORLD.surfaceAt(player.x, player.y)] || "?"}
        <span className="sep"> | </span>{district.id}
      </div>
    ),
    // a pie tampoco: el nombre del barrio es de manejar, y caminando tapaba el parque
    match: () => <Scoreboard board={scoreboard()} />,
    penaltyOffer: () => (
      <button type="button" className="btn primary penalty-offer" onClick={onPenalties}>{t(penaltyStage ? "penalties.offerStage" : "penalties.offer")}<kbd>E</kbd></button>
    ),
    // lo que pide, antes de aceptarla
    missionOffer: () => {
      const m = WORLD.STAGES[s.missionOffer];
      return <div className="mission-offer">
        <span><b>{stageName(m)}</b><small>{isPenaltyStage(m) ? t("brief.penalties", { n: PENALTY_KICKS }) : `${m.targetDeliveries} ${t("select.deliveries")} · ${m.timeLimit}s`}</small></span>
        <button type="button" className="btn gold" onClick={onMission}>{t("mission.start", { n: m.num })}<kbd>E</kbd></button>
      </div>;
    },
    districtTab: () => (
      <div className="district-tab">
        <span className="sw" style={{ background: district.tone }}></span>
        <span className="nm">{district.name}</span>
      </div>
    ),
    districtToast: () => (
      <button type="button" className={"district-toast" + (dismissing?.kind === "toast" ? " banner-leaving" : "")}
        style={{ opacity: toastOpacity, borderColor: toast.tone }} onPointerDown={dismissToast} onClick={dismissToast}
        onAnimationEnd={dismissing?.kind === "toast" ? finishToastDismiss : undefined}
        aria-label={t("hud.dismiss")} title={t("hud.dismiss")}>
        <div className="dt-kicker" style={{ color: toast.tone }}>{t("hud.enter")}</div>
        <div className="dt-name">{toast.name}</div>
        <div className="dt-rule" style={{ background: toast.tone }}></div>
      </button>
    ),
    storyTip: () => (
      <button type="button" className={"story-tip" + (dismissing?.kind === "tip" ? " banner-leaving" : "")}
        onPointerDown={dismissTip} onClick={dismissTip}
        onAnimationEnd={dismissing?.kind === "tip" ? finishTipDismiss : undefined}
        aria-label={t("hud.dismiss")} title={t("hud.dismiss")}>
        ↳ {visibleTip}<span className="banner-close" aria-hidden="true">×</span>
      </button>
    ),
    cargo: () => (
      <div className="melt-bar">
        <div className="row">
          <span className="name">→ {s.carrying.customer.name}</span>
          <span className="pct">{Math.round((1 - meltPct) * 100)}{t(`hud.keep.${spoil}`)}</span>
        </div>
        <div className="bar"><div className="fill" style={{ width: `${meltPct * 100}%` }}></div></div>
        {!s.tutorial && <div className="quip">{quip} <span style={{ opacity: 0.5 }}>· {customerLine(s.carrying.customer, s.carrying.product)}</span></div>}
      </div>
    ),
  };
  // NEGACIONES Y COMPUESTOS SON LLAVES, nunca expresiones: `Slots` no sabe
  // interpretar una, a propósito.
  const ctx = {
    isTimed: isTimed(s), openRun: !isTimed(s) && !s.stage, hasCombo: !penaltyStage,
    inStage: !!s.stage, freeRun: !s.stage && !mission,
    canPause: !!onPause,
    debugOn: !!debug,
    // a pie no: el cartel del barrio es un botón en el medio de la pantalla y se comía el arrastre de la cámara
    hasToast: !s.tutorial && !parkLeisure && !!toast && (toastOpacity > 0 || dismissing?.kind === "toast"),
    hasTip: !s.tutorial && !!visibleTip && (s.missionOffer === null || parkLeisure),
    carrying: !!s.carrying,
    hasMatch: !!s.match?.match, showDistrict: !parkLeisure && !s.match?.match,
    penaltyOffer: !!s.penaltyOffer && !!onPenalties && s.missionOffer === null,
    missionOffer: s.missionOffer !== null && !parkLeisure && !!onMission,
  };
  const slot = (region) => <Slots screen={UI_SCREEN.PLAYING} region={region} ctx={ctx} slots={SLOTS} />;

  // el ancla la pinta el lienzo, pero su lugar lo dan los botones: pegada al de ubicaciones, o debajo si no cabe
  const layer = useRef(null);
  useLayoutEffect(() => {
    const cards = layer.current.querySelector(".hud-top"), tools = layer.current.querySelector(".hud-right");
    if (!tools) return;
    const { radius, gap } = HUD_ART.compass;
    const place = () => {
      const x = tools.offsetLeft - gap - radius, y = tools.offsetTop + tools.offsetHeight / 2;
      const fits = x - radius - gap >= cards.offsetLeft + cards.offsetWidth;
      Game.state.compassAt = fits ? { x, y } : { x: tools.offsetLeft + radius, y: tools.offsetTop + tools.offsetHeight + gap + radius };
    };
    const watch = new ResizeObserver(place);
    [layer.current, cards, tools].forEach((el) => watch.observe(el));
    place();
    return () => watch.disconnect();
  }, []);

  return (
    <div className="ui-layer" ref={layer} data-tutorial={!!s.tutorial}>
      <div className="hud-top">{slot("top")}</div>
      {slot("tools")}
      {slot("overlay")}
      {s.tutorial && !s.carrying && <TutorialOverlay/>}
    </div>
  );
}
