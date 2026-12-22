import React, { useState } from "react";
import { Game } from "../../game/index.js";
import { STAGE_KIND, UI_SCREEN } from "../../domain/vocabulary.generated.js";
import { WORLD2D as WORLD } from "../../world2d/index.js";
import { sfx } from "../../game/audio.js";
import { isMvpLocked, isStageLocked, stageGate } from "../../game/progress.js";
import { useT, stageName, stageBrief } from "../../i18n/index.js";
import FitScale from "../FitScale.jsx";
import BrandTitle from "../BrandTitle.jsx";
import Icon from "../Icon.jsx";
import Slots from "../Slots.jsx";
import LevelCarousel, { LevelDots } from "../LevelCarousel.jsx";
import StageShot from "../StageShot.jsx";
import { gateCount, crossingCondition } from "../../game/crossing.js";
import { isPenaltyStage, PENALTY_KICKS } from "../../game/penaltyStage.js";
import { crossingRuns } from "../../game/progress.js";

export const WEATHER_ICON = { sunny: "sun", sunset: "sunset", storm: "storm", night: "moon" };

export default function StageSelect({ onStart, onBack }) {
  const t = useT();
  const stages = WORLD.STAGES;
  const cleared = Game.state.progress.clearedStages;
  // MVP: stages set in the gated eastern districts ship in a later release
  const isMvp = (i) => isMvpLocked(stages[i].district);
  const isLocked = isStageLocked;
  // start on the first not-yet-cleared stage so you land on "where you are"
  const firstOpen = Math.max(0, stages.findIndex((s, i) => !cleared.includes(s.id) && !isMvp(i)));

  const [cur, setCur] = useState(firstOpen < 0 ? 0 : firstOpen);

  const play = (i) => {
    if (isLocked(i)) { sfx.play("menu_denied"); return; }
    sfx.play("menu_select"); onStart(i);
  };

  const s = stages[cur];
  const locked = isLocked(cur);
  const done = cleared.includes(s.id);

  // LOS BLOQUES DE LA CARRUSELA. Las flechas no son slots: son el control de la
  // carrusela misma —está en los dos lados y siempre— mientras que lo que la
  // TARJETA dice de un nivel sí es contenido, y ahí es donde una travesía se
  // describe distinto de una entrega.
  const SLOTS = {
    badges: () => <>
      <span className="hero-num">{String(s.num).padStart(2, "0")}</span>
      <span className="hero-count">{t("select.of", { n: s.num, total: stages.length })}</span>
      {done && <span className="hero-badge ok">{t("select.done")}</span>}
      {locked && <span className="hero-badge no">{isMvp(cur) ? t("select.soon") : <><Icon name="lock" size={12} /> {t("select.locked")}</>}</span>}
    </>,
    name: () => <div className="hero-name">{stageName(s)}</div>,
    brief: () => (
      <p className="hero-brief">{locked
        ? (isMvp(cur) ? t("select.soonBrief")
           // THE STAGE THAT ACTUALLY GATES, not `num - 1`. With a stage
           // standing outside the chain the one before is not necessarily the
           // one to clear, and telling a player to finish a level that was
           // never in their way is worse than saying nothing.
           : t("select.lockedBrief", { n: stageGate(cur).num }))
        : stageBrief(s)}</p>
    ),
    // A CROSSING HAS NO DELIVERIES AND NO FIXED SKY. The carousel described s8
    // as "0 deliveries · Sunny" — the same two wrong facts the brief used to
    // show, and the first thing a player reads about the level. Gates come from
    // the lancha's own route; the weather is whichever of the four conditions
    // this attempt will actually be sailed in.
    meta: () => (
      <div className="hero-meta">
        {s.kind === STAGE_KIND.CROSSING
          ? <span><b>{gateCount(s)}</b> {t("select.gates")}</span>
          : isPenaltyStage(s) ? <span>{t("brief.penalties", { n: PENALTY_KICKS })}</span>
          : <span><b>{s.targetDeliveries}</b> {t("select.deliveries")}</span>}
        {s.timeLimit && <span><b>{s.timeLimit}s</b> {t("select.time")}</span>}
        {(() => {
          const w = s.kind === STAGE_KIND.CROSSING
            ? crossingCondition(crossingRuns(s.id)).weather : s.weather;
          return <span><Icon name={WEATHER_ICON[w] || "sun"} size={14} /> {t(`weather.${w}`)}</span>;
        })()}
      </div>
    ),
    play: () => (
      <button className="btn gold hero-play" onClick={() => play(cur)} disabled={locked}>
        {locked ? (isMvp(cur) ? t("select.playSoon") : t("select.playLocked")) : t("select.play")}
      </button>
    ),
    dots: () => <LevelDots cur={cur} onMove={setCur} levels={stages.map((sg, i) => ({
      id: sg.id, cleared: cleared.includes(sg.id), locked: isLocked(i), label: t("select.level", { n: sg.num }) }))} />,
  };
  const ctx = { always: true };
  const slot = (region) => <Slots screen={UI_SCREEN.STAGEPICK} region={region} ctx={ctx} slots={SLOTS} />;

  return (
    <div className="title-bg">
      <div className="title-shell shell-col story-shell">
        <div className="shell-nav">
          <button className="btn secondary" onClick={onBack}>{t("select.back")}</button>
          <BrandTitle className="shell-title brand-title--plain" stacked={false} />
          <span className="title-pill"><span className="dot"></span>{t("select.pill")}</span>
        </div>
        <FitScale pad={110}>
          <LevelCarousel count={stages.length} cur={cur} onMove={setCur} onPlay={() => play(cur)} onBack={onBack}
            locked={locked} done={done} art={<StageShot id={s.id} />} head={slot("head")} footer={slot("footer")}>
            {slot("main")}
          </LevelCarousel>
        </FitScale>
      </div>
    </div>
  );
}
