// LOS PASES GRATIS DE LA FERIA (`game/economy.js`): sin cuenta, una vez por aparato; con cuenta los entrega la tienda de Tsuru, una vez por
// cuenta, y cada uno que se usa queda anotado en la billetera.
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

const RIDES = ["tuca", "iriria", "rueda"], LINKS = { urtech: { gift: { ridePasses: true } } };
let vite, economy, state;
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true, include: [] } });
  ({ economy } = await vite.ssrLoadModule("/src/game/economy.js")); ({ state } = await vite.ssrLoadModule("/src/game/state.js"));
});
after(() => vite.close());
beforeEach(() => { state.progress = { coins: 100, ridePasses: [], gifts: [] }; economy.linkWallet(null); });
// la billetera de mentira entrega cada código una vez, como la tienda de Tsuru (`tools/test-wallet.mjs` prueba la de verdad)
function wallet() {
  const W = { gifts: [], used: [], down: false, owed: 0, show() {}, close() {}, use: (sku) => W.used.push(sku), spend() {}, gift() {}, dressed() {},
    async redeem(id) { if (W.down) throw new Error("caído"); if (W.gifts.includes(id)) return null; W.gifts.push(id); if (id === "urtech") state.progress.ridePasses = [...RIDES]; return {}; } };
  return W;
}

test("sin cuenta: un pase por juego, una vez, y después monedas", async () => {
  assert.ok(economy.claimGift("urtech", { ridePasses: true }, RIDES)); assert.ok(!economy.claimGift("urtech", { ridePasses: true }, RIDES));
  assert.ok(economy.payRide("tuca", 25)); assert.equal(economy.coins, 100);
  assert.ok(economy.payRide("tuca", 25)); assert.equal(economy.coins, 75);
});
test("con cuenta, el código lo entrega Tsuru una sola vez y el pase usado se anota", async () => {
  const W = wallet(), gift = LINKS.urtech.gift; economy.linkWallet(W);
  assert.deepEqual(await economy.claimLaunch("urtech", gift, RIDES), { ridePasses: 3 }); assert.equal(economy.ridePasses, 3);
  assert.ok(economy.payRide("tuca", 25)); assert.equal(economy.coins, 100); assert.deepEqual(W.used, ["pass:tuca"]);
  assert.ok(economy.payRide("tuca", 25)); assert.equal(economy.coins, 75, "después, con monedas");
  assert.equal(await economy.claimLaunch("urtech", gift, RIDES), null);
});
test("con cuenta y sin conexión, el código avisa y se puede volver a probar", async () => {
  const W = wallet(); W.down = true; economy.linkWallet(W);
  await assert.rejects(economy.claimLaunch("urtech", LINKS.urtech.gift, RIDES)); assert.equal(economy.ridePasses, 0);
  W.down = false; assert.ok(await economy.claimLaunch("urtech", LINKS.urtech.gift, RIDES));
});
test("cada código entrega lo suyo: monedas, accesorios o varias cosas juntas", async () => {
  assert.deepEqual(await economy.claimLaunch("monedas", { coins: 50 }, RIDES), { coins: 50 }); assert.equal(economy.coins, 150); assert.equal(economy.ridePasses, 0);
  assert.equal(await economy.claimLaunch("monedas", { coins: 50 }, RIDES), null); assert.equal(economy.coins, 150);
  assert.ok(!economy.ownsAccessory("chain")); await economy.claimLaunch("cadena", { accessories: ["chain"] }); assert.ok(economy.ownsAccessory("chain"));
  assert.deepEqual(await economy.claimLaunch("urtech", { ridePasses: true, coins: 5 }, RIDES), { ridePasses: 3, coins: 5 });
  assert.equal(economy.coins, 155); assert.deepEqual(await economy.claimLaunch("saludo", undefined, RIDES), {});
});
test("cada código del registro lleva a un lugar y da un regalo que el juego conoce, con sus textos", async () => {
  const L = await vite.ssrLoadModule("/src/app/launch.js");
  for (const [id, row] of Object.entries(L.LINKS)) {
    assert.ok(!row.to || L.DESTINATIONS.includes(row.to), id); assert.ok(row.to || row.gift, `${id} no hace nada`);
    for (const kind of Object.keys(row.gift || {})) assert.ok(L.GIFTS.includes(kind), `${id}: ${kind}`);
    for (const a of row.gift?.accessories || []) assert.ok(economy.accessoryPrice(a) > 0, `${id}: ${a}`);
    assert.equal(L.findLink(` ${id.toUpperCase()} `)?.id, id); assert.equal(L.findLink(`https://churchill.jcampos.dev/?qr=${id}`)?.id, id);
  }
  assert.equal(L.findLink("no-existe"), null); assert.equal(L.findLink("constructor"), null);
  for (const lang of ["es", "en"]) {
    const copy = (await import(`../src/i18n/${lang}.json`, { with: { type: "json" } })).default;
    for (const to of L.DESTINATIONS) assert.ok(copy[`reward.go.${to}`], `${lang}: reward.go.${to}`);
    for (const id of Object.keys(L.LINKS)) for (const k of ["title", "body", "again"]) assert.ok(copy[`launch.${id}.${k}`], `${lang}: launch.${id}.${k}`);
  }
});
test("el carrusel de la villa: una vuelta gratis, una vez, y después monedas", async () => {
  assert.deepEqual(await economy.claimLaunch("feliz-navidad", { carouselPass: true }, RIDES), { carouselPass: true });
  assert.equal(await economy.claimLaunch("feliz-navidad", { carouselPass: true }, RIDES), null, "se reclama una vez");
  assert.ok(economy.payCarousel(25)); assert.equal(economy.coins, 100);
  assert.ok(economy.payCarousel(25)); assert.equal(economy.coins, 75);
  state.progress.coins = 10; assert.ok(!economy.payCarousel(25));
});

test("el código se reconoce con guion, con espacio o pegado", async () => {
  const { findLink } = await vite.ssrLoadModule("/src/app/launch.js");
  for (const code of ["feliz-navidad", "Feliz Navidad", "FELIZNAVIDAD", "https://churchill.jcampos.dev/?qr=feliz-navidad"]) assert.equal(findLink(code)?.id, "feliz-navidad", code);
  assert.equal(findLink("urtech").to, "feria"); assert.equal(findLink("nada"), null); assert.equal(findLink("  "), null);
});
