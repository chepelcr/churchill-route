// Contra la compilación de producción. El worker que talla los peatones no
// responde. Tanto el perfil como el editor deben dibujar el avatar al abrir.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const url = new URL(process.argv[2] || "http://localhost:8799/");
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await onboard(page);
  await page.addInitScript(() => {
    window.delayed = 0;
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...rest) {
      if (message?.key && message.profile) { window.delayed++; return; }
      return post.call(this, message, ...rest);
    };
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (name, opts) {
      if (name === "webgl2" && this.classList.contains("avatar-3d")) opts = { ...opts, preserveDrawingBuffer: true };
      return get.call(this, name, opts);
    };
  });
  await page.goto(url.href);
  page.setDefaultTimeout(60000);
  await page.locator(".title-tools .avatar-pill").waitFor({ timeout: 60000 });
  await page.locator(".boot-screen").waitFor({ state: "detached", timeout: 60000 });
  await page.evaluate(() => Game.preloadPlaces(true));
  await page.waitForFunction(() => {
    const parts = Game.preloadParts();
    return parts.player === 1 && parts.three === 1;
  });
  for (const [button, stage] of [[".title-tools .avatar-pill", ".profile-avatar"], [".port-signature .profile-edit-avatar", ".avatar-editor-stage"]]) {
    await page.locator(button).click();
    await page.waitForFunction((stage) => {
      const canvas = document.querySelector(stage + " canvas");
      if (!canvas || canvas.width < 10 || canvas.height < 10) return false;
      if (canvas.classList.contains("avatar-head")) {
        return canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data.some((v, i) => i % 4 === 3 && v > 128);
      }
      const gl = canvas.getContext("webgl2"), pixels = new Uint8Array(canvas.width * 4);
      gl.readPixels(0, Math.floor(canvas.height / 2), canvas.width, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return pixels.some((v, i) => i % 4 === 3 && v > 128);
    }, stage, { polling: 250, timeout: 30000 });
    console.log(stage, "visible");
  }
  assert.ok(await page.evaluate(() => window.delayed > 0));
  assert.deepEqual(errors, []);
  console.log("Retrato y editor 3D listos con el worker detenido");
} finally {
  await browser.close();
}
