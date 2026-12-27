// EL CATÁLOGO DE LA TIENDA COMO UNA SOLA LISTA — cada cosa que se compra con Churchill monedas, con su precio, lo que pide antes y sus
// fechas. Los precios se siguen editando donde siempre (`economy.json`, `vehicles.json`, `football.json`); esto sólo los junta para la
// cuenta de Tsuru, donde se guardan el saldo y lo comprado. `tools/export-shop.mjs` la escribe y `tools/test-shop.mjs` la compara con el juego.
//
// UN ARTÍCULO: { sku, tab, name, price | prices (uno por nivel) } y, si hace falta: `needs` (lo que hay que tener antes), `off` (lo que se
// descuenta por cada cosa que ya tengás), `gives` (lo que trae además), `free` (con este otro ya pagado no se cobra), `many` (se gasta o se
// repite), `hidden` (no se ofrece, pero vale si ya es tuyo), `from`/`to` (la temporada). Sin DOM: también corre en Node.
import ECONOMY from "../content/economy.json" with { type: "json" };
import FOOTBALL from "../content/football.json" with { type: "json" };
import PROGRESSION from "../content/progression.json" with { type: "json" };
import { FREE_VEHICLES, VEHICLES, VEHICLE_PRICES, tintHex, vehicleMedium } from "../game/vehicles.js";

const keys = (o) => Object.keys(o).filter((k) => !k.startsWith("_"));
/** Los nombres de las cosas, los mismos en el juego, en la cola y en Tsuru. */
export const SKU = {
  vehicle: (v) => `vehicle:${v}`, upgrade: (line, v) => `upgrade:${line}:${v}`, part: (line, v) => `part:${line}:${v}`,
  boost: (id) => `boost:${id}`, paint: (v, id) => `paint:${v}:${id}`, paintCredit: (id) => `paint-credit:${id}`,
  item: (id) => `item:${id}`, pass: (ride) => `pass:${ride}`,
};
export const CAROUSEL_PASS = SKU.pass("villa-carousel");

/** Las pinturas de un vehículo: { id, name, price, inks, hidden }. */
function paintsOf(v) {
  const C = ECONOMY.colors, stock = tintHex(VEHICLES[v].color, 0), shown = C.palettes[v], seen = new Set(), out = [];
  const add = (p) => { if (!seen.has(p.id)) { seen.add(p.id); out.push(p); } };
  for (const p of C.premium[v] || []) add({ id: `${p.id}_${v}`, name: p.name, price: p.price, pattern: p.pattern, inks: p.inks });
  // el color de fábrica no se vende; los que ya no se ofrecen en este modelo siguen valiendo para quien los tiene
  for (const c of C.list) if (c.hex !== stock) add({ id: c.id, name: c.name, price: c.price, inks: [c.hex], plain: true, hidden: !!shown && !shown.includes(c.id) });
  for (const p of C.retired) if (p.vehicles[v]) add({ id: `${p.id}_${v}`, name: p.name, price: p.price, pattern: p.id, inks: p.vehicles[v], hidden: true });
  return out;
}

/** `text(clave)`: { es, en } de un texto del juego; `season`: { startsAt, endsAt } de la villa. */
export function shopCatalog(text, season) {
  const items = [], same = (s) => ({ es: s, en: s }), P = ECONOMY.parts, water = PROGRESSION.water.open;
  const both = (a, b) => ({ es: `${a.es} · ${b.es}`, en: `${a.en} · ${b.en}` });
  const put = (sku, tab, name, rest) => items.push(Object.fromEntries(Object.entries({ sku, tab, name, ...rest }).filter(([, x]) => x !== undefined && x !== false)));
  for (const v of keys(VEHICLES)) {
    // las lanchas esperan a que se abra el estero
    const hidden = vehicleMedium(v) === "water" && !water, needs = [SKU.vehicle(v)], name = same(VEHICLES[v].name);
    put(SKU.vehicle(v), "vehicles", name, { price: FREE_VEHICLES.includes(v) ? 0 : VEHICLE_PRICES[v], vehicle: v, hidden });
    for (const line of keys(ECONOMY.upgrades)) {
      const u = ECONOMY.upgrades[line]; if (u.appliesTo && u.appliesTo !== "all" && u.appliesTo !== v) continue;
      put(SKU.upgrade(line, v), "upgrades", text(`shop.${line}.name`), { prices: u.prices, vehicle: v, needs, hidden });
    }
    const tier = P.tierOf[v] || 1;
    for (const line of keys(P.lines)) put(SKU.part(line, v), "upgrades", text(`part.${line}.name`), {
      prices: Array.from({ length: P.maxLevels[tier] || 0 }, (_, n) => Math.round(P.priceByTier[tier] * P.growth ** n / 10) * 10), vehicle: v, needs, hidden,
    });
    for (const p of paintsOf(v)) put(SKU.paint(v, p.id), "paints", same(p.name), {
      price: p.price, vehicle: v, needs, inks: p.inks, pattern: p.pattern, free: p.plain && SKU.paintCredit(p.id), hidden: hidden || p.hidden,
    });
  }
  for (const id of keys(ECONOMY.boosts)) put(SKU.boost(id), "boosts", text(`shop.${id}.name`), { price: ECONOMY.boosts[id].price, many: true });
  const A = ECONOMY.accessories;
  for (const [id, price] of [...A.free.map((id) => [id, 0]), ...Object.entries(A.classic)]) put(SKU.item("acc-" + id), "accessories", text(`avatar.item.accessory.${id}`), { price, avatar: { accessory: id } });
  for (const [id, price] of Object.entries(A.urtech)) put(SKU.item("acc-" + id), "accessories", text(`wear.${id}`), { price, gear: { [id]: true } });
  const F = FOOTBALL.shop;
  for (const [piece, slot] of [["shirt", "jersey"], ["shorts", "shorts"]]) for (const kit of [F.default, ...F.designs.filter((k) => k !== F.default)]) {
    const first = kit === F.default;
    put(SKU.item(first ? `kit-${piece}` : `kit-${piece}-${kit}`), "sport", both(text(`sport.${piece}`), text(`sport.kit.${kit}`)), {
      price: first ? F[piece].price : F[piece].design, needs: first ? undefined : [SKU.item(`kit-${piece}`)], gear: { [slot]: kit },
    });
  }
  const V = ECONOMY.villa, gear = { uniform: { suit: true }, bandHat: { hat: "bandHat" }, drum: { drum: true }, santa: { hat: "santa" }, cane: { cane: true }, staff: { staff: true } };
  for (const id of keys(V.prices)) {
    const parts = V.parts[id]?.map((p) => SKU.item("villa-" + p));
    put(SKU.item("villa-" + id), "season", text("holiday." + id), {
      price: V.prices[id], many: id === "lantern", gives: parts, off: parts && Object.fromEntries(V.parts[id].map((p) => [SKU.item("villa-" + p), V.prices[p]])),
      gear: gear[id], from: season.startsAt, to: season.endsAt,
    });
  }
  return items;
}

/** Los regalos de los códigos, con lo que entrega cada uno. `rides`: los juegos de la feria. */
export function giftCatalog(rides, links = PROGRESSION.launch.links) {
  return keys(links).filter((id) => links[id].gift).map((id) => {
    const g = links[id].gift, gives = [...(g.ridePasses ? rides.map(SKU.pass) : []), ...(g.carouselPass ? [CAROUSEL_PASS] : []), ...(g.accessories || []).map((a) => SKU.item("acc-" + a))];
    return { id, ...(g.coins && { coins: g.coins }), ...(gives.length && { gives }) };
  });
}
