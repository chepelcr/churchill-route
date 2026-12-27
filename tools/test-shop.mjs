// LO QUE COBRA TSURU ES LO QUE MUESTRA EL JUEGO: cada artículo del catálogo exportado contra `economy.js`, y cada compra del juego contra
// la cola de la cuenta.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import { build, written } from "./export-shop.mjs";

let vite, E, state, V;
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true, include: [] } });
  E = await vite.ssrLoadModule("/src/game/economy.js"); ({ state } = await vite.ssrLoadModule("/src/game/state.js")); V = await vite.ssrLoadModule("/src/game/vehicles.js");
});
after(() => vite.close());
const fresh = (more = {}) => { state.progress = E.ensureEconomy({ coins: 1e9, owned: Object.keys(V.VEHICLES), ...more }); };
/** Una billetera de mentira que sólo anota. */
const spy = () => { const log = []; const note = (k) => (...a) => { log.push([k, ...a]); }; return { log, catalog: 1, pending: 0, owed: 0, show() {}, close() {}, dressed: note("dressed"), earn: note("earn"), spend: note("spend"), buy: note("buy"), use: note("use"), gift: note("gift") }; };
/** El precio de un artículo según el juego (el del nivel `n`), y su compra. */
function shop({ sku }, n = 0) {
  const [kind, a, b] = sku.split(":"), e = E.economy;
  if (kind === "vehicle") return [E.VEHICLE_PRICES[a] ?? 0, () => e.buyVehicle(a)];
  if (kind === "upgrade") return [E.UPGRADES[a].prices[n], () => e.buyUpgrade(a, b)];
  if (kind === "part") return [E.partPrice(b, n + 1), () => e.buyPart(a, b)];
  if (kind === "boost") return [E.BOOSTS[a].price, () => e.buyBoost(a)];
  if (kind === "paint") return [e.paintPrice(b, a), () => e.buyColor(a, b)];
  const [group, id, kit] = a.split("-");
  if (group === "acc") return [e.accessoryPrice(id), () => e.buyAccessory(id)];
  if (group === "villa") return [e.holidayPrice(id), () => e.buyHoliday(id)];
  return [e.sportPrice(id, kit || "puntarenas"), () => e.buySport(id, kit || "puntarenas")];
}
test("lo exportado está al día", () => assert.equal(written().catalog.digest, build().digest));
test("cada precio del juego es el del catálogo, en todos los niveles", () => {
  fresh();
  for (const item of build().items) {
    if (item.hidden && item.tab === "paints") continue;           // los que ya no se ofrecen
    for (const [n, price] of (item.prices || [item.price]).entries()) assert.equal(shop(item, n)[0], price, `${item.sku} ${n}`);
  }
});
test("cada compra se anota con su sku, su precio y lo que trae", () => {
  for (const item of build().items) {
    if (item.hidden || item.price === 0) continue;
    fresh(item.tab === "vehicles" ? { owned: [] } : { ownedItems: (item.needs || []).filter((x) => x.startsWith("item:")).map((x) => x.slice(5)) });
    const w = spy(); E.economy.linkWallet(w); const before = state.progress.coins;
    assert.ok(shop(item)[1](), item.sku);
    const [kind, sku, paid, more] = w.log[0]; assert.equal(w.log.length, 1);
    assert.deepEqual([kind, sku, paid, more.gives || []], ["buy", item.sku, item.prices?.[0] ?? item.price, item.gives || []]); assert.equal(before - state.progress.coins, paid); assert.equal(!!more.many, !!item.many, item.sku);
    if (item.prices) assert.equal(more.level, 1);
  }
  E.economy.linkWallet(null);
});
test("ganar, montarse, gastar un pase y lo encontrado también se anotan, una vez", () => {
  fresh({ coins: 100, ridePasses: ["tuca"], carouselPass: true, boosts: { icepack: 1 } }); const w = spy(); E.economy.linkWallet(w); const e = E.economy;
  e.addCoins(50, "delivery"); e.payRide("tuca", 25); e.payRide("tuca", 25); e.payCarousel(15); e.useBoost("icepack"); e.claimGift("isle-relic", { coins: 150 }); e.claimGift("isle-relic", { coins: 150 });
  assert.deepEqual(w.log, [["earn", 50, "delivery"], ["use", "pass:tuca"], ["spend", 25, "ride"], ["use", "pass:villa-carousel"], ["use", "boost:icepack"], ["gift", "isle-relic", 150]]);
  assert.equal(e.coins, 275); e.linkWallet(null);
});
test("los topes cubren lo que el juego paga", async () => {
  const { each } = build().earn, F = (await vite.ssrLoadModule("/src/game/penalties.js"));
  assert.ok(each.delivery >= E.COINS_PER_DELIVERY + E.COINS_PERFECT_BONUS); assert.ok(each.pickup >= E.COINS_PER_PICKUP);
  assert.ok(each.penalties >= F.prize({ kicks: [Array(15).fill(true)], winner: 0 }));
});
test("los precios que mande Tsuru cambian los del juego", () => {
  fresh(); const items = build().items.map((i) => ({ ...i, ...(i.prices ? { prices: i.prices.map((p) => p + 7) } : { price: i.price + 7 }) }));
  E.applyCatalog(items);
  for (const item of items) if (!item.hidden && item.price !== 7) assert.equal(shop(item)[0], item.prices?.[0] ?? item.price, item.sku);
});
