import assert from "node:assert/strict";
import { chromium } from "playwright";
import { VEHICLES } from "../src/game/vehicles.js";
import { products } from "../src/avatar/holiday.js";
import { onboard } from "./lib/onboarded.mjs";

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true, reducedMotion: "reduce" });
  page.setDefaultTimeout(25000);
  const errors = [];
  page.on("pageerror", e => { errors.push(e.message); console.error(e.message); });
  await onboard(page);
  await page.addInitScript(() => {
    localStorage.setItem("churchill_lang_v1", "es");
    window.AudioContext = window.webkitAudioContext = undefined;
    if (!localStorage.churchill_progress_v1) localStorage.churchill_progress_v1 = JSON.stringify({
      clearedStages: [], best: 0, coins: 3000, upgrades: { cooler: 1 }, owned: ["scooter", "pickup", "bici", "turbo"],
      ownedItems: ["villa-santa"], holiday: { gear: { hat: "santa" } },
    });
  });
  const click = async (sel, i = 0) => page.locator(sel).nth(i).click();
  const shot = async name => {
    console.log(name);
    if (!process.env.EVIDENCE) return;
    await page.waitForTimeout(450);
    await page.screenshot({ path: process.env.EVIDENCE + "/" + name + ".png" });
  };
  const wallet = () => page.evaluate(() => JSON.parse(localStorage.churchill_progress_v1));
  const check3D = () => page.waitForFunction(() => {
    const canvas = document.querySelector('.veh-canvas[data-view="3d"]');
    return canvas && canvas.width !== 300 && canvas.getContext("webgl2");
  });
  const open = async (with_ = "") => {
    await page.goto(process.argv[2] + with_);
    await page.locator(".modes .mode").first().waitFor();
  };
  await open();
  await click(".coin-tool");
  await check3D();
  await shot("store");
  await page.setViewportSize({ width: 620, height: 360 });
  const categories = page.locator(".store-page .avatar-tabs");
  await click(".store-page .tab-arrow", 1);
  await page.waitForFunction(() => document.querySelector(".store-page .avatar-tabs").scrollLeft > 0);
  assert.ok(await categories.evaluate(el => el.scrollHeight === el.clientHeight));
  await click(".store-page .tab-arrow");
  await page.setViewportSize({ width: 740, height: 360 });
  if (await page.locator("#shop-tab-holiday").count()) {
    await click("#shop-tab-holiday");
    await shot("season");
    const cards = page.locator(".season-grid .shop-pick");
    assert.equal(await cards.count(), Object.keys(products).length);
    // la tienda es el garaje: tu personaje a la izquierda con la pieza elegida
    await page.locator(".workshop-ride .shop-npc canvas").waitFor();
    await cards.nth(2).click();
    assert.equal(await cards.nth(2).getAttribute("aria-pressed"), "true");
    await cards.last().scrollIntoViewIfNeeded();
    await shot("season-end");
    assert.ok(await page.locator("#shop-panel").evaluate(el => el.scrollTop > 0));
  }
  await click(".page-head .btn");
  await click('[data-mode="story"]');
  await click(".stage-carousel .hero-play");
  await check3D();
  await shot("picker");
  const vehicleNames = Object.keys(VEHICLES).filter(key => VEHICLES[key].medium === "land");
  for (let i = 0; i < vehicleNames.length; i++) {
    await click(".vehicle-picker .carousel-arrow", 1);
    await check3D();
    if (process.env.EVIDENCE) await shot("land-" + i);
  }
  await click(".vehicle-picker .dot", vehicleNames.indexOf("pickup"));
  await shot("pickup");
  await click(".picker-veh .hero-play");
  await check3D();
  await shot("garage");
  await click("#garage-tab-upgrades");
  await shot("parts");
  await click(".railway-buy");
  await click(".confirm-panel .btn.secondary");
  assert.equal((await wallet()).coins, 3000);
  await click(".railway-buy");
  await click(".confirm-panel .gold");
  assert.equal((await wallet()).vehicleUpgrades.pickup.cooler, 2);
  assert.equal((await wallet()).upgrades.cooler, 1);
  assert.equal((await wallet()).coins, 2500);
  await click(".railway-buy", 1);
  await click(".confirm-panel .gold");
  assert.equal((await wallet()).vehicleUpgrades.pickup.launch, 1);
  assert.equal((await wallet()).vehicleUpgrades.scooter, undefined);
  // EL TALLER DEL VEHÍCULO: el pickup es de categoría 4 — cuatro piezas de cuatro niveles, cada una de ESTE vehículo
  await click("#garage-tab-parts");
  await shot("vehicle-parts");
  assert.equal(await page.locator("[data-part]").count(), 4);
  assert.equal(await page.locator('[data-part="motor"] .railway-pips span').count(), 4);
  const before = (await wallet()).coins;
  await click('[data-part="motor"] .railway-buy');
  await click(".confirm-panel .gold");
  assert.equal((await wallet()).vehicleParts.pickup.motor, 1);
  assert.equal((await wallet()).coins, before - 300);
  assert.equal((await wallet()).vehicleParts.scooter, undefined);
  await click("#garage-tab-colors");
  await shot("paint");
  await click(".swatch.locked");
  await click(".confirm-panel .gold");
  assert.ok((await wallet()).colors.pickup);
  assert.equal((await wallet()).colors.scooter, undefined);
  await click("#garage-tab-boosts");
  await click(".garage-boost .btn:last-child");
  await click(".confirm-panel .gold");
  assert.equal((await wallet()).boosts.icepack, 1);
  await shot("boosts");
  await click(".workshop-action .secondary");
  await shot("avatar");
  await click(".avatar-stage-tools .tool-pill", 1);
  await page.waitForTimeout(1300);
  await shot("santa");
  await click(".avatar-page .page-head .btn");
  assert.equal(await page.locator('.garage-boost [aria-pressed="true"]').count(), 1);
  if (await page.locator("#garage-tab-lantern").count()) {
    await click("#garage-tab-lantern");
    await click(".lantern-add");
    const workshop = page.locator(".lantern-workshop .workshop-action");
    await workshop.getByRole("button", { name: /^Comprar farol ·/ }).click();
    await workshop.getByRole("button", { name: /^Otro farol ·/ }).waitFor();
    assert.equal((await wallet()).holiday.lanterns.length, 1);
    await click(".lantern-workshop .page-head .btn");
  }
  await click(".workshop .page-head .btn");
  assert.equal(await page.locator(".vehicle-picker .dot").nth(vehicleNames.indexOf("pickup")).getAttribute("aria-current"), "true");
  await click(".picker-veh .hero-play");
  await click("#garage-tab-boosts");
  await click(".garage-boost [aria-pressed]");
  await click(".workshop .hero-play");
  await page.waitForFunction(() => Game.state.mode === "story" && Game.state.icepackT > 0);
  assert.equal(await page.evaluate(() => Game.state.vehicleKey), "pickup");
  assert.equal((await wallet()).boosts.icepack, 0);
  assert.equal(await page.evaluate(() => Game.state.veh.accel), VEHICLES.pickup.accel * 1.04);
  assert.equal(await page.evaluate(() => Game.state.veh.top), VEHICLES.pickup.top * 1.035);
  await shot("story");
  await open();
  await click('[data-mode="arcade"]');
  await click(".picker-veh .hero-play");
  await click(".mode-sky .btn", 2);
  await click("#garage-tab-boosts");
  await click("#garage-tab-run");
  assert.equal(await page.locator(".mode-sky .btn").nth(2).evaluate(b => b.classList.contains("gold")), true);
  await click(".workshop .hero-play");
  await page.waitForFunction(() => Game.state.mode === "arcade" && Game.state.weather === "night");
  await shot("arcade");
  // el estero también está guardado (`progression.json → water.open`): se abre con `?estero`
  await open("?estero");
  await click('[data-mode="explore"]');
  await click('[data-realm="estero"]');
  await check3D();
  await shot("estero");
  await click(".picker-veh .hero-play");
  await click("#garage-tab-boosts");
  assert.equal(await page.locator(".garage-boost").count(), 1);
  await click(".workshop .hero-play");
  await page.waitForFunction(() => Game.state.mode === "explore" && Game.state.vehicleKey === "panga");
  // el tren está guardado mientras se pule (`progression.json → railway.open`): se abre con `?tren`
  await open("?tren");
  await click('[data-mode="pacific-railway"]');
  await click(".stage-hero .hero-play");
  await click(".railway-page .hero-play");
  await page.locator(".workshop .railway-buy").first().waitFor();
  await shot("train");
  await click(".workshop .page-head .btn");
  await page.locator(".railway-page .hero-play").first().waitFor();
  assert.deepEqual(errors, []);
  console.log("Garage OK");
} finally {
  await browser.close();
}
