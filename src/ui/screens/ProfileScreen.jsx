import React, { useEffect, useRef, useState } from "react";
import { useT } from "../../i18n/index.js";
import { UI_SCREEN } from "../../domain/vocabulary.generated.js";
import { sfx } from "../../game/audio.js";
import { NAME_MAX, cleanName, currentPlayer, nameProblem, savePlayer, typedName } from "../../game/profile.js";
import SERVICES from "../../content/services.json";
import Icon from "../Icon.jsx";
import Slots from "../Slots.jsx";
import { AvatarStage } from "../avatar/PixelAvatar.jsx";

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
const ACCOUNTS = !!SERVICES.accounts?.enabled;

export default function ProfileScreen({ firstTime = false, onBack, onSettings, onEditAvatar, onNext, onPlayer, onSession }) {
  const t = useT();
  const [player, setPlayer] = useState(() => currentPlayer());
  const [editing, setEditing] = useState(firstTime);
  const [draft, setDraft] = useState(player.name || "");
  const [armed, setArmed] = useState(false);
  const [storageFail, setStorageFail] = useState(false);
  const armTimer = useRef(0);
  const pointer = useRef("");
  const input = useRef(null);
  const problem = nameProblem(draft);
  const coarse = typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches;
  useEffect(() => () => clearTimeout(armTimer.current), []);
  useEffect(() => { if (editing) input.current?.focus({ preventScroll: true }); }, [editing]);

  const commit = () => {
    if (problem) return false;
    const next = { ...player, name: cleanName(draft) };
    setStorageFail(!savePlayer(next));
    setPlayer(next);
    onPlayer?.(next);
    return true;
  };
  const save = () => { if (commit()) { sfx.play("menu_select"); setEditing(false); } };
  const cancel = () => { sfx.play("menu_move"); setDraft(player.name || ""); setEditing(false); };
  const proceed = () => { if (commit()) { sfx.play("menu_select"); onNext(); } };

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
      <input ref={input} className="profile-name-input" value={draft} spellCheck={false}
        autoComplete="nickname" enterKeyHint={firstTime ? "next" : "done"}
        placeholder={t("profile.namePlaceholder")} aria-label={t("profile.namePlaceholder")}
        aria-invalid={!!draft && !!problem}
        onFocus={(e) => e.target.scrollIntoView?.({ block: "center" })}
        onChange={(e) => setDraft(typedName(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter") (firstTime ? proceed : save)();
          else if (e.key === "Escape" && !firstTime) cancel();
        }} />
      {draft && problem && <span className="profile-hint">{t(`profile.name.${problem}`, { n: NAME_MAX })}</span>}
    </div>
  );

  // LA BARRA, de derecha a izquierda: sesión, editar el nombre, ajustes. En el DOM
  // van al revés (ajustes, editar, sesión) porque la fila corre de izquierda a
  // derecha; el registro las guarda en ese orden. La de sesión espera a que
  // existan las cuentas (`services.json → accounts.enabled`).
  const SLOTS = {
    settings: () => (
      <button className="tool-pill" onClick={() => { sfx.play("menu_move"); onSettings(); }}
        aria-label={t("settings.title")} title={t("settings.title")}><Icon name="gear" /></button>
    ),
    edit: () => (
      <button className={"tool-pill" + (editing ? " on" : "")} aria-pressed={editing}
        onClick={() => (editing ? cancel() : (sfx.play("menu_move"), setEditing(true)))}
        aria-label={t("profile.editName")} title={t("profile.editName")}><Icon name="edit" /></button>
    ),
    session: () => (
      <button className="tool-pill" disabled={!onSession} onClick={() => onSession?.()}
        aria-label={t("profile.signIn")} title={t("profile.signIn")}><Icon name="login" /></button>
    ),
    avatar: () => (
      <button type="button" className={"profile-avatar" + (armed ? " armed" : "")}
        onPointerDown={(e) => { pointer.current = e.pointerType || "mouse"; }} onClick={onAvatar}
        aria-label={t("profile.editAvatar")}>
        <AvatarStage profile={player.avatar} maxScale={7} />
        <span className="edit-badge" aria-hidden="true"><Icon name="edit" size={15} /> {t("profile.edit")}</span>
      </button>
    ),
    ask: () => <p className="profile-ask">{t("profile.askName")}</p>,
    name: () => (editing
      ? field()
      : <div className="profile-name">{player.name}</div>),
    saveName: () => (
      <div className="btn-row profile-name-actions">
        <button className="btn secondary" onClick={cancel}>{t("profile.cancel")}</button>
        <button className="btn gold" disabled={!!problem} onClick={save}>{t("profile.save")}</button>
      </div>
    ),
    hint: () => <p className="profile-note">{t(coarse ? "profile.hint.touch" : "profile.hint.mouse")}</p>,
    storage: () => <p className="profile-note warn">{t("profile.storageFail")}</p>,
    next: () => <button className="btn gold" disabled={!!problem} onClick={proceed}>{t("profile.next")}</button>,
  };
  const ctx = {
    firstTime,
    returning: !firstTime,
    editingName: editing && !firstTime,
    showHint: !firstTime && !editing,
    accountsEnabled: ACCOUNTS,
    storageFailed: storageFail,
  };
  const slot = (region) => <Slots screen={UI_SCREEN.PROFILE} region={region} ctx={ctx} slots={SLOTS} />;

  return (
    <div className="page-card profile-page">
      {/* En la bienvenida no hay vuelta ni barra: sólo el saludo, centrado como el de la intro. */}
      <div className="page-head" style={firstTime ? { justifyContent: "center" } : undefined}>
        {!firstTime && <button className="btn secondary" onClick={onBack}>{t("settings.back")}</button>}
        <h1 className="title-main page-title">{t(firstTime ? "profile.welcome" : "profile.title")}</h1>
        {!firstTime && <div className="title-tools profile-nav">{slot("nav")}</div>}
      </div>
      <div className="page-body">
        <div className="profile-hero">
          <div className="profile-side">{slot("avatar")}</div>
          <div className="profile-main">
            {slot("main")}
            <div className="btn-row">{slot("actions")}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
