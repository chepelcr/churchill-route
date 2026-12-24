import React from "react";
import { useT } from "../../i18n/index.js";
import { UI_SCREEN } from "../../domain/vocabulary.generated.js";
import Icon from "../Icon.jsx";
import LibraryCard from "../LibraryCard.jsx";
import Slots from "../Slots.jsx";
import PlayerStage from "../avatar/PlayerStage.jsx";

// LA PAUSA ES UNA PÁGINA, con la forma de tu perfil: tu personaje a la izquierda con «Editar», y a la derecha seguir
// jugando, Ajustes, el menú principal y la biblioteca. El editor, los Ajustes y la biblioteca vuelven aquí, y la
// partida sigue detenida mientras tanto (`App.jsx → inPause`).
export default function PauseScreen({ player, onResume, onRestart, onSettings, onEditAvatar, onLibrary, onQuit }) {
  const t = useT();
  const SLOTS = {
    avatar: () => <PlayerStage player={player} onEdit={onEditAvatar} />,
    name: () => <div className="profile-name">{player.name}</div>,
    resume: () => <button className="btn gold" onClick={onResume}>{t("pause.resume")}</button>,
    restart: () => <button className="btn secondary" onClick={onRestart}>{t("pause.restart")}</button>,
    settings: () => <button className="btn secondary" onClick={onSettings}><Icon name="gear" size={15} /> {t("pause.settings")}</button>,
    quit: () => <button className="btn secondary" onClick={onQuit}>{t("menu.main")}</button>,
    library: () => <LibraryCard onOpen={onLibrary} />,
  };
  const ctx = { canRestart: !!onRestart };
  const slot = (region) => <Slots screen={UI_SCREEN.PAUSED} region={region} ctx={ctx} slots={SLOTS} />;

  return (
    <div className="page-card profile-page pause-page">
      <div className="page-head"><h1 className="title-main page-title">{t("pause.title")}</h1></div>
      <div className="page-body">
        <div className="profile-hero">
          <div className="profile-side">{slot("avatar")}</div>
          <div className="profile-main">
            {slot("main")}
            <div className="btn-row pause-actions">{slot("actions")}</div>
            <div className="btn-row profile-menu">{slot("menu")}</div>
            {slot("library")}
          </div>
        </div>
      </div>
    </div>
  );
}
