import { VEHICLE_MEDIUM } from "../domain/vocabulary.generated.js";
import { vehicleMedium } from "../game/vehicles.js";
import AvatarScreen from "./screens/AvatarScreen.jsx";
import React, { useEffect, useState } from "react";
import { economy, BOOSTS } from "../game/economy.js";
import { sfx } from "../game/audio.js";
import { useT } from "../i18n/index.js";
import { Paints, Parts, PurchaseDialog, Upgrades, Workshop } from "./Workshop.jsx";
import CategoryBar from "./CategoryBar.jsx";
import VehiclePreview from "./VehiclePreview.jsx";
import CoinIcon from "./CoinIcon.jsx";
import Icon from "./Icon.jsx";
import LanternWorkshop from "./LanternWorkshop.jsx";
import { villa } from "../content/seasons.js";
import { lanternDesign } from "../domain/villaLights.js";
import LanternSprite from "./LanternSprite.jsx";

export default function VehicleGarage({ vehicle, onBack, player, saveProfile, onGo, children }) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState("run");
  const [pending, setPending] = useState(null);
  const [armed, setArmed] = useState({});
  const [crafting, setCrafting] = useState(false);
  const [, bump] = useState(0);
  useEffect(() => economy.onChange(() => bump(n => n + 1)), []);
  useEffect(() => {
    const key = e => {
      if (e.key !== "Escape" && e.key !== "Backspace") return;
      e.preventDefault();
      if (editing) setEditing(false);
      else if (pending) setPending(null);
      else onBack();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onBack, pending, editing]);
  if (crafting) return <LanternWorkshop onClose={() => setCrafting(false)} />;
  if (editing) return <AvatarScreen firstTime={false} profile={player.avatar} onSave={saveProfile}
    onDone={() => setEditing(false)} onBack={() => setEditing(false)} />;
  const askBuy = (label, price, fn, preview) => setPending({ label, price, fn, preview });
  // EL FAROL EN EL VEHÍCULO: en temporada y en tierra, uno de tus faroles cuelga de un gancho atrás
  const withLantern = !!villa() && vehicleMedium(vehicle) !== VEHICLE_MEDIUM.WATER;
  const tabs = ["run", "parts", "upgrades", "boosts", "colors", ...(withLantern ? ["lantern"] : [])].map(id => ({
    id, label: id === "run" ? t("garage.run") : id === "parts" ? t("garage.parts") : id === "lantern" ? t("holiday.light") : t("shop.tab." + id),
  }));
  const ready = economy.holiday.lanterns.filter(l => l.ready), hung = economy.vehicleLantern()?.id ?? null;
  const hang = (id) => { economy.hangOnVehicle(id); sfx.play("menu_move"); };
  return (
    <>
      <Workshop className="vehicle-garage" back={t("garage.back")} onBack={onBack}
        balance={<span className="coin-pill"><CoinIcon size={19} /> {economy.coins.toLocaleString()}</span>}
        preview={<VehiclePreview vehKey={vehicle} />}
        action={<>
          <button className="btn secondary" onClick={() => setEditing(true)}>{t("profile.editAvatar")}</button>
          <button className="btn gold hero-play" onClick={() => onGo(armed)}>{t("garage.play")}</button>
        </>}>
        <CategoryBar prefix="garage" label={t("railway.garage")} tabs={tabs} active={tab} onChange={setTab} />
        <div className="workshop-scroll" role="tabpanel" id="garage-panel" aria-labelledby={"garage-tab-" + tab} key={tab}>
          {tab === "run" && children}
          {tab === "parts" && <Parts vehicle={vehicle} askBuy={askBuy} />}
          {tab === "upgrades" && <Upgrades vehicle={vehicle} askBuy={askBuy} />}
          {tab === "colors" && <Paints vehicle={vehicle} askBuy={askBuy} />}
          {tab === "lantern" && <>
            <p className="parts-lead">{t("garage.lantern")}</p>
            {/* el taller es un cuadrito más; sin faroles armados, es el único (no hay nada que quitar) */}
            <div className="shop-tiles">
              {ready.length > 0 && <button type="button" className={"shop-tile lantern-tile" + (hung == null ? " on" : "")}
                aria-pressed={hung == null} onClick={() => hang(null)}><span className="lantern-glyph">—</span><b>{t("holiday.off")}</b></button>}
              {ready.map(kit => {
                const d = lanternDesign(kit);
                return <button type="button" key={kit.id} className={"shop-tile lantern-tile" + (hung === kit.id ? " on" : "")}
                  aria-pressed={hung === kit.id} onClick={() => hang(kit.id)}>
                  <LanternSprite kit={d} size={64} />
                  <b>{d.name || t("holiday.light")} #{kit.id}</b>
                  <small>{hung === kit.id ? t("garage.lanternOn") : t("garage.lanternOff")}</small>
                </button>;
              })}
              <button type="button" className="shop-tile lantern-tile lantern-add" onClick={() => setCrafting(true)}>
                <span className="lantern-glyph">+</span>
                <b>{t("holiday.workshop")}</b>
                {!ready.length && <small>{t("garage.lanternNone")}</small>}
              </button>
            </div>
          </>}
          {tab === "boosts" && Object.entries(BOOSTS).map(([id, b]) => {
            if (id === "icepack" && vehicleMedium(vehicle) === VEHICLE_MEDIUM.WATER) return null;
            const count = economy.boostCount(id);
            const name = b.editorItem ? b.name : t(`shop.${id}.name`);
            return (
              <div className="garage-boost" key={id}>
                <div>
                  <b><Icon name={b.icon} size={16} /> {name} ×{count}</b>
                  <small>{b.editorItem ? b.desc : t(`shop.${id}.desc`)}</small>
                </div>
                <button className={"btn " + (armed[id] ? "gold" : "secondary")} disabled={!count}
                  aria-pressed={!!armed[id]} onClick={() => {
                    setArmed(a => ({ ...a, [id]: !a[id] }));
                    sfx.play("menu_move");
                  }}>{t(armed[id] ? "garage.armed" : "garage.arm")}</button>
                <button className="btn secondary" disabled={!economy.canAfford(b.price)}
                  onClick={() => askBuy(name, b.price, () => {
                    if (!economy.buyBoost(id)) return false;
                    setArmed(a => ({ ...a, [id]: true }));
                    return true;
                  })}>{t("shop.buy")} <CoinIcon size={14} /> {b.price}</button>
              </div>
            );
          })}
        </div>
      </Workshop>
      <PurchaseDialog pending={pending} close={() => setPending(null)} />
    </>
  );
}
