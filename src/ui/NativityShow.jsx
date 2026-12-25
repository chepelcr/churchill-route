import React, { useEffect, useRef } from "react";
import { UI_SCREEN } from "../domain/vocabulary.generated.js";
import { SHOW, answerCall, dismissCall, leaveNativity, nativityCall, nativityOpen, poseNativity, showOwnsFrame, skipNativity } from "../game/nativityShow.js";
import { state } from "../game/state.js";
import { villa } from "../content/seasons.js";
import { DownloadPhoto } from "./ParkWalkControls.jsx";
import ArrivalScreen from "./ArrivalScreen.jsx";
import { useT } from "../i18n/index.js";

// EL NACIMIENTO, lo que va sobre la escena (`game/nativityShow.js`): el telón, el resplandor, los textos y «Saltar».
// El telón se pinta con su propio cuadro de animación: el HUD se refresca a 15 por segundo y un fundido así se ve a saltos.
export function NativityStage() {
  const t = useT(), curtain = useRef(null), glow = useRef(null);
  useEffect(() => {
    let raf = requestAnimationFrame(function paint() {
      const S = state.nativityShow;
      if (curtain.current) curtain.current.style.opacity = S?.curtain ?? 0;
      if (glow.current) glow.current.style.opacity = S?.phase === "show" ? S.glow || 0 : 0;
      raf = requestAnimationFrame(paint);
    });
    return () => cancelAnimationFrame(raf);
  }, []);
  const S = state.nativityShow;
  if (!S) return null;
  const time = ["show", "stay"].includes(S.phase) ? S.time : S.phase === "leave" ? S.time ?? 0 : -1;
  const line = SHOW.captions.find(([, from, to]) => Math.min(to, Math.max(from, time)) === time);
  const ending = time >= SHOW.title, stay = S.phase === "stay", photo = S.photo;
  return <div className="nativity-show" data-stage={showOwnsFrame() || undefined}>
    <div ref={glow} className="nativity-glow" />
    <div ref={curtain} className="nativity-curtain" />
    {S.cover && S.phase !== "bells" && <ArrivalScreen id="nacimiento" out={["show", "stay"].includes(S.phase)} />}
    {S.phase === "bells" && <p className="nativity-line" role="status">{t("nativity.bells")}</p>}
    {line && <p className="nativity-line" role="status">{t(line[0])}</p>}
    {ending && !photo && <h2 className="nativity-title" role="status">{t("nativity.title")}</h2>}
    {stay && <div className="nativity-stay">
      {photo
        ? <button type="button" className="btn gold" disabled={photo.status === "saving"} onClick={() => { photo.pending = true; photo.status = "saving"; }}>{t("holiday.take")}</button>
        : <button type="button" className="btn gold" onClick={poseNativity}>{t("nativity.photo")}</button>}
      <button type="button" className="btn secondary" onClick={leaveNativity}>{t(state.parkWalk ? "nativity.back" : "settings.back")}</button>
      {photo?.failedBlob && <DownloadPhoto blob={photo.failedBlob} label={t("holiday.download")} />}
      {photo?.status && <span role="status">{t("holiday." + photo.status)}</span>}
    </div>}
    {["bells", "load", "show"].includes(S.phase) && !S.skip && time < SHOW.title &&
      <button type="button" className="btn secondary nativity-skip" onClick={skipNativity}>{t(S.phase === "bells" ? "nativity.later" : "nativity.skip")}</button>}
  </div>;
}

let invited = false;   // la invitación, una vez cada vez que se abre el juego
const MENUS = [UI_SCREEN.TITLE, UI_SCREEN.STAGEPICK, UI_SCREEN.REALMPICK, UI_SCREEN.VEHPICK, UI_SCREEN.BRIEF, UI_SCREEN.MODEBRIEF,
  UI_SCREEN.SHOP, UI_SCREEN.SETTINGS, UI_SCREEN.SUPPORTERS, UI_SCREEN.LIBRARY, UI_SCREEN.OVER, UI_SCREEN.PAUSED];

/** LOS AVISOS: en la portada, la invitación a la villa; y a la hora del nacimiento, a quien ya está adentro, que algo
 *  está pasando — en un menú como ventana, manejando como una franja que no detiene la partida. */
export function NativityNotice({ screen, onVilla }) {
  const t = useT(), dialog = useRef(null);
  const call = nativityCall(), menu = MENUS.includes(screen);
  const kind = call && menu ? "call" : screen === UI_SCREEN.TITLE && !invited && villa() ? "invite" : null;
  useEffect(() => { if (kind && !dialog.current.open) dialog.current.showModal(); }, [kind]);
  const close = () => { invited = true; dismissCall(); };
  const go = () => { close(); if (!answerCall()) onVilla(); };
  if (kind) return <dialog ref={dialog} className="reward nativity-notice" aria-labelledby="nativity-notice"
    onCancel={(e) => { e.preventDefault(); close(); }}>
    <h2 id="nativity-notice">{t(`nativity.${kind}`)}</h2>
    <p>{t(kind === "call" ? "nativity.call.note" : nativityOpen() ? "nativity.invite.born" : "nativity.invite.note")}</p>
    <div className="reward-actions">
      <button type="button" className="btn gold" onClick={() => { close(); onVilla(); }}>{t(kind === "call" ? "nativity.call.go" : "nativity.invite.go")}</button>
      <button type="button" className="btn secondary" onClick={close}>{t("nativity.later")}</button>
    </div>
  </dialog>;
  if (!call || screen !== UI_SCREEN.PLAYING) return null;
  return <div className="update-banner nativity-call" role="status">
    <span><b>{t("nativity.call")}</b> {t("nativity.call.note")}</span>
    <button type="button" className="btn gold" onClick={go}>{t("nativity.call.go")}</button>
    <button type="button" className="btn secondary update-close" aria-label={t("nativity.later")} onClick={close}>✕</button>
  </div>;
}
