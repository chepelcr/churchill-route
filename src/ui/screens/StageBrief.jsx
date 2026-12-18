import React from "react";
import { useT, stageName, stageBrief } from "../../i18n/index.js";
import { STAGE_KIND, UI_SCREEN } from "../../domain/vocabulary.generated.js";
import { gateCount, crossingCondition } from "../../game/crossing.js";
import { crossingRuns } from "../../game/progress.js";
import Icon from "../Icon.jsx";
import Slots from "../Slots.jsx";
import { WEATHER_ICON } from "./StageSelect.jsx";

export default function StageBrief({ stage }) {
  const t = useT();
  // A crossing stage (s8, la Travesía) has no deliveries — its objective is the
  // gated run down the channel, so briefing it as "0 entregas" was both wrong
  // and the least appealing possible description of the level. The gate count
  // is DERIVED from the lancha's route, exactly like the buoys that mark it, so
  // the number here cannot disagree with the number in the water.
  const isCrossing = stage.kind === STAGE_KIND.CROSSING;
  const gates = gateCount(stage);
  // THE BRIEF PROMISES THE CONDITIONS THE RUN WILL ACTUALLY HAVE. The crossing
  // rotates through four of them by attempt, so `stage.weather` — a single word
  // baked into the world — would be a lie three times out of four. Read the
  // same rotation `startStage` is about to read, at the same index.
  const cond = isCrossing ? crossingCondition(crossingRuns(stage.id)) : null;
  const weather = cond ? cond.weather : stage.weather;

  const SLOTS = {
    kicker: () => <h2>{t("brief.level", { n: String(stage.num).padStart(2, "0") })}</h2>,
    name: () => (
      <div style={{ font: "20px 'Bungee', sans-serif", color: "var(--gold)", marginBottom: 10 }}>{stageName(stage)}</div>
    ),
    body: () => <p style={{ opacity: 0.85, lineHeight: 1.5, fontSize: 13 }}>{stageBrief(stage)}</p>,
    objective: () => (
      <div style={{ display: "flex", justifyContent: "space-around", margin: "14px 0", font: "12px 'JetBrains Mono', monospace", opacity: 0.85 }}>
        {isCrossing
          ? <span><Icon name="pin" size={14} /> {t("brief.gates", { n: gates })}</span>
          : <span><Icon name="target" size={14} /> {stage.targetDeliveries} {t("select.deliveries")}</span>}
        <span><Icon name="clock" size={14} /> {stage.timeLimit}s</span>
        <span><Icon name={WEATHER_ICON[weather] || "sun"} size={14} /> {t(`weather.${weather}`)}</span>
      </div>
    ),
    // Named, because "Bajamar despejada" and "Aguacero con marea alta" are two
    // different levels and the player should know which one they are about to
    // sail before they pick a hull for it.
    condition: () => (
      <div style={{ marginTop: -6, marginBottom: 10, font: "12px 'JetBrains Mono', monospace", color: "var(--teal)" }}>
        {t(`cond.${cond.id}`)}
      </div>
    ),
  };
  const ctx = {
    hasCondition: !!cond,
  };
  const slot = (region) => <Slots screen={UI_SCREEN.BRIEF} region={region} ctx={ctx} slots={SLOTS} />;

  return <div className="garage-brief">{slot("main")}</div>;
}
