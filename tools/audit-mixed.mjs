// Comprobar la composición del mapa al forzar calidad media, con y sin WebGL2.
// Ejecutar en una compilación local servida por Vite preview.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const base = new URL(process.argv[2] || "http://127.0.0.1:8799/");
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(base.hostname));
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM,
  args: ["--enable-unsafe-swiftshader"] });
try {
  for (const mode of ["fallback", "mixed"]) {
    const page = await browser.newPage({ viewport: { width: 760, height: 360 }, serviceWorkers: "block" });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await onboard(page);
    await page.route("**/*", route => new URL(route.request().url()).origin === base.origin
      ? route.continue() : route.abort());
    await page.addInitScript(mode => {
      if (window.top !== window) return;
      window.__prof = { frames: 0 };
      window.requests3d = 0;
      localStorage.setItem("churchill_tuning_v1", JSON.stringify({ resolution: "media" }));
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...args) {
        if (type === "webgl2" && this.id === "game-perspective") {
          window.requests3d++;
          if (mode === "fallback") return null;
        }
        return get.call(this, type, ...args);
      };
    }, mode);
    await page.goto(new URL("?editorPlay=1&x=31725&y=19052", base).href, { waitUntil: "commit" });
    await page.waitForFunction(mode => document.body?.dataset?.gameScreen === "playing"
      && Game.state.mode === "explore" && window.requests3d && window.__prof.frames >= 3
      && (mode === "fallback" || !!document.querySelector("#game-over")), mode, { timeout: 110000 });
    await page.waitForFunction(start => window.__prof.frames >= start + 2,
      await page.evaluate(() => window.__prof.frames), { timeout: 60000 });
    const metrics = await page.evaluate(() => {
      const layer = document.querySelector("#game-perspective");
      return {
        attempts: window.requests3d, frames: window.__prof.frames,
        stacked: layer?.style.visibility === "visible" && layer.previousElementSibling?.id === "game-canvas"
          && layer.nextElementSibling?.id === "game-over",
        flat: !layer && !document.querySelector("#game-over"),
        visible: document.querySelector("#game-canvas").style.opacity !== "0",
      };
    });
    console.log(JSON.stringify({ mode, ...metrics, errors }));
    assert.deepEqual(errors, []);
    assert.ok(metrics.visible && metrics.attempts === 1 && (mode === "fallback" ? metrics.flat : metrics.stacked));
    await page.close();
  }
} finally { await browser.close(); }
