import React, { useEffect, useRef, useState } from "react";
import { ACCOUNT } from "../../account/config.js";
import { PASSWORD_RULES, passwordOk } from "../../account/cognito.js";
import { googleAvailable, googleButton, nativeGoogle, pickGoogle } from "../../account/google.js";
import { getLang, useT } from "../../i18n/index.js";
import { UI_SCREEN } from "../../domain/vocabulary.generated.js";
import { sfx } from "../../game/audio.js";
import { economy } from "../../game/economy.js";
import CoinIcon from "../CoinIcon.jsx";
import Icon from "../Icon.jsx";
import Slots from "../Slots.jsx";

// TU CUENTA — la entrada del juego (iniciar sesión, crear cuenta, jugar anónimamente) y todo lo que sigue: Google, enlace, código o
// contraseña, crear, confirmar, recuperar, llevar la partida del aparato, y la cuenta de quien ya entró.
//
// Es UNA pantalla con pasos (`step`): cada paso es un formulario o una decisión, y todos comparten el encabezado, el aviso y el estado.

const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VERIFY_KEY = "churchill_verify_v1";   // el correo que espera su código: recargar no lo devuelve al principio
const waiting = () => { try { return sessionStorage.getItem(VERIFY_KEY) || ""; } catch { return ""; } };
const wait = (email) => { try { if (email) sessionStorage.setItem(VERIFY_KEY, email); else sessionStorage.removeItem(VERIFY_KEY); } catch { /* modo privado */ } };
const BACK = { signin: "start", password: "signin", code: "signin", sent: "signin", forgot: "password", reset: "forgot", create: "start", verify: "signin" };

/** El botón de Google: el del sistema en el APK, el oficial en la web. No sale si el build o el teléfono no lo tienen. */
function Google({ busy, nonce, onCredential, onProblem }) {
  const t = useT(), box = useRef(null), [ready, setReady] = useState(false);
  const heard = useRef(onCredential); heard.current = onCredential;
  useEffect(() => {
    let here = true, renew;
    const put = async () => {
      if (!await googleAvailable(ACCOUNT.google) || !here) return;
      setReady(true);
      if (nativeGoogle) return;
      try {
        const once = await nonce();
        if (here) await googleButton(box.current, { clientId: ACCOUNT.google, nonce: once, locale: getLang(), onCredential: (c) => heard.current(c) });
        renew = setTimeout(put, 4 * 60000);   // el número de un solo uso vence: se pide otro antes
      } catch { if (here) setReady(false); }   // sin conexión: quedan las otras formas
    };
    put();
    return () => { here = false; clearTimeout(renew); };
  }, []);
  const pick = async () => {
    try { const credential = await pickGoogle(ACCOUNT.google, await nonce()); if (credential) heard.current(credential); } catch (error) { onProblem(error); }
  };
  return <div className={"account-google" + (busy ? " off" : "")} hidden={!ready}>
    {nativeGoogle ? <button type="button" className="btn secondary" disabled={busy} onClick={pick}>{t("account.google")}</button> : <div ref={box} />}
    <span className="account-or">{t("account.or")}</span>
  </div>;
}

export default function AccountScreen({ account, characterFirst = false, start = "start", link = null, notice = "", onAnonymous, onCharacter, onEntered, onBack }) {
  const t = useT();
  const [step, setStep] = useState(() => (link ? "working" : start === "create" || !waiting() || account.me ? (account.me ? "mine" : start) : "verify"));
  const [email, setEmail] = useState(waiting);
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState(""), [note, setNote] = useState(notice);
  const [password, setPassword] = useState(""), [shown, setShown] = useState(false);
  const [guest, setGuest] = useState(null), [leaving, setLeaving] = useState(false);
  const asked = useRef(null), form = useRef(null);
  const sent = useRef(null);   // el pase del enlace, para no usarlo dos veces

  useEffect(() => { form.current?.querySelector("input:not([value]), input[value='']")?.focus({ preventScroll: true }); }, [step]);
  useEffect(() => { if (step === "mine" && account.me) account.sync().catch(() => {}); }, [step]);   // al mirar la cuenta, lo pendiente sale ya
  const go = (next, message = "") => { setProblem(""); setNote(message); setPassword(""); setShown(false); setStep(next); };

  async function run(work) {
    if (busy) return;
    setBusy(true); setProblem(""); setNote("");
    try { await work(); } catch (error) {
      if (error.code === "unconfirmed") { wait(email); go("verify", t("account.verify.pending")); }
      else if (error.code === "googleExists") { setEmail(error.email); go("signin", t("account.google.exists")); }
      else { if (step === "working") setStep(account.me ? "mine" : "signin"); setProblem(error.code ? error.message : "account.error.unavailable"); if (!error.code) console.warn("cuenta:", error); }
    } finally { setBusy(false); }
  }
  /** Ya entró: primero la partida del aparato, después su personaje si falta. */
  async function entered(next) {
    wait(""); sfx.play("menu_select");
    if (next.bring) { setGuest(next.bring); go("bring"); return; }
    await account.keepWorn();
    if (next.fresh) onCharacter(); else onEntered();
  }
  useEffect(() => {
    if (!link || sent.current === link) return;
    sent.current = link; setStep("working");
    void run(async () => entered(await account.link(link)));
  }, [link]);

  const value = (name) => String(new FormData(form.current).get(name) || "").trim();
  const digits = () => value("code").replace(/\D/g, "");
  const mail = () => { const v = value("email"); if (!MAIL.test(v)) { setProblem("account.error.email"); return null; } setEmail(v); return v; };
  const askCode = (to) => run(async () => { asked.current = await account.askCode(to); go("code", t("account.code.sent", { email: to })); });
  const askLink = (to) => run(async () => { await account.askLink(to); go("sent"); });
  const SUBMIT = {
    signin: () => { const to = mail(); if (to) void askLink(to); },
    password: () => run(async () => entered(await account.password(email, new FormData(form.current).get("password")))),
    code: () => run(async () => entered(await account.code(asked.current, digits()))),
    forgot: () => { const to = mail(); if (to) void run(async () => { await account.forgot(to); go("reset", t("account.reset.sent", { email: to })); }); },
    reset: () => run(async () => entered(await account.reset(email, digits(), password))),
    create: () => {
      const to = mail(), who = { firstName: value("firstName"), lastName: value("lastName") };
      if (!to) return;
      void run(async () => { await account.signUp({ ...who, email: to, password }); wait(to); go("verify", t("account.code.sent", { email: to })); });
    },
    verify: () => run(async () => { const next = await account.confirm(email, digits()); wait(""); if (next) await entered(next); else go("password", t("account.verify.done")); }),
  };
  const field = (name, label, props) => <label key={name}>{t(label)}<input name={name} required disabled={busy} {...props} /></label>;
  const FIELDS = {
    signin: () => field("email", "account.email", { type: "email", autoComplete: "username", defaultValue: email }),
    password: () => <>
      <input type="hidden" autoComplete="username" value={email} readOnly />
      <p className="profile-note">{email}</p>
      {field("password", "account.password", { type: "password", autoComplete: "current-password" })}
    </>,
    code: () => field("code", "account.code", CODE), verify: () => <><p className="profile-note">{email}</p>{field("code", "account.code", CODE)}</>,
    forgot: () => field("email", "account.email", { type: "email", autoComplete: "username", defaultValue: email }),
    reset: () => <>{field("code", "account.code", CODE)}{newPassword()}</>,
    create: () => <>
      <div className="account-pair">
        {field("firstName", "account.firstName", { autoComplete: "given-name", maxLength: 80 })}{field("lastName", "account.lastName", { autoComplete: "family-name", maxLength: 80 })}
      </div>
      {field("email", "account.email", { type: "email", autoComplete: "username", defaultValue: email })}{newPassword()}
    </>,
  };
  const newPassword = () => <>
    <label>{t("account.newPassword")}
      <span className="account-secret">
        <input name="newPassword" type={shown ? "text" : "password"} autoComplete="new-password" required disabled={busy} value={password} onChange={(e) => setPassword(e.target.value)} />
        <button type="button" className="tool-pill" aria-pressed={shown} onClick={() => setShown(!shown)}>{t(shown ? "account.hide" : "account.show")}</button>
      </span>
    </label>
    <ul className="account-rules">{Object.entries(PASSWORD_RULES).map(([id, ok]) => <li key={id} className={ok(password) ? "ok" : ""}><span aria-hidden="true">{ok(password) ? "✓" : "·"}</span> {t(`account.rule.${id}`)}</li>)}</ul>
  </>;
  const needsPassword = step === "create" || step === "reset";
  const quiet = (key, act) => <button key={key} type="button" className="btn secondary" disabled={busy} onClick={act}>{t(key)}</button>;
  const OTHER = {
    signin: () => [quiet("account.useCode", () => { const to = mail(); if (to) void askCode(to); }), quiet("account.usePassword", () => { if (mail()) go("password"); })],
    password: () => [quiet("account.forgot", () => go("forgot"))],
    code: () => [quiet("account.resend", () => askCode(email))],
    verify: () => [quiet("account.resend", () => run(async () => { await account.resend(email); setNote(t("account.code.sent", { email })); }))],
  };
  const decide = (yes) => run(async () => { const next = await account.bring(yes); if (next.fresh) onCharacter(); else onEntered(); });
  const leave = () => run(async () => { await account.signOut(); setLeaving(false); go("start"); });

  const SLOTS = {
    welcome: () => <p className="profile-ask">{t("account.welcome")}</p>,
    choices: () => <div className="account-choices">
      <button className="btn gold" onClick={() => go("signin")}>{t("account.signIn")}</button>
      <button className="btn secondary" onClick={() => (characterFirst ? onCharacter("create") : go("create"))}>{t("account.create")}</button>
      <button className="btn secondary" onClick={onAnonymous}>{t("account.anonymous")}</button>
    </div>,
    google: () => <Google busy={busy} nonce={account.nonce} onProblem={(e) => setProblem(e.message)} onCredential={(c) => run(async () => entered(await account.google(c)))} />,
    form: () => <form key={step} ref={form} className="account-form" onSubmit={(e) => { e.preventDefault(); SUBMIT[step](); }}>
      {FIELDS[step]()}
      <button className="btn gold" disabled={busy || (needsPassword && !passwordOk(password))}>{t(`account.${step}.go`)}</button>
      {OTHER[step] && <div className="btn-row">{OTHER[step]()}</div>}
    </form>,
    sent: () => <><p>{t("account.sent.body", { email })}</p><div className="btn-row">{quiet("account.resend", () => askLink(email))}{quiet("account.useCode", () => askCode(email))}</div></>,
    bring: () => <>
      <p>{t("account.bring.body")}</p>
      <div className="account-cards">
        {[["account.bring.device", guest.coins || 0, guest.clearedStages], ["account.bring.account", economy.coins, account.cleared]].map(([title, coins, cleared]) => <div key={title} className="account-card">
          <b>{t(title)}</b><span><CoinIcon /> {coins}</span><span>{t("account.bring.levels", { n: cleared.length })}</span>
        </div>)}
      </div>
      <p className="profile-note">{t("account.bring.note")}</p>
      <div className="btn-row">
        <button className="btn gold" disabled={busy} onClick={() => decide(true)}>{t("account.bring.yes")}</button>
        <button className="btn secondary" disabled={busy} onClick={() => decide(false)}>{t("account.bring.no")}</button>
      </div>
    </>,
    mine: () => <>
      <p className="profile-ask">{account.me.name}</p>
      <p className="profile-note">{account.me.email}</p>
      <p className={"profile-note" + (account.expired ? " warn" : "")}>{t(account.expired ? "account.mine.expired" : account.pending ? "account.mine.pending" : account.offline ? "account.mine.offline" : "account.mine.saved", { n: account.pending })}</p>
      {account.owed > 0 && <p className="profile-note">{t("account.owed", { n: account.owed })}</p>}
      {leaving && <p className="profile-note warn" role="alert">{t("account.leave.pending")}</p>}
      <div className="btn-row">
        {account.expired && <button className="btn gold" disabled={busy} onClick={() => { setEmail(account.me.email); go("signin"); }}>{t("account.signIn")}</button>}
        {!account.expired && account.pending > 0 && <button className="btn gold" disabled={busy} onClick={() => run(async () => { await account.sync(); setLeaving(false); })}>{t("account.syncNow")}</button>}
        <a className="btn secondary" href={ACCOUNT.page} target="_blank" rel="noopener noreferrer">{t("account.openTsuru")}</a>
        <button className="btn secondary" disabled={busy} onClick={() => { if (account.pending && !leaving) setLeaving(true); else void leave(); }}>{t(leaving ? "account.leave.anyway" : "account.signOut")}</button>
      </div>
      {account.ahead().bring && <button className="btn secondary" disabled={busy} onClick={() => { setGuest(account.ahead().bring); go("bring"); }}>{t("account.bring.offer")}</button>}
    </>,
    note: () => <p className="profile-note" role="status">{note}</p>,
    problem: () => <p className="profile-note warn" role="alert">{t(problem)}</p>,
    working: () => <div role="status" className="launch-status"><span aria-hidden="true" />{t("account.working")}</div>,
  };
  const ctx = { starting: step === "start", withGoogle: ["signin", "create"].includes(step) && !!ACCOUNT.google, writing: !!SUBMIT[step], linkSent: step === "sent",
    choosing: step === "bring" && !!guest, inside: step === "mine" && !!account.me, noted: !!note, failed: !!problem, working: busy || step === "working" };
  const slot = (region) => <Slots screen={UI_SCREEN.ACCOUNT} region={region} ctx={ctx} slots={SLOTS} />;
  const back = BACK[step] || (step === "start" || step === "mine" ? "out" : null);

  return (
    <div className="page-card account-page" data-step={step}>
      <div className="page-head">
        <h1 className="title-main page-title">{t(`account.${step}.title`)}</h1>
        {back && (back !== "out" || onBack) && <div className="title-tools"><button className="tool-pill" disabled={busy} onClick={() => { sfx.play("menu_move"); if (back === "out") onBack(); else { if (step === "verify") wait(""); go(back === "start" && account.me ? "mine" : back); } }}>{t("account.back")}</button></div>}
      </div>
      <div className="page-body scrolly"><div className="center-stack">{slot("main")}</div></div>
    </div>
  );
}
const CODE = { inputMode: "numeric", autoComplete: "one-time-code", pattern: "[0-9 ]{6,8}", maxLength: 8 };
