// LA BILLETERA DE LA CUENTA contra un Tsuru de mentira: sin conexión, cortes a media respuesta, dos aparatos, dos pestañas y precios nuevos.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { accountWallet } from "../src/game/accountWallet.js";
import { applyShown, importOf, inventoryOf } from "../src/game/walletState.js";
import { walletQueue } from "../src/game/walletQueue.js";

const box = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
/** Lo esencial de `game_shop_service.py`: precios propios, cada número una vez, y lo comprado no se quita. */
function tsuru(prices = { "vehicle:chopper": 650, "vehicle:cart": 350, "boost:icepack": 60 }) {
  const S = { coins: 0, version: 0, inventory: {}, gifts: [], equipped: {}, seen: new Map(), down: false, cut: false, catalog: 1, calls: 0 };
  const wallet = () => ({ coins: Math.max(0, S.coins), owed: Math.max(0, -S.coins), version: S.version, inventory: { ...S.inventory }, gifts: [...S.gifts], equipped: S.equipped });
  const run = (op) => {
    if (op.kind === "earn") { S.coins += op.coins; return ["ok", op.coins]; }
    if (op.kind === "spend") { S.coins -= op.coins; return ["ok", -op.coins]; }
    if (op.kind === "use") { if (!S.inventory[op.sku]) return ["empty", 0]; S.inventory[op.sku]--; return ["ok", 0]; }
    if (S.inventory[op.sku] && !op.sku.startsWith("boost")) return ["owned", 0];
    S.inventory[op.sku] = (S.inventory[op.sku] || 0) + 1; S.coins -= prices[op.sku]; return ["ok", -prices[op.sku]];
  };
  S.send = async (method, path, body) => {
    S.calls++;
    if (S.down) throw Error("sin conexión");
    if (path.endsWith("equipped")) { S.equipped = body; S.version++; return wallet(); }
    if (path.includes("shop?")) return { catalog_version: S.catalog, catalog: { items: [{ sku: "vehicle:chopper", price: 1 }] }, wallet: wallet() };
    if (path.endsWith("import")) { S.coins += body.coins; S.version++; return { imported: true, wallet: wallet() }; }
    const results = body.ops.map((op) => {
      assert.ok(Object.keys(op).every((k) => !k.startsWith("_")), "lo interno no viaja"); assert.match(op.id, /^[A-Za-z0-9_-]{8,64}$/);
      const asked = JSON.stringify(op);
      if (!S.seen.has(op.id)) { const [status, coins] = run(op); S.version++; S.seen.set(op.id, { asked, status, coins }); }
      const was = S.seen.get(op.id); assert.equal(was.asked, asked, "un número repetido pide lo mismo");
      return { id: op.id, status: was.status, coins: was.coins };
    });
    const answer = { results, wallet: wallet(), catalog_version: S.catalog };
    if (S.cut) { S.cut = false; throw Error("se cortó antes de recibir la respuesta"); }
    return answer;
  };
  return S;
}
let S, disk;
const device = (storage = disk, more = {}) => { const p = { coins: 0 }; const w = accountWallet({ owner: "ana", send: (...a) => S.send(...a), progress: () => p, storage, later: () => 0, stop: () => {}, ...more }); w.show(); return { w, p }; };
beforeEach(() => { S = tsuru(); disk = box(); });

test("lo que se ve no cambia al sincronizar, y Tsuru queda igual", async () => {
  const { w, p } = device();
  for (let i = 0; i < 30; i++) w.earn(50, "delivery");
  w.buy("vehicle:chopper", 650); w.buy("boost:icepack", 60, { many: true }); w.use("boost:icepack");
  assert.equal(w.pending, 4, "las ganancias seguidas se juntan");
  w.show(); const before = JSON.stringify(p);
  await w.sync(); assert.equal(JSON.stringify(p), before); assert.equal(p.coins, 790); assert.equal(S.coins, 790); assert.equal(w.pending, 0);
});
test("sin conexión se sigue, y la cola sobrevive a cerrar el juego", async () => {
  S.down = true; let d = device(); d.w.earn(700, "double"); d.w.buy("vehicle:chopper", 650);
  await assert.rejects(d.w.sync()); d.w.close();
  d = device(); assert.equal(d.p.coins, 50); assert.ok(d.p.owned.includes("chopper"));
  S.down = false; await d.w.sync(); assert.equal(S.coins, 50); assert.equal(d.p.coins, 50);
});
test("un corte después de mandar no cobra ni paga doble", async () => {
  const { w, p } = device(); w.earn(100, "delivery"); S.cut = true;
  await assert.rejects(w.sync());
  w.earn(20, "delivery");                                   // la que ya salió no se junta con la nueva
  await w.sync(); assert.equal(S.coins, 120); assert.equal(p.coins, 120);
});
test("dos aparatos gastan las mismas monedas: quedan las dos cosas y se debe lo que faltó", async () => {
  const a = device(), b = device(box()); a.w.earn(700, "double"); await a.w.sync(); await b.w.sync();
  a.w.buy("vehicle:chopper", 650); b.w.buy("vehicle:cart", 350); b.w.buy("vehicle:chopper", 650);
  await a.w.sync(); const news = await b.w.sync();
  assert.deepEqual(news.map((x) => x.status), ["owned"]); assert.ok(["chopper", "cart"].every((v) => b.p.owned.includes(v)));
  assert.equal(b.p.coins, 0); assert.equal(b.w.owed, 300); b.w.earn(310, "double"); await b.w.sync(); assert.equal(b.p.coins, 10);
});
test("dos pestañas del mismo navegador no se borran la cola", async () => {
  const a = device(), b = device(); a.w.earn(10, "pickup"); b.w.earn(5, "fish");
  await b.w.sync(); await a.w.sync(); assert.equal(S.coins, 15); assert.equal(a.p.coins, 15);
});
test("a media partida no cambia nada hasta terminar", async () => {
  let busy = true; const { w, p } = device(disk, { busy: () => busy }); S.coins = 500; S.version = 3;
  await w.sync(); assert.equal(p.coins, 0); busy = false; w.settle(); assert.equal(p.coins, 500);
});
test("precios más nuevos que los del juego", async () => {
  let got; S.catalog = 999; const { w } = device(disk, { onCatalog: (items) => { got = items; } }); await w.sync();
  assert.equal(got[0].price, 1); assert.equal(w.catalog, 999); got = null; device(disk, { onCatalog: (items) => { got = items; } }); assert.ok(got, "se recuerdan sin conexión");
});
test("la cola de una persona no sale en la cuenta de otra", () => {
  device().w.earn(100, "delivery"); assert.equal(device(disk, { owner: "beto" }).w.pending, 0);
});
test("lo puesto se guarda una vez y vuelve en otro aparato", async () => {
  const a = device(); await a.w.sync(); a.p.holiday.gear = { chain: true, drum: false }; a.p.colors = { bici: "rasta_bici" }; a.w.dressed(); await a.w.sync();
  const calls = S.calls; a.w.dressed(); await a.w.sync(); assert.equal(S.calls, calls + 1, "sin cambios no se vuelve a mandar");
  const b = device(box()); await b.w.sync(); assert.deepEqual(b.p.holiday.gear, { chain: true }); assert.deepEqual(b.p.colors, { bici: "rasta_bici" });
});
test("una partida pasa a inventario y vuelve igual", () => {
  const p = { coins: 90, owned: ["bici", "scooter", "tuktuk", "panga", "turbo"], upgrades: { cooler: 1 }, vehicleUpgrades: { turbo: { cooler: 2 } }, vehicleParts: { turbo: { motor: 3 } }, boosts: { icepack: 2 },
    paintByVehicle: { bici: ["rasta_bici"] }, paintCredits: ["col_rojo"], ownedItems: ["acc-chain", "villa-drum", "pieza-del-editor"], ridePasses: ["tuca"], carouselPass: true, gifts: ["urtech"], holiday: { lanterns: [{ id: 1, ready: true }] } };
  const inv = inventoryOf(p), q = applyShown({ ownedItems: ["pieza-del-editor"], holiday: { lanterns: [{ id: 1, ready: true }] } }, { coins: 90, inventory: { ...inv, "item:villa-lantern": 2 }, gifts: p.gifts });
  assert.equal(inv["upgrade:cooler:jeep"], 1); assert.equal(q.vehicleUpgrades.turbo.cooler, 2); assert.equal(q.vehicleUpgrades.jeep.cooler, 1);
  for (const k of ["coins", "owned", "vehicleParts", "boosts", "paintByVehicle", "paintCredits", "ridePasses", "carouselPass", "gifts"]) assert.deepEqual(q[k], p[k], k);
  assert.deepEqual(new Set(q.ownedItems), new Set(p.ownedItems)); assert.deepEqual(q.holiday.lanterns.map((l) => l.ready), [true, false]);
  assert.equal(importOf(p, "x").coins, 90);
});
test("el traje trae sus piezas y el color ya pagado se gasta", () => {
  const q = walletQueue({ wallet: { coins: 500, owed: 0, version: 1, inventory: { "paint-credit:col_rojo": 1 }, gifts: [], equipped: {} } }, "aaaa");
  q.buy("item:villa-uniform", 200, { gives: ["item:villa-drum"] }); q.buy("paint:bici:col_rojo", 0, { takes: ["paint-credit:col_rojo"] });
  assert.deepEqual(q.shown(), { coins: 300, owed: 0, inventory: { "item:villa-uniform": 1, "item:villa-drum": 1, "paint:bici:col_rojo": 1 }, gifts: [] });
});
