import { Paints, Upgrades, PurchaseDialog } from "../Workshop.jsx";
import CategoryBar from "../CategoryBar.jsx";
import HolidayLibrary from "../HolidayLibrary.jsx";
import React, { useState, useEffect } from "react";
import { PixelCells } from "../avatar/PixelAvatar.jsx";
import { composeAvatar, cropSprite, DEFAULT_AVATAR } from "../../avatar/index.js";
import { products, band, dressForVilla } from "../../avatar/holiday.js";
import { villa } from "../../content/seasons.js";
import { Game } from "../../game/index.js";
import { VEHICLES, vehicleMedium } from "../../game/vehicles.js";
import { economy, VEHICLE_PRICES, BOOSTS, COIN_PACKS } from "../../game/economy.js";
import { iap } from "../../monetize/iap.js";
import { sfx } from "../../game/audio.js";
import { useT } from "../../i18n/index.js";
import { UI_SCREEN } from "../../domain/vocabulary.generated.js";
import VehiclePreview from "../VehiclePreview.jsx";
import CoinIcon from "../CoinIcon.jsx";
import Icon from "../Icon.jsx";
import Slots from "../Slots.jsx";
import { SHOP_ITEMS, SHOP_TABS } from "../../game/editorContent.js";

// Miniaturas de las mismas capas que se equipan en el editor.
function SeasonArt({ id }) {
  const sprite = React.useMemo(() => {
    if (id === "cane" || id === "lantern") return null;
    const gear = id === "uniform" ? band : id === "drum" ? { drum: true } : { hat: id };
    return cropSprite(composeAvatar(dressForVilla({ ...DEFAULT_AVATAR, accessories: [] }, gear),
      { layers: id === "uniform" ? undefined : ["accessories"] }));
  }, [id]);
  if (sprite) return <PixelCells sprite={sprite} scale={Math.max(1, Math.floor(Math.min(70 / sprite.width, 48 / sprite.height)))} />;
  return <svg width="42" height="42" viewBox="0 0 24 24" aria-hidden="true">
    {id === "cane" ? <>
      <path d="M6 21L13 5Q15 1 19 4Q22 7 19 11" fill="none" stroke="var(--coral)" strokeWidth="5" />
      <path d="M6 21L13 5Q15 1 19 4Q22 7 19 11" fill="none" stroke="var(--paper-pure)" strokeWidth="4" strokeDasharray="3 3" />
    </> : <>
      <path d="M9 6V2H15V6M5 7H19L21 19H3Z" fill="var(--lrc-gold)" stroke="currentColor" strokeWidth="2" />
      <path d="M3 6H21M2 20H22M12 8V18" stroke="var(--coral)" strokeWidth="3" />
    </>}
  </svg>;
}

const STANDARD_TABS = new Set(["vehicles", "boats", "upgrades", "boosts", "colors", "packs"]);

// ONE carousel for every vehicle tab. Carros and lanchas are the same product
// with the same card, the same preview and the same confirm gate — the tab only
// says which `medium` it lists (SHOP_TABS), so this takes the keys and nothing
// else knows the difference. VehiclePreview already normalises its stat bars
// per medium, so a hull draws its own scale.
function VehicleCarousel({ keys, startKey, askBuy, price, t }) {
  const [idx, setIdx] = useState(() => Math.max(0, keys.indexOf(startKey)));
  const i = Math.min(idx, keys.length - 1);
  const k = keys[i];
  if (!k) return null;
  const owned = economy.ownsVehicle(k);
  const p = VEHICLE_PRICES[k];
  const move = (d) => { setIdx((n) => (n + d + keys.length) % keys.length); sfx.play("menu_move"); };
  return (
    <>
      <div className="shop-carousel">
        <button className="carousel-arrow" onClick={() => move(-1)} aria-label="‹">‹</button>
        <div className={"shop-item shop-item-hero" + (owned ? " owned" : "")}>
          <VehiclePreview vehKey={k} color={economy.equippedColor(k)?.hex || null} />
          {owned ? (
            <span className="shop-state ok">{p ? t("shop.owned") : t("shop.free")}</span>
          ) : (
            <button className="btn gold" disabled={!economy.canAfford(p)}
              onClick={() => askBuy(VEHICLES[k].name, p, () => economy.buyVehicle(k))}>
              {t("shop.buy")} · {price(p)}
            </button>
          )}
          {!owned && !economy.canAfford(p) && (
            <span className="shop-hint">{t("shop.needCoins", { n: p - economy.coins })} <CoinIcon size={12} /></span>
          )}
        </div>
        <button className="carousel-arrow" onClick={() => move(1)} aria-label="›">›</button>
      </div>
      <div className="stage-dots">
        {keys.map((vk, n) => (
          <button key={vk} className={"dot" + (n === i ? " on" : "") + (economy.ownsVehicle(vk) ? " cleared" : "")}
            onClick={() => { setIdx(n); sfx.play("menu_move"); }} aria-label={vk}></button>
        ))}
      </div>
    </>
  );
}

// The Churchill-coins shop — a FULL-SCREEN page (edge to edge, no floating
// card): header (back / title / balance), tab bar, and one tab of content
// centered in the remaining space. The header and categories stay put as the list scrolls.
// `deepLink` ({ tab?, veh? }) comes from deep-links (vehicle picker): it opens the
// right tab AND selects the car being customized — colors always equip to
// THAT car, never a hardcoded default.
// The picker only ever asks for `tab: "vehicles"` for a locked ride (it has no
// idea the vehicle tabs were split by medium), so a deep-link that names a
// VEHICLE re-resolves the vehicle tab from that vehicle's own medium — a locked
// lancha opens on Lanchas, not on an empty carousel of carros.
const vehicleTabs = () => SHOP_TABS.filter((x) => x.medium && x.enabled !== false);

export default function ShopScreen({ onBack, deepLink }) {
  const t = useT();
  const [tab, setTab] = useState(() => {
    const want = deepLink?.tab;
    const isVehTab = !want || vehicleTabs().some((x) => x.id === want);
    if (deepLink?.veh && isVehTab) {
      const m = vehicleMedium(deepLink.veh);
      const hit = vehicleTabs().find((x) => x.medium === m);
      if (hit) return hit.id;
    }
    return want || "vehicles";
  });
  const [shopVehicle, setShopVehicle] = useState(() => {
    const k = deepLink?.veh || Game.state.vehicleKey;
    return economy.ownsVehicle(k) ? k : "scooter";
  });
  const [library, setLibrary] = useState(false);
  const [pending, setPending] = useState(null);        // { label, price, fn } confirm gate
  const [, bump] = useState(0);
  useEffect(() => economy.onChange(() => bump((n) => n + 1)), []);
  useEffect(() => iap.onChange(() => bump((n) => n + 1)), []);

  // Purchases are gated behind a confirm step so nothing is bought "sin querer".
  const askBuy = (label, cost, fn) => { sfx.play("menu_move"); setPending({ label, price: cost, fn }); };
  const price = (n) => <span className="coin-price"><CoinIcon size={16} /> {n}</span>;

  const vehKeys = Object.keys(VEHICLES);
  const ownedVehs = vehKeys.filter((k) => economy.ownsVehicle(k));
  const equippedCol = economy.equippedColor(shopVehicle);
  const tabs = SHOP_TABS.filter((item) => item.enabled !== false);
  if (villa()) tabs.unshift({ id: "holiday", label: t("holiday.tab") });
  const authoredItems = tab === "holiday" ? Object.keys(products).map(id => ({
    id, name: t("holiday." + id), description: t("holiday.info." + id), price: economy.holidayPrice(id),
  })) : SHOP_ITEMS.filter((item) => (
    item.tab === tab && !["vehicle", "boost", "upgrade", "color", "coin-pack"].includes(item.kind)
  ));

  const vehicleTabsBar = (
    <div className="shop-tabs" style={{ margin: 0 }}>
      {ownedVehs.map((k) => (
        <button key={k} className={"vchip " + (shopVehicle === k ? "active" : "")}
          onClick={() => { setShopVehicle(k); sfx.play("menu_move"); }}>
          {VEHICLES[k].name}
        </button>
      ))}
    </div>
  );

  // LAS PESTAÑAS SON EL MARCO, LOS PANELES SON EL CONTENIDO. La fila de
  // pestañas está en todos los renders y es el control de la tienda misma; qué
  // PANELES existen y en qué orden se recorren sí es una decisión — y cada uno
  // ya era condicional, escrito como seis `tab === "…" &&` seguidos.
  const SLOTS = {
    tabs: () => <CategoryBar prefix="shop" label={t("shop.title")} active={tab} onChange={setTab}
      tabs={tabs.map(({ id, label }) => ({ id, label: id === "packs"
        ? <><CoinIcon size={13} /> {t("shop.tab.packs")}</>
        : STANDARD_TABS.has(id) ? t(`shop.tab.${id}`) : label }))} />,
    vehicles: () => {
      const vt = tabs.find((x) => x.id === tab && x.medium);
      if (!vt) return null;
      const keys = vehKeys.filter((k) => vehicleMedium(k) === vt.medium);
      const wanted = [deepLink?.veh, Game.state.vehicleKey].find((k) => keys.includes(k));
      return <VehicleCarousel key={vt.id} keys={keys} startKey={wanted || keys[0]}
        askBuy={askBuy} price={price} t={t} />;
    },
    upgrades: () => (
      <div className="shop-rows">
        {vehicleTabsBar}
        <Upgrades vehicle={shopVehicle} askBuy={askBuy} />
      </div>
    ),
    boosts: () => (
      <div className="shop-rows">
        {Object.keys(BOOSTS).map((id) => {
          const b = BOOSTS[id];
          return (
            <div key={id} className="shop-row">
              <span className="shop-ico"><Icon name={b.icon} size={26} /></span>
              <div className="shop-info">
                <b>{b.editorItem ? b.name : t(`shop.${id}.name`)} <span className="shop-count">×{economy.boostCount(id)}</span></b>
                <span className="shop-desc">{b.editorItem ? b.desc : t(`shop.${id}.desc`)}</span>
              </div>
              <button className="btn gold" disabled={!economy.canAfford(b.price)}
                onClick={() => askBuy(b.editorItem ? b.name : t(`shop.${id}.name`), b.price, () => economy.buyBoost(id))}>
                {t("shop.buy")} · {price(b.price)}
              </button>
            </div>
          );
        })}
      </div>
    ),
    colors: () => (
      <div className="shop-colors">
        {vehicleTabsBar}
        <VehiclePreview vehKey={shopVehicle} color={equippedCol?.hex || null} />
        <Paints vehicle={shopVehicle} askBuy={askBuy} />
      </div>
    ),
    packs: () => (
      <div className="shop-rows packs-rows">
        {iap.isNative ? (
          iap.available ? (
            COIN_PACKS.map((pk) => (
              <div key={pk.productId} className="shop-row">
                <span className="shop-ico"><CoinIcon size={30} /></span>
                <div className="shop-info">
                  <b>{pk.coins.toLocaleString()} {t("shop.tab.packs").toLowerCase()}</b>
                </div>
                <button className="btn gold" onClick={() => iap.buy(pk.productId)}>
                  {iap.packPrice(pk.productId) || pk.usd}
                </button>
              </div>
            ))
          ) : <span className="set-desc">{t("shop.packsPlay")}</span>
        ) : <span className="set-desc">{t("shop.packsWeb")}</span>}
      </div>
    ),
    authored: () => (
      <div className={tab === "holiday" ? "season-grid" : "shop-rows"}>
        {tab === "holiday" && <button className="btn secondary" onClick={() => setLibrary(true)}>{t("holiday.workshop")}</button>}
        {authoredItems.map((item) => {
          const owned = tab === "holiday" ? economy.hasHoliday(item.id) : economy.ownsItem(item.id);
          return (
            <div key={item.id} className={tab === "holiday" ? "glass-card season-product" : "shop-row"}>
              {tab === "holiday"
                ? <span className="season-art" aria-hidden="true"><SeasonArt id={item.id} /></span>
                : <span className="shop-ico"><Icon name={item.config?.icon || "cube"} size={26} /></span>}
              <div className="shop-info">
                <b>{item.name}</b>
                <span className="shop-desc">{item.description}</span>
                {item.config?.appliesTo && <span className="shop-lv">Para: {item.config.appliesTo}</span>}
              </div>
              {owned ? <span className="shop-state ok">{t("shop.owned")}</span> : (
                <button className="btn gold" disabled={!economy.canAfford(item.price)}
                  onClick={() => askBuy(item.name, item.price, () => tab === "holiday" ? economy.buyHoliday(item.id) : economy.buyItem(item))}>
                  {t("shop.buy")} · {price(item.price)}
                </button>
              )}
            </div>
          );
        })}
      </div>
    ),
    confirm: () => <PurchaseDialog pending={pending} close={() => setPending(null)} />,
  };
  const ctx = {
    onVehicleTab: !!tabs.find((x) => x.id === tab && x.medium),
    onUpgrades: tab === "upgrades",
    onBoosts: tab === "boosts",
    onColors: tab === "colors",
    onPacks: tab === "packs",
    hasAuthored: authoredItems.length > 0,
    confirming: !!pending,
  };
  const slot = (region) => <Slots screen={UI_SCREEN.SHOP} region={region} ctx={ctx} slots={SLOTS} />;

  return (
    <div className="page-card store-page">
      <div className="page-head">
        <button className="btn secondary" onClick={onBack}>{t("settings.back")}</button>
        <h1 className="title-main page-title">{t("shop.title")}</h1>
        <div className="coin-pill" aria-label={t("shop.have", { n: economy.coins })}>
          <CoinIcon size={20} /> <b>{economy.coins.toLocaleString()}</b>
        </div>
      </div>

      {slot("head")}

      <div key={tab} className="page-body store-body" id="shop-panel" role="tabpanel" aria-labelledby={"shop-tab-" + tab}>
        {slot("main")}
      </div>

      {library && <HolidayLibrary onClose={() => setLibrary(false)} workshop />}
      {slot("modal")}
    </div>
  );
}
