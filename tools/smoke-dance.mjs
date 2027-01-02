// BAILAR EN LA PISTA, LAS OLAS DE LA PAUSA Y LA PANTALLA ENCENDIDA, en la feria a pie. Contra `vite preview`:
// node tools/smoke-dance.mjs [url] [carpeta]
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const base = process.argv[2] || "http://localhost:8799/", shots = process.argv[3];
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 1000, height: 560 } }), errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await onboard(page);
await page.addInitScript(() => {
  localStorage.setItem("churchill_lang_v1", "es");
  // el candado de la pantalla, de mentiras: cuenta cuántos hay puestos
  window.__awake = 0;
  Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request: async () => { const l = new EventTarget(); window.__awake++; l.release = async () => { window.__awake--; l.dispatchEvent(new Event("release")); }; return l; } } });
});
await page.goto(new URL("?render=2d", base).href);
await page.getByRole("button", { name: /^Recorrer/ }).click();
assert.equal(await page.evaluate(() => window.__awake), 0, "en los menús la pantalla se apaga cuando quiera");
await page.locator('[data-realm="feria"]').click();
await page.waitForFunction(() => Game.state.parkWalk?.place === "feria" && !Game.state.arriving, null, { timeout: 90000 });
await page.evaluate(() => { delete Game.state.parkWalk.intro; });   // acá no se prueba la bajada
const dance = page.getByRole("button", { name: /^Bailar/ });
assert.equal(await dance.count(), 0, "en la entrada no se ofrece bailar");
await page.evaluate(() => { const W = WORLD2D, dj = W.ATTRACTIONS.find((A) => A.kind === "dj"), w = Game.state.parkWalk, a = dj.ang || 0; w.actor.x = dj.x + Math.cos(a) * dj.r * 1.6; w.actor.y = dj.y + Math.sin(a) * dj.r * 1.6; w.lookYaw = w.cameraFacing = a; w.actor.ang = a + Math.PI; w.cam = null; });
await dance.click({ timeout: 20000 });
const pose = () => page.evaluate(() => { const w = Game.state.parkWalk; return w.dance && { arms: w.dance.arms, ph: w.dance.ph, x: w.actor.x, y: w.actor.y }; });
const a = await pose(); await page.waitForTimeout(1500); const b = await pose();
if (shots) await page.screenshot({ path: `${shots}/baile.png` });
assert.ok(a && b && b.ph > a.ph && a.x === b.x && a.y === b.y, "baila en su puesto, al compás");
await page.getByRole("button", { name: /^Otro paso/ }).click();
assert.notEqual((await pose()).arms, b.arms, "cambia de paso");
await page.waitForFunction(() => window.__awake === 1, null, { timeout: 8000 });
// La pausa silencia la costa. Al volver, el mar depende de la posición.
const sea = () => page.evaluate(() => Game.sfx.mix.waves);
await page.keyboard.press("p"); await page.waitForFunction(() => Game.state.paused); await page.waitForTimeout(500);
assert.equal(await sea(), 0, "la pausa silencia el oleaje");
await page.waitForFunction(() => window.__awake === 0, null, { timeout: 8000 });
await page.keyboard.press("p"); await page.waitForFunction(() => !Game.state.paused); await page.waitForTimeout(800);
assert.ok(await sea() > 0, "desde el tablado junto al mar se oye el oleaje");
// RODEADO MIENTRAS BAILA: diez personas pegadas alrededor. Al caminar le abren paso (`makeWay.js`), no se queda encerrado
const ring = await page.evaluate(() => {
  const me = Game.state.parkWalk.actor, ppm = WORLD2D.PX_PER_M, away = (p) => Math.hypot(p.x - me.x, p.y - me.y), near = Game.pools().pedestrians.filter((p) => p.feriaGuest && p.loose && !p.hidden).sort((p, q) => away(p) - away(q)).slice(0, 10);
  near.forEach((p, i) => { const q = i / near.length * 2 * Math.PI, r = (i % 2 ? 1 : 1.3) * ppm; Object.assign(p, { x: me.x + Math.cos(q) * r, y: me.y + Math.sin(q) * r, ang: q + Math.PI, still: true, give: null, rave: null, dance: null }); });
  for (const g of new Set(near.map((p) => p.group))) { g.at = "do"; g.t = -60; g.plan = { does: "chat", s: 60, spots: g.people.map((o) => ({ x: o.x, y: o.y, ang: o.ang })) }; }
  window.__from = [me.x, me.y]; Game.setParkWalkStick(0, 1); return near.length;
});
assert.equal(ring, 10, "hay gente en la pista");
await page.waitForFunction(() => { const me = Game.state.parkWalk.actor; return Math.hypot(me.x - window.__from[0], me.y - window.__from[1]) > 2.5 * WORLD2D.PX_PER_M; }, null, { timeout: 20000 }).catch(() => assert.fail("quedó encerrado entre la gente"));
await page.evaluate(() => Game.setParkWalkStick(0, 0));
assert.equal(await pose(), null, "caminar corta el baile");
assert.deepEqual(errors, []);
await browser.close();
console.log("✓ se baila en la pista, rodeado de gente se sale caminando, las olas se callan en pausa y la pantalla queda encendida");
