import React, { useRef, useEffect } from "react";
import { Game } from "../game/index.js";
import { useT } from "../i18n/index.js";

export default function ParkWalkControls() {
  const t = useT(), s = Game.state;
  const walking = s.parkWalk?.phase === "walking";
  const look = useRef(null), joystick = useRef(null), knob = useRef(null);
  useEffect(() => () => { Game.setParkWalkStick(0, 0); }, []);
  useEffect(() => {
    if (walking) return;
    look.current = joystick.current = null;
    Game.setParkWalkStick(0, 0);
  }, [walking]);
  // la oferta de bajarse nace del mundo (`maintainParkOffer`): apenas aparece, Three.js empieza a cargar
  useEffect(() => { if (s.parkOffer) Game.prefetchParkWalk(); }, [s.parkOffer]);
  if (!s.parkWalk && !s.parkOffer) return null;

  const moveStick = (e) => {
    if (joystick.current !== e.pointerId) return;
    const area = e.currentTarget.getBoundingClientRect(), radius = area.width * 0.32;
    let x = (e.clientX - area.left - area.width / 2) / radius;
    let y = (e.clientY - area.top - area.height / 2) / radius;
    const length = Math.max(1, Math.hypot(x, y));
    x /= length; y /= length;
    knob.current.style.transform = `translate(${x * radius}px, ${y * radius}px)`;
    Game.setParkWalkStick(x, y);
  };
  const endStick = (e) => {
    if (joystick.current !== e.pointerId) return;
    joystick.current = null;
    if (knob.current) knob.current.style.transform = "";
    Game.setParkWalkStick(0, 0);
  };
  const endLook = (e) => { if (look.current?.id === e.pointerId) look.current = null; };
  const near = Game.parkWalkNearVehicle();
  const activeAction = !s.parkWalk || walking && near;
  return <div className="park-walk-controls">
    {walking && <>
      <div className="park-look" aria-hidden="true"
        onPointerDown={(e) => {
          if (e.button !== 0 || look.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          look.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          const last = look.current;
          if (last?.id !== e.pointerId) return;
          Game.orbitParkWalk(e.clientX - last.x, e.clientY - last.y);
          last.x = e.clientX; last.y = e.clientY;
        }}
        onPointerUp={endLook} onPointerCancel={endLook} onLostPointerCapture={endLook} />
      <div className="park-stick" role="group" aria-label={t("park.joystick")}
        onPointerDown={(e) => {
          if (joystick.current != null) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          joystick.current = e.pointerId;
          moveStick(e);
        }} onPointerMove={moveStick} onPointerUp={endStick} onPointerCancel={endStick} onLostPointerCapture={endStick}>
        <span ref={knob} />
      </div>
    </>}
    <div className="park-walk-prompt" data-walking={walking || undefined}>
      {activeAction && <button className="btn primary park-action" type="button" disabled={s.parkWalkLoading}
        onClick={() => void Game.toggleParkWalk()}>
        {t(walking ? "park.board" : "park.walk")}<kbd>E</kbd>
      </button>}
      {walking && <>
        {!near && <span>{t("park.return")}</span>}
        <span className="park-walk-help" aria-hidden="true">{t("park.keys")}</span>
      </>}
    </div>
  </div>;
}
