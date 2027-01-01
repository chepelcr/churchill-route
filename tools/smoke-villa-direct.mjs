import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await onboard(page);
  await page.addInitScript(() => {
    localStorage.setItem("churchill_lang_v1","es");
    localStorage.setItem("churchill_nativity_v1", "navidad-mora-2026");   // la función ya vista: aquí se prueba la bajada
    // La prueba es visual y de interacción.
    window.AudioContext = window.webkitAudioContext = undefined;
  });
  await page.clock.setFixedTime(new Date("2026-12-15T02:30:00Z"));
  await page.route("**/v1/seasons/active*", route => process.argv[3]
    ? route.fulfill({path:process.argv[3],contentType:"application/json",headers:{"access-control-allow-origin":"*"}})
    : route.fulfill({status:503}));
  await page.addLocatorHandler(page.locator(".nativity-notice"), () => page.locator(".nativity-notice .reward-actions button").last().click());
  await page.goto(process.argv[2]);
  await page.locator('[data-mode="explore"]').tap();
  const button = page.locator('[data-realm="villa"]');
  await button.waitFor();
  if (process.env.EVIDENCE) await page.screenshot({path:process.env.EVIDENCE+"/acceso.png"});
  await page.evaluate(() => {
    window.introFrames = [];
    function checkIntro() {
      const walk = window.Game?.state.parkWalk;
      if (walk?.direct && walk.cam) {
        if (!walk.intro) return;
        const layer = document.querySelector("#game-perspective");
        window.introFrames.push(layer?.style.visibility === "visible"
          && document.querySelector("#game-canvas").style.opacity === "0"
          && !document.querySelector("#game-world-blend, #game-over"));
      }
      requestAnimationFrame(checkIntro);
    }
    requestAnimationFrame(checkIntro);
  });
  await button.tap();
  await page.waitForFunction(() => window.Game?.state.parkWalk?.direct);
  await page.waitForFunction(() => Game.state.parkWalk.cam && !Game.state.parkWalk.intro && !Game.state.paused);
  const frames = await page.evaluate(() => window.introFrames);
  assert.ok(frames.length && frames.every(Boolean), "La vista inicial y todo el descenso deben ser 3D");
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
  if (process.argv[3]) {
    await page.evaluate(async () => {
      const { villa, offset } = await import("/src/content/seasons.js");
      const bell = villa().fixtures.find(f => f.kind === "villa-bell");
      const walk = Game.state.parkWalk;
      Object.assign(walk.actor, offset(bell,0,1.8));
      walk.cam = null;
    });
    const violet = page.getByRole("button",{name:"Violeta",exact:true});
    await violet.tap();
    await page.waitForFunction(() => Game.state.parkWalk.bellChoice?.color === "#b584ff");
    if (process.env.EVIDENCE) await page.screenshot({path:process.env.EVIDENCE+"/campana.png"});
    await page.locator(".bell-panel .park-action").tap();
    await page.waitForFunction(() => Game.state.parkWalk.lights?.color === "#b584ff");
    const start = await page.evaluate(() => Game.state.parkWalk.lights.start);
    await page.locator(".bell-panel[data-flight] .villa-palette button").first().tap();
    await page.waitForFunction(() => Game.state.parkWalk.lights?.color === "#e8334b");
    assert.equal(await page.evaluate(() => Game.state.parkWalk.lights.start),start);
    if (process.env.EVIDENCE) await page.screenshot({path:process.env.EVIDENCE+"/vuelo.png"});
    await page.evaluate(() => { Game.state.parkWalk.lights.start = Game.state.villaClock - 20; });
    const repeat = page.getByRole("button",{name:"Tocar la campana",exact:true});
    await repeat.waitFor();
    assert.equal(await page.locator(".bell-panel .villa-palette").count(),0);
    if (process.env.EVIDENCE) await page.screenshot({path:process.env.EVIDENCE+"/repetir.png"});
    await repeat.tap();
    await page.locator(".bell-panel[data-flight]").waitFor();
  }
  assert.deepEqual(errors,[]);
  console.log("Acceso a pie desde Recorrer, sin selector, pedido, vehículo ni colisión al salir.");
} finally {
  await browser.close();
}
