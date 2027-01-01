import React, { useState } from "react";
import { useT } from "../../i18n/index.js";
import { UI_SCREEN } from "../../domain/vocabulary.generated.js";
import { sfx } from "../../game/audio.js";
import { HolderFields, useHolder } from "../avatar/HolderFields.jsx";
import Icon from "../Icon.jsx";
import { flipPage } from "../pageFlip.js";
import { Collection, Identity, PassportIcon, Secrets, Spread, useBookBack } from "../Port.jsx";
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
  const holder = useHolder(player);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [storageFail, setStorageFail] = useState(false);
  async function commit() {
    if (holder.invalid || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      const { patch } = holder;
      if (Object.keys(patch).length) setStorageFail(!await onSave(patch));
      sfx.play("menu_select");
      onNext();
    } catch (error) {
      console.warn("perfil:", error); setSaveError("account.error.unavailable");
    } finally {
      setSaving(false);
    }
  }
  function turn(next) {
    flipPage(next === "home" ? -1 : 1, () => setSheet(next));
  }
  const back = () => {
    if (saving) return;
    if (sheet !== "home") turn("home");
    else onBack();
  };
  useBookBack(firstTime || (paused && sheet === "home") ? null : back);
  const SLOTS = {
    session: () => (
      <button className="tool-pill" onClick={() => { sfx.play("menu_move"); onAccount(); }}>
        <Icon name="login" size={16} /> {t(account.me ? "account.mine.title" : "account.signIn")}{account.pending > 0 && <span className="account-dot" title={t("account.mine.pending", { n: account.pending })} />}
      </button>
    ),
    avatar: () => <PlayerStage player={player} portrait={!firstTime} />,
    ask: () => <p className="profile-ask">{t("profile.askName")}</p>,
    name: () => <HolderFields holder={holder} firstTime saving={saving} commit={commit}/>,
    settings: () => (
      <button className="btn secondary" onClick={() => { sfx.play("menu_move"); onSettings(); }}><Icon name="gear" size={15} /> {t("settings.title")}</button>
    ),
    menu: () => <button className="btn secondary" onClick={() => { sfx.play("menu_move"); onBack(); }}>{t("menu.main")}</button>,
    library: () => <button className="btn secondary port-library" onClick={onLibrary}><Icon name="camera" size={16}/> {t("holiday.library")}</button>,
    redeem: () => <RedeemCode onGo={onRedeemed} onMenu={onBack} />,
    storage: () => <p className="profile-note warn">{t("profile.storageFail")}</p>,
    next: () => <button className="btn gold" disabled={holder.invalid || saving} onClick={commit}>{t("profile.next")}</button>,
  };
  const ctx = {
    firstTime,
    browsing: !firstTime,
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

  const home = sheet === "home";
  const form = sheet === "redeem";
  const portrait = <Identity player={player} book={book}
    portrait={<div className="port-portrait">{slot("avatar")}</div>}
    editAction={home && onEditAvatar && <button className="profile-edit-avatar" onClick={() => { sfx.play("menu_select"); onEditAvatar(); }}
      aria-label={t("profile.editAvatar")} title={t("profile.editAvatar")}><Icon name="edit" size={18}/></button>} />;
  const label = t(paused ? "pause.title" : "profile.title");
  return <div className={"port-desk profile-page" + (paused ? " pause-page" : "")} role="region" aria-label={t("port.book")}>
    <Spread opening={openCover} left={portrait}>
      <div className="port-section" key={sheet}>
        {home && <>
          <div className="port-caption"><b>{label}</b><small><CoinIcon size={16}/> {economy.coins.toLocaleString()}</small></div>
          <div className="port-choices">
            {paused && <div className="port-row pause-actions">{runActions}</div>}
            {book && <div className="port-row">
              <button className={"btn port-see " + (paused ? "secondary" : "gold")} onClick={() => turn("stamps")}><PassportIcon/> {t("port.see")}</button>
              <button className="btn secondary port-achievements" onClick={() => turn("secrets")}><Icon name="crown" size={16}/> {t("port.badges")}</button>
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
          <div className="port-caption"><b>{t("port.redeem")}</b></div>
          <div className="port-form">
            {slot("redeem")}
          </div>
        </>}
        {sheet === "stamps" && <Collection book={book}/>}
        {sheet === "secrets" && <Secrets book={book}/>}
      </div>
    </Spread>
    {!home && <button className="btn secondary port-return" onClick={back}>{t("settings.back")}</button>}
  </div>;
}
