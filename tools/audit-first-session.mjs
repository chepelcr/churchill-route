// Prueba local de invitado sin sesión previa. Ejemplo tras pnpm build y vite preview
// node tools/audit-first-session.mjs http://127.0.0.1:8799/?render=2d
// Los perfiles táctiles usan Chromium en Linux, aunque cambien el tamaño y el agente.
import assert from "node:assert/strict";
import { chromium, devices } from "playwright";

const base = new URL(process.argv[2] || "http://127.0.0.1:8799/?render=2d");
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(base.hostname));
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM,
  args: ["--enable-unsafe-swiftshader"] });
const profiles = {
  desktop: { viewport: { width: 1280, height: 720 } },
  android: devices["Pixel 5 landscape"],
  ios: devices["iPhone 13 landscape"],
};
if (process.argv[3]) assert.ok(Object.hasOwn(profiles, process.argv[3]), "Perfil desconocido");
async function run(name, profile) {
  assert.ok(profile);
  const page = await browser.newPage({ ...profile, serviceWorkers: "block", locale: "es-CR" });
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", res => {
    if (res.status() >= 400 && new URL(res.url()).origin === base.origin) errors.push(res.status() + " " + new URL(res.url()).pathname);
  });
  await page.route("**/*", route => new URL(route.request().url()).origin === base.origin
    ? route.continue() : route.abort());
  await page.addInitScript(() => {
    if (window !== top) return;
    const screens = window.auditScreens = {};
    new MutationObserver(() => {
      const screen = document.body?.dataset.gameScreen;
      if (screen) screens[screen] ??= Math.round(performance.now());
    }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-game-screen"] });
  });
  try {
    await page.goto(base.href);
    const press = async selector => {
      const el = page.locator(selector);
      if (profile.hasTouch) await el.tap();
      else await el.click();
    };
    for (let i = 0; i < 3; i++) {
      await page.locator(".intro-dots .dot").nth(i).and(page.locator(".on")).waitFor();
      await press(".intro-page .btn.gold");
    }
    await page.locator(".profile-name-input:not(.profile-age-input)").fill("Prueba");
    await press(".profile-main .btn.gold");
    await press(".avatar-foot .btn.gold");
    await page.waitForFunction(() => document.body.dataset.gameScreen === "tutbrief");
    await press(".panel .btn-row .btn.gold");
    await page.waitForFunction(() => document.body.dataset.gameScreen === "playing" && window.Game?.state?.tutorial);
    const start = await page.evaluate(async () => {
      await new Promise(requestAnimationFrame);
      const { p, cam } = Game.state;
      return { x: p.x, y: p.y, angle: p.a + cam.rot, ms: Math.round(performance.now()) };
    });
    let cdp;
    if (profile.hasTouch) {
      const pad = page.locator(".drive-stick");
      await pad.waitFor();
      const { x, y, width, height } = await pad.boundingBox();
      cdp = await page.context().newCDPSession(page);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{
        x: x + width * (0.5 + 0.4 * Math.cos(start.angle)), y: y + height * (0.5 + 0.4 * Math.sin(start.angle)),
      }] });
    } else await page.keyboard.down("w");
    const sample = await page.evaluate(async () => {
      const prof = window.__prof = { frames: 0 };
      const t0 = performance.now();
      while (performance.now() - t0 < 5000) await new Promise(requestAnimationFrame);
      const elapsedMs = Math.round(performance.now() - t0);
      delete window.__prof;
      const { p } = Game.state;
      return { x: p.x, y: p.y, frames: prof.frames, elapsedMs, fps: +(1000 * prof.frames / elapsedMs).toFixed(2),
        mixed: !!document.querySelector("#game-over"), size: [innerWidth, innerHeight], screensMs: window.auditScreens,
        loadMs: Math.round(performance.getEntriesByType("navigation")[0].loadEventEnd),
        saved: !!JSON.parse(localStorage.getItem("churchill_player_v1") || "null")?.onboarding };
    });
    if (cdp) await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    else await page.keyboard.up("w");
    const { x, y, ...metrics } = sample;
    const movedPx = Math.round(Math.hypot(x - start.x, y - start.y));
    console.log(JSON.stringify({ name, browser: browser.version(), query: base.search, ...metrics,
      tutorialFrameMs: start.ms, movedPx, errors }));
    assert.ok(sample.frames && movedPx > 0 && sample.saved);
    assert.deepEqual(errors, []);
  } catch (e) {
    console.error(name, await page.evaluate(() => window.auditScreens).catch(() => null), errors, e.message);
    process.exitCode = 1;
  } finally { await page.close(); }
}
try {
  for (const [name, profile] of Object.entries(profiles)) {
    if (!process.argv[3] || process.argv[3] === name) await run(name, profile);
  }
} finally { await browser.close(); }
