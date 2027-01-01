// Prueba compras y persistencia en un perfil aislado de Chromium.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard, PLAYER_KEY, TOOL_PLAYER } from "./lib/onboarded.mjs";
import { VEHICLES } from "../src/game/vehicles.js";
import { readFileSync } from "node:fs";

const PREMIUM = JSON.parse(readFileSync(new URL("../src/content/economy.json", import.meta.url), "utf8")).colors.premium;

const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 620 }, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await onboard(page);
  await page.addInitScript(([playerKey, player, owned]) => {
    player.avatar.hair.style = "afro";
    localStorage[playerKey] = JSON.stringify(player);
    localStorage.churchill_lang_v1 = "es";
    localStorage.churchill_progress_v1 ||= JSON.stringify({
      clearedStages: [], best: 0, coins: 1000, owned, holiday: { gear: { hat: "santa" } },
      ownedItems: ["villa-santa"], ownedColors: ["col_morado"], colors: { jeep: "col_morado" },
    });
  }, [PLAYER_KEY, TOOL_PLAYER, Object.keys(VEHICLES)]);
  const wallet = () => page.evaluate(() => JSON.parse(localStorage.churchill_progress_v1));
  const click = selector => page.locator(selector).first().click();
  const shot = async name => {
    if (!process.env.EVIDENCE) return;
    await page.waitForTimeout(550);
    await page.screenshot({ path: process.env.EVIDENCE + "/" + name + ".png" });
  };
  const open = async () => {
    await page.goto(process.argv[2] || "http://localhost:8799/");
    await click(".coin-tool");
    await click("#shop-tab-colors");
  };
  // el escenario pasa de un vehículo tuyo al siguiente con las flechas
  const vehicle = async key => {
    for (let i = 0; i < Object.keys(VEHICLES).length; i++) {
      if ((await page.locator(".store-page").innerText()).toLowerCase().includes(VEHICLES[key].name.toLowerCase())) return;
      await page.locator(".shop-cycle").locator("xpath=following::button[1]").click();
    }
    assert.fail("no se llega a " + key);
  };
  await open();
  const palettes = new Set(), premiums = new Set();
  for (const [key, v] of Object.entries(VEHICLES)) {
    await vehicle(key);
    const stock = page.locator(".swatch.stock");
    assert.equal(await stock.locator(".swatch-price").count(), 0);
    assert.ok(await stock.evaluate((el, hex) => {
      const sample = document.createElement("i");
      sample.style.backgroundColor = hex;
      return el.style.backgroundColor === sample.style.backgroundColor;
    }, v.color));
    assert.equal(await page.locator(".swatch.equipped").count(), 1);
    if (key === "jeep") {
      assert.equal(await page.locator(".swatch.equipped").getAttribute("data-paint"), "col_morado");
      await stock.click();
      await shot("musgo");
    }
    if (key === "tuktuk") await shot("azul");
    assert.equal(await stock.getAttribute("aria-pressed"), "true");
    palettes.add(await page.locator(".swatch:not(.stock)").evaluateAll(els => els.map(e => e.dataset.paint).sort().join()));
    const samples = await page.locator(".paint-sample").evaluateAll(els => els.map(e => e.style.background));
    assert.equal(samples.length, PREMIUM[key].length);
    samples.forEach(s => premiums.add(s));
  }
  assert.equal(palettes.size, Object.keys(VEHICLES).length);
  assert.equal(premiums.size, Object.values(PREMIUM).flat().length);
  await vehicle("jeep");
  await click('[data-paint="volcan_jeep"]');
  await page.locator('.confirm-panel .veh-canvas[data-view="3d"]').waitFor();
  await shot("oro");
  await click(".confirm-panel .secondary");
  assert.equal((await wallet()).coins, 1000);
  await click('[data-paint="volcan_jeep"]');
  await click(".confirm-panel .gold");
  assert.equal((await wallet()).coins, 1000 - PREMIUM.jeep.find(p => p.id === "volcan").price);
  await shot("comprado");
  await vehicle("tuktuk");
  assert.equal(await page.locator(".paint-design.locked").count(), PREMIUM.tuktuk.length);
  await click('[data-paint="carreta_tuktuk"]');
  assert.ok(await page.locator(".confirm-panel .gold").isDisabled());
  await shot("cuadros");
  await click(".confirm-panel .secondary");
  await open();
  await vehicle("jeep");
  assert.equal(await page.locator(".paint-design.equipped").getAttribute("data-paint"), "volcan_jeep");
  await click(".swatch.stock");
  assert.equal((await wallet()).colors.jeep, undefined);
  await click('[data-paint="volcan_jeep"]');
  assert.equal((await wallet()).coins, 1000 - PREMIUM.jeep.find(p => p.id === "volcan").price);
  assert.equal((await wallet()).colors.jeep, "volcan_jeep");
  await click(".store-page .page-head .btn");
  await click('[data-mode="story"]');
  await click(".stage-carousel .hero-play");
  await page.locator(".vehicle-picker .dot").nth(Object.keys(VEHICLES).indexOf("jeep")).click();
  await click(".picker-veh .hero-play");
  await click("#garage-tab-colors");
  await shot("garage-oro");
  await click(".workshop .hero-play");
  await page.waitForFunction(() => Game.state.mode === "story");
  assert.equal(await page.evaluate(() => Game.state.veh.finish?.id), "volcan_jeep");
  assert.deepEqual(errors, []);
  console.log(`${palettes.size} paletas, ${premiums.size} pinturas premium, compra, recarga y partida OK`);
} finally {
  await browser.close();
}
