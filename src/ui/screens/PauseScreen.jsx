import React from "react";
import { useT } from "../../i18n/index.js";
import { UI_SCREEN } from "../../domain/vocabulary.generated.js";
import Slots from "../Slots.jsx";
import ProfileScreen from "./ProfileScreen.jsx";

// La pausa añade los controles de la partida a la misma libreta del perfil.
export default function PauseScreen({ onResume, onRestart, onQuit, ...props }) {
  const t = useT();
  const SLOTS = {
    resume: () => <button className="btn gold" onClick={onResume}>{t("pause.resume")}</button>,
    restart: () => <button className="btn secondary" onClick={onRestart}>{t("pause.restart")}</button>,
  };
  const ctx = { canRestart: !!onRestart };
  return <ProfileScreen {...props} onBack={onQuit}
    runActions={<Slots screen={UI_SCREEN.PAUSED} region="actions" ctx={ctx} slots={SLOTS} />} />;
}
