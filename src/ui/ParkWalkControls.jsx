import { occupied } from "../game/villaGuests.js";
import { mounts, isSleigh } from "../domain/carousel.js";
import HolidayLibrary from "./HolidayLibrary.jsx";
import { nearby, visit, wishes, price } from "../game/villa.js";
import { economy } from "../game/economy.js";
import React, { useRef, useEffect } from "react";
import { Game } from "../game/index.js";
import { useT } from "../i18n/index.js";
import { STICK_MAX } from "../game/parkWalk.js";
import SIM from "../content/simulation.json";

// el recorrido de la perilla hasta el borde, en fracciones del ancho del aro (`simulation.json → onFoot`)
const INNER_K = SIM.onFoot.stickInnerK;

export default function ParkWalkControls() {
  const t = useT(), s = Game.state;
  const walking = s.parkWalk?.phase === "walking";
  const look = useRef(new Map()), pinch = useRef(null), joystick = useRef(null), knob = useRef(null), running = useRef(false);
  useEffect(() => () => { Game.setParkWalkStick(0, 0); }, []);
  useEffect(() => {
    if (walking) return;
    look.current.clear(); pinch.current = null; joystick.current = null;
    Game.setParkWalkStick(0, 0);
  }, [walking]);
  // la oferta de bajarse nace del mundo (`maintainParkOffer`): apenas aparece, Three.js empieza a cargar
  useEffect(() => { if (s.parkOffer) Game.prefetchParkWalk(); }, [s.parkOffer]);
  if (!s.parkWalk && !s.parkOffer) return null;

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
  const station = nearby(s.parkWalk), trip = s.parkWalk?.visit;
  const walk = s.parkWalk, photo = walk?.photo;
  const activeAction = !trip && !station && (!s.parkWalk || walking && near);
  return <div className="park-walk-controls">
    {walking && <>
      <div className="park-look" aria-hidden="true"
        onPointerDown={downLook} onPointerMove={moveLook}
        onPointerUp={endLook} onPointerCancel={endLook} onLostPointerCapture={endLook}
        onWheel={(e) => Game.zoomParkWalk(Math.exp(-e.deltaY * 0.0015))} />
      {!trip && !walk.library && <div className="villa-camera">
        {photo ? <>
          <button type="button" className="btn secondary" onClick={() => { delete walk.photo; walk.cam = null; }}>{t("settings.back")}</button>
          <button type="button" className="btn secondary" aria-pressed={photo.subject}
            onClick={() => { photo.subject = !photo.subject; walk.cam = null; }}>{t(photo.subject ? "holiday.hide" : "holiday.show")}</button>
          <button type="button" className="btn gold" disabled={photo.status === "saving"}
            onClick={() => { photo.pending = true; photo.status = "saving"; }}>{t("holiday.take")}</button>
          {photo.status && <span role="status">{t("holiday." + photo.status)}</span>}
        </> : <button type="button" className="btn secondary" onClick={() => {
          Game.setParkWalkStick(0, 0); walk.photo = { subject: false }; walk.lookPitch = 0;
        }}>{t("holiday.camera")}</button>}
      </div>}
      {walk.library && <HolidayLibrary workshop onClose={() => { walk.library = false; }} />}
      {!trip && !photo && !walk.library && <div className="park-stick" role="group" aria-label={t("park.joystick")}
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
        {t(walking ? "park.board" : "park.walk")}<kbd>E</kbd>
      </button>}
      {station?.kind === "lantern-workshop" && <button className="btn primary park-action" type="button"
        onClick={() => { Game.setParkWalkStick(0, 0); walk.library = true; }}>{t("holiday.workshop")}</button>}
      {station?.kind === "christmas-mail" && <>
        <span>{t("villa.wish")}</span>
        {wishes.map(w => <button type="button" className="btn primary park-action" key={w}
          onClick={() => visit(s.parkWalk, w)}>{t(w)}</button>)}
      </>}
      {station?.kind === "carousel" && <>
        <span>{t("villa.price", { price })}</span>
        {!economy.canAfford(price) && <span>{t("villa.short", { n: price - economy.coins })}</span>}
        <div className="villa-seats" role="group" aria-label={t("villa.pick")}>
          {mounts.map((label, i) => {
            if (s.player?.avatar?.wheelchair?.enabled && !isSleigh(i)) return null;
            const full = occupied(i);
            return <button type="button" className="btn primary park-action" key={i}
              disabled={full || !economy.canAfford(price)} onClick={() => { Game.setParkWalkStick(0, 0); visit(s.parkWalk, i); }}>
              <b>{i + 1}</b><span>{t(`villa.${label}`)}{full && <small>{t("villa.busy")}</small>}</span>
            </button>;
          })}
        </div>
      </>}
      {trip?.pending && <span role="status">{t("villa.wait")}</span>}
      {trip && !trip.ride && <span>{t(trip.elapsed >= 2.55 ? "villa.sent" : trip.choice)}</span>}
      {walking && !station && !trip && <>
        {!near && <span>{t("park.return")}</span>}
        <span className="park-walk-help" aria-hidden="true">{t("park.keys")}</span>
      </>}
    </div>}
  </div>;
}
