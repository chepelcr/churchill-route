// GITHUB_REF=refs/heads/development pnpm build && pnpm preview --port 8799
// node tools/smoke-villa-audio.mjs http://127.0.0.1:8799/
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";
import audio from "../src/assets/audio.json" with { type: "json" };

const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, serviceWorkers: "block" });
  page.setDefaultTimeout(90000);
  const errors = [], requests = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", req => {
    if (req.url().endsWith(".ogg")) requests.push(new URL(req.url()).pathname.slice(1));
  });
  await onboard(page);
  await page.clock.setFixedTime(new Date("2026-12-15T02:30:00Z"));
  await page.route("**/?villa-hora", route => route.abort());
  await page.route("**/v1/seasons/active*", route => route.fulfill({ status: 503 }));
  await page.addInitScript(() => {
    const probe = window.probe = { starts: [], decoded: [] };
    const decode = OfflineAudioContext.prototype.decodeAudioData;
    OfflineAudioContext.prototype.decodeAudioData = async function (data) {
      const buffer = await decode.call(this, data);
      probe.decoded.push(Math.round(buffer.duration));
      return buffer;
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer?.duration > 30) {
        probe.source = this;
        probe.starts.push({ seconds: Math.round(this.buffer.duration), offset: args[1], inPark: !!window.Game.state.parkWalk });
      }
      return start.apply(this, args);
    };
  });
  const loaded = audio.villa.playlist.map(id => page.waitForResponse(r =>
    r.url().endsWith(audio.villa.songs[id].file) && r.ok()).then(r => r.finished()));
  await page.goto(process.argv[2] || "http://127.0.0.1:8799/");
  await Promise.all(loaded);
  await page.waitForFunction(() => window.probe.decoded.length);
  assert.ok(await page.locator(".boot-screen").count(), "music must be ready during boot");
  assert.deepEqual(await page.evaluate(() => probe.starts), []);
  await page.locator(".modes .mode").nth(1).tap();
  await page.locator('[data-realm="villa"]').tap();
  await page.waitForFunction(() => window.probe.starts.length === 1);
  await page.waitForFunction(() => Game.state.parkWalk?.cam && !Game.state.parkWalk.intro);
  await page.context().setOffline(true);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => Game.state.paused);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => window.probe.starts.length === 2);
  // Adelantar el final de cada grabación para probar el ciclo sin esperar cinco minutos.
  for (let i = 3; i <= 5; i++) {
    await page.evaluate(() => probe.source.stop());
    await page.waitForFunction(n => window.probe.starts.length >= n, i);
  }
  const starts = await page.evaluate(() => probe.starts);
  assert.deepEqual(starts.map(s => s.seconds), [168, 168, 79, 50, 168]);
  assert.ok(starts.every(s => s.inPark));
  assert.ok(starts[1].offset > 0, "resume at the saved position");
  assert.deepEqual(requests.sort(), audio.villa.playlist.map(id => audio.villa.songs[id].file).sort());
  assert.deepEqual(errors, []);
  console.log("Precarga, pausa, reanudación y ciclo sin conexión verificados.", starts);
} finally {
  await browser.close();
}
