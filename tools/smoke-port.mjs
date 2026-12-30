// Perfil nuevo y controles reales. Situar al avatar al pie y en el último
// tramo del caracol para comprobar las dos cotas en la misma planta.
import { DOOR_ANG, FLOOR_M, angleOf, PITCH_M } from "../src/domain/faro.js";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { skipNativity } from "./lib/onboarded.mjs";

const url = new URL(process.argv[2] || "http://127.0.0.1:8799/");
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 802, height: 360 }, hasTouch: true, isMobile: true,
  serviceWorkers: "block", locale: "es-CR" });
const errors = [];
page.on("pageerror", e => { console.error(e); errors.push(e.message); });
page.setDefaultTimeout(180000);
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("churchill_progress_v1")));
const tap = selector => page.locator(selector).first().tap();
const show = selector => page.locator(selector).first().waitFor({ state: "visible" });
const shot = async name => {
  console.log(name);
  if (process.env.PORT_SHOTS) await page.screenshot({ path: process.env.PORT_SHOTS + "/" + name + ".png" });
};
try {
  await skipNativity(page);
  if (process.env.PORT_LOW) await page.addInitScript(() => {
    if (!localStorage.getItem("churchill_tuning_v1")) localStorage.setItem("churchill_tuning_v1", '{"resolution":"baja"}');
  });
  await page.route("**/*", r => new URL(r.request().url()).origin === url.origin ? r.continue() : r.abort());
  await page.goto(url.href);
  await tap(".intro-page .btn.secondary");
  await page.locator(".profile-name-input:not(.profile-age-input)").fill("Mar");
  await tap(".profile-main .btn.gold");
  await tap(".avatar-foot .btn.gold");
  await show('.port-talk[data-step="hello"]');
  await page.locator(".arrival").waitFor({ state: "hidden" });
  assert.match(await page.locator(".port-talk").innerText(), /Mar/i);
  assert.equal(await page.locator(".drive-tuning").count(), 0);
  assert.ok(await page.evaluate(() => {
    const s = window.Game.state;
    return s.parkWalk.place === "faro" && s.parkWalk.host && !s.attract && !s.tutorial && s.player.name === "Mar";
  }));
  await shot("welcome");
  await tap(".port-talk .btn.gold");
  await show(".park-walk-controls");
  assert.equal(await page.locator(".port-goal, .port-notice, .port-book").count(), 0);
  const before = await page.evaluate(() => ({ coins: Game.state.progress.coins }));
  const onStair = z => page.evaluate(([angle, height]) => {
    const W = window.WORLD2D, f = W.landmarkById("faro"), w = Game.state.parkWalk;
    Object.assign(w.actor, { x: f.x + Math.cos(angle) * W.PX_PER_M * 1.5,
      y: f.y + Math.sin(angle) * W.PX_PER_M * 1.5, ang: angle + Math.PI / 2 });
    w.faroZ = W.groundZAt(f.x, f.y) + height;
    w.footHeightM = height;
    w.cameraFacing = w.lookYaw = w.actor.ang;
    w.vx = w.vy = 0;
    w.stairForward = w.stairDir = null;
  }, [angleOf(z / PITCH_M * 2 * Math.PI) + DOOR_ANG, z]);
  await onStair(.01);
  await page.waitForFunction(() => Game.state.progress.port.entries.faro?.status === "in_progress");
  assert.equal((await saved()).port.xp, 0);
  assert.equal(await page.locator(".port-book").count(), 0);
  await onStair(FLOOR_M - .7);
  await page.keyboard.down("w");
  await show('.port-book[data-award="true"]');
  await page.keyboard.up("w");
  await page.waitForFunction(() => Game.state.paused);
  assert.ok(await page.evaluate(height => {
    const W = WORLD2D, f = W.landmarkById("faro");
    return Math.abs(Game.state.parkWalk.faroZ - W.groundZAt(f.x, f.y) - height) < .001;
  }, FLOOR_M));
  await page.waitForTimeout(2000);
  await shot("stamp");
  const after = await saved();
  assert.equal(after.port.xp, 50);
  assert.equal(after.coins, before.coins + 20);
  assert.equal(after.port.entries.faro.status, "rewarded");
  assert.equal(await page.locator(".port-print.fresh").count(), 1);
  assert.doesNotMatch(await page.locator(".port-book").innerHTML(), /Balneario|Iglesia del Carmen|Catedral/i);
  await tap(".port-book .port-drive");
  await show('body[data-game-screen="vehpick"]');
  await tap(".hero-play");
  await show('body[data-game-screen="modebrief"]');
  await tap(".hero-play");
  await show(".drive-tuning");
  await shot("tuning");
  await tap(".panel .btn-row .btn.gold");
  await show(".hud-btn");
  assert.equal(await page.evaluate(() => Game.state.mode), "explore");
  assert.ok(await page.evaluate(() => !Game.state.tutorial && !Game.state.parkWalk));
  await tap('.hud-btn[aria-label="PAUSA"]');
  await tap(".pause-page .library-card");
  await tap(".library-passport");
  await show(".port-book");
  await page.waitForTimeout(1000);
  await shot("passport");
  assert.equal(await page.locator(".port-print").count(), 1);
  assert.equal(await page.locator(".port-print.fresh").count(), 0);
  await tap(".port-book .port-close");
  await show(".library-page");
  assert.ok(await page.evaluate(() => Game.state.paused));
  await tap(".library-page .page-head > button");
  await show(".pause-page");
  await page.reload();
  await show(".title-page");
  await shot("title");
  const restored = await saved();
  assert.equal(restored.coins, after.coins);
  assert.deepEqual(restored.port, after.port);
  await tap(".title-tools .port-tool");
  await show(".port-book");
  await tap(".port-book .port-close");
  await tap('.title-tools button[aria-label="Tutorial de conducción 2D"]');
  await page.waitForFunction(() => window.Game.state.tutorial?.step === 0);
  assert.equal(await page.locator(".drive-tuning").count(), 0);
  assert.deepEqual(errors, []);
  console.log("OK · invitado, faro, sello, conducción, recarga y tutorial opcional");
} catch (error) {
  console.log(await page.evaluate(() => [document.body.dataset.gameScreen, document.body.innerText.slice(0,400)]).catch(() => null));
  await shot("error").catch(() => {});
  throw error;
} finally {
  await browser.close();
}
