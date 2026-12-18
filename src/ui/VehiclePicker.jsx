import React, { useEffect, useState } from "react";
import { Game } from "../game/index.js";
import { UI_SCREEN } from "../domain/vocabulary.generated.js";
import { VEHICLES, vehicleMedium, FREE_VEHICLES } from "../game/vehicles.js";
import { economy, VEHICLE_PRICES } from "../game/economy.js";
import { sfx } from "../game/audio.js";
import { useT } from "../i18n/index.js";
import VehiclePreview from "./VehiclePreview.jsx";
import CoinIcon from "./CoinIcon.jsx";
import Icon from "./Icon.jsx";
import Slots from "./Slots.jsx";

export default function VehiclePicker({ selected, onSelect, medium, onGo, onShop, onBack }) {
  const t = useT();
  const keys = Object.keys(VEHICLES).filter(k => vehicleMedium(k) === medium);
  const veh = keys.includes(selected) ? selected
    : [Game.state.vehicleKey, ...FREE_VEHICLES].find(k => keys.includes(k) && economy.ownsVehicle(k));
  const index = keys.indexOf(veh);
  const owned = economy.ownsVehicle(veh);
  const [, bump] = useState(0);
  useEffect(() => economy.onChange(() => bump(n => n + 1)), []);
  const pick = k => { sfx.play("menu_move"); onSelect(k); };
  const move = d => pick(keys[(index + d + keys.length) % keys.length]);
  const choose = () => {
    sfx.play("menu_select");
    if (owned) onGo(veh);
    else onShop({ tab: "vehicles", veh });
  };
  useEffect(() => {
    const key = e => {
      if (e.key === "Escape" || e.key === "Backspace") onBack();
      else if (e.key === "ArrowLeft") move(-1);
      else if (e.key === "ArrowRight") move(1);
      else if (e.key === "Enter" && !e.target.closest("button") && !e.repeat) choose();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const SLOTS = {
    vehicle: () => (
      <div className="glass-card picker-veh">
        <VehiclePreview vehKey={veh} color={economy.equippedColor(veh)?.hex} />
        <button className="btn gold hero-play" onClick={choose}>
          {owned ? t("garage.open") : <><Icon name="lock" size={14} /> {t("picker.locked")} · <CoinIcon size={14} /> {VEHICLE_PRICES[veh]}</>}
        </button>
      </div>
    ),
    dots: () => (
      <div className="stage-dots">
        {keys.map(k => (
          <button key={k} aria-label={VEHICLES[k].name} aria-current={veh === k}
            className={"dot" + (k === veh ? " on" : "") + (economy.ownsVehicle(k) ? "" : " locked")}
            onClick={() => pick(k)} />
        ))}
      </div>
    ),
  };
  const ctx = {};
  const slot = region => <Slots screen={UI_SCREEN.VEHPICK} region={region} ctx={ctx} slots={SLOTS} />;
  return (
    <div className="page-card vehicle-picker">
      <div className="page-head">
        <button className="btn secondary" onClick={onBack}>{t("settings.back")}</button>
        <h2 className="title-main page-title">{t("picker.title")}</h2>
        <button className="btn secondary" onClick={() => onShop({ veh })}>
          <Icon name="cart" size={14} /> <CoinIcon size={13} /> {economy.coins.toLocaleString()}
        </button>
      </div>
      <div className="page-body">
        <div className="stage-carousel">
          <button className="carousel-arrow" onClick={() => move(-1)} aria-label={t("garage.prev")}>‹</button>
          {slot("main")}
          <button className="carousel-arrow" onClick={() => move(1)} aria-label={t("garage.next")}>›</button>
        </div>
        {slot("footer")}
      </div>
    </div>
  );
}
