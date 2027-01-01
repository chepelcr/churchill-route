// Prueba local de invitado sin sesión previa. Ejemplo tras pnpm build y vite preview
// node tools/audit-first-session.mjs http://127.0.0.1:8799/?render=2d
// Los perfiles táctiles usan Chromium en Linux, aunque cambien el tamaño y el agente.
// PORT_LOW=1 usa baja resolución y activa los diálogos 3D por DOM para verificar el flujo en CPU.
import { onStair, FLOOR_M } from "./lib/faro.mjs";
import { skipNativity } from "./lib/onboarded.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, devices } from "playwright";

const base = new URL(process.argv[2] || "http://127.0.0.1:8799/?render=2d");
const low = process.env.PORT_LOW === "1";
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
  const page = await browser.newPage({ ...profile, ...(low && { deviceScaleFactor: 0.75 }), serviceWorkers: "block", locale: "es-CR" });
  page.setDefaultTimeout(180000);
  await skipNativity(page);
  if (low) await page.addInitScript(() => localStorage.setItem("churchill_tuning_v1", '{"resolution":"baja"}'));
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
      if (low && selector.startsWith(".port-")) return el.evaluate(button => button.click());
      if (profile.hasTouch) await el.tap();
      else await el.click();
    };
    const study = base.searchParams.get("fase0") === "1";
    if (study) {
      const title = page.locator(".study-dialog h1");
      await title.waitFor();
      assert.ok(await title.evaluate(h => h.getBoundingClientRect().top >= h.closest("dialog").getBoundingClientRect().top),
        "El título del consentimiento debe quedar visible al abrir");
      await page.getByRole("button", { name: "Iniciar prueba" }).click();
    }
    for (let i = 0; i < 3; i++) {
      await page.locator(".intro-dots .dot").nth(i).and(page.locator(".on")).waitFor();
      await press(".intro-page .btn.gold");
    }
    await page.locator(".profile-name-input:not(.profile-age-input)").fill("Prueba");
    await press(".profile-main .btn.gold");
    await press(".avatar-foot .btn.gold");
    await press('.port-talk[data-step="hello"] .btn.gold');
    await page.locator(".park-walk-controls").waitFor();
    await onStair(page, FLOOR_M);
    await press(".port-book .port-close");
    await press('.port-talk[data-step="drive"] .btn.gold');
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
    console.log(JSON.stringify({ name, low, browser: browser.version(), query: base.search, ...metrics,
      tutorialFrameMs: start.ms, movedPx, errors }));
    assert.ok(sample.frames && movedPx > 0 && sample.saved);
    if (study) {
      await page.keyboard.press("Escape");
      await press(".study-button");
      const file = page.waitForEvent("download");
      await page.getByRole("button", { name: "Terminar y descargar JSON" }).click();
      const report = JSON.parse(await readFile(await (await file).path(), "utf8"));
      const names = report.events.map(e => e.name);
      assert.equal(names[0], "session_started");
      assert.equal(names.at(-1), "session_ended");
      assert.deepEqual(report.events.filter(e => e.name === "activity_started").map(e => e.activity), ["passport", "tutorial"]);
      for (const key of ["tutorial_started", "world_ready"]) {
        assert.equal(names.filter(n => n === key).length, 1, key);
      }
      assert.ok(names.includes("performance_sample"));
      assert.ok(!names.includes("client_error"));
      assert.ok(!JSON.stringify(report).includes("Prueba"));
      await page.getByRole("button", { name: "Borrar registro y código" }).click();
      assert.equal(await page.evaluate(() => localStorage.getItem("churchill_fase0_v1")), null);
      assert.equal(await page.evaluate(() => !!JSON.parse(localStorage.getItem("churchill_player_v1"))?.onboarding), true);
      console.log(JSON.stringify({ name, events: names, profile: report.profile }));
    }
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
