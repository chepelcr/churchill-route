// tools/smoke-preload.mjs — LA PRECARGA GUARDA LA FERIA EN LOS MENÚS Y LA SUELTA AL JUGAR EN OTRO LADO, y el mar de la
// pantalla de carga sube, cubre todo y baja con el menú ya puesto detrás. Contra `vite preview`:
//   node tools/smoke-preload.mjs [url]      (EVIDENCE=carpeta guarda las capturas del mar)
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const url = process.argv[2] || "http://localhost:8799/", out = process.env.EVIDENCE;
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
const errors = [];
async function open(opts = {}) {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: out ? 2 : 1, ...opts });   // al doble sólo para las capturas: sin tarjeta gráfica la precarga no llega
  page.setDefaultTimeout(60000);
  page.on("pageerror", (e) => errors.push(e.message));
  await onboard(page);
  await page.addInitScript(() => { window.AudioContext = window.webkitAudioContext = undefined; });
  await page.goto(url);
  await page.locator(".boot-sea").waitFor();
  return page;
}
// dónde van la cresta del mar y el texto, en píxeles desde arriba
const sea = (page) => page.evaluate(() => ({ top: document.querySelector(".boot-sea").getBoundingClientRect().top, front: document.querySelector(".boot-wave--front::after, .boot-wave--front svg").getBoundingClientRect().bottom, text: document.querySelector(".boot-loading")?.getBoundingClientRect().top }));
const shot = (page, name) => out && page.screenshot({ path: `${out}/mar-${name}.png` });
try {
  const page = await open();
  // El primer cuadro del mar puede tardar más que el reloj de Playwright.
  // Muestrear cuando la cresta entra y cuando despeja el texto.
  const low = await sea(page);
  await shot(page, "sube");
  await page.waitForFunction(() => {
    const text = document.querySelector(".boot-loading:not(.gone)");
    const wave = document.querySelector(".boot-wave--front svg");
    return text && wave && text.getBoundingClientRect().top - wave.getBoundingClientRect().bottom >= 8;
  });
  const high = await sea(page);
  assert.ok(high.top < low.top, "El mar sube con la carga");
  assert.equal(high.text, low.text, "El texto se queda fijo abajo");
  assert.ok(high.text - high.front >= 8, `El texto va separado de la última ola (${Math.round(high.text - high.front)} px)`);
  await page.waitForFunction(() => document.querySelector(".boot-screen.ebb"), null, { polling: "raf" });
  assert.equal(await page.locator(".modes .mode").count() > 0, true, "Cuando el mar baja, el menú ya está detrás");
  await shot(page, "baja");

  await page.locator(".modes .mode").first().waitFor();
  await page.addLocatorHandler(page.locator(".nativity-notice"), () => page.locator(".nativity-notice .btn").last().click());
  await page.locator(".boot-screen").waitFor({ state: "detached" });   // el mar termina de bajar encima de la portada
  await page.waitForFunction(() => Game.preloadProgress() === 1);
  const at = await page.evaluate(() => WORLD2D.FERIA[0].entrance);
  const resident = () => page.evaluate(({ x, y }) => WORLD2D.tileResident(x, y), at);
  assert.ok(await resident(), "En el menú, los mosaicos de la feria están guardados aunque la cámara ande lejos");
  // una partida lejos de la feria: lo guardado se suelta
  const faro = await page.evaluate(() => { const f = WORLD2D.landmarkById("faro"); return { x: f.x, y: f.y }; });
  const away = Math.hypot(faro.x - at.x, faro.y - at.y);
  await page.evaluate((p) => { Game.setAttract(false); Game.startExplore({ x: p.x, y: p.y, weather: "sunny" }); }, faro);
  await page.waitForFunction(() => Game.state.running && Game.preloadProgress() === 1);
  await page.evaluate(() => new Promise((r) => { let n = 0; requestAnimationFrame(function f() { if (++n > 5) r(); else requestAnimationFrame(f); }); }));
  const kept = await page.evaluate(() => Game.preloadHeld());
  assert.deepEqual(kept, [], "Al empezar una partida en otro lado no queda ningún lugar guardado");
  // y al volver al menú se vuelve a adelantar
  await page.evaluate(() => { Game.quit(); Game.setAttract(true); });
  assert.ok((await page.evaluate(() => Game.preloadHeld())).includes("feria"));
  await page.close();

  const calm = await open({ reducedMotion: "reduce" });
  await calm.locator(".modes .mode").first().waitFor();
  await calm.locator(".boot-screen").waitFor({ state: "detached" });
  await calm.close();
  assert.deepEqual(errors, []);
  console.log(`El mar sube y baja con el menú detrás; feria guardada en el menú y suelta al jugar en otro lado (${Math.round(away)} px).`);
} finally { await browser.close(); }
