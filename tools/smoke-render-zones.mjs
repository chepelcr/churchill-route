// Recorre los límites del modo automático y los ajustes en el juego compilado.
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
  await onboard(page); // la intro y la bienvenida, hechas (tools/lib/onboarded.mjs)
  await page.addInitScript(() => {
    localStorage.setItem("churchill_intro_seen_v1", "1");
    localStorage.setItem("churchill_lang_v1", "en");
  });
  return page;
}

const park = [28795, 18284], municipal = [28864, 19220], between = [28850, 18870];
const far = [27900, 18865], centenario = [28838, 19015], edge = [28838, 18995];
const is3d = () => document.querySelector("#game-perspective")?.style.visibility === "visible";
const waitRender = (page, expected) => expected
  ? page.waitForFunction(is3d, null, { timeout: 16000 })
  : page.waitForFunction(() => document.querySelector("#game-perspective")?.style.visibility !== "visible");

async function start(page, [x, y], query = "") {
  await page.goto(new URL(`?editorPlay=1&x=${x}&y=${y}${query}`, base).href);
  await page.waitForFunction(() => document.body.dataset.gameScreen === "playing" && window.Game?.state?.mode === "explore");
  await page.evaluate(() => { Game.state.running = false; });
}

async function visit(page, [x, y]) {
  await page.evaluate(async ({ x, y }) => {
    Object.assign(Game.state.p, { x, y });
    Object.assign(Game.state.cam, { x, y });
    await WORLD2D.ready(x, y, 850, 730);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, { x, y });
}

try {
  const page = await newGame();
  const requests = [];
  page.on("request", (request) => requests.push(new URL(request.url()).pathname));
  await start(page, far);
  await waitRender(page, false);
  assert.equal(await page.locator("#game-perspective").count(), 0);
  assert.equal(requests.some((path) => /\/render\/three\/|\/deps\/three\./.test(path)), false);

  const inTransition = () => {
    const layer = document.querySelector("#game-world-blend");
    const amount = Number(layer?.style.opacity);
    return amount > 0 && amount < 1
      && layer.previousElementSibling?.id === "game-perspective"
      && layer.nextElementSibling?.id === "game-canvas"
      && getComputedStyle(layer.nextElementSibling).opacity === "1";
  };
  const transition = page.locator("#game-world-blend");
  await visit(page, park);
  await page.waitForFunction(inTransition);
  await transition.waitFor({ state: "detached" });
  await waitRender(page, true);
  await visit(page, between);
  await page.waitForFunction(inTransition);
  await waitRender(page, false);
  assert.equal(await transition.count(), 0);
  console.log("[zonas] fundido en ambas direcciones con el HUD opaco");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await visit(page, park);
  await waitRender(page, true);
  assert.equal(await transition.count(), 0);
  await visit(page, between);
  await waitRender(page, false);
  await page.emulateMedia({ reducedMotion: "no-preference" });

  // Avenida 3, la curva de Calle 9, y la salida a Avenida 1.
  for (const point of [[28932, 18155], park, [29041, 18316], [28830, 18737]]) {
    await visit(page, point);
    await waitRender(page, true);
  }
  await visit(page, between);
  await waitRender(page, false);

  // Avenida Centenario tiene una calzada más ancha que las otras calles.
  await visit(page, edge);
  await waitRender(page, false);
  await visit(page, centenario);
  await waitRender(page, true);
  await visit(page, edge);
  await waitRender(page, true);
  await visit(page, between);
  await waitRender(page, false);
  for (const point of [centenario, municipal, [28840, 19384], [28765, 19220]]) {
    await visit(page, point);
    await waitRender(page, true);
  }
  await visit(page, between);
  await waitRender(page, false);
  console.log("[zonas] Parque, curva de Calle 9, Centenario y Municipalidad, con 2D fuera e histéresis en el borde");

  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const modes = page.getByRole("group", { name: "World graphics" });
  assert.equal(await modes.getByRole("button", { name: "Automatic" }).getAttribute("aria-pressed"), "true");
  await modes.getByRole("button", { name: "3D" }).click();
  await waitRender(page, true);
  assert.equal(await page.evaluate(() => localStorage.getItem("churchill_render")), "3d");
  await start(page, far);
  await waitRender(page, true);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await modes.getByRole("button", { name: "2D" }).click();
  await waitRender(page, false);
  await start(page, park);
  await waitRender(page, false);
  assert.equal(await page.locator("#game-perspective").count(), 0);
  await start(page, far, "&render=3d");
  await waitRender(page, true);
  assert.equal(await page.evaluate(() => localStorage.getItem("churchill_render")), "2d");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await modes.getByRole("button", { name: "Automatic" }).click();
  await waitRender(page, false);
  assert.equal(new URL(page.url()).searchParams.has("render"), false);
  assert.equal(await page.evaluate(() => localStorage.getItem("churchill_render")), "auto");
  await start(page, park);
  await waitRender(page, true);
  console.log("[zonas] preferencias 2D y 3D globales, persistencia y prioridad temporal de la URL");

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
  await fallback.waitForTimeout(250);
  assert.equal(await fallback.evaluate(() => window.webgl2Requests), 1);
  await waitRender(fallback, false);
  assert.equal(await fallback.locator("#game-canvas").isVisible(), true);
  assert.deepEqual(errors, []);
  console.log("[zonas] Canvas mantiene el juego activo sin WebGL2");
} finally {
  await browser.close();
}
