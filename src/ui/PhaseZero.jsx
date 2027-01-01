import { useT } from "../i18n/index.js";
import React, { useEffect, useRef, useState } from "react";
import { cohort, createSession, forgetCohort } from "../app/sessionMetrics.js";
import { setStudy } from "../app/phaseZero.js";
import "./phaseZero.css";

function storage() {
  try { return window.localStorage; } catch { return null; }
}

// En una prueba por HTTP en la red local randomUUID puede no estar disponible.
function sessionId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(18)), b => b.toString(16).padStart(2, "0")).join("");
}

function start() {
  const ua = navigator.userAgent;
  const store = storage();
  let profile = "unknown";
  try { profile = store.getItem("churchill_player_v1") ? "existing" : "fresh"; } catch { /* privado */ }
  const session = createSession({
    session: sessionId(), ...cohort(store, Date.now(), sessionId()),
    build: __BUILD_ID__, version: __APP_VERSION__, profile,
    channel: new URLSearchParams(location.search).has("qr") ? "qr" : "direct",
    device: /Android/.test(ua) ? "android" : /iPhone|iPad|iPod/.test(ua) ? "ios" : "desktop",
    browser: /Edg/.test(ua) ? "edge" : /Firefox|FxiOS/.test(ua) ? "firefox"
      : /Chrom(e|ium)|CriOS/.test(ua) ? "chromium" : /Safari/.test(ua) ? "safari" : "other",
    navigationMs: Math.round(performance.getEntriesByType("navigation")[0]?.loadEventEnd || 0),
  });
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  document.addEventListener("visibilitychange", () => session.visibility(document.hidden), options);
  window.addEventListener("error", () => session.error(false), options);
  window.addEventListener("unhandledrejection", () => session.error(true), options);
  setStudy(session);
  return () => {
    listeners.abort();
    setStudy(null);
    return session.end();
  };
}

function download(report) {
  const file = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = "churchill-fase-0.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

// El panel es hermano del juego. Abrirlo o terminar el ensayo conserva la partida.
export default function PhaseZero({ children }) {
  const t = useT();
  const dialog = useRef(null);
  const [choice, choose] = useState(null);
  const [open, show] = useState(false);
  const [report, setReport] = useState(null);
  useEffect(() => {
    const el = dialog.current;
    if (el) {
      el.showModal();
      // En horizontal, enfocar el primer botón podía desplazar el aviso de consentimiento.
      el.querySelector("h1").focus({ preventScroll: true });
      el.scrollTop = 0;
      return () => el.close();
    }
  }, [choice, open]);

  function discard() {
    choice?.finish?.();
    forgetCohort(storage());
    setReport(null);
    show(false);
    choose({});
  }
  return <>
    {choice && children}
    {choice?.finish && !open && <button className="study-button" onClick={() => show(true)}>{t("phaseZero.badge")}</button>}
    {(!choice || open) && <dialog ref={dialog} className="study-dialog" aria-labelledby="study-title"
        onKeyDown={e => e.stopPropagation()} onCancel={e => { e.preventDefault(); if (choice) show(false); }}>
      <h1 id="study-title" tabIndex={-1}>{t("phaseZero.title")}</h1>
      {!choice ? <>
        <p>{t("phaseZero.consent")}</p>
        <p>{t("phaseZero.privacy")}</p>
        <p>{t("phaseZero.help")}</p>
        <button onClick={() => choose({ finish: start() })}>{t("phaseZero.start")}</button>
        <button onClick={() => choose({})}>{t("phaseZero.decline")}</button>
        <button onClick={discard}>{t("phaseZero.clear")}</button>
      </> : <>
        <p>{report ? t("phaseZero.ended") : t("phaseZero.prompt")}</p>
        <button onClick={() => {
          const result = report || choice.finish();
          setReport(result);
          download(result);
        }}>{report ? t("phaseZero.again") : t("phaseZero.download")}</button>
        <button onClick={() => show(false)}>{t("phaseZero.back")}</button>
        <button onClick={discard}>{t("phaseZero.discard")}</button>
      </>}
    </dialog>}
  </>;
}
