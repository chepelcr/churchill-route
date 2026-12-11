import React, { useEffect, useRef, useState } from "react";
import { useT } from "../../i18n/index.js";

export default function ProfileAccount({ session, guest, onClose }) {
  const t = useT();
  const dialog = useRef(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  useEffect(() => { dialog.current.showModal(); }, []);
  const { account, signIn, signOut, upload } = session;

  async function run(operation) {
    setBusy(true);
    setProblem("");
    try {
      await operation();
    } catch (error) {
      setProblem(error.message.startsWith("profile.account.") ? error.message : "profile.account.unavailable");
    } finally {
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    void run(() => signIn(values.get("email").trim(), values.get("password")));
  }

  return (
    <dialog ref={dialog} className="profile-account" aria-labelledby="profile-account-title"
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
      <h2 id="profile-account-title">{t("profile.account.title")}</h2>
      {account ? <>
        <p className="profile-account-email">{account.email}</p>
        {!account.profile && <p>{t("profile.account.consent")}</p>}
        <div className="btn-row">
          <button className="btn secondary" disabled={busy} onClick={() => run(signOut)}>{t("profile.signOut")}</button>
          {!account.profile && <button className="btn gold" disabled={busy} onClick={() => run(() => upload(guest))}>
            {t("profile.account.upload")}
          </button>}
        </div>
      </> : <form className="profile-account-form" onSubmit={submit}>
        <label>{t("profile.account.email")}<input name="email" type="email" autoComplete="username" required disabled={busy} /></label>
        <label>{t("profile.account.password")}<input name="password" type="password" autoComplete="current-password" required disabled={busy} /></label>
        <button className="btn gold" type="submit" disabled={busy}>{t("profile.signIn")}</button>
      </form>}
      {problem && <p className="profile-note warn" role="alert">{t(problem)}</p>}
      {busy && <p className="profile-note" role="status">{t("profile.account.wait")}</p>}
      <button className="btn secondary" disabled={busy} onClick={onClose}>{t("profile.account.close")}</button>
    </dialog>
  );
}
