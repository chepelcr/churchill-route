import React, { useEffect, useRef } from "react";
import { UI_SCREEN } from "../domain/vocabulary.generated.js";
import { PLANS, answerCall, dismissCall, invitesNewYear, leaveNativity, nativityCall, nativityOpen, planNow, poseNativity, showOwnsFrame, skipNativity, stayAtFaro } from "../game/nativityShow.js";
import { state } from "../game/state.js";
import { villa } from "../content/seasons.js";
import { DownloadPhoto } from "./ParkWalkControls.jsx";
import ArrivalScreen from "./ArrivalScreen.jsx";
import { useT } from "../i18n/index.js";

// LAS FUNCIONES (el nacimiento, el Año Nuevo), lo que va sobre la escena (`game/nativityShow.js`): el telón, el resplandor, los textos y «Saltar».
// El telón se pinta con su propio cuadro de animación: el HUD se refresca a 15 por segundo y un fundido así se ve a saltos.
export function NativityStage({ onFeria, onDrive }) {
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
  const { show: SHOW, words, cover, id } = planNow();
  const time = ["show", "stay"].includes(S.phase) ? S.time : S.phase === "leave" ? S.time ?? 0 : -1;
  const line = SHOW.captions.find(([, from, to]) => Math.min(to, Math.max(from, time)) === time);
  // después de la función de Año Nuevo la fiesta sigue: a la feria, a pie por la explanada o a manejar
  const walk = state.parkWalk, next = id === "ano" && !S.photo && walk?.place !== "feria";
  const ending = time >= SHOW.title, stay = S.phase === "stay", photo = S.photo;
  return <div className="nativity-show" data-plan={id} data-stage={showOwnsFrame() || undefined}>
    <div ref={glow} className="nativity-glow" />
    <div ref={curtain} className="nativity-curtain" />
    {S.cover && S.phase !== "bells" && <ArrivalScreen id={cover} out={["show", "stay"].includes(S.phase)} />}
    {S.phase === "bells" && <p className="nativity-line" role="status">{t(words + ".bells")}</p>}
    {line && <p className="nativity-line" role="status">{t(line[0])}</p>}
    {ending && !photo && <h2 className="nativity-title" role="status">{t(words + ".title")}</h2>}
    {stay && <div className="nativity-stay" data-next={next || undefined}>
      {next && <><p>{t("newyear.next")}</p>
        <button type="button" className="btn gold" onClick={onFeria}>{t("newyear.feria")}</button></>}
      {photo
        ? <button type="button" className="btn gold" disabled={photo.status === "saving"} onClick={() => { photo.pending = true; photo.status = "saving"; }}>{t("holiday.take")}</button>
        : <button type="button" className={"btn " + (next ? "secondary" : "gold")} onClick={poseNativity}>{t(id === "ano" ? "newyear.photo" : "nativity.photo")}</button>}
      <button type="button" className="btn secondary" onClick={stayAtFaro}>{t(walk && walk.place !== "feria" ? (next ? "newyear.stay" : words + ".back") : "settings.back")}</button>
      {next && walk && <button type="button" className="btn secondary" onClick={onDrive}>{t("newyear.drive")}</button>}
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

/** LOS AVISOS: en la portada, la invitación a la villa o al Faro, si su función la tiene encendida (`invite` en `simulation.json`: hoy ninguna); y a la
 *  hora del nacimiento, a quien ya está adentro, que algo está pasando — en un menú como ventana, manejando como una franja que no detiene la partida. */
export function NativityNotice({ screen, onVilla, onFaro }) {
  const t = useT(), dialog = useRef(null);
  const call = nativityCall(), menu = MENUS.includes(screen);
  const toFaro = PLANS.ano.show.invite && invitesNewYear(), toVilla = PLANS.nacimiento.show.invite && !!villa();
  const kind = call && menu ? "call" : screen === UI_SCREEN.TITLE && !invited && (toFaro || toVilla) ? "invite" : null;
  // en Año Nuevo la invitación es al Faro; un aviso en vivo, al lugar de su función
  const party = call ? call === PLANS.ano : toFaro, words = party ? "newyear" : "nativity", visit = party ? onFaro : onVilla;
  useEffect(() => { if (kind && !dialog.current.open) dialog.current.showModal(); }, [kind]);
  const close = () => { invited = true; dismissCall(); };
  const go = () => { const mine = answerCall(); close(); if (!mine) visit(); };
  if (kind) return <dialog ref={dialog} className="reward nativity-notice" aria-labelledby="nativity-notice"
    onCancel={(e) => { e.preventDefault(); close(); }}>
    <h2 id="nativity-notice">{t(`${words}.${kind}`, { year: PLANS.ano.show.year })}</h2>
    <p>{t(kind === "call" ? `${words}.call.note` : !party && nativityOpen() ? "nativity.invite.born" : `${words}.invite.note`)}</p>
    <div className="reward-actions">
      <button type="button" className="btn gold" onClick={() => { close(); visit(); }}>{t(`${words}.${kind}.go`)}</button>
      <button type="button" className="btn secondary" onClick={close}>{t("nativity.later")}</button>
    </div>
  </dialog>;
  if (!call || screen !== UI_SCREEN.PLAYING) return null;
  return <div className="update-banner nativity-call" role="status">
    <span><b>{t(`${words}.call`)}</b> {t(`${words}.call.note`)}</span>
    <button type="button" className="btn gold" onClick={go}>{t(`${words}.call.go`)}</button>
    <button type="button" className="btn secondary update-close" aria-label={t("nativity.later")} onClick={close}>✕</button>
  </div>;
}
