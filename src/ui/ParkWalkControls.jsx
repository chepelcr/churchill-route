import { occupied } from "../game/villaGuests.js";
import { mounts, isSleigh, rideDuration, boarding, docking } from "../domain/carousel.js";
import LanternWorkshop from "./LanternWorkshop.jsx";
import CoinIcon from "./CoinIcon.jsx";
import Icon from "./Icon.jsx";
import { designs, bellColors, colorOf, duration, MOTIF_GLYPH } from "../domain/villaLights.js";
import { nearby, visit, wishes, price, leaveRide, lighting, chooseBellColor, ringBell } from "../game/villa.js";
import { RIDES, chooseExit, chooseSide, entranceHint, exitChoice, leaveFeriaRide, mountRide, rideOffer, sideChoice } from "../game/feriaVisit.js";
import { canWatch, nearNativity, startNativity } from "../game/nativityShow.js";
import { economy } from "../game/economy.js";
import React, { useRef, useEffect, useState } from "react";
import { Game } from "../game/index.js";
import { useT } from "../i18n/index.js";
import { openPhoto, closePhoto, resetPhoto, framePhoto, placeCopy, feriaFooting, danceOffer, dance, stopDancing, STICK_MAX } from "../game/parkWalk.js";
import { faroOffer } from "../game/faroPlay.js";
import SIM from "../content/simulation.json";

// el recorrido de la perilla hasta el borde, en fracciones del ancho del aro (`simulation.json → onFoot`)
const INNER_K = SIM.onFoot.stickInnerK;

// LOS BOTONES DEL TRAMPOLÍN: uno dobla las rodillas mientras se mantiene (o la barra espaciadora) y su anillo dice cuánto va cargado; el otro, en el
// aire, da la voltereta mientras se mantiene (o la F). La palanca corre a la persona por la lona
function JumpPad({ play, t }) {
  const hold = (name) => { const set = (on) => (e) => { e.preventDefault(); if (on) e.currentTarget.setPointerCapture(e.pointerId); play[name] = on; }; return { onContextMenu: (e) => e.preventDefault(), onPointerDown: set(true), onPointerUp: set(false), onPointerCancel: set(false), onLostPointerCapture: set(false) }; };
  useEffect(() => () => { play.press = play.flip = false; }, [play]);
  const body = play.body, note = play.note;
  return <>
    {note && <strong className="jump-note" key={note.key + (note.n || "")} role="status">{t(note.key, { n: note.n })}</strong>}
    <div className="jump-row">
      <button type="button" className="btn jump-pad" disabled={body?.pad} style={{ "--charge": body?.charge || 0 }} {...hold("press")}>
        <span>{t("faro.jump.hold")}</span>{body?.H > 0.3 && <small>{t("faro.jump.height", { m: body.H.toFixed(1) })}</small>}
      </button>
      <button type="button" className="btn jump-pad jump-flip" {...hold("flip")}><span>{t("faro.jump.flip")}</span></button>
    </div>
    {!(play.best > 3) && <span className="park-walk-help">{t("faro.jump.help")}</span>}
  </>;
}

export default function ParkWalkControls() {
  const t = useT(), s = Game.state;
  const walk = s.parkWalk, photo = walk?.photo, trip = walk?.visit, show = lighting();
  const walking = walk?.phase === "walking";
  // en los chocones la misma perilla de caminar maneja el carrito
  const driving = !!trip?.feria && trip.drive && trip.stage === "ride";
  const controls = walking && !photo && !walk.library && (!trip || driving) && !show?.view;
  const look = useRef(new Map()), pinch = useRef(null), joystick = useRef(null), knob = useRef(null), running = useRef(false);
  // EL CARRUSEL SE OFRECE EN DOS TIEMPOS: al llegar sólo «Montarse»; las monturas, al tocarlo. Se cierra al irse
  // de la rampa o al montarse.
  const station = nearby(walk), fair = station ? null : rideOffer(walk), lost = station || fair ? null : entranceHint(walk);
  const floor = !station && !fair && danceOffer(walk);
  const play = faroOffer(walk);
  const [seats, setSeats] = useState(false);
  const afford = economy.carouselPass || economy.canAfford(price);
  useEffect(() => { setSeats(false); }, [station?.id, !!trip]);
  useEffect(() => () => { Game.setParkWalkStick(0, 0); }, []);
  useEffect(() => {
    if (controls) return;
    look.current.clear(); pinch.current = null; joystick.current = null;
    Game.setParkWalkStick(0, 0);
  }, [controls]);
  // la oferta de bajarse nace del mundo (`maintainParkOffer`): apenas aparece, Three.js empieza a cargar
  useEffect(() => { if (s.parkOffer) Game.prefetchParkWalk(); }, [s.parkOffer]);
  // montarse: con cuenta, el pase lo gasta el servidor antes de caminar a la entrada
  const [asking, setAsking] = useState(false), [passIssue, setPassIssue] = useState(null);
  useEffect(() => setPassIssue(null), [fair?.id]);
  const ride = async (id) => {
    Game.setParkWalkStick(0, 0); setAsking(true); setPassIssue(null);
    try { if (await economy.redeem(id)) mountRide(Game.state.parkWalk, feriaFooting); else setPassIssue("feria.passes.gone"); }
    catch { setPassIssue("feria.passes.unavailable"); }
    setAsking(false);
  };
  if (!s.parkWalk && !s.parkOffer || walk?.intro) return null;   // mientras la cámara baja, sólo se mira

  // LA PERILLA: adentro del aro va de paso a trote; pasado el borde, hasta el aro de correr, CORRE — como el
  // turbo de manejar con el dedo lejos. Se mide en radios del recorrido interior (`STICK_MAX` es el aro de correr).
  const moveStick = (e) => {
    if (joystick.current !== e.pointerId) return;
    const area = e.currentTarget.getBoundingClientRect(), inner = area.width * INNER_K;
    let x = (e.clientX - area.left - area.width / 2) / inner;
    let y = (e.clientY - area.top - area.height / 2) / inner;
    const m = Math.hypot(x, y), k = m > STICK_MAX ? STICK_MAX / m : 1;
    x *= k; y *= k;
    knob.current.style.transform = `translate(${x * inner}px, ${y * inner}px)`;
    const run = m > 1;
    if (run !== running.current) {
      running.current = run;
      e.currentTarget.dataset.run = run ? "1" : "";
      if (run) navigator.vibrate?.(12);
    }
    Game.setParkWalkStick(x, y);
  };
  const endStick = (e) => {
    if (joystick.current !== e.pointerId) return;
    joystick.current = null;
    running.current = false;
    e.currentTarget.dataset.run = "";
    if (knob.current) knob.current.style.transform = "";
    Game.setParkWalkStick(0, 0);
  };
  // LA CÁMARA: un dedo la gira; dos dedos la acercan o la alejan (el pellizco), y en PC la rueda del mouse
  const spread = () => { const [a, b] = [...look.current.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const downLook = (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    look.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pinch.current = look.current.size === 2 ? spread() : null;
  };
  const moveLook = (e) => {
    const last = look.current.get(e.pointerId);
    if (!last) return;
    const dx = e.clientX - last.x, dy = e.clientY - last.y;
    last.x = e.clientX; last.y = e.clientY;
    if (look.current.size >= 2) {
      const d = spread();
      if (pinch.current && d > 0) Game.zoomParkWalk(d / pinch.current);
      pinch.current = d;
    } else Game.orbitParkWalk(dx, dy);
  };
  const endLook = (e) => {
    if (!look.current.delete(e.pointerId)) return;
    pinch.current = look.current.size === 2 ? spread() : null;
  };
  const near = Game.parkWalkNearVehicle();
  const design = colorOf(economy.holiday, walk?.palette);
  const hasLight = economy.holiday.active != null;
  const palette = !hasLight && <div className="villa-palette">
    {designs.map((d,i) => <button type="button" key={d.name} aria-label={t("villa." + d.name)}
      aria-pressed={d.color === design.color} style={{ background: d.color }}
      onClick={() => { walk.palette = i; delete walk.postcard; }}>{["♥", "≈", "★"][i]}</button>)}
  </div>;
  const activeAction = !trip && !station && !fair && (!s.parkWalk || walking && near && !walk.play);
  return <div className="park-walk-controls">
    {walking && <>
      <div className="park-look" aria-hidden="true"
        onPointerDown={downLook} onPointerMove={moveLook}
        onPointerUp={endLook} onPointerCancel={endLook} onLostPointerCapture={endLook}
        onWheel={(e) => Game.zoomParkWalk(Math.exp(-e.deltaY * 0.0015))} />
      {trip?.ride && !trip.feria && !trip.pending && <div className="villa-camera">
        <button className="btn secondary" onClick={() => { trip.fixed = !trip.fixed; }}>{t(trip.fixed ? "villa.follow" : "villa.fixed")}</button>
        {/* la foto de la vuelta: lo que está en pantalla, a la Biblioteca (`three/index.js → capturePhoto`) */}
        <button type="button" className="btn secondary" disabled={trip.snap?.status === "saving"}
          onClick={() => { trip.snap = { pending: true, status: "saving", subject: true }; }}>{t("holiday.take")}</button>
        <button className="btn gold" disabled={trip.leave || trip.elapsed >= rideDuration - boarding - docking}
          onClick={() => leaveRide(walk)}>{t(trip.leave ? "villa.braking" : "villa.leave")}</button>
        {trip.snap?.failedBlob && <DownloadPhoto blob={trip.snap.failedBlob} label={t("holiday.download")} />}
        {trip.snap?.status && <span role="status">{t("holiday." + trip.snap.status)}</span>}
      </div>}
      {trip?.feria && trip.stage !== "walk" && trip.stage !== "away" && <div className="villa-camera">
        {!trip.fixed && <button type="button" className="btn secondary" onClick={() => { trip.view = trip.view === "seat" ? "out" : "seat"; }}>
          {t(trip.view === "seat" ? "feria.outside" : "feria.inside")}</button>}
        <button type="button" className="btn secondary" disabled={trip.snap?.status === "saving"}
          onClick={() => { trip.snap = { pending: true, status: "saving", subject: trip.view !== "seat" }; }}>{t("holiday.take")}</button>
        {/* el teleférico lleva hasta la otra estación y ahí se baja todo el mundo: no hay nada que tocar */}
        {!trip.line && <button type="button" className="btn gold" disabled={trip.stage !== "ride" || trip.leave} onClick={() => leaveFeriaRide(walk)}>
          {t(trip.leave ? "villa.braking" : "villa.leave")}</button>}
        {trip.snap?.failedBlob && <DownloadPhoto blob={trip.snap.failedBlob} label={t("holiday.download")} />}
        {trip.snap?.status && <span role="status">{t("holiday." + trip.snap.status)}</span>}
      </div>}
      {!trip && !walk.library && !show?.view && <div className="villa-camera">
        {photo ? <>
          <button type="button" className="btn secondary" onClick={() => closePhoto(walk)}>{t("settings.back")}</button>
          <button type="button" className="btn secondary" aria-pressed={photo.subject}
            onClick={() => framePhoto(walk, !photo.subject)}>{t(photo.subject ? "holiday.hide" : "holiday.show")}</button>
          <button type="button" className="btn secondary" onClick={() => resetPhoto(walk)}>{t("holiday.recenter")}</button>
          <button type="button" className="btn gold" disabled={photo.status === "saving"}
            onClick={() => { photo.pending = true; photo.status = "saving"; }}>{t("holiday.take")}</button>
          {photo.failedBlob && <DownloadPhoto blob={photo.failedBlob} label={t("holiday.download")} />}
          {photo.status && <span role="status">{t("holiday." + photo.status)}</span>}
        </> : <button type="button" className="btn secondary" onClick={() => {
          openPhoto(walk);
        }}>{t("holiday.camera")}</button>}
      </div>}
      {walk.library && <LanternWorkshop onEquip={() => { walk.library = false; visit(walk, "lantern"); }} onClose={() => { walk.library = false; }} />}
      {controls && <div className="park-stick" role="group" aria-label={t("park.joystick")}
        onPointerDown={(e) => {
          if (joystick.current != null) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          joystick.current = e.pointerId;
          moveStick(e);
        }} onPointerMove={moveStick} onPointerUp={endStick} onPointerCancel={endStick} onLostPointerCapture={endStick}>
        <span ref={knob} />
      </div>}
    </>}
    {!photo && !walk?.library && <div className="park-walk-prompt" data-walking={walking || undefined}>
      {activeAction && <button className="btn primary park-action" type="button" disabled={s.parkWalkLoading}
        onClick={() => void Game.toggleParkWalk()}>
        {t(walking ? "park.board" : placeCopy("park.walk"))}<kbd>E</kbd>
      </button>}
      {fair && <>
        <button type="button" className="btn primary park-action" disabled={asking || !economy.canRide(fair.id, RIDES.price)}
          onClick={() => ride(fair.id)}>
          {t("feria.mount", { name: fair.name })}{" · "}{economy.hasRidePass(fair.id) ? <><Icon name="ticket" size={14} /> {t("feria.pass")}</> : <><CoinIcon size={14} /> {RIDES.price}</>}
        </button>
        {passIssue && <span role="alert">{t(passIssue)}</span>}
        {!economy.canRide(fair.id, RIDES.price) && <span>{t("villa.short", { n: RIDES.price - economy.coins })}</span>}
      </>}
      {walking && !trip && !fair && walk.place === "feria" && economy.ridePasses > 0 &&
        <span><Icon name="ticket" size={13} /> {t(economy.ridePasses === 1 ? "feria.passesOne" : "feria.passes", { n: economy.ridePasses })}</span>}
      {floor && <>
        <button type="button" className="btn primary park-action" onClick={() => dance(walk)}>{t(walk.dance ? "feria.danceNext" : "feria.dance")}{!near && <kbd>E</kbd>}</button>
        {walk.dance && <button type="button" className="btn secondary park-action" onClick={() => stopDancing(walk)}>{t("feria.danceStop")}</button>}
      </>}
      {walking && !trip && !station && canWatch() && nearNativity(walk) && <button type="button" className="btn primary park-action"
        onClick={() => { Game.setParkWalkStick(0, 0); startNativity(); }}>{t("nativity.watch")}</button>}
      {play && <button type="button" className="btn primary park-action" onClick={() => { Game.setParkWalkStick(0, 0); play.run(); }}>{t(play.key)}{!near && <kbd>E</kbd>}</button>}
      {walk?.play?.kind === "jump" && !walk.play.out && <JumpPad play={walk.play} t={t} />}
      {lost && <span className="park-walk-help">{t("feria.entrance", { name: lost.name })}</span>}
      {exitChoice(trip) && <>
        <span>{t("feria.exitAsk")}</span>
        <button type="button" className="btn primary park-action" onClick={() => chooseExit(walk, "feria")}>{t("feria.exitRamp")}</button>
        <button type="button" className="btn primary park-action" onClick={() => chooseExit(walk, "isla")}>{t("feria.exitIsle")}</button>
      </>}
      {sideChoice(trip) && <>
        <span>{t(trip.ride.form === "carousel" ? "feria.cartAsk" : "feria.sideAsk")}</span>
        {sideChoice(trip).map((side) => <button type="button" className="btn primary park-action" key={side} onClick={() => chooseSide(walk, side)}>{t("feria.side." + side)}</button>)}
      </>}
      {trip?.feria && trip.stage === "walk" && <span role="status">{t("feria.stopping")}</span>}
      {walk?.play?.kind === "kart" && <span className="park-walk-help">{t("drive.help")}</span>}
      {driving && <span className="park-walk-help">{t("feria.drive")}</span>}
      {station?.kind === "lantern-workshop" && <button className="btn primary park-action" type="button"
        onClick={() => { Game.setParkWalkStick(0, 0); walk.library = true; }}>{t("holiday.workshop")}</button>}
      {!trip && (show || station?.kind === "villa-bell") &&
        <BellPanel walk={walk} show={show} preferred={walk.postcard || design} />}
      {!trip && show && <button className="btn secondary park-action" onClick={() => { Game.setParkWalkStick(0,0); walk.lights.view = !show.view; walk.cam = null; }}>
        {t(show.view ? "villa.ground" : "villa.sky")} · {Math.ceil(duration - show.time)}
      </button>}
      {station?.kind === "christmas-mail" && <>
        {palette}
        <span>{t("villa.wish")}</span>
        {wishes.map(w => <button type="button" className="btn primary park-action" key={w}
          onClick={() => { Game.setParkWalkStick(0,0); visit(s.parkWalk, w); }}>{t(w)}</button>)}
      </>}
      {station?.kind === "carousel" && !seats && <>
        <button type="button" className="btn primary park-action"
          onClick={() => { Game.setParkWalkStick(0, 0); setSeats(true); }}>
          {t("villa.mount")} · {economy.carouselPass ? <><Icon name="ticket" size={14} /> {t("feria.pass")}</> : <><CoinIcon size={14} /> {price}</>}
        </button>
        {!afford && <span>{t("villa.short", { n: price - economy.coins })}</span>}
      </>}
      {station?.kind === "carousel" && seats && <>
        <span>{economy.carouselPass ? t("villa.passNote") : t("villa.price", { price })}</span>
        {!afford && <span>{t("villa.short", { n: price - economy.coins })}</span>}
        <div className="villa-seats" role="group" aria-label={t("villa.pick")}>
          {mounts.map((label, i) => {
            if (s.player?.avatar?.wheelchair?.enabled && !isSleigh(i)) return null;
            const full = occupied(i);
            return <button type="button" className="btn primary park-action" key={i}
              disabled={full || !afford} onClick={() => { Game.setParkWalkStick(0, 0); visit(s.parkWalk, i); }}>
              <b>{i + 1}</b><span>{t(`villa.${label}`)}{full && <small>{t("villa.busy")}</small>}</span>
            </button>;
          })}
        </div>
        <button type="button" className="btn secondary villa-back" onClick={() => setSeats(false)}>{t("settings.back")}</button>
      </>}
      {trip?.pending && <span role="status">{t("villa.wait")}</span>}
      {trip && !trip.ride && !trip.gift && !trip.feria && <div className="villa-postcard" style={{ borderColor: walk.postcard.color }}>
        <b style={{ color: walk.postcard.color }}>{MOTIF_GLYPH[walk.postcard.motif]}</b>
        <strong>{t(trip.elapsed >= 2.55 ? "villa.sent" : trip.choice)}</strong>
        <small>{t("villa.postmark")}</small>
      </div>}
      {walking && !station && !fair && !trip && !floor && !play && <>
        {!walk.direct && !near && <span>{t("park.return")}</span>}
        <span className="park-walk-help" aria-hidden="true">{t("park.keys")}</span>
      </>}
    </div>}
  </div>;
}

// Si el dispositivo no deja guardar en la Biblioteca, la foto se puede bajar igual.
export function DownloadPhoto({ blob, label }) {
  return <button type="button" className="btn secondary" onClick={() => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "Puerto-" + Date.now() + ".jpg";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }}>{label}</button>;
}

// Al salir del radio se desmonta el panel. Al regresar se puede elegir de nuevo.
function BellPanel({walk, show, preferred}) {
  const t = useT();
  const arrival = useRef(walk.lights);
  const first = !walk.lights || arrival.current === walk.lights;
  const choices = bellColors.some(d=>d.color===preferred.color) ? bellColors : [...bellColors,preferred];
  const selected = show?.color ?? walk.bellChoice?.color ?? preferred.color;
  return <div className="bell-panel" data-flight={show ? "active" : undefined}>
    {!show && first && <strong>{t("villa.bellHint")}</strong>}
    {(first || show) && <div className="villa-palette" role="group" aria-label={t("villa.bellHint")}>
      {choices.map((d,i) => <button type="button" key={d.color} aria-pressed={selected===d.color}
        aria-label={i<bellColors.length ? t("villa."+d.name) : t("holiday.lantern")}
        style={{background:d.color}} onClick={() => chooseBellColor(walk,d)}>
        {selected===d.color ? "✓" : ""}
      </button>)}
    </div>}
    {!show && <button className="btn gold park-action" type="button"
      onClick={() => { Game.setParkWalkStick(0,0); ringBell(walk); }}>{t("villa.ring")}</button>}
  </div>;
}
