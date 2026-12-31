import React, { useEffect, useRef, useState } from "react";
import { useT } from "../../i18n/index.js";
import { UI_SCREEN } from "../../domain/vocabulary.generated.js";
import { sfx } from "../../game/audio.js";
import { AGE_MAX, NAME_MAX, cleanName, nameProblem, typedName, validAge } from "../../game/profile.js";
import Icon from "../Icon.jsx";
import { Collection, Emblem, PassportIcon, Spread, useBookBack } from "../Port.jsx";
import { levelOf, levelSize } from "../../domain/port.js";
import { economy } from "../../game/economy.js";
import CoinIcon from "../CoinIcon.jsx";
import RedeemCode from "../RedeemCode.jsx";
import Slots from "../Slots.jsx";
import PlayerStage from "../avatar/PlayerStage.jsx";

// La bienvenida pide el nombre antes de crear el personaje. Después, la
// misma hoja sirve de perfil en Inicio y de menú durante la partida.
export default function ProfileScreen({ firstTime = false, player, account, onAccount, onBack, onSettings, onLibrary, onRedeemed, onEditAvatar, onNext, onSave,
    book, opening, onDrive, runActions }) {
  const t = useT();
  const [sheet, setSheet] = useState("home");
  const [openCover] = useState(opening);
  const paused = !!runActions;
  const [editing, setEditing] = useState(firstTime);
  const [draft, setDraft] = useState(player.name || "");
  const [draftAge, setDraftAge] = useState(String(player.age ?? ""));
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
      console.warn("perfil:", error); setSaveError("account.error.unavailable");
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

  function turn(next) {
    sfx.play("menu_move");
    setSheet(next);
  }
  const back = () => {
    if (saving) return;
    if (editing) cancel();
    else if (sheet !== "home") turn("home");
    else onBack();
  };
  useBookBack(firstTime || (paused && !editing && sheet === "home") ? null : back);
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
      <button className="tool-pill" disabled={editing} onClick={() => { sfx.play("menu_move"); onAccount(); }}>
        <Icon name="login" size={16} /> {t(account.me ? "account.mine.title" : "account.signIn")}{account.pending > 0 && <span className="account-dot" title={t("account.mine.pending", { n: account.pending })} />}
      </button>
    ),
    avatar: () => <PlayerStage player={player} onEdit={firstTime || editing ? null : onEditAvatar} />,
    ask: () => <p className="profile-ask">{t("profile.askName")}</p>,
    name: () => (editing
      ? field()
      : <>
        <div className="profile-name">{player.name}</div>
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
    library: () => <button className="btn secondary port-library" onClick={onLibrary}><Icon name="camera" size={16}/> {t("holiday.library")}</button>,
    redeem: () => <RedeemCode onGo={onRedeemed} onMenu={onBack} />,
    storage: () => <p className="profile-note warn">{t("profile.storageFail")}</p>,
    next: () => <button className="btn gold" disabled={!!problem || badAge || saving} onClick={commit}>{t("profile.next")}</button>,
  };
  const ctx = {
    firstTime,
    editingName: editing && !firstTime,
    browsing: !firstTime && !editing,
    accountsEnabled: !!onAccount && !paused,
    storageFailed: storageFail,
  };
  const slot = (region) => <Slots screen={UI_SCREEN.PROFILE} region={region} ctx={ctx} slots={SLOTS} />;

  const feedback = <>
    {saveError && <p className="profile-note warn" role="alert">{t(saveError)}</p>}
    {saving && <p className="profile-note" role="status">{t("account.working")}</p>}
  </>;
  if (firstTime) return (
    <div className="page-card profile-page">
      <div className="page-head"><h1 className="title-main page-title">{t("profile.welcome")}</h1></div>
      <div className="page-body">
        <div className="profile-hero">
          <div className="profile-side">{slot("avatar")}</div>
          <div className="profile-main">
            {slot("main")}
            {feedback}
            <div className="btn-row">{slot("actions")}</div>
          </div>
        </div>
      </div>
    </div>
  );

  const home = sheet === "home" && !editing;
  const form = editing || sheet === "redeem";
  const portrait = <>
    <div className="port-heading"><b>{t("port.country")}</b><span>{t("port.city")}</span></div>
    <div className="port-portrait">
      <div className="port-watermark"><Emblem/></div>
      {slot("avatar")}
    </div>
    <div className="profile-name-row">
      {editing ? <div className="profile-name">{player.name}</div> : slot("main")}
      {home && <button className="tool-pill" onClick={edit} aria-label={t("profile.editDetails")} title={t("profile.editDetails")}><Icon name="edit" /></button>}
    </div>
  </>;
  const label = t(paused ? "pause.title" : "profile.title");
  return <div className={"port-desk profile-page" + (paused ? " pause-page" : "")} role="region" aria-label={t("port.book")}>
    <Spread opening={openCover} left={portrait}>
      <div className="port-section" key={editing ? "edit" : sheet}>
        {home && <>
          <div className="port-caption"><b>{label}</b><small><CoinIcon size={16}/> {economy.coins.toLocaleString()}</small></div>
          {book && <div className="port-level">
            <b>{t("port.level", { n: levelOf(book.xp) })}</b>
            <progress value={book.xp % levelSize} max={levelSize} aria-label="XP"/>
            <span>{book.xp} XP</span>
          </div>}
          <div className="port-choices">
            {paused && <div className="port-row pause-actions">{runActions}</div>}
            {book && <div className="port-row">
              <button className={"btn port-see " + (paused ? "secondary" : "gold")} onClick={() => turn("stamps")}><PassportIcon/> {t("port.see")}</button>
              <button className="btn secondary port-achievements" onClick={() => turn("badges")}><Icon name="crown" size={16}/> {t("port.badges")}</button>
            </div>}
            {onDrive && <div className="port-row"><button className="btn secondary port-drive" onClick={onDrive}><Icon name="car" size={17}/> {t("port.drive")}</button></div>}
            <div className="port-row profile-menu">{slot("library")}{slot("menu")}</div>
            {!paused && <div className="port-row port-profile-links">
              <button className="port-link port-code" onClick={() => turn("redeem")}>{t("port.redeem")}</button>
            </div>}
            {onAccount && <div className="title-tools">{slot("nav")}</div>}
          </div>
        </>}
        {form && <>
          <div className="port-caption"><b>{t(editing ? "profile.editDetails" : "port.redeem")}</b></div>
          <div className="port-form">
            {editing ? <>{field()}{feedback}{slot("actions")}</> : slot("redeem")}
          </div>
        </>}
        {!home && !form && <Collection book={book} badges={sheet === "badges"}/>}
      </div>
    </Spread>
    {!home && !editing && <button className="btn secondary port-return" onClick={back}>{t("settings.back")}</button>}
  </div>;
}
