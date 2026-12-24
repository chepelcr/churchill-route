import React, { useEffect, useRef, useState } from "react";
import { useT } from "../../i18n/index.js";
import { UI_SCREEN } from "../../domain/vocabulary.generated.js";
import { sfx } from "../../game/audio.js";
import { AGE_MAX, NAME_MAX, cleanName, nameProblem, typedName, validAge } from "../../game/profile.js";
import Icon from "../Icon.jsx";
import LibraryCard from "../LibraryCard.jsx";
import RedeemCode from "../RedeemCode.jsx";
import Slots from "../Slots.jsx";
import PlayerStage from "../avatar/PlayerStage.jsx";

import ProfileAccount from "./ProfileAccount.jsx";

// TU PERFIL — tu personaje grande y tu nombre, y la barra con lo que se hace con
// ellos. Se abre desde el círculo de la portada, y en la bienvenida es donde se
// pide el nombre por primera vez.
//
// LA FORMA ES LA DE LA PAUSA (`PauseScreen`): a la izquierda tu personaje con «Editar» (`PlayerStage`), a la derecha tu
// nombre, Ajustes y el menú principal, y debajo la biblioteca y el canje de un código. Arriba sólo queda la sesión.

export default function ProfileScreen({ firstTime = false, player, guest, session, onBack, onSettings, onLibrary, onRedeemed, onEditAvatar, onNext, onSave }) {
  const t = useT();
  const [editing, setEditing] = useState(firstTime);
  const [draft, setDraft] = useState(player.name || "");
  const [draftAge, setDraftAge] = useState(String(player.age ?? ""));
  const [showAccount, setShowAccount] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [storageFail, setStorageFail] = useState(false);
  const input = useRef(null);
  const beforeEdit = useRef(player);
  const problem = nameProblem(draft);
  const age = draftAge === "" ? null : Number(draftAge);
  const badAge = age !== null && !validAge(age);
  useEffect(() => { if (editing) input.current?.focus({ preventScroll: true }); }, [editing]);

  async function commit() {
    if (problem || badAge || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      const patch = {};
      const name = cleanName(draft);
      if (name !== beforeEdit.current.name) patch.name = name;
      if (age !== beforeEdit.current.age) patch.age = age;
      if (Object.keys(patch).length) setStorageFail(!await onSave(patch));
      sfx.play("menu_select");
      if (firstTime) onNext();
      else setEditing(false);
    } catch (error) {
      setSaveError(error.message === "profile.account.conflict" ? error.message : "profile.account.unavailable");
    } finally {
      setSaving(false);
    }
  }
  const cancel = () => { sfx.play("menu_move"); setSaveError(""); setEditing(false); };
  function edit() {
    sfx.play("menu_move");
    beforeEdit.current = player;
    setDraft(player.name || "");
    setDraftAge(String(player.age ?? ""));
    setEditing(true);
  }

  const field = () => (
    <div className="profile-name-edit">
      <input ref={input} className="profile-name-input" value={draft} spellCheck={false} disabled={saving}
        autoComplete="nickname" enterKeyHint={firstTime ? "next" : "done"}
        placeholder={t("profile.namePlaceholder")} aria-label={t("profile.namePlaceholder")}
        aria-invalid={!!draft && !!problem}
        onFocus={(e) => e.target.scrollIntoView?.({ block: "center" })}
        onChange={(e) => setDraft(typedName(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter") void commit();
          else if (e.key === "Escape" && !firstTime && !saving) cancel();
        }} />
      {draft && problem && <span className="profile-hint">{t(`profile.name.${problem}`, { n: NAME_MAX })}</span>}
      <label className="profile-age">
        {t("profile.age.optional")}
        <input className="profile-name-input profile-age-input" inputMode="numeric" maxLength={3}
          value={draftAge} disabled={saving} aria-invalid={badAge}
          onChange={(e) => setDraftAge(e.target.value.replace(/\D/g, ""))}
          onKeyDown={(e) => { if (e.key === "Enter") void commit(); }} />
      </label>
      {badAge && <span className="profile-hint">{t("profile.age.range", { n: AGE_MAX })}</span>}
    </div>
  );

  const SLOTS = {
    session: () => (
      <button className="tool-pill" disabled={editing} onClick={() => setShowAccount(true)}
        aria-label={t("profile.account.title")} title={t("profile.account.title")}><Icon name="login" /></button>
    ),
    avatar: () => <PlayerStage player={player} tools={!firstTime} onEdit={firstTime || editing ? null : onEditAvatar} />,
    ask: () => <p className="profile-ask">{t("profile.askName")}</p>,
    name: () => (editing
      ? field()
      : <>
        <div className="profile-name-row">
          <div className="profile-name">{player.name}</div>
          <button className="tool-pill" onClick={edit} aria-label={t("profile.editDetails")} title={t("profile.editDetails")}><Icon name="edit" /></button>
        </div>
        {player.age != null && <p className="profile-note">{t("profile.age.value", { n: player.age })}</p>}
      </>),
    saveName: () => (
      <div className="btn-row profile-name-actions">
        <button className="btn secondary" disabled={saving} onClick={cancel}>{t("profile.cancel")}</button>
        <button className="btn gold" disabled={!!problem || badAge || saving} onClick={commit}>{t("profile.save")}</button>
      </div>
    ),
    settings: () => (
      <button className="btn secondary" onClick={() => { sfx.play("menu_move"); onSettings(); }}><Icon name="gear" size={15} /> {t("settings.title")}</button>
    ),
    menu: () => <button className="btn secondary" onClick={() => { sfx.play("menu_move"); onBack(); }}>{t("menu.main")}</button>,
    library: () => <LibraryCard onOpen={onLibrary} />,
    redeem: () => <RedeemCode onGo={onRedeemed} onMenu={onBack} />,
    storage: () => <p className="profile-note warn">{t("profile.storageFail")}</p>,
    next: () => <button className="btn gold" disabled={!!problem || badAge || saving} onClick={commit}>{t("profile.next")}</button>,
  };
  const ctx = {
    firstTime,
    editingName: editing && !firstTime,
    browsing: !firstTime && !editing,
    accountsEnabled: !!session,
    storageFailed: storageFail,
  };
  const slot = (region) => <Slots screen={UI_SCREEN.PROFILE} region={region} ctx={ctx} slots={SLOTS} />;

  return (
    <div className="page-card profile-page">
      <div className="page-head">
        <h1 className="title-main page-title">{t(firstTime ? "profile.welcome" : "profile.title")}</h1>
        {!firstTime && session && <div className="title-tools profile-nav">{slot("nav")}</div>}
      </div>
      <div className="page-body">
        <div className="profile-hero">
          <div className="profile-side">{slot("avatar")}</div>
          <div className="profile-main">
            {slot("main")}
            {saveError && <p className="profile-note warn" role="alert">{t(saveError)}</p>}
            {saving && <p className="profile-note" role="status">{t("profile.account.wait")}</p>}
            {(firstTime || editing) && <div className="btn-row">{slot("actions")}</div>}
            {!firstTime && !editing && <div className="btn-row profile-menu">{slot("menu")}</div>}
            {slot("library")}
          </div>
        </div>
      </div>
      {showAccount && <ProfileAccount session={session} guest={guest} onClose={() => setShowAccount(false)} />}
    </div>
  );
}
