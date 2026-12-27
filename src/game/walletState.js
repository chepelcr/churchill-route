// EL PROGRESO DEL JUEGO Y LO GUARDADO EN TSURU son la misma información con dos formas: `progress` (lo que lee el juego) y un
// inventario { sku: cantidad } (lo que guarda la cuenta). Aquí se pasa de una a la otra. Puro.
import { FREE_VEHICLES, VEHICLES } from "./vehicles.js";
import { CAROUSEL_PASS, SKU } from "../domain/shopCatalog.js";

const LANTERN = SKU.item("villa-lantern"), OURS = /^(acc|kit|villa)-/;
const split = (sku) => sku.split(":");

/** Una partida del aparato, como inventario. */
export function inventoryOf(p) {
  const out = {}, put = (sku, n = 1) => { if (n > 0) out[sku] = Math.max(out[sku] || 0, n); };
  for (const v of p.owned || []) if (VEHICLES[v] && !FREE_VEHICLES.includes(v)) put(SKU.vehicle(v));
  // las mejoras generales de las partidas viejas cubren toda la flota
  for (const [line, n] of Object.entries(p.upgrades || {})) for (const v of Object.keys(VEHICLES)) put(SKU.upgrade(line, v), n);
  for (const [v, lines] of Object.entries(p.vehicleUpgrades || {})) for (const [line, n] of Object.entries(lines)) put(SKU.upgrade(line, v), n);
  for (const [v, lines] of Object.entries(p.vehicleParts || {})) for (const [line, n] of Object.entries(lines)) put(SKU.part(line, v), n);
  for (const [id, n] of Object.entries(p.boosts || {})) put(SKU.boost(id), n);
  for (const [v, ids] of Object.entries(p.paintByVehicle || {})) for (const id of ids) put(SKU.paint(v, id));
  for (const id of p.paintCredits || []) put(SKU.paintCredit(id));
  for (const id of p.ownedItems || []) if (OURS.test(id)) put(SKU.item(id));
  for (const id of p.ridePasses || []) put(SKU.pass(id));
  if (p.carouselPass) put(CAROUSEL_PASS);
  put(LANTERN, p.holiday?.lanterns?.length || 0);
  return out;
}

/** Lo que se manda al llevar una partida a la cuenta. */
export const importOf = (p, id) => ({ id, coins: Math.max(0, Math.round(p.coins || 0)), inventory: inventoryOf(p), gifts: [...(p.gifts || [])] });

/** Pone en `p` lo que dice la cuenta. Los niveles ganados, los récords y el diseño de los faroles son de `p` y no se tocan. */
export function applyShown(p, { coins, inventory, gifts }, kit = (id) => ({ id, ready: false })) {
  Object.assign(p, {
    coins, owned: [...FREE_VEHICLES], upgrades: {}, vehicleUpgrades: {}, vehicleParts: {}, boosts: {}, paintByVehicle: {}, paintCredits: [],
    ownedItems: (p.ownedItems || []).filter((id) => !OURS.test(id)), ridePasses: [], carouselPass: false, gifts: [...gifts],
  });
  for (const [sku, n] of Object.entries(inventory)) {
    const [kind, a, b] = split(sku);
    if (kind === "vehicle") { if (!p.owned.includes(a)) p.owned.push(a); }
    else if (kind === "upgrade") (p.vehicleUpgrades[b] ??= {})[a] = n;
    else if (kind === "part") (p.vehicleParts[b] ??= {})[a] = n;
    else if (kind === "boost") p.boosts[a] = n;
    else if (kind === "paint") (p.paintByVehicle[a] ??= []).push(b);
    else if (kind === "paint-credit") p.paintCredits.push(a);
    else if (sku === CAROUSEL_PASS) p.carouselPass = true;
    else if (kind === "pass") p.ridePasses.push(a);
    else if (kind === "item" && sku !== LANTERN) p.ownedItems.push(a);
  }
  // un farol comprado en otro lado llega sin armar
  const kits = (p.holiday ??= {}).lanterns ??= [];
  while (kits.length < (inventory[LANTERN] || 0)) kits.push(kit(Math.max(0, ...kits.map((k) => k.id)) + 1));
  return p;
}

/** Lo que lleva puesto, para guardarlo en la cuenta; y de vuelta. Un farol se lleva sólo en el juego. */
export const equippedOf = (p) => ({ colors: { ...p.colors }, gear: Object.fromEntries(Object.entries(p.holiday?.gear || {}).filter(([, v]) => v)) });
export function applyEquipped(p, equipped = {}) {
  p.colors = { ...equipped.colors };
  (p.holiday ??= {}).gear = { ...equipped.gear };
}
