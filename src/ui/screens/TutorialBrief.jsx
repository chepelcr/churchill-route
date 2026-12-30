import React from "react";
import { useT } from "../../i18n/index.js";
import { UI_SCREEN } from "../../domain/vocabulary.generated.js";
import DriveTuning from "../DriveTuning.jsx";
import Slots from "../Slots.jsx";

// Shown once before driving on the map: set how the car feels (speed), how much city
// you see (zoom) and which music plays BEFORE learning the controls, rather
// than discovering halfway through that the defaults don't suit you. The hint
// line says where to change them later.
export default function TutorialBrief({ onGo }) {
  const t = useT();
  const SLOTS = {
    kicker: () => <h2>{t("tutbrief.kicker")}</h2>,
    title: () => (
      <div className="drive-question">
        {t("tutbrief.title")}
      </div>
    ),
    body: () => <p style={{ opacity: 0.85, lineHeight: 1.5, fontSize: 13 }}>{t("tutbrief.body")}</p>,
    tuning: () => <DriveTuning hint />,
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
