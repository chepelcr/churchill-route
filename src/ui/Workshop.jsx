import { VEHICLE_MEDIUM } from "../domain/vocabulary.generated.js";
import { vehicleMedium, VEHICLES } from "../game/vehicles.js";
import React from "react";
import { useT } from "../i18n/index.js";
import { economy, UPGRADES, COLORS, PARTS, vehicleTier } from "../game/economy.js";
import { sfx } from "../game/audio.js";
import CoinIcon from "./CoinIcon.jsx";
import Icon from "./Icon.jsx";

// Both workshops keep the ride and departure control visible beside a scrollable parts list.
export function Workshop({ back, onBack, balance, preview, action, children }) {
  const t = useT();
  return (
    <div className="page-card workshop">
      <div className="page-head">
        <button className="btn secondary" onClick={onBack}>{back}</button>
        <h1 className="title-main page-title">{t("railway.garage")}</h1>
        {balance}
      </div>
      <div className="workshop-body">
        <div className="glass-card workshop-ride">
          <div className="workshop-model">{preview}</div>
          <div className="workshop-action">{action}</div>
        </div>
        <div className="glass-card workshop-options">{children}</div>
      </div>
    </div>
  );
}

export function PurchaseDialog({ pending, close }) {
  const t = useT();
  if (!pending) return null;
  return (
    <div className="overlay" onClick={close}>
      <div role="dialog" aria-modal="true" aria-label={t("shop.confirmTitle")} className="panel confirm-panel" onClick={e => e.stopPropagation()}>
        <h2>{t("shop.confirmTitle")}</h2>
        <div className="confirm-item">
          <b>{pending.label}</b>
          <span className="coin-price"><CoinIcon size={18} /> {pending.price}</span>
        </div>
        <div className="btn-row">
          <button className="btn gold" disabled={!economy.canAfford(pending.price)} onClick={() => {
            sfx.play(pending.fn() ? "delivery" : "menu_denied");
            close();
          }}>{t("shop.confirmYes")}</button>
          <button autoFocus className="btn secondary" onClick={close}>{t("shop.confirmNo")}</button>
        </div>
      </div>
    </div>
  );
}

export function Paints({ vehicle, askBuy }) {
  const t = useT(), equipped = economy.equippedColor(vehicle);
  const equip = id => { economy.equipColor(vehicle, id); sfx.play("menu_move"); };
  return (
    <div className="swatches">
      <button className={"swatch stock" + (!equipped ? " equipped" : "")}
        title={t("shop.stock")} onClick={() => equip(null)}>↺</button>
      {COLORS.map(c => {
        const owned = economy.ownsColor(vehicle, c.id), cost = economy.paintPrice(c.id);
        const eq = equipped?.id === c.id;
        return (
          <button key={c.id} className={"swatch" + (eq ? " equipped" : "") + (owned ? "" : " locked")}
            style={{ background: c.hex }} title={c.name} aria-label={c.name} aria-pressed={eq}
            onClick={() => owned ? equip(c.id) : askBuy(VEHICLES[vehicle].name + " · " + c.name, cost,
              () => economy.buyColor(vehicle, c.id) && economy.equipColor(vehicle, c.id))}>
            {!owned && <span className="swatch-price"><CoinIcon size={11} />{cost}</span>}
            {eq && "✓"}
          </button>
        );
      })}
    </div>
  );
}

export function Upgrades({ vehicle, askBuy }) {
  const t = useT();
  return Object.entries(UPGRADES).map(([line, u]) => {
    if (line === "cooler" && vehicleMedium(vehicle) === VEHICLE_MEDIUM.WATER) return null;
    if (u.appliesTo && u.appliesTo !== "all" && u.appliesTo !== vehicle) return null;
    const level = economy.upgradeLevel(line, vehicle), next = economy.nextUpgradePrice(line, vehicle);
    const name = u.editorItem ? u.name : t(`shop.${line}.name`);
    return (
      <div className="railway-ladder" key={line}>
        <div className="railway-ladder-head">
          <b><Icon name={u.icon} size={15} /> {name}</b>
          <span>{level}/{u.prices.length}</span>
        </div>
        <div className="railway-pips">{u.prices.map((_, i) => <span key={i} className={i < level ? "on" : ""} />)}</div>
        <small>{u.editorItem ? u.desc : t(`shop.${line}.desc`)}</small>
        <button className="btn secondary railway-buy" disabled={next == null || !economy.canAfford(next)}
          onClick={() => askBuy(VEHICLES[vehicle].name + " · " + name, next, () => economy.buyUpgrade(line, vehicle, next))}>
          {next == null ? t("shop.max") : <><CoinIcon size={15} /> {next}</>}
        </button>
      </div>
    );
  });
}

/** EL TALLER DEL VEHÍCULO: motor, tracción, dirección y frenos de ESTE vehículo, hasta el tope de su categoría. */
export function Parts({ vehicle, askBuy }) {
  const t = useT(), max = economy.partMax(vehicle);
  return (
    <>
      <p className="parts-lead">{t("garage.partsLead", { tier: vehicleTier(vehicle) })}</p>
      {Object.entries(PARTS.lines).map(([line, part]) => {
        const level = economy.partLevel(line, vehicle), next = economy.nextPartPrice(line, vehicle);
        const name = t(`part.${line}.name`);
        return (
          <div className="railway-ladder" key={line} data-part={line}>
            <div className="railway-ladder-head">
              <b><Icon name={part.icon} size={15} /> {name}</b>
              <span>{level}/{max}</span>
            </div>
            <div className="railway-pips">{Array.from({ length: max }, (_, i) => <span key={i} className={i < level ? "on" : ""} />)}</div>
            <small>{t(`part.${line}.desc`)}</small>
            <button className="btn secondary railway-buy" disabled={next == null || !economy.canAfford(next)}
              onClick={() => askBuy(VEHICLES[vehicle].name + " · " + name, next, () => economy.buyPart(line, vehicle, next))}>
              {next == null ? t("shop.max") : <><CoinIcon size={15} /> {next}</>}
            </button>
          </div>
        );
      })}
    </>
  );
}
