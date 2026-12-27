// Churchill coins economy — catalog (pure data) + wallet/ownership ops.
// Everything persists inside state.progress (progress.js localStorage), so
// old saves migrate silently via ensureEconomy(). Catalog growth (future
// vehicles, more colors) = new entries here, no schema changes.
import { products, selectGear, selectLight } from "../avatar/holiday.js";
import { lanternDesign, LANTERN_FORMS, LANTERN_SEALS, LANTERN_KINGS } from "../domain/villaLights.js";
import { state } from "./state.js";
import { saveProgress } from "./progress.js";
import { setWearOwner } from "./profile.js";
import { FREE_VEHICLES, VEHICLES, VEHICLE_PRICES, tintHex } from "./vehicles.js";
import { SKU } from "../domain/shopCatalog.js";
import CATALOG from "../content/economy.json" with { type: "json" };
import FOOTBALL from "../content/football.json" with { type: "json" };

// WHICH VEHICLES ARE FREE AND WHAT THE REST COST BELONG TO THE VEHICLE, not to
// the wallet. They were two hand-kept lists here, so the answer to "does this
// vehicle exist" and the answer to "what does it cost" lived in different files
// and could disagree — a price for a key with no vehicle simply did nothing,
// and a vehicle whose medium had no free entry stranded the player.
// `src/assets/vehicles.json` owns both now; this module re-exports them because
// the shop and the picker have always asked economy for a price.
//
// EVERY MEDIUM STILL NEEDS A FREE ENTRY. The ownership fallback in modes.js
// picks the first free vehicle of the medium a run requires, so a player who
// owns no boat gets the panga on the estero instead of a scooter in the sea.
// `tests/test_vehicles.py` is the gate.
export { FREE_VEHICLES, VEHICLE_PRICES };

// THE CATALOG IS DATA — `src/content/economy.json`. Prices, names, icons, the
// effect ladders, the paint swatches and the IAP product ids all moved there on
// 2026-08-14: they are exactly what a designer expects to change without
// touching the engine, and one of them (a Play Billing product id) is a string
// that has to match a console entry character for character.
//
// What stays here is the WALLET: crediting, spending, ownership, and
// `ensureEconomy`, which is a MIGRATION — it fills in the fields an old
// localStorage save does not have, and getting it wrong loses somebody's coins.
export const COINS_PER_DELIVERY = CATALOG.earn.perDelivery;
export const COINS_PERFECT_BONUS = CATALOG.earn.perfectBonus;
export const COINS_PER_PICKUP = CATALOG.earn.perPickup;

const strip = (obj) => Object.fromEntries(
  Object.entries(obj).filter(([k]) => !k.startsWith("_")));

/** Upgrade lines: `levels` is the EFFECT at each level, index 0 being none. */
export const UPGRADES = strip(CATALOG.upgrades);
/** Las piezas del taller del vehículo (motor, tracción, dirección, frenos), con su tope por categoría. */
export const PARTS = CATALOG.parts;
/** La categoría de un vehículo (1–5): de ella salen cuántos niveles tiene cada pieza y cuánto cuestan. */
export const vehicleTier = (vehicle) => PARTS.tierOf[vehicle] || 1;
/** Cuántos niveles tiene una pieza en este vehículo. */
export const partMax = (vehicle) => PARTS.maxLevels[vehicleTier(vehicle)] || 0;
/** El nivel de una pieza en un vehículo (0 = de fábrica). */
export const partLevel = (progress, vehicle, line) => progress?.vehicleParts?.[vehicle]?.[line] || 0;
/** Lo que multiplica su estadística: 1 + nivel · `perLevel`. */
export const partEffect = (progress, vehicle, line) => 1 + partLevel(progress, vehicle, line) * (PARTS.lines[line]?.perLevel || 0);
const partPrices = {};   // los que haya mandado Tsuru, más nuevos que los de esta versión
/** El precio del nivel `n` (1…) de cualquier pieza en este vehículo. */
export const partPrice = (vehicle, n) => partPrices[vehicle]?.[n - 1] ??
  Math.round(PARTS.priceByTier[vehicleTier(vehicle)] * PARTS.growth ** (n - 1) / 10) * 10;
/** Consumable boosts, armed per run. */
export const BOOSTS = strip(CATALOG.boosts);
/** Cosmetic paint, equipped per vehicle. */
export const COLORS = CATALOG.colors.list;
const catalogColors = new Set(COLORS.map(c => c.id));
// Cada combinación es una compra del vehículo. El catálogo de colores lisos
// se mantiene abierto a las pinturas que añade el editor al arrancar.
const premium = Object.fromEntries(Object.keys(VEHICLES).map(key => [key,
  (CATALOG.colors.premium[key] || []).map(({ inks: [hex, trim, accent], ...d }) => ({ ...d, id: d.id + "_" + key, hex, trim, accent })),
]));
// Los diseños de antes, los mismos para todos: sólo para quien ya los compró.
const retired = Object.fromEntries(Object.keys(VEHICLES).map(key => [key,
  CATALOG.colors.retired.filter(d => d.vehicles[key]).map(d => {
    const [hex, trim, accent] = d.vehicles[key];
    return { id: d.id + "_" + key, name: d.name, price: d.price, pattern: d.id, hex, trim, accent };
  }).filter(d => !premium[key].some(c => c.id === d.id)),
]));
export const premiumPaints = key => [...(premium[key] || []),
  ...(retired[key] || []).filter(c => state.progress?.paintByVehicle?.[key]?.includes(c.id))];
const paintFor = (key, id) => COLORS.find(c => c.id === id) || premiumPaints(key).find(c => c.id === id);
export function stockPaint(key) {
  const hex = tintHex(VEHICLES[key]?.color, 0); // normaliza también #fff
  return COLORS.find(c => c.hex === hex);
}
export function paintPalette(key) {
  const ids = CATALOG.colors.palettes[key];
  const stock = stockPaint(key);
  const p = state.progress;
  // Las partidas previas pueden tener pinturas que ya no se ofrecen en este modelo.
  return COLORS.filter(c => c !== stock && (!ids || ids.includes(c.id) || !catalogColors.has(c.id)
    || p.paintByVehicle[key]?.includes(c.id) || p.paintCredits.includes(c.id)));
}
/** Los accesorios del personaje: `free`, `urtech` (el atuendo del DJ) y `classic` (los de siempre), con su precio. */
export const ACCESSORIES = CATALOG.accessories;
/** Play Billing consumable products. */
export const COIN_PACKS = CATALOG.coinPacks.list;

// ---- persistence shape ------------------------------------------------------
// Called from loadProgress(): fills in economy fields on old saves.
export function ensureEconomy(p) {
  if (!Number.isFinite(p.coins)) p.coins = 0;
  if (!Array.isArray(p.owned) || !p.owned.length) p.owned = [...FREE_VEHICLES];
  for (const v of FREE_VEHICLES) if (!p.owned.includes(v)) p.owned.push(v);
  if (!p.upgrades || typeof p.upgrades !== "object") p.upgrades = {};
  if (!p.vehicleUpgrades || typeof p.vehicleUpgrades !== "object") p.vehicleUpgrades = {};
  if (!p.vehicleParts || typeof p.vehicleParts !== "object") p.vehicleParts = {};
  if (!p.boosts || typeof p.boosts !== "object") p.boosts = {};
  // los pases gratis de la feria (qué juegos quedan) y qué regalos ya se entregaron en este aparato
  if (!Array.isArray(p.ridePasses)) p.ridePasses = [];
  if (!Array.isArray(p.gifts)) p.gifts = [];
  if (!p.colors || typeof p.colors !== "object") p.colors = {};
  if (!Array.isArray(p.ownedColors)) p.ownedColors = [];
  // Las pinturas viejas quedan donde estaban aplicadas. Las demás se asignan una vez sin cobrar.
  if (!p.paintByVehicle) {
    p.paintByVehicle = {};
    for (const [vehicle, id] of Object.entries(p.colors)) {
      if (VEHICLES[vehicle] && p.ownedColors.includes(id)) p.paintByVehicle[vehicle] = [id];
    }
    p.paintCredits = p.ownedColors.filter(id => !Object.values(p.colors).includes(id));
  }
  p.paintCredits ??= [];
  p.holiday ??= {};
  if (!Array.isArray(p.holiday.lanterns)) p.holiday.lanterns = [];
  // los faroles guardados pasan a la forma, el sello y las tintas de los regalos de los Reyes (`villaLights.js`)
  for (const kit of p.holiday.lanterns) {
    if (kit.ready) Object.assign(kit, lanternDesign(kit));
    if (kit.draft) kit.draft = { ...lanternDesign(kit.draft), id: kit.id };
  }
  selectGear(p.holiday, p.holiday.gear || {});
  if (!Array.isArray(p.ownedItems)) p.ownedItems = [];
  return p;
}

// Los niveles globales de las partidas anteriores siguen cubriendo toda la flota.
export function vehicleLevel(progress, vehicle, line) {
  return Math.max(progress?.upgrades?.[line] || 0, progress?.vehicleUpgrades?.[vehicle]?.[line] || 0);
}

// la cuenta de quien entró (`passAccount.js`), y el pase que el servidor acaba de gastar y todavía no se sube a nada
let account = null, ticket = null;
// LA BILLETERA DE LA CUENTA (`accountWallet.js`): con ella, cada cosa que cambia aquí se anota también en su cola. Sin ella, todo queda en el aparato.
let wallet = null;
const listeners = new Set();
function emit() { saveProgress(); for (const fn of listeners) fn(); }

/** PRECIOS MÁS NUEVOS QUE LOS DE ESTA VERSIÓN: los manda Tsuru, para que un APK viejo muestre lo que de verdad se cobra. */
export function applyCatalog(items) {
  for (const { sku, price, prices } of items) {
    const [kind, a, b] = sku.split(":");
    if (kind === "vehicle" && a in VEHICLE_PRICES) VEHICLE_PRICES[a] = price;
    else if (kind === "upgrade" && UPGRADES[a]) UPGRADES[a].prices = prices;
    else if (kind === "part") partPrices[b] = prices;
    else if (kind === "boost" && BOOSTS[a]) BOOSTS[a].price = price;
    else if (kind === "paint") { const c = COLORS.find((x) => x.id === b) || [...(premium[a] || []), ...(retired[a] || [])].find((x) => x.id === b); if (c) c.price = price; }
    else if (kind === "item") {
      const [group, id, kit] = a.split("-");
      if (group === "acc") for (const shelf of [ACCESSORIES.urtech, ACCESSORIES.classic]) { if (id in shelf) shelf[id] = price; }
      if (group === "villa" && id in products) products[id] = price;
      if (group === "kit" && FOOTBALL.shop[id]) FOOTBALL.shop[id][kit ? "design" : "price"] = price;
    }
  }
}

export const economy = {
  /** Entró con su cuenta: desde aquí manda su billetera. `null` al salir. */
  linkWallet(next) { wallet?.close(); wallet = next; if (wallet) { wallet.show(); } else emit(); },
  get linked() { return !!wallet; },
  /** Lo que falta por mandar, y lo que se debe por haber gastado las mismas monedas en dos lados. */
  get pending() { return wallet?.pending || 0; },
  get owed() { return wallet?.owed || 0; },
  /** Avisa a quien escucha que algo cambió desde afuera. */
  refresh() { emit(); },
  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },

  get coins() { return state.progress?.coins || 0; },
  /** `reason`: de dónde salieron (`economy.json → earn.limits.each`); la cuenta sólo suma las que conoce. */
  addCoins(n, reason) {
    const coins = Math.round(n);
    // con cuenta, primero se paga lo que se debía
    if (wallet && coins > 0) { wallet.earn(coins, reason); if (wallet.owed || !state.progress.coins) { wallet.show(); return; } }
    state.progress.coins = Math.max(0, (state.progress.coins || 0) + coins);
    emit();
  },
  canAfford(n) { return this.coins >= n; },
  /** Monedas que no compran un artículo (una vuelta en un juego). */
  spend(n, reason = "ride") {
    if (!this.pay(n)) return false;
    wallet?.spend(n, reason);
    emit();
    return true;
  },
  pay(n) {
    if (!this.canAfford(n)) return false;
    state.progress.coins -= n;
    emit();
    return true;
  },

  // --- los pases gratis de la feria ---
  hasRidePass(id) { return ticket === id || (account || state.progress).ridePasses.includes(id); },
  get ridePasses() { return (account || state.progress).ridePasses.length; },
  /** Entró con su cuenta: lo que este aparato había reclamado pasa a ella (una sola vez; lo ya gastado no vuelve) y desde ahí manda ella. */
  async linkPasses(remote, links, rides, here = () => true) {
    await remote.load();
    const mine = state.progress.ridePasses;
    for (const id of state.progress.gifts) if (links[id]?.gift?.ridePasses && !remote.gifts.includes(id)) await remote.claim(id, rides.filter((r) => !mine.includes(r)));
    state.progress.ridePasses = [];
    if (!here()) { emit(); return; }
    account = { get ridePasses() { return remote.passes; }, use: remote.use, claim: remote.claim }; ticket = null;
    emit();
  },
  /** Salió de la cuenta: sus pases se quedan en ella. */
  unlinkPasses() { if (account) { account = ticket = null; emit(); } },
  /** Antes de montarse: con cuenta, el servidor gasta el pase. false si ya no lo tenía; sin cuenta o sin pase, no hay nada que pedir. */
  async redeem(id) {
    if (!account || ticket === id || !account.ridePasses.includes(id)) return true;
    const ok = await account.use(id);
    if (ok) ticket = id;
    emit();
    return ok;
  },
  // --- la vuelta gratis del carrusel de la villa: siempre en el progreso del aparato (la cuenta sólo guarda los de la feria) ---
  get carouselPass() { return !!state.progress.carouselPass; },
  payCarousel(price) {
    if (!this.carouselPass) return this.spend(price);
    state.progress.carouselPass = false;
    wallet?.use(SKU.pass("villa-carousel"));
    emit();
    return true;
  },
  /** Lo que cuesta montarse ahora: nada con un pase de ese juego. */
  canRide(id, price) { return this.hasRidePass(id) || this.canAfford(price); },
  payRide(id, price) {
    if (!this.hasRidePass(id)) return this.spend(price);
    if (account) { if (ticket !== id) return false; ticket = null; emit(); return true; }
    state.progress.ridePasses = state.progress.ridePasses.filter((x) => x !== id);
    wallet?.use(SKU.pass(id));
    emit();
    return true;
  },
  /** El regalo de un enlace o de un código escrito. Devuelve LO QUE SE RECIBIÓ, por clase, o null si ya se había canjeado. Con
   *  cuenta, los pases los da el servidor, una vez por cuenta; sin ella, una vez por aparato. */
  async claimLaunch(id, gift = {}, rides = []) {
    if (wallet) {
      const got = await wallet.redeem(id).catch(() => { throw new Error("feria.passes.unavailable"); });
      return got && { ...gift, ...(gift.ridePasses && { ridePasses: rides.length }) };
    }
    if (account && gift.ridePasses) {
      const granted = await account.claim(id);
      this.claimGift(id, granted ? { ...gift, ridePasses: false } : {});
      if (!granted) return null;
    } else if (!this.claimGift(id, gift, rides)) return null;
    return { ...gift, ...(gift.ridePasses && { ridePasses: rides.length }) };
  },
  /** Un regalo, una vez por aparato: el de un enlace (`app/launch.js`: un pase por cada juego de `rides`) o un hallazgo (`coins`). */
  claimGift(id, { ridePasses, carouselPass, coins, accessories = [] } = {}, rides = []) {
    if (state.progress.gifts.includes(id)) return false;
    state.progress.gifts.push(id);
    wallet?.gift(id, coins);
    if (coins) state.progress.coins += coins;
    state.progress.ownedItems = [...new Set([...(state.progress.ownedItems || []), ...accessories.map((a) => "acc-" + a)])];
    if (carouselPass) state.progress.carouselPass = true;
    if (ridePasses) state.progress.ridePasses = [...new Set([...state.progress.ridePasses, ...rides])];
    emit();
    return true;
  },

  // --- vehicles ---
  ownsVehicle(key) { return state.progress.owned.includes(key); },
  vehiclePrice(key) { return VEHICLE_PRICES[key] ?? 0; },
  buyVehicle(key) {
    if (this.ownsVehicle(key) || !VEHICLES[key]) return false;
    const price = this.vehiclePrice(key);
    if (!this.pay(price)) return false;
    state.progress.owned.push(key);
    wallet?.buy(SKU.vehicle(key), price, { catalog: wallet.catalog });
    emit();
    return true;
  },

  // --- upgrades (permanent, leveled) ---
  upgradeLevel(line, vehicle = state.vehicleKey) { return vehicleLevel(state.progress, vehicle, line); },
  upgradeEffect(line, vehicle = state.vehicleKey) {
    const u = UPGRADES[line];
    return u ? u.levels[Math.min(this.upgradeLevel(line, vehicle), u.levels.length - 1)] : 1;
  },
  nextUpgradePrice(line, vehicle = state.vehicleKey) {
    const u = UPGRADES[line], lv = this.upgradeLevel(line, vehicle);
    return u && lv < u.prices.length ? u.prices[lv] : null;
  },
  buyUpgrade(line, vehicle = state.vehicleKey, quote = this.nextUpgradePrice(line, vehicle)) {
    const price = this.nextUpgradePrice(line, vehicle);
    const target = UPGRADES[line]?.appliesTo;
    if (!this.ownsVehicle(vehicle) || (target && target !== "all" && target !== vehicle)
        || !Number.isFinite(price) || price < 0 || price !== quote || !this.canAfford(price)) return false;
    const levels = state.progress.vehicleUpgrades[vehicle] ??= {};
    levels[line] = this.upgradeLevel(line, vehicle) + 1;
    wallet?.buy(SKU.upgrade(line, vehicle), price, { level: levels[line], catalog: wallet.catalog });
    state.progress.coins -= price;
    emit();
    return true;
  },

  // --- el taller del vehículo: piezas por vehículo, con tope por categoría ---
  partLevel(line, vehicle = state.vehicleKey) { return partLevel(state.progress, vehicle, line); },
  partMax(vehicle = state.vehicleKey) { return partMax(vehicle); },
  partEffect(line, vehicle = state.vehicleKey) { return partEffect(state.progress, vehicle, line); },
  nextPartPrice(line, vehicle = state.vehicleKey) {
    const lv = this.partLevel(line, vehicle);
    return PARTS.lines[line] && lv < partMax(vehicle) ? partPrice(vehicle, lv + 1) : null;
  },
  buyPart(line, vehicle = state.vehicleKey, quote = this.nextPartPrice(line, vehicle)) {
    const price = this.nextPartPrice(line, vehicle);
    if (!this.ownsVehicle(vehicle) || price == null || price !== quote || !this.canAfford(price)) return false;
    const levels = state.progress.vehicleParts[vehicle] ??= {};
    levels[line] = this.partLevel(line, vehicle) + 1;
    wallet?.buy(SKU.part(line, vehicle), price, { level: levels[line], catalog: wallet.catalog });
    state.progress.coins -= price;
    emit();
    return true;
  },

  // --- consumable boosts ---
  boostCount(id) { return state.progress.boosts[id] || 0; },
  buyBoost(id) {
    const b = BOOSTS[id];
    if (!b || !this.pay(b.price)) return false;
    state.progress.boosts[id] = this.boostCount(id) + 1;
    wallet?.buy(SKU.boost(id), b.price, { many: true, catalog: wallet.catalog });
    emit();
    return true;
  },
  useBoost(id) {
    if (this.boostCount(id) <= 0) return false;
    state.progress.boosts[id] -= 1;
    wallet?.use(SKU.boost(id));
    emit();
    return true;
  },

  ownsColor(vehicle, id) {
    return !!id && (stockPaint(vehicle)?.id === id || !!state.progress.paintByVehicle[vehicle]?.includes(id));
  },
  paintPrice(id, vehicle) {
    const paint = paintFor(vehicle, id);
    if (!paint) return undefined;
    return this.ownsColor(vehicle, id) || state.progress.paintCredits.includes(id) ? 0 : paint.price;
  },
  buyColor(vehicle, id) {
    const price = this.paintPrice(id, vehicle);
    if (!VEHICLES[vehicle] || !this.ownsVehicle(vehicle) || !Number.isFinite(price)
        || this.ownsColor(vehicle, id) || !this.canAfford(price)) return false;
    if (!premiumPaints(vehicle).some(c => c.id === id) && !paintPalette(vehicle).some(c => c.id === id)) return false;
    state.progress.coins -= price;
    wallet?.buy(SKU.paint(vehicle, id), price, { catalog: wallet.catalog, takes: state.progress.paintCredits.includes(id) ? [SKU.paintCredit(id)] : [] });
    state.progress.paintCredits = state.progress.paintCredits.filter(c => c !== id);
    (state.progress.paintByVehicle[vehicle] ??= []).push(id);
    emit();
    return true;
  },
  equippedColor(vehKey) {
    const id = state.progress.colors[vehKey];
    return paintFor(vehKey, id) || stockPaint(vehKey) || null;
  },
  equipColor(vehKey, colorId) {
    if (!VEHICLES[vehKey] || (colorId && (!paintFor(vehKey, colorId) || !this.ownsColor(vehKey, colorId)))) return false;
    if (colorId && colorId !== stockPaint(vehKey)?.id) state.progress.colors[vehKey] = colorId;
    else delete state.progress.colors[vehKey]; // back to stock paint
    wallet?.dressed();
    emit();
    return true;
  },

  get holiday() { return state.progress?.holiday ?? { gear: {}, lanterns: [] }; },
  hasHoliday(id) { return !!state.progress?.ownedItems?.includes("villa-" + id); },
  holidayPrice(id) {
    const credit = id === "uniform" ? ["bandHat", "drum"].reduce((n, part) =>
      n + (this.hasHoliday(part) ? products[part] : 0), 0) : 0;
    return products[id] - credit;
  },
  buyHoliday(id) {
    if (!Object.hasOwn(products, id) || this.hasHoliday(id)) return false;
    const price = this.holidayPrice(id);
    if (!this.canAfford(price)) return false;
    state.progress.coins -= price;
    wallet?.buy(SKU.item("villa-" + id), price, { catalog: wallet.catalog, many: id === "lantern", gives: id === "uniform" ? ["bandHat", "drum"].map((part) => SKU.item("villa-" + part)) : [] });
    if (id === "lantern") {
      this.holiday.lanterns.push({
        id: this.holiday.lanterns.length + 1, ready: false, created: Date.now(), season: "navidad-mora-2026",
      });
    } else {
      for (const part of id === "uniform" ? [id, "bandHat", "drum"] : [id]) {
        if (!this.hasHoliday(part)) state.progress.ownedItems.push("villa-" + part);
      }
    }
    emit();
    return true;
  },
  draftLantern(id, design) {
    const kit = this.holiday.lanterns.find(l => l.id === id);
    if (!kit) return false;
    if (design) kit.draft = { ...design, id };
    else delete kit.draft;
    saveProgress();
    return true;
  },
  saveLantern(design, equip = true) {
    if (design) {
      const kit = this.holiday.lanterns.find(l => l.id === design.id);
      if (!kit || !LANTERN_FORMS.includes(design.shape) || !LANTERN_SEALS.includes(design.motif)
          || !LANTERN_KINGS.includes(design.king)
          || !Number.isFinite(design.power) || design.power < 0.4 || design.power > 1.6) return false;
      Object.assign(kit, { ...lanternDesign(design), name: String(design.name || "").trim().slice(0, 32), version: 3, ready: true });
      delete kit.draft;
    }
    if (equip) selectLight(this.holiday, design?.id ?? null);
    emit();
    return true;
  },
  /** EL FAROL DEL VEHÍCULO: cuelga de un gancho atrás (`villa.js → hangLantern`). Uno de los tuyos ya armados, o ninguno. */
  vehicleLantern() {
    const h = this.holiday;
    return h.lanterns.find((l) => l.ready && l.id === h.vehicleLantern) || null;
  },
  hangOnVehicle(id) {
    if (id != null && !this.holiday.lanterns.some((l) => l.ready && l.id === id)) return false;
    this.holiday.vehicleLantern = id ?? null;
    emit();
    return true;
  },
  // --- la ropa de fútbol (`football.json → shop`): `piece` es "shirt" o "shorts" ---
  ownsSport(piece, kit) {
    const own = state.progress?.ownedItems;
    return !!own?.includes(`kit-${piece}`) && (kit === FOOTBALL.shop.default || own.includes(`kit-${piece}-${kit}`));
  },
  /** Lo que cuesta un diseño: el de la casa es la prenda misma; los demás, un diseño para la prenda que ya tenés. */
  sportPrice(piece, kit) { return kit === FOOTBALL.shop.default ? FOOTBALL.shop[piece].price : FOOTBALL.shop[piece].design; },
  /** Los otros diseños piden la prenda primero. */
  sportLocked(piece, kit) { return kit !== FOOTBALL.shop.default && !this.ownsSport(piece, FOOTBALL.shop.default); },
  buySport(piece, kit) {
    if (!FOOTBALL.shop[piece]?.price || !FOOTBALL.shop.designs.includes(kit) || this.ownsSport(piece, kit)
      || this.sportLocked(piece, kit)) return false;
    const price = this.sportPrice(piece, kit);
    if (!this.canAfford(price)) return false;
    state.progress.coins -= price;
    const id = kit === FOOTBALL.shop.default ? `kit-${piece}` : `kit-${piece}-${kit}`;
    state.progress.ownedItems.push(id);
    wallet?.buy(SKU.item(id), price, { catalog: wallet.catalog });
    emit();
    return true;
  },
  // --- los accesorios (`economy.json → accessories`): los de DJ Urtech y los de siempre ---
  accessoryPrice(id) { return ACCESSORIES.urtech[id] ?? ACCESSORIES.classic[id] ?? 0; },
  ownsAccessory(id) { return !this.accessoryPrice(id) || !!state.progress?.ownedItems?.includes("acc-" + id); },
  buyAccessory(id) {
    const price = this.accessoryPrice(id);
    if (this.ownsAccessory(id) || !this.canAfford(price)) return false;
    state.progress.coins -= price;
    state.progress.ownedItems.push("acc-" + id);
    wallet?.buy(SKU.item("acc-" + id), price, { catalog: wallet.catalog });
    emit();
    return true;
  },
  /** Lo que un personaje ya llevaba puesto antes de que se vendiera sigue siendo suyo. */
  keepWorn(avatar) {
    if (wallet) return;   // con cuenta, lo que se llevaba puesto pasa una sola vez, al importar la partida
    const had = (avatar?.accessories || []).filter((a) => !this.ownsAccessory(a.id)).map((a) => "acc-" + a.id);
    if (had.length) { state.progress.ownedItems.push(...had); emit(); }
  },
  saveGear(gear) {
    if (Object.keys(ACCESSORIES.urtech).some((id) => gear[id] && !this.ownsAccessory(id))) return false;
    if (gear.jersey && !this.ownsSport("shirt", gear.jersey) || gear.shorts && !this.ownsSport("shorts", gear.shorts)) return false;
    if (gear.suit && !this.hasHoliday("uniform") || gear.hat && !this.hasHoliday(gear.hat)
      || gear.drum && !this.hasHoliday("drum") || gear.cane && !this.hasHoliday("cane")
      || gear.staff && !this.hasHoliday("staff")) return false;
    selectGear(this.holiday, gear);
    wallet?.dressed();
    emit();
    return true;
  },

  // --- editor-authored generic parts/cosmetics ---
  ownsItem(id) { return state.progress.ownedItems.includes(id); },
  buyItem(item) {
    if (!item?.id || this.ownsItem(item.id) || !this.spend(Number(item.price) || 0, "item")) return false;
    state.progress.ownedItems.push(item.id);
    emit();
    return true;
  },
};
setWearOwner((id) => economy.ownsAccessory(id));
