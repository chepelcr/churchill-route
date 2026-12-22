import HolidayLibrary from "../HolidayLibrary.jsx";
import { dressForVilla, heldFor } from "../../avatar/holiday.js";
import { economy } from "../../game/economy.js";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "../../i18n/index.js";
import { UI_SCREEN } from "../../domain/vocabulary.generated.js";
import { sfx } from "../../game/audio.js";
import { AGE_MAX, NAME_MAX, cleanName, nameProblem, typedName, validAge } from "../../game/profile.js";
import Icon from "../Icon.jsx";
import Slots from "../Slots.jsx";
import { AvatarStage } from "../avatar/PixelAvatar.jsx";
import TurnRow from "../avatar/TurnRow.jsx";
import Avatar3D from "../avatar/Avatar3D.jsx";

const LOOKS = ["front", "right", "back", "left"];
import ProfileAccount from "./ProfileAccount.jsx";

// TU PERFIL — tu personaje grande y tu nombre, y la barra con lo que se hace con
// ellos. Se abre desde el círculo de la portada, y en la bienvenida es donde se
// pide el nombre por primera vez.
//
// EDITAR EL PERSONAJE NO TIENE UN BOTÓN SUELTO: el personaje ES el botón. Con
// mouse, pasar por encima muestra el lápiz y el clic abre el editor. Con el dedo no
// hay «pasar por encima», así que el primer toque muestra el botón unos segundos
// y el segundo, mientras se ve, lo abre. Se decide por el `pointerType` de ESE
// toque, no por el aparato: una laptop con pantalla táctil hace las dos cosas.

const ARMED_MS = 3000;
export default function ProfileScreen({ firstTime = false, player, guest, session, onBack, onSettings, onEditAvatar, onNext, onSave }) {
  const t = useT();
  const [editing, setEditing] = useState(firstTime);
  const [draft, setDraft] = useState(player.name || "");
  const [draftAge, setDraftAge] = useState(String(player.age ?? ""));
  const [library, setLibrary] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [armed, setArmed] = useState(false);
  const [storageFail, setStorageFail] = useState(false);
  // MIRAR A TU PERSONAJE: la misma fila que el editor (girar, en 3D, girar)
  const [direction, setDirection] = useState("front");
  // EN 3D DE ENTRADA: es como se ve en el puerto, con lo que lleva en la mano. Sin WebGL queda el dibujo plano
  const [view3d, setView3d] = useState(true);
  const worn = dressForVilla(player.avatar, economy.holiday.gear);
  const held = useMemo(() => heldFor(economy.holiday.gear, economy.holiday), [economy.holiday.gear, economy.holiday.active]); // eslint-disable-line react-hooks/exhaustive-deps
  const turnTo = (step) => {
    sfx.play("menu_move");
    setDirection((d) => LOOKS[(LOOKS.indexOf(d) + step + LOOKS.length) % LOOKS.length]);
  };
  const armTimer = useRef(0);
  const pointer = useRef("");
  const input = useRef(null);
  const beforeEdit = useRef(player);
  const problem = nameProblem(draft);
  const age = draftAge === "" ? null : Number(draftAge);
  const badAge = age !== null && !validAge(age);
  const coarse = typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches;
  useEffect(() => () => clearTimeout(armTimer.current), []);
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

  const openEditor = () => {
    clearTimeout(armTimer.current);
    setArmed(false);
    sfx.play("menu_select");
    onEditAvatar();
  };
  const onAvatar = () => {
    const how = pointer.current;
    pointer.current = "";
    // mouse o teclado (un clic sin puntero antes): directo; dedo o lápiz: primero se muestra el botón
    if (armed || how === "mouse" || how === "") { openEditor(); return; }
    sfx.play("menu_move");
    setArmed(true);
    clearTimeout(armTimer.current);
    armTimer.current = setTimeout(() => setArmed(false), ARMED_MS);
  };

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

  // LA BARRA, de derecha a izquierda: sesión, editar el nombre, ajustes. En el DOM
  // van al revés (ajustes, editar, sesión) porque la fila corre de izquierda a
  // derecha; el registro las guarda en ese orden.
  const SLOTS = {
    settings: () => (
      <button className="tool-pill" disabled={saving} onClick={() => { sfx.play("menu_move"); onSettings(); }}
        aria-label={t("settings.title")} title={t("settings.title")}><Icon name="gear" /></button>
    ),
    edit: () => (
      <button className={"tool-pill" + (editing ? " on" : "")} aria-pressed={editing} disabled={saving}
        onClick={editing ? cancel : edit}
        aria-label={t("profile.editDetails")} title={t("profile.editDetails")}><Icon name="edit" /></button>
    ),
    session: () => (
      <button className="tool-pill" disabled={editing} onClick={() => setShowAccount(true)}
        aria-label={t("profile.account.title")} title={t("profile.account.title")}><Icon name="login" /></button>
    ),
    avatar: () => (
      <button type="button" className={"profile-avatar" + (armed ? " armed" : "")} disabled={editing}
        onPointerDown={(e) => { pointer.current = e.pointerType || "mouse"; }} onClick={onAvatar}
        aria-label={t("profile.editAvatar")}>
        {view3d
          ? <div className="avatar-stage"><Avatar3D profile={worn} held={held} walking={false} direction={direction} label={t("profile.editAvatar")} onFail={() => setView3d(false)} /></div>
          : <AvatarStage profile={worn} held={held} direction={direction} maxScale={7} />}
        <span className="edit-badge" aria-hidden="true"><Icon name="edit" size={15} /> {t("profile.edit")}</span>
      </button>
    ),
    turn: () => <TurnRow t={t} onTurn={turnTo} view3d={view3d} onToggle3d={() => { sfx.play("menu_move"); setView3d((v) => !v); }} />,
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
    hint: () => <p className="profile-note">{t(coarse ? "profile.hint.touch" : "profile.hint.mouse")}</p>,
    storage: () => <p className="profile-note warn">{t("profile.storageFail")}</p>,
    next: () => <button className="btn gold" disabled={!!problem || badAge || saving} onClick={commit}>{t("profile.next")}</button>,
  };
  const ctx = {
    firstTime,
    returning: !firstTime,
    editingName: editing && !firstTime,
    showHint: !firstTime && !editing,
    accountsEnabled: !!session,
    storageFailed: storageFail,
  };
  const slot = (region) => <Slots screen={UI_SCREEN.PROFILE} region={region} ctx={ctx} slots={SLOTS} />;

  return (
    <div className="page-card profile-page">
      {/* En la bienvenida no hay vuelta ni barra: sólo el saludo, centrado como el de la intro. */}
      <div className="page-head" style={firstTime ? { justifyContent: "center" } : undefined}>
        {!firstTime && <button className="btn secondary" disabled={saving} onClick={onBack}>{t("settings.back")}</button>}
        <h1 className="title-main page-title">{t(firstTime ? "profile.welcome" : "profile.title")}</h1>
        {!firstTime && <div className="title-tools profile-nav">{slot("nav")}</div>}
      </div>
      <div className="page-body">
        <div className="profile-hero">
          <div className="profile-side">{slot("avatar")}</div>
          <div className="profile-main">
            {slot("main")}
            {!firstTime && !editing && <button className="btn secondary" onClick={() => setLibrary(true)}>{t("holiday.library")}</button>}
            {saveError && <p className="profile-note warn" role="alert">{t(saveError)}</p>}
            {saving && <p className="profile-note" role="status">{t("profile.account.wait")}</p>}
            <div className="btn-row">{slot("actions")}</div>
          </div>
        </div>
      </div>
      {library && <HolidayLibrary onClose={() => setLibrary(false)} />}
      {showAccount && <ProfileAccount session={session} guest={guest} onClose={() => setShowAccount(false)} />}
    </div>
  );
}
