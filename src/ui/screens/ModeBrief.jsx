import React, { useState } from "react";
import { useT } from "../../i18n/index.js";
import { UI_SCREEN } from "../../domain/vocabulary.generated.js";
import Icon from "../Icon.jsx";
import Slots from "../Slots.jsx";
import StageShot, { modeShot } from "../StageShot.jsx";

// What-you're-about-to-play card for Recorrer y Arcade, so those modes get the
// same "here's the deal" beat Historia gets from StageBrief instead of dropping
// you straight into the puerto with no idea what the rules are.
const MODE_ICON = { explore: "pin", arcade: "clock", estero: "boat" };

// ARCADE PICKS ITS SKY, Recorrer turns one. Three minutes is shorter than any
// phase of a ten-minute day, so a cycling arcade run would either never turn or
// strobe; choosing is the honest control. Recorrer says what it is doing instead
// of offering a choice, because there the turn IS the feature.
const SKIES = ["sunny", "sunset", "night", "storm"];

// `mode` is what STARTS (the GameMode); `brief` is what is DESCRIBED. They are
// the same string everywhere except Recorrer del Estero, which is the same mode
// on the water and needs its own copy — the ciudad's card promises kiosks and
// deliveries, and out there neither exists.
export default function ModeBrief({ mode, brief = mode, sky, setSky }) {
  const t = useT();
  const [shot] = useState(() => modeShot(brief));   // la misma mientras esté abierto el garaje
  const SLOTS = {
    // la misma tarjeta del nivel (`StageBrief.jsx`): cada pieza a la altura de su par en la del vehículo
    kicker: () => <h2>{t(`modebrief.${brief}.kicker`)}</h2>,
    shot: () => <StageShot id={shot} />,
    name: () => <div className="brief-name">{t(`modebrief.${brief}.title`)}</div>,
    body: () => <p>{t(`modebrief.${brief}.body`)}</p>,
    sky: () => (
      <div className="mode-sky">
        <div className="vehicle-card-title">{t("arcade.sky")}</div>
        <div className="shop-tabs" style={{ margin: "6px 0 0" }}>
          {SKIES.map((w) => (
            <button key={w} className={"btn " + (sky === w ? "gold" : "secondary")}
              onClick={() => setSky(w)}>{t(`sky.pick.${w}`)}</button>
          ))}
        </div>
      </div>
    ),
    cycleNote: () => <p className="brief-note"><Icon name="sun" size={13} /> {t("explore.cycle")}</p>,
    rules: () => (
      <div className="brief-rules">
        <span><Icon name={MODE_ICON[brief] || "target"} size={14} /> {t(`modebrief.${brief}.rule1`)}</span>
        <span><Icon name="target" size={14} /> {t(`modebrief.${brief}.rule2`)}</span>
      </div>
    ),
  };
  const ctx = { picksSky: mode === "arcade", turnsTheDay: brief === "explore" };
  const slot = (region) => <Slots screen={UI_SCREEN.MODEBRIEF} region={region} ctx={ctx} slots={SLOTS} />;

  return (
    <div className="garage-brief stage-brief">
      <div className="brief-art">{slot("art")}</div>
      {slot("title")}
      <div className="brief-text">{slot("text")}</div>
      <div className="brief-meta mode-meta">{slot("meta")}</div>
    </div>
  );
}
