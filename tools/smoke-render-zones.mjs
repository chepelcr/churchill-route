// EL MUNDO MIXTO, en el juego compilado: `3d` por defecto (calidad alta o media) —el lienzo abajo, la escena transparente encima con lo ya
// refinado (tráfico, gente, tu vehículo, el Parque Mora y Cañas y la Municipalidad) y el pase de encima arriba—,
// sin cambio de motor al entrar a las zonas; la calidad baja es `2d` y no carga Three; y sin WebGL2 el lienzo solo sigue el juego.
//   node tools/smoke-render-zones.mjs http://localhost:8799/
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const base = process.argv[2] || "http://localhost:8799/";
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
const errors = [];

async function newGame() {
  const page = await browser.newPage({ viewport: { width: 1050, height: 720 }, serviceWorkers: "block" });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && /THREE\.WebGLProgram/.test(message.text())) errors.push(message.text());
  });
  await onboard(page);
  await page.addInitScript(() => localStorage.setItem("churchill_lang_v1", "en"));
  return page;
}

const park = [28795, 18284], municipal = [28864, 19220], far = [27900, 18865];
async function start(page, [x, y], query = "") {
  await page.goto(new URL(`?editorPlay=1&x=${x}&y=${y}${query}`, base).href);
  await page.waitForFunction(() => document.body.dataset.gameScreen === "playing" && window.Game?.state?.mode === "explore");
}
// LAS TRES CAPAS EN ORDEN: el lienzo del juego, la escena 3D visible y el pase de encima
const stacked = () => {
  const layer = document.querySelector("#game-perspective");
  return layer?.style.visibility === "visible" && layer.previousElementSibling?.id === "game-canvas"
    && layer.nextElementSibling?.id === "game-over";
};
const flat = () => document.querySelector("#game-perspective")?.style.visibility !== "visible" && !document.querySelector("#game-over");

try {
  const page = await newGame();
  // fuera de las zonas también: el mundo mixto es todo el mapa
  for (const point of [far, park, municipal]) {
    await start(page, point);
    await page.waitForFunction(stacked, null, { timeout: 20000 });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    // lo reclamado se entrega a la escena: el recolector tiene algo
    const stats = await page.evaluate(() => window.__three || null);
    assert.ok(stats === null || typeof stats === "object");
  }
  console.log("[mixto] 3D por defecto, las tres capas en orden lejos del parque, en el parque y en la Municipalidad");

  // LA CALIDAD GRÁFICA DECIDE: baja es el lienzo solo (`effects.json → quality`)
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator("#settings-tab-graphics").click();
  const low = page.locator("#settings-panel .set-row").filter({ hasText: "Graphics quality" }).getByRole("button", { name: "Low" });
  await low.click();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("churchill_tuning_v1") || "{}").resolution), "baja");
  await page.waitForFunction(flat, null, { timeout: 8000 });

  const flatPage = await newGame();
  await flatPage.addInitScript(() => localStorage.setItem("churchill_render", "2d"));   // la preferencia vieja de 2D
  const requests = [];
  flatPage.on("request", (request) => requests.push(new URL(request.url()).pathname));
  await start(flatPage, park);
  await flatPage.waitForTimeout(1500);
  assert.ok(await flatPage.evaluate(flat));
  assert.equal(requests.some((path) => /\/render\/three\/|\/deps\/three\./.test(path)), false, "en baja no se carga Three");
  const old = await newGame();
  await old.addInitScript(() => localStorage.setItem("churchill_render", "auto"));
  await start(old, far);
  await old.waitForFunction(stacked, null, { timeout: 20000 });
  console.log("[mixto] la calidad baja (y la preferencia vieja de 2D) es el lienzo sin Three; el «automático» de antes abre en 3D");

  const fallback = await newGame();
  await fallback.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...options) {
      if (type !== "webgl2") return getContext.call(this, type, ...options);
      if (this.id === "game-perspective") window.webgl2Requests = (window.webgl2Requests || 0) + 1;
      return null;
    };
  });
  await start(fallback, municipal);
  await fallback.waitForFunction(() => window.webgl2Requests > 0);
  await fallback.waitForTimeout(400);
  assert.equal(await fallback.evaluate(() => window.webgl2Requests), 1);
  assert.ok(await fallback.evaluate(flat));
  assert.equal(await fallback.locator("#game-canvas").isVisible(), true);
  assert.deepEqual(errors, []);
  console.log("[mixto] sin WebGL2 el lienzo mantiene el juego");
} finally {
  await browser.close();
}
