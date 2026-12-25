// LOS PASES GRATIS DE LA FERIA (`game/economy.js`, `game/passAccount.js`): sin cuenta, una vez por aparato; con cuenta manda el
// servidor, y escribir pases a mano en el progreso —lo que se hace desde la consola— no sirve para montarse.
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

const RIDES = ["tuca", "iriria", "rueda"], LINKS = { urtech: { gift: { ridePasses: true } } };
let vite, economy, state, accountPasses;
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true, include: [] } });
  ({ economy } = await vite.ssrLoadModule("/src/game/economy.js")); ({ state } = await vite.ssrLoadModule("/src/game/state.js"));
  ({ accountPasses } = await vite.ssrLoadModule("/src/game/passAccount.js"));
});
after(() => vite.close());
beforeEach(() => { economy.unlinkPasses(); state.progress = { coins: 100, ridePasses: [], gifts: [] }; });
// el servidor de mentira hace lo que la migración (`churchill-route-backend/tests/test_launch_gifts.py` prueba la de verdad)
function server() {
  const db = { gifts: [], passes: [], down: false }, all = () => ({ gifts: [...db.gifts], passes: [...db.passes] });
  const F = {
    my_ride_passes: all,
    claim_launch: ({ link, already_used }) => { const granted = !db.gifts.includes(link); if (granted) { db.gifts.push(link); db.passes = RIDES.filter((r) => !already_used.includes(r)); } return { ...all(), granted }; },
    use_ride_pass: ({ ride }) => { const used = db.passes.includes(ride); db.passes = db.passes.filter((r) => r !== ride); return { ...all(), used }; },
  };
  return { db, client: { rpc: async (fn, args) => (db.down ? { error: { message: "caído" } } : { data: F[fn](args) }) } };
}
const link = (S) => economy.linkPasses(accountPasses(S.client), LINKS, RIDES);

test("sin cuenta: un pase por juego, una vez, y después monedas", async () => {
  assert.ok(economy.claimGift("urtech", { ridePasses: true }, RIDES)); assert.ok(!economy.claimGift("urtech", { ridePasses: true }, RIDES));
  assert.ok(await economy.redeem("tuca")); assert.ok(economy.payRide("tuca", 25)); assert.equal(economy.coins, 100);
  assert.ok(economy.payRide("tuca", 25)); assert.equal(economy.coins, 75);
});
test("al entrar a la cuenta, lo del aparato pasa una vez y lo gastado no vuelve", async () => {
  economy.claimGift("urtech", { ridePasses: true }, RIDES); economy.payRide("tuca", 25);
  const S = server(); await link(S);
  assert.deepEqual(S.db.passes, ["iriria", "rueda"]); assert.equal(economy.ridePasses, 2); assert.deepEqual(state.progress.ridePasses, []);
  economy.unlinkPasses(); assert.equal(economy.ridePasses, 0, "al salir se quedan en la cuenta");
});
test("con cuenta, los pases escritos a mano no montan a nadie", async () => {
  const S = server(); await link(S);
  state.progress.ridePasses = [...RIDES]; assert.ok(!economy.hasRidePass("tuca")); assert.equal(economy.ridePasses, 0);
  assert.ok(await economy.redeem("tuca")); assert.ok(economy.payRide("tuca", 25)); assert.equal(economy.coins, 75, "pagó con monedas");
});
test("el pase se gasta en el servidor antes de montarse, y otro aparato no lo repite", async () => {
  economy.claimGift("urtech", { ridePasses: true }, RIDES); const S = server(); await link(S);
  assert.ok(!economy.payRide("rueda", 25), "sin preguntarle al servidor no se usa");
  assert.ok(await economy.redeem("rueda")); assert.ok(economy.payRide("rueda", 25)); assert.equal(economy.coins, 100);
  S.db.passes = []; assert.ok(!await economy.redeem("tuca")); assert.ok(!economy.hasRidePass("tuca")); 
});
test("un código canjeado a mano: con cuenta lo da el servidor, una sola vez", async () => {
  const S = server(), gift = LINKS.urtech.gift; await link(S);
  assert.deepEqual(await economy.claimLaunch("urtech", gift, RIDES), { ridePasses: 3 }); assert.equal(economy.ridePasses, 3); assert.deepEqual(state.progress.ridePasses, []);
  assert.ok(await economy.redeem("tuca")); assert.ok(economy.payRide("tuca", 25));
  assert.equal(await economy.claimLaunch("urtech", gift, RIDES), null); assert.equal(economy.ridePasses, 2);
  economy.unlinkPasses(); state.progress.gifts = [];
  assert.ok(await economy.claimLaunch("urtech", gift, RIDES)); assert.equal(state.progress.ridePasses.length, 3, "sin cuenta, en el aparato");
});
test("cada código entrega lo suyo: monedas, accesorios o varias cosas juntas", async () => {
  assert.deepEqual(await economy.claimLaunch("monedas", { coins: 50 }, RIDES), { coins: 50 }); assert.equal(economy.coins, 150); assert.equal(economy.ridePasses, 0);
  assert.equal(await economy.claimLaunch("monedas", { coins: 50 }, RIDES), null); assert.equal(economy.coins, 150);
  assert.ok(!economy.ownsAccessory("chain")); await economy.claimLaunch("cadena", { accessories: ["chain"] }); assert.ok(economy.ownsAccessory("chain"));
  await link(server()); assert.deepEqual(await economy.claimLaunch("urtech", { ridePasses: true, coins: 5 }, RIDES), { ridePasses: 3, coins: 5 });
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
test("sin conexión no se pierde nada", async () => {
  economy.claimGift("urtech", { ridePasses: true }, RIDES); const S = server(); S.db.down = true;
  await assert.rejects(link(S)); assert.equal(economy.ridePasses, 3); assert.ok(economy.payRide("tuca", 25));
  S.db.down = false; await link(S); S.db.down = true; await assert.rejects(economy.redeem("iriria")); assert.ok(economy.hasRidePass("iriria"));
});

test("el carrusel de la villa: una vuelta gratis, una vez, también con cuenta, y después monedas", async () => {
  const S = server(); await link(S);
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
