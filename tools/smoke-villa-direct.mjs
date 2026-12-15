import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await onboard(page);
  await page.addInitScript(() => {
    localStorage.setItem("churchill_lang_v1","es");
    // La prueba es visual y de interacción.
    window.AudioContext = window.webkitAudioContext = undefined;
  });
  await page.clock.setFixedTime(new Date("2026-12-15T02:30:00Z"));
  await page.route("**/v1/seasons/active*", route => process.argv[3]
    ? route.fulfill({path:process.argv[3],contentType:"application/json",headers:{"access-control-allow-origin":"*"}})
    : route.fulfill({status:503}));
  await page.goto(process.argv[2]);
  await page.locator(".modes .mode").nth(1).tap();
  const button = page.locator('[data-realm="villa"]');
  await button.waitFor();
  if (process.env.EVIDENCE) await page.screenshot({path:process.env.EVIDENCE+"/acceso.png"});
  await button.tap();
  await page.waitForFunction(() => window.Game?.state.parkWalk?.direct);
  await page.waitForFunction(() => Game.state.parkWalk.cam && !Game.state.paused);
  assert.equal(await page.locator(".picker-veh").count(),0);
  assert.equal(await page.getByText(/Subir al vehículo|Acercate a tu vehículo/).count(),0);
  const initial = await page.evaluate(async () => {
    const s = Game.state;
    return [s.parkWalk.phase, s.weather, s.pendingOrder, Game.parkWalkNearVehicle(), await Game.toggleParkWalk()];
  });
  assert.deepEqual(initial,["walking","night",null,false,false]);
  if (process.env.EVIDENCE) await page.screenshot({path:process.env.EVIDENCE+"/a-pie.png"});
  await page.evaluate(() => {
    const actor = Game.state.parkWalk.actor;
    window.testStart = [actor.x,actor.y];
    Game.setParkWalkStick(0,-1);
  });
  await page.waitForFunction(() => {
    const a = Game.state.parkWalk.actor;
    return Math.hypot(a.x-testStart[0],a.y-testStart[1])>6;
  });
  await page.evaluate(() => Game.setParkWalkStick(0,0));
  assert.deepEqual(errors,[]);
  console.log("Acceso a pie desde Recorrer, sin selector, pedido, vehículo ni colisión al salir.");
} finally {
  await browser.close();
}
