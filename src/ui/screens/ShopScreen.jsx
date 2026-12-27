import { Paints, Upgrades, PurchaseDialog, Workshop } from "../Workshop.jsx";
import { SportShelf, sportGear, SportStage } from "../SportKit.jsx";
import { WearShelf, WearStage, putOn, wearName, wearing } from "../WearShelf.jsx";
import FOOTBALL from "../../content/football.json";
import CategoryBar from "../CategoryBar.jsx";
import LanternWorkshop from "../LanternWorkshop.jsx";
import React, { useState, useEffect } from "react";
import { PixelCells } from "../avatar/PixelAvatar.jsx";
import { composeAvatar, cropSprite, DEFAULT_AVATAR } from "../../avatar/index.js";
import Avatar3D from "../avatar/Avatar3D.jsx";
import { currentPlayer } from "../../game/profile.js";
import { products, band, dressForVilla, heldFor } from "../../avatar/holiday.js";
import { villa } from "../../content/seasons.js";
import { waterOpen } from "../../content/water.js";
import { lanternDesign } from "../../domain/villaLights.js";
import { Game } from "../../game/index.js";
import { VEHICLES, vehicleMedium } from "../../game/vehicles.js";
import { economy, VEHICLE_PRICES, BOOSTS, COIN_PACKS } from "../../game/economy.js";
import { iap } from "../../monetize/iap.js";
import { sfx } from "../../game/audio.js";
import { useT } from "../../i18n/index.js";
import { UI_SCREEN, VEHICLE_MEDIUM } from "../../domain/vocabulary.generated.js";
import VehiclePreview, { VehicleSprite } from "../VehiclePreview.jsx";
import CoinIcon from "../CoinIcon.jsx";
import Icon from "../Icon.jsx";
import Slots from "../Slots.jsx";
import { SHOP_ITEMS, SHOP_TABS } from "../../game/editorContent.js";

// Los dibujos de lo que se lleva en la mano, para la lista (el avatar 3D los lleva puestos).
const STICK_PATH = "M7 22L13 6Q14 2 17.5 3Q21 4.5 19 8.5", CANE_PATH = "M6 21L13 5Q15 1 19 4Q22 7 19 11";
const HAND_ART = {
  staff: () => <>
    <path d={STICK_PATH} fill="none" stroke="var(--lrc-lagoon-ink)" strokeWidth="5.2" strokeLinecap="round" />
    <path d={STICK_PATH} fill="none" stroke="#9a5a2c" strokeWidth="3.4" strokeLinecap="round" />
  </>,
  cane: () => <>
    <path d={CANE_PATH} fill="none" stroke="var(--coral)" strokeWidth="5" />
    <path d={CANE_PATH} fill="none" stroke="var(--paper-pure)" strokeWidth="4" strokeDasharray="3 3" />
  </>,
  lantern: () => <>
    <path d="M9 6V2H15V6M5 7H19L21 19H3Z" fill="var(--lrc-gold)" stroke="currentColor" strokeWidth="2" />
    <path d="M3 6H21M2 20H22M12 8V18" stroke="var(--coral)" strokeWidth="3" />
  </>,
};

// Miniaturas de las mismas capas que se equipan en el editor.
function SeasonArt({ id }) {
  const sprite = React.useMemo(() => {
    if (id === "cane" || id === "staff" || id === "lantern") return null;
    const gear = id === "uniform" ? band : id === "drum" ? { drum: true } : { hat: id };
    return cropSprite(composeAvatar(dressForVilla({ ...DEFAULT_AVATAR, accessories: [] }, gear),
      { layers: id === "uniform" ? undefined : ["accessories"] }));
  }, [id]);
  if (sprite) return <PixelCells sprite={sprite} scale={Math.max(1, Math.floor(Math.min(70 / sprite.width, 48 / sprite.height)))} />;
  return <svg width="42" height="42" viewBox="0 0 24 24" aria-hidden="true">{(HAND_ART[id] || HAND_ART.lantern)()}</svg>;
}

// las lanchas no salen mientras el agua esté cerrada: ni en su pestaña ni entre los vehículos que se mejoran y se pintan
const onSale = (k) => waterOpen || vehicleMedium(k) !== VEHICLE_MEDIUM.WATER;
const STANDARD_TABS = new Set(["vehicles", "boats", "upgrades", "boosts", "colors", "packs", "sport", "wear"]);

// LO QUE SE PRUEBA DE TEMPORADA: el equipo que ya llevás, más la pieza elegida, sobre tu personaje en 3D.
// El bastón (de caramelo o de madera) va en la mano derecha y el farol cuelga de su gancho; sin bastón, el
// farol va en la izquierda. El tambor ocupa las dos manos, así que con él no se lleva nada más.
const STICK = { cane: "candy", staff: "wood" };
function tryOn(gear, id) {
  if (id === "uniform") return { ...gear, suit: true, hat: "bandHat", drum: true, cane: false, staff: false };
  if (id === "drum") return { ...gear, drum: true, cane: false, staff: false };
  if (STICK[id]) return { ...gear, drum: false, cane: id === "cane", staff: id === "staff" };
  if (id === "lantern") return { ...gear, drum: false };
  return id ? { ...gear, hat: id } : gear;
}
// el farol que se prueba: el equipado, o el primero que esté armado; sin ninguno, el cofre de Melchor
function lanternInk() {
  const h = economy.holiday;
  const lit = h.lanterns?.find((l) => l.ready && l.id === h.active) || h.lanterns?.find((l) => l.ready);
  return lanternDesign(lit || {});
}
function SeasonStage({ id, label }) {
  const avatar = currentPlayer().avatar;
  const gear = tryOn(economy.holiday.gear || {}, id);
  const profile = React.useMemo(() => dressForVilla(avatar, gear), [avatar, JSON.stringify(gear)]); // eslint-disable-line react-hooks/exhaustive-deps
  const showLantern = id === "lantern" || (!gear.drum && !!economy.holiday.active);
  const held = React.useMemo(() => {
    const cane = heldFor(gear, null)?.cane || null;
    const lantern = showLantern ? lanternInk() : null;
    return cane || lantern ? { cane, lantern } : null;
  }, [gear.drum, gear.staff, gear.cane, showLantern]);
  return (
    <div className="vehicle-stage shop-npc">
      <div className="avatar-stage"><Avatar3D profile={profile} held={held} walking={false} yaw={0.5} still fill label={label} /></div>
    </div>
  );
}

// El recuadro de la izquierda para lo que no es un vehículo ni una prenda.
function ItemStage({ children, title, note }) {
  return (
    <div className="vehicle-stage shop-item-stage">
      <span className="shop-item-art">{children}</span>
      {title && <b className="veh-name">{title}</b>}
      {note && <span className="shop-desc">{note}</span>}
    </div>
  );
}

// Una fila de la lista de la derecha: se elige tocándola y se compra a la izquierda.
function PickRow({ on, onPick, art, name, desc, state }) {
  return (
    <button type="button" className={"shop-row shop-pick" + (on ? " on" : "")} aria-pressed={on} onClick={onPick}>
      {art && <span className="shop-ico">{art}</span>}
      <span className="shop-info"><b>{name}</b>{desc && <span className="shop-desc">{desc}</span>}</span>
      <span className="shop-pick-state">{state}</span>
    </button>
  );
}

// The Churchill-coins shop, laid out like the garage (`Workshop`): what is being
// bought on the LEFT — the vehicle, your character wearing the season piece, the
// item — with its buy button under it, and the tabs plus the list on the RIGHT.
// `deepLink` ({ tab?, veh? }) comes from deep-links (vehicle picker): it opens the
// right tab AND selects the car being customized — colors always equip to
// THAT car, never a hardcoded default.
// The picker only ever asks for `tab: "vehicles"` for a locked ride (it has no
// idea the vehicle tabs were split by medium), so a deep-link that names a
// VEHICLE re-resolves the vehicle tab from that vehicle's own medium — a locked
// lancha opens on Lanchas, not on an empty list of carros.
const vehicleTabs = () => SHOP_TABS.filter((x) => x.medium && x.enabled !== false);

export default function ShopScreen({ onBack, deepLink, player, saveProfile }) {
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
    return economy.ownsVehicle(k) && onSale(k) ? k : "scooter";
  });
  const [picked, setPicked] = useState({});           // lo elegido en cada pestaña: { [tab]: id }
  const [sport, setSport] = useState({ piece: "shirt", kit: FOOTBALL.shop.default });   // lo elegido en «Deportiva»
  const [wear, setWear] = useState("headphones");      // lo elegido en «Accesorios»
  const [library, setLibrary] = useState(false);
  const [pending, setPending] = useState(null);        // { label, price, fn, preview } confirm gate
  const [, bump] = useState(0);
  useEffect(() => economy.onChange(() => bump((n) => n + 1)), []);
  useEffect(() => iap.onChange(() => bump((n) => n + 1)), []);

  // Purchases are gated behind a confirm step so nothing is bought "sin querer".
  const askBuy = (label, cost, fn, preview) => { sfx.play("menu_move"); setPending({ label, price: cost, fn, preview }); };
  const price = (n) => <span className="coin-price"><CoinIcon size={16} /> {n}</span>;
  const pick = (id) => { setPicked((p) => ({ ...p, [tab]: id })); sfx.play("menu_move"); };

  const vehKeys = Object.keys(VEHICLES).filter(onSale);
  const ownedVehs = vehKeys.filter((k) => economy.ownsVehicle(k));
  const tabs = SHOP_TABS.filter((item) => item.enabled !== false && (waterOpen || item.medium !== VEHICLE_MEDIUM.WATER));
  tabs.splice(2, 0, { id: "wear", label: t("shop.tab.wear") }, { id: "sport", label: t("shop.tab.sport") });
  if (villa()) tabs.unshift({ id: "holiday", label: t("holiday.tab") });
  const holiday = tab === "holiday";
  const authoredItems = holiday ? Object.keys(products).map(id => ({
    id, name: t("holiday." + id), description: t("holiday.info." + id), price: economy.holidayPrice(id),
  })) : SHOP_ITEMS.filter((item) => (
    item.tab === tab && !["vehicle", "boost", "upgrade", "color", "coin-pack"].includes(item.kind)
  ));
  const ownsAuthored = (item) => holiday ? economy.hasHoliday(item.id) : economy.ownsItem(item.id);
  const buyAuthored = (item) => askBuy(item.name, item.price,
    () => holiday ? economy.buyHoliday(item.id) : economy.buyItem(item));

  const vehTab = tabs.find((x) => x.id === tab && x.medium);
  const tabVehs = vehTab ? vehKeys.filter((k) => vehicleMedium(k) === vehTab.medium) : [];
  const wantedVeh = [picked[tab], deepLink?.veh, Game.state.vehicleKey].find((k) => tabVehs.includes(k)) || tabVehs[0];
  const authoredPick = authoredItems.find((x) => x.id === picked[tab]) || authoredItems[0];

  // ---- el recuadro de la izquierda y su botón ----------------------------------
  const buyButton = (cost, onBuy, owned, ownedLabel = t("shop.owned")) => owned
    ? <span className="shop-state ok">{ownedLabel}</span>
    : <button className="btn gold" disabled={!economy.canAfford(cost)} onClick={onBuy}>{t("shop.buy")} · {price(cost)}</button>;
  const needs = (cost, owned) => !owned && !economy.canAfford(cost)
    ? <span className="shop-hint">{t("shop.needCoins", { n: cost - economy.coins })} <CoinIcon size={12} /></span> : null;
  const cycle = (d) => {
    const i = ownedVehs.indexOf(shopVehicle);
    setShopVehicle(ownedVehs[(i + d + ownedVehs.length) % ownedVehs.length]);
    sfx.play("menu_move");
  };
  const ownedCycler = ownedVehs.length > 1 && <>
    <button className="btn secondary" onClick={() => cycle(-1)} aria-label={t("garage.prev")}>‹</button>
    <span className="shop-cycle">{ownedVehs.indexOf(shopVehicle) + 1}/{ownedVehs.length}</span>
    <button className="btn secondary" onClick={() => cycle(1)} aria-label={t("garage.next")}>›</button>
  </>;

  let stage, action;
  if (vehTab && wantedVeh) {
    const owned = economy.ownsVehicle(wantedVeh), p = VEHICLE_PRICES[wantedVeh];
    stage = <VehiclePreview vehKey={wantedVeh} />;
    action = <>{buyButton(p, () => askBuy(VEHICLES[wantedVeh].name, p, () => economy.buyVehicle(wantedVeh)),
      owned, p ? t("shop.owned") : t("shop.free"))}{needs(p, owned)}</>;
  } else if (holiday && authoredPick) {
    const owned = ownsAuthored(authoredPick);
    stage = <SeasonStage id={authoredPick.id} label={authoredPick.name} />;
    action = <>
      {buyButton(authoredPick.price, () => buyAuthored(authoredPick), owned)}
      <button className="btn secondary" onClick={() => setLibrary(true)}>{t("holiday.workshop")}</button>
    </>;
  } else if (tab === "sport") {
    const { piece, kit } = sport, owned = economy.ownsSport(piece, kit), locked = economy.sportLocked(piece, kit);
    const cost = economy.sportPrice(piece, kit), slotOf = piece === "shirt" ? "jersey" : "shorts";
    const on = economy.holiday.gear[slotOf] === kit && !economy.holiday.gear.suit;
    const wear = (id) => economy.saveGear(sportGear(economy.holiday.gear, piece, id));
    stage = <SportStage piece={piece} kit={kit} label={t("sport." + piece)} />;
    action = owned
      ? <button className={"btn " + (on ? "secondary" : "gold")} onClick={() => { wear(on ? null : kit); sfx.play("menu_select"); }}>
        {t(on ? "sport.takeOff" : "sport.wear")}</button>
      : locked ? <span className="shop-hint">{t("sport.first." + piece)}</span>
        : <>{buyButton(cost, () => askBuy(t("sport." + piece) + " · " + t("sport.kit." + kit), cost,
          () => economy.buySport(piece, kit) && wear(kit)), false)}{needs(cost, false)}</>;
  } else if (tab === "wear") {
    const name = wearName(t, wear), cost = economy.accessoryPrice(wear), on = wearing(player.avatar, wear);
    const put = (yes) => putOn(player, saveProfile, wear, yes).catch(() => false);
    stage = <WearStage player={player} id={wear} label={name} />;
    action = economy.ownsAccessory(wear)
      ? <button className={"btn " + (on ? "secondary" : "gold")} onClick={() => { put(!on); sfx.play("menu_select"); }}>{t(on ? "wear.takeOff" : "wear.putOn")}</button>
      : <>{buyButton(cost, () => askBuy(name, cost, () => economy.buyAccessory(wear) && (put(true), true)), false)}{needs(cost, false)}</>;
  } else if (tab === "packs") {
    stage = <ItemStage title={economy.coins.toLocaleString()}><CoinIcon size={72} /></ItemStage>;
  } else if (!STANDARD_TABS.has(tab) && authoredPick) {
    const owned = ownsAuthored(authoredPick);
    stage = <ItemStage title={authoredPick.name} note={authoredPick.description}>
      <Icon name={authoredPick.config?.icon || "cube"} size={64} /></ItemStage>;
    action = <>{buyButton(authoredPick.price, () => buyAuthored(authoredPick), owned)}{needs(authoredPick.price, owned)}</>;
  } else {
    // mejoras, colores y boosts: el vehículo tuyo al que se le compra
    stage = <VehiclePreview vehKey={shopVehicle} />;
    action = ownedCycler || null;
  }

  // LAS PESTAÑAS SON EL MARCO, LOS PANELES SON EL CONTENIDO. La fila de
  // pestañas está en todos los renders y es el control de la tienda misma; qué
  // PANELES existen y en qué orden se recorren sí es una decisión — y cada uno
  // ya era condicional, escrito como seis `tab === "…" &&` seguidos.
  const SLOTS = {
    tabs: () => <CategoryBar prefix="shop" label={t("shop.title")} active={tab} onChange={setTab}
      tabs={tabs.map(({ id, label }) => ({ id, label: id === "packs"
        ? <><CoinIcon size={13} /> {t("shop.tab.packs")}</>
        : STANDARD_TABS.has(id) ? t(`shop.tab.${id}`) : label }))} />,
    vehicles: () => (
      <div className="shop-tiles">
        {tabVehs.map((k) => {
          const owned = economy.ownsVehicle(k), p = VEHICLE_PRICES[k];
          return (
            <button type="button" key={k} className={"shop-tile" + (k === wantedVeh ? " on" : "") + (owned ? " owned" : "")}
              aria-pressed={k === wantedVeh} onClick={() => pick(k)} data-veh={k}>
              <VehicleSprite vehKey={k} />
              <b>{VEHICLES[k].name}</b>
              <span className="shop-pick-state">
                {owned ? <span className="shop-state ok">{p ? t("shop.owned") : t("shop.free")}</span> : price(p)}
              </span>
            </button>
          );
        })}
      </div>
    ),
    upgrades: () => <Upgrades vehicle={shopVehicle} askBuy={askBuy} />,
    boosts: () => (
      <div className="shop-rows">
        {Object.keys(BOOSTS).map((id) => {
          const b = BOOSTS[id];
          const name = b.editorItem ? b.name : t(`shop.${id}.name`);
          return (
            <div key={id} className="garage-boost">
              <div>
                <b><Icon name={b.icon} size={16} /> {name} <span className="shop-count">×{economy.boostCount(id)}</span></b>
                <small>{b.editorItem ? b.desc : t(`shop.${id}.desc`)}</small>
              </div>
              <button className="btn gold" disabled={!economy.canAfford(b.price)}
                onClick={() => askBuy(name, b.price, () => economy.buyBoost(id))}>
                {t("shop.buy")} · {price(b.price)}
              </button>
            </div>
          );
        })}
      </div>
    ),
    colors: () => <Paints vehicle={shopVehicle} askBuy={askBuy} />,
    sport: () => <SportShelf picked={sport} onPick={(piece, kit) => { setSport({ piece, kit }); sfx.play("menu_move"); }} />,
    wear: () => <WearShelf picked={wear} onPick={(id) => { setWear(id); sfx.play("menu_move"); }} />,
    sync: () => <p className="shop-sync">{economy.owed ? t("account.owed", { n: economy.owed }) : t("account.mine.pending", { n: economy.pending })}</p>,
    packs: () => (
      <div className="shop-rows packs-rows">
        {economy.linked ? <span className="set-desc">{t("shop.packsAccount")}</span> : iap.isNative ? (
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
      <div className={holiday ? "shop-rows season-grid" : "shop-rows"}>
        {authoredItems.map((item) => {
          const owned = ownsAuthored(item);
          return <PickRow key={item.id} on={item.id === authoredPick?.id} onPick={() => pick(item.id)}
            art={holiday ? <span className="season-art"><SeasonArt id={item.id} /></span>
              : <Icon name={item.config?.icon || "cube"} size={26} />}
            name={item.name}
            desc={<>{item.description}{item.config?.appliesTo && <> · Para: {item.config.appliesTo}</>}</>}
            state={owned ? <span className="shop-state ok">{t("shop.owned")}</span> : price(item.price)} />;
        })}
      </div>
    ),
    confirm: () => <PurchaseDialog pending={pending} close={() => setPending(null)} />,
  };
  const ctx = {
    unsynced: economy.linked && (economy.pending > 0 || economy.owed > 0),
    onVehicleTab: !!vehTab,
    onUpgrades: tab === "upgrades",
    onBoosts: tab === "boosts",
    onColors: tab === "colors",
    onPacks: tab === "packs",
    onSport: tab === "sport",
    onWear: tab === "wear",
    hasAuthored: authoredItems.length > 0,
    confirming: !!pending,
  };
  const slot = (region) => <Slots screen={UI_SCREEN.SHOP} region={region} ctx={ctx} slots={SLOTS} />;

  return (
    <>
      <Workshop className="store-page" title={t("shop.title")} back={t("settings.back")} onBack={onBack}
        balance={<div className="coin-pill" aria-label={t("shop.have", { n: economy.coins })}>
          <CoinIcon size={20} /> <b>{economy.coins.toLocaleString()}</b>
        </div>}
        preview={stage}
        action={action}>
        {slot("head")}
        <div key={tab} className="workshop-scroll store-body" id="shop-panel" role="tabpanel" aria-labelledby={"shop-tab-" + tab}>
          {slot("main")}
        </div>
      </Workshop>
      {library && <LanternWorkshop onClose={() => setLibrary(false)} />}
      {slot("modal")}
    </>
  );
}
