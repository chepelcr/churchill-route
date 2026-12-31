import React from "react";
import { useT } from "../../i18n/index.js";
import { UI_SCREEN } from "../../domain/vocabulary.generated.js";
import { SpeedControl, ZoomControl } from "../DriveTuning.jsx";
import Slots from "../Slots.jsx";

// Dos decisiones antes de salir. La radio se configura en el pasaporte.
export default function TutorialBrief({ onGo }) {
  const t = useT();
  const SLOTS = {
    title: () => <h2>{t("tutbrief.title")}</h2>,
    body: () => <p>{t("tutbrief.body")}</p>,
    tuning: () => <div className="settings-rows drive-tuning"><SpeedControl/><ZoomControl/></div>,
    go: () => <button className="btn gold" onClick={onGo}>{t("brief.go")}</button>,
  };
  const ctx = { always: true };
  const slot = (region) => <Slots screen={UI_SCREEN.TUTBRIEF} region={region} ctx={ctx} slots={SLOTS} />;

  return (
    <div className="overlay">
      <div className="panel drive-setup">
        {slot("main")}
        <div className="btn-row">{slot("actions")}</div>
      </div>
    </div>
  );
}
