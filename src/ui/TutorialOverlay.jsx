import React, { useLayoutEffect, useRef, useState } from "react";
import { Game } from "../game/index.js";
import { useT } from "../i18n/index.js";
import { PIRI } from "../domain/port.js";
import { lookFor } from "../avatar/people.js";
import { AvatarHead } from "./avatar/PixelAvatar.jsx";
import Icon from "./Icon.jsx";

function elRect(sel, pad) {
  const r = document.querySelector(sel)?.getBoundingClientRect();
  if (!r?.width || !r.height) return null;
  return { left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 };
}

function compassRect(dial) {
  if (!dial) return null;
  const r = dial.radius + 5;
  return { left: dial.x - r, top: dial.y - r, width: 2 * r, height: 2 * r };
}

function GuidePortrait() {
  return <div className="tut-guide"><AvatarHead profile={lookFor("puerto", PIRI.seed)} size={58}/></div>;
}

function FingerDemo({ action }) {
  return <div className={"tut-finger " + action} aria-hidden="true">
    <div className="tut-finger-track" />
    <div className="tut-finger-hand"><Icon name="hand" size={30} /></div>
    <div className="tut-finger-car"><Icon name="car" size={26} /></div>
    {action === "turbo" && <div className="tut-finger-flame"><Icon name="bolt" size={24} /></div>}
  </div>;
}

// Ayuda opcional sobre el mapa detenido. No inicia otra partida ni avanza la lección.
export function FingerHelp({ carrying, onClose }) {
  const t = useT();
  const ref = useRef(null);
  const [part, setPart] = useState("offer");
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  function next() {
    if (part === "offer") setPart("demo");
    else if (part === "demo" && carrying) setPart("delivery");
    else onClose();
  }
  return <dialog ref={ref} className="finger-help" data-part={part} aria-labelledby="finger-title"
    aria-describedby="finger-message" onCancel={onClose}>
    {part === "demo" && <FingerDemo action="turbo"/>}
    <section className="tut-panel">
      <GuidePortrait/>
      <div className="tut-copy">
        <div className="tut-step"><strong id="finger-title">{t("port.guide")}</strong></div>
        <div className="tut-text" id="finger-message" role="status">
          {t("tut.finger." + part)}{part === "offer" && carrying && " " + t("tut.finger.frozen")}
        </div>
      </div>
      <div className="finger-actions">
        <button className="btn gold" onClick={next}>{t(part === "offer" ? "tut.finger.show" : part === "demo" ? "tut.finger.ok" : "tut.finger.resume")}</button>
        {part === "offer" && <button className="btn secondary" onClick={onClose}>{t("tut.finger.skip")}</button>}
      </div>
    </section>
  </dialog>;
}

// El texto siempre está en la misma tarjeta. Sólo se mueve el resaltado.
export default function TutorialOverlay() {
  const t = useT(), s = Game.state, T = s.tutorial;
  if (!T || s.over || s.paused) return null;
  const control = Game.driveControl(s.veh);
  const keys = control === "keys" && [["W", "A", "S", "D"], ["W"], ["X"], [t("key.space")]][T.step];
  const finger = control === "touch" && ["steer", "speed", "turbo"][T.step];
  const dial = T.step === 4 || T.step === 5;
  const rect = dial ? compassRect(T.compass)
    : T.step === 3 ? elRect(".pedal.brake", 9)
    : T.step < 3 ? elRect(".drive-stick", 6) : null;
  const done = T.step >= T.total - 1;

  return <div className="tut-overlay" data-control={control}>
    {rect && <div aria-hidden="true" className={"tut-spot " + (dial ? "dial" : "round")} style={rect}>
      {!dial && <div className="tut-arrow above">▼</div>}
    </div>}
    {finger && <FingerDemo action={finger}/>}
    <section className={"tut-panel" + (done ? " done" : "")}>
      <GuidePortrait/>
      <div className="tut-copy" role="status" aria-atomic="true">
        <div className="tut-step">
          <strong>{t("port.guide")}</strong>
          <span>{t("tut.step", { n: Math.min(T.step + 1, T.total), total: T.total })}</span>
          {keys && <span className="tut-keys" aria-hidden="true">
            {keys.map(k => <kbd key={k} className="tut-key">{k}</kbd>)}
          </span>}
        </div>
        <div className="tut-text">{t(Game.tutorialStepKey(control), { n: s.stageTarget - s.stageDeliveries })}</div>
      </div>
    </section>
  </div>;
}
